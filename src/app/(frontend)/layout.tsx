import React from 'react'
import type { Metadata } from 'next'
import Script from 'next/script'
import { Inter, JetBrains_Mono, Outfit } from 'next/font/google'
import { BodyCustomCode, renderHeadCustomCode } from '@/lib/make-custom-code'
import { makeSiteSettings, sanitizeHtmlAttribute } from '@/lib/make-site-settings'
import { getCanonicalSiteUrl, SITE_URL } from '@/lib/seo'
import './styles.css'

const inter = Inter({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
})

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800', '900'],
  variable: '--font-outfit',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

const siteUrl = getCanonicalSiteUrl()
const defaultTitle = 'PixelWord — Location-Based Digital Advertising Marketplace'
const title = makeSiteSettings.title ?? defaultTitle
const description =
  makeSiteSettings.description ??
  'PixelWord is India’s hyper-local digital advertising marketplace with live pixel canvas exploration across 8 Indian metros and instant UPI campaign booking starting at ₹50/day.'
const favicon = makeSiteSettings.icons?.icon
const socialImage = makeSiteSettings.openGraph?.image
const googleAnalyticsId = sanitizeHtmlAttribute(makeSiteSettings.analytics?.googleAnalyticsId)
const googleSiteVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION

const iconFallback = {
  icon: [
    { url: '/icon.png', type: 'image/png', sizes: '64x64' },
    { url: '/favicon.ico', sizes: 'any' },
  ],
  apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: title,
    template: '%s | PixelWord',
  },
  description,
  keywords: [
    'PixelWord',
    'pixelword',
    'pixelword.in',
    'digital advertising India',
    'interactive digital billboard',
    'pixel ad canvas',
    'hyperlocal advertising India',
    'online billboard booking',
    'Mumbai digital ads',
    'Bangalore digital ads',
    'Delhi NCR digital ads',
    'Chennai digital ads',
  ],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: favicon ? { icon: favicon, apple: '/apple-touch-icon.png' } : iconFallback,
  ...(googleSiteVerification ? { verification: { google: googleSiteVerification } } : {}),
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: SITE_URL,
    siteName: 'PixelWord',
    title,
    description,
    ...(socialImage
      ? {
          images: [{ url: socialImage, width: 1200, height: 630, alt: 'PixelWord Digital Advertising Marketplace' }],
        }
      : {}),
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    ...(socialImage ? { images: [socialImage] } : {}),
  },
}

const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'PixelWord',
      alternateName: ['pixelword', 'pixelword.in', 'PixelWord Advertising'],
      url: SITE_URL,
      logo: `${SITE_URL}/pixelword-icon.png`,
      areaServed: {
        '@type': 'Country',
        name: 'India',
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: 'PixelWord',
      alternateName: ['pixelword', 'pixelword.in'],
      url: SITE_URL,
      publisher: { '@id': `${SITE_URL}/#organization` },
      description,
      inLanguage: 'en-IN',
    },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const language = sanitizeHtmlAttribute(makeSiteSettings.language) || 'en'
  const addBypassLinks = makeSiteSettings.accessibility?.addBypassLinks === true
  const customScripts = makeSiteSettings.customScripts

  return (
    <html
      lang={language}
      suppressHydrationWarning
      className={`${inter.variable} ${outfit.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var h=location.hostname,p=location.pathname,q=new URLSearchParams(location.search),sc=q.get('screen'),ct=q.get('city'),so=localStorage.getItem('pixelworld_signed_out')==='true',ss=!so?localStorage.getItem('pixelworld_active_screen'):null,sct=localStorage.getItem('pixelworld_selected_city');var ns=(p==='/'&&((sc&&sc!=='landing')||(ss&&ss!=='landing'&&ss!=='login'&&ss!=='signup')));var nc=(p==='/canvas'&&((ct&&ct.toLowerCase()!=='mumbai')||(sct&&sct.toLowerCase()!=='mumbai')));if(h.indexOf('admin.')===0||ns||nc){document.documentElement.classList.add('pw-syncing');setTimeout(function(){document.documentElement.classList.remove('pw-syncing');},1800);}}catch(e){}})();`,
          }}
        />
        {renderHeadCustomCode(customScripts?.headStart, 'head-start')}
        {renderHeadCustomCode(customScripts?.headEnd, 'head-end')}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd),
          }}
        />
      </head>
      <body className="min-h-screen bg-white text-zinc-950 antialiased font-['Inter']">
        <BodyCustomCode html={customScripts?.bodyStart} />
        {addBypassLinks && (
          <a className="figma-bypass-link" href="#root">
            Skip to content
          </a>
        )}
        <div id="root" tabIndex={-1}>
          {children}
        </div>
        {googleAnalyticsId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${googleAnalyticsId}`}
              strategy="afterInteractive"
            />
            <Script id="figma-google-analytics" strategy="afterInteractive">
              {`
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', ${JSON.stringify(googleAnalyticsId)});
`}
            </Script>
          </>
        )}
        <BodyCustomCode html={customScripts?.bodyEnd} />
      </body>
    </html>
  )
}
