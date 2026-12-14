import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Create Advertiser Account | PixelWord',
  alternates: { canonical: '/signup' },
}

export default function SignupPage() {
  return <PixelWorldApp initialUser={null} initialScreen="signup" />
}
