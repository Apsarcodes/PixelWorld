'use client'

import React, { useEffect, useState } from 'react'
import { MapPin, ArrowUpRight, Sparkles } from 'lucide-react'
import type { CityCard } from '@/types/pixelworld'
import { CITY_SEO_DATA } from '@/lib/seo'

interface MetroPin {
  slug: string
  name: string
  state: string
  icon: string
  x: number
  y: number
  labelDx?: number
  labelDy?: number
  anchor?: 'start' | 'end' | 'middle'
}

const INDIA_METROS: MetroPin[] = [
  { slug: 'delhi', name: 'Delhi NCR', state: 'Delhi NCR', icon: '🕌', x: 179, y: 164, labelDx: 0, labelDy: -14, anchor: 'middle' },
  { slug: 'ahmedabad', name: 'Ahmedabad', state: 'Gujarat', icon: '🦁', x: 108, y: 251, labelDx: -12, labelDy: 4, anchor: 'end' },
  { slug: 'kolkata', name: 'Kolkata', state: 'West Bengal', icon: '🌉', x: 340, y: 258, labelDx: 12, labelDy: 4, anchor: 'start' },
  { slug: 'mumbai', name: 'Mumbai', state: 'Maharashtra', icon: '🌊', x: 116, y: 311, labelDx: -12, labelDy: -4, anchor: 'end' },
  { slug: 'pune', name: 'Pune', state: 'Maharashtra', icon: '🎓', x: 134, y: 325, labelDx: -12, labelDy: 12, anchor: 'end' },
  { slug: 'hyderabad', name: 'Hyderabad', state: 'Telangana', icon: '💎', x: 197, y: 339, labelDx: 12, labelDy: 4, anchor: 'start' },
  { slug: 'bangalore', name: 'Bangalore', state: 'Karnataka', icon: '🌳', x: 184, y: 408, labelDx: -12, labelDy: 6, anchor: 'end' },
  { slug: 'chennai', name: 'Chennai', state: 'Tamil Nadu', icon: '🏛️', x: 223, y: 406, labelDx: 12, labelDy: 6, anchor: 'start' },
]

const FALLBACK_CITIES: CityCard[] = CITY_SEO_DATA.map((c) => ({
  name: c.name,
  slug: c.slug,
  icon: c.icon,
  ads: 0,
  available: 30,
  availablePct: 100,
  totalSpaces: 30,
  occupancy: 0,
  impressions: 0,
  clicks: 0,
}))

// Accurate stylized vector boundary of India across viewBox 0 0 510 515
const INDIA_OUTLINE_PATH =
  'M 183 484 L 165 455 L 144 409 L 129 369 L 116 313 L 112 280 L 80 284 L 59 263 L 48 241 L 75 192 L 118 150 L 141 114 L 131 78 L 144 36 L 187 55 L 213 80 L 232 139 L 274 184 L 336 192 L 344 174 L 361 194 L 394 177 L 468 172 L 431 230 L 406 267 L 383 228 L 347 272 L 303 301 L 267 334 L 232 364 L 223 406 L 209 465 Z'

const NETWORK_LINKS: Array<[string, string]> = [
  ['delhi', 'ahmedabad'],
  ['delhi', 'kolkata'],
  ['delhi', 'hyderabad'],
  ['ahmedabad', 'mumbai'],
  ['mumbai', 'pune'],
  ['mumbai', 'hyderabad'],
  ['hyderabad', 'bangalore'],
  ['hyderabad', 'chennai'],
  ['hyderabad', 'kolkata'],
  ['bangalore', 'chennai'],
]

