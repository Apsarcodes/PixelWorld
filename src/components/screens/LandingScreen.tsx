import React, { useState } from 'react'
import Link from 'next/link'
import {
  Globe,
  ChevronDown,
  Zap,
  TrendingUp,
  MapPin,
  ArrowRight,
  Sparkles,
  Megaphone,
  Check,
} from 'lucide-react'
import type { Screen, AppUser } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn } from '@/components/common/UIComponents'
import { WorldMap } from '@/components/common/WorldMap'
import { CITY_SEO_DATA, PIXELWORD_FAQS } from '@/lib/seo'
import { SIZE_CONFIGS } from '@/lib/pricing'

export function LandingScreen({
  onNavigate,
  user,
  onLogout,
}: {
  onNavigate: (s: Screen) => void
  user?: AppUser | null
  onLogout?: () => void
}) {
  const [navOpen, setNavOpen] = useState(false)
  const featuredMetros = CITY_SEO_DATA.slice(0, 4)
  const secondaryMetros = CITY_SEO_DATA.slice(4)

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
          <Link
            href="/cities"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors font-['Outfit'] font-medium"
          >
            Indian Metros
          </Link>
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
              <button
                onClick={() => onNavigate('dashboard')}
                className="hidden sm:inline-block text-xs sm:text-sm font-['Outfit'] font-semibold text-[#6C5FE6] hover:underline px-2"
              >
                My Campaigns
              </button>
              <button
                onClick={() => onNavigate(user.role === 'admin' ? 'admin' : 'profile')}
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
              href="/cities"
              className="inline-flex items-center justify-center gap-2 bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white font-['Outfit'] font-semibold rounded-xl transition-all duration-200 hover:shadow-[0_0_24px_rgba(124,111,247,0.4)] active:scale-[0.98] text-base px-8 py-4"
            >
              <Globe size={18} />
              Explore Indian Metros
            </Link>
            {user ? (
              <GhostBtn onClick={() => onNavigate('create-ad')} className="text-base px-8 py-4">
                <Megaphone size={18} />
                Post Your Ad
              </GhostBtn>
            ) : (
              <Link
                href="/canvas"
                className="inline-flex items-center gap-2 border border-black/8 hover:border-black/20 text-foreground/80 hover:text-foreground font-['Outfit'] font-medium rounded-xl transition-all duration-200 text-base px-8 py-4"
              >
                <Megaphone size={18} />
                Explore Canvas
              </Link>
            )}
          </div>

          {/* Stats bar */}
          <div className="flex items-center gap-6 sm:gap-8 mt-12 py-5 px-6 sm:px-8 rounded-2xl bg-card border border-black/6 flex-wrap justify-center">
            {[
              { v: '8 Metros', l: 'Across India' },
              { v: 'From ₹50/day', l: 'Transparent Pricing' },
              { v: 'Direct UPI', l: 'Instant Booking' },
              { v: 'Real-Time', l: 'Live Ad Canvas' },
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
            <WorldMap onCountryClick={() => onNavigate('country')} />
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

        {/* Pricing section */}
        <section id="pricing-section" className="px-6 py-16 max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="font-['Outfit'] font-bold text-3xl sm:text-4xl text-foreground mb-3">
              Simple, Transparent Ad Pricing
            </h2>
            <p className="text-muted-foreground font-['Inter'] max-w-2xl mx-auto">
              Choose from 3 standard canvas formats across all Indian metros. Save 5% on 14+ days, 15% on 30+ days, 20% on 60+ days, and 25% on 90+ days.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {(
              [
                {
                  key: 'small',
                  useFor: 'Square Icon / Logo Badge',
                  perks: ['100 × 100 px canvas block', 'Clickable brand CTA button', 'Instant UPI activation & GST invoice'],
                },
                {
                  key: 'medium',
                  useFor: 'Standard Feature Ad',
                  popular: true,
                  perks: ['200 × 200 px featured block', 'High visibility across city grid', 'WhatsApp, Call, or Website CTA'],
                },
                {
                  key: 'large',
                  useFor: 'Wide Premium Banner',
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
                    <div className="mt-5 mb-6">
                      <span className="font-['Outfit'] font-black text-4xl text-foreground">
                        ₹{cfg.baseDaily}
                      </span>
                      <span className="text-sm text-muted-foreground font-['Inter']"> / day + 18% GST</span>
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

                  <Link
                    href="/canvas"
                    className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white font-['Outfit'] font-semibold text-sm transition-all"
                  >
                    Book {cfg.label} Slot <ArrowRight size={15} />
                  </Link>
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
        <div className="max-w-6xl mx-auto grid sm:grid-cols-3 gap-8">
          <div className="space-y-3">
            <PwLogo />
            <p className="text-xs text-muted-foreground font-['Inter'] leading-relaxed max-w-xs">
              India&#39;s location-based interactive digital advertising canvas. Book ad space by the
              day across 8 major metros with instant UPI checkout.
            </p>
          </div>
          <div>
            <div className="text-xs font-['Outfit'] font-bold uppercase tracking-wider text-foreground mb-3">
              Platform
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
                <a href="#pricing-section" className="hover:text-foreground transition-colors">
                  Ad Formats & Pricing
                </a>
              </li>
              <li>
                <a href="#faq-section" className="hover:text-foreground transition-colors">
                  FAQ
                </a>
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
        </div>
        <div className="max-w-6xl mx-auto mt-10 pt-6 border-t border-black/6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground font-['JetBrains_Mono']">
          <span>© {new Date().getFullYear()} PixelWord (pixelword.in)</span>
          <span>UPI Instant Booking · GST Tax Invoicing</span>
        </div>
      </footer>
    </div>
  )
}
