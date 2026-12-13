import React, { useEffect, useState } from 'react'
import { AlertTriangle, ArrowLeft, Check, Laptop, Layers, LayoutDashboard, LogOut, Phone, Settings, Shield, Users } from 'lucide-react'
import type { Screen, AppUser, TeamMember } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn, Badge } from '@/components/common/UIComponents'
import { previewAuthorizationHeaders } from '@/lib/session'

function getBrowserSessionLabel(): { device: string; platform: string } {
  if (typeof navigator === 'undefined') {
    return { device: 'Current Browser Session', platform: 'Web' }
  }
  const ua = navigator.userAgent || ''
  let browser = 'Web Browser'
  if (ua.includes('Edg/')) browser = 'Microsoft Edge'
  else if (ua.includes('Chrome/') && !ua.includes('Edg/')) browser = 'Google Chrome'
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Safari'
  else if (ua.includes('Firefox/')) browser = 'Mozilla Firefox'

  let os = 'Desktop'
  if (ua.includes('Mac OS X')) os = 'macOS'
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS'
  else if (ua.includes('Android')) os = 'Android'
  else if (ua.includes('Windows')) os = 'Windows'
  else if (ua.includes('Linux')) os = 'Linux'

  return { device: `${browser} on ${os}`, platform: os }
}

const PLATFORM_ROLES = [
  {
    id: 'admin',
    label: 'Admin',
    color: 'bg-purple-100 text-purple-700',
    desc: 'Full administrative access: moderation queue, analytics, all city canvases, payments & audit logs.',
    perms: [
      { name: 'Moderate & Approve Ads', allowed: true },
      { name: 'Manage City Canvases', allowed: true },
      { name: 'View Platform Revenue & Payments', allowed: true },
      { name: 'Access Payload CMS /admin', allowed: true },
      { name: 'Book & Launch Campaigns', allowed: true },
    ],
  },
  {
    id: 'user',
    label: 'User',
    color: 'bg-teal-100 text-teal-700',
    desc: 'Standard advertiser account: book pixel slots on the canvas, upload banner creatives, and make UPI payments.',
    perms: [
      { name: 'Moderate & Approve Ads', allowed: false },
      { name: 'Manage City Canvases', allowed: false },
      { name: 'View Platform Revenue & Payments', allowed: false },
      { name: 'Access Payload CMS /admin', allowed: false },
      { name: 'Book & Launch Campaigns', allowed: true },
    ],
  },
]

