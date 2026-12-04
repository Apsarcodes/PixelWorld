'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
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

export default function PixelWorldApp({
  initialUser,
  initialScreen,
  initialCity,
}: {
  initialUser: AppUser | null
  initialScreen?: Screen
  initialCity?: string
}) {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    if (typeof window !== 'undefined' && localStorage.getItem('pixelworld_signed_out') === 'true') {
      return null
    }
    return initialUser
  })

  const currentUserRef = useRef<AppUser | null>(currentUser)
  useEffect(() => {
    currentUserRef.current = currentUser
  }, [currentUser])

  // Geolocation auto-detection on initial mount if no city stored or requested via URL
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlCity = new URLSearchParams(window.location.search).get('city')
      if (urlCity) {
        handleSelectCity(urlCity)
        return
      }
      if (initialCity) {
        handleSelectCity(initialCity)
        return
      }
      if (!localStorage.getItem('pixelworld_selected_city')) {
        detectUserCity().then(handleSelectCity).catch(() => {})
      }
    }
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

  const [selectedCity, setSelectedCity] = useState<string>(() => {
    if (initialCity) return initialCity.toLowerCase().trim()
    if (typeof window !== 'undefined') {
      const urlCity = new URLSearchParams(window.location.search).get('city')
      if (urlCity) return urlCity.toLowerCase().trim()
      return localStorage.getItem('pixelworld_selected_city') || 'mumbai'
    }
    return 'mumbai'
  })
  const [presetSize, setPresetSize] = useState<SizeCategory | undefined>(() => {
    if (typeof window !== 'undefined') {
      const s = new URLSearchParams(window.location.search).get('size')
      if (s === 'small' || s === 'medium' || s === 'large') return s
    }
    return undefined
  })
  const [presetDuration, setPresetDuration] = useState<number | undefined>(() => {
    if (typeof window !== 'undefined') {
      const d = Number(new URLSearchParams(window.location.search).get('duration'))
      if (Number.isFinite(d) && d >= 1 && d <= 365) return d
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
      }
      setScreen(prev)
    } else {
      // Sensible fallback based on current screen
      if (screen === 'checkout') setScreen(activeCampaign ? 'create-ad' : 'canvas')
      else if (screen === 'create-ad') setScreen('canvas')
      else if (screen === 'admin-mod' || screen === 'admin-canvas') setScreen('admin')
      else if (screen === 'admin') setScreen('canvas')
      else if (screen === 'dashboard') setScreen('canvas')
      else if (screen === 'country' || screen === 'login' || screen === 'signup' || screen === 'profile') setScreen('landing')
      else setScreen('landing')
    }
  }

  const handleSelectCity = (city: string) => {
    const normalized = (city || 'mumbai').toLowerCase().trim()
    setSelectedCity(normalized)
    if (typeof window !== 'undefined') {
      localStorage.setItem('pixelworld_selected_city', normalized)
    }
  }

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const targetScreen =
        e.state?.screen ||
        (new URLSearchParams(window.location.search).get('screen') as Screen) ||
        (window.location.pathname === '/canvas'
          ? 'canvas'
          : window.location.pathname === '/cities'
            ? 'country'
            : 'landing')

      const activeUser = currentUserRef.current
      if (
        activeUser &&
        (targetScreen === 'landing' || targetScreen === 'login' || targetScreen === 'signup')
      ) {
        const homeScreen = defaultHomeForUser(activeUser)
        try {
          window.history.replaceState({ screen: homeScreen }, '', `/?screen=${homeScreen}`)
        } catch {}
        localStorage.setItem('pixelworld_active_screen', homeScreen)
        setScreen(homeScreen)
        return
      }
      setScreen(targetScreen)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [defaultHomeForUser])

  useEffect(() => {
    document.documentElement.classList.remove('dark')

    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search)
      const authError = searchParams.get('auth_error')
      if (authError) {
        if (authError === 'google_oauth_credentials_missing') {
          alert(
            'Google OAuth credentials (GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET) need to be configured in .env.local to enable real Google Sign-In.',
          )
        } else {
          alert(`Google Sign-In notice: ${decodeURIComponent(authError)}`)
        }
        window.history.replaceState({}, '', window.location.pathname)
      }

      const authSuccess = searchParams.get('auth_success')
      if (authSuccess) {
        localStorage.removeItem('pixelworld_signed_out')
        window.history.replaceState({}, '', window.location.pathname + (searchParams.get('screen') ? `?screen=${searchParams.get('screen')}` : ''))
      }
    }

    // If user explicitly signed out, do NOT auto-login on refresh unless auth_success was just triggered
    if (typeof window !== 'undefined' && localStorage.getItem('pixelworld_signed_out') === 'true') {
      setCurrentUser(null)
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
          // Session restore & authenticated route guard: never keep logged-in users on welcome/login/signup
          if (typeof window !== 'undefined' && !initialScreen) {
            const urlScreen = new URLSearchParams(window.location.search).get('screen') as Screen
            const saved = localStorage.getItem('pixelworld_active_screen') as Screen
            const userIsAdmin = result.user.role === 'admin' || isOwnerEmail(result.user.email)
            const homeScreen = defaultHomeForUser(result.user)

            let resolved: Screen = homeScreen
            const candidate = urlScreen || saved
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
            if (!urlScreen || urlScreen === 'landing' || urlScreen === 'login' || urlScreen === 'signup' || resolved !== urlScreen) {
              const targetUrl =
                resolved === 'canvas'
                  ? '/canvas'
                  : resolved === 'country'
                    ? '/cities'
                    : `/?screen=${resolved}`
              try {
                window.history.replaceState({ screen: resolved }, '', targetUrl)
              } catch {}
            }
            setScreen(resolved)
          }
        } else {
          setCurrentUser(null)
          if (typeof window !== 'undefined') {
            localStorage.removeItem('pixelworld_active_screen')
          }
        }
      })
      .catch(() => {
        if (!initialUser) {
          setCurrentUser(null)
        }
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

    let resolvedScreen: Screen = nextScreen
    if (!activeUser) {
      if (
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
      if (nextScreen === 'landing' || nextScreen === 'login' || nextScreen === 'signup') {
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
      const targetUrl =
        resolvedScreen === 'landing'
          ? '/'
          : resolvedScreen === 'canvas'
            ? '/canvas'
            : resolvedScreen === 'country'
              ? '/cities'
              : `/?screen=${resolvedScreen}`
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
        window.history.replaceState({ screen: 'landing' }, '', '/')
      } catch {}
    }
    setCurrentUser(null)
    setScreen('landing')
  }

  const handleCampaignSaved = (campaign: StoredCampaign) => {
    setActiveCampaign(campaign)
    setCampaigns((current) => [campaign, ...current.filter((item) => item.id !== campaign.id)])
  }

  const openCampaign = (campaign: StoredCampaign) => {
    setActiveCampaign(campaign)
    nav('create-ad')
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
          onSelectCity={handleSelectCity}
          campaigns={campaigns}
          onCampaignSaved={handleCampaignSaved}
          user={currentUser}
          defaultSize={presetSize}
          defaultDuration={presetDuration}
          onClearPreset={() => {
            setPresetSize(undefined)
            setPresetDuration(undefined)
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
      {screen === 'admin' && <AdminDashboard onNavigate={nav} />}
      {screen === 'admin-mod' && <AdminModeration onNavigate={nav} />}
      {screen === 'admin-canvas' && <AdminCanvasScreen onNavigate={nav} />}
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
