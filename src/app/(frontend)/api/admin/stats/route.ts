import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { isOwnerEmail } from '@/constants/auth'
import { isCampaignExpired, sweepExpiredCampaignsAndSlots } from '@/lib/campaigns/expiry'

function normalizeCityKey(raw: string): string {
  const clean = raw.toLowerCase().replace(/\s+ncr$/i, '').trim()
  if (clean === 'bengaluru') return 'bangalore'
  return clean
}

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
    void sweepExpiredCampaignsAndSlots(payload)

    const [
      usersResult,
      liveCampaignsRes,
      draftCampaignsRes,
      paymentsResult,
      slotsResult,
      citiesResult,
      analyticsLogs,
      recentAuditResult,
    ] = await Promise.all([
      payload.find({ collection: 'users', limit: 100, overrideAccess: true, sort: '-createdAt' }),
      payload.find({
        collection: 'campaigns',
        draft: false,
        limit: 100,
        overrideAccess: true,
        depth: 1,
        sort: '-createdAt',
      }),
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
      payload.find({ collection: 'inventory-slots' as any, limit: 5000, depth: 1, overrideAccess: true }),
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
        where: {
          and: [
            { action: { not_equals: 'campaign.impression' } },
            { action: { not_equals: 'campaign.click' } },
            { action: { not_equals: 'auth.otp_challenge' } },
            { action: { not_equals: 'campaign.expiring_soon_notified' } },
          ],
        },
        limit: 50,
        sort: '-createdAt',
        overrideAccess: true,
      }),
    ])

    const isAdminAccount = (u: any) => u.role === 'admin' || isOwnerEmail(u.email)
    const adminUserIdSet = new Set(
      usersResult.docs.filter(isAdminAccount).map((u: any) => String(u.id)),
    )
    const totalUsers = usersResult.totalDocs || 0
    const activeAdvertisers = usersResult.docs.filter((u: any) => !isAdminAccount(u)).length
    const serializedUsers = usersResult.docs.map((u: any) => ({
      id: u.id,
      email: u.email,
      firstName: u.firstName || '',
      lastName: u.lastName || '',
      phone: u.phone || '',
      accountType: u.accountType || 'advertiser',
      company: isAdminAccount(u) ? 'Platform Administration' : u.company || '',
      role: isOwnerEmail(u.email) ? 'super-admin' : u.role || 'user',
      status: u.status || 'active',
      createdAt: u.createdAt,
    }))

    // Merge authoritative campaigns table (`draft: false`) with draft-only rows from `_campaigns_v`
    const mergedCampaignsById = new Map<string, any>()
    for (const c of draftCampaignsRes.docs as any[]) {
      if (c?.id !== null && c?.id !== undefined) mergedCampaignsById.set(String(c.id), c)
    }
    for (const c of liveCampaignsRes.docs as any[]) {
      if (c?.id !== null && c?.id !== undefined) {
        const prev = mergedCampaignsById.get(String(c.id))
        mergedCampaignsById.set(String(c.id), { ...prev, ...c })
      }
    }
    const validCampaignDocs = Array.from(mergedCampaignsById.values())
    const totalCampaigns = validCampaignDocs.length

    // Real impressions and clicks per campaign (exclude any admin view/click events)
    const campaignAnalyticsMap: Record<string, { impressions: number; clicks: number }> = {}
    let totalImpressions = 0
    let totalClicks = 0
    for (const doc of analyticsLogs.docs as any[]) {
      if (
        doc.actorType === 'admin' ||
        isOwnerEmail(doc.actorEmail) ||
        adminUserIdSet.has(String(doc.actorId))
      ) {
        continue
      }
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

    // Map each campaign ID to its real booked city & settlement amount from slots + payments
    const slotCityByCampaignId: Record<string, string> = {}
    for (const s of slotsResult.docs as any[]) {
      const activeCid =
        s.activeCampaign && typeof s.activeCampaign === 'object'
          ? s.activeCampaign.id
          : s.activeCampaign
      if (!activeCid) continue
      const cityRel = s.city && typeof s.city === 'object' ? s.city : null
      const cityName = cityRel?.name || cityRel?.slug
      if (cityName) slotCityByCampaignId[String(activeCid)] = String(cityName)
    }

    const paymentByCampaignId: Record<string, { city?: string; settledAmount: number; latestAmount: number }> = {}
    for (const p of paymentsResult.docs as any[]) {
      const campObj = p.campaign && typeof p.campaign === 'object' ? p.campaign : null
      const cid = campObj?.id || p.campaign
      if (!cid) continue
      const key = String(cid)
      const amt = Number(p.amount) || 0
      const pCity = p.metadata?.city ? String(p.metadata.city) : undefined
      if (!paymentByCampaignId[key]) {
        paymentByCampaignId[key] = { city: pCity, settledAmount: 0, latestAmount: amt }
      }
      if (!paymentByCampaignId[key].city && pCity) {
        paymentByCampaignId[key].city = pCity
      }
      if (p.status === 'success' || p.status === 'completed') {
        paymentByCampaignId[key].settledAmount += amt
      }
    }

    const serializedCampaigns = validCampaignDocs.map((c: any) => {
      const cid = String(c.id)
      const payInfo = paymentByCampaignId[cid]
      const settledAmount = payInfo?.settledAmount || 0
      const expired = isCampaignExpired(c) && (c._status === 'published' || settledAmount > 0)
      return {
        id: c.id,
        name: c.name || `Campaign #${c.id}`,
        brandName: c.brandName || '',
        city: c.city || slotCityByCampaignId[cid] || payInfo?.city || '—',
        status: expired ? 'expired' : c._status || 'draft',
        width: c.width || 100,
        height: c.height || 100,
        totalAmount: settledAmount,
        startsAt: c.startsAt,
        endsAt: c.endsAt,
        createdAt: c.createdAt,
        impressions: campaignAnalyticsMap[cid]?.impressions || 0,
        clicks: campaignAnalyticsMap[cid]?.clicks || 0,
        creativeUrl: c.creative?.externalURL || c.creative?.url || null,
      }
    })

    const completedPayments = paymentsResult.docs.filter(
      (p: any) => (p.status === 'completed' || p.status === 'success') && (Number(p.amount) || 0) > 0,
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
        city: campObj?.city || meta.city || '—',
        invoiceNumber:
          p.status === 'success'
            ? p.invoiceNumber || `INV-2026-${String(100000 + Number(p.id || 1)).slice(-6)}`
            : 'Pending Approval',
        createdAt: p.createdAt,
      }
    })

    // Only count campaigns that are published, unexpired, AND have verified paid settlement (> ₹0)
    const publishedCampaignDocs = validCampaignDocs.filter((c: any) => {
      if (c._status !== 'published' || isCampaignExpired(c)) return false
      const settled = paymentByCampaignId[String(c.id)]?.settledAmount || 0
      return settled > 0
    })
    const activeCampaigns = publishedCampaignDocs.length
    const pendingReviews = validCampaignDocs.filter((c: any) => {
      if (c._status === 'published') return false
      const settledAmount = paymentByCampaignId[String(c.id)]?.settledAmount || 0
      if (isCampaignExpired(c) && (settledAmount > 0 || Boolean(c.endsAt))) return false
      return true
    }).length
    const publishedIdSet = new Set(publishedCampaignDocs.map((c: any) => String(c.id)))

    // Real expiring campaigns within 7 days
    const now = Date.now()
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
    const expiringThisWeek = publishedCampaignDocs.filter((c: any) => {
      if (!c.endsAt) return false
      const diff = new Date(c.endsAt).getTime() - now
      return diff > 0 && diff <= sevenDaysMs
    }).length

    // Map campaignId -> city from published campaigns & completed payments
    const campaignCityMap: Record<string, string> = {}
    for (const c of publishedCampaignDocs as any[]) {
      if (c.city) {
        campaignCityMap[String(c.id)] = normalizeCityKey(String(c.city))
      }
    }

    // Real city breakdown strictly from verified completed payments, published campaigns & live inventory slots
    const revenueByCity: Record<string, number> = {}
    for (const p of completedPayments as any[]) {
      const campObj = p.campaign && typeof p.campaign === 'object' ? p.campaign : null
      const cid = campObj?.id || p.campaign
      const rawCity = campObj?.city || p.metadata?.city
      if (!rawCity) continue
      const cityKey = normalizeCityKey(String(rawCity))
      revenueByCity[cityKey] = (revenueByCity[cityKey] || 0) + (Number(p.amount) || 0)
      if (cid && publishedIdSet.has(String(cid)) && !campaignCityMap[String(cid)]) {
        campaignCityMap[String(cid)] = cityKey
      }
    }

    const slotsByCity: Record<string, { total: number; occupiedIds: Set<string> }> = {}
    const knownCityPrefixes = citiesResult.docs.map((c: any) => ({
      slug: normalizeCityKey(String(c.slug || c.name || '')),
      name: normalizeCityKey(String(c.name || '')),
    }))

    for (const s of slotsResult.docs as any[]) {
      const cityRel = s.city && typeof s.city === 'object' ? s.city : null
      const rawCity =
        cityRel?.slug ||
        cityRel?.name ||
        (typeof s.slotIdentifier === 'string' ? s.slotIdentifier.split('-')[0] : '')
      const rawKey = normalizeCityKey(String(rawCity || ''))
      if (!rawKey) continue

      const matched =
        knownCityPrefixes.find(
          (kc) => kc.slug === rawKey || kc.name === rawKey || kc.slug.slice(0, 3) === rawKey,
        )?.slug || rawKey

      if (!slotsByCity[matched]) slotsByCity[matched] = { total: 0, occupiedIds: new Set<string>() }
      slotsByCity[matched].total += 1

      const activeCid =
        s.activeCampaign && typeof s.activeCampaign === 'object'
          ? s.activeCampaign.id
          : s.activeCampaign
      if (activeCid && publishedIdSet.has(String(activeCid))) {
        slotsByCity[matched].occupiedIds.add(String(activeCid))
        campaignCityMap[String(activeCid)] = matched
      }
    }

    for (const [cid, cityKey] of Object.entries(campaignCityMap)) {
      if (!slotsByCity[cityKey]) {
        slotsByCity[cityKey] = { total: 0, occupiedIds: new Set<string>() }
      }
      slotsByCity[cityKey].occupiedIds.add(cid)
    }

    const cityPerformance = citiesResult.docs.map((c: any) => {
      const slugKey = normalizeCityKey(String(c.slug || c.name || ''))
      const cityRevAmount = revenueByCity[slugKey] ?? revenueByCity[normalizeCityKey(String(c.name || ''))] ?? 0
      const slotInfo = slotsByCity[slugKey]
      const total = slotInfo && slotInfo.total > 0 ? slotInfo.total : Number(c.totalSpaces) || 30
      const occupied = slotInfo ? slotInfo.occupiedIds.size : 0
      const occ = total > 0 ? Math.min(100, Math.round((occupied / total) * 100)) : 0
      return {
        city: c.name,
        slug: c.slug,
        totalSpaces: total,
        ads: occupied,
        rev: `₹${cityRevAmount.toLocaleString('en-IN')}`,
        occ,
      }
    })

    const totalCapacityAll = cityPerformance.reduce((sum, c) => sum + c.totalSpaces, 0)
    const totalOccupiedAll = cityPerformance.reduce((sum, c) => sum + c.ads, 0)
    const occupancyRate =
      totalCapacityAll > 0 ? Math.round((totalOccupiedAll / totalCapacityAll) * 100) : 0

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