export function UserProfileScreen({
  onNavigate,
  user,
  onLogout,
  onUserUpdated,
}: {
  onNavigate: (s: Screen) => void
  user: AppUser
  onLogout: () => void
  onUserUpdated?: (user: AppUser) => void
}) {
  const [activeTab, setActiveTab] = useState<
    'profile' | 'security' | 'team' | 'permissions' | 'sessions'
  >('profile')
  const defaultMember: TeamMember = {
    id: 1,
    name: `${user.firstName} ${user.lastName ?? ''}`.trim() || 'Account Owner',
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'user',
    avatar: ((user.firstName?.[0] || 'U') + (user.lastName?.[0] || '')).toUpperCase(),
    status: 'active',
    joined: 'Active',
    lastActive: 'Current session',
  }
  const [members, setMembers] = useState<TeamMember[]>([defaultMember])
  const [teamLoading, setTeamLoading] = useState(false)
  const [profileName, setProfileName] = useState(`${user.firstName} ${user.lastName ?? ''}`.trim())
  const [profilePhone, setProfilePhone] = useState(user.phone ?? '')
  const [profileCompany, setProfileCompany] = useState(user.company ?? '')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwSaved, setPwSaved] = useState(false)
  const [sessionDevice] = useState(() => getBrowserSessionLabel())

  useEffect(() => {
    setProfileName(`${user.firstName} ${user.lastName ?? ''}`.trim())
    setProfilePhone(user.phone ?? '')
    setProfileCompany(user.company ?? '')
  }, [user])

  useEffect(() => {
    let mounted = true
    setTeamLoading(true)
    fetch('/api/app-auth/profile', {
      credentials: 'include',
      headers: previewAuthorizationHeaders(),
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!mounted || !data) return
        if (Array.isArray(data.teamMembers) && data.teamMembers.length > 0) {
          setMembers(
            data.teamMembers.map((m: { id: string | number; name: string; email: string; role: string; status: string; joined?: string }, idx: number) => ({
              id: typeof m.id === 'number' ? m.id : idx + 1,
              name: m.name || m.email,
              email: m.email,
              role: m.role === 'owner' || m.role === 'admin' ? 'admin' : 'user',
              avatar: (m.name || m.email).slice(0, 2).toUpperCase(),
              status: m.status === 'active' ? 'active' : 'invited',
              joined: m.joined ? new Date(m.joined).toLocaleDateString('en-IN') : 'Active',
              lastActive: m.email === user.email ? 'Active now' : 'Synced',
            })),
          )
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setTeamLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [user.email])

  const initials =
    profileName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') ||
    user.email[0]?.toUpperCase() ||
    'U'

  const handleSave = async () => {
    setSaveError('')
    setSaving(true)
    const parts = profileName.trim().split(/\s+/).filter(Boolean)
    const firstName = parts[0] || user.firstName || 'User'
    const lastName = parts.slice(1).join(' ')
    try {
      const res = await fetch('/api/app-auth/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...previewAuthorizationHeaders(),
        },
        body: JSON.stringify({
          firstName,
          lastName,
          phone: profilePhone.trim(),
          company: profileCompany.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save profile changes.')
      }
      if (data.user && onUserUpdated) {
        onUserUpdated(data.user)
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save profile.')
    } finally {
      setSaving(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPwError('')
    setPwSaved(false)
    if (!currentPassword || !newPassword || !confirmNewPassword) {
      setPwError('All three password fields are required.')
      return
    }
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New password and confirmation do not match.')
      return
    }
    setPwSaving(true)
    try {
      const res = await fetch('/api/app-auth/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...previewAuthorizationHeaders(),
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update password.')
      }
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      setPwSaved(true)
      setTimeout(() => setPwSaved(false), 3500)
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Unable to update password.')
    } finally {
      setPwSaving(false)
    }
  }

  const tabs = [
    { id: 'profile', label: 'Profile', icon: Users },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'team', label: 'Team', icon: Users },
    { id: 'permissions', label: 'Permissions', icon: Layers },
    { id: 'sessions', label: 'Sessions', icon: Laptop },
  ] as const

  return (
    <div className="min-h-screen bg-background">
      <header className="flex items-center justify-between px-8 py-4 border-b border-black/6 bg-[rgba(245,247,252,0.95)] backdrop-blur-xl sticky top-0 z-50">
        <div className="flex items-center gap-4">
          <button
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm font-['Outfit'] transition-colors"
          >
            <ArrowLeft size={16} /> {user.role === 'admin' ? 'Admin Portal' : 'Dashboard'}
          </button>
          <span className="text-black/15">·</span>
          <span className="font-['Outfit'] font-bold text-foreground">Account & Access</span>
        </div>
        <PwLogo size="sm" />
        <div className="flex items-center gap-3">
          {saved && (
            <span className="text-xs text-[#00A882] font-['JetBrains_Mono'] flex items-center gap-1">
              <Check size={12} /> Saved
            </span>
          )}
          <GhostBtn small onClick={onLogout}>
            <LogOut size={14} /> Sign out
          </GhostBtn>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-8 py-10 flex gap-8">
        {/* Sidebar */}
        <aside className="w-56 shrink-0">
          {/* Avatar card */}
          <div className="rounded-2xl border border-black/8 bg-card p-5 mb-4 flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#6C5FE6] to-[#4C3FBF] flex items-center justify-center text-white font-['Outfit'] font-black text-xl">
              {initials}
            </div>
            <div className="text-center">
              <div className="font-['Outfit'] font-bold text-sm text-foreground">{profileName || user.email}</div>
              <div className="text-xs text-muted-foreground font-['JetBrains_Mono'] mt-0.5">
                {profileCompany || 'PixelWord Advertiser'}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#6C5FE6]/12 text-[#6C5FE6] text-xs font-['Outfit'] font-bold capitalize">
              {user.role === 'admin' ? 'Admin' : user.accountType || 'Advertiser'}
            </span>
          </div>

          {/* Nav */}
          <nav className="space-y-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-['Outfit'] font-semibold transition-all ${activeTab === id ? 'bg-[#6C5FE6] text-white shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-[#EDF0F8]'}`}
              >
                <Icon size={15} /> {label}
              </button>
            ))}
          </nav>

          <div className="mt-4 pt-4 border-t border-black/6 space-y-1">
            <button
              onClick={() => onNavigate('dashboard')}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-['Outfit'] font-semibold text-muted-foreground hover:text-foreground hover:bg-[#EDF0F8] transition-all"
            >
              <LayoutDashboard size={15} /> Dashboard
            </button>
            <button
              onClick={onLogout}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-['Outfit'] font-semibold text-red-400 hover:text-red-600 hover:bg-red-50 transition-all"
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 min-w-0">
          {/* ── Profile tab ── */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-['Outfit'] font-black text-2xl text-foreground mb-1">
                  Profile Settings
                </h2>
                <p className="text-sm text-muted-foreground font-['Inter']">
                  Manage your personal information and account details.
                </p>
              </div>

              <div className="rounded-2xl border border-black/8 bg-card p-7">
                <div className="flex items-center gap-5 mb-8 pb-7 border-b border-black/6">
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#6C5FE6] to-[#4C3FBF] flex items-center justify-center text-white font-['Outfit'] font-black text-2xl">
                    {initials}
                  </div>
                  <div>
                    <div className="font-['Outfit'] font-bold text-foreground mb-1">
                      {profileName || user.email}
                    </div>
                    <div className="text-sm text-muted-foreground font-['JetBrains_Mono']">
                      {user.email}
                    </div>
                    <div className="flex gap-2 mt-2">
                      <Badge color="purple">{user.accountType || 'advertiser'}</Badge>
                      {user.onboardingGoal && <Badge color="teal">Goal: {user.onboardingGoal}</Badge>}
                    </div>
                  </div>
                </div>

                {saveError && (
                  <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 text-xs font-['Outfit'] font-bold flex items-center gap-2">
                    <AlertTriangle size={14} /> {saveError}
                  </div>
                )}
                {saved && (
                  <div className="mb-5 p-3.5 rounded-xl bg-[#00A882]/10 border border-[#00A882]/20 text-[#00A882] text-xs font-['Outfit'] font-bold flex items-center gap-2">
                    <Check size={14} /> Profile saved to your account!
                  </div>
                )}

                <div className="grid grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]/50 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={user.email}
                      disabled
                      className="w-full bg-black/5 border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-muted-foreground cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]/50 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                      Company Name
                    </label>
                    <input
                      type="text"
                      value={profileCompany}
                      onChange={(e) => setProfileCompany(e.target.value)}
                      className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]/50 focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div className="flex justify-end mt-6 pt-5 border-t border-black/6">
                  <PrimaryBtn onClick={handleSave} disabled={saving}>
                    <Check size={14} /> {saving ? 'Saving...' : 'Save changes'}
                  </PrimaryBtn>
                </div>
              </div>

              {/* Session & Support */}
              <div className="rounded-2xl border border-red-200 bg-red-50/50 p-6">
                <div className="font-['Outfit'] font-bold text-sm text-red-600 mb-1">
                  Account &amp; Session Controls
                </div>
                <div className="text-xs text-muted-foreground font-['Inter'] mb-4">
                  Sign out of this session immediately, or contact{' '}
                  <a href="mailto:founder@pixelword.in" className="text-[#6C5FE6] font-semibold hover:underline">
                    founder@pixelword.in
                  </a>{' '}
                  if you need full account archival/deletion after active GST invoices are settled.
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={onLogout}
                    className="px-4 py-2 rounded-xl border border-red-200 bg-white text-red-600 text-sm font-['Outfit'] font-semibold hover:bg-red-50 transition-all cursor-pointer"
                  >
                    Sign Out of Account
                  </button>
                  <a
                    href={`mailto:founder@pixelword.in?subject=${encodeURIComponent(`Account Deletion Request — ${user.email}`)}`}
                    className="px-4 py-2 rounded-xl border border-black/10 bg-white text-foreground text-sm font-['Outfit'] font-semibold hover:bg-black/5 transition-all"
                  >
                    Request Account Deletion
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* ── Security tab ── */}
          {activeTab === 'security' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-['Outfit'] font-black text-2xl text-foreground mb-1">
                  Security
                </h2>
                <p className="text-sm text-muted-foreground font-['Inter']">
                  Manage your password and verified login methods.
                </p>
              </div>

              <div className="rounded-2xl border border-black/8 bg-card p-7 space-y-6">
                <form onSubmit={handleChangePassword}>
                  <h3 className="font-['Outfit'] font-bold text-base text-foreground mb-4">
                    Change Password
                  </h3>
                  {pwError && (
                    <div className="mb-4 max-w-md p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 font-['Inter'] flex items-center gap-2">
                      <AlertTriangle size={14} className="shrink-0" />
                      <span>{pwError}</span>
                    </div>
                  )}
                  {pwSaved && (
                    <div className="mb-4 max-w-md p-3 rounded-xl bg-[#00A882]/10 border border-[#00A882]/20 text-xs text-[#00A882] font-['Outfit'] font-bold flex items-center gap-2">
                      <Check size={14} className="shrink-0" />
                      <span>Password updated successfully!</span>
                    </div>
                  )}
                  <div className="space-y-4 max-w-md">
                    <div>
                      <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                        Current password
                      </label>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]/50 focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                        New password
                      </label>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]/50 focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                        Confirm new password
                      </label>
                      <input
                        type="password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]/50 focus:bg-white transition-colors"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={pwSaving}
                      className="px-4 py-2.5 rounded-xl bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white text-xs font-['Outfit'] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Check size={13} /> {pwSaving ? 'Updating...' : 'Update password'}
                    </button>
                  </div>
                </form>

                <div className="border-t border-black/6 pt-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-['Outfit'] font-bold text-base text-foreground">
                        Session &amp; Reset Protection
                      </h3>
                      <p className="text-xs text-muted-foreground font-['Inter'] mt-0.5">
                        Account sessions are secured with HTTP-only cookies and email OTP password reset challenges.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A882]/10 border border-[#00A882]/20 shrink-0 self-start">
                      <Shield size={13} className="text-[#00A882]" />
                      <span className="text-xs text-[#00A882] font-['Outfit'] font-semibold">
                        Active
                      </span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-black/6 pt-6">
                  <h3 className="font-['Outfit'] font-bold text-base text-foreground mb-3">
                    Verified Sign-In Identity
                  </h3>
                  <div className="flex items-center justify-between p-4 rounded-xl border border-black/8 bg-[#F5F7FC]">
                    <div>
                      <div className="text-sm font-['Outfit'] font-semibold text-foreground">
                        Primary Account Email
                      </div>
                      <div className="text-xs text-muted-foreground font-['JetBrains_Mono'] mt-0.5">
                        {user.email} · Authenticated ({user.role === 'admin' ? 'Admin' : user.accountType || 'Advertiser'})
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#00A882]/12 text-[#00A882] text-[11px] font-['Outfit'] font-bold">
                      Verified
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Team tab ── */}
          {activeTab === 'team' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-['Outfit'] font-black text-2xl text-foreground mb-1">
                    Team Members
                  </h2>
                  <p className="text-sm text-muted-foreground font-['Inter']">
                    Invite and manage who has access to your PixelWord account.
                  </p>
                </div>
                <Badge color="purple">{members.length} members</Badge>
              </div>

              {/* Workspace sync notice */}
              <div className="rounded-2xl border border-[#6C5FE6]/20 bg-[#6C5FE6]/4 p-5">
                <div className="text-sm font-['Outfit'] font-bold text-foreground mb-1 flex items-center gap-2">
                  <Users size={15} className="text-[#6C5FE6]" /> Organization Membership
                </div>
                <p className="text-xs text-muted-foreground font-['Inter']">
                  {teamLoading
                    ? 'Loading team memberships from database...'
                    : 'Members shown below are synchronized from your verified PixelWord organization records.'}
                </p>
              </div>

              {/* Members table */}
              <div className="rounded-2xl border border-black/8 bg-card overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-black/6 bg-[#F5F7FC]">
                      {['Member', 'Role', 'Status', 'Joined', 'Last active'].map((h) => (
                        <th
                          key={h}
                          className="text-left px-5 py-3 text-xs font-['Outfit'] font-bold text-muted-foreground"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => {
                      const roleObj =
                        PLATFORM_ROLES.find((r) => r.id === m.role) ||
                        (user.role === 'admin' ? PLATFORM_ROLES[0] : PLATFORM_ROLES[1])
                      return (
                        <tr
                          key={m.id}
                          className="border-b border-black/4 last:border-0 hover:bg-[#F5F7FC]/60 transition-colors"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#6C5FE6]/20 to-[#6C5FE6]/40 flex items-center justify-center text-[#6C5FE6] font-['Outfit'] font-bold text-xs shrink-0">
                                {m.avatar}
                              </div>
                              <div>
                                <div className="text-sm font-['Outfit'] font-semibold text-foreground">
                                  {m.name}
                                </div>
                                <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                                  {m.email}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`px-2.5 py-1 rounded-lg text-xs font-['Outfit'] font-bold ${roleObj?.color}`}
                            >
                              {roleObj?.label}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`flex items-center gap-1.5 text-xs font-['JetBrains_Mono'] font-medium ${m.status === 'active' ? 'text-[#00A882]' : 'text-amber-500'}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${m.status === 'active' ? 'bg-[#00A882]' : 'bg-amber-400'}`}
                              />
                              {m.status === 'active' ? 'Active' : 'Invited'}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-muted-foreground font-['JetBrains_Mono']">
                            {m.joined}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-muted-foreground font-['JetBrains_Mono']">
                            {m.lastActive}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Permissions tab ── */}
          {activeTab === 'permissions' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-['Outfit'] font-black text-2xl text-foreground mb-1">
                  Role Permissions
                </h2>
                <p className="text-sm text-muted-foreground font-['Inter']">
                  Overview of what each role can access and manage.
                </p>
              </div>

              {/* Role cards */}
              <div className="grid grid-cols-2 gap-4">
                {PLATFORM_ROLES.map((role) => (
                  <div key={role.id} className="rounded-2xl border border-black/8 bg-card p-5">
                    <div className="flex items-center justify-between mb-3">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-['Outfit'] font-bold ${role.color}`}
                      >
                        {role.label}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground font-['Inter'] mb-4">{role.desc}</p>
                    <div className="space-y-2">
                      {role.perms.map((p) => (
                        <div key={p.name} className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground font-['Inter']">
                            {p.name}
                          </span>
                          <span
                            className={`text-xs font-['JetBrains_Mono'] font-semibold ${
                              p.allowed ? 'text-[#00A882]' : 'text-black/20'
                            }`}
                          >
                            {p.allowed ? '✓' : '✗'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Sessions tab ── */}
          {activeTab === 'sessions' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-['Outfit'] font-black text-2xl text-foreground mb-1">
                  Active Sessions
                </h2>
                <p className="text-sm text-muted-foreground font-['Inter']">
                  Manage all devices currently signed in to your account.
                </p>
              </div>

              <div className="rounded-2xl border border-black/8 bg-card divide-y divide-black/5 overflow-hidden">
                <div className="flex items-center gap-4 px-6 py-4 bg-[#F5F7FC]/60">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-[#6C5FE6]/12">
                    <Laptop size={18} className="text-[#6C5FE6]" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-['Outfit'] font-semibold text-foreground">
                        {sessionDevice.device}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#00A882]/12 text-[#00A882] text-[10px] font-['Outfit'] font-bold">
                        This device
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground font-['JetBrains_Mono'] mt-0.5">
                      Signed in as {user.email} · {sessionDevice.platform} · Active now
                    </div>
                  </div>
                  <button
                    onClick={onLogout}
                    className="px-3.5 py-1.5 rounded-lg border border-red-200 text-red-500 text-xs font-['Outfit'] font-semibold hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                  >
                    Sign Out
                  </button>
                </div>
              </div>

              <p className="text-xs text-muted-foreground font-['Inter']">
                Sessions are authenticated per browser via HTTP-only Payload session cookies. Signing out terminates this active session immediately.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

