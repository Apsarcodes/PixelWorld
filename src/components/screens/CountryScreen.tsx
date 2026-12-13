import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Search,
  MapPin,
  ChevronRight,
  TrendingUp,
  Shield,
  Users,
  Eye,
  Plus,
  Megaphone,
  Grid3X3,
  Star,
  Loader2,
} from 'lucide-react'
import type { Screen, CityCard } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn, Badge, StatCard } from '@/components/common/UIComponents'
import { CITY_SEO_DATA } from '@/lib/seo'

const INITIAL_CITY_CARDS: CityCard[] = CITY_SEO_DATA.map((c) => ({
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

export function CountryScreen({
  onNavigate,
  onSelectCity,
}: {
  onNavigate: (s: Screen) => void
  onSelectCity?: (city: string) => void
}) {
  const [cities, setCities] = useState<CityCard[]>(INITIAL_CITY_CARDS)
  const [totals, setTotals] = useState<{
    totalAds: number
    totalAvailable: number
    avgOccupancy: number
    totalImpressions: number
    totalClicks: number
  } | null>(null)
  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let isMounted = true
    setIsLoading(true)
    fetch('/api/inventory/cities', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && data?.cities && data.cities.length > 0) {
          setCities(data.cities)
          if (data.totals) setTotals(data.totals)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })
    return () => {
      isMounted = false
    }
  }, [])

  const filteredCities = cities.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  )

  const totalAds = totals ? totals.totalAds : cities.reduce((acc, c) => acc + (c.ads || 0), 0)
  const totalAvailable = totals ? totals.totalAvailable : cities.reduce((acc, c) => acc + (c.available ?? 30), 0)
  const avgOccupancy = totals
    ? totals.avgOccupancy
    : Math.round(cities.reduce((acc, c) => acc + (c.occupancy || 0), 0) / (cities.length || 1))
  const totalImpressions = (
    totals ? totals.totalImpressions : cities.reduce((acc, c) => acc + (c.impressions || 0), 0)
  ).toLocaleString('en-IN')
  return (
    <div className="min-h-screen bg-background">
      <header className="flex items-center justify-between px-8 py-4 border-b border-black/6 bg-[rgba(245,247,252,0.95)] backdrop-blur-xl sticky top-0 z-50">
        <div className="flex items-center gap-4">
          <button
            onClick={() => onNavigate('landing')}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm font-['Outfit'] cursor-pointer"
          >
            <ArrowLeft size={16} /> Back to Home
          </button>
          <div className="w-px h-5 bg-black/10" />
          <PwLogo />
        </div>
        <nav className="hidden md:flex items-center gap-2 text-sm text-muted-foreground font-['Outfit']">
          <button
            onClick={() => onNavigate('landing')}
            className="hover:text-foreground transition-colors cursor-pointer"
          >
            Home
          </button>
          <ChevronRight size={14} />
          <span className="text-foreground font-semibold">India</span>
        </nav>
        <div className="flex items-center gap-3">
          <GhostBtn small onClick={() => onNavigate('canvas')}>
            Explore Canvas
          </GhostBtn>
          <PrimaryBtn small onClick={() => onNavigate('canvas')}>
            Post Your Ad
          </PrimaryBtn>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-8 py-10">
        {/* Header */}
        <div className="flex items-start justify-between mb-10">
          <div>
            <button
              onClick={() => onNavigate('landing')}
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-4 text-sm font-['Outfit']"
            >
              <ArrowLeft size={16} /> Back to India Overview
            </button>
            <div className="flex items-center gap-4">
              <div className="text-5xl">🇮🇳</div>
              <div>
                <h1 className="font-['Outfit'] font-black text-5xl text-foreground leading-tight">
                  India
                </h1>
                <p className="text-muted-foreground font-['Inter'] mt-1">
                  Choose a city to explore its advertising canvas
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search city, business or ad..."
                className="bg-card border border-black/8 rounded-xl pl-9 pr-4 py-2.5 text-sm font-['Outfit'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]/50 w-72"
              />
            </div>
          </div>
        </div>

        {/* Country stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
          <StatCard
            label="Active Ads"
            value={totalAds.toLocaleString()}
            sub="Live across canvases"
            icon={Megaphone}
            accent
          />
          <StatCard label="Available Spaces" value={totalAvailable.toLocaleString()} icon={Grid3X3} />
          <StatCard label="Avg. Occupancy" value={`${avgOccupancy}%`} icon={Users} />
          <StatCard
            label="Tracked Impressions"
            value={isLoading ? '...' : totalImpressions}
            sub="live across canvases"
            icon={Eye}
          />
        </div>

        {/* City grid */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-['Outfit'] font-bold text-2xl text-foreground">Top Cities</h2>
          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-['JetBrains_Mono']">
              <Loader2 size={12} className="animate-spin text-[#6C5FE6]" /> Updating live availability...
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredCities.map((city) => (
            <div
              key={city.name}
              className="rounded-2xl border border-black/6 bg-card hover:border-[#6C5FE6]/30 hover:bg-[#6C5FE6]/5 transition-all cursor-pointer group p-6"
              onClick={() => {
                if (onSelectCity) {
                  onSelectCity(city.slug || city.name.toLowerCase())
                } else {
                  onNavigate('canvas')
                }
              }}
            >
              <div className="text-3xl mb-4">{city.icon}</div>
              <h3 className="font-['Outfit'] font-bold text-xl text-foreground mb-4">
                {city.name}
              </h3>
              <div className="space-y-2 mb-5">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                    Active Ads
                  </span>
                  <span className="text-sm font-['Outfit'] font-bold text-[#6C5FE6]">
                    {city.ads.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                    Open Spaces
                  </span>
                  <span className="text-sm font-['Outfit'] font-bold text-[#00A882]">
                    {isLoading ? '...' : `${city.available} slots`}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                    Availability
                  </span>
                  <span className="text-xs font-['JetBrains_Mono'] text-muted-foreground">
                    {isLoading ? '...' : `${city.availablePct ?? 100}% free`}
                  </span>
                </div>
              </div>
              {/* Occupancy bar */}
              <div className="w-full h-1.5 rounded-full bg-black/5 overflow-hidden mb-4">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#6C5FE6] to-[#00A882]"
                  style={{ width: `${city.occupancy}%` }}
                />
              </div>
              <div className="flex items-center justify-between">
                <Link
                  href={`/cities/${city.slug || city.name.toLowerCase().replace(/\s+/g, '-')}`}
                  onClick={(e) => e.stopPropagation()}
                  className="text-xs text-muted-foreground hover:text-[#6C5FE6] underline-offset-2 hover:underline"
                >
                  City Info ({city.occupancy}% occupied)
                </Link>
                <span className="flex items-center gap-1 text-xs text-[#6C5FE6] font-['Outfit'] font-semibold group-hover:gap-2 transition-all">
                  Explore <ChevronRight size={12} />
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Metro canvas banner */}
        <div className="mt-10 rounded-2xl border border-[#F59E0B]/20 bg-[#F59E0B]/5 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/15 flex items-center justify-center shrink-0">
              <Star size={18} className="text-[#F59E0B]" />
            </div>
            <div>
              <div className="font-['Outfit'] font-bold text-foreground">
                Prime Canvas Spaces Available Across Mumbai, Delhi NCR &amp; Bangalore
              </div>
              <div className="text-sm text-muted-foreground">
                Book Small (₹50/day), Medium (₹150/day), or Large (₹300/day) interactive slots with instant UPI checkout
              </div>
            </div>
          </div>
          <PrimaryBtn small onClick={() => onNavigate('canvas')}>
            Open Live Canvas
          </PrimaryBtn>
        </div>
      </div>
    </div>
  )
}

