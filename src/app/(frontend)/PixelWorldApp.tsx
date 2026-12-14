'use client'

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import type { AppUser, StoredCampaign, Screen } from '@/types/pixelworld'
import type { SizeCategory } from '@/lib/pricing'
import { previewAuthorizationHeaders, clearPreviewSession } from '@/lib/session'
import { LandingScreen } from '@/components/screens/LandingScreen'
import { CountryScreen } from '@/components/screens/CountryScreen'
import { CanvasScreen } from '@/components/screens/CanvasScreen'
import { CreateAdScreen } from '@/components/screens/CreateAdScreen'
import { CheckoutScreen } from '@/components/screens/CheckoutScreen'
import { DashboardScreen } from '@/components/screens/DashboardScreen'
import { ExpiringAdScreen } from '@/components/screens/ExpiringAdScreen'
import { AdminDashboard } from '@/components/screens/AdminDashboard'
import { AdminModeration } from '@/components/screens/AdminModeration'
import { AdminCanvasScreen } from '@/components/screens/AdminCanvasScreen'
import { LoginScreen } from '@/components/screens/LoginScreen'
import { SignupScreen } from '@/components/screens/SignupScreen'
import { UserProfileScreen } from '@/components/screens/UserProfileScreen'
import { isOwnerEmail } from '@/constants/auth'
import { detectUserCity } from '@/lib/geo'

