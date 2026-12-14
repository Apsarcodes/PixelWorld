import React, { useEffect, useState, useRef } from 'react'
import { AlertTriangle, ArrowLeft, ArrowRight, Calendar, Check, ChevronDown, ChevronLeft, Clock, ExternalLink, MapPin, Minus, Plus, Sparkles, Upload, X } from 'lucide-react'
import type { Screen, CanvasTile, StoredCampaign, AppUser } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn, Badge } from '@/components/common/UIComponents'
import { AdPreviewScreen } from '@/components/screens/AdPreviewScreen'
import { CheckoutScreen } from '@/components/screens/CheckoutScreen'
import { previewAuthorizationHeaders } from '@/lib/session'
import { calculateDynamicPrice, SIZE_CONFIGS, type SizeCategory } from '@/lib/pricing'

export function CreateAdScreen({
  onBack,
  onNavigate,
  onCampaignSaved,
  initialCampaign,
  initialDimensions,
  user,
  onAuthenticated,
  onRefreshCampaigns,
}: {
  onBack: () => void
  onNavigate: (s: Screen) => void
  onCampaignSaved: (campaign: StoredCampaign) => void
  initialCampaign?: StoredCampaign | null
  initialDimensions?: {
    width: number
    height: number
    duration: number
    city?: string
    slotId?: number | string
    slotIdentifier?: string
    sizeCategory?: string
    subtotal?: number
    gstAmount?: number
    totalAmount?: number
    addons?: Record<string, boolean>
  }
  user?: AppUser | null
  onAuthenticated?: (user: AppUser) => void
  onRefreshCampaigns?: () => void
}) {
  const isEditingLive = Boolean(
    initialCampaign?.id &&
      initialCampaign.id !== 'guest-draft' &&
      initialCampaign.status === 'published',
  )
  const [step, setStep] = useState(initialCampaign ? 2 : 1)
  const [ctaType, setCtaType] = useState(initialCampaign?.callToAction ?? 'Visit Website')
  const [adName, setAdName] = useState(initialCampaign?.name ?? '')
  const [brandName, setBrandName] = useState(initialCampaign?.brandName ?? '')
  const [headline, setHeadline] = useState(initialCampaign?.headline ?? '')
  const [desc, setDesc] = useState(initialCampaign?.description ?? '')
  // Strict 3 Standard Ad Formats
  const [sizeCategory, setSizeCategory] = useState<'small' | 'medium' | 'large'>(() => {
    if (initialDimensions?.sizeCategory === 'small' || initialCampaign?.sizeCategory === 'small') return 'small'
    if (initialDimensions?.sizeCategory === 'large' || initialCampaign?.sizeCategory === 'large') return 'large'
    const w = initialDimensions?.width ?? initialCampaign?.width
    if (w === 100) return 'small'
    if (w === 400) return 'large'
    return 'medium'
  })
  const [adWidth, setAdWidth] = useState(() =>
    sizeCategory === 'small' ? 100 : sizeCategory === 'large' ? 400 : 200
  )
  const [adHeight, setAdHeight] = useState(() =>
    sizeCategory === 'small' ? 100 : sizeCategory === 'large' ? 200 : 200
  )
  const today = new Date().toISOString().split('T')[0]
  const defaultTo = new Date(Date.now() + (initialDimensions?.duration ?? 1) * 86400000).toISOString().split('T')[0]
  const [dateFrom, setDateFrom] = useState(initialCampaign?.startsAt?.split('T')[0] ?? today)
  const [dateTo, setDateTo] = useState(
    initialCampaign?.endsAt?.split('T')[0] ?? defaultTo,
  )
  const [durationPreset, setDurationPreset] = useState<string>(String(initialDimensions?.duration ?? '1'))
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null)
  const [savedCampaign, setSavedCampaign] = useState<StoredCampaign | null>(initialCampaign ?? null)
  const [saveError, setSaveError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!uploadedFile) {
      setLocalPreviewUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(uploadedFile)
    setLocalPreviewUrl(objectUrl)
    return () => {
      URL.revokeObjectURL(objectUrl)
    }
  }, [uploadedFile])

  // Ensure dimension and size categories stay 100% in sync with the selected space from ad canvas
  useEffect(() => {
    if (initialDimensions) {
      const cat: 'small' | 'medium' | 'large' =
        initialDimensions.sizeCategory === 'small' || initialDimensions.width === 100
          ? 'small'
          : initialDimensions.sizeCategory === 'large' || initialDimensions.width === 400
            ? 'large'
            : 'medium'
      setSizeCategory(cat)
      setAdWidth(initialDimensions.width || (cat === 'small' ? 100 : cat === 'large' ? 400 : 200))
      setAdHeight(initialDimensions.height || (cat === 'small' ? 100 : 200))
      if (initialDimensions.duration) {
        setDurationPreset(String(initialDimensions.duration))
        const from = dateFrom || today
        const toDate = new Date(new Date(from).getTime() + initialDimensions.duration * 86400000)
        setDateTo(toDate.toISOString().split('T')[0])
      }
    }
  }, [initialDimensions])

  const DURATION_PRESETS = [
    { label: '1 Day', value: '1', days: 1 },
    { label: '3 Days', value: '3', days: 3 },
    { label: '7 Days', value: '7', days: 7 },
    { label: '14 Days', value: '14', days: 14 },
    { label: '1 Month', value: '30', days: 30 },
    { label: '3 Months', value: '90', days: 90 },
    { label: 'Custom', value: 'custom', days: 0 },
  ]

  const applyPreset = (val: string) => {
    setDurationPreset(val)
    if (val === 'custom') return
    const d = parseInt(val, 10)
    const from = dateFrom || today
    const toDate = new Date(new Date(from).getTime() + d * 86400000)
    setDateTo(toDate.toISOString().split('T')[0])
  }

  const handleDateFromChange = (val: string) => {
    setDateFrom(val)
    setDurationPreset('custom')
  }

  const handleDateToChange = (val: string) => {
    setDateTo(val)
    setDurationPreset('custom')
  }

  const days = React.useMemo(() => {
    if (!dateFrom || !dateTo) return 0
    const diff = new Date(dateTo).getTime() - new Date(dateFrom).getTime()
    return Math.max(0, Math.round(diff / 86400000))
  }, [dateFrom, dateTo])

  // Dynamic server-matched pricing
  const dynamicPrice = React.useMemo(() => {
    return calculateDynamicPrice({
      city: initialDimensions?.city || initialCampaign?.city || 'Chennai',
      sizeCategory,
      durationDays: days,
    })
  }, [sizeCategory, days, initialDimensions, initialCampaign])

  const steps = isEditingLive
    ? ['Edit Ad Details', 'Preview Live Ad', 'Done']
    : ['Space & Details', 'Preview', 'Payment']

  const uploadCampaignToServer = async (): Promise<StoredCampaign> => {
    const existingServerId =
      savedCampaign?.id && savedCampaign.id !== 'guest-draft'
        ? savedCampaign.id
        : initialCampaign?.id && initialCampaign.id !== 'guest-draft'
          ? initialCampaign.id
          : null

    if (!uploadedFile && !existingServerId) {
      throw new Error('Choose an image creative before continuing.')
    }

    const finalAdName =
      adName.trim() ||
      `${brandName.trim() || 'Ad Campaign'} - ${new Date().toLocaleDateString()}`
    const finalBrandName = brandName.trim() || 'PixelWord Advertiser'
    const finalHeadline = headline.trim() || 'Exclusive Promotion'
    const finalDesc = desc.trim()

    const form = new FormData()
    if (uploadedFile) {
      form.set('creative', uploadedFile)
    }
    if (existingServerId) {
      form.set('id', String(existingServerId))
    }
    form.set('name', finalAdName)
    form.set('brandName', finalBrandName)
    form.set('headline', finalHeadline)
    form.set('description', finalDesc)
    form.set('callToAction', ctaType)
    form.set('width', String(adWidth))
    form.set('height', String(adHeight))
    form.set('startsAt', dateFrom)
    form.set('endsAt', dateTo)

    const response = await fetch('/api/campaigns', {
      method: existingServerId ? 'PATCH' : 'POST',
      body: form,
      credentials: 'include',
      headers: previewAuthorizationHeaders(),
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Unable to save campaign.')

    const campaign: StoredCampaign = {
      ...result.campaign,
      city:
        initialDimensions?.city ||
        savedCampaign?.city ||
        initialCampaign?.city ||
        'Mumbai',
      slotId:
        initialDimensions?.slotId ||
        savedCampaign?.slotId ||
        initialCampaign?.slotId ||
        1,
      slotIdentifier:
        initialDimensions?.slotIdentifier ||
        savedCampaign?.slotIdentifier ||
        initialCampaign?.slotIdentifier,
      sizeCategory,
      durationDays: days || Number(durationPreset) || 1,
      subtotal: dynamicPrice.subtotal,
      gstAmount: dynamicPrice.gstAmount,
      totalAmount: dynamicPrice.totalAmount,
      addons:
        (initialDimensions?.addons as any) ||
        savedCampaign?.addons ||
        initialCampaign?.addons,
    }
    setSavedCampaign(campaign)
    onCampaignSaved(campaign)
    onRefreshCampaigns?.()
    return campaign
  }

  const saveDraft = async () => {
    if (!uploadedFile && !savedCampaign?.creative?.url) {
      setSaveError('Choose an image creative before previewing your campaign.')
      return
    }

    const finalAdName =
      adName.trim() ||
      `${brandName.trim() || 'Ad Campaign'} - ${new Date().toLocaleDateString()}`
    const finalBrandName = brandName.trim() || 'PixelWord Advertiser'
    const finalHeadline = headline.trim() || 'Exclusive Promotion'
    const finalDesc = desc.trim()

    setIsSaving(true)
    setSaveError('')

    // Delay Sign Up until Checkout: guests preview locally without hitting a login wall
    if (!user) {
      const guestCampaign: StoredCampaign = {
        id: 'guest-draft',
        name: finalAdName,
        brandName: finalBrandName,
        headline: finalHeadline,
        description: finalDesc,
        callToAction: ctaType,
        width: adWidth,
        height: adHeight,
        startsAt: dateFrom,
        endsAt: dateTo,
        status: 'draft',
        city: initialDimensions?.city || initialCampaign?.city || 'Mumbai',
        slotId: initialDimensions?.slotId || initialCampaign?.slotId || 1,
        slotIdentifier: initialDimensions?.slotIdentifier || initialCampaign?.slotIdentifier,
        sizeCategory,
        durationDays: days || Number(durationPreset) || 1,
        subtotal: dynamicPrice.subtotal,
        gstAmount: dynamicPrice.gstAmount,
        totalAmount: dynamicPrice.totalAmount,
        addons: (initialDimensions?.addons as any) || initialCampaign?.addons,
        creative: {
          id: 'guest-creative',
          url: localPreviewUrl || savedCampaign?.creative?.url || '',
          alt: finalBrandName,
          width: adWidth,
          height: adHeight,
        },
      }
      setSavedCampaign(guestCampaign)
      setIsSaving(false)
      setStep(2)
      return
    }

    try {
      await uploadCampaignToServer()
      setStep(2)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save campaign.')
    } finally {
      setIsSaving(false)
    }
  }

  if (step === 2)
    return (
      <AdPreviewScreen
        onBack={() => setStep(1)}
        onNavigate={onNavigate}
        onProceedToCheckout={() => setStep(3)}
        campaign={savedCampaign as StoredCampaign}
      />
    )
  if (step === 3)
    return (
      <CheckoutScreen
        onNavigate={onNavigate}
        onBack={() => setStep(2)}
        campaign={savedCampaign}
        user={user}
        onAuthenticated={onAuthenticated}
        onPaymentConfirmed={onRefreshCampaigns}
        onBeforeCheckout={async () => {
          if (savedCampaign && savedCampaign.id !== 'guest-draft') {
            return savedCampaign
          }
          return uploadCampaignToServer()
        }}
      />
    )

  return (
    <div className="min-h-screen bg-background">
      <header className="flex items-center justify-between px-4 sm:px-8 py-3.5 sm:py-4 border-b border-black/6 bg-[rgba(245,247,252,0.95)] backdrop-blur-xl sticky top-0 z-50">
        <div className="flex items-center gap-2 sm:gap-4">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 sm:gap-2 text-muted-foreground hover:text-foreground text-xs sm:text-sm font-['Outfit']"
          >
            <ArrowLeft size={16} /> <span className="hidden sm:inline">Back to Canvas</span><span className="sm:hidden">Back</span>
          </button>
          <div className="w-px h-4 sm:h-5 bg-black/10" />
          <PwLogo size="sm" />
        </div>
        <div className="flex items-center gap-3 sm:gap-6">
          {steps.map((s, i) => (
            <div key={s} className="flex items-center gap-1.5 sm:gap-2">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-['Outfit'] font-bold ${step > i + 1 ? 'bg-[#00A882] text-black' : step === i + 1 ? 'bg-[#6C5FE6] text-white' : 'bg-black/8 text-muted-foreground'}`}
              >
                {step > i + 1 ? <Check size={12} /> : i + 1}
              </div>
              <span
                className={`text-xs sm:text-sm font-['Outfit'] hidden sm:inline ${step === i + 1 ? 'text-foreground font-semibold' : 'text-muted-foreground'}`}
              >
                {s}
              </span>
              {i < steps.length - 1 && <div className="w-4 sm:w-8 h-px bg-black/10 ml-1 sm:ml-2" />}
            </div>
          ))}
        </div>
        <div className="hidden sm:block w-32" />
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-6 sm:py-10">
        {step === 1 && (
          <div className="max-w-5xl">
            <h2 className="font-['Outfit'] font-black text-2xl sm:text-4xl text-foreground mb-1">
              {isEditingLive ? 'Edit Live Campaign' : 'Choose Your Space'}
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground font-['Inter'] mb-6 sm:mb-8">
              {isEditingLive
                ? 'Update your headline, description, business name, call-to-action, or creative banner with zero extra payment.'
                : 'Configure your ad dimensions, rental period, and upload your creative.'}
            </p>
            {isEditingLive && (
              <div className="mb-6 rounded-2xl border border-[#00A882]/30 bg-[#00A882]/10 px-4 py-3 text-xs font-['Inter'] text-[#007A5E] flex items-center gap-2.5">
                <Check size={15} className="shrink-0" />
                <span>
                  <strong>Live &amp; Paid Campaign:</strong> Your active canvas slot and remaining paid duration stay intact. Edits apply immediately without paying again.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              {/* Left — config column */}
              <div className="lg:col-span-3 space-y-5">
                {/* Space info */}
                <div className="rounded-2xl border border-[#6C5FE6]/20 bg-[#6C5FE6]/4 p-5 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#6C5FE6]/12 flex items-center justify-center shrink-0">
                    <MapPin size={18} className="text-[#6C5FE6]" />
                  </div>
                  <div className="flex-1 grid grid-cols-3 gap-4">
                    {[
                      ['Space ID', initialDimensions?.slotIdentifier || initialCampaign?.slotIdentifier || `SLOT-${initialDimensions?.slotId || 1}`],
                      ['Canvas', `${initialDimensions?.city || initialCampaign?.city || 'Mumbai'} Main Canvas`],
                      ['Location', `${initialDimensions?.city || initialCampaign?.city || 'Mumbai'}, India`],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                          {k}
                        </div>
                        <div className="text-sm font-['Outfit'] font-bold text-foreground mt-0.5">
                          {v}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Ad size picker - Strict 3 Standard Formats */}
                <div className="rounded-2xl border border-black/8 bg-card p-6">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="font-['Outfit'] font-bold text-base text-foreground">Standard Ad Formats</h3>
                    <span className="text-xs text-muted-foreground font-['JetBrains_Mono'] bg-[#EDF0F8] px-2 py-1 rounded-lg">
                      3 Certified Sizes
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground font-['Inter'] mb-5">
                    {isEditingLive
                      ? 'Ad format is locked to your paid slot.'
                      : 'Select one of our 3 high-impact canvas placements.'}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      {
                        key: 'small' as const,
                        name: 'Small',
                        dims: '100 × 100 px',
                        w: 100,
                        h: 100,
                        use: 'Square Icon / Logo Badge',
                        base: '₹50/day',
                      },
                      {
                        key: 'medium' as const,
                        name: 'Medium',
                        dims: '200 × 200 px',
                        w: 200,
                        h: 200,
                        use: 'Standard Feature Ad',
                        base: '₹150/day',
                        popular: true,
                      },
                      {
                        key: 'large' as const,
                        name: 'Large',
                        dims: '400 × 200 px',
                        w: 400,
                        h: 200,
                        use: 'Wide Premium Banner',
                        base: '₹300/day',
                      },
                    ].map((fmt) => {
                      const isSelected = sizeCategory === fmt.key
                      return (
                        <button
                          key={fmt.key}
                          type="button"
                          disabled={isEditingLive}
                          onClick={() => {
                            if (isEditingLive) return
                            setSizeCategory(fmt.key)
                            setAdWidth(fmt.w)
                            setAdHeight(fmt.h)
                          }}
                          className={`relative text-left p-4 rounded-xl border-2 transition-all ${
                            isEditingLive ? 'opacity-65 cursor-not-allowed' : ''
                          } ${
                            isSelected
                              ? 'border-[#6C5FE6] bg-[#6C5FE6]/5 shadow-sm'
                              : 'border-black/8 bg-[#F8FAFC] hover:border-[#6C5FE6]/40 hover:bg-white'
                          }`}
                        >
                          {fmt.popular && (
                            <span className="absolute -top-2.5 right-3 bg-[#6C5FE6] text-white text-[10px] font-['Outfit'] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                              Popular
                            </span>
                          )}
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="font-['Outfit'] font-bold text-sm text-foreground">
                              {fmt.name}
                            </span>
                            <span className="font-['JetBrains_Mono'] text-xs font-bold text-[#6C5FE6]">
                              {fmt.base}
                            </span>
                          </div>
                          <div className="font-['JetBrains_Mono'] text-xs text-muted-foreground mb-1">
                            {fmt.dims}
                          </div>
                          <p className="text-[11px] text-muted-foreground font-['Inter'] leading-tight">
                            {fmt.use}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Date range */}
                <div className="rounded-2xl border border-black/8 bg-card p-6">
                  <h3 className="font-['Outfit'] font-bold text-base text-foreground mb-1">
                    Rental Period
                  </h3>
                  <p className="text-xs text-muted-foreground font-['Inter'] mb-4">
                    {isEditingLive
                      ? 'Paid campaign schedule is active. Use Renew from Dashboard to extend duration.'
                      : 'Pick a quick duration or choose custom start and end dates.'}
                  </p>

                  {/* Duration preset dropdown */}
                  <div className="mb-4">
                    <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-2">
                      Duration
                    </label>
                    <div className="relative">
                      <select
                        disabled={isEditingLive}
                        value={durationPreset}
                        onChange={(e) => applyPreset(e.target.value)}
                        className="w-full appearance-none bg-[#6C5FE6]/8 border border-[#6C5FE6]/25 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] font-semibold text-[#6C5FE6] focus:outline-none focus:border-[#6C5FE6]/50 cursor-pointer pr-10 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {DURATION_PRESETS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        size={14}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C5FE6] pointer-events-none"
                      />
                    </div>
                  </div>

                  {/* Date pickers */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-2">
                        Start Date
                      </label>
                      <input
                        type="date"
                        disabled={isEditingLive}
                        value={dateFrom}
                        min={today}
                        onChange={(e) => handleDateFromChange(e.target.value)}
                        className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['JetBrains_Mono'] text-foreground focus:outline-none focus:border-[#6C5FE6]/50 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-2">
                        End Date
                      </label>
                      <input
                        type="date"
                        disabled={isEditingLive}
                        value={dateTo}
                        min={dateFrom || today}
                        onChange={(e) => handleDateToChange(e.target.value)}
                        className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['JetBrains_Mono'] text-foreground focus:outline-none focus:border-[#6C5FE6]/50 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  {/* Summary strip */}
                  {days > 0 && (
                    <div className="mt-3 flex items-center gap-2 text-xs text-[#00A882] font-['JetBrains_Mono'] bg-[#00A882]/8 rounded-lg px-3 py-2">
                      <Calendar size={12} />
                      Campaign runs for{' '}
                      <strong>
                        {days} day{days !== 1 ? 's' : ''}
                      </strong>{' '}
                      · {dateFrom} → {dateTo}
                    </div>
                  )}
                  {days === 0 && dateFrom && dateTo && (
                    <div className="mt-3 flex items-center gap-2 text-xs text-amber-600 font-['JetBrains_Mono'] bg-amber-50 rounded-lg px-3 py-2">
                      <AlertTriangle size={12} /> Start date and end date must be different
                    </div>
                  )}
                  {dateTo && dateFrom && new Date(dateTo) < new Date(dateFrom) && (
                    <div className="mt-3 flex items-center gap-2 text-xs text-red-500 font-['JetBrains_Mono'] bg-red-50 rounded-lg px-3 py-2">
                      <AlertTriangle size={12} /> End date must be after start date
                    </div>
                  )}
                </div>

                {/* Design guide + upload */}
                <div className="rounded-2xl border border-black/8 bg-card p-6">
                  <h3 className="font-['Outfit'] font-bold text-base text-foreground mb-1">
                    Design & Upload Your Ad
                  </h3>
                  <p className="text-xs text-muted-foreground font-['Inter'] mb-4">
                    Create your ad at exactly{' '}
                    <strong className="text-foreground font-semibold">
                      {adWidth} × {adHeight} px
                    </strong>
                    . You can design it using any tool and upload the finished file here.
                  </p>

                  {/* Design tool links */}
                  <div className="rounded-xl border border-[#6C5FE6]/15 bg-[#6C5FE6]/4 p-4 mb-4">
                    <div className="text-xs font-['Outfit'] font-bold text-[#6C5FE6] mb-3 flex items-center gap-1.5">
                      <Sparkles size={12} /> Design online for free
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        {
                          name: 'Canva',
                          url: 'https://www.canva.com',
                          desc: 'Drag & drop design',
                          emoji: '🎨',
                        },
                        {
                          name: 'Adobe Express',
                          url: 'https://express.adobe.com',
                          desc: 'Professional templates',
                          emoji: '✦',
                        },
                        {
                          name: 'Figma',
                          url: 'https://www.figma.com',
                          desc: 'For designers',
                          emoji: '🖼',
                        },
                      ].map((tool) => (
                        <a
                          key={tool.name}
                          href={tool.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex flex-col items-start gap-1 p-3 rounded-xl border border-black/6 bg-white hover:border-[#6C5FE6]/30 hover:bg-[#6C5FE6]/5 transition-all group"
                        >
                          <div className="text-xl mb-0.5">{tool.emoji}</div>
                          <div className="font-['Outfit'] font-bold text-xs text-foreground group-hover:text-[#6C5FE6] transition-colors">
                            {tool.name}
                          </div>
                          <div className="text-[10px] text-muted-foreground font-['Inter']">
                            {tool.desc}
                          </div>
                          <div className="flex items-center gap-0.5 text-[10px] text-[#6C5FE6] font-['Outfit'] font-semibold mt-0.5">
                            Open <ExternalLink size={9} />
                          </div>
                        </a>
                      ))}
                    </div>
                    <p className="text-[10px] text-muted-foreground font-['JetBrains_Mono'] mt-3 flex items-center gap-1">
                      <span className="text-amber-500">⚠</span>
                      Set canvas to{' '}
                      <strong>
                        {adWidth} × {adHeight} px
                      </strong>{' '}
                      when designing for a perfect fit on the canvas.
                    </p>
                  </div>

                  {/* Upload zone */}
                  <div
                    className={`rounded-xl border-2 border-dashed transition-all cursor-pointer group ${uploadedFile ? 'border-[#00A882]/40 bg-[#00A882]/5' : 'border-black/12 hover:border-[#6C5FE6]/40 hover:bg-[#6C5FE6]/3'}`}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) {
                          setUploadedFile(file)
                          setSaveError('')
                          if (!adName) {
                            const rawName = file.name
                              .replace(/\.[^/.]+$/, '')
                              .replace(/[^a-zA-Z0-9\s_-]/g, ' ')
                              .trim()
                            if (rawName) {
                              setAdName(`${rawName} Campaign`)
                            }
                          }
                        }
                      }}
                    />
                    {uploadedFile ? (
                      <div className="p-4 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#00A882]/15 flex items-center justify-center shrink-0">
                          <Check size={18} className="text-[#00A882]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-['Outfit'] font-bold text-foreground truncate">
                            {uploadedFile.name}
                          </div>
                          <div className="text-xs text-[#00A882] font-['JetBrains_Mono'] mt-0.5">
                            Ready to upload securely
                          </div>
                        </div>
                        <button
                          className="text-xs text-muted-foreground hover:text-foreground font-['Outfit'] shrink-0"
                          onClick={(e) => {
                            e.stopPropagation()
                            setUploadedFile(null)
                            if (fileInputRef.current) fileInputRef.current.value = ''
                          }}
                        >
                          Change
                        </button>
                      </div>
                    ) : (
                      <div className="p-6 flex flex-col items-center gap-2 text-center">
                        <div className="w-10 h-10 rounded-xl bg-[#EDF0F8] group-hover:bg-[#6C5FE6]/12 flex items-center justify-center transition-colors">
                          <Upload
                            size={18}
                            className="text-muted-foreground group-hover:text-[#6C5FE6] transition-colors"
                          />
                        </div>
                        <div className="text-sm font-['Outfit'] font-semibold text-foreground">
                          Drop your ad file here
                        </div>
                        <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                          JPG, PNG, GIF, WebP · Max 10 MB
                        </div>
                        <div className="text-xs text-muted-foreground font-['Inter']">
                          or design online above and come back to upload
                        </div>
                      </div>
                    )}
                  </div>
                  {saveError && (
                    <div className="mt-3 p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 rounded-xl text-xs text-red-600 dark:text-red-400 font-['Inter'] flex items-center gap-2">
                      <span className="font-bold">⚠</span>
                      <span>{saveError}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right — campaign info + cost */}
              <div className="lg:col-span-2 space-y-5">
                {/* Campaign Information */}
                <div className="rounded-2xl border border-black/8 bg-card p-5">
                  <div className="text-sm font-['Outfit'] font-bold text-foreground mb-1">
                    Campaign Information
                  </div>
                  <p className="text-xs text-muted-foreground font-['Inter'] mb-4">
                    Tell us about your ad so viewers know who it's from.
                  </p>
                  <div className="space-y-3">
                    {[
                      {
                        label: 'Campaign Name',
                        value: adName,
                        setter: setAdName,
                        placeholder: 'Summer Sale 2025',
                      },
                      {
                        label: 'Business Name',
                        value: brandName,
                        setter: setBrandName,
                        placeholder: 'Acme Corp',
                      },
                      {
                        label: 'Ad Headline',
                        value: headline,
                        setter: setHeadline,
                        placeholder: 'Up to 50% off this summer!',
                      },
                    ].map(({ label, value, setter, placeholder }) => (
                      <div key={label}>
                        <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                          {label}
                        </label>
                        <input
                          value={value}
                          onChange={(e) => setter(e.target.value)}
                          placeholder={placeholder}
                          className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-3.5 py-2 text-sm font-['Outfit'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]/50"
                        />
                      </div>
                    ))}
                    <div>
                      <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                        Description
                      </label>
                      <textarea
                        value={desc}
                        onChange={(e) => setDesc(e.target.value)}
                        placeholder="Tell customers why they should choose you..."
                        rows={2}
                        className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-3.5 py-2 text-sm font-['Outfit'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]/50 resize-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                        Call to Action
                      </label>
                      <div className="relative">
                        <select
                          value={ctaType}
                          onChange={(e) => setCtaType(e.target.value)}
                          className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-3.5 py-2 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]/50 appearance-none cursor-pointer"
                        >
                          {[
                            'Visit Website',
                            'Call Now',
                            'WhatsApp',
                            'Get Directions',
                            'Shop Now',
                            'Book Now',
                            'Learn More',
                          ].map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                        <ChevronDown
                          size={13}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dynamic Cost breakdown */}
                <div className="rounded-2xl border border-[#6C5FE6]/20 bg-[#6C5FE6]/4 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-['Outfit'] font-bold text-foreground">
                      Dynamic Cost Breakdown
                    </span>
                    <span className="text-[10px] font-['JetBrains_Mono'] px-2 py-0.5 rounded bg-[#00A882]/10 text-[#00A882] font-semibold">
                      Live Canvas Rate
                    </span>
                  </div>
                  <div className="space-y-2 text-sm">
                    {[
                      ['Ad Format', `${SIZE_CONFIGS[sizeCategory].label} (${adWidth} × ${adHeight} px)`],
                      ['Daily Rate', `₹${SIZE_CONFIGS[sizeCategory].baseDaily}/day`],
                      ['Duration', `${days} day${days !== 1 ? 's' : ''}`],
                      ...(dynamicPrice.durationDiscountPct > 0
                        ? [['Duration Discount', `-${dynamicPrice.durationDiscountPct}% applied`]]
                        : []),
                      ['Space Rental', `₹${dynamicPrice.spaceRentalSubtotal.toLocaleString()}`],
                      ['GST (18%)', `₹${dynamicPrice.gstAmount.toLocaleString()}`],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between">
                        <span className="text-muted-foreground font-['JetBrains_Mono'] text-xs">
                          {k}
                        </span>
                        <span className="text-foreground font-['JetBrains_Mono'] text-xs font-semibold">
                          {v}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-[#6C5FE6]/15 pt-3">
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="font-['Outfit'] font-bold text-sm text-foreground block">
                          Total Amount
                        </span>
                        <span className="text-[10px] text-muted-foreground font-['JetBrains_Mono']">
                          Inc. 18% GST (Transparent Rate)
                        </span>
                      </div>
                      <span className="font-['Outfit'] font-black text-2xl text-[#6C5FE6]">
                        {days > 0 ? `₹${dynamicPrice.totalAmount.toLocaleString()}` : '—'}
                      </span>
                    </div>
                  </div>
                  {days === 0 && (
                    <p className="text-xs text-amber-600 font-['Inter'] flex items-center gap-1">
                      <AlertTriangle size={11} /> Select valid dates to see total cost
                    </p>
                  )}
                </div>

                {/* Size reference table */}
                <div className="rounded-2xl border border-black/8 bg-card p-5">
                  <div className="text-xs font-['Outfit'] font-bold text-foreground mb-3">
                    Size Reference
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-black/5">
                        {['Size', 'Use for', '₹/day'].map((h) => (
                          <th
                            key={h}
                            className="text-left pb-2 text-muted-foreground font-['JetBrains_Mono'] font-medium"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="font-['JetBrains_Mono']">
                      {[
                        ['Small (100×100)', 'Square Icon / Logo Badge', '₹50'],
                        ['Medium (200×200)', 'Standard Feature Ad', '₹150'],
                        ['Large (400×200)', 'Wide Premium Banner', '₹300'],
                      ].map(([sz, use, cost]) => (
                        <tr key={sz} className="border-b border-black/4 last:border-0">
                          <td className="py-1.5 text-[#6C5FE6] font-semibold">{sz}</td>
                          <td className="py-1.5 text-muted-foreground">{use}</td>
                          <td className="py-1.5 text-foreground font-semibold">{cost}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {!isEditingLive && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200">
                    <Clock size={13} className="text-amber-500 mt-0.5 shrink-0" />
                    <p className="text-xs text-amber-700 font-['Inter'] leading-relaxed">
                      This space is reserved for <strong>10 minutes</strong> during checkout. Complete
                      payment to secure your dates.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between mt-10">
          <GhostBtn onClick={() => (isEditingLive ? onNavigate('dashboard') : onBack())}>
            <ChevronLeft size={16} /> {isEditingLive ? 'Back to Dashboard' : 'Back to Canvas'}
          </GhostBtn>
          <div className="flex flex-col items-end gap-2">
            {saveError && (
              <p className="max-w-md text-right text-xs font-['Inter'] text-red-500">{saveError}</p>
            )}
            <PrimaryBtn onClick={saveDraft} disabled={isSaving}>
              {isSaving
                ? isEditingLive
                  ? 'Updating Live Ad…'
                  : 'Saving Draft…'
                : isEditingLive
                  ? 'Save & Preview Live Ad'
                  : 'Save Draft & Preview'}{' '}
              <ArrowRight size={16} />
            </PrimaryBtn>
          </div>
        </div>
      </div>
    </div>
  )
}

