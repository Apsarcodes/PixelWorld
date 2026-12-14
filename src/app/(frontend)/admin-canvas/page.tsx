import type { Metadata } from 'next'
import PixelWorldApp from '../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Canvas Space Control | PixelWord Admin',
  robots: { index: false, follow: false },
}

export default function AdminCanvasPage() {
  return <PixelWorldApp initialUser={null} initialScreen="admin-canvas" isAdminSubdomain={true} />
}
