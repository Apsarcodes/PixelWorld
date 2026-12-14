'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Layers, MapPin, Plus, Sparkles } from 'lucide-react'
import type { CanvasTile } from '@/types/pixelworld'
import { CITY_SEO_DATA } from '@/lib/seo'

const PREVIEW_CITIES = [
  { slug: 'mumbai', name: 'Mumbai', icon: '🌊' },
  { slug: 'bangalore', name: 'Bangalore', icon: '🌳' },
  { slug: 'delhi', name: 'Delhi NCR', icon: '🕌' },
  { slug: 'chennai', name: 'Chennai', icon: '🏛️' },
]

export function LandingCanvasPreview() {
  const [city, setCity] = useState('mumbai')
  const [tiles, setTiles] = useState<CanvasTile[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    fetch(`/api/inventory/slots?city=${encodeURIComponent(city)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.tiles)) {
          setTiles(data.tiles.slice(0, 12))
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [city])

  const cityMeta = CITY_SEO_DATA.find((c) => c.slug === city) || CITY_SEO_DATA[0]
  const liveCount = tiles.filter((t) => t.type === 'ad').length
  const availCount = tiles.filter((t) => t.type === 'available').length

  return (
    <div className="rounded-3xl border border-black/8 bg-card p-5 sm:p-7 shadow-xl">
      {/* Top toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-black/6">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-['JetBrains_Mono'] font-semibold text-[#00A882] uppercase tracking-wider mb-1">
            <span className="w-2 h-2 rounded-full bg-[#00A882] animate-pulse" />
            Live City Grid Snapshot
          </div>
          <h3 className="font-['Outfit'] font-bold text-lg sm:text-xl text-foreground">
            {cityMeta.icon} {cityMeta.name} Interactive Ad Grid
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PREVIEW_CITIES.map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => setCity(c.slug)}
              className={`px-3 py-1.5 rounded-xl text-xs font-['Outfit'] font-semibold transition-all cursor-pointer ${
                city === c.slug
                  ? 'bg-[#6C5FE6] text-white shadow-sm'
                  : 'bg-[#F0F2F8] text-muted-foreground hover:text-foreground'
              }`}
            >
              {c.icon} {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Mini grid representation of 100x100, 200x200, and 400x200 blocks */}
      <div className="mt-5 rounded-2xl border border-black/8 bg-[#ECF0FA] p-4 sm:p-5 relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none opacity-60"
          style={{
            backgroundImage:
              'linear-gradient(rgba(0,0,0,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.05) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />

        <div className="relative flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2 text-xs font-['JetBrains_Mono'] text-muted-foreground">
            <MapPin size={12} className="text-[#6C5FE6]" />
            <span>Zones: {cityMeta.highlights.slice(0, 3).join(' · ')}</span>
          </div>
          <span className="text-[11px] font-['JetBrains_Mono'] px-2.5 py-1 rounded-full bg-white/90 border border-black/6 text-foreground">
            {loading ? 'Syncing slots...' : `${availCount} open · ${liveCount} live`}
          </span>
        </div>

        <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-3 auto-rows-[96px]">
          {(tiles.length > 0
            ? tiles.slice(0, 8)
            : ([
                { id: 1, w: 200, h: 200, size: 'medium', price: 150, type: 'available' },
                { id: 2, w: 400, h: 200, size: 'large', price: 300, type: 'available' },
                { id: 3, w: 100, h: 100, size: 'small', price: 50, type: 'available' },
                { id: 4, w: 200, h: 200, size: 'medium', price: 150, type: 'available' },
                { id: 5, w: 100, h: 100, size: 'small', price: 50, type: 'available' },
                { id: 6, w: 200, h: 200, size: 'medium', price: 150, type: 'available' },
              ] as CanvasTile[])
          ).map((tile) => {
            const sizeKey = tile.size === 'small' || tile.w <= 100 ? 'small' : tile.size === 'large' || tile.w >= 400 ? 'large' : 'medium'
            const isWide = sizeKey === 'large'
            const isAd = tile.type === 'ad'

            return (
              <Link
                key={tile.id}
                href={`/canvas/${encodeURIComponent(city)}`}
                onClick={() => {
                  try {
                    sessionStorage.setItem(
                      'pixelworld_canvas_preset',
                      JSON.stringify({ size: sizeKey }),
                    )
                  } catch {}
                }}
                className={`rounded-xl p-3 flex flex-col justify-between transition-all group ${
                  isWide ? 'col-span-2' : 'col-span-1'
                } ${
                  isAd
                    ? 'bg-[#6C5FE6] text-white shadow-md hover:shadow-lg'
                    : 'bg-white/90 border-2 border-dashed border-[#6C5FE6]/25 hover:border-[#6C5FE6] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-['JetBrains_Mono'] px-1.5 py-0.5 rounded ${
                      isAd
                        ? 'bg-white/20 text-white'
                        : 'bg-[#EDF0F8] text-[#6C5FE6] font-semibold'
                    }`}
                  >
                    {tile.w}×{tile.h} px
                  </span>
                  {isAd ? (
                    <Sparkles size={12} className="text-white/80" />
                  ) : (
                    <Plus size={13} className="text-[#6C5FE6] group-hover:scale-110 transition-transform" />
                  )}
                </div>

                {isAd ? (
                  <div>
                    <div className="font-['Outfit'] font-bold text-xs truncate">
                      {tile.brand || 'Live Advertiser'}
                    </div>
                    <div className="text-[10px] opacity-80 truncate">
                      {tile.adTitle || 'Tap to view offer'}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-end justify-between">
                    <div>
                      <div className="font-['Outfit'] font-bold text-xs text-foreground group-hover:text-[#6C5FE6]">
                        Available
                      </div>
                      <div className="text-[10px] font-['JetBrains_Mono'] text-muted-foreground">
                        ₹{tile.price || (sizeKey === 'small' ? 50 : sizeKey === 'large' ? 300 : 150)}/day
                      </div>
                    </div>
                    <span className="text-[10px] font-['Outfit'] font-bold text-[#6C5FE6] opacity-0 group-hover:opacity-100 transition-opacity">
                      Pick →
                    </span>
                  </div>
                )}
              </Link>
            )
          })}
        </div>
      </div>

      {/* Bottom scale bar + CTA */}
      <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs font-['JetBrains_Mono'] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Layers size={13} className="text-[#6C5FE6]" />
            Formats:
          </span>
          <span>Small 100×100 (₹50/d)</span>
          <span>·</span>
          <span>Medium 200×200 (₹150/d)</span>
          <span>·</span>
          <span>Large 400×200 (₹300/d)</span>
        </div>

        <Link
          href={`/canvas/${encodeURIComponent(city)}`}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white text-xs font-['Outfit'] font-bold transition-all shrink-0"
        >
          Open Full {cityMeta.name} Canvas <ArrowRight size={14} />
        </Link>
      </div>
    </div>
  )
}
