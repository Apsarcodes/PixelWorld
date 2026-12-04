import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { getPayloadClient } from '@/lib/payload'
import type { CanvasTile } from '@/types/pixelworld'

function normalizeCityKey(raw: string): string {
  const clean = raw.toLowerCase().replace(/\s+ncr$/i, '').trim()
  if (clean === 'bengaluru') return 'bangalore'
  return clean
}

function generateAvailableGrid(city: string): CanvasTile[] {
  const slots: CanvasTile[] = []
  let id = 1
  const configs: Array<{ w: number; h: number; size: 'small' | 'medium' | 'large'; price: number }> = [
    { w: 200, h: 200, size: 'medium', price: 150 },
    { w: 400, h: 200, size: 'large', price: 300 },
    { w: 100, h: 100, size: 'small', price: 50 },
    { w: 200, h: 200, size: 'medium', price: 150 },
  ]

  for (let r = 0; r < 6; r++) {
    let currentX = 80
    const rowY = r * 260 + 80
    for (let c = 0; c < 5; c++) {
      const cfg = configs[(r + c) % configs.length]
      slots.push({
        id: id++,
        x: currentX,
        y: rowY,
        w: cfg.w,
        h: cfg.h,
        type: 'available',
        price: cfg.price,
        size: cfg.size,
        location: `${city}, India`,
        category: 'General',
      })
      currentX += cfg.w + 40
    }
  }
  return slots
}