const ADMIN_TAB_SLUGS = new Set([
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

function extractCityFromPath(pathname: string, prefix: string): string | null {
  if (!pathname.startsWith(`${prefix}/`)) return null
  const seg = pathname.slice(prefix.length + 1).split('/')[0]?.trim().toLowerCase()
  return seg ? decodeURIComponent(seg) : null
}

function pathToScreen(pathname: string, adminHost: boolean): Screen | null {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (adminHost) {
    if (clean === '/admin-canvas' || clean.startsWith('/admin-canvas/')) return 'admin-canvas'
    if (clean === '/admin-mod') return 'admin-mod'
    if (clean === '/profile' || clean === '/admin-profile') return 'profile'
    const adminSeg = clean.slice(1)
    if (
      clean === '/' ||
      clean === '/admin-portal' ||
      clean === '/login' ||
      clean === '/signup' ||
      ADMIN_TAB_SLUGS.has(adminSeg)
    ) {
      return 'admin'
    }
    return null
  }
  if (clean === '/canvas' || clean.startsWith('/canvas/')) return 'canvas'
  if (clean === '/dashboard' || clean.startsWith('/dashboard/')) return 'dashboard'
  if (clean === '/admin-canvas' || clean.startsWith('/admin-canvas/')) return 'admin-canvas'

  switch (clean) {
    case '/':
      return 'landing'
    case '/cities':
      return 'country'
    case '/create-ad':
      return 'create-ad'
    case '/checkout':
      return 'checkout'
    case '/expiring':
      return 'expiring'
    case '/login':
      return 'login'
    case '/signup':
      return 'signup'
    case '/profile':
      return 'profile'
    case '/admin-portal':
      return 'admin'
    case '/admin-mod':
      return 'admin-mod'
    case '/admin-profile':
      return 'profile'
    default:
      return null
  }
}

function screenToPath(target: Screen, adminHost: boolean, city?: string): string {
  const currentPathname = typeof window !== 'undefined' ? window.location.pathname : '/'
  if (adminHost) {
    if (target === 'admin-canvas') {
      if (currentPathname.startsWith('/admin-canvas/')) return currentPathname
      return '/admin-canvas'
    }
    if (target === 'admin-mod') return '/admin-mod'
    if (target === 'profile') return '/profile'
    const currentSeg = currentPathname.replace(/^\/+|\/+$/g, '')
    if (target === 'admin' && ADMIN_TAB_SLUGS.has(currentSeg)) {
      return `/${currentSeg}`
    }
    return '/'
  }
  switch (target) {
    case 'landing':
      return '/'
    case 'country':
      return '/cities'
    case 'canvas': {
      const resolvedCity = (city || extractCityFromPath(currentPathname, '/canvas') || 'mumbai')
        .toLowerCase()
        .trim()
      return `/canvas/${encodeURIComponent(resolvedCity)}`
    }
    case 'create-ad':
      return '/create-ad'
    case 'checkout':
      return '/checkout'
    case 'dashboard':
      if (currentPathname.startsWith('/dashboard/')) return currentPathname
      return '/dashboard'
    case 'expiring':
      return '/expiring'
    case 'login':
      return '/login'
    case 'signup':
      return '/signup'
    case 'profile':
      return '/profile'
    case 'admin':
      return '/admin-portal'
    case 'admin-canvas':
      return '/admin-canvas'
    case 'admin-mod':
      return '/admin-mod'
    default:
      return '/'
  }
}

export default function PixelWorldApp({
  initialUser,
  initialScreen,
  initialCity,
  isAdminSubdomain = false,
}: {
  initialUser: AppUser | null
  initialScreen?: Screen
  initialCity?: string
  isAdminSubdomain?: boolean
}) {
  const adminHostMode = Boolean(
    isAdminSubdomain ||
      (typeof window !== 'undefined' && window.location.hostname.startsWith('admin.')),
  )
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    if (typeof window !== 'undefined' && localStorage.getItem('pixelworld_signed_out') === 'true') {
      return null
    }
    return initialUser
  })

  const [authErrorBanner, setAuthErrorBanner] = useState('')
  const [authChecking, setAuthChecking] = useState<boolean>(() => {
    if (!adminHostMode || initialUser) return false
    if (typeof window !== 'undefined' && localStorage.getItem('pixelworld_signed_out') === 'true') {
      return false
    }
    return true
  })
  const currentUserRef = useRef<AppUser | null>(currentUser)
  useEffect(() => {
    currentUserRef.current = currentUser
  }, [currentUser])

  const [selectedCity, setSelectedCity] = useState<string>(() =>
    initialCity ? initialCity.toLowerCase().trim() : 'mumbai',
  )
  const [cityHydrated, setCityHydrated] = useState<boolean>(Boolean(initialCity))

  // Resolve persisted city & screen synchronously before first paint to prevent reload flashes
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const pathCity = extractCityFromPath(window.location.pathname, '/canvas')
    const urlCity = params.get('city')?.toLowerCase().trim()
    const savedCity = localStorage.getItem('pixelworld_selected_city')?.toLowerCase().trim()

    if (initialCity) {
      const normalized = initialCity.toLowerCase().trim()
      setSelectedCity(normalized)
      localStorage.setItem('pixelworld_selected_city', normalized)
      setCityHydrated(true)
    } else if (pathCity) {
      setSelectedCity(pathCity)
      localStorage.setItem('pixelworld_selected_city', pathCity)
      setCityHydrated(true)
    } else if (urlCity) {
      setSelectedCity(urlCity)
      localStorage.setItem('pixelworld_selected_city', urlCity)
      if (window.location.pathname.startsWith('/canvas')) {
        try {
          window.history.replaceState(
            window.history.state,
            '',
            `/canvas/${encodeURIComponent(urlCity)}`,
          )
        } catch {}
      }
      setCityHydrated(true)
    } else if (savedCity) {
      setSelectedCity(savedCity)
      if (window.location.pathname === '/canvas') {
        try {
          window.history.replaceState(
            window.history.state,
            '',
            `/canvas/${encodeURIComponent(savedCity)}`,
          )
        } catch {}
      }
      setCityHydrated(true)
    } else {
      setCityHydrated(true)
      detectUserCity()
        .then((detected) => handleSelectCity(detected))
        .catch(() => {})
    }

    document.documentElement.classList.remove('pw-syncing')
  }, [initialCity])
  const defaultHomeForUser = useCallback((u: AppUser | null | undefined): Screen => {
    if (!u) return 'landing'
    return u.role === 'admin' || isOwnerEmail(u.email) ? 'admin' : 'dashboard'
  }, [])

  const [screen, setScreen] = useState<Screen>(() => {
    if (initialScreen) return initialScreen

    if (typeof window !== 'undefined') {
      if (localStorage.getItem('pixelworld_signed_out') === 'true') {
        return 'landing'
      }

      const urlParams = new URLSearchParams(window.location.search)
      const urlScreen = urlParams.get('screen') as Screen
      if (urlScreen) return urlScreen

      const saved = localStorage.getItem('pixelworld_active_screen') as Screen
      if (saved && saved !== 'login' && saved !== 'signup' && saved !== 'landing') {
        return saved
      }
    }
    return initialUser ? defaultHomeForUser(initialUser) : 'landing'
  })

  const [presetSize, setPresetSize] = useState<SizeCategory | undefined>(() => {
    if (typeof window !== 'undefined') {
      const s = new URLSearchParams(window.location.search).get('size')
      if (s === 'small' || s === 'medium' || s === 'large') return s
      try {
        const stored = sessionStorage.getItem('pixelworld_canvas_preset')
        if (stored) {
          const parsed = JSON.parse(stored)
          if (parsed?.size === 'small' || parsed?.size === 'medium' || parsed?.size === 'large') {
            return parsed.size
          }
        }
      } catch {}
    }
    return undefined
  })
  const [presetDuration, setPresetDuration] = useState<number | undefined>(() => {
    if (typeof window !== 'undefined') {
      const d = Number(new URLSearchParams(window.location.search).get('duration'))
      if (Number.isFinite(d) && d >= 1 && d <= 365) return d
      try {
        const stored = sessionStorage.getItem('pixelworld_canvas_preset')
        if (stored) {
          const parsed = JSON.parse(stored)
          const pd = Number(parsed?.duration)
          if (Number.isFinite(pd) && pd >= 1 && pd <= 365) return pd
        }
      } catch {}
    }
    return undefined
  })
  const [campaigns, setCampaigns] = useState<StoredCampaign[]>([])
  const [activeCampaign, setActiveCampaignState] = useState<StoredCampaign | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('pixelworld_active_campaign')
        if (stored) return JSON.parse(stored) as StoredCampaign
      } catch {}
    }
    return null
  })

  const setActiveCampaign = (campaign: StoredCampaign | null) => {
    setActiveCampaignState(campaign)
    if (typeof window !== 'undefined') {
      try {
        if (campaign) {
          sessionStorage.setItem('pixelworld_active_campaign', JSON.stringify(campaign))
        } else {
          sessionStorage.removeItem('pixelworld_active_campaign')
        }
      } catch {}
    }
  }

  const [history, setHistory] = useState<Screen[]>([])

  const goBack = () => {
    if (history.length > 0) {
      const prev = history[history.length - 1]
      setHistory((h) => h.slice(0, -1))
      if (typeof window !== 'undefined') {
        localStorage.setItem('pixelworld_active_screen', prev)
        try {
          window.history.replaceState(
            { screen: prev },
            '',
            screenToPath(prev, adminHostMode, selectedCity),
          )
        } catch {}
      }
      setScreen(prev)
    } else {
      // Sensible fallback based on current screen
      const fallback: Screen =
        screen === 'checkout'
          ? activeCampaign
            ? 'create-ad'
            : 'canvas'
          : screen === 'create-ad'
            ? 'canvas'
            : screen === 'admin-mod' || screen === 'admin-canvas'
              ? 'admin'
              : screen === 'admin'
                ? adminHostMode
                  ? 'admin'
                  : 'canvas'
                : screen === 'dashboard'
                  ? 'canvas'
                  : 'landing'
      if (typeof window !== 'undefined') {
        try {
          window.history.replaceState(
            { screen: fallback },
            '',
            screenToPath(fallback, adminHostMode, selectedCity),
          )
        } catch {}
      }
      setScreen(fallback)
    }
  }

  const handleSelectCity = (city: string) => {
    const normalized = (city || 'mumbai').toLowerCase().trim()
    setSelectedCity(normalized)
    if (typeof window !== 'undefined') {
      localStorage.setItem('pixelworld_selected_city', normalized)
      if (window.location.pathname === '/canvas' || window.location.pathname.startsWith('/canvas/')) {
        try {
          window.history.replaceState(
            window.history.state,
            '',
            `/canvas/${encodeURIComponent(normalized)}`,
          )
        } catch {}
      }
    }
  }

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const targetScreen: Screen =
        e.state?.screen ||
        (new URLSearchParams(window.location.search).get('screen') as Screen) ||
        pathToScreen(window.location.pathname, adminHostMode) ||
        (adminHostMode ? 'admin' : 'landing')

      const activeUser = currentUserRef.current
      if (
        activeUser &&
        (targetScreen === 'landing' || targetScreen === 'login' || targetScreen === 'signup')
      ) {
        const homeScreen = defaultHomeForUser(activeUser)
        try {
          window.history.replaceState(
            { screen: homeScreen },
            '',
            screenToPath(homeScreen, adminHostMode, selectedCity),
          )
        } catch {}
        localStorage.setItem('pixelworld_active_screen', homeScreen)
        setScreen(homeScreen)
        return
      }
      if (
        !activeUser &&
        (targetScreen === 'dashboard' ||
          targetScreen === 'expiring' ||
          targetScreen === 'profile' ||
          targetScreen.startsWith('admin'))
      ) {
        try {
          window.history.replaceState(
            { screen: 'login' },
            '',
            adminHostMode ? '/' : '/login',
          )
        } catch {}
        setScreen('login')
        return
      }
      setScreen(targetScreen)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [adminHostMode, defaultHomeForUser, selectedCity])

  useEffect(() => {
    document.documentElement.classList.remove('dark')

    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search)
      const authError = searchParams.get('auth_error')
      if (authError) {
        const decoded = decodeURIComponent(authError)
        if (decoded === 'google_oauth_credentials_missing') {
          setAuthErrorBanner(
            'Google OAuth credentials (GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET) need to be configured to enable Google Sign-In.',
          )
        } else {
          setAuthErrorBanner(decoded)
        }
        if (!adminHostMode) {
          alert(`Google Sign-In notice: ${decoded}`)
        }
        window.history.replaceState({}, '', window.location.pathname)
      }

      const authSuccess = searchParams.get('auth_success')
      if (authSuccess) {
        localStorage.removeItem('pixelworld_signed_out')
        const cleanSearch = new URLSearchParams(window.location.search)
        cleanSearch.delete('auth_success')
        cleanSearch.delete('screen')
        const qs = cleanSearch.toString()
        window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : ''))
      }
    }

    // If user explicitly signed out, do NOT auto-login on refresh unless auth_success was just triggered
    if (typeof window !== 'undefined' && localStorage.getItem('pixelworld_signed_out') === 'true') {
      setCurrentUser(null)
      setAuthChecking(false)
      return
    }

    // Sync current user state with session
    fetch('/api/app-auth/me', {
      credentials: 'include',
      cache: 'no-store',
      headers: previewAuthorizationHeaders(),
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => {
        if (result?.user) {
          if (typeof window !== 'undefined') {
            localStorage.removeItem('pixelworld_signed_out')
          }
          setCurrentUser(result.user)
          // Session restore & authenticated route guard
          if (typeof window !== 'undefined') {
            const urlScreen = new URLSearchParams(window.location.search).get('screen') as Screen
            const pathScreen = pathToScreen(window.location.pathname, adminHostMode)
            const userIsAdmin = result.user.role === 'admin' || isOwnerEmail(result.user.email)

            if (adminHostMode) {
              if (userIsAdmin) {
                const candidate = urlScreen || pathScreen
                const validAdminScreen =
                  candidate === 'admin-mod' || candidate === 'admin-canvas' || candidate === 'profile'
                    ? candidate
                    : 'admin'
                const targetUrl = screenToPath(validAdminScreen, true)
                if (window.location.pathname !== targetUrl || urlScreen) {
                  try {
                    window.history.replaceState({ screen: validAdminScreen }, '', targetUrl)
                  } catch {}
                }
                setScreen(validAdminScreen)
              }
            } else {
              const saved = localStorage.getItem('pixelworld_active_screen') as Screen
              const homeScreen = defaultHomeForUser(result.user)
              const currentRoute = urlScreen || pathScreen || initialScreen

              let resolved: Screen = homeScreen
              const candidate =
                currentRoute &&
                currentRoute !== 'landing' &&
                currentRoute !== 'login' &&
                currentRoute !== 'signup'
                  ? currentRoute
                  : saved

              if (candidate && candidate !== 'landing' && candidate !== 'login' && candidate !== 'signup') {
                if (candidate.startsWith('admin') && !userIsAdmin) {
                  resolved = 'dashboard'
                } else if (
                  userIsAdmin &&
                  (candidate === 'dashboard' || candidate === 'expiring' || candidate === 'create-ad' || candidate === 'checkout')
                ) {
                  resolved = 'admin'
                } else {
                  resolved = candidate
                }
              }

              localStorage.setItem('pixelworld_active_screen', resolved)
              const activeCityForUrl =
                initialCity ||
                extractCityFromPath(window.location.pathname, '/canvas') ||
                localStorage.getItem('pixelworld_selected_city') ||
                selectedCity
              const targetUrl = screenToPath(resolved, false, activeCityForUrl)
              const targetPathname = targetUrl.split('?')[0]
              if (window.location.pathname !== targetPathname || urlScreen) {
                try {
                  window.history.replaceState({ screen: resolved }, '', targetUrl)
                } catch {}
              }
              setScreen(resolved)
            }
          }
        } else {
          setCurrentUser(null)
          if (typeof window !== 'undefined') {
            localStorage.removeItem('pixelworld_active_screen')
            const pathScreen = pathToScreen(window.location.pathname, adminHostMode)
            if (
              !adminHostMode &&
              (pathScreen === 'dashboard' || pathScreen === 'expiring' || pathScreen === 'profile')
            ) {
              try {
                window.history.replaceState({ screen: 'login' }, '', '/login')
              } catch {}
              setScreen('login')
            }
          }
        }
      })
      .catch(() => {
        if (!initialUser) {
          setCurrentUser(null)
        }
      })
      .finally(() => {
        setAuthChecking(false)
      })
  }, [initialUser])

  const refreshCampaigns = useCallback(async (userOverride?: AppUser | null) => {
    const active = userOverride !== undefined ? userOverride : currentUserRef.current
    if (!active) {
      setCampaigns([])
      return
    }
    try {
      const response = await fetch('/api/campaigns', {
        credentials: 'include',
        cache: 'no-store',
        headers: previewAuthorizationHeaders(),
      })
      const result = response.ok ? await response.json() : { campaigns: [] }
      setCampaigns(result.campaigns ?? [])
    } catch {
      setCampaigns([])
    }
  }, [])

  useEffect(() => {
    if (!currentUser) {
      setCampaigns([])
      setActiveCampaign(null)
      return
    }
    void refreshCampaigns(currentUser)
  }, [currentUser, refreshCampaigns])

  const handleAuthenticatedInPlace = useCallback(
    (user: AppUser) => {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('pixelworld_signed_out')
      }
      currentUserRef.current = user
      setCurrentUser(user)
      void refreshCampaigns(user)
    },
    [refreshCampaigns],
  )

  const nav = (
    nextScreen: Screen,
    overrideUser?: AppUser | null,
    options?: { replace?: boolean },
  ) => {
    const activeUser = overrideUser !== undefined ? overrideUser : currentUserRef.current

    if (adminHostMode && (nextScreen === 'canvas' || nextScreen === 'country')) {
      if (typeof window !== 'undefined') {
        const publicOrigin = window.location.hostname.startsWith('admin.localhost')
          ? `${window.location.protocol}//${window.location.host.replace(/^admin\./i, '')}`
          : 'https://pixelword.in'
        window.location.href = `${publicOrigin}/${nextScreen === 'canvas' ? 'canvas' : 'cities'}`
      }
      return
    }

    if (
      !adminHostMode &&
      typeof window !== 'undefined' &&
      (window.location.hostname === 'pixelword.in' || window.location.hostname === 'www.pixelword.in') &&
      nextScreen.startsWith('admin')
    ) {
      const adminSubPath =
        nextScreen === 'admin-canvas'
          ? '/admin-canvas'
          : nextScreen === 'admin-mod'
            ? '/admin-mod'
            : '/'
      window.location.href = `https://admin.pixelword.in${adminSubPath}`
      return
    }

    let resolvedScreen: Screen = nextScreen
    if (!activeUser) {
      if (adminHostMode) {
        resolvedScreen = 'login'
      } else if (
        nextScreen !== 'landing' &&
        nextScreen !== 'country' &&
        nextScreen !== 'canvas' &&
        nextScreen !== 'create-ad' &&
        nextScreen !== 'checkout' &&
        nextScreen !== 'login' &&
        nextScreen !== 'signup'
      ) {
        resolvedScreen = 'login'
      }
    } else {
      const isAdmin = activeUser.role === 'admin' || isOwnerEmail(activeUser.email)
      if (adminHostMode) {
        if (
          isAdmin &&
          nextScreen !== 'admin' &&
          nextScreen !== 'admin-mod' &&
          nextScreen !== 'admin-canvas' &&
          nextScreen !== 'profile'
        ) {
          resolvedScreen = 'admin'
        }
      } else if (nextScreen === 'landing' || nextScreen === 'login' || nextScreen === 'signup') {
        resolvedScreen = defaultHomeForUser(activeUser)
      } else if (isAdmin) {
        if (
          nextScreen === 'dashboard' ||
          nextScreen === 'expiring' ||
          nextScreen === 'create-ad' ||
          nextScreen === 'checkout'
        ) {
          resolvedScreen = nextScreen === 'create-ad' || nextScreen === 'checkout' ? 'admin-canvas' : 'admin'
        }
      } else if (
        nextScreen === 'admin' ||
        nextScreen === 'admin-mod' ||
        nextScreen === 'admin-canvas'
      ) {
        resolvedScreen = 'dashboard'
      }
    }

    if (options?.replace) {
      setHistory([])
    } else if (resolvedScreen !== screen) {
      setHistory((prev) => [...prev, screen])
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem('pixelworld_active_screen', resolvedScreen)
      const targetUrl = screenToPath(resolvedScreen, adminHostMode, selectedCity)
      try {
        if (options?.replace) {
          window.history.replaceState({ screen: resolvedScreen }, '', targetUrl)
        } else {
          window.history.pushState({ screen: resolvedScreen }, '', targetUrl)
        }
      } catch {
        // Fallback
      }
    }

    if (resolvedScreen === 'dashboard' || resolvedScreen === 'expiring') {
      void refreshCampaigns(activeUser)
    }

    setScreen(resolvedScreen)
  }

  const logout = async () => {
    try {
      await fetch('/api/app-auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: previewAuthorizationHeaders(),
      })
    } catch {
      // Ignore network errors on logout
    }
    clearPreviewSession()
    if (typeof window !== 'undefined') {
      localStorage.setItem('pixelworld_signed_out', 'true')
      localStorage.removeItem('pixelworld_active_screen')
      sessionStorage.clear()
      try {
        window.history.replaceState({ screen: adminHostMode ? 'login' : 'landing' }, '', '/')
      } catch {}
    }
    setCurrentUser(null)
    setScreen(adminHostMode ? 'login' : 'landing')
  }

  const handleCampaignSaved = (campaign: StoredCampaign) => {
    setActiveCampaign(campaign)
    setCampaigns((current) => [campaign, ...current.filter((item) => item.id !== campaign.id)])
  }

  const openCampaign = (campaign: StoredCampaign) => {
    setActiveCampaign(campaign)
    nav('create-ad')
  }

  const userIsAdmin = Boolean(
    currentUser && (currentUser.role === 'admin' || isOwnerEmail(currentUser.email)),
  )

  // Dedicated Admin Subdomain Gate (`admin.pixelword.in`)
  if (adminHostMode) {
    if (!currentUser && authChecking) {
      return (
        <div className="min-h-screen bg-[#F4F6FB] flex items-center justify-center p-6">
          <div className="rounded-3xl border border-black/8 bg-white px-8 py-7 shadow-lg flex items-center gap-3">
            <div className="w-5 h-5 rounded-full border-2 border-[#6C5FE6] border-t-transparent animate-spin" />
            <span className="text-sm font-['Outfit'] font-semibold text-foreground">
              Opening PixelWord Admin Portal…
            </span>
          </div>
        </div>
      )
    }

    if (!currentUser) {
      return (
        <LoginScreen
          adminMode
          initialError={authErrorBanner}
          onNavigate={nav}
          onAuthenticated={(user) => {
            if (typeof window !== 'undefined') {
              localStorage.removeItem('pixelworld_signed_out')
            }
            currentUserRef.current = user
            setCurrentUser(user)
            const isAdmin = user.role === 'admin' || isOwnerEmail(user.email)
            nav(isAdmin ? 'admin' : 'login', user, { replace: true })
          }}
        />
      )
    }

    if (!userIsAdmin) {
      return (
        <div className="min-h-screen bg-[#F4F6FB] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl border border-black/8 bg-white p-8 shadow-xl text-center space-y-4">
            <div className="text-xs font-['JetBrains_Mono'] font-bold uppercase tracking-wider text-red-600">
              Admin Access Required
            </div>
            <h1 className="font-['Outfit'] font-black text-2xl text-foreground">
              Restricted to PixelWord Admins
            </h1>
            <p className="text-sm text-muted-foreground font-['Inter'] leading-relaxed">
              You are currently signed in as <strong>{currentUser.email}</strong>, which is a
              standard advertiser account.
            </p>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={logout}
                className="w-full py-3 rounded-xl bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white font-['Outfit'] font-bold text-sm cursor-pointer transition-colors"
              >
                Sign out &amp; Sign in as Admin
              </button>
              <a
                href="https://pixelword.in/dashboard"
                className="w-full py-2.5 rounded-xl border border-black/10 hover:bg-black/5 text-foreground font-['Outfit'] font-semibold text-sm transition-colors"
              >
                Open Advertiser Dashboard (pixelword.in)
              </a>
            </div>
          </div>
        </div>
      )
    }

    return (
      <div key={screen} className="w-full">
        {screen === 'admin-mod' ? (
          <AdminModeration onNavigate={nav} onLogout={logout} />
        ) : screen === 'admin-canvas' ? (
          <AdminCanvasScreen onNavigate={nav} onLogout={logout} />
        ) : screen === 'profile' ? (
          <UserProfileScreen
            onNavigate={nav}
            user={currentUser}
            onLogout={logout}
            onUserUpdated={(updatedUser) => {
              currentUserRef.current = updatedUser
              setCurrentUser(updatedUser)
            }}
          />
        ) : (
          <AdminDashboard onNavigate={nav} onLogout={logout} />
        )}
      </div>
    )
  }

  return (
    <div key={screen} className="w-full">
      {screen === 'landing' && <LandingScreen onNavigate={nav} user={currentUser} onLogout={logout} />}
      {screen === 'country' && (
        <CountryScreen
          onNavigate={nav}
          onSelectCity={(city) => {
            handleSelectCity(city)
            nav('canvas')
          }}
        />
      )}
      {screen === 'canvas' && (
        <CanvasScreen
          onNavigate={nav}
          selectedCity={selectedCity}
          cityReady={cityHydrated}
          onSelectCity={handleSelectCity}
          campaigns={campaigns}
          onCampaignSaved={handleCampaignSaved}
          user={currentUser}
          defaultSize={presetSize}
          defaultDuration={presetDuration}
          onClearPreset={() => {
            setPresetSize(undefined)
            setPresetDuration(undefined)
            try {
              sessionStorage.removeItem('pixelworld_canvas_preset')
            } catch {}
          }}
          onAuthenticated={handleAuthenticatedInPlace}
          onRefreshCampaigns={() => void refreshCampaigns()}
        />
      )}
      {screen === 'create-ad' && (
        <CreateAdScreen
          onBack={goBack}
          onNavigate={nav}
          onCampaignSaved={handleCampaignSaved}
          initialCampaign={activeCampaign}
          user={currentUser}
          onAuthenticated={handleAuthenticatedInPlace}
          onRefreshCampaigns={() => void refreshCampaigns()}
        />
      )}
      {screen === 'checkout' && (
        <CheckoutScreen
          onNavigate={nav}
          onBack={goBack}
          campaign={activeCampaign}
          user={currentUser}
          onAuthenticated={handleAuthenticatedInPlace}
          onPaymentConfirmed={() => void refreshCampaigns()}
        />
      )}
      {screen === 'dashboard' && (
        <DashboardScreen
          onNavigate={nav}
          campaigns={campaigns}
          onOpenCampaign={openCampaign}
          onCampaignDeleted={(deletedId) => {
            setCampaigns((curr) => curr.filter((item) => String(item.id) !== String(deletedId)))
            if (activeCampaign && String(activeCampaign.id) === String(deletedId)) {
              setActiveCampaign(null)
            }
          }}
          user={currentUser}
          onLogout={logout}
          onUserUpdated={(updatedUser) => {
            currentUserRef.current = updatedUser
            setCurrentUser(updatedUser)
          }}
        />
      )}
      {screen === 'expiring' && (
        <ExpiringAdScreen
          onNavigate={nav}
          campaigns={campaigns}
          onRenewCampaign={(camp) => {
            setActiveCampaign(camp)
            nav('checkout')
          }}
        />
      )}
      {screen === 'admin' && <AdminDashboard onNavigate={nav} onLogout={logout} />}
      {screen === 'admin-mod' && <AdminModeration onNavigate={nav} onLogout={logout} />}
      {screen === 'admin-canvas' && <AdminCanvasScreen onNavigate={nav} onLogout={logout} />}
      {screen === 'login' && (
        <LoginScreen
          onNavigate={nav}
          onAuthenticated={(user) => {
            if (typeof window !== 'undefined') {
              localStorage.removeItem('pixelworld_signed_out')
            }
            currentUserRef.current = user
            setCurrentUser(user)
            const isAdmin = user.role === 'admin' || isOwnerEmail(user.email)
            nav(isAdmin ? 'admin' : 'dashboard', user, { replace: true })
          }}
        />
      )}
      {screen === 'signup' && (
        <SignupScreen
          onNavigate={nav}
          onAuthenticated={(user) => {
            if (typeof window !== 'undefined') {
              localStorage.removeItem('pixelworld_signed_out')
            }
            currentUserRef.current = user
            setCurrentUser(user)
            const isAdmin = user.role === 'admin' || isOwnerEmail(user.email)
            nav(isAdmin ? 'admin' : 'dashboard', user, { replace: true })
          }}
        />
      )}
      {screen === 'profile' && currentUser && (
        <UserProfileScreen
          onNavigate={nav}
          user={currentUser}
          onLogout={logout}
          onUserUpdated={(updatedUser) => {
            currentUserRef.current = updatedUser
            setCurrentUser(updatedUser)
          }}
        />
      )}
    </div>
  )
}
