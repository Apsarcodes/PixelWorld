import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, FileText } from 'lucide-react'
import { PwLogo } from '@/components/common/UIComponents'
import { SITE_URL } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Terms & Conditions',
  description:
    'Terms of service governing digital canvas ad bookings, content moderation, creative edits, and GST billing on PixelWord.',
  alternates: {
    canonical: '/terms',
  },
  openGraph: {
    title: 'Terms & Conditions | PixelWord',
    description:
      'Rules for booking interactive advertising space across Indian metros on PixelWord.',
    url: `${SITE_URL}/terms`,
  },
}

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-black/6 bg-[rgba(245,247,252,0.95)] backdrop-blur-xl px-6 sm:px-8 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-xs sm:text-sm font-['Outfit'] font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft size={16} /> Back to Home
          </Link>
          <PwLogo size="sm" />
          <Link href="/canvas" className="text-xs sm:text-sm font-['Outfit'] font-semibold text-[#6C5FE6] hover:underline">
            Live Canvas
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 sm:px-8 py-12 space-y-8">
        <div className="space-y-3 border-b border-black/8 pb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#6C5FE6]/10 text-[#6C5FE6] text-xs font-['Outfit'] font-bold">
            <FileText size={13} /> Advertiser Agreement
          </div>
          <h1 className="font-['Outfit'] font-black text-3xl sm:text-4xl text-foreground">
            Terms &amp; Conditions
          </h1>
          <p className="text-xs font-['JetBrains_Mono'] text-muted-foreground">
            Last Updated: December 2026 · PixelWord (Rafim Media, Chennai, India)
          </p>
        </div>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">1. Canvas Slot Reservations &amp; Pricing</h2>
          <p>
            PixelWord offers time-bound digital display blocks in three formats—Small (100×100 px at ₹50/day), Medium (200×200 px at ₹150/day), and Large (400×200 px at ₹300/day)—across supported Indian metro canvases. All bookings attract 18% Goods &amp; Services Tax (GST). Temporary checkout holds last 15 minutes until UPI settlement is submitted and confirmed.
          </p>
        </section>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">2. Content Guidelines &amp; Moderation</h2>
          <p>
            All creatives undergo automated format validation and content review. PixelWord strictly prohibits advertisements featuring:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Illegal products or services, unlicensed betting/gambling, hate speech, harassment, or adult/explicit imagery.</li>
            <li>Misleading financial guarantees, impersonation of government/banking portals, phishing links, or malware redirects.</li>
            <li>Copyrighted or trademarked material used without authorization from the rightful owner.</li>
          </ul>
          <p>
            PixelWord reserves the right to pause or decline any non-compliant creative. Where an ad is rejected during initial moderation prior to running, a full refund applies per our Refund &amp; Cancellation Policy.
          </p>
        </section>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">3. Editing Live Campaigns &amp; Expiry</h2>
          <p>
            Advertisers can review active campaign stats in their dashboard at any time. To swap a creative banner or update a CTA destination link during an active run without losing remaining days, open your campaign from the Dashboard or email{' '}
            <a href="mailto:support@pixelword.in" className="text-[#6C5FE6] font-semibold hover:underline">
              support@pixelword.in
            </a>{' '}
            with your Campaign ID. Slots automatically expire at the end of the paid duration unless renewed.
          </p>
        </section>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">4. GST Billing &amp; Governing Law</h2>
          <p>
            Registered Indian businesses may enter a valid 15-character GSTIN during checkout to record their tax registration on the issued GST invoice. These terms are governed by the laws of India, with courts in Chennai, Tamil Nadu having jurisdiction.
          </p>
        </section>

        <div className="pt-6 border-t border-black/8 flex flex-wrap gap-4 text-xs font-['Outfit'] font-semibold text-[#6C5FE6]">
          <Link href="/privacy" className="hover:underline">Privacy Policy →</Link>
          <Link href="/refund-policy" className="hover:underline">Refund &amp; Cancellation Policy →</Link>
        </div>
      </main>
    </div>
  )
}
