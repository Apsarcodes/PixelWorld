import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { isOwnerEmail } from '@/constants/auth'

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`admin_stats:${ip}`, { limit: 60, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests' }, { status: 429 })
    }

    const user = await appAuth.payloadUser(request)
    const isAdmin =
      user &&
      ((user as any).role === 'admin' ||
        (user as any).collection === 'admins' ||
        isOwnerEmail(user.email))

    if (!isAdmin) {
      return Response.json({ error: 'Forbidden. Admin privileges required.' }, { status: 403 })
    }

    const payload = await getPayloadClient()

    const [
      usersResult,
      allCampaigns,
      paymentsResult,
      slotsResult,
      citiesResult,
      analyticsLogs,
      recentAuditResult,
    ] = await Promise.all([
      payload.find({ collection: 'users', limit: 100, overrideAccess: true, sort: '-createdAt' }),
      payload.find({
        collection: 'campaigns',
        draft: true,
        limit: 100,
        overrideAccess: true,
        depth: 1,
        sort: '-createdAt',
      }),
      payload.find({
        collection: 'payments' as any,
        limit: 100,
        overrideAccess: true,
        depth: 1,
        sort: '-createdAt',
      }),
      payload.find({ collection: 'inventory-slots' as any, limit: 200, overrideAccess: true }),
      payload.find({ collection: 'cities' as any, limit: 20, overrideAccess: true }),
      payload.find({
        collection: 'audit-logs' as any,
        where: {
          or: [
            { action: { equals: 'campaign.impression' } },
            { action: { equals: 'campaign.click' } },
          ],
        },
        limit: 5000,
        overrideAccess: true,
      }),
      payload.find({
        collection: 'audit-logs' as any,
        limit: 30,
        sort: '-createdAt',
        overrideAccess: true,
      }),
    ])

    const isAdminAccount = (u: any) => u.role === 'admin' || isOwnerEmail(u.email)
    const totalUsers = usersResult.totalDocs || 0
    const activeAdvertisers = usersResult.docs.filter((u: any) => !isAdminAccount(u)).length
    const serializedUsers = usersResult.docs.map((u: any) => ({
      id: u.id,
      email: u.email,
      firstName: u.firstName || '',
      lastName: u.lastName || '',
      company: isAdminAccount(u) ? 'Platform Administration' : u.company || '',
      role: isOwnerEmail(u.email) ? 'super-admin' : u.role || 'user',
      createdAt: u.createdAt,
    }))

    const validCampaignDocs = allCampaigns.docs.filter(
      (c: any) => c?.id !== null && c?.id !== undefined,
    )
    const totalCampaigns = validCampaignDocs.length
    const activeCampaigns = validCampaignDocs.filter((c: any) => c._status === 'published').length
    const pendingReviews = validCampaignDocs.filter((c: any) => c._status !== 'published').length

    // Real impressions and clicks per campaign
    const campaignAnalyticsMap: Record<string, { impressions: number; clicks: number }> = {}
    let totalImpressions = 0
    let totalClicks = 0
    for (const doc of analyticsLogs.docs as any[]) {
      const cid = String(doc.resourceId)
      if (!campaignAnalyticsMap[cid]) campaignAnalyticsMap[cid] = { impressions: 0, clicks: 0 }
      if (doc.action === 'campaign.click') {
        campaignAnalyticsMap[cid].clicks += 1
        totalClicks += 1
      } else {
        campaignAnalyticsMap[cid].impressions += 1
        totalImpressions += 1
      }
    }
    const avgCtr =
      totalImpressions > 0 ? `${((totalClicks / totalImpressions) * 100).toFixed(1)}%` : '0.0%'

    const serializedCampaigns = validCampaignDocs.map((c: any) => ({
      id: c.id,
      name: c.name || `Campaign #${c.id}`,
      brandName: c.brandName || '',
      city: c.city || 'Mumbai',
      status: c._status || 'draft',
      width: c.width || 100,
      height: c.height || 100,
      totalAmount: c.totalAmount || 0,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      createdAt: c.createdAt,
      impressions: campaignAnalyticsMap[String(c.id)]?.impressions || 0,
      clicks: campaignAnalyticsMap[String(c.id)]?.clicks || 0,
      creativeUrl: c.creative?.url || c.creative?.externalURL || null,
    }))

    const completedPayments = paymentsResult.docs.filter(
      (p: any) => p.status === 'completed' || p.status === 'success',
    )
    const totalRevenue = completedPayments.reduce(
      (sum: number, p: any) => sum + (Number(p.amount) || 0),
      0,
    )
    const pendingVerificationCount = paymentsResult.docs.filter(
      (p: any) => p.status === 'pending',
    ).length
    const failedPayments = paymentsResult.docs.filter((p: any) => p.status === 'failed').length

    const serializedPayments = paymentsResult.docs.map((p: any) => {
      const meta = (p.metadata || {}) as Record<string, any>
      const userObj = p.user && typeof p.user === 'object' ? p.user : null
      const campObj = p.campaign && typeof p.campaign === 'object' ? p.campaign : null
      return {
        id: p.id,
        paymentId: p.paymentId,
        amount: Number(p.amount) || 0,
        status: p.status || 'pending',
        verificationStatus: meta.verificationStatus || p.status || 'pending',
        utr: p.transactionHash || meta.utr || '',
        upiId: p.transactionHash || p.upiId || p.paymentId || 'UPI-DIRECT',
        userEmail: userObj?.email || meta.customerEmail || '',
        campaignId: campObj?.id || p.campaign || null,
        campaignName: campObj?.name || meta.campaignName || `Order ${meta.orderId || p.id}`,
        city: meta.city || 'Mumbai',
        invoiceNumber:
          p.status === 'success'
            ? p.invoiceNumber || `INV-2026-${String(100000 + Number(p.id || 1)).slice(-6)}`
            : 'Pending Approval',
        createdAt: p.createdAt,
      }
    })

    const totalSlots = slotsResult.totalDocs || 0
    const occupiedSlots = activeCampaigns
    const occupancyRate = totalSlots > 0 ? Math.round((occupiedSlots / totalSlots) * 100) : 0

    // Real expiring campaigns within 7 days
    const now = Date.now()
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
    const expiringThisWeek = allCampaigns.docs.filter((c: any) => {
      if (c._status !== 'published' || !c.endsAt) return false
      const diff = new Date(c.endsAt).getTime() - now
      return diff > 0 && diff <= sevenDaysMs
    }).length

    // Real city breakdown based on verified revenue & DB inventory slots per city
    const revenueByCity: Record<string, { ads: number; rev: number }> = {}
    for (const p of completedPayments as any[]) {
      const cityKey = String(p.metadata?.city || 'Mumbai').toLowerCase().trim()
      if (!revenueByCity[cityKey]) revenueByCity[cityKey] = { ads: 0, rev: 0 }
      revenueByCity[cityKey].ads += 1
      revenueByCity[cityKey].rev += Number(p.amount) || 0
    }

    const slotsByCity: Record<string, { total: number; occupied: number }> = {}
    for (const s of slotsResult.docs as any[]) {
      const cityRel = s.city && typeof s.city === 'object' ? s.city : null
      const slugKey = String(cityRel?.slug || cityRel?.name || '').toLowerCase().trim()
      if (!slugKey) continue
      if (!slotsByCity[slugKey]) slotsByCity[slugKey] = { total: 0, occupied: 0 }
      slotsByCity[slugKey].total += 1
      if (s.status === 'occupied') slotsByCity[slugKey].occupied += 1
    }

    const cityPerformance = citiesResult.docs.map((c: any) => {
      const slugKey = String(c.slug || c.name || '').toLowerCase().trim()
      const cityRev = revenueByCity[slugKey] || revenueByCity[String(c.name || '').toLowerCase()] || { ads: 0, rev: 0 }
      const slotInfo = slotsByCity[slugKey] || { total: c.totalSpaces || 0, occupied: c.occupiedSpaces || 0 }
      const total = slotInfo.total || 0
      const occupied = Math.max(slotInfo.occupied, cityRev.ads)
      const occ = total > 0 ? Math.round((occupied / total) * 100) : 0
      return {
        city: c.name,
        slug: c.slug,
        totalSpaces: total,
        ads: occupied,
        rev: `₹${cityRev.rev.toLocaleString('en-IN')}`,
        occ,
      }
    })

    const auditLogs = recentAuditResult.docs.map((log: any) => ({
      id: log.id,
      action: log.action,
      actorEmail: log.actorEmail || log.actorId || 'system',
      resourceType: log.resourceType,
      resourceId: log.resourceId,
      status: log.status,
      createdAt: log.createdAt,
    }))

    return Response.json({
      ok: true,
      updatedAt: new Date().toISOString(),
      stats: {
        totalUsers,
        activeAdvertisers,
        totalCampaigns,
        activeCampaigns,
        pendingReviews,
        pendingVerificationCount,
        expiringThisWeek,
        occupancyRate: `${occupancyRate}%`,
        monthlyRevenue: `₹${totalRevenue.toLocaleString('en-IN')}`,
        failedPayments,
        totalImpressions,
        totalClicks,
        avgCtr,
        cityPerformance,
      },
      users: serializedUsers,
      campaigns: serializedCampaigns,
      payments: serializedPayments,
      auditLogs,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load admin statistics'
    return Response.json({ error: message }, { status: 500 })
  }
}
