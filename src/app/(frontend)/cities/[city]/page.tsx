import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight, Check, Globe, MapPin, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import { CITY_SEO_DATA, getCitySeoBySlug, SITE_URL } from '@/lib/seo'
import { SIZE_CONFIGS } from '@/lib/pricing'
import { PwLogo } from '@/components/common/UIComponents'
import { BookCityPlanLink } from '@/components/common/BookCityPlanLink'

export function generateStaticParams() {
  return CITY_SEO_DATA.map((city) => ({ city: city.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ city: string }>
}): Promise<Metadata> {
  const { city: slug } = await params
  const city = getCitySeoBySlug(slug)
  if (!city) return {}

  const title = `${city.headline} — Digital Ad Space from ₹50/day`
  return {
    title,
    description: city.description,
    keywords: city.keywords,
    alternates: {
      canonical: `/cities/${city.slug}`,
    },
    openGraph: {
      title: `${title} | PixelWord`,
      description: city.description,
      url: `${SITE_URL}/cities/${city.slug}`,
      type: 'website',
      locale: 'en_IN',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | PixelWord`,
      description: city.description,
    },
  }
}

export default async function CityLandingPage({
  params,
}: {
  params: Promise<{ city: string }>
}) {
  const { city: slug } = await params
  const city = getCitySeoBySlug(slug)
  if (!city) notFound()

  const otherCities = CITY_SEO_DATA.filter((c) => c.slug !== city.slug)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Indian Metros', item: `${SITE_URL}/cities` },
          {
            '@type': 'ListItem',
            position: 3,
            name: city.name,
            item: `${SITE_URL}/cities/${city.slug}`,
          },
        ],
      },
      {
        '@type': 'Service',
        name: city.headline,
        description: city.description,
        provider: { '@id': `${SITE_URL}/#organization` },
        areaServed: {
          '@type': 'City',
          name: city.name,
          containedInPlace: {
            '@type': 'State',
            name: city.state,
          },
        },
        offers: {
          '@type': 'AggregateOffer',
          lowPrice: String(SIZE_CONFIGS.small.baseDaily),
          highPrice: String(SIZE_CONFIGS.large.baseDaily),
          priceCurrency: 'INR',
        },
      },
    ],
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header className="sticky top-0 z-50 flex items-center justify-between px-4 sm:px-8 py-4 border-b border-black/6 bg-[rgba(245,247,252,0.94)] backdrop-blur-xl">
        <div className="flex items-center gap-4">
          <Link
            href="/cities"
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground font-['Outfit']"
          >
            <ArrowLeft size={16} /> All Metros
          </Link>
          <div className="w-px h-5 bg-black/10" />
          <Link href="/" aria-label="PixelWord Home">
            <PwLogo />
          </Link>
        </div>

        <Link
          href={`/canvas/${city.slug}`}
          className="inline-flex items-center gap-2 bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white font-['Outfit'] font-semibold px-4 py-2 rounded-xl text-sm transition-all"
        >
          Open {city.name} Canvas <ArrowRight size={15} />
        </Link>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-14 space-y-14">
        {/* Hero */}
        <section className="space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#6C5FE6]/25 bg-[#6C5FE6]/10 text-[#6C5FE6] text-xs font-['Outfit'] font-semibold">
            <MapPin size={13} /> {city.name}, {city.state} · Live Pixel Canvas
          </div>

          <h1 className="font-['Outfit'] font-black text-4xl sm:text-6xl tracking-tight leading-tight">
            {city.icon} {city.headline}
          </h1>

          <p className="text-lg text-muted-foreground font-['Inter'] leading-relaxed max-w-3xl">
            {city.description}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={`/canvas/${city.slug}`}
              className="inline-flex items-center gap-2 bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white font-['Outfit'] font-semibold px-7 py-3.5 rounded-xl text-base transition-all shadow-sm"
            >
              <Globe size={18} /> Explore {city.name} Canvas
            </Link>
            <Link
              href="/cities"
              className="inline-flex items-center gap-2 border border-black/10 bg-card hover:bg-black/5 text-foreground font-['Outfit'] font-medium px-7 py-3.5 rounded-xl text-base transition-all"
            >
              Compare All 8 Metros
            </Link>
          </div>
        </section>

        {/* Coverage highlights */}
        <section className="rounded-3xl border border-black/8 bg-card p-8 space-y-5">
          <h2 className="font-['Outfit'] font-bold text-2xl">
            Key {city.name} Commercial Zones Covered
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {city.highlights.map((area) => (
              <div
                key={area}
                className="flex items-center gap-3 p-4 rounded-2xl bg-[#F5F7FC] border border-black/6"
              >
                <div className="w-8 h-8 rounded-xl bg-[#00A882]/15 text-[#00A882] flex items-center justify-center shrink-0">
                  <Check size={16} />
                </div>
                <span className="font-['Outfit'] font-semibold text-sm">{area}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Transparent Pricing */}
        <section className="space-y-6">
          <div>
            <h2 className="font-['Outfit'] font-bold text-2xl">
              {city.name} Digital Ad Space Rates
            </h2>
            <p className="text-sm text-muted-foreground font-['Inter'] mt-1">
              Transparent daily pricing across every PixelWord metro canvas. Bulk discounts up to 25% on multi-week bookings.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {(
              [
                { key: 'small', desc: 'Square Icon / Logo Badge', popular: false },
                { key: 'medium', desc: 'Standard Feature Ad', popular: true },
                { key: 'large', desc: 'Wide Premium Banner', popular: false },
              ] as const
            ).map(({ key, desc, popular }) => {
              const cfg = SIZE_CONFIGS[key]
              return (
                <div
                  key={key}
                  className={`rounded-2xl border p-6 bg-card flex flex-col justify-between ${
                    popular ? 'border-[#6C5FE6] ring-2 ring-[#6C5FE6]/20' : 'border-black/8'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-['Outfit'] font-bold text-lg">{cfg.label}</span>
                      {popular && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#6C5FE6] text-white text-[10px] font-['Outfit'] font-bold uppercase">
                          Popular
                        </span>
                      )}
                    </div>
                    <div className="font-['JetBrains_Mono'] text-xs text-muted-foreground mb-4">
                      {cfg.dims} · {desc}
                    </div>
                    <div className="font-['Outfit'] font-black text-3xl text-[#6C5FE6] mb-1">
                      ₹{cfg.baseDaily}
                      <span className="text-sm font-normal text-muted-foreground">/day + GST</span>
                    </div>
                    <div className="text-[11px] font-['JetBrains_Mono'] text-[#00A882] font-semibold mb-4">
                      7-Day Starter Pack: ₹{(cfg.baseDaily * 7).toLocaleString('en-IN')} + GST
                    </div>
                  </div>
                  <BookCityPlanLink
                    citySlug={city.slug}
                    sizeKey={key}
                    durationDays={7}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-[#6C5FE6]/10 hover:bg-[#6C5FE6] text-[#6C5FE6] hover:text-white font-['Outfit'] font-semibold text-sm transition-all"
                  >
                    Book {cfg.label} Space <ArrowRight size={14} />
                  </BookCityPlanLink>
                </div>
              )
            })}
          </div>
        </section>

        {/* Benefits */}
        <section className="grid sm:grid-cols-3 gap-5">
          {[
            {
              icon: Zap,
              title: 'Interactive CTAs',
              desc: 'Attach direct Website, Call, WhatsApp, or Google Maps buttons to your ad.',
            },
            {
              icon: Sparkles,
              title: 'Instant UPI Activation',
              desc: 'Scan via GPay, PhonePe, Paytm, or BHIM and go live immediately.',
            },
            {
              icon: ShieldCheck,
              title: 'GST Tax Invoice',
              desc: 'Receive an automated GST invoice and live engagement analytics.',
            },
          ].map((item) => (
            <div key={item.title} className="rounded-2xl border border-black/8 bg-card p-6">
              <item.icon size={20} className="text-[#6C5FE6] mb-3" />
              <h3 className="font-['Outfit'] font-bold text-base mb-1.5">{item.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </section>

        {/* Internal links to other metros */}
        <section className="pt-4 border-t border-black/8">
          <h2 className="font-['Outfit'] font-bold text-xl mb-4">
            Explore Other Indian Metro Canvases
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {otherCities.map((c) => (
              <Link
                key={c.slug}
                href={`/cities/${c.slug}`}
                className="p-3.5 rounded-xl border border-black/8 bg-card hover:border-[#6C5FE6]/40 transition-all text-sm font-['Outfit'] font-semibold flex items-center gap-2"
              >
                <span>{c.icon}</span>
                <span>{c.name}</span>
              </Link>
            ))}
          </div>
        </section>
        {/* Support & Legal Footer */}
        <footer className="pt-8 border-t border-black/8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground font-['Inter']">
          <div>
            PixelWord · Contact:{' '}
            <a href="mailto:founder@pixelword.in" className="text-[#6C5FE6] font-semibold hover:underline">
              founder@pixelword.in
            </a>
          </div>
          <div className="flex flex-wrap gap-4">
            <Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-foreground">Terms &amp; Conditions</Link>
            <Link href="/refund-policy" className="hover:text-foreground">Refund Policy</Link>
          </div>
        </footer>
      </main>
    </div>
  )
}
