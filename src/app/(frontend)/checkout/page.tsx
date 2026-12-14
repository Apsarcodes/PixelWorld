import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Checkout | PixelWord',
  robots: { index: false, follow: false },
}

export default function CheckoutPage() {
  return <PixelWorldApp initialUser={null} initialScreen="checkout" />
}
