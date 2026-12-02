import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'
import { SITE_URL } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Live Interactive Ad Canvas — Book Digital Ad Space',
  description:
    'Explore live interactive digital advertising canvases across Mumbai, Delhi NCR, Bangalore, Chennai, Hyderabad, Pune, Kolkata & Ahmedabad. Reserve ad slots from ₹50/day via UPI.',
  alternates: {
    canonical: '/canvas',
  },
  openGraph: {
    title: 'Live Interactive Ad Canvas | PixelWord',
    description:
      'Browse available pixel ad spaces across 8 Indian metros, preview your ad, and book instantly with UPI.',
    url: `${SITE_URL}/canvas`,
  },
}

export default function CanvasPage() {
  return <PixelWorldApp initialUser={null} initialScreen="canvas" />
}
