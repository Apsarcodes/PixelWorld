import type { Payload } from 'payload'

let lastSweepAt = 0
const SWEEP_COOLDOWN_MS = 60 * 1000 // Run DB expiry sweep at most once per minute per instance

export function isCampaignExpired(campaign: { endsAt?: string | Date | null }): boolean {
  if (!campaign?.endsAt) return false
  const ts = new Date(campaign.endsAt).getTime()
  if (Number.isNaN(ts)) return false
  return ts <= Date.now()
}

/**
 * Throttled background cleanup: moves expired published campaigns to draft
 * and releases expired slot occupies / reservations back to available.
 */
export async function sweepExpiredCampaignsAndSlots(payload: Payload): Promise<void> {
  const now = Date.now()
  if (now - lastSweepAt < SWEEP_COOLDOWN_MS) return
  lastSweepAt = now

  try {
    const nowIso = new Date(now).toISOString()

    const expiredCampaigns = await payload.find({
      collection: 'campaigns',
      draft: false,
      where: {
        and: [{ _status: { equals: 'published' } }, { endsAt: { less_than_equal: nowIso } }],
      },
      limit: 100,
      depth: 0,
      overrideAccess: true,
    })

    for (const camp of expiredCampaigns.docs as any[]) {
      if (!camp?.id || !camp?.endsAt || !isCampaignExpired(camp)) continue
      await payload
        .update({
          collection: 'campaigns',
          id: camp.id,
          data: { _status: 'draft' } as any,
          overrideAccess: true,
        })
        .catch(() => {})

      try {
        const occupiedSlots = await payload.find({
          collection: 'inventory-slots' as any,
          where: { activeCampaign: { equals: camp.id } },
          limit: 20,
          depth: 0,
          overrideAccess: true,
        })
        for (const slot of occupiedSlots.docs as any[]) {
          await payload
            .update({
              collection: 'inventory-slots' as any,
              id: slot.id,
              data: {
                status: 'available',
                activeCampaign: null,
                reservedBy: null,
                reservedUntil: null,
              },
              overrideAccess: true,
            })
            .catch(() => {})
        }
      } catch {}
    }

    // Release expired temporary reservation locks
    const expiredLocks = await payload.find({
      collection: 'inventory-slots' as any,
      where: {
        and: [
          { status: { equals: 'reserved' } },
          { reservedUntil: { less_than_equal: nowIso } },
        ],
      },
      limit: 100,
      depth: 0,
      overrideAccess: true,
    })

    for (const slot of expiredLocks.docs as any[]) {
      await payload
        .update({
          collection: 'inventory-slots' as any,
          id: slot.id,
          data: { status: 'available', reservedBy: null, reservedUntil: null },
          overrideAccess: true,
        })
        .catch(() => {})
    }
  } catch (err) {
    console.warn('[Expiry Sweep Notice]', err instanceof Error ? err.message : err)
  }
}
