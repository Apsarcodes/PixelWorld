import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { sanitizeString } from '@/lib/security'
import { isOwnerEmail } from '@/constants/auth'
import { sendCampaignModerationEmail } from '@/lib/email/resend'
import { isCampaignExpired } from '@/lib/campaigns/expiry'

function checkIsAdmin(user: any): boolean {
  if (!user) return false
  return Boolean(
    user.collection === 'admins' || user.role === 'admin' || isOwnerEmail(user.email),
  )
}

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`admin_mod_list:${ip}`, { limit: 60, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests' }, { status: 429 })
    }

    const user = await appAuth.payloadUser(request)
    if (!checkIsAdmin(user)) {
      return Response.json({ error: 'Forbidden. Admin privileges required.' }, { status: 403 })
    }

    const payload = await getPayloadClient()
    const [publishedRes, directDrafts, versionDrafts, settledPaymentsRes] = await Promise.all([
      payload.find({
        collection: 'campaigns',
        draft: false,
        where: {
          _status: { equals: 'published' },
        },
        limit: 200,
        depth: 0,
        overrideAccess: true,
      }),
      payload.find({
        collection: 'campaigns',
        draft: false,
        where: {
          _status: { equals: 'draft' },
        },
        limit: 50,
        depth: 1,
        sort: '-updatedAt',
        overrideAccess: true,
      }),
      payload.find({
        collection: 'campaigns',
        draft: true,
        where: {
          _status: { equals: 'draft' },
        },
        limit: 50,
        depth: 1,
        sort: '-updatedAt',
        overrideAccess: true,
      }),
      payload.find({
        collection: 'payments',
        where: {
          status: { in: ['success', 'completed'] },
        },
        limit: 500,
        depth: 0,
        overrideAccess: true,
      }),
    ])

    // Never show already-published campaigns (live or expired) in the Moderation Queue
    const livePublishedIds = new Set(
      (publishedRes.docs as any[])
        .filter((c) => c?.id !== null && c?.id !== undefined)
        .map((c) => String(c.id)),
    )
    const settledCampaignIds = new Set<string>()
    for (const p of settledPaymentsRes.docs as any[]) {
      if ((Number(p?.amount) || 0) <= 0) continue
      const cid =
        typeof p?.campaign === 'object' && p?.campaign !== null ? p.campaign.id : p?.campaign
      if (cid !== null && cid !== undefined) settledCampaignIds.add(String(cid))
    }

    const shouldSkipQueue = (c: any) => {
      if (c?.id === null || c?.id === undefined) return true
      const id = String(c.id)
      if (livePublishedIds.has(id)) return true
      // Never put already-expired campaigns (especially paid ones) back into moderation
      if (isCampaignExpired(c)) return true
      if (settledCampaignIds.has(id) && c?.endsAt && new Date(c.endsAt).getTime() <= Date.now()) {
        return true
      }
      return false
    }

    // Deduplicate by valid non-null parent campaign ID
    const byId = new Map<string, any>()
    for (const c of directDrafts.docs as any[]) {
      if (!shouldSkipQueue(c)) {
        byId.set(String(c.id), c)
      }
    }
    for (const c of versionDrafts.docs as any[]) {
      if (!shouldSkipQueue(c)) {
        const existing = byId.get(String(c.id))
        byId.set(String(c.id), {
          ...existing,
          ...c,
          creative: c.creative && typeof c.creative === 'object' ? c.creative : existing?.creative,
        })
      }
    }

    const serialized = await Promise.all(
      Array.from(byId.values()).map(async (c: any) => {
        let creativeObj = c.creative && typeof c.creative === 'object' ? c.creative : null
        if (!creativeObj && c.creative) {
          try {
            creativeObj = await payload.findByID({
              collection: 'media',
              id: c.creative,
              overrideAccess: true,
            })
          } catch {}
        }

        return {
          id: c.id,
          name: c.name,
          brandName: c.brandName,
          headline: c.headline,
          description: c.description ?? '',
          callToAction: c.callToAction,
          width: c.width,
          height: c.height,
          startsAt: c.startsAt,
          endsAt: c.endsAt,
          status: c._status || 'draft',
          creative: creativeObj
            ? {
                id: creativeObj.id,
                url: creativeObj.externalURL || creativeObj.url || null,
                alt: creativeObj.alt,
                width: creativeObj.width,
                height: creativeObj.height,
              }
            : { id: c.creative ?? null, url: null },
        }
      }),
    )

    return Response.json({
      ok: true,
      campaigns: serialized,
      total: serialized.length,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to fetch moderation queue'
    return Response.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`admin_mod_action:${ip}`, { limit: 30, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests' }, { status: 429 })
    }

    const user = await appAuth.payloadUser(request)
    if (!checkIsAdmin(user)) {
      return Response.json({ error: 'Forbidden. Admin privileges required.' }, { status: 403 })
    }

    const body = (await request.json()) as Record<string, unknown>
    const campaignId = body.campaignId as string | number
    const action = body.action as 'approve' | 'reject' | 'flag' | 'takedown'
    const reason = sanitizeString(body.reason, 500)
    const notes = sanitizeString(body.notes, 1000)

    if (!campaignId) {
      return Response.json({ error: 'Campaign ID is required' }, { status: 400 })
    }

    if (!['approve', 'reject', 'flag', 'takedown'].includes(action)) {
      return Response.json({ error: 'Invalid moderation action' }, { status: 400 })
    }

    if (action === 'reject' && !reason) {
      return Response.json({ error: 'Rejection reason is required' }, { status: 400 })
    }

    const statusMap: Record<string, string> = {
      approve: 'published',
      reject: 'draft',
      flag: 'draft',
      takedown: 'draft',
    }

    const reviewActionMap: Record<string, 'approved' | 'rejected' | 'flagged' | 'takedown'> = {
      approve: 'approved',
      reject: 'rejected',
      flag: 'flagged',
      takedown: 'takedown',
    }

    const payload = await getPayloadClient()

    // Fetch campaign first to know owner for notification
    const campaignDoc = (await payload.findByID({
      collection: 'campaigns',
      id: campaignId,
      draft: true,
      depth: 1,
      overrideAccess: true,
    })) as any

    if (!campaignDoc) {
      return Response.json({ error: 'Campaign not found' }, { status: 404 })
    }

    // Prevent publishing an unpaid / ₹0 settlement campaign via moderation
    let paidPaymentDoc: any = null
    if (action === 'approve') {
      const paidRes = await payload.find({
        collection: 'payments' as any,
        where: {
          and: [
            { campaign: { equals: campaignId } },
            { status: { equals: 'success' } },
          ],
        },
        limit: 5,
        depth: 0,
        overrideAccess: true,
      })
      paidPaymentDoc = (paidRes.docs as any[]).find((p) => (Number(p.amount) || 0) > 0) || null
      if (!paidPaymentDoc) {
        return Response.json(
          {
            error:
              'Cannot publish an unpaid campaign (₹0 settlement). Verify the payment under Payments & Billing first.',
          },
          { status: 400 },
        )
      }
    }

    // 1. Record moderation review
    await payload.create({
      collection: 'moderation-reviews' as any,
      data: {
        campaign: campaignId,
        reviewer: user?.id,
        action: reviewActionMap[action],
        reason: reason || undefined,
        notes: notes || undefined,
        reviewedAt: new Date().toISOString(),
      },
      overrideAccess: true,
    }).catch(() => {})

    // 2. Update campaign (preserve valid window or issue fresh durationDays*24h window when approving)
    let updateData: Record<string, unknown> = {
      _status: statusMap[action],
    }
    if (action === 'approve') {
      const payMeta = (paidPaymentDoc?.metadata || {}) as Record<string, any>
      const durationDays = Math.max(1, Number(payMeta.days || payMeta.durationDays) || 1)
      if (!campaignDoc.endsAt || isCampaignExpired(campaignDoc)) {
        const nowMs = Date.now()
        updateData.startsAt = new Date(nowMs).toISOString()
        updateData.endsAt = new Date(nowMs + durationDays * 24 * 60 * 60 * 1000).toISOString()
      } else {
        updateData.startsAt = campaignDoc.startsAt
        updateData.endsAt = campaignDoc.endsAt
      }
      if (payMeta.slotId) {
        await payload
          .update({
            collection: 'inventory-slots' as any,
            id: payMeta.slotId,
            data: { status: 'occupied', activeCampaign: campaignId },
            overrideAccess: true,
          })
          .catch(() => {})
      }
    }

    const updatedCampaign = await payload.update({
      collection: 'campaigns',
      id: campaignId,
      data: updateData as any,
      overrideAccess: true,
    })

    // 3. Notify campaign owner
    const ownerId =
      campaignDoc.createdBy && typeof campaignDoc.createdBy === 'object'
        ? campaignDoc.createdBy.id
        : campaignDoc.createdBy
    const orgId =
      campaignDoc.organization && typeof campaignDoc.organization === 'object'
        ? campaignDoc.organization.id
        : campaignDoc.organization

    if (ownerId) {
      await payload.create({
        collection: 'notifications' as any,
        data: {
          user: ownerId,
          ...(orgId ? { organization: orgId } : {}),
          title:
            action === 'approve'
              ? 'Campaign Approved & Live'
              : `Campaign ${reviewActionMap[action]}`,
          message:
            action === 'approve'
              ? `Your campaign "${campaignDoc.name}" has been approved and is now live.`
              : `Your campaign "${campaignDoc.name}" was marked as ${reviewActionMap[action]}.${reason ? ` Reason: ${reason}` : ''}`,
          type: action === 'approve' ? 'success' : 'warning',
          read: false,
        },
        overrideAccess: true,
      }).catch(() => {})

      let ownerEmail =
        campaignDoc.createdBy && typeof campaignDoc.createdBy === 'object'
          ? campaignDoc.createdBy.email
          : undefined
      let ownerName =
        campaignDoc.createdBy && typeof campaignDoc.createdBy === 'object'
          ? campaignDoc.createdBy.firstName
          : undefined

      if (!ownerEmail) {
        try {
          const ownerDoc = (await payload.findByID({
            collection: 'users',
            id: ownerId,
            overrideAccess: true,
          })) as any
          ownerEmail = ownerDoc?.email
          ownerName = ownerDoc?.firstName
        } catch {}
      }

      if (ownerEmail) {
        sendCampaignModerationEmail({
          to: ownerEmail,
          customerName: ownerName || ownerEmail.split('@')[0],
          campaignName: campaignDoc.name || `Campaign #${campaignId}`,
          action,
          reason: reason || undefined,
        }).catch(() => {})
      }
    }

    // 4. Audit log
    await payload.create({
      collection: 'audit-logs' as any,
      data: {
        actorType: 'admin',
        actorId: String(user?.id ?? 'admin'),
        actorEmail: user?.email || 'admin@pixelword.in',
        action: `moderation.${reviewActionMap[action]}`,
        resourceType: 'campaign',
        resourceId: String(campaignId),
        changes: { reason, notes, newStatus: statusMap[action] },
        status: 'success',
      },
      overrideAccess: true,
    }).catch(() => {})

    return Response.json({
      ok: true,
      action,
      campaignId,
      newStatus: statusMap[action],
      campaign: updatedCampaign,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to process moderation action'
    return Response.json({ error: message }, { status: 400 })
  }
}
