import React, { useEffect, useState } from 'react'
import { AlertTriangle, ArrowLeft, Check, Laptop, Layers, LayoutDashboard, LogOut, Phone, Settings, Shield, Smartphone, Users } from 'lucide-react'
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
            <ArrowLeft size={16} /> Dashboard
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

              {/* Danger zone */}
              <div className="rounded-2xl border border-red-200 bg-red-50/50 p-6">
                <div className="font-['Outfit'] font-bold text-sm text-red-600 mb-1">
                  Danger Zone
                </div>
                <div className="text-xs text-red-500 font-['Inter'] mb-4">
                  These actions are irreversible. Proceed with caution.
                </div>
                <div className="flex gap-3">
                  <button className="px-4 py-2 rounded-xl border border-red-200 bg-white text-red-500 text-sm font-['Outfit'] font-semibold hover:bg-red-50 transition-all">
                    Deactivate Account
                  </button>
                  <button className="px-4 py-2 rounded-xl border border-red-300 bg-red-500 text-white text-sm font-['Outfit'] font-semibold hover:bg-red-600 transition-all">
                    Delete Account
                  </button>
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
                  Manage your password and two-factor authentication.
                </p>
              </div>

              <div className="rounded-2xl border border-black/8 bg-card p-7 space-y-6">
                <div>
                  <h3 className="font-['Outfit'] font-bold text-base text-foreground mb-4">
                    Change Password
                  </h3>
                  <div className="space-y-4 max-w-md">
                    {['Current password', 'New password', 'Confirm new password'].map((lbl) => (
                      <div key={lbl}>
                        <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1.5">
                          {lbl}
                        </label>
                        <input
                          type="password"
                          placeholder="••••••••"
                          className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]/50 focus:bg-white transition-colors"
                        />
                      </div>
                    ))}
                    <PrimaryBtn small>
                      <Check size={13} /> Update password
                    </PrimaryBtn>
                  </div>
                </div>

                <div className="border-t border-black/6 pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-['Outfit'] font-bold text-base text-foreground">
                        Two-Factor Authentication
                      </h3>
                      <p className="text-xs text-muted-foreground font-['Inter'] mt-0.5">
                        Add an extra layer of security with an authenticator app or SMS.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-50 border border-amber-200">
                      <AlertTriangle size={13} className="text-amber-500" />
                      <span className="text-xs text-amber-700 font-['Outfit'] font-semibold">
                        Not enabled
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-3 mt-4">
                    <GhostBtn small>
                      <Smartphone size={13} /> Enable via SMS
                    </GhostBtn>
                    <GhostBtn small>
                      <Shield size={13} /> Use authenticator app
                    </GhostBtn>
                  </div>
                </div>

                <div className="border-t border-black/6 pt-6">
                  <h3 className="font-['Outfit'] font-bold text-base text-foreground mb-3">
                    Connected Accounts
                  </h3>
                  <div className="flex items-center justify-between p-4 rounded-xl border border-black/8 bg-[#F5F7FC]">
                    <div className="flex items-center gap-3">
                      <svg width="20" height="20" viewBox="0 0 18 18" fill="none">
                        <path
                          d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
                          fill="#4285F4"
                        />
                        <path
                          d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
                          fill="#34A853"
                        />
                        <path
                          d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z"
                          fill="#FBBC05"
                        />
                        <path
                          d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.163 6.656 3.58 9 3.58z"
                          fill="#EA4335"
                        />
                      </svg>
                      <div>
                        <div className="text-sm font-['Outfit'] font-semibold text-foreground">
                          Google
                        </div>
                        <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                          arjun@gmail.com · Connected
                        </div>
                      </div>
                    </div>
                    <button className="text-xs text-red-500 font-['Outfit'] font-semibold hover:underline">
                      Disconnect
                    </button>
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

