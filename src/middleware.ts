import { NextResponse, type NextRequest } from 'next/server'

const SCREEN_TO_PATH: Record<string, string> = {
  landing: '/',
  country: '/cities',
  canvas: '/canvas',
  'create-ad': '/create-ad',
  checkout: '/checkout',
  dashboard: '/dashboard',
  expiring: '/expiring',
  login: '/login',
  signup: '/signup',
  profile: '/profile',
  admin: '/admin-portal',
  'admin-canvas': '/admin-canvas',
  'admin-mod': '/admin-mod',
}

export function middleware(request: NextRequest) {
  const rawHost =
    request.headers.get('x-forwarded-host') || request.headers.get('host') || ''
  const hostname = rawHost.split(':')[0].toLowerCase().trim()
  const { pathname, search, searchParams } = request.nextUrl

  const isAdminHost = hostname.startsWith('admin.')
  const isPayloadCmsAdmin = pathname === '/admin' || pathname.startsWith('/admin/')

  if (!isAdminHost) {
    const isPublicProdHost = hostname === 'pixelword.in' || hostname === 'www.pixelword.in'
    const requestedScreen = searchParams.get('screen') || ''

    if (
      isPublicProdHost &&
      (pathname === '/admin-portal' ||
        pathname === '/admin-canvas' ||
        pathname === '/admin-mod' ||
        pathname === '/admin-profile' ||
        requestedScreen.startsWith('admin'))
    ) {
      const adminSubPath =
        requestedScreen === 'admin-canvas' || pathname === '/admin-canvas'
          ? '/admin-canvas'
          : requestedScreen === 'admin-mod' || pathname === '/admin-mod'
            ? '/admin-mod'
            : pathname === '/admin-profile'
              ? '/profile'
              : '/'
      return NextResponse.redirect(`https://admin.pixelword.in${adminSubPath}`, 302)
    }

    // Redirect legacy ?screen=... URLs to clean path URLs
    if (requestedScreen && SCREEN_TO_PATH[requestedScreen]) {
      const cleanUrl = request.nextUrl.clone()
      cleanUrl.pathname = SCREEN_TO_PATH[requestedScreen]
      cleanUrl.searchParams.delete('screen')
      return NextResponse.redirect(cleanUrl, 302)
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

  // Always allow API routes, Payload CMS admin (/admin or /admin/*), Next internals, and static assets
  if (
    pathname.startsWith('/api') ||
    isPayloadCmsAdmin ||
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

  // Redirect legacy ?screen=... URLs on admin subdomain to clean paths
  const requestedScreen = searchParams.get('screen') || ''
  if (requestedScreen) {
    const cleanUrl = request.nextUrl.clone()
    cleanUrl.searchParams.delete('screen')
    cleanUrl.pathname =
      requestedScreen === 'admin-canvas'
        ? '/admin-canvas'
        : requestedScreen === 'admin-mod'
          ? '/admin-mod'
          : requestedScreen === 'profile'
            ? '/profile'
            : '/'
    return NextResponse.redirect(cleanUrl, 302)
  }

  // Serve dedicated Admin Portal at / (and /login, /signup, /admin-portal)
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

  // Serve dedicated clean sub-routes on admin subdomain
  if (pathname === '/admin-canvas' || pathname === '/admin-mod') {
    const res = NextResponse.next()
    res.headers.set('X-Robots-Tag', 'noindex, nofollow')
    return res
  }

  if (pathname === '/profile' || pathname === '/admin-profile') {
    const rewriteUrl = request.nextUrl.clone()
    rewriteUrl.pathname = '/admin-profile'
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
