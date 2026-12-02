import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { sanitizeString } from '@/lib/security'

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`analytics_track:${ip}`, { limit: 120, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests' }, { status: 429 })
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const type = body.type === 'click' ? 'click' : body.type === 'impression' ? 'impression' : null
    if (!type) {
      return Response.json({ error: 'Invalid event type' }, { status: 400 })
    }

    const city = sanitizeString(body.city || 'unknown', 60)
    const actionLabel = sanitizeString(body.action || 'view', 60)
    const slotId = body.slotId !== undefined && body.slotId !== null ? String(body.slotId) : undefined

    const rawIds = Array.isArray(body.campaignIds)
      ? body.campaignIds
      : body.campaignId !== undefined && body.campaignId !== null
        ? [body.campaignId]
        : []

    const campaignIds = Array.from(
      new Set(rawIds.map((v) => String(v).trim()).filter(Boolean)),
    ).slice(0, 25)

    if (campaignIds.length === 0) {
      return Response.json({ ok: true, tracked: 0 })
    }

    const payload = await getPayloadClient()
    const user = await appAuth.payloadUser(request).catch(() => null)
    const actorType = user ? 'user' : 'system'
    const actorId = user ? String(user.id) : `visitor:${ip}`
    const actorEmail = user?.email || undefined
    const eventAction = type === 'click' ? 'campaign.click' : 'campaign.impression'

    let tracked = 0
    for (const cid of campaignIds) {
      try {
        await payload.create({
          collection: 'audit-logs' as any,
          data: {
            actorType,
            actorId,
            ...(actorEmail ? { actorEmail } : {}),
            action: eventAction,
            resourceType: 'campaign',
            resourceId: cid,
            ipAddress: ip,
            userAgent: sanitizeString(request.headers.get('user-agent') || '', 180),
            changes: {
              city,
              slotId,
              cta: actionLabel,
            },
            status: 'success',
          },
          overrideAccess: true,
        })
        tracked++
      } catch {
        // Continue remaining IDs
      }
    }

    // Best-effort increment on inventory slot document if linked
    if (slotId) {
      try {
        const slotDoc = (await payload.findByID({
          collection: 'inventory-slots' as any,
          id: slotId,
          overrideAccess: true,
        })) as any
        if (slotDoc) {
          const currentViews = Number.parseInt(String(slotDoc.views || '0'), 10) || 0
          const currentClicks = Number.parseInt(String(slotDoc.clicks || '0'), 10) || 0
          await payload.update({
            collection: 'inventory-slots' as any,
            id: slotDoc.id,
            data:
              type === 'click'
                ? { clicks: String(currentClicks + 1) }
                : { views: String(currentViews + 1) },
            overrideAccess: true,
          })
        }
      } catch {
        // Virtual grid slots may not correspond to DB slot IDs
      }
    }

    return Response.json({ ok: true, tracked })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to track event'
    return Response.json({ error: message }, { status: 400 })
  }
}
