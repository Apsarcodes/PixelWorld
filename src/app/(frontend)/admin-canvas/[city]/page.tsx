import type { Metadata } from 'next'
import PixelWorldApp from '../../PixelWorldApp'

export const metadata: Metadata = {
  title: 'Canvas Space Control | PixelWord Admin',
  robots: { index: false, follow: false },
}

export default async function AdminCityCanvasPage({
  params,
}: {
  params: Promise<{ city: string }>
}) {
  const { city } = await params
  return (
    <PixelWorldApp
      initialUser={null}
      initialScreen="admin-canvas"
      initialCity={city.toLowerCase()}
      isAdminSubdomain={true}
    />
  )
}