function resolveCreativeUrl(creative: unknown): string | undefined {
  if (!creative || typeof creative !== 'object') return undefined
  const c = creative as Record<string, any>
  return c.externalURL || c.url || undefined
}

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`inventory_slots:${ip}`, { limit: 120, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 })
    }

    const { searchParams } = new URL(request.url)
    const rawCity = (searchParams.get('city') || 'Mumbai').trim()
    const normalizedCity = normalizeCityKey(rawCity)
    const cityLabel = rawCity.charAt(0).toUpperCase() + rawCity.slice(1)
    const category = searchParams.get('category') || 'All'
    const statusFilter = searchParams.get('status') || 'all'

    let tiles: CanvasTile[] = generateAvailableGrid(cityLabel)

    try {
      const payload = await getPayloadClient()

      const [dbSlots, liveCampaigns, verifiedPayments] = await Promise.all([
        payload.find({
          collection: 'inventory-slots' as any,
          limit: 5000,
          depth: 1,
          overrideAccess: true,
        }),
        payload.find({
          collection: 'campaigns',
          where: { _status: { equals: 'published' } },
          limit: 200,
          depth: 1,
          overrideAccess: true,
        }),
        payload.find({
          collection: 'payments' as any,
          where: { status: { equals: 'success' } },
          limit: 300,
          overrideAccess: true,
        }),
      ])

      const liveCampaignById: Record<string, any> = {}
      for (const camp of liveCampaigns.docs as any[]) {
        if (camp?.id !== null && camp?.id !== undefined) {
          liveCampaignById[String(camp.id)] = camp
        }
      }

      // Map campaignId -> city & explicit booked slotId from verified payments
      const campaignCityMap: Record<string, string> = {}
      const campaignSlotIdMap: Record<string, number> = {}
      for (const p of verifiedPayments.docs as any[]) {
        const cid = p.campaign && typeof p.campaign === 'object' ? p.campaign.id : p.campaign
        const pCity = p.metadata?.city
        const pSlotId = Number(p.metadata?.slotId)
        if (cid && pCity) {
          campaignCityMap[String(cid)] = normalizeCityKey(String(pCity))
        }
        if (cid && Number.isFinite(pSlotId) && pSlotId > 0) {
          campaignSlotIdMap[String(cid)] = pSlotId
        }
      }

      // Filter DB inventory slots matching the requested city
      const cityPrefix = normalizedCity.slice(0, 3).toUpperCase()
      const citySlots = (dbSlots.docs as any[]).filter((doc) => {
        const cityObj = doc.city && typeof doc.city === 'object' ? doc.city : null
        const docSlug = normalizeCityKey(String(cityObj?.slug || ''))
        const docName = normalizeCityKey(String(cityObj?.name || ''))
        if (docSlug && (docSlug === normalizedCity || docSlug.includes(normalizedCity))) return true
        if (docName && (docName === normalizedCity || docName.includes(normalizedCity))) return true
        if (
          typeof doc.slotIdentifier === 'string' &&
          doc.slotIdentifier.toUpperCase().startsWith(`${cityPrefix}-`)
        ) {
          return true
        }
        return false
      })

      // Collect tracked campaign IDs for analytics aggregation
      const campaignStats: Record<string, { views: number; clicks: number }> = {}
      const allTrackedCampaignIds = new Set<string>()
      for (const slot of citySlots) {
        const cid =
          slot.activeCampaign && typeof slot.activeCampaign === 'object'
            ? slot.activeCampaign.id
            : slot.activeCampaign
        if (cid) allTrackedCampaignIds.add(String(cid))
      }
      for (const camp of liveCampaigns.docs as any[]) {
        if (camp?.id !== null && camp?.id !== undefined) {
          allTrackedCampaignIds.add(String(camp.id))
        }
      }

      if (allTrackedCampaignIds.size > 0) {
        try {
          const analyticsLogs = await payload.find({
            collection: 'audit-logs' as any,
            where: {
              and: [
                { resourceType: { equals: 'campaign' } },
                { resourceId: { in: Array.from(allTrackedCampaignIds) } },
                {
                  or: [
                    { action: { equals: 'campaign.impression' } },
                    { action: { equals: 'campaign.click' } },
                  ],
                },
              ],
            },
            limit: 2000,
            overrideAccess: true,
          })

          for (const log of analyticsLogs.docs as any[]) {
            const cid = String(log.resourceId)
            if (!campaignStats[cid]) campaignStats[cid] = { views: 0, clicks: 0 }
            if (log.action === 'campaign.click') campaignStats[cid].clicks += 1
            else campaignStats[cid].views += 1
          }
        } catch {
          // Analytics aggregation failure must not hide live canvas slots
        }
      }

      if (citySlots.length > 0) {
        tiles = citySlots.map((doc: any, index: number) => {
          const rawActive = doc.activeCampaign
          const activeId =
            rawActive && typeof rawActive === 'object' ? rawActive.id : rawActive
          const campaign =
            rawActive && typeof rawActive === 'object'
              ? liveCampaignById[String(rawActive.id)] || rawActive
              : activeId
                ? liveCampaignById[String(activeId)] || null
                : null
          const isRealPublishedAd = Boolean(campaign && campaign._status === 'published')
          const campId = campaign?.id
          const realCounts = campId ? campaignStats[String(campId)] : undefined
          const creativeUrl = isRealPublishedAd ? resolveCreativeUrl(campaign.creative) : undefined

          return {
            id: Number(doc.id) || index + 1,
            campaignId: isRealPublishedAd ? campId : undefined,
            x: doc.x ?? (index % 10) * 260 + 80,
            y: doc.y ?? Math.floor(index / 10) * 220 + 80,
            w: doc.width ?? 200,
            h: doc.height ?? 200,
            type: isRealPublishedAd ? ('ad' as const) : ('available' as const),
            brand: isRealPublishedAd ? campaign.brandName || campaign.name : undefined,
            tagline: isRealPublishedAd ? campaign.description || campaign.callToAction : undefined,
            color: isRealPublishedAd ? doc.color || '#6C5FE6' : undefined,
            textColor: '#fff',
            emoji: isRealPublishedAd ? doc.emoji || '📢' : undefined,
            views: isRealPublishedAd ? String(realCounts?.views ?? Number(doc.views || 0)) : '0',
            clicks: isRealPublishedAd ? String(realCounts?.clicks ?? Number(doc.clicks || 0)) : '0',
            category: doc.category || 'General',
            adTitle: isRealPublishedAd ? campaign.headline || campaign.name : undefined,
            creativeUrl,
            location: `${cityLabel}, India`,
            phone: doc.phone,
            website: doc.website,
            price: doc.basePriceDaily || 150,
            size: doc.sizeCategory || 'medium',
          }
        })
      }

      // Overlay live campaigns matching this city if they were bound to a fallback slot
      const cityCampaigns = (liveCampaigns.docs as any[]).filter((campaign) => {
        const mappedCity = campaignCityMap[String(campaign.id)]
        if (!mappedCity) return false
        return mappedCity === normalizedCity || mappedCity.includes(normalizedCity)
      })

      if (cityCampaigns.length > 0) {
        cityCampaigns.forEach((campaign: any, idx: number) => {
          const alreadyPlaced = tiles.some((t) => String(t.campaignId) === String(campaign.id))
          if (!alreadyPlaced) {
            const bookedSlotId = campaignSlotIdMap[String(campaign.id)]
            const exactIdx = bookedSlotId
              ? tiles.findIndex((t) => Number(t.id) === bookedSlotId && t.type === 'available')
              : -1
            const targetIdx = exactIdx >= 0 ? exactIdx : tiles.findIndex((t) => t.type === 'available')
            const placeIdx = targetIdx >= 0 ? targetIdx : idx
            if (tiles[placeIdx]) {
              const counts = campaignStats[String(campaign.id)] || { views: 0, clicks: 0 }
              tiles[placeIdx] = {
                ...tiles[placeIdx],
                campaignId: campaign.id,
                type: 'ad',
                brand: campaign.brandName || campaign.name,
                adTitle: campaign.headline || campaign.name,
                tagline: campaign.description || campaign.callToAction,
                creativeUrl: resolveCreativeUrl(campaign.creative),
                color: '#6C5FE6',
                textColor: '#fff',
                emoji: '🚀',
                views: String(counts.views),
                clicks: String(counts.clicks),
                category: 'General',
              }
            }
          }
        })
      }
    } catch (err) {
      console.error('[Inventory Slots API Warning]', err)
    }

    let filtered = tiles
    if (category !== 'All') {
      filtered = filtered.filter(
        (t) => t.type === 'available' || t.category?.toLowerCase() === category.toLowerCase(),
      )
    }

    if (statusFilter === 'available') {
      filtered = filtered.filter((t) => t.type === 'available')
    } else if (statusFilter === 'active' || statusFilter === 'ad') {
      filtered = filtered.filter((t) => t.type === 'ad')
    }

    return Response.json({
      ok: true,
      city: cityLabel,
      tiles: filtered,
      total: filtered.length,
      adCount: filtered.filter((t) => t.type === 'ad').length,
      availableCount: filtered.filter((t) => t.type === 'available').length,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load inventory slots'
    return Response.json({ error: message }, { status: 500 })
  }
}
