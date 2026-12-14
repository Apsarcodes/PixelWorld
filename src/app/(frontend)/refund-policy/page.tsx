import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { PwLogo } from '@/components/common/UIComponents'
import { SITE_URL } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Refund & Cancellation Policy',
  description:
    'Transparent UPI settlement protection, moderation rejection refunds, and cancellation terms for PixelWord advertisers.',
  alternates: {
    canonical: '/refund-policy',
  },
  openGraph: {
    title: 'Refund & Cancellation Policy | PixelWord',
    description:
      'What happens if a UPI payment succeeds and your slot does not activate, plus cancellation eligibility.',
    url: `${SITE_URL}/refund-policy`,
  },
}

export default function RefundPolicyPage() {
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
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00A882]/10 text-[#00A882] text-xs font-['Outfit'] font-bold">
            <RefreshCw size={13} /> Payment Protection Guarantee
          </div>
          <h1 className="font-['Outfit'] font-black text-3xl sm:text-4xl text-foreground">
            Refund &amp; Cancellation Policy
          </h1>
          <p className="text-xs font-['JetBrains_Mono'] text-muted-foreground">
            Last Updated: December 2026 · PixelWord (pixelword.in)
          </p>
        </div>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">
            1. If Money Was Debited But Your Ad Did Not Activate
          </h2>
          <p>
            All PixelWord payments are processed automatically via <strong>Razorpay Checkout</strong> (UPI QR/Intent, Cards, and NetBanking). Once Razorpay confirms settlement, your ad goes live immediately:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>If your bank/UPI app was debited and your campaign does not activate within a few minutes, email your Order ID and Razorpay Payment ID to{' '}
              <a href="mailto:founder@pixelword.in" className="text-[#6C5FE6] font-semibold hover:underline">
                founder@pixelword.in
              </a>.</li>
            <li>Our team will verify the Razorpay settlement immediately and either activate your full booked campaign duration (starting from activation time, so you lose zero paid days) or issue a <strong>100% refund</strong>.</li>
            <li>Duplicate payments or accidental double-debits for the same Order ID are refunded 100% automatically via Razorpay.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">2. Cancellation &amp; Moderation Rejections</h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li><strong>Before Activation / Pre-Launch Moderation Rejection:</strong> 100% full refund if you cancel before your campaign goes live or if your initial creative cannot be approved under our content guidelines.</li>
            <li><strong>After Campaign Activation:</strong> Because canvas space is exclusively reserved for your brand and made unavailable to other advertisers once published, completed days already served on the live canvas are non-refundable.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm font-['Inter'] text-muted-foreground leading-relaxed">
          <h2 className="font-['Outfit'] font-bold text-lg text-foreground">3. Refund Timeline &amp; Method</h2>
          <p>
            Approved refunds are credited back to your original UPI VPA or source bank account within <strong>5–7 business days</strong>. You will receive an email confirmation with your refund reference ID once processed.
          </p>
        </section>

        <div className="pt-6 border-t border-black/8 flex flex-wrap gap-4 text-xs font-['Outfit'] font-semibold text-[#6C5FE6]">
          <Link href="/privacy" className="hover:underline">Privacy Policy →</Link>
          <Link href="/terms" className="hover:underline">Terms &amp; Conditions →</Link>
        </div>
      </main>
    </div>
  )
}
