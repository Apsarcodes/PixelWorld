import type { Metadata } from 'next'
import PixelWorldApp from '../../PixelWorldApp'
import { getCitySeoBySlug, SITE_URL } from '@/lib/seo'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ city: string }>
}): Promise<Metadata> {
  const { city } = await params
  const slug = city.toLowerCase().trim()
  const meta = getCitySeoBySlug(slug)
  const cityName = meta?.name || slug.charAt(0).toUpperCase() + slug.slice(1)

  return {
    title: `${cityName} Live Interactive Ad Canvas — Book Digital Ad Space`,
    description: `Explore live ad spaces and available slots on the ${cityName} interactive advertising canvas. Reserve spaces from ₹50/day via Razorpay.`,
    alternates: {
      canonical: `/canvas/${slug}`,
    },
    openGraph: {
      title: `${cityName} Live Ad Canvas | PixelWord`,
      description: `Browse live digital ad spaces in ${cityName}, preview your creative, and publish instantly.`,
      url: `${SITE_URL}/canvas/${slug}`,
    },
  }
}

export default async function CityCanvasPage({
  params,
}: {
  params: Promise<{ city: string }>
}) {
  const { city } = await params
  return <PixelWorldApp initialUser={null} initialScreen="canvas" initialCity={city.toLowerCase()} />
}
