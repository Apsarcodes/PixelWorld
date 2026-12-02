import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'
import { SITE_URL } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Indian Metro Ad Canvases — 8 Major Cities',
  description:
    'Compare live interactive ad canvases across 8 Indian cities: Mumbai, Delhi NCR, Bangalore, Chennai, Hyderabad, Pune, Kolkata, and Ahmedabad.',
  alternates: {
    canonical: '/cities',
  },
  openGraph: {
    title: 'Indian Metro Ad Canvases | PixelWord',
    description:
      'Choose a metro city in India to explore live digital billboard canvas availability and book your ad space.',
    url: `${SITE_URL}/cities`,
  },
}

export default function CitiesPage() {
  return <PixelWorldApp initialUser={null} initialScreen="country" />
}
