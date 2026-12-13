import { NextResponse, type NextRequest } from 'next/server'

export function middleware(request: NextRequest) {
  const rawHost =
    request.headers.get('x-forwarded-host') || request.headers.get('host') || ''
  const hostname = rawHost.split(':')[0].toLowerCase().trim()
  const { pathname, search, searchParams } = request.nextUrl

  const isAdminHost = hostname.startsWith('admin.')
  if (!isAdminHost) {
    // Keep public user domain cleanly separated from admin routes in production
    const isPublicProdHost = hostname === 'pixelword.in' || hostname === 'www.pixelword.in'
    const requestedScreen = searchParams.get('screen') || ''
    if (
      isPublicProdHost &&
      (pathname === '/admin-portal' || requestedScreen.startsWith('admin'))
    ) {
      return NextResponse.redirect('https://admin.pixelword.in/', 302)
    }
    return NextResponse.next()
  }

  // Block public advertiser signup API on admin subdomain
  if (pathname.startsWith('/api/app-auth/signup')) {
    return Response.json(
      { error: 'Public registration is disabled on the PixelWord Admin Portal.' },
      { status: 403 },
    )
  }

  // Always allow API routes, Payload CMS admin, Next internals, and static assets on the admin subdomain
  if (
    pathname.startsWith('/api') ||
    (pathname.startsWith('/admin') && pathname !== '/admin-portal') ||
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico' ||
    pathname === '/icon.png' ||
    pathname === '/apple-icon.png' ||
    pathname === '/apple-touch-icon.png' ||
    pathname.startsWith('/pixelword-')
  ) {
    const res = NextResponse.next()
    res.headers.set('X-Robots-Tag', 'noindex, nofollow')
    return res
  }

  // Serve dedicated Admin Portal at / (and /login, /signup, /admin-portal) on admin subdomain — never advertiser signup
  if (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/admin-portal'
  ) {
    const rewriteUrl = request.nextUrl.clone()
    rewriteUrl.pathname = '/admin-portal'
    rewriteUrl.search = search
    const res = NextResponse.rewrite(rewriteUrl)
    res.headers.set('X-Robots-Tag', 'noindex, nofollow')
    return res
  }

  // Public marketplace routes accessed on admin subdomain bounce cleanly to main domain
  const mainOrigin = hostname.startsWith('admin.localhost')
    ? `http://${rawHost.replace(/^admin\./i, '')}`
    : `https://${hostname.replace(/^admin\./i, '')}`
  return NextResponse.redirect(`${mainOrigin}${pathname}${search}`, 302)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
}
