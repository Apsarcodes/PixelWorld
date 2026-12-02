import type { Metadata } from 'next'
import PixelWorldApp from './PixelWorldApp'
import { PIXELWORD_FAQS, SITE_URL } from '@/lib/seo'
import { SIZE_CONFIGS } from '@/lib/pricing'

export const metadata: Metadata = {
  alternates: {
    canonical: '/',
  },
}

const homeStructuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Service',
      name: 'PixelWord Interactive Digital Advertising',
      provider: { '@id': `${SITE_URL}/#organization` },
      serviceType: 'Digital Billboard & Pixel Canvas Advertising',
      areaServed: {
        '@type': 'Country',
        name: 'India',
      },
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'PixelWord Ad Space Formats',
        itemListElement: (['small', 'medium', 'large'] as const).map((key) => ({
          '@type': 'Offer',
          name: `${SIZE_CONFIGS[key].label} Ad Space (${SIZE_CONFIGS[key].dims})`,
          price: String(SIZE_CONFIGS[key].baseDaily),
          priceCurrency: 'INR',
          url: `${SITE_URL}/canvas`,
        })),
      },
    },
    {
      '@type': 'FAQPage',
      mainEntity: PIXELWORD_FAQS.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    },
  ],
}

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeStructuredData) }}
      />
      <PixelWorldApp initialUser={null} />
    </>
  )
}
