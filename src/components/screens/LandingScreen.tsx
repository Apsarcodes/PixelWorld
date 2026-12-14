import React, { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ChevronDown,
  Zap,
  TrendingUp,
  MapPin,
  ArrowRight,
  Sparkles,
  Megaphone,
  Check,
  Mail,
  Copy,
  ShieldCheck,
  Search,
  Share2,
  MousePointerClick,
  Upload,
  CreditCard,
  Grid3X3,
  X,
} from 'lucide-react'
import type { Screen, AppUser } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn } from '@/components/common/UIComponents'
import { IndiaMap } from '@/components/common/IndiaMap'
import { LandingCanvasPreview } from '@/components/common/LandingCanvasPreview'
import { CITY_SEO_DATA, PIXELWORD_FAQS } from '@/lib/seo'
import { SIZE_CONFIGS, type SizeCategory } from '@/lib/pricing'
import { isOwnerEmail } from '@/constants/auth'

export function LandingScreen({
  onNavigate,
  user,
  onLogout,
}: {
  onNavigate: (s: Screen) => void
  user?: AppUser | null
  onLogout?: () => void
}) {
  const router = useRouter()
  const [cityPickerPlan, setCityPickerPlan] = useState<{
    size: SizeCategory
    duration: number
    label: string
  } | null>(null)
  const [copiedSupport, setCopiedSupport] = useState(false)
  const featuredMetros = CITY_SEO_DATA.slice(0, 4)
  const secondaryMetros = CITY_SEO_DATA.slice(4)

  const copySupportEmail = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText('founder@pixelword.in').catch(() => {})
      setCopiedSupport(true)
      setTimeout(() => setCopiedSupport(false), 2000)
    }
  }

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <style>{`
        @keyframes float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
        @keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
        .animate-float { animation: float 4s ease-in-out infinite; }
        .gradient-text {
          background: linear-gradient(135deg, #6C5FE6 0%, #00A882 50%, #EC4899 100%);
          background-size: 200% 200%;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
          animation: shimmer 4s linear infinite;
        }
        ::-webkit-scrollbar { width: 0; }
      `}</style>

      {/* Nav */}
      <header className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 sm:px-8 py-3.5 sm:py-4 bg-[rgba(245,247,252,0.92)] backdrop-blur-xl border-b border-black/5 shadow-sm">
        <Link href="/" aria-label="PixelWord Home">
          <PwLogo />
        </Link>
        <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
          <Link
            href="/canvas"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors font-['Outfit'] font-medium"
          >
            Live Canvas
          </Link>
          <a
            href="#how-it-works-section"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors font-['Outfit'] font-medium"
          >
            How It Works
          </a>
          <a
            href="#pricing-section"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors font-['Outfit'] font-medium"
          >
            Pricing
          </a>
          <a
            href="#faq-section"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors font-['Outfit'] font-medium"
          >
            FAQ
          </a>
        </nav>
        <div className="flex items-center gap-2.5 sm:gap-3">
          {user ? (
            <>
              {user.role === 'admin' || isOwnerEmail(user.email) ? (
                <button
                  onClick={() => onNavigate('admin')}
                  className="hidden sm:inline-block text-xs sm:text-sm font-['Outfit'] font-semibold text-[#6C5FE6] hover:underline px-2 cursor-pointer"
                >
                  Admin Panel
                </button>
              ) : (
                <button
                  onClick={() => onNavigate('dashboard')}
                  className="hidden sm:inline-block text-xs sm:text-sm font-['Outfit'] font-semibold text-[#6C5FE6] hover:underline px-2 cursor-pointer"
                >
                  My Campaigns
                </button>
              )}
              <button
                onClick={() => onNavigate(user.role === 'admin' || isOwnerEmail(user.email) ? 'admin' : 'profile')}
                className="px-3 py-1.5 rounded-xl border border-black/8 bg-card text-foreground text-xs sm:text-sm font-['Outfit'] font-semibold hover:bg-black/5 transition-all shadow-sm"
              >
                {user.firstName || 'My Account'}
              </button>
              {onLogout && (
                <GhostBtn small onClick={onLogout}>
                  Sign Out
                </GhostBtn>
              )}
            </>
          ) : (
            <>
              <GhostBtn small onClick={() => onNavigate('login')}>
                Sign In
              </GhostBtn>
              <PrimaryBtn small onClick={() => onNavigate('signup')}>
                Sign Up
              </PrimaryBtn>
            </>
          )}
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative min-h-screen flex flex-col items-center justify-center pt-20 pb-8 px-6">
          {/* Background glow */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[400px] rounded-full bg-[#6C5FE6]/12 blur-[120px]" />
            <div className="absolute top-1/2 left-1/4 w-[400px] h-[400px] rounded-full bg-[#00A882]/10 blur-[100px]" />
            <div className="absolute top-1/2 right-1/4 w-[400px] h-[400px] rounded-full bg-[#EC4899]/8 blur-[100px]" />
          </div>

          {/* Badge */}
          <div className="flex items-center gap-2 mb-8 px-4 py-2 rounded-full border border-[#6C5FE6]/30 bg-[#6C5FE6]/10">
            <Sparkles size={14} className="text-[#6C5FE6]" />
            <span className="text-xs font-['Outfit'] font-semibold text-[#6C5FE6]">
              8 Metros across India · Real-time Canvas Billboards · Instant UPI Booking
            </span>
          </div>

          <h1 className="text-center font-['Outfit'] font-black text-5xl sm:text-6xl md:text-7xl lg:text-8xl leading-none tracking-tight max-w-4xl mb-6">
            <span className="text-foreground">Own Your Space.</span>
            <br />
            <span className="gradient-text">Get Discovered.</span>
          </h1>

          <p className="text-center text-base sm:text-lg text-muted-foreground max-w-xl mb-10 font-['Inter'] leading-relaxed">
            Rent interactive digital advertising space and put your brand on India&#39;s premier
            visual canvas. Location-based. Interactive. Unforgettable.
          </p>

          <div className="flex items-center gap-4 flex-wrap justify-center">
            <Link
              href="/canvas"
              className="inline-flex items-center justify-center gap-2 bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white font-['Outfit'] font-semibold rounded-xl transition-all duration-200 hover:shadow-[0_0_24px_rgba(124,111,247,0.4)] active:scale-[0.98] text-base px-8 py-4"
            >
              <Megaphone size={18} />
              Book an Ad Slot
              <ArrowRight size={17} />
            </Link>
            <a
              href="#pricing-section"
              className="inline-flex items-center gap-2 border border-black/10 bg-white/80 hover:border-black/25 text-foreground font-['Outfit'] font-semibold rounded-xl transition-all duration-200 text-base px-8 py-4"
            >
              View Pricing &amp; Starter Packs
            </a>
          </div>
          <p className="mt-4 text-xs font-['JetBrains_Mono'] text-muted-foreground">
            Browse cities &amp; preview your ad free — create an account only at checkout.
          </p>

          {/* Stats bar */}
          <div className="flex items-center gap-6 sm:gap-8 mt-10 py-5 px-6 sm:px-8 rounded-2xl bg-card border border-black/6 flex-wrap justify-center">
            {[
              { v: '8 Metros', l: 'Across India' },
              { v: 'From ₹50/day', l: '7-Day Pack ₹350' },
              { v: 'Razorpay', l: 'UPI · Cards · GST' },
              { v: 'No Wall', l: 'Preview Before Sign Up' },
            ].map((s) => (
              <div key={s.l} className="text-center">
                <div className="text-xl sm:text-2xl font-['Outfit'] font-black text-[#6C5FE6]">{s.v}</div>
                <div className="text-xs text-muted-foreground font-['JetBrains_Mono'] mt-0.5">
                  {s.l}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Live Canvas Snapshot on Homepage */}
        <section className="px-6 pb-16 max-w-6xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="font-['Outfit'] font-bold text-3xl sm:text-4xl text-foreground mb-3">
              See What a City Canvas Looks Like
            </h2>
            <p className="text-muted-foreground font-['Inter'] max-w-2xl mx-auto">
              Switch metros to preview live slot sizes (<code className="font-['JetBrains_Mono'] text-xs">100×100</code>, <code className="font-['JetBrains_Mono'] text-xs">200×200</code>, <code className="font-['JetBrains_Mono'] text-xs">400×200</code>) and click any open space to jump straight in.
            </p>
          </div>
          <LandingCanvasPreview />
        </section>

        {/* World Map section */}
        <section className="px-6 pb-16 max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="font-['Outfit'] font-bold text-3xl sm:text-4xl text-foreground mb-3">
              Active Canvases Across India
            </h2>
            <p className="text-muted-foreground font-['Inter']">
              Click any metro city to explore its interactive advertising canvas
            </p>
          </div>

          <div className="rounded-3xl border border-black/6 bg-card p-6 shadow-2xl">
            <IndiaMap onCitySelect={(slug) => router.push(`/cities/${slug}`)} />
          </div>

          {/* Metro cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
            {featuredMetros.map((c) => (
              <Link
                key={c.slug}
                href={`/cities/${c.slug}`}
                className="rounded-2xl border border-black/6 bg-card p-5 hover:border-[#6C5FE6]/30 transition-all cursor-pointer group block"
              >
                <div className="text-lg sm:text-xl mb-2 font-['Outfit'] font-bold text-foreground">
                  {c.icon} {c.name}
                </div>
                <div className="text-sm font-['Outfit'] font-semibold text-muted-foreground mb-1">
                  {c.state}
                </div>
                <div className="text-xs font-['JetBrains_Mono'] text-muted-foreground">
                  Interactive Ad Canvas
                </div>
                <div className="text-xs text-[#00A882] mt-2 font-['Outfit'] font-semibold group-hover:underline">
                  Explore {c.name} →
                </div>
              </Link>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
            {secondaryMetros.map((c) => (
              <Link
                key={c.slug}
                href={`/cities/${c.slug}`}
                className="px-4 py-2 rounded-xl border border-black/8 bg-card hover:border-[#6C5FE6]/35 text-xs font-['Outfit'] font-semibold text-foreground transition-all"
              >
                {c.icon} {c.name} Canvas →
              </Link>
            ))}
          </div>
        </section>

        {/* Features section */}
        <section className="px-6 py-16 max-w-6xl mx-auto">
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                icon: MapPin,
                title: 'Location-Based Precision',
                desc: 'Target audiences exactly where they are. Place ads in specific cities, commercial hubs, and metro canvases that matter to your business.',
                color: '#6C5FE6',
              },
              {
                icon: Zap,
                title: 'Interactive Ads',
                desc: 'Not just static banners — your ads include Call Now buttons, WhatsApp links, website redirects, and Google Maps directions built right in.',
                color: '#00A882',
              },
              {
                icon: TrendingUp,
                title: 'Real-Time Analytics',
                desc: 'Track impressions, interactions, CTA clicks, and engagement rates with your live campaign dashboard.',
                color: '#EC4899',
              },
            ].map((f) => (
              <div
                key={f.title}
                className="rounded-3xl border border-black/6 bg-card p-8 hover:border-black/8 transition-all group"
              >
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mb-6"
                  style={{ background: `${f.color}18` }}
                >
                  <f.icon size={22} style={{ color: f.color }} />
                </div>
                <h3 className="font-['Outfit'] font-bold text-xl text-foreground mb-3">{f.title}</h3>
                <p className="text-muted-foreground font-['Inter'] leading-relaxed text-sm">
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Who Sees My Ad section */}
        <section className="px-6 py-12 max-w-6xl mx-auto">
          <div className="rounded-3xl border border-black/8 bg-card p-8 sm:p-10">
            <div className="max-w-2xl mb-8">
              <span className="inline-flex items-center gap-1.5 text-xs font-['JetBrains_Mono'] font-semibold text-[#00A882] uppercase tracking-wider mb-2">
                Audience &amp; Discovery
              </span>
              <h2 className="font-['Outfit'] font-bold text-2xl sm:text-3xl text-foreground mb-2">
                Who Sees Your Ad?
              </h2>
              <p className="text-sm text-muted-foreground font-['Inter'] leading-relaxed">
                Your block sits inside dedicated city-level hubs built for local buyer discovery—so every tap converts straight to WhatsApp, Phone, Google Maps directions, or your store link.
              </p>
            </div>
            <div className="grid sm:grid-cols-3 gap-5">
              {[
                {
                  icon: Search,
                  title: 'City SEO & Local Search',
                  desc: 'Each metro (/cities/mumbai, /cities/bangalore, etc.) has structured Google schema & neighborhood keywords bringing organic local intent.',
                  color: '#6C5FE6',
                },
                {
                  icon: Share2,
                  title: 'Social & Community Traffic',
                  desc: 'Regional social campaigns, startup showcases, and shareable canvas links drive curious local audiences to browse live offers in one grid.',
                  color: '#00A882',
                },
                {
                  icon: MousePointerClick,
                  title: 'Direct Actionable CTAs',
                  desc: 'Category pills (Food, Real Estate, Tech, Retail) match high-intent browsers directly to Call Now, WhatsApp, Website, or Map Directions.',
                  color: '#EC4899',
                },
              ].map((item) => (
                <div key={item.title} className="rounded-2xl border border-black/6 bg-[#F8FAFC] p-5">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                    style={{ background: `${item.color}15` }}
                  >
                    <item.icon size={18} style={{ color: item.color }} />
                  </div>
                  <h3 className="font-['Outfit'] font-bold text-base text-foreground mb-1.5">{item.title}</h3>
                  <p className="text-xs text-muted-foreground font-['Inter'] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works 3-step visual strip right above Pricing */}
        <section id="how-it-works-section" className="px-6 py-12 max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <span className="inline-flex items-center gap-1.5 text-xs font-['JetBrains_Mono'] font-semibold text-[#6C5FE6] uppercase tracking-wider mb-2">
              3 Simple Steps
            </span>
            <h2 className="font-['Outfit'] font-bold text-3xl sm:text-4xl text-foreground mb-2">
              How PixelWord Works
            </h2>
            <p className="text-sm text-muted-foreground font-['Inter'] max-w-xl mx-auto">
              Test your layout and preview your creative right away—no signup required until you are ready to pay.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                icon: Grid3X3,
                title: 'Pick a City & Block',
                desc: 'Choose one of 8 Indian metros and select a Small (100×100), Medium (200×200), or Large (400×200) slot on the grid.',
              },
              {
                step: '02',
                icon: Upload,
                title: 'Upload Creative & CTA',
                desc: 'Add your banner image, headline, and direct action button (WhatsApp, Call Now, Maps Directions, or Website) and preview it live.',
              },
              {
                step: '03',
                icon: CreditCard,
                title: 'Pay via UPI & Go Live',
                desc: 'Sign in at checkout, optionally enter your 15-digit Business GSTIN for ITC, settle via any UPI app, and download your GST invoice.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-3xl border border-black/8 bg-card p-7 relative overflow-hidden"
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="w-11 h-11 rounded-2xl bg-[#6C5FE6]/12 flex items-center justify-center text-[#6C5FE6]">
                    <item.icon size={20} />
                  </div>
                  <span className="font-['JetBrains_Mono'] text-2xl font-black text-black/10">
                    {item.step}
                  </span>
                </div>
                <h3 className="font-['Outfit'] font-bold text-lg text-foreground mb-2">{item.title}</h3>
                <p className="text-sm text-muted-foreground font-['Inter'] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing section */}
        <section id="pricing-section" className="px-6 py-16 max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="font-['Outfit'] font-bold text-3xl sm:text-4xl text-foreground mb-3">
              Simple, Transparent Ad Pricing
            </h2>
            <p className="text-muted-foreground font-['Inter'] max-w-2xl mx-auto">
              Start with a <strong>7-Day Starter Pack</strong> or pick custom dates across all Indian metros. Save 5% (14+ days), 15% (30+ days), 20% (60+ days), or 25% (90+ days).
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {(
              [
                {
                  key: 'small',
                  useFor: 'Square Icon / Logo Badge',
                  starterBase: 350,
                  starterTotal: 413,
                  perks: ['100 × 100 px canvas block', 'Clickable brand CTA button', 'GST invoice with optional GSTIN'],
                },
                {
                  key: 'medium',
                  useFor: 'Standard Feature Ad',
                  popular: true,
                  starterBase: 1050,
                  starterTotal: 1239,
                  perks: ['200 × 200 px featured block', 'High visibility across city grid', 'WhatsApp, Call, Maps, or Website CTA'],
                },
                {
                  key: 'large',
                  useFor: 'Wide Premium Banner',
                  starterBase: 2100,
                  starterTotal: 2478,
                  perks: ['400 × 200 px wide banner', 'Maximum visual impact on canvas', 'Up to 25% multi-month savings'],
                },
              ] as const
            ).map((plan) => {
              const cfg = SIZE_CONFIGS[plan.key]
              return (
                <div
                  key={plan.key}
                  className={`rounded-3xl border bg-card p-7 flex flex-col justify-between relative ${
                    'popular' in plan && plan.popular
                      ? 'border-[#6C5FE6] ring-2 ring-[#6C5FE6]/20 shadow-lg'
                      : 'border-black/8'
                  }`}
                >
                  {'popular' in plan && plan.popular && (
                    <span className="absolute -top-3 right-6 bg-[#6C5FE6] text-white text-[11px] font-['Outfit'] font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                      Most Popular
                    </span>
                  )}
                  <div>
                    <div className="font-['Outfit'] font-bold text-xl text-foreground">{cfg.label}</div>
                    <div className="text-xs font-['JetBrains_Mono'] text-[#6C5FE6] mt-1">
                      {cfg.dims} · {plan.useFor}
                    </div>
                    <div className="mt-5">
                      <span className="font-['Outfit'] font-black text-4xl text-foreground">
                        ₹{cfg.baseDaily}
                      </span>
                      <span className="text-sm text-muted-foreground font-['Inter']"> / day + 18% GST</span>
                    </div>
                    <div className="mt-3 mb-6 rounded-xl bg-[#00A882]/8 border border-[#00A882]/20 px-3.5 py-2.5">
                      <div className="text-[11px] font-['Outfit'] font-bold text-[#00A882]">
                        7-Day Starter Pack
                      </div>
                      <div className="text-xs font-['JetBrains_Mono'] text-foreground mt-0.5">
                        ₹{plan.starterBase.toLocaleString('en-IN')} + GST = <strong>₹{plan.starterTotal.toLocaleString('en-IN')} total</strong>
                      </div>
                    </div>
                    <ul className="space-y-2.5 mb-7">
                      {plan.perks.map((perk) => (
                        <li key={perk} className="flex items-center gap-2 text-sm text-muted-foreground font-['Inter']">
                          <Check size={15} className="text-[#00A882] shrink-0" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() =>
                        setCityPickerPlan({
                          size: plan.key,
                          duration: 7,
                          label: `${cfg.label} (${cfg.dims}) — 7-Day Starter Pack`,
                        })
                      }
                      className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white font-['Outfit'] font-semibold text-sm transition-all cursor-pointer"
                    >
                      Book 7-Day Starter Pack <ArrowRight size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCityPickerPlan({
                          size: plan.key,
                          duration: 1,
                          label: `${cfg.label} (${cfg.dims}) — Custom Dates`,
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl border border-black/10 hover:bg-black/5 text-muted-foreground hover:text-foreground font-['Outfit'] font-semibold text-xs transition-all cursor-pointer"
                    >
                      Choose City &amp; Daily Dates
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* FAQ section */}
        <section id="faq-section" className="px-6 py-12 max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="font-['Outfit'] font-bold text-3xl text-foreground mb-2">
              Frequently Asked Questions
            </h2>
            <p className="text-sm text-muted-foreground font-['Inter']">
              Everything you need to know about advertising on PixelWord.
            </p>
          </div>
          <div className="space-y-3">
            {PIXELWORD_FAQS.map((item) => (
              <details
                key={item.question}
                className="group rounded-2xl border border-black/8 bg-card px-6 py-4"
              >
                <summary className="flex items-center justify-between cursor-pointer list-none font-['Outfit'] font-semibold text-base text-foreground">
                  <span>{item.question}</span>
                  <ChevronDown
                    size={18}
                    className="text-muted-foreground transition-transform group-open:rotate-180 shrink-0 ml-3"
                  />
                </summary>
                <p className="mt-3 text-sm text-muted-foreground font-['Inter'] leading-relaxed">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA banner */}
        <section className="px-6 pb-20 pt-6 max-w-6xl mx-auto">
          <div className="rounded-3xl bg-gradient-to-r from-[#6C5FE6]/10 via-[#8B7FFA]/8 to-[#00A882]/10 border border-[#6C5FE6]/15 p-10 sm:p-12 text-center relative overflow-hidden">
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 30% 50%, #6C5FE6 0%, transparent 50%), radial-gradient(circle at 70% 50%, #00A882 0%, transparent 50%)',
              }}
            />
            <div className="relative">
              <h2 className="font-['Outfit'] font-black text-3xl sm:text-4xl text-foreground mb-4">
                Ready to stake your claim?
              </h2>
              <p className="text-muted-foreground mb-8 font-['Inter']">
                Put your brand on India&#39;s interactive digital ad canvas today.
              </p>
              <Link
                href="/canvas"
                className="inline-flex items-center justify-center gap-2 bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white font-['Outfit'] font-semibold rounded-xl transition-all duration-200 hover:shadow-[0_0_24px_rgba(124,111,247,0.4)] text-base px-10 py-4"
              >
                Explore Live Canvas <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-black/8 bg-card/70 px-6 py-12">
        <div className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <PwLogo />
            <p className="text-xs text-muted-foreground font-['Inter'] leading-relaxed max-w-xs">
              India&#39;s location-based interactive digital advertising canvas. Browse free, book by the day across 8 metros via direct UPI, and download 18% GST invoices.
            </p>
            <div className="text-[11px] font-['JetBrains_Mono'] text-muted-foreground">
              Interactive Ad Network · India
            </div>
          </div>

          <div>
            <div className="text-xs font-['Outfit'] font-bold uppercase tracking-wider text-foreground mb-3">
              Platform &amp; Legal
            </div>
            <ul className="space-y-2 text-xs font-['Inter'] text-muted-foreground">
              <li>
                <Link href="/canvas" className="hover:text-foreground transition-colors">
                  Live Interactive Canvas
                </Link>
              </li>
              <li>
                <Link href="/cities" className="hover:text-foreground transition-colors">
                  All Indian Metros
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-foreground transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-foreground transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/refund-policy" className="hover:text-foreground transition-colors">
                  Refund &amp; Cancellation Policy
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <div className="text-xs font-['Outfit'] font-bold uppercase tracking-wider text-foreground mb-3">
              Metro Canvases
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-['Inter'] text-muted-foreground">
              {CITY_SEO_DATA.map((city) => (
                <Link
                  key={city.slug}
                  href={`/cities/${city.slug}`}
                  className="hover:text-foreground transition-colors"
                >
                  {city.name}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-['Outfit'] font-bold uppercase tracking-wider text-foreground mb-3">
              Support &amp; Billing Help
            </div>
            <div className="space-y-2.5 text-xs font-['Inter'] text-muted-foreground">
              <div className="flex items-center gap-2">
                <Mail size={13} className="text-[#6C5FE6] shrink-0" />
                <a href="mailto:founder@pixelword.in" className="text-foreground font-semibold hover:underline">
                  founder@pixelword.in
                </a>
                <button
                  type="button"
                  onClick={copySupportEmail}
                  className="text-[11px] font-['Outfit'] text-[#6C5FE6] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  aria-label="Copy support email"
                >
                  <Copy size={11} />
                  {copiedSupport ? 'Copied' : ''}
                </button>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck size={13} className="text-[#00A882] shrink-0 mt-0.5" />
                <span>
                  UPI settlement &amp; GSTIN invoice queries answered within 4 business hours (Mon–Sat, 9:30 AM – 7:00 PM IST).
                </span>
              </div>
              <div>
                <Link
                  href="/refund-policy"
                  className="inline-flex items-center gap-1 text-[#6C5FE6] font-semibold hover:underline"
                >
                  Razorpay Payment Protection &amp; Refunds →
                </Link>
              </div>
            </div>
          </div>
        </div>
        <div className="max-w-6xl mx-auto mt-10 pt-6 border-t border-black/6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground font-['JetBrains_Mono']">
          <span>© {new Date().getFullYear()} PixelWord (pixelword.in)</span>
          <span>Secured by Razorpay · 18% GST Tax Invoicing</span>
        </div>
      </footer>

      {/* Quick City Picker Modal for Pricing CTAs */}
      {cityPickerPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="bg-card border border-black/10 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative animate-in fade-in zoom-in-95 duration-150">
            <button
              type="button"
              onClick={() => setCityPickerPlan(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-black/5 cursor-pointer"
              aria-label="Close city selector"
            >
              <X size={18} />
            </button>
            <div className="text-xs font-['JetBrains_Mono'] text-[#6C5FE6] font-semibold uppercase tracking-wider mb-1">
              Step 1 of 3 · Select Target City
            </div>
            <h3 className="font-['Outfit'] font-black text-xl text-foreground mb-1">
              Which city canvas would you like?
            </h3>
            <p className="text-xs text-muted-foreground font-['Inter'] mb-5">
              Pre-selected plan: <strong className="text-foreground">{cityPickerPlan.label}</strong>
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {CITY_SEO_DATA.map((city) => (
                <button
                  key={city.slug}
                  type="button"
                  onClick={() => {
                    try {
                      sessionStorage.setItem(
                        'pixelworld_canvas_preset',
                        JSON.stringify({
                          size: cityPickerPlan.size,
                          duration: cityPickerPlan.duration,
                        }),
                      )
                    } catch {}
                    const target = `/canvas/${encodeURIComponent(city.slug)}`
                    setCityPickerPlan(null)
                    router.push(target)
                  }}
                  className="flex items-center justify-between p-3.5 rounded-2xl border border-black/8 bg-[#F8FAFC] hover:border-[#6C5FE6] hover:bg-[#6C5FE6]/5 text-left transition-all cursor-pointer group"
                >
                  <div>
                    <div className="font-['Outfit'] font-bold text-sm text-foreground group-hover:text-[#6C5FE6]">
                      {city.icon} {city.name}
                    </div>
                    <div className="text-[11px] text-muted-foreground font-['Inter']">{city.state}</div>
                  </div>
                  <ArrowRight size={14} className="text-muted-foreground group-hover:text-[#6C5FE6]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
