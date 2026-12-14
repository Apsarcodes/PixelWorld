import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Advertiser Dashboard | PixelWord',
  robots: { index: false, follow: false },
}

export default function DashboardPage() {
  return <PixelWorldApp initialUser={null} initialScreen="dashboard" />
}
