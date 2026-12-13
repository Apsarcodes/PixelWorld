import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { getPayloadClient } from '@/lib/payload'
import { CITY_SEO_DATA } from '@/lib/seo'
import { isOwnerEmail } from '@/constants/auth'
import { isCampaignExpired, sweepExpiredCampaignsAndSlots } from '@/lib/campaigns/expiry'

const DEFAULT_CITY_SPACES = 30 // Matches generateAvailableGrid(6x5) in /api/inventory/slots

function normalizeCityKey(raw: string): string {
  const clean = raw.toLowerCase().replace(/\s+ncr$/i, '').trim()
  if (clean === 'bengaluru') return 'bangalore'
  return clean
}

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`cities:${ip}`, { limit: 120, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 })
    }

    const { searchParams } = new URL(request.url)
    const search = (searchParams.get('search') || '').toLowerCase().trim()

    const payload = await getPayloadClient()
    const nowIso = new Date().toISOString()
    void sweepExpiredCampaignsAndSlots(payload)

    const [dbCities, dbSlots, publishedCampaigns, verifiedPayments, analyticsLogs] =
      await Promise.all([
        payload.find({
          collection: 'cities' as any,
          limit: 50,
          where: { active: { equals: true } },
          depth: 0,
          overrideAccess: true,
        }),
        payload.find({
          collection: 'inventory-slots' as any,
          limit: 5000,
          depth: 1,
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
          limit: 200,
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
        payload.find({
          collection: 'audit-logs' as any,
          where: {
            or: [
              { action: { equals: 'campaign.impression' } },
              { action: { equals: 'campaign.click' } },
            ],
          },
          limit: 2000,
          depth: 0,
          overrideAccess: true,
        }),
      ])

    const settledSet = new Set(
      (verifiedPayments.docs as any[])
        .filter((p) => (Number(p.amount) || 0) > 0 && p.campaign)
        .map((p) => String(typeof p.campaign === 'object' ? p.campaign.id : p.campaign)),
    )

    const publishedSet = new Set(
      (publishedCampaigns.docs as any[])
        .filter((c) => !isCampaignExpired(c) && settledSet.has(String(c.id)))
        .map((c) => String(c.id)),
    )

    // Map campaignId -> normalized city from verified payments & occupied slots
    const campaignCityMap: Record<string, string> = {}
    for (const p of verifiedPayments.docs as any[]) {
      const cid = p.campaign && typeof p.campaign === 'object' ? p.campaign.id : p.campaign
      const pCity = p.metadata?.city
      if (cid && pCity && publishedSet.has(String(cid))) {
        campaignCityMap[String(cid)] = normalizeCityKey(String(pCity))
      }
    }

    const citySlotMap: Record<string, { total: number; occupiedIds: Set<string> }> = {}
    for (const slot of dbSlots.docs as any[]) {
      const cityObj = slot.city && typeof slot.city === 'object' ? slot.city : null
      const rawCity =
        cityObj?.slug ||
        cityObj?.name ||
        (typeof slot.slotIdentifier === 'string' ? slot.slotIdentifier.split('-')[0] : '')
      const key = normalizeCityKey(String(rawCity || ''))
      if (!key) continue

      // Match 3-char prefix if cityId/slug came from CHN/MUM/BLR/DEL/HYD/PUN/KOL/AHM
      const resolvedKey =
        CITY_SEO_DATA.find(
          (c) => c.slug === key || c.slug.slice(0, 3) === key || normalizeCityKey(c.name) === key,
        )?.slug || key

      if (!citySlotMap[resolvedKey]) {
        citySlotMap[resolvedKey] = { total: 0, occupiedIds: new Set<string>() }
      }
      citySlotMap[resolvedKey].total += 1
      const activeCid =
        slot.activeCampaign && typeof slot.activeCampaign === 'object'
          ? slot.activeCampaign.id
          : slot.activeCampaign
      if (activeCid && publishedSet.has(String(activeCid))) {
        citySlotMap[resolvedKey].occupiedIds.add(String(activeCid))
        campaignCityMap[String(activeCid)] = resolvedKey
      }
    }

    // Add published campaigns mapped via payment city metadata even if using grid fallback slots
    for (const [cid, cityKey] of Object.entries(campaignCityMap)) {
      if (!citySlotMap[cityKey]) {
        citySlotMap[cityKey] = { total: DEFAULT_CITY_SPACES, occupiedIds: new Set<string>() }
      }
      citySlotMap[cityKey].occupiedIds.add(cid)
    }

    // Aggregate real impressions and clicks per city from audit-logs (excluding admins)
    const cityAnalytics: Record<string, { impressions: number; clicks: number }> = {}
    for (const log of analyticsLogs.docs as any[]) {
      if (log.actorType === 'admin' || isOwnerEmail(log.actorEmail)) continue
      const cid = String(log.resourceId || '')
      const logCity = log.changes?.city
        ? normalizeCityKey(String(log.changes.city))
        : campaignCityMap[cid] || ''
      const resolvedCity =
        CITY_SEO_DATA.find((c) => c.slug === logCity || normalizeCityKey(c.name) === logCity)
          ?.slug || logCity
      if (!resolvedCity) continue
      if (!cityAnalytics[resolvedCity]) cityAnalytics[resolvedCity] = { impressions: 0, clicks: 0 }
      if (log.action === 'campaign.click') cityAnalytics[resolvedCity].clicks += 1
      else cityAnalytics[resolvedCity].impressions += 1
    }

    const baseCatalog =
      dbCities.docs.length > 0
        ? dbCities.docs.map((doc: any) => ({
            name: String(doc.name),
            slug: normalizeCityKey(String(doc.slug || doc.name)),
            icon: String(doc.icon || '🏛️'),
            country: String(doc.country || 'India'),
            configuredTotal: Number(doc.totalSpaces) || DEFAULT_CITY_SPACES,
          }))
        : CITY_SEO_DATA.map((c) => ({
            name: c.name,
            slug: c.slug,
            icon: c.icon,
            country: 'India',
            configuredTotal: DEFAULT_CITY_SPACES,
          }))

    let cities = baseCatalog.map((entry) => {
      const slotInfo = citySlotMap[entry.slug]
      const totalSpaces =
        slotInfo && slotInfo.total > 0 ? slotInfo.total : entry.configuredTotal || DEFAULT_CITY_SPACES
      const ads = slotInfo ? slotInfo.occupiedIds.size : 0
      const available = Math.max(0, totalSpaces - ads)
      const occupancy = Math.min(100, Math.round((ads / Math.max(1, totalSpaces)) * 100))
      const availablePct = Math.max(0, 100 - occupancy)
      const metrics = cityAnalytics[entry.slug] || { impressions: 0, clicks: 0 }

      return {
        name: entry.name,
        slug: entry.slug,
        icon: entry.icon,
        country: entry.country,
        totalSpaces,
        ads,
        available,
        availablePct,
        occupancy,
        impressions: metrics.impressions,
        clicks: metrics.clicks,
      }
    })

    if (search) {
      cities = cities.filter(
        (c) => c.name.toLowerCase().includes(search) || c.slug.toLowerCase().includes(search),
      )
    }

    const totalAds = cities.reduce((acc, c) => acc + c.ads, 0)
    const totalAvailable = cities.reduce((acc, c) => acc + c.available, 0)
    const totalCapacity = cities.reduce((acc, c) => acc + c.totalSpaces, 0)
    const avgOccupancy =
      totalCapacity > 0 ? Math.round((totalAds / totalCapacity) * 100) : 0
    const totalImpressions = cities.reduce((acc, c) => acc + c.impressions, 0)
    const totalClicks = cities.reduce((acc, c) => acc + c.clicks, 0)

    return Response.json({
      ok: true,
      cities,
      total: cities.length,
      totals: {
        totalAds,
        totalAvailable,
        avgOccupancy,
        totalImpressions,
        totalClicks,
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load cities'
    return Response.json({ error: message }, { status: 500 })
  }
}
