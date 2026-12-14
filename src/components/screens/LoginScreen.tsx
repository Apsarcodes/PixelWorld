import React, { useState, useEffect } from 'react'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Eye, HelpCircle, Inbox, RefreshCw, Shield } from 'lucide-react'
import type { Screen, AppUser } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn } from '@/components/common/UIComponents'
import { GoogleIcon, AuthPanel, AuthInput, OtpInput } from '@/components/common/AuthComponents'
import { savePreviewSession, previewAuthorizationHeaders } from '@/lib/session'

type LoginView = 'login' | 'forgot' | 'otp' | 'reset' | 'reset-success'

export function LoginScreen({
  onNavigate,
  onAuthenticated,
  adminMode = false,
  initialError = '',
}: {
  onNavigate: (s: Screen) => void
  onAuthenticated: (user: AppUser) => void
  adminMode?: boolean
  initialError?: string
}) {
  const [view, setView] = useState<LoginView>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(initialError)

  useEffect(() => {
    if (initialError) {
      setError(initialError)
    }
  }, [initialError])
  // forgot / OTP / reset state
  const [forgotEmail, setForgotEmail] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [otp, setOtp] = useState<string[]>(Array(6).fill(''))
  const [otpError, setOtpError] = useState('')
  const [resendTimer, setResendTimer] = useState(30)
  const [newPw, setNewPw] = useState('')
  const [confirmNewPw, setConfirmNewPw] = useState('')
  const [showNewPw, setShowNewPw] = useState(false)

  // Countdown for resend
  useEffect(() => {
    if (view !== 'otp') return
    setResendTimer(30)
    const t = setInterval(() => setResendTimer((n) => (n > 0 ? n - 1 : 0)), 1000)
    return () => clearInterval(t)
  }, [view])

  const handleLogin = async () => {
    if (!email) {
      setError('Please enter your email address.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const loginEndpoint = adminMode ? '/api/admin/auth/login' : '/api/app-auth/login'
      const response = await fetch(loginEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        credentials: 'include',
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to sign in.')
      savePreviewSession(result.token || result.previewToken)
      if (typeof window !== 'undefined') {
        localStorage.removeItem('pixelworld_signed_out')
      }
      const sessionResponse = await fetch('/api/app-auth/me', {
        credentials: 'include',
        cache: 'no-store',
        headers: previewAuthorizationHeaders(),
      })
      const session = await sessionResponse.json()
      if (!session.user) {
        throw new Error('We could not verify your sign-in session. Please try again.')
      }
      onAuthenticated(session.user)
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to sign in.')
    } finally {
      setLoading(false)
    }
  }

  const handleForgot = async () => {
    if (!forgotEmail || !forgotEmail.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/app-auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Failed to send reset code.')
        return
      }
      setView('otp')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtp = async () => {
    const code = otp.join('')
    if (code.length < 6) {
      setOtpError('Please enter the full 6-digit code.')
      return
    }
    setOtpError('')
    setLoading(true)
    try {
      const res = await fetch('/api/app-auth/verify-reset-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail, otp: code }),
      })
      const data = await res.json()
      if (!res.ok) {
        setOtpError(data.error || 'Invalid verification code.')
        return
      }
      setResetToken(data.resetToken)
      setView('reset')
    } catch {
      setOtpError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleReset = async () => {
    if (!newPw || newPw !== confirmNewPw) {
      setError('Passwords do not match.')
      return
    }
    if (newPw.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/app-auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail,
          resetToken,
          password: newPw,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Failed to reset password.')
        return
      }
      setView('reset-success')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const leftPanel = (
    <AuthPanel
      gradient="bg-gradient-to-br from-[#6C5FE6] via-[#5548CC] to-[#3D2FAA]"
      title={
        adminMode ? (
          <>
            PixelWord
            <br />
            Admin Control
            <br />
            Portal.
          </>
        ) : (
          <>
            The world's first
            <br />
            pixel-perfect ad
            <br />
            marketplace.
          </>
        )
      }
      subtitle={
        adminMode
          ? 'Restricted operations dashboard for moderation, canvas inventory, settlements, and audit logs.'
          : 'Reach audiences across cities, neighbourhoods, and digital canvases. Every pixel tells your story.'
      }
      stats={[
        ['8 Metros', 'Indian Cities'],
        ['From ₹50', 'Daily Pricing'],
        ['Razorpay', 'Instant Activation'],
      ]}
    />
  )

  // ── View: Login ──────────────────────────────────────────────────────────────
  if (view === 'login')
    return (
      <div className="min-h-screen bg-background flex">
        {leftPanel}
        <div className="flex-1 flex flex-col items-center justify-center px-8 py-12 overflow-y-auto">
          <div className="w-full max-w-md">
            {adminMode ? (
              <a
                href="https://pixelword.in"
                className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm font-['Outfit'] font-semibold mb-6 transition-colors"
              >
                <ArrowLeft size={16} /> Back to pixelword.in
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('landing')}
                className="flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm font-['Outfit'] font-semibold mb-6 transition-colors cursor-pointer"
              >
                <ArrowLeft size={16} /> Back to Home
              </button>
            )}
            <div className="lg:hidden mb-8">
              <PwLogo size="sm" />
            </div>
            <div className="mb-8">
              <h1 className="font-['Outfit'] font-black text-3xl text-foreground mb-1">
                {adminMode ? 'Admin Sign In' : 'Welcome back'}
              </h1>
              <p className="text-muted-foreground font-['Inter'] text-sm">
                {adminMode
                  ? 'Sign in with an authorized PixelWord Admin account'
                  : 'Sign in to your PixelWord account'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                window.location.href = '/api/app-auth/google'
              }}
              className="w-full flex items-center justify-center gap-3 border border-black/10 bg-white hover:bg-slate-50 hover:border-[#6C5FE6]/40 transition-all shadow-sm rounded-2xl px-5 py-3 text-sm font-['Outfit'] font-semibold text-foreground cursor-pointer mb-5"
            >
              <GoogleIcon /> Continue with Google
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="flex-1 h-px bg-black/8" />
              <span className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                or sign in with email
              </span>
              <div className="flex-1 h-px bg-black/8" />
            </div>

            {error && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 text-sm font-['Inter'] rounded-xl px-4 py-3 mb-4">
                <AlertTriangle size={14} /> {error}
              </div>
            )}

            <div className="space-y-4 mb-6">
              <AuthInput
                label="Email address"
                type="email"
                value={email}
                onChange={setEmail}
                placeholder="you@company.com"
              />
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-['Outfit'] font-semibold text-muted-foreground">
                    Password
                  </span>
                  <button
                    onClick={() => {
                      setForgotEmail(email)
                      setError('')
                      setView('forgot')
                    }}
                    className="text-xs text-[#6C5FE6] font-['Outfit'] font-semibold hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <AuthInput
                  label=""
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={setPassword}
                  placeholder="••••••••"
                  rightEl={
                    <button
                      onClick={() => setShowPw(!showPw)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <Eye size={15} />
                    </button>
                  }
                />
              </div>
            </div>

            <PrimaryBtn full onClick={handleLogin} disabled={loading}>
              {loading ? (
                <>
                  <RefreshCw size={15} className="animate-spin" /> Signing in…
                </>
              ) : (
                <>
                  Sign In <ArrowRight size={15} />
                </>
              )}
            </PrimaryBtn>

            {!adminMode && (
              <p className="text-center text-sm text-muted-foreground font-['Inter'] mt-6">
                Don't have an account?{' '}
                <button
                  onClick={() => onNavigate('signup')}
                  className="text-[#6C5FE6] font-['Outfit'] font-semibold hover:underline"
                >
                  Create account
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    )

  // ── View: Forgot Password ────────────────────────────────────────────────────
  if (view === 'forgot')
    return (
      <div className="min-h-screen bg-background flex">
        {leftPanel}
        <div className="flex-1 flex flex-col items-center justify-center px-8 py-12 overflow-y-auto">
          <div className="w-full max-w-md">
            <button
              onClick={() => {
                setError('')
                setView('login')
              }}
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm font-['Outfit'] font-semibold mb-8 transition-colors"
            >
              <ArrowLeft size={15} /> Back to sign in
            </button>

            <div className="w-14 h-14 rounded-2xl bg-[#6C5FE6]/12 flex items-center justify-center mb-6">
              <HelpCircle size={26} className="text-[#6C5FE6]" />
            </div>

            <div className="mb-7">
              <h1 className="font-['Outfit'] font-black text-3xl text-foreground mb-1">
                Forgot password?
              </h1>
              <p className="text-muted-foreground font-['Inter'] text-sm">
                Enter your registered account email. We will send a 6-digit verification code to reset your password.
              </p>
            </div>

            {error && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 text-sm font-['Inter'] rounded-xl px-4 py-3 mb-4">
                <AlertTriangle size={14} /> {error}
              </div>
            )}

            <div className="mb-6">
              <AuthInput
                label="Email address"
                type="email"
                value={forgotEmail}
                onChange={setForgotEmail}
                placeholder="you@company.com"
              />
            </div>

            <PrimaryBtn full onClick={handleForgot} disabled={loading}>
              {loading ? (
                <>
                  <RefreshCw size={15} className="animate-spin" /> Sending Code…
                </>
              ) : (
                <>
                  Send Verification Code <ArrowRight size={15} />
                </>
              )}
            </PrimaryBtn>

            <div className="mt-6 p-4 rounded-xl bg-[#EDF0F8] border border-black/6">
              <div className="text-xs font-['Outfit'] font-semibold text-foreground mb-1">
                Secure Account Recovery
              </div>
              <p className="text-xs text-muted-foreground font-['Inter'] leading-relaxed">
                Verification codes expire after 10 minutes. Check your inbox and spam folder for the email from PixelWord.
              </p>
            </div>
          </div>
        </div>
      </div>
    )

  // ── View: OTP Verification ───────────────────────────────────────────────────
  if (view === 'otp')
    return (
      <div className="min-h-screen bg-background flex">
        {leftPanel}
        <div className="flex-1 flex flex-col items-center justify-center px-8 py-12 overflow-y-auto">
          <div className="w-full max-w-md">
            <button
              onClick={() => {
                setOtp(Array(6).fill(''))
                setOtpError('')
                setView('forgot')
              }}
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm font-['Outfit'] font-semibold mb-8 transition-colors"
            >
              <ArrowLeft size={15} /> Back
            </button>

            <div className="w-14 h-14 rounded-2xl bg-[#00A882]/12 flex items-center justify-center mb-6">
              <Inbox size={26} className="text-[#00A882]" />
            </div>

            <div className="mb-2">
              <h1 className="font-['Outfit'] font-black text-3xl text-foreground mb-1">
                Check your email
              </h1>
              <p className="text-muted-foreground font-['Inter'] text-sm">
                We sent a 6-digit code to{' '}
                <strong className="text-foreground font-semibold">{forgotEmail}</strong>.<br />
                It expires in 10 minutes.
              </p>
            </div>

            <div className="my-8">
              <OtpInput value={otp} onChange={setOtp} />
              {otpError && (
                <p className="text-center text-xs text-red-500 font-['Inter'] mt-3 flex items-center justify-center gap-1">
                  <AlertTriangle size={11} /> {otpError}
                </p>
              )}
            </div>

            <PrimaryBtn
              full
              onClick={handleVerifyOtp}
              disabled={loading || otp.join('').length < 6}
            >
              {loading ? (
                <>
                  <RefreshCw size={15} className="animate-spin" /> Verifying…
                </>
              ) : (
                <>
                  Verify Code <ArrowRight size={15} />
                </>
              )}
            </PrimaryBtn>

            <div className="flex items-center justify-center gap-2 mt-6">
              <span className="text-sm text-muted-foreground font-['Inter']">
                Didn't receive it?
              </span>
              {resendTimer > 0 ? (
                <span className="text-sm text-muted-foreground font-['JetBrains_Mono']">
                  Resend in {resendTimer}s
                </span>
              ) : (
                <button
                  onClick={() => {
                    setOtp(Array(6).fill(''))
                    setResendTimer(30)
                  }}
                  className="text-sm text-[#6C5FE6] font-['Outfit'] font-semibold hover:underline"
                >
                  Resend code
                </button>
              )}
            </div>

            <div className="mt-4 text-center">
              <button
                onClick={() => {
                  setForgotEmail('')
                  setView('forgot')
                }}
                className="text-xs text-muted-foreground hover:text-foreground font-['Inter'] hover:underline"
              >
                Wrong email address? Change it
              </button>
            </div>
          </div>
        </div>
      </div>
    )

  // ── View: Reset Password ─────────────────────────────────────────────────────
  if (view === 'reset') {
    const strength =
      newPw.length === 0
        ? 0
        : newPw.length < 6
          ? 1
          : newPw.length < 10
            ? 2
            : /[A-Z]/.test(newPw) && /[0-9]/.test(newPw)
              ? 4
              : 3
    const strengthLabels = ['', 'Weak', 'Fair', 'Good', 'Strong']
    const strengthColors = ['', 'bg-red-400', 'bg-amber-400', 'bg-yellow-400', 'bg-[#00A882]']
    return (
      <div className="min-h-screen bg-background flex">
        {leftPanel}
        <div className="flex-1 flex flex-col items-center justify-center px-8 py-12 overflow-y-auto">
          <div className="w-full max-w-md">
            <div className="w-14 h-14 rounded-2xl bg-[#6C5FE6]/12 flex items-center justify-center mb-6">
              <Shield size={26} className="text-[#6C5FE6]" />
            </div>

            <div className="mb-7">
              <h1 className="font-['Outfit'] font-black text-3xl text-foreground mb-1">
                Set new password
              </h1>
              <p className="text-muted-foreground font-['Inter'] text-sm">
                Your identity is verified. Choose a strong new password.
              </p>
            </div>

            {error && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 text-sm font-['Inter'] rounded-xl px-4 py-3 mb-4">
                <AlertTriangle size={14} /> {error}
              </div>
            )}

            <div className="space-y-4 mb-6">
              <div>
                <AuthInput
                  label="New password"
                  type={showNewPw ? 'text' : 'password'}
                  value={newPw}
                  onChange={setNewPw}
                  placeholder="Min. 8 characters"
                  rightEl={
                    <button
                      onClick={() => setShowNewPw(!showNewPw)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <Eye size={15} />
                    </button>
                  }
                />
                {newPw && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 flex gap-1">
                      {[1, 2, 3, 4].map((i) => (
                        <div
                          key={i}
                          className={`h-1 flex-1 rounded-full transition-all duration-300 ${i <= strength ? strengthColors[strength] : 'bg-black/8'}`}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-['JetBrains_Mono'] text-muted-foreground w-12 text-right">
                      {strengthLabels[strength]}
                    </span>
                  </div>
                )}
              </div>
              <AuthInput
                label="Confirm new password"
                type="password"
                value={confirmNewPw}
                onChange={setConfirmNewPw}
                placeholder="Re-enter password"
                error={
                  confirmNewPw && confirmNewPw !== newPw ? 'Passwords do not match' : undefined
                }
              />
            </div>

            <div className="rounded-xl bg-[#EDF0F8] p-4 mb-6 space-y-1.5">
              {[
                ['At least 8 characters', newPw.length >= 8],
                ['At least one uppercase letter', /[A-Z]/.test(newPw)],
                ['At least one number', /[0-9]/.test(newPw)],
              ].map(([rule, met]) => (
                <div key={rule as string} className="flex items-center gap-2">
                  <div
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${met ? 'bg-[#00A882]' : 'bg-black/10'}`}
                  >
                    {met && <Check size={9} className="text-white" />}
                  </div>
                  <span
                    className={`text-xs font-['Inter'] transition-colors ${met ? 'text-[#00A882]' : 'text-muted-foreground'}`}
                  >
                    {rule as string}
                  </span>
                </div>
              ))}
            </div>

            <PrimaryBtn full onClick={handleReset} disabled={loading}>
              {loading ? (
                <>
                  <RefreshCw size={15} className="animate-spin" /> Updating password…
                </>
              ) : (
                <>
                  Reset Password <ArrowRight size={15} />
                </>
              )}
            </PrimaryBtn>
          </div>
        </div>
      </div>
    )
  }

  // ── View: Reset Success ──────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background flex">
      {leftPanel}
      <div className="flex-1 flex flex-col items-center justify-center px-8 py-12">
        <div className="w-full max-w-md text-center">
          <div className="w-20 h-20 rounded-full bg-[#00A882]/12 flex items-center justify-center mx-auto mb-6">
            <Check size={36} className="text-[#00A882]" />
          </div>
          <h1 className="font-['Outfit'] font-black text-3xl text-foreground mb-2">
            Password reset!
          </h1>
          <p className="text-muted-foreground font-['Inter'] text-sm mb-8">
            Your password has been updated successfully. You can now sign in with your new password.
          </p>
          <PrimaryBtn
            full
            onClick={() => {
              setView('login')
              setPassword('')
              setNewPw('')
              setConfirmNewPw('')
              setOtp(Array(6).fill(''))
            }}
          >
            Back to Sign In <ArrowRight size={15} />
          </PrimaryBtn>
        </div>
      </div>
    </div>
  )
}

