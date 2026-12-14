import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Sign In | PixelWord',
  alternates: { canonical: '/login' },
}

export default function LoginPage() {
  return <PixelWorldApp initialUser={null} initialScreen="login" />
}
