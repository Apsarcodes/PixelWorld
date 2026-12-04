import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { isOwnerEmail } from '@/constants/auth'
import { sendCampaignExpiryEmail } from '@/lib/email/resend'

function isAuthorizedCronOrAdmin(request: Request, user: any): boolean {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = request.headers.get('authorization') || ''
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true
  }
  if (!cronSecret && request.headers.get('x-vercel-cron') === '1') {
    return true
  }
  if (
    user &&
    ((user as any).role === 'admin' ||
      (user as any).collection === 'admins' ||
      isOwnerEmail(user.email))
  ) {
    return true
  }
  return false
}

async function runExpirySweep(request: Request) {
  const user = await appAuth.payloadUser(request).catch(() => null)
  if (!isAuthorizedCronOrAdmin(request, user)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const payload = await getPayloadClient()
  const now = new Date()
  const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000)

  const published = await payload.find({
    collection: 'campaigns',
    where: { _status: { equals: 'published' } },
    limit: 200,
    depth: 1,
    overrideAccess: true,
  })

  let expiredCount = 0
  let warningSentCount = 0
  let expiredSentCount = 0

  for (const camp of published.docs as any[]) {
    if (!camp.endsAt) continue
    const endDate = new Date(camp.endsAt)
    if (Number.isNaN(endDate.getTime())) continue

    const isExpired = endDate <= now
    const isExpiringSoon = !isExpired && endDate <= threeDaysFromNow
    if (!isExpired && !isExpiringSoon) continue

    const actionKey = isExpired
      ? 'campaign.expired_notified'
      : 'campaign.expiring_soon_notified'

    // Check de-duplication audit log so each campaign receives at most one warning and one expiry alert
    const existingLog = await payload.find({
      collection: 'audit-logs' as any,
      where: {
        and: [
          { action: { equals: actionKey } },
          { resourceType: { equals: 'campaign' } },
          { resourceId: { equals: String(camp.id) } },
        ],
      },
      limit: 1,
      overrideAccess: true,
    })

    if (isExpired) {
      expiredCount += 1
      await payload
        .update({
          collection: 'campaigns',
          id: camp.id,
          data: { _status: 'draft' } as any,
          overrideAccess: true,
        })
        .catch(() => {})

      try {
        const slots = await payload.find({
          collection: 'inventory-slots' as any,
          where: { activeCampaign: { equals: camp.id } },
          limit: 20,
          overrideAccess: true,
        })
        for (const slot of slots.docs as any[]) {
          await payload.update({
            collection: 'inventory-slots' as any,
            id: slot.id,
            data: { status: 'available', activeCampaign: null },
            overrideAccess: true,
          })
        }
      } catch {}
    }

    if (existingLog.docs.length > 0) continue

    const ownerObj = camp.createdBy && typeof camp.createdBy === 'object' ? camp.createdBy : null
    const ownerId = ownerObj ? ownerObj.id : camp.createdBy
    const orgId =
      camp.organization && typeof camp.organization === 'object'
        ? camp.organization.id
        : camp.organization
    let ownerEmail = ownerObj?.email
    let ownerName = ownerObj?.firstName

    if (!ownerEmail && ownerId) {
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

    if (ownerId) {
      await payload
        .create({
          collection: 'notifications' as any,
          data: {
            user: ownerId,
            ...(orgId ? { organization: orgId } : {}),
            title: isExpired ? 'Campaign Ended' : 'Campaign Expiring Soon',
            message: isExpired
              ? `Your campaign "${camp.name}" reached its end date and was paused. Renew anytime from your Dashboard.`
              : `Your campaign "${camp.name}" expires on ${endDate.toLocaleDateString('en-IN')}. Renew now to avoid downtime.`,
            type: 'warning',
            read: false,
          },
          overrideAccess: true,
        })
        .catch(() => {})
    }

    if (ownerEmail) {
      await sendCampaignExpiryEmail({
        to: ownerEmail,
        customerName: ownerName || ownerEmail.split('@')[0],
        campaignName: camp.name || `Campaign #${camp.id}`,
        endsAt: camp.endsAt,
        expired: isExpired,
      }).catch(() => {})

      if (isExpired) expiredSentCount += 1
      else warningSentCount += 1
    }

    await payload
      .create({
        collection: 'audit-logs' as any,
        data: {
          actorType: 'system',
          actorId: 'expiry-cron',
          actorEmail: 'notifications@pixelword.in',
          action: actionKey,
          resourceType: 'campaign',
          resourceId: String(camp.id),
          changes: { endsAt: camp.endsAt, expired: isExpired },
          status: 'success',
        },
        overrideAccess: true,
      })
      .catch(() => {})
  }

  return Response.json({
    ok: true,
    checked: published.docs.length,
    expiredCount,
    expiredSentCount,
    warningSentCount,
  })
}

export async function GET(request: Request) {
  return runExpirySweep(request)
}

export async function POST(request: Request) {
  return runExpirySweep(request)
}
