import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { isOwnerEmail } from '@/constants/auth'

export async function GET(request: Request) {
  try {
    const user = await appAuth.payloadUser(request)
    if (!user) {
      return Response.json({ error: 'Please sign in to view analytics.' }, { status: 401 })
    }

    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`analytics_get:${user.id}_${ip}`, { limit: 60, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests.' }, { status: 429 })
    }

    const payload = await getPayloadClient()

    // 1. Fetch user's campaigns
    const campaignsResult = await payload.find({
      collection: 'campaigns',
      overrideAccess: false,
      user,
      draft: true,
      limit: 100,
      sort: '-updatedAt',
    })

    const campaignIds = campaignsResult.docs
      .filter((c) => c?.id !== null && c?.id !== undefined)
      .map((c) => String(c.id))
    const byCampaign: Record<string, { impressions: number; clicks: number; ctr: number }> = {}
    for (const cid of campaignIds) {
      byCampaign[cid] = { impressions: 0, clicks: 0, ctr: 0 }
    }

    let totalImpressions = 0
    let totalClicks = 0
    const recentEvents: Array<{
      id: string | number
      type: 'impression' | 'click'
      campaignId: string
      city: string
      cta: string
      createdAt: string
    }> = []

    // 2. Fetch real tracked events from audit-logs for user's campaigns
    if (campaignIds.length > 0) {
      const logsResult = await payload.find({
        collection: 'audit-logs' as any,
        where: {
          and: [
            { resourceType: { equals: 'campaign' } },
            { resourceId: { in: campaignIds } },
            {
              or: [
                { action: { equals: 'campaign.impression' } },
                { action: { equals: 'campaign.click' } },
              ],
            },
          ],
        },
        limit: 1000,
        sort: '-createdAt',
        overrideAccess: true,
      })

      for (const doc of logsResult.docs as any[]) {
        if (doc.actorType === 'admin' || isOwnerEmail(doc.actorEmail)) continue
        const cid = String(doc.resourceId)
        if (!byCampaign[cid]) {
          byCampaign[cid] = { impressions: 0, clicks: 0, ctr: 0 }
        }
        const isClick = doc.action === 'campaign.click'
        if (isClick) {
          byCampaign[cid].clicks += 1
          totalClicks += 1
        } else {
          byCampaign[cid].impressions += 1
          totalImpressions += 1
        }
        if (recentEvents.length < 15) {
          recentEvents.push({
            id: doc.id,
            type: isClick ? 'click' : 'impression',
            campaignId: cid,
            city: doc.changes?.city || 'Canvas',
            cta: doc.changes?.cta || (isClick ? 'Interaction' : 'Canvas view'),
            createdAt: doc.createdAt,
          })
        }
      }

      for (const cid of Object.keys(byCampaign)) {
        const stats = byCampaign[cid]
        stats.ctr =
          stats.impressions > 0
            ? Number(((stats.clicks / stats.impressions) * 100).toFixed(1))
            : 0
      }
    }

    // 3. Fetch real user payments & invoices (never synthesize fake paid invoices)
    const paymentsResult = await payload.find({
      collection: 'payments' as any,
      where: { user: { equals: user.id } },
      limit: 50,
      sort: '-createdAt',
      overrideAccess: true,
      depth: 1,
    })

    const invoicesResult = await payload.find({
      collection: 'invoices' as any,
      where: { user: { equals: user.id } },
      limit: 50,
      sort: '-createdAt',
      overrideAccess: true,
      depth: 1,
    })

    const notificationsResult = await payload.find({
      collection: 'notifications' as any,
      where: { user: { equals: user.id } },
      limit: 30,
      sort: '-createdAt',
      overrideAccess: true,
    })

    const avgCtr =
      totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) : '0.0'

    return Response.json({
      ok: true,
      updatedAt: new Date().toISOString(),
      totals: {
        impressions: totalImpressions,
        clicks: totalClicks,
        ctr: avgCtr,
      },
      byCampaign,
      recentEvents,
      payments: paymentsResult.docs.map((p: any) => ({
        id: p.id,
        paymentId: p.paymentId,
        utr: p.transactionHash || p.metadata?.utr || '',
        amount: Number(p.amount) || 0,
        status: p.status,
        verificationStatus: p.metadata?.verificationStatus || p.status,
        campaignId: typeof p.campaign === 'object' && p.campaign ? p.campaign.id : p.campaign,
        campaignName:
          (typeof p.campaign === 'object' && p.campaign?.name) ||
          p.metadata?.campaignName ||
          'Ad Booking',
        createdAt: p.createdAt,
      })),
      invoices: (() => {
        const mapped = invoicesResult.docs.map((inv: any) => {
          const linkedPaymentId =
            typeof inv.payment === 'object' && inv.payment ? inv.payment.id : inv.payment
          const matchedPayment = paymentsResult.docs.find(
            (p: any) => String(p.id) === String(linkedPaymentId),
          ) as any
          const invCampaign =
            typeof inv.campaign === 'object' && inv.campaign ? inv.campaign : null
          const resolvedCampaignId =
            invCampaign?.id ??
            (typeof inv.campaign !== 'object' ? inv.campaign : null) ??
            (typeof matchedPayment?.campaign === 'object'
              ? matchedPayment?.campaign?.id
              : matchedPayment?.campaign) ??
            matchedPayment?.metadata?.campaignId ??
            null
          return {
            id: inv.invoiceNumber,
            campaignId: resolvedCampaignId ? String(resolvedCampaignId) : undefined,
            paymentId: linkedPaymentId ? String(linkedPaymentId) : undefined,
            campaign:
              (invCampaign && invCampaign.name) ||
              matchedPayment?.metadata?.campaignName ||
              `Invoice ${inv.invoiceNumber}`,
            date: inv.issuedAt
              ? new Date(inv.issuedAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'Asia/Kolkata',
                })
              : 'Recent',
            subtotal: `₹${(Number(inv.amount) || 0).toLocaleString('en-IN')}`,
            gst: `₹${(Number(inv.tax) || 0).toLocaleString('en-IN')}`,
            amount: `₹${(Number(inv.totalAmount) || 0).toLocaleString('en-IN')}`,
            totalNumeric: Number(inv.totalAmount) || 0,
            status: inv.status,
            gstin: matchedPayment?.metadata?.gstin || '',
            utr: matchedPayment?.transactionHash || matchedPayment?.metadata?.utr || '',
            orderId: matchedPayment?.metadata?.orderId || matchedPayment?.paymentId || '',
            city: matchedPayment?.metadata?.city || '',
            durationDays: matchedPayment?.metadata?.days || undefined,
            dimensions:
              invCampaign?.width && invCampaign?.height
                ? `${invCampaign.width} × ${invCampaign.height} px`
                : '',
          }
        })

        // Ensure any verified payment without an explicit invoice row also exposes a downloadable invoice
        for (const p of paymentsResult.docs as any[]) {
          if (p.status !== 'success' && p.status !== 'completed') continue
          const alreadyHas = mapped.some((m) => m.paymentId && String(m.paymentId) === String(p.id))
          if (alreadyHas) continue
          const totalNumeric = Number(p.amount) || 0
          const subtotalNumeric = Math.round(totalNumeric / 1.18)
          const gstNumeric = Math.max(0, totalNumeric - subtotalNumeric)
          const campObj = typeof p.campaign === 'object' && p.campaign ? p.campaign : null
          const resolvedCampId = campObj?.id ?? p.campaign ?? p.metadata?.campaignId
          const invNo = `INV-${new Date(p.createdAt || Date.now()).getFullYear()}-${String(p.id).padStart(4, '0')}`
          mapped.push({
            id: invNo,
            campaignId: resolvedCampId ? String(resolvedCampId) : undefined,
            paymentId: String(p.id),
            campaign: campObj?.name || p.metadata?.campaignName || 'Ad Booking',
            date: p.createdAt
              ? new Date(p.createdAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'Asia/Kolkata',
                })
              : 'Recent',
            subtotal: `₹${subtotalNumeric.toLocaleString('en-IN')}`,
            gst: `₹${gstNumeric.toLocaleString('en-IN')}`,
            amount: `₹${totalNumeric.toLocaleString('en-IN')}`,
            totalNumeric,
            status: 'paid',
            gstin: p.metadata?.gstin || '',
            utr: p.transactionHash || p.metadata?.utr || '',
            orderId: p.metadata?.orderId || p.paymentId || '',
            city: p.metadata?.city || '',
            durationDays: p.metadata?.days || undefined,
            dimensions:
              campObj?.width && campObj?.height ? `${campObj.width} × ${campObj.height} px` : '',
          })
        }

        return mapped
      })(),
      notifications: notificationsResult.docs.map((n: any) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type,
        read: Boolean(n.read),
        time: n.createdAt ? new Date(n.createdAt).toLocaleString('en-IN') : 'Recent',
      })),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to fetch analytics.'
    return Response.json({ error: message }, { status: 400 })
  }
}
