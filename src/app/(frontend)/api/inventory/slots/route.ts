import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { getPayloadClient } from '@/lib/payload'
import { isOwnerEmail } from '@/constants/auth'
import { isCampaignExpired, sweepExpiredCampaignsAndSlots } from '@/lib/campaigns/expiry'
import { classifySlotByDimensions } from '@/lib/pricing'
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

const relationshipId = (val: unknown): string | number | null => {
  if (typeof val === 'string' || typeof val === 'number') return val
  if (val && typeof val === 'object' && 'id' in val) {
    const id = (val as { id?: unknown }).id
    return typeof id === 'string' || typeof id === 'number' ? id : null
  }
  return null
}

// In-memory short-lived caches to keep public /canvas responses fast
let cachedCities: { ts: number; map: Record<string, { id: string | number; name: string; slug: string }> } | null = null
const CITY_CACHE_MS = 10 * 60 * 1000

const analyticsCache = new Map<string, { ts: number; stats: Record<string, { views: number; clicks: number }> }>()
const ANALYTICS_CACHE_MS = 10 * 1000

async function getCityEntry(payload: any, normalizedCity: string) {
  const now = Date.now()
  if (!cachedCities || now - cachedCities.ts > CITY_CACHE_MS) {
    const res = await payload.find({
      collection: 'cities' as any,
      limit: 50,
      depth: 0,
      overrideAccess: true,
    })
    const map: Record<string, { id: string | number; name: string; slug: string }> = {}
    for (const c of res.docs as any[]) {
      const slug = normalizeCityKey(String(c.slug || c.name || ''))
      const nameKey = normalizeCityKey(String(c.name || ''))
      const entry = { id: c.id, name: String(c.name), slug }
      if (slug) map[slug] = entry
      if (nameKey) map[nameKey] = entry
    }
    cachedCities = { ts: now, map }
  }
  return cachedCities.map[normalizedCity] || null
}

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`inventory_slots:${ip}`, { limit: 150, windowMs: 60000 })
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
      const nowIso = new Date().toISOString()

      // Non-blocking throttled sweep of expired campaigns & expired slot locks
      void sweepExpiredCampaignsAndSlots(payload)

      const cityEntry = await getCityEntry(payload, normalizedCity)

      // Lightweight depth:0 queries scoped to the active city + currently live unexpired campaigns
      const [dbSlots, liveCampaigns, verifiedPayments] = await Promise.all([
        payload.find({
          collection: 'inventory-slots' as any,
          ...(cityEntry
            ? { where: { city: { equals: cityEntry.id } } }
            : {}),
          limit: cityEntry ? 500 : 1000,
          depth: 0,
          overrideAccess: true,
        }),
        payload.find({
          collection: 'campaigns',
          where: {
            and: [
              { _status: { equals: 'published' } },
              { endsAt: { greater_than: nowIso } },
            ],
          },
          limit: 100,
          depth: 0,
          overrideAccess: true,
        }),
        payload.find({
          collection: 'payments' as any,
          where: { status: { equals: 'success' } },
          limit: 300,
          depth: 0,
          overrideAccess: true,
        }),
      ])

      // Only campaigns with verified non-zero payment settlement can occupy live canvas slots
      const settledCampaignIds = new Set<string>()
      const campaignCityMap: Record<string, string> = {}
      const campaignSlotIdMap: Record<string, number> = {}

      for (const p of verifiedPayments.docs as any[]) {
        if ((Number(p.amount) || 0) <= 0) continue
        const cid = relationshipId(p.campaign)
        if (!cid) continue
        settledCampaignIds.add(String(cid))
        const pCity = p.metadata?.city
        const pSlotId = Number(p.metadata?.slotId)
        if (pCity) {
          campaignCityMap[String(cid)] = normalizeCityKey(String(pCity))
        }
        if (Number.isFinite(pSlotId) && pSlotId > 0) {
          campaignSlotIdMap[String(cid)] = pSlotId
        }
      }

      const livePaidCampaignById: Record<string, any> = {}
      for (const camp of liveCampaigns.docs as any[]) {
        if (
          camp?.id !== null &&
          camp?.id !== undefined &&
          !isCampaignExpired(camp) &&
          settledCampaignIds.has(String(camp.id))
        ) {
          livePaidCampaignById[String(camp.id)] = camp
        }
      }

      const cityPrefix = normalizedCity.slice(0, 3).toUpperCase()
      const citySlots = cityEntry
        ? (dbSlots.docs as any[])
        : (dbSlots.docs as any[]).filter(
            (doc) =>
              typeof doc.slotIdentifier === 'string' &&
              doc.slotIdentifier.toUpperCase().startsWith(`${cityPrefix}-`),
          )

      // Determine which live campaigns appear in this city
      const relevantCampaigns = new Map<string, any>()
      for (const slot of citySlots) {
        const cid = relationshipId(slot.activeCampaign)
        if (cid && livePaidCampaignById[String(cid)]) {
          relevantCampaigns.set(String(cid), livePaidCampaignById[String(cid)])
        }
      }
      for (const [cid, camp] of Object.entries(livePaidCampaignById)) {
        const mappedCity = campaignCityMap[cid]
        if (mappedCity && (mappedCity === normalizedCity || mappedCity.includes(normalizedCity))) {
          relevantCampaigns.set(cid, camp)
        }
      }

      const mediaIds = Array.from(
        new Set(
          Array.from(relevantCampaigns.values())
            .map((c) => relationshipId(c.creative))
            .filter((id): id is string | number => id !== null),
        ),
      )

      const mediaUrlById: Record<string, string> = {}
      if (mediaIds.length > 0) {
        try {
          const mediaRes = await payload.find({
            collection: 'media',
            where: { id: { in: mediaIds } },
            limit: mediaIds.length,
            depth: 0,
            overrideAccess: true,
          })
          for (const m of mediaRes.docs as any[]) {
            const url = m.externalURL || m.url
            if (url) mediaUrlById[String(m.id)] = url
          }
        } catch {}
      }

      // Fast cached analytics lookup only for active ads currently in this city
      let campaignStats: Record<string, { views: number; clicks: number }> = {}
      const relevantIds = Array.from(relevantCampaigns.keys())
      if (relevantIds.length > 0) {
        const cachedAnalytics = analyticsCache.get(normalizedCity)
        if (cachedAnalytics && Date.now() - cachedAnalytics.ts < ANALYTICS_CACHE_MS) {
          campaignStats = cachedAnalytics.stats
        } else {
          try {
            const analyticsLogs = await payload.find({
              collection: 'audit-logs' as any,
              where: {
                and: [
                  { resourceType: { equals: 'campaign' } },
                  { resourceId: { in: relevantIds } },
                  {
                    or: [
                      { action: { equals: 'campaign.impression' } },
                      { action: { equals: 'campaign.click' } },
                    ],
                  },
                ],
              },
              limit: 1000,
              depth: 0,
              overrideAccess: true,
            })

            for (const log of analyticsLogs.docs as any[]) {
              if (log.actorType === 'admin' || isOwnerEmail(log.actorEmail)) continue
              const cid = String(log.resourceId)
              if (!campaignStats[cid]) campaignStats[cid] = { views: 0, clicks: 0 }
              if (log.action === 'campaign.click') campaignStats[cid].clicks += 1
              else campaignStats[cid].views += 1
            }
            analyticsCache.set(normalizedCity, { ts: Date.now(), stats: campaignStats })
          } catch {}
        }
      }

      if (citySlots.length > 0) {
        tiles = citySlots.map((doc: any, index: number) => {
          const activeId = relationshipId(doc.activeCampaign)
          const campaign = activeId ? livePaidCampaignById[String(activeId)] : null
          const isRealPublishedAd = Boolean(campaign)
          const campId = campaign?.id
          const mediaId = campaign ? relationshipId(campaign.creative) : null
          const creativeUrl = mediaId ? mediaUrlById[String(mediaId)] : undefined
          const realCounts = campId ? campaignStats[String(campId)] : undefined

          const w = doc.width ?? 200
          const h = doc.height ?? 200
          const slotPricing = classifySlotByDimensions(w, h)

          return {
            id: Number(doc.id) || index + 1,
            campaignId: isRealPublishedAd ? campId : undefined,
            x: doc.x ?? (index % 10) * 260 + 80,
            y: doc.y ?? Math.floor(index / 10) * 220 + 80,
            w,
            h,
            type: isRealPublishedAd ? ('ad' as const) : ('available' as const),
            brand: isRealPublishedAd ? campaign.brandName || campaign.name : undefined,
            tagline: isRealPublishedAd ? campaign.description || campaign.callToAction : undefined,
            color: isRealPublishedAd ? doc.color || '#6C5FE6' : undefined,
            textColor: '#fff',
            emoji: isRealPublishedAd ? doc.emoji || '📢' : undefined,
            views: isRealPublishedAd ? String(realCounts?.views ?? 0) : '0',
            clicks: isRealPublishedAd ? String(realCounts?.clicks ?? 0) : '0',
            category: doc.category || 'General',
            adTitle: isRealPublishedAd ? campaign.headline || campaign.name : undefined,
            creativeUrl,
            startsAt: isRealPublishedAd ? campaign.startsAt : undefined,
            endsAt: isRealPublishedAd ? campaign.endsAt : undefined,
            location: `${cityLabel}, India`,
            phone: doc.phone,
            website: doc.website,
            price: slotPricing.baseDaily,
            size: slotPricing.sizeCategory,
          }
        })
      }

      // Overlay any active paid city campaign not directly bound via slot.activeCampaign
      const fallbackCityCampaigns = Array.from(relevantCampaigns.values()).filter((campaign) => {
        const mappedCity = campaignCityMap[String(campaign.id)]
        return mappedCity && (mappedCity === normalizedCity || mappedCity.includes(normalizedCity))
      })

      if (fallbackCityCampaigns.length > 0) {
        fallbackCityCampaigns.forEach((campaign: any, idx: number) => {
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
              const mediaId = relationshipId(campaign.creative)
              tiles[placeIdx] = {
                ...tiles[placeIdx],
                campaignId: campaign.id,
                type: 'ad',
                brand: campaign.brandName || campaign.name,
                adTitle: campaign.headline || campaign.name,
                tagline: campaign.description || campaign.callToAction,
                creativeUrl: mediaId ? mediaUrlById[String(mediaId)] : undefined,
                startsAt: campaign.startsAt,
                endsAt: campaign.endsAt,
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
