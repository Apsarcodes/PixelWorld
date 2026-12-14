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

const ADMIN_TABS = new Set([
  'overview',
  'users',
  'advertisers',
  'campaigns',
  'ads',
  'locations',
  'payments',
  'pricing',
  'analytics',
  'audit',
  'settings',
])

const DASHBOARD_TABS = new Set([
  'overview',
  'campaigns',
  'spaces',
  'creatives',
  'analytics',
  'payments',
  'notifications',
  'profile',
  'settings',
])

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
    const queryCity = searchParams.get('city')?.toLowerCase().trim() || ''
    const queryTab = searchParams.get('tab')?.toLowerCase().trim() || ''

    if (
      isPublicProdHost &&
      (pathname === '/admin-portal' ||
        pathname === '/admin-canvas' ||
        pathname.startsWith('/admin-canvas/') ||
        pathname === '/admin-mod' ||
        pathname === '/admin-profile' ||
        requestedScreen.startsWith('admin'))
    ) {
      let adminSubPath = '/'
      if (requestedScreen === 'admin-canvas' || pathname.startsWith('/admin-canvas')) {
        const subCity = pathname.startsWith('/admin-canvas/')
          ? pathname.slice('/admin-canvas/'.length)
          : queryCity
        adminSubPath = subCity ? `/admin-canvas/${encodeURIComponent(subCity)}` : '/admin-canvas'
      } else if (requestedScreen === 'admin-mod' || pathname === '/admin-mod') {
        adminSubPath = '/admin-mod'
      } else if (pathname === '/admin-profile') {
        adminSubPath = '/profile'
      }
      return NextResponse.redirect(`https://admin.pixelword.in${adminSubPath}`, 302)
    }

    // Redirect legacy ?screen=... URLs to clean path URLs
    if (requestedScreen && SCREEN_TO_PATH[requestedScreen]) {
      const cleanUrl = request.nextUrl.clone()
      let targetPath = SCREEN_TO_PATH[requestedScreen]
      if (requestedScreen === 'canvas' && queryCity) {
        targetPath = `/canvas/${encodeURIComponent(queryCity)}`
        cleanUrl.searchParams.delete('city')
      }
      cleanUrl.pathname = targetPath
      cleanUrl.searchParams.delete('screen')
      return NextResponse.redirect(cleanUrl, 302)
    }

    // Redirect /canvas?city=chennai -> /canvas/chennai (clean path endpoint)
    if (pathname === '/canvas' && queryCity) {
      const cleanUrl = request.nextUrl.clone()
      cleanUrl.pathname = `/canvas/${encodeURIComponent(queryCity)}`
      cleanUrl.searchParams.delete('city')
      return NextResponse.redirect(cleanUrl, 302)
    }

    // Redirect /dashboard?tab=payments -> /dashboard/payments (clean path endpoint)
    if (pathname === '/dashboard' && queryTab && DASHBOARD_TABS.has(queryTab)) {
      const cleanUrl = request.nextUrl.clone()
      cleanUrl.pathname = queryTab === 'overview' ? '/dashboard' : `/dashboard/${queryTab}`
      cleanUrl.searchParams.delete('tab')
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

  // Redirect legacy ?screen=... / ?tab=... / ?city=... URLs on admin subdomain to clean paths
  const requestedScreen = searchParams.get('screen') || ''
  const queryCity = searchParams.get('city')?.toLowerCase().trim() || ''
  const queryTab = searchParams.get('tab')?.toLowerCase().trim() || ''

  if (requestedScreen) {
    const cleanUrl = request.nextUrl.clone()
    cleanUrl.searchParams.delete('screen')
    if (requestedScreen === 'admin-canvas') {
      cleanUrl.pathname = queryCity ? `/admin-canvas/${encodeURIComponent(queryCity)}` : '/admin-canvas'
      cleanUrl.searchParams.delete('city')
    } else if (requestedScreen === 'admin-mod') {
      cleanUrl.pathname = '/admin-mod'
    } else if (requestedScreen === 'profile') {
      cleanUrl.pathname = '/profile'
    } else {
      cleanUrl.pathname = '/'
    }
    return NextResponse.redirect(cleanUrl, 302)
  }

  if (pathname === '/admin-canvas' && queryCity) {
    const cleanUrl = request.nextUrl.clone()
    cleanUrl.pathname = `/admin-canvas/${encodeURIComponent(queryCity)}`
    cleanUrl.searchParams.delete('city')
    return NextResponse.redirect(cleanUrl, 302)
  }

  if (pathname === '/' && queryTab && ADMIN_TABS.has(queryTab)) {
    const cleanUrl = request.nextUrl.clone()
    cleanUrl.pathname = queryTab === 'overview' ? '/' : `/${queryTab}`
    cleanUrl.searchParams.delete('tab')
    return NextResponse.redirect(cleanUrl, 302)
  }

  // Serve dedicated Admin Portal at / (and /overview, /users, /payments, /audit, /login, etc.)
  const cleanAdminTab = pathname.replace(/^\/+|\/+$/g, '')
  if (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/admin-portal' ||
    ADMIN_TABS.has(cleanAdminTab)
  ) {
    const rewriteUrl = request.nextUrl.clone()
    rewriteUrl.pathname = '/admin-portal'
    rewriteUrl.search = search
    const res = NextResponse.rewrite(rewriteUrl)
    res.headers.set('X-Robots-Tag', 'noindex, nofollow')
    return res
  }

  // Serve dedicated clean sub-routes on admin subdomain (/admin-canvas, /admin-canvas/[city], /admin-mod)
  if (
    pathname === '/admin-canvas' ||
    pathname.startsWith('/admin-canvas/') ||
    pathname === '/admin-mod'
  ) {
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
