import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Renew & Expiring Campaigns | PixelWord',
  robots: { index: false, follow: false },
}

export default function ExpiringPage() {
  return <PixelWorldApp initialUser={null} initialScreen="expiring" />
}
