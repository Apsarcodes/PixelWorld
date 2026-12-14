import React, { useCallback, useEffect, useState, useRef } from 'react'
import { ArrowLeft, ChevronDown, ChevronRight, Clock, ExternalLink, Map, MapPin, Maximize2, MessageCircle, Minus, Navigation, Phone, Play, Plus, RotateCcw, Search, Share2, ShoppingBag, X } from 'lucide-react'
import type { Screen, CanvasTile, StoredCampaign, AppUser } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn, Badge } from '@/components/common/UIComponents'
import { SelectSpacePanel, type SelectedSpaceConfig } from '@/components/screens/SelectSpacePanel'
import { CreateAdScreen } from '@/components/screens/CreateAdScreen'
import { CELL, CANVAS_W, CANVAS_H, FILTER_CATEGORIES, normalizeCategory } from '@/constants/canvas'
import { isOwnerEmail } from '@/constants/auth'
import { previewAuthorizationHeaders } from '@/lib/session'
import { CITY_SEO_DATA } from '@/lib/seo'
import { SIZE_CONFIGS, type SizeCategory } from '@/lib/pricing'
import { formatRemainingTime } from '@/lib/campaigns/timer'

const INDIAN_CITIES = [
  { slug: 'mumbai', name: 'Mumbai', icon: '🌊', state: 'Maharashtra', tier: 'Tier 1' },
  { slug: 'bangalore', name: 'Bangalore', icon: '🌳', state: 'Karnataka', tier: 'Tier 1' },
  { slug: 'delhi', name: 'Delhi NCR', icon: '🕌', state: 'Delhi NCR', tier: 'Tier 1' },
  { slug: 'chennai', name: 'Chennai', icon: '🏛️', state: 'Tamil Nadu', tier: 'Tier 1.5' },
  { slug: 'hyderabad', name: 'Hyderabad', icon: '💎', state: 'Telangana', tier: 'Tier 1.5' },
  { slug: 'pune', name: 'Pune', icon: '🏔️', state: 'Maharashtra', tier: 'Tier 1.5' },
  { slug: 'kolkata', name: 'Kolkata', icon: '🌉', state: 'West Bengal', tier: 'Tier 2' },
  { slug: 'ahmedabad', name: 'Ahmedabad', icon: '🪁', state: 'Gujarat', tier: 'Tier 2' },
]