export function IndiaMap({ onCitySelect }: { onCitySelect: (citySlug: string) => void }) {
  const [cities, setCities] = useState<CityCard[]>(FALLBACK_CITIES)
  const [hovered, setHovered] = useState<string | null>(null)
  const [loadedLive, setLoadedLive] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/inventory/cities', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.cities) && data.cities.length > 0) {
          setCities(data.cities)
          setLoadedLive(true)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const statsBySlug = new Map(cities.map((c) => [(c.slug || c.name).toLowerCase(), c]))
  const totalLiveAds = cities.reduce((sum, c) => sum + (c.ads || 0), 0)
  const totalAvailable = cities.reduce((sum, c) => sum + (c.available || 0), 0)
  const totalSlots = cities.reduce((sum, c) => sum + (c.totalSpaces || 0), 0)

  const pinLookup = new Map(INDIA_METROS.map((m) => [m.slug, m]))

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-center">
      {/* Left: Accurate India SVG Map */}
      <div className="lg:col-span-7 relative rounded-2xl border border-[#6C5FE6]/12 bg-gradient-to-br from-[#F4F7FF] via-[#EEF3FF] to-[#E6EEFF] overflow-hidden p-3 sm:p-4">
        <div className="flex items-center justify-between px-2 pt-1 pb-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-['JetBrains_Mono'] font-semibold text-[#6C5FE6]">
            <MapPin size={12} />
            INDIA METRO NETWORK · 8 CITIES
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-['JetBrains_Mono'] text-muted-foreground">
            <span className={`w-2 h-2 rounded-full ${loadedLive ? 'bg-[#00A882]' : 'bg-[#6C5FE6]'}`} />
            {totalLiveAds} Live Ads · {totalAvailable}/{totalSlots} Open
          </div>
        </div>

        <svg viewBox="0 0 510 515" className="w-full max-h-[430px] mx-auto select-none">
          <defs>
            <linearGradient id="indiaFillGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="rgba(108,95,230,0.16)" />
              <stop offset="100%" stopColor="rgba(0,168,130,0.14)" />
            </linearGradient>
            <filter id="pinGlow">
              <feGaussianBlur stdDeviation="2.5" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Background technical grid */}
          {Array.from({ length: 11 }).map((_, i) => (
            <line
              key={`h-${i}`}
              x1="0"
              y1={i * 50}
              x2="510"
              y2={i * 50}
              stroke="rgba(108,95,230,0.06)"
              strokeWidth="1"
            />
          ))}
          {Array.from({ length: 11 }).map((_, i) => (
            <line
              key={`v-${i}`}
              x1={i * 50}
              y1="0"
              x2={i * 50}
              y2="515"
              stroke="rgba(108,95,230,0.06)"
              strokeWidth="1"
            />
          ))}

          {/* India silhouette */}
          <path
            d={INDIA_OUTLINE_PATH}
            fill="url(#indiaFillGrad)"
            stroke="rgba(108,95,230,0.38)"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />

          {/* Inter-metro routes */}
          {NETWORK_LINKS.map(([fromSlug, toSlug]) => {
            const a = pinLookup.get(fromSlug)
            const b = pinLookup.get(toSlug)
            if (!a || !b) return null
            const highlighted = hovered === fromSlug || hovered === toSlug
            return (
              <line
                key={`${fromSlug}-${toSlug}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={highlighted ? 'rgba(108,95,230,0.5)' : 'rgba(108,95,230,0.18)'}
                strokeWidth={highlighted ? 1.4 : 0.9}
                strokeDasharray="4 4"
              />
            )
          })}

          {/* Interactive 8 Metro City Pins */}
          {INDIA_METROS.map((metro) => {
            const live = statsBySlug.get(metro.slug)
            const adsCount = live?.ads ?? 0
            const isActive = adsCount > 0
            const color = isActive ? '#6C5FE6' : '#00A882'
            const isHovered = hovered === metro.slug
            const r = isActive ? 7.5 : 5.5

            return (
              <g
                key={metro.slug}
                onClick={() => onCitySelect(metro.slug)}
                onMouseEnter={() => setHovered(metro.slug)}
                onMouseLeave={() => setHovered(null)}
                style={{ cursor: 'pointer' }}
              >
                {isActive && (
                  <circle
                    cx={metro.x}
                    cy={metro.y}
                    r={r * 2.2}
                    fill="none"
                    stroke="#6C5FE6"
                    strokeWidth="1.2"
                    opacity="0.35"
                  >
                    <animate
                      attributeName="r"
                      values={`${r * 1.3};${r * 3};${r * 1.3}`}
                      dur="2.8s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="0.5;0;0.5"
                      dur="2.8s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}

                <circle
                  cx={metro.x}
                  cy={metro.y}
                  r={isHovered ? r + 2.5 : r}
                  fill={color}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  filter="url(#pinGlow)"
                />

                <text
                  x={metro.x + (metro.labelDx || 0)}
                  y={metro.y + (metro.labelDy || 0)}
                  textAnchor={metro.anchor || 'middle'}
                  fill={isHovered ? '#6C5FE6' : '#1E293B'}
                  fontSize="11.5"
                  fontFamily="Outfit, sans-serif"
                  fontWeight={isHovered || isActive ? '700' : '600'}
                >
                  {metro.name}
                </text>
              </g>
            )
          })}
        </svg>

        {/* Legend bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-2 border-t border-black/5 text-xs">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#6C5FE6]" />
              <span className="text-muted-foreground font-['JetBrains_Mono'] text-[11px]">
                Live Ads Active
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#00A882]" />
              <span className="text-muted-foreground font-['JetBrains_Mono'] text-[11px]">
                Open Inventory
              </span>
            </div>
          </div>
          <span className="text-[11px] text-[#6C5FE6] font-['Outfit'] font-semibold">
            Click any city to open its live canvas →
          </span>
        </div>
      </div>

      {/* Right: Real-time 8 Metro Status List */}
      <div className="lg:col-span-5 space-y-2.5">
        <div className="flex items-center justify-between mb-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-['Outfit'] font-bold text-foreground uppercase tracking-wider">
            <Sparkles size={13} className="text-[#6C5FE6]" />
            Live Metro Availability
          </div>
          <span className="text-[11px] font-['JetBrains_Mono'] text-muted-foreground">
            From ₹50/day
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
          {INDIA_METROS.map((metro) => {
            const live = statsBySlug.get(metro.slug)
            const adsCount = live?.ads ?? 0
            const available = live?.available ?? 30
            const total = live?.totalSpaces ?? 30
            const isHovered = hovered === metro.slug

            return (
              <button
                key={metro.slug}
                type="button"
                onClick={() => onCitySelect(metro.slug)}
                onMouseEnter={() => setHovered(metro.slug)}
                onMouseLeave={() => setHovered(null)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  isHovered
                    ? 'border-[#6C5FE6]/45 bg-[#6C5FE6]/6 shadow-sm'
                    : 'border-black/6 bg-[#F8FAFC] hover:border-[#6C5FE6]/30'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-base">{metro.icon}</span>
                  <div className="min-w-0">
                    <div className="text-sm font-['Outfit'] font-bold text-foreground truncate">
                      {metro.name}
                    </div>
                    <div className="text-[11px] font-['JetBrains_Mono'] text-muted-foreground">
                      {metro.state}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right">
                    <div
                      className={`text-xs font-['JetBrains_Mono'] font-bold ${
                        adsCount > 0 ? 'text-[#6C5FE6]' : 'text-[#00A882]'
                      }`}
                    >
                      {adsCount > 0 ? `${adsCount} Live` : 'Available'}
                    </div>
                    <div className="text-[10px] font-['JetBrains_Mono'] text-muted-foreground">
                      {available}/{total} open
                    </div>
                  </div>
                  <ArrowUpRight size={14} className="text-muted-foreground" />
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
