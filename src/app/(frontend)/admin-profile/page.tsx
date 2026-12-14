import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Admin Profile | PixelWord',
  robots: { index: false, follow: false },
}

export default function AdminProfilePage() {
  return <PixelWorldApp initialUser={null} initialScreen="profile" isAdminSubdomain={true} />
}
