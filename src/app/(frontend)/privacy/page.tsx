import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, Shield } from 'lucide-react'
import { PwLogo } from '@/components/common/UIComponents'
import { SITE_URL } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'Learn how PixelWord (operated by Rafim Media) collects, uses, and protects your advertiser account, campaign media, and UPI transaction data.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    title: 'Privacy Policy | PixelWord',
    description:
      'Data privacy, security, and GST/UPI billing practices for PixelWord advertisers.',
    url: `${SITE_URL}/privacy`,
  },
}

export default function PrivacyPolicyPage() {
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
            <Shield size={13} /> Privacy & Data Protection
          </div>
          <h1 className="font-['Outfit'] font-black text-3xl sm:text-4xl text-foreground">
            Privacy Policy
          </h1>
          <p className="text-xs font-['JetBrains_Mono'] text-muted-foreground">
            Effective Date: December 2026 · Operated by Rafim Media (Chennai, Tamil Nadu, India)
          </p>
        </div>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">1. Information We Collect</h2>
          <p>
            When you explore city canvases or register to launch campaigns on <strong>pixelword.in</strong>, we collect only the information needed to deliver and verify your advertising bookings:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li><strong>Account Details:</strong> Name, email address, phone number, and optional company name provided during registration or profile updates.</li>
            <li><strong>Campaign Assets:</strong> Uploaded ad creatives (JPG, PNG, GIF, or WebP), headline, description, call-to-action links, and target city/slot metadata.</li>
            <li><strong>Payment & Tax Billing Metadata:</strong> 12-digit UPI UTR / transaction reference numbers, order IDs, payment settlement status, and optional 15-character Business GSTIN submitted for GST Input Tax Credit (ITC) invoicing. PixelWord does not store bank account passwords, UPI PINs, or card CVVs.</li>
            <li><strong>Canvas Analytics Events:</strong> Non-invasive campaign impression and CTA interaction counts used to generate real-time advertiser performance dashboards.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">2. How We Use Your Data</h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>To publish, moderate, and display active advertisements on the selected city canvas grid.</li>
            <li>To verify UPI settlements, issue 18% GST tax invoices, and email booking confirmations or OTP reset codes via transactional email.</li>
            <li>To prevent fraudulent UTR submissions, enforce slot reservations cleanly, and respond to customer support requests.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">3. Cookies & Session Security</h2>
          <p>
            We use secure HTTP-only authentication cookies to keep your advertiser session signed in across page reloads and protect private routes. Temporary browser storage (`localStorage` / `sessionStorage`) is used solely for non-sensitive UI preferences such as selected city canvas filters or in-progress guest draft state before checkout.
          </p>
        </section>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">4. Data Sharing & Retention</h2>
          <p>
            We never sell or rent advertiser emails or phone numbers to third-party brokers. Publicly visible ad fields (such as brand name, banner creative, and chosen public CTA link/number) appear on your selected city canvas while your campaign is active. Billing and audit records are retained as required under Indian GST and tax compliance laws.
          </p>
        </section>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">5. Contact & Data Requests</h2>
          <p>
            For account deletion, data export, or privacy inquiries, write to{' '}
            <a href="mailto:support@pixelword.in" className="text-[#6C5FE6] font-semibold hover:underline">
              support@pixelword.in
            </a>
            .
          </p>
        </section>

        <div className="pt-6 border-t border-black/8 flex flex-wrap gap-4 text-xs font-['Outfit'] font-semibold text-[#6C5FE6]">
          <Link href="/terms" className="hover:underline">Terms &amp; Conditions →</Link>
          <Link href="/refund-policy" className="hover:underline">Refund &amp; Cancellation Policy →</Link>
        </div>
      </main>
    </div>
  )
}