export function CanvasScreen({
  onNavigate,
  selectedCity = 'mumbai',
  cityReady = true,
  onSelectCity,
  campaigns: _campaigns,
  onCampaignSaved,
  user,
  defaultSize,
  defaultDuration,
  onClearPreset,
  onAuthenticated,
  onRefreshCampaigns,
}: {
  onNavigate: (s: Screen) => void
  selectedCity?: string
  cityReady?: boolean
  onSelectCity?: (city: string) => void
  campaigns: StoredCampaign[]
  onCampaignSaved: (campaign: StoredCampaign) => void
  user?: AppUser | null
  defaultSize?: SizeCategory
  defaultDuration?: number
  onClearPreset?: () => void
  onAuthenticated?: (user: AppUser) => void
  onRefreshCampaigns?: () => void
}) {
  const [zoom, setZoom] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 0.55 : 0.72,
  )
  const [pan, setPan] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? { x: -24, y: -24 } : { x: -80, y: -50 },
  )
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [panStart, setPanStart] = useState({ x: 0, y: 0 })
  const [hoveredTile, setHoveredTile] = useState<CanvasTile | null>(null)
  const [selectedAd, setSelectedAd] = useState<CanvasTile | null>(null)
  const [selectedSpace, setSelectedSpace] = useState<CanvasTile | null>(null)
  const [reservedSpaceConfig, setReservedSpaceConfig] = useState<SelectedSpaceConfig | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [showCityMenu, setShowCityMenu] = useState(false)
  const [activeFilter, setActiveFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [ctaNotice, setCtaNotice] = useState<string | null>(null)
  const [tiles, setTiles] = useState<CanvasTile[]>([])
  const [isLoadingSlots, setIsLoadingSlots] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const trackedImpressionKeyRef = useRef<string>('')
  const touchMovedRef = useRef<boolean>(false)
  const touchStartPointRef = useRef<{ x: number; y: number } | null>(null)

  const viewerIsAdmin = Boolean(user && (user.role === 'admin' || isOwnerEmail(user.email)))

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), selectedAd ? 1000 : 15000)
    return () => clearInterval(tick)
  }, [selectedAd])
  const activeCity = selectedCity || 'mumbai'
  const cityMeta = CITY_SEO_DATA.find(
    (c) => c.slug === activeCity.toLowerCase() || c.name.toLowerCase() === activeCity.toLowerCase(),
  )
  const formattedCity =
    cityMeta?.name || activeCity.charAt(0).toUpperCase() + activeCity.slice(1)

  const trackAdClick = useCallback(
    (tile: CanvasTile, actionLabel: string) => {
      if (!tile.campaignId || viewerIsAdmin) return
      fetch('/api/analytics/track', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...previewAuthorizationHeaders(),
        },
        body: JSON.stringify({
          type: 'click',
          campaignId: tile.campaignId,
          slotId: tile.id,
          city: activeCity,
          action: actionLabel,
        }),
      }).catch(() => {})

      const nextClicks = String((Number.parseInt(String(tile.clicks || '0'), 10) || 0) + 1)
      setTiles((prev) =>
        prev.map((t) => (t.id === tile.id ? { ...t, clicks: nextClicks } : t)),
      )
      setSelectedAd((prev) => (prev && prev.id === tile.id ? { ...prev, clicks: nextClicks } : prev))
    },
    [activeCity, viewerIsAdmin],
  )

  const reloadSlots = useCallback(
    async (cityToLoad = selectedCity || 'mumbai') => {
      setIsLoadingSlots(true)
      try {
        const res = await fetch(`/api/inventory/slots?city=${encodeURIComponent(cityToLoad)}`, {
          cache: 'no-store',
        })
        const data = res.ok ? await res.json() : null
        if (data?.tiles && data.tiles.length > 0) {
          const loadedTiles = data.tiles as CanvasTile[]
          setTiles(loadedTiles)

          const liveCampaignIds = Array.from(
            new Set(
              loadedTiles
                .filter((t) => t.type === 'ad' && t.campaignId !== undefined)
                .map((t) => String(t.campaignId)),
            ),
          )
          const trackingKey = `${cityToLoad}:${liveCampaignIds.join(',')}`
          const seenStorageKey = `pixelworld_seen_${trackingKey}`
          const alreadySeenThisSession =
            typeof window !== 'undefined' && sessionStorage.getItem(seenStorageKey) === '1'

          if (
            !viewerIsAdmin &&
            liveCampaignIds.length > 0 &&
            trackedImpressionKeyRef.current !== trackingKey &&
            !alreadySeenThisSession
          ) {
            trackedImpressionKeyRef.current = trackingKey
            try {
              if (typeof window !== 'undefined') sessionStorage.setItem(seenStorageKey, '1')
            } catch {}
            fetch('/api/analytics/track', {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                ...previewAuthorizationHeaders(),
              },
              body: JSON.stringify({
                type: 'impression',
                campaignIds: liveCampaignIds,
                city: cityToLoad,
                action: 'canvas_render',
              }),
            }).catch(() => {})
          }
        }
      } catch {
        // Ignore transient network errors during slot refresh
      } finally {
        setIsLoadingSlots(false)
      }
    },
    [selectedCity, viewerIsAdmin],
  )

  useEffect(() => {
    if (!cityReady) return
    void reloadSlots(selectedCity || 'mumbai')
    const interval = setInterval(() => {
      void reloadSlots(selectedCity || 'mumbai')
    }, 30000)
    return () => clearInterval(interval)
  }, [cityReady, selectedCity, reloadSlots])

  const adTilesByCategory = React.useMemo(() => {
    const counts: Record<string, number> = { All: 0 }
    tiles.forEach((t) => {
      if (t.type !== 'ad') return
      counts.All = (counts.All ?? 0) + 1
      const norm = normalizeCategory(t.category)
      counts[norm] = (counts[norm] ?? 0) + 1
    })
    return counts
  }, [tiles])

  const touchDistanceRef = useRef<number | null>(null)

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest('.tile-btn')) return
      setIsDragging(true)
      setDragStart({ x: e.clientX, y: e.clientY })
      setPanStart({ ...pan })
    },
    [pan],
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging) return
      setPan({
        x: panStart.x + (e.clientX - dragStart.x),
        y: panStart.y + (e.clientY - dragStart.y),
      })
    },
    [isDragging, dragStart, panStart],
  )

  const handleMouseUp = useCallback(() => setIsDragging(false), [])

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (e.touches.length === 1) {
        const pt = { x: e.touches[0].clientX, y: e.touches[0].clientY }
        setIsDragging(true)
        setDragStart(pt)
        setPanStart({ ...pan })
        touchStartPointRef.current = pt
        touchMovedRef.current = false
        touchDistanceRef.current = null
      } else if (e.touches.length === 2) {
        setIsDragging(false)
        touchMovedRef.current = true
        const dx = e.touches[0].clientX - e.touches[1].clientX
        const dy = e.touches[0].clientY - e.touches[1].clientY
        touchDistanceRef.current = Math.hypot(dx, dy)
      }
    },
    [pan],
  )

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (e.touches.length === 1 && isDragging) {
        const dx = e.touches[0].clientX - dragStart.x
        const dy = e.touches[0].clientY - dragStart.y
        if (touchStartPointRef.current) {
          const moved = Math.hypot(
            e.touches[0].clientX - touchStartPointRef.current.x,
            e.touches[0].clientY - touchStartPointRef.current.y,
          )
          if (moved > 10) touchMovedRef.current = true
        }
        setPan({
          x: panStart.x + dx,
          y: panStart.y + dy,
        })
      } else if (e.touches.length === 2 && touchDistanceRef.current !== null) {
        touchMovedRef.current = true
        const dx = e.touches[0].clientX - e.touches[1].clientX
        const dy = e.touches[0].clientY - e.touches[1].clientY
        const distance = Math.hypot(dx, dy)
        const factor = distance / touchDistanceRef.current
        touchDistanceRef.current = distance
        setZoom((z) => Math.max(0.25, Math.min(2.5, z * (1 + (factor - 1) * 0.5))))
      }
    },
    [isDragging, dragStart, panStart],
  )

  const handleTouchEnd = useCallback(() => {
    setIsDragging(false)
    touchDistanceRef.current = null
    setTimeout(() => {
      touchMovedRef.current = false
    }, 80)
  }, [])

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? -0.08 : 0.08
    setZoom((z) => Math.max(0.25, Math.min(2.5, z + delta)))
  }, [])

  const resetView = () => {
    const mobile = typeof window !== 'undefined' && window.innerWidth < 640
    setZoom(mobile ? 0.55 : 0.72)
    setPan(mobile ? { x: -24, y: -24 } : { x: -80, y: -50 })
  }

  const miniScale = 160 / CANVAS_W
  const container = containerRef.current?.getBoundingClientRect()
  const vpW = (container?.width ?? 1200) / zoom
  const vpH = (container?.height ?? 700) / zoom
  const vpX = -pan.x / zoom
  const vpY = -pan.y / zoom

  if (showCreate)
    return (
      <CreateAdScreen
        onBack={() => {
          setShowCreate(false)
          setReservedSpaceConfig(null)
        }}
        onNavigate={(s) => {
          setShowCreate(false)
          setReservedSpaceConfig(null)
          if (s === 'canvas') {
            void reloadSlots(activeCity)
            return
          }
          onNavigate(s)
        }}
        onCampaignSaved={onCampaignSaved}
        user={user}
        onAuthenticated={onAuthenticated}
        onRefreshCampaigns={onRefreshCampaigns}
        initialDimensions={
          reservedSpaceConfig
            ? {
                width: reservedSpaceConfig.width,
                height: reservedSpaceConfig.height,
                duration: reservedSpaceConfig.duration,
                city: reservedSpaceConfig.city,
                slotId: reservedSpaceConfig.space.id,
                slotIdentifier: `SLOT-${reservedSpaceConfig.space.id}`,
                sizeCategory: reservedSpaceConfig.size,
                subtotal: reservedSpaceConfig.subtotal,
                gstAmount: reservedSpaceConfig.gstAmount,
                totalAmount: reservedSpaceConfig.price,
                addons: reservedSpaceConfig.addons,
              }
            : {
                width: defaultSize === 'small' ? 100 : defaultSize === 'large' ? 400 : 200,
                height: defaultSize === 'small' ? 100 : 200,
                duration: defaultDuration || 1,
                city: formattedCity,
                sizeCategory: defaultSize || 'medium',
              }
        }
      />
    )

  return (
    <div className="h-screen bg-[#ECF0FA] flex flex-col overflow-hidden">
      <style>{`
        .canvas-grid { background-image: linear-gradient(rgba(0,0,0,0.055) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.055) 1px, transparent 1px); background-size: 80px 80px; }
        .tile-hover { transition: filter 0.15s, transform 0.15s, opacity 0.2s; }
        .tile-hover:hover { filter: brightness(1.12); transform: scale(1.02); z-index: 20; }
        .filter-scroll::-webkit-scrollbar { display: none; }
        .filter-scroll { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      {/* Top bar */}
      <header className="flex items-center gap-2 sm:gap-4 px-3 sm:px-6 py-2.5 sm:py-3 border-b border-black/6 bg-[rgba(245,247,252,0.98)] backdrop-blur-xl z-40 shrink-0 shadow-sm">
        <button
          onClick={() =>
            onNavigate(
              user ? (user.role === 'admin' || isOwnerEmail(user.email) ? 'admin' : 'dashboard') : 'landing',
            )
          }
          className="flex items-center gap-1 px-2 py-1 rounded-lg border border-black/8 hover:bg-black/5 text-muted-foreground hover:text-foreground text-xs font-['Outfit'] font-semibold transition-colors cursor-pointer"
          title={user ? 'Back to Dashboard' : 'Back to Home'}
        >
          <ArrowLeft size={13} />{' '}
          <span className="hidden sm:inline">
            {user ? (user.role === 'admin' || isOwnerEmail(user.email) ? 'Admin' : 'Dashboard') : 'Home'}
          </span>
        </button>
        <PwLogo size="sm" />
        <div className="hidden md:flex items-center gap-1.5 text-sm text-muted-foreground font-['Outfit']">
          <button
            onClick={() =>
              onNavigate(
                user ? (user.role === 'admin' || isOwnerEmail(user.email) ? 'admin' : 'dashboard') : 'landing',
              )
            }
            className="hover:text-foreground"
          >
            {user ? 'Dashboard' : 'Home'}
          </button>
          <ChevronRight size={12} />
          <button onClick={() => onNavigate('country')} className="hover:text-foreground">
            India
          </button>
          <ChevronRight size={12} />
        </div>
        <div className="relative">
          <button
            onClick={() => setShowCityMenu((prev) => !prev)}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-black/5 hover:bg-black/10 text-foreground font-semibold font-['Outfit'] transition-all cursor-pointer text-xs sm:text-sm"
          >
            <span>{INDIAN_CITIES.find((c) => c.slug === selectedCity?.toLowerCase())?.icon || '🏛️'}</span>
            <span>{formattedCity}</span>
            <ChevronDown size={14} className="text-muted-foreground" />
          </button>
          {showCityMenu && (
            <div className="absolute top-full left-0 mt-2 w-64 bg-card rounded-2xl border border-black/10 shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95">
              <div className="px-3 py-1.5 text-[10px] font-['JetBrains_Mono'] uppercase tracking-wider text-muted-foreground">
                Select Advertising Canvas
              </div>
              <div className="space-y-1">
                {INDIAN_CITIES.map((c) => (
                  <button
                    key={c.slug}
                    onClick={() => {
                      if (onSelectCity) onSelectCity(c.slug)
                      setShowCityMenu(false)
                    }}
                    className={`w-full flex items-center justify-between p-2 rounded-xl text-left text-xs transition-all cursor-pointer ${
                      selectedCity?.toLowerCase() === c.slug
                        ? 'bg-[#6C5FE6]/10 text-[#6C5FE6] font-bold'
                        : 'hover:bg-black/5 text-foreground'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span>{c.icon}</span>
                      <div>
                        <div className="font-['Outfit']">{c.name}</div>
                        <div className="text-[10px] text-muted-foreground">{c.state}</div>
                      </div>
                    </div>
                    <span className="text-[10px] text-muted-foreground font-['JetBrains_Mono']">
                      {c.tier}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {isLoadingSlots && (
          <span className="text-xs text-[#6C5FE6] font-['JetBrains_Mono'] animate-pulse ml-1 hidden sm:inline">
            (syncing...)
          </span>
        )}
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <div className="relative hidden lg:block">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ads or businesses..."
              className="bg-[#EDF0F8] border border-black/8 rounded-lg pl-9 pr-4 py-2 text-sm font-['Outfit'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]/40 w-48 xl:w-60"
            />
          </div>
          {user && (user.role === 'admin' || isOwnerEmail(user.email)) ? (
            <>
              <GhostBtn small className="hidden sm:inline-flex" onClick={() => onNavigate('admin-canvas')}>
                Manage Slots
              </GhostBtn>
              <PrimaryBtn small onClick={() => onNavigate('admin')}>
                Admin Panel
              </PrimaryBtn>
            </>
          ) : (
            <>
              <GhostBtn small className="hidden sm:inline-flex" onClick={() => onNavigate(user ? 'dashboard' : 'login')}>
                My Ads
              </GhostBtn>
              <PrimaryBtn
                small
                className="px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm"
                onClick={() => setShowCreate(true)}
              >
                + Post Ad
              </PrimaryBtn>
            </>
          )}
          {user ? (
            <button
              onClick={() => onNavigate(user.role === 'admin' || isOwnerEmail(user.email) ? 'admin' : 'dashboard')}
              title={`${user.email} — Click for ${user.role === 'admin' || isOwnerEmail(user.email) ? 'Admin' : 'Advertiser'} Dashboard`}
              className="w-8 h-8 rounded-full bg-[#6C5FE6] hover:bg-[#5b4fd6] flex items-center justify-center text-white text-xs font-bold font-['Outfit'] transition-all cursor-pointer shadow-sm"
            >
              {user.firstName ? user.firstName[0].toUpperCase() : user.email[0].toUpperCase()}
            </button>
          ) : (
            <button
              onClick={() => onNavigate('login')}
              className="px-3 py-1.5 rounded-xl bg-[#6C5FE6]/10 hover:bg-[#6C5FE6]/20 text-[#6C5FE6] text-xs font-['Outfit'] font-bold transition-colors cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* Category filter bar */}
      <div className="shrink-0 bg-white border-b border-black/6 shadow-sm z-30">
        <div className="flex items-center gap-1.5 px-4 py-2.5 overflow-x-auto filter-scroll">
          {FILTER_CATEGORIES.map((cat) => {
            const count = adTilesByCategory[cat.id] ?? 0
            if (cat.id !== 'All' && count === 0) return null
            const isActive = activeFilter === cat.id
            return (
              <button
                key={cat.id}
                onClick={() => setActiveFilter(cat.id)}
                className={`flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded-full text-sm font-['Outfit'] font-semibold transition-all duration-200 shrink-0 ${
                  isActive
                    ? 'bg-[#6C5FE6] text-white shadow-md shadow-[#6C5FE6]/30'
                    : 'bg-[#F0F2F8] text-muted-foreground hover:bg-[#E4E7F5] hover:text-foreground border border-black/5'
                }`}
              >
                <span className="text-base leading-none">{cat.emoji}</span>
                <span>{cat.label}</span>
                <span
                  className={`text-xs px-1.5 py-0.5 rounded-full font-['JetBrains_Mono'] font-medium ${
                    isActive ? 'bg-white/20 text-white' : 'bg-black/8 text-muted-foreground'
                  }`}
                >
                  {cat.id === 'All' ? adTilesByCategory.All : count}
                </span>
              </button>
            )
          })}
          {activeFilter !== 'All' && (
            <button
              onClick={() => setActiveFilter('All')}
              className="flex items-center gap-1 ml-1 px-3 py-1.5 rounded-full text-xs font-['Outfit'] font-semibold text-muted-foreground hover:text-foreground border border-black/8 hover:border-black/15 transition-all shrink-0"
            >
              <X size={12} /> Clear
            </button>
          )}
        </div>

        {/* Active filter summary strip */}
        {activeFilter !== 'All' && (
          <div className="flex items-center gap-3 px-4 pb-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-['JetBrains_Mono']">
              <span className="w-1.5 h-1.5 rounded-full bg-[#6C5FE6] inline-block" />
              Showing{' '}
              <strong className="text-foreground">
                {adTilesByCategory[activeFilter] ?? 0} ads
              </strong>{' '}
              in
              <strong className="text-[#6C5FE6]">
                {FILTER_CATEGORIES.find((c) => c.id === activeFilter)?.emoji} {activeFilter}
              </strong>
              — other categories are dimmed
            </div>
          </div>
        )}
        {/* Pre-selected pricing plan banner */}
        {defaultSize && (
          <div className="flex items-center justify-between gap-3 px-4 py-2 bg-[#6C5FE6]/8 border-t border-[#6C5FE6]/15 text-xs">
            <div className="font-['Outfit'] font-semibold text-[#6C5FE6] flex items-center gap-2">
              <span>
                Pre-selected: <strong>{SIZE_CONFIGS[defaultSize].label} ({SIZE_CONFIGS[defaultSize].dims})</strong>
                {defaultDuration === 7 ? ' · 7-Day Starter Pack' : defaultDuration ? ` · ${defaultDuration} Days` : ''} — Tap any Available block or{' '}
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="underline font-bold cursor-pointer"
                >
                  continue directly
                </button>
              </span>
            </div>
            {onClearPreset && (
              <button
                type="button"
                onClick={onClearPreset}
                className="text-muted-foreground hover:text-foreground cursor-pointer p-0.5"
                aria-label="Clear preset"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Canvas area */}
      <div
        className="relative flex-1 overflow-hidden touch-none"
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
        style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
      >
        <div
          ref={canvasRef}
          className="absolute canvas-grid"
          style={{
            width: CANVAS_W,
            height: CANVAS_H,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
            willChange: 'transform',
          }}
        >
          {/* Hyper-local neighborhood zone headers so open city grids feel structured */}
          {(cityMeta?.highlights || [`${formattedCity} Central`, `${formattedCity} Tech Hub`, `${formattedCity} Commercial District`]).map(
            (zone, idx) => (
              <div
                key={zone}
                className="absolute pointer-events-none select-none px-3 py-1 rounded-full bg-white/75 border border-black/6 text-[11px] font-['JetBrains_Mono'] font-semibold text-muted-foreground/80 shadow-xs"
                style={{
                  left: 80 + (idx % 2) * 580,
                  top: 38 + Math.floor(idx / 2) * 780,
                }}
              >
                📍 {zone}
              </div>
            ),
          )}

          {tiles.map((tile) => {
            const tileNorm = normalizeCategory(tile.category)
            const trimmedQuery = searchQuery.trim().toLowerCase()
            const isFiltered = activeFilter !== 'All' || trimmedQuery.length > 0
            const matchesCategory = activeFilter === 'All' || tileNorm === activeFilter
            const matchesSearch =
              trimmedQuery.length === 0 ||
              [tile.brand, tile.adTitle, tile.tagline, tile.category, tile.location]
                .filter(Boolean)
                .some((val) => String(val).toLowerCase().includes(trimmedQuery))
            const matchesFilter = tile.type === 'available' ? trimmedQuery.length === 0 : matchesCategory && matchesSearch
            const dimmed = isFiltered && !matchesFilter
            const matchesPresetSize =
              tile.type === 'available' && Boolean(defaultSize) && tile.size === defaultSize
            return (
              <div
                key={tile.id}
                className={`absolute tile-hover rounded-lg overflow-hidden ${
                  tile.type === 'available'
                    ? matchesPresetSize
                      ? 'border-2 border-[#6C5FE6]/55 bg-[#6C5FE6]/6'
                      : 'border-2 border-dashed border-black/14 bg-[#F0F2F9]'
                    : 'shadow-lg'
                }`}
                style={{
                  left: tile.x,
                  top: tile.y,
                  width: tile.w,
                  height: tile.h,
                  background: tile.type === 'ad' ? tile.color : undefined,
                  zIndex: hoveredTile?.id === tile.id ? 10 : matchesFilter ? 2 : 1,
                  opacity: dimmed ? 0.18 : 1,
                  filter: dimmed ? 'saturate(0)' : 'none',
                  transition: 'opacity 0.25s ease, filter 0.25s ease',
                }}
                onMouseEnter={() => setHoveredTile(tile)}
                onMouseLeave={() => setHoveredTile(null)}
                onClick={(e) => {
                  e.stopPropagation()
                  if (touchMovedRef.current) return
                  if (tile.type === 'ad') {
                    setSelectedAd(tile)
                    setSelectedSpace(null)
                    trackAdClick(tile, 'tile_open')
                  } else {
                    const isAdmin = user && (user.role === 'admin' || isOwnerEmail(user.email))
                    if (isAdmin) {
                      onNavigate('admin-canvas')
                      return
                    }
                    setSelectedSpace(tile)
                    setSelectedAd(null)
                  }
                }}
              >
                {tile.type === 'ad' ? (
                  <div
                    className="relative w-full h-full flex flex-col justify-between overflow-hidden"
                    style={{ color: tile.textColor }}
                  >
                    {tile.creativeUrl ? (
                      <>
                        <img
                          src={tile.creativeUrl}
                          alt={tile.brand || tile.adTitle || 'Live Ad'}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        {tile.endsAt && (
                          <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/65 backdrop-blur-xs text-[9px] font-['JetBrains_Mono'] font-semibold text-white flex items-center gap-1">
                            <Clock size={9} className="text-[#00D2A4]" />
                            {formatRemainingTime(tile.endsAt, nowMs).shortLabel}
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-2 pt-5">
                          <div className="font-['Outfit'] font-bold text-[11px] leading-tight text-white truncate">
                            {tile.brand}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="relative w-full h-full p-3 flex flex-col justify-between">
                        <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-black/20 pointer-events-none" />
                        <div className="relative">
                          <div className="text-xl mb-1">{tile.emoji}</div>
                          <div className="font-['Outfit'] font-black text-xs leading-tight opacity-90">
                            {tile.brand}
                          </div>
                        </div>
                        {tile.w >= 200 && (
                          <div className="relative">
                            <div className="font-['Inter'] text-xs leading-snug opacity-75 line-clamp-2">
                              {tile.tagline}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {/* Hover overlay */}
                    {hoveredTile?.id === tile.id && (
                      <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-2 backdrop-blur-xs">
                        <div className="font-['Outfit'] font-bold text-white text-sm text-center px-2">
                          {tile.brand}
                        </div>
                        <div className="font-['Inter'] text-white/75 text-xs text-center px-2 line-clamp-2">
                          {tile.adTitle}
                        </div>
                        <button className="tile-btn mt-1 px-3 py-1.5 bg-white text-black text-xs font-['Outfit'] font-bold rounded-lg hover:bg-white/90 transition-colors">
                          View Ad
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-2">
                    {hoveredTile?.id === tile.id ? (
                      <>
                        <div className="font-['Outfit'] font-bold text-[#6C5FE6] text-xs text-center">
                          Rent This Space
                        </div>
                        <div className="font-['JetBrains_Mono'] text-muted-foreground text-xs">
                          From ₹{tile.price}
                        </div>
                        <button className="tile-btn mt-1 px-3 py-1 bg-[#6C5FE6] text-white text-xs font-['Outfit'] font-bold rounded-lg hover:bg-[#6B5EE6] transition-colors">
                          Reserve
                        </button>
                      </>
                    ) : (
                      <>
                        <Plus size={14} className={matchesPresetSize ? 'text-[#6C5FE6]' : 'text-black/30'} />
                        <div className={`font-['JetBrains_Mono'] text-[11px] font-semibold ${matchesPresetSize ? 'text-[#6C5FE6]' : 'text-black/35'}`}>
                          {tile.w}×{tile.h}
                        </div>
                        <div className="font-['JetBrains_Mono'] text-[10px] text-black/40">
                          ₹{tile.price}/day
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Canvas empty-city welcome pill */}
        {!isLoadingSlots && adTilesByCategory.All === 0 && (
          <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-30 max-w-[260px] sm:max-w-sm px-3.5 py-2 rounded-xl bg-white/95 backdrop-blur-md border border-[#6C5FE6]/20 shadow-md flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#00A882] shrink-0" />
            <span className="text-xs font-['Outfit'] text-foreground">
              Open grid in <strong>{formattedCity}</strong> — tap any block to claim your space first.
            </span>
          </div>
        )}

        {/* Canvas controls */}
        <div className="absolute right-4 top-4 flex flex-col gap-2 z-30">
          {[
            { icon: Plus, action: () => setZoom((z) => Math.min(2.5, z + 0.15)), tip: 'Zoom In' },
            {
              icon: Minus,
              action: () => setZoom((z) => Math.max(0.25, z - 0.15)),
              tip: 'Zoom Out',
            },
            { icon: RotateCcw, action: resetView, tip: 'Reset View' },
            {
              icon: Maximize2,
              action: () => {
                if (typeof document !== 'undefined') {
                  if (!document.fullscreenElement) {
                    containerRef.current?.requestFullscreen?.().catch(() => {})
                  } else {
                    document.exitFullscreen?.().catch(() => {})
                  }
                }
              },
              tip: 'Fullscreen',
            },
          ].map(({ icon: Icon, action, tip }) => (
            <button
              key={tip}
              title={tip}
              onClick={action}
              className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bg-card border border-black/8 flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-black/12 transition-all shadow-lg"
            >
              <Icon size={15} />
            </button>
          ))}
          {/* Zoom indicator */}
          <div className="mt-1 px-2 py-1 rounded-lg bg-card border border-black/8 text-center">
            <span className="text-xs font-['JetBrains_Mono'] text-muted-foreground">
              {Math.round(zoom * 100)}%
            </span>
          </div>
        </div>

        {/* Mini-map (desktop/tablet) */}
        <div className="hidden sm:block absolute bottom-4 right-4 z-30 rounded-xl border border-black/8 bg-[#F5F7FC]/90 backdrop-blur-sm p-2 shadow-xl">
          <div className="text-xs font-['JetBrains_Mono'] text-muted-foreground mb-1.5 px-1">
            Mini Map
          </div>
          <div
            className="relative overflow-hidden rounded-lg bg-[#F0F2F9]"
            style={{ width: 160, height: Math.round((160 * CANVAS_H) / CANVAS_W) }}
          >
            {tiles.filter((t) => t.type === 'ad').map((t) => {
              const matched =
                activeFilter === 'All' || normalizeCategory(t.category) === activeFilter
              return (
                <div
                  key={t.id}
                  className="absolute rounded-sm transition-opacity duration-200"
                  style={{
                    left: t.x * miniScale,
                    top: t.y * miniScale,
                    width: Math.max(3, t.w * miniScale),
                    height: Math.max(3, t.h * miniScale),
                    background: matched ? t.color : '#C8CDD8',
                    opacity: matched ? 0.9 : 0.3,
                  }}
                />
              )
            })}
            {/* Viewport rect */}
            <div
              className="absolute border-2 border-[#6C5FE6] rounded-sm pointer-events-none"
              style={{
                left: Math.max(0, vpX * miniScale),
                top: Math.max(0, vpY * miniScale),
                width: Math.min(160, vpW * miniScale),
                height: Math.min(120, vpH * miniScale),
                background: 'rgba(124,111,247,0.1)',
              }}
            />
          </div>
        </div>

        {/* Canvas info bar */}
        <div className="absolute bottom-4 left-4 z-30 flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F5F7FC]/90 backdrop-blur-sm border border-black/8">
            <div className="w-2 h-2 rounded-full bg-[#00A882] animate-pulse" />
            <span className="text-xs font-['JetBrains_Mono'] text-foreground">
              {formattedCity} Main Canvas
            </span>
          </div>
          <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-[#F5F7FC]/90 backdrop-blur-sm border border-black/8">
            {[
              { color: '#6C5FE6', label: 'Active' },
              { color: '#DDE1F0', label: 'Available', border: true },
              { color: '#F59E0B', label: 'Expiring' },
            ].map((l) => (
              <div key={l.label} className="flex items-center gap-1.5">
                <div
                  className="w-2 h-2 rounded-sm"
                  style={{
                    background: l.color,
                    border: l.border ? '1px dashed rgba(0,0,0,0.25)' : 'none',
                  }}
                />
                <span className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                  {l.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ad detail panel */}
      {selectedAd && (
        <div className="fixed right-0 top-0 bottom-0 w-full sm:w-96 bg-white border-l border-black/8 z-50 overflow-y-auto shadow-2xl">
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
                  style={{ background: selectedAd.color }}
                >
                  {selectedAd.emoji}
                </div>
                <div>
                  <div className="font-['Outfit'] font-bold text-foreground">
                    {selectedAd.brand}
                  </div>
                  <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                    {selectedAd.category}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedAd(null)}
                className="w-8 h-8 rounded-lg bg-black/5 hover:bg-black/6 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all"
              >
                <X size={16} />
              </button>
            </div>

            {/* Ad preview */}
            <div
              className="rounded-2xl overflow-hidden mb-6 aspect-video flex items-center justify-center relative"
              style={{ background: selectedAd.color || '#6C5FE6' }}
            >
              {selectedAd.creativeUrl ? (
                <img
                  src={selectedAd.creativeUrl}
                  alt={selectedAd.brand || selectedAd.adTitle || 'Ad creative'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <>
                  <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-black/30" />
                  <div className="relative text-center" style={{ color: selectedAd.textColor }}>
                    <div className="text-5xl mb-2">{selectedAd.emoji}</div>
                    <div className="font-['Outfit'] font-black text-2xl">{selectedAd.brand}</div>
                    <div className="font-['Inter'] text-sm opacity-80 mt-1 px-4">
                      {selectedAd.tagline}
                    </div>
                  </div>
                </>
              )}
              <button className="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                <Play size={14} className="text-white ml-0.5" />
              </button>
            </div>

            <h3 className="font-['Outfit'] font-bold text-lg text-foreground mb-2">
              {selectedAd.adTitle}
            </h3>
            <p className="text-sm text-muted-foreground font-['Inter'] mb-4 leading-relaxed">
              {selectedAd.tagline} — Click through to explore our latest offers and deals, only
              available for a limited time.
            </p>

            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-4">
              <MapPin size={12} className="text-[#00A882]" />
              <span className="font-['JetBrains_Mono']">{selectedAd.location}</span>
            </div>

            {selectedAd.endsAt && (
              <div className="mb-5 rounded-xl border border-[#6C5FE6]/20 bg-[#6C5FE6]/6 px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-['Outfit'] font-semibold text-foreground">
                  <Clock size={13} className="text-[#6C5FE6]" /> Campaign Timer
                </span>
                <span className="font-['JetBrains_Mono'] font-bold text-[#6C5FE6]">
                  {formatRemainingTime(selectedAd.endsAt, nowMs).label}
                </span>
              </div>
            )}

            {/* CTA buttons */}
            {ctaNotice && (
              <div className="mb-3 rounded-xl bg-[#6C5FE6]/10 border border-[#6C5FE6]/20 px-3 py-2 text-xs font-['Outfit'] font-semibold text-[#6C5FE6]">
                {ctaNotice}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 mb-6">
              {[
                { icon: ExternalLink, label: 'Visit Website', color: 'bg-[#6C5FE6] text-white' },
                {
                  icon: Phone,
                  label: 'Call Now',
                  color: 'bg-[#00A882]/15 text-[#00A882] border border-[#00A882]/20',
                },
                {
                  icon: MessageCircle,
                  label: 'WhatsApp',
                  color: 'bg-[#25D366]/15 text-[#25D366] border border-[#25D366]/20',
                },
                {
                  icon: Navigation,
                  label: 'Directions',
                  color: 'bg-black/5 text-foreground border border-black/8',
                },
                {
                  icon: ShoppingBag,
                  label: 'Shop Now',
                  color: 'bg-black/5 text-foreground border border-black/8',
                },
                {
                  icon: Share2,
                  label: 'Share Ad',
                  color: 'bg-black/5 text-muted-foreground border border-black/8',
                },
              ].map(({ icon: Icon, label, color }) => (
                <button
                  key={label}
                  onClick={() => {
                    trackAdClick(selectedAd, label)
                    const showNotice = (msg: string) => {
                      setCtaNotice(msg)
                      setTimeout(() => setCtaNotice(null), 2500)
                    }
                    const rawWebsite = selectedAd.website?.trim()
                    const normalizedUrl = rawWebsite
                      ? rawWebsite.startsWith('http')
                        ? rawWebsite
                        : `https://${rawWebsite}`
                      : ''
                    const rawPhone = selectedAd.phone?.trim() || ''
                    const phoneDigits = rawPhone.replace(/\D/g, '')

                    if (label === 'Visit Website' || label === 'Shop Now') {
                      if (normalizedUrl) {
                        window.open(normalizedUrl, '_blank', 'noopener,noreferrer')
                      } else {
                        showNotice('Website URL not provided by this advertiser.')
                      }
                    } else if (label === 'Call Now') {
                      if (rawPhone) {
                        window.location.href = `tel:${rawPhone.replace(/\s+/g, '')}`
                      } else {
                        showNotice('Phone number not provided by this advertiser.')
                      }
                    } else if (label === 'WhatsApp') {
                      if (phoneDigits) {
                        const text = encodeURIComponent(`Hi ${selectedAd.brand}, I saw your ad on PixelWord!`)
                        window.open(`https://wa.me/${phoneDigits}?text=${text}`, '_blank', 'noopener,noreferrer')
                      } else {
                        showNotice('WhatsApp contact not provided by this advertiser.')
                      }
                    } else if (label === 'Directions') {
                      const query = encodeURIComponent(selectedAd.location || formattedCity)
                      window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank', 'noopener,noreferrer')
                    } else if (label === 'Share Ad') {
                      const shareUrl = window.location.href
                      if (navigator.share) {
                        navigator.share({ title: selectedAd.brand || 'PixelWord Ad', url: shareUrl }).catch(() => {})
                      } else if (navigator.clipboard) {
                        navigator.clipboard.writeText(shareUrl).then(() => showNotice('Canvas link copied to clipboard!')).catch(() => {})
                      }
                    }
                  }}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-['Outfit'] font-medium transition-all hover:opacity-80 cursor-pointer ${color}`}
                >
                  <Icon size={14} /> {label}
                </button>
              ))}
            </div>

            {/* Stats */}
            <div className="rounded-xl border border-black/6 bg-card p-4 grid grid-cols-2 gap-4">
              <div className="text-center">
                <div className="text-xl font-['Outfit'] font-black text-[#6C5FE6]">
                  {selectedAd.views}
                </div>
                <div className="text-xs text-muted-foreground font-['JetBrains_Mono'] mt-0.5">
                  Total Views
                </div>
              </div>
              <div className="text-center">
                <div className="text-xl font-['Outfit'] font-black text-[#00A882]">
                  {selectedAd.clicks}
                </div>
                <div className="text-xs text-muted-foreground font-['JetBrains_Mono'] mt-0.5">
                  Interactions
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Select space panel */}
      {selectedSpace && !selectedAd && (
        <div className="fixed right-0 top-0 bottom-0 w-full sm:max-w-md bg-card border-l border-black/8 z-50 overflow-y-auto shadow-2xl">
          <SelectSpacePanel
            space={selectedSpace}
            defaultSize={defaultSize}
            defaultDuration={defaultDuration}
            onClose={() => setSelectedSpace(null)}
            onContinue={(cfg) => {
              setReservedSpaceConfig(cfg)
              setSelectedSpace(null)
              setShowCreate(true)
            }}
          />
        </div>
      )}
    </div>
  )
}

