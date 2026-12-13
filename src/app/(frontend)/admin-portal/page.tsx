import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Admin Portal | PixelWord',
  description: 'PixelWord Operations, Moderation, Slot Inventory, and UPI Settlement Portal.',
  robots: {
    index: false,
    follow: false,
  },
}

export default function AdminPortalPage() {
  return <PixelWorldApp initialUser={null} initialScreen="admin" isAdminSubdomain={true} />
}
