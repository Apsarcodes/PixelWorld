import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Account Profile | PixelWord',
  robots: { index: false, follow: false },
}

export default function ProfilePage() {
  return <PixelWorldApp initialUser={null} initialScreen="profile" />
}
