import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Create Campaign | PixelWord',
  robots: { index: false, follow: false },
}

export default function CreateAdPage() {
  return <PixelWorldApp initialUser={null} initialScreen="create-ad" />
}
