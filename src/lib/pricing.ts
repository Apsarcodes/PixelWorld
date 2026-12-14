export type SizeCategory = 'small' | 'medium' | 'large'

export interface PricingOptions {
  city?: string
  sizeCategory?: SizeCategory
  width?: number
  height?: number
  durationDays?: number
  addons?: {
    whatsappCta?: boolean
    verifiedBadge?: boolean
    priorityPlacement?: boolean
    analyticsPro?: boolean
  }
}

export interface PricingBreakdown {
  city: string
  cityTier: 'Tier 1' | 'Tier 1.5' | 'Tier 2'
  cityMultiplier: number
  sizeCategory: SizeCategory
  dimensions: string
  durationDays: number
  durationDiscountPct: number
  basePriceDaily: number
  spaceRentalSubtotal: number
  addonsTotal: number
  activeAddons: Array<{ id: string; name: string; price: number }>
  subtotal: number
  gstRate: number
  gstAmount: number
  totalAmount: number
}

const CITY_TIERS: Record<string, { tier: 'Tier 1' | 'Tier 1.5' | 'Tier 2'; mult: number }> = {
  mumbai: { tier: 'Tier 1', mult: 1.4 },
  delhi: { tier: 'Tier 1', mult: 1.4 },
  bangalore: { tier: 'Tier 1', mult: 1.35 },
  bengaluru: { tier: 'Tier 1', mult: 1.35 },
  chennai: { tier: 'Tier 1.5', mult: 1.2 },
  hyderabad: { tier: 'Tier 1.5', mult: 1.2 },
  pune: { tier: 'Tier 1.5', mult: 1.15 },
  kolkata: { tier: 'Tier 2', mult: 1.0 },
  ahmedabad: { tier: 'Tier 2', mult: 1.0 },
  jaipur: { tier: 'Tier 2', mult: 1.0 },
  kochi: { tier: 'Tier 2', mult: 1.0 },
  lucknow: { tier: 'Tier 2', mult: 1.0 },
  chandigarh: { tier: 'Tier 2', mult: 1.0 },
}

export const SIZE_CONFIGS: Record<SizeCategory, { label: string; dims: string; width: number; height: number; baseDaily: number; mult: number }> = {
  small: { label: 'Small', dims: '100 × 100 px', width: 100, height: 100, baseDaily: 50, mult: 1.0 },
  medium: { label: 'Medium', dims: '200 × 200 px', width: 200, height: 200, baseDaily: 150, mult: 1.0 },
  large: { label: 'Large', dims: '400 × 200 px', width: 400, height: 200, baseDaily: 300, mult: 1.0 },
}

/**
 * Canonical pixel-area pricing for ALL cities and ALL canvas blocks:
 * - Small  (<= 20,000 px², e.g. 80x80, 100x100, 160x80, 80x240) -> ₹50/day
 * - Medium (<= 58,000 px², e.g. 160x160, 200x200, 240x160, 240x240) -> ₹150/day
 * - Large  (>  58,000 px², e.g. 320x240, 400x200, 320x320, 480x320) -> ₹300/day
 */
export function classifySlotByDimensions(
  width?: number | null,
  height?: number | null,
): {
  sizeCategory: SizeCategory
  baseDaily: number
  label: string
} {
  const w = Math.max(1, Number(width) || 200)
  const h = Math.max(1, Number(height) || 200)
  const area = w * h

  if (area <= 20000) {
    return { sizeCategory: 'small', baseDaily: SIZE_CONFIGS.small.baseDaily, label: 'Small' }
  }
  if (area <= 58000) {
    return { sizeCategory: 'medium', baseDaily: SIZE_CONFIGS.medium.baseDaily, label: 'Medium' }
  }
  return { sizeCategory: 'large', baseDaily: SIZE_CONFIGS.large.baseDaily, label: 'Large' }
}

const ADDON_PRICING: Record<string, { name: string; price: number }> = {
  whatsappCta: { name: 'Direct WhatsApp & Call Button', price: 99 },
  verifiedBadge: { name: 'Verified Advertiser Blue Badge', price: 149 },
  priorityPlacement: { name: 'Priority Canvas Hotspot Placement', price: 199 },
  analyticsPro: { name: 'Real-Time Analytics Pro & Heatmaps', price: 99 },
}

export function calculateDynamicPrice(options: PricingOptions = {}): PricingBreakdown {
  const city = options.city || 'Chennai'
  const durationDays = Math.max(1, Math.min(365, Number(options.durationDays) || 1))

  // Duration Discount
  let durationDiscountPct = 0
  if (durationDays >= 90) {
    durationDiscountPct = 25
  } else if (durationDays >= 60) {
    durationDiscountPct = 20
  } else if (durationDays >= 30) {
    durationDiscountPct = 15
  } else if (durationDays >= 14) {
    durationDiscountPct = 5
  }

  // Size base
  const sizeCategory: SizeCategory =
    options.sizeCategory === 'small' || options.sizeCategory === 'large'
      ? options.sizeCategory
      : 'medium'

  const selectedConfig = SIZE_CONFIGS[sizeCategory]
  const dims = selectedConfig.dims
  const basePriceDaily = selectedConfig.baseDaily

  // Transparent rate across all canvases
  const effectiveDailyRate = basePriceDaily
  const rawRentalTotal = effectiveDailyRate * durationDays
  const discountAmount = Math.round(rawRentalTotal * (durationDiscountPct / 100))
  const spaceRentalSubtotal = Math.max(0, rawRentalTotal - discountAmount)

  // Addons (optional power-ups for future enhancement, default 0)
  const activeAddons: Array<{ id: string; name: string; price: number }> = []
  let addonsTotal = 0

  if (options.addons) {
    for (const [key, enabled] of Object.entries(options.addons)) {
      if (enabled && ADDON_PRICING[key]) {
        activeAddons.push({
          id: key,
          name: ADDON_PRICING[key].name,
          price: ADDON_PRICING[key].price,
        })
        addonsTotal += ADDON_PRICING[key].price
      }
    }
  }

  const subtotal = spaceRentalSubtotal + addonsTotal
  const gstRate = 0.18
  const gstAmount = Math.round(subtotal * gstRate)
  const totalAmount = subtotal + gstAmount

  return {
    city,
    cityTier: 'Tier 1',
    cityMultiplier: 1.0,
    sizeCategory,
    dimensions: dims,
    durationDays,
    durationDiscountPct,
    basePriceDaily: effectiveDailyRate,
    spaceRentalSubtotal,
    addonsTotal,
    activeAddons,
    subtotal,
    gstRate,
    gstAmount,
    totalAmount,
  }
}

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

export function validateIndianGstin(rawGstin?: unknown): {
  valid: boolean
  gstin?: string
  error?: string
} {
  const gstin = String(rawGstin ?? '')
    .trim()
    .toUpperCase()
  if (!gstin) return { valid: true, gstin: undefined }
  if (!GSTIN_REGEX.test(gstin)) {
    return {
      valid: false,
      gstin,
      error: 'Enter a valid 15-character Indian GSTIN (e.g. 33AABCU9603R1ZM), or leave blank.',
    }
  }
  return { valid: true, gstin }
}
