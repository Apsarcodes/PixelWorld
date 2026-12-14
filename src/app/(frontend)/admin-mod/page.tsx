import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Ad Moderation Queue | PixelWord Admin',
  robots: { index: false, follow: false },
}

export default function AdminModPage() {
  return <PixelWorldApp initialUser={null} initialScreen="admin-mod" isAdminSubdomain={true} />
}
