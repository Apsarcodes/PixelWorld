import React, { useState, useEffect } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Ban,
  Bell,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  IndianRupee,
  Eye,
  FileImage,
  Filter,
  Grid3X3,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  MoreHorizontal,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  User,
  Users,
  Loader2,
  ExternalLink,
  X,
} from 'lucide-react'
import type { Screen } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn, Badge } from '@/components/common/UIComponents'
import { previewAuthorizationHeaders } from '@/lib/session'
import { ADMIN_EMAILS, isOwnerEmail } from '@/constants/auth'
import { classifySlotByDimensions } from '@/lib/pricing'
import { formatRemainingTime } from '@/lib/campaigns/timer'

interface AdminUser {
  id: string | number
  email: string
  firstName: string
  lastName: string
  phone?: string
  accountType?: string
  company: string
  role: string
  status?: string
  createdAt: string
}

interface AdminUserDetail {
  user: AdminUser & {
    onboardingGoal?: string
    termsAcceptedAt?: string | null
    totalSpent: number
  }
  campaigns: Array<{
    id: string | number
    name: string
    brandName: string
    status: string
    width: number
    height: number
    startsAt?: string
    endsAt?: string
  }>
  payments: Array<{
    id: string | number
    paymentId?: string
    amount: number
    status: string
    provider?: string
    utr?: string
    city?: string
    campaignName?: string
    createdAt?: string
  }>
}

interface AdminCampaign {
  id: string | number
  name: string
  brandName: string
  city: string
  status: string
  width: number
  height: number
  totalAmount: number
  startsAt: string
  endsAt: string
  createdAt: string
  impressions?: number
  clicks?: number
  creativeUrl?: string | null
}

interface AdminPayment {
  id: string | number
  paymentId?: string
  amount: number
  status: string
  verificationStatus?: string
  utr?: string
  upiId: string
  userEmail?: string
  campaignName?: string
  city?: string
  invoiceNumber: string
  createdAt: string
}

interface AdminAuditLog {
  id: string | number
  action: string
  actorEmail: string
  resourceType: string
  resourceId: string
  status: string
  createdAt: string
}

export function AdminDashboard({
  onNavigate,
  onLogout,
}: {
  onNavigate: (s: Screen) => void
  onLogout?: () => void
}) {
  const [activePage, setActivePage] = useState('overview')

  useEffect(() => {
    if (typeof window === 'undefined') return
    const cleanSeg = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase()
    const validTabs = new Set([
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
    const pathTab = validTabs.has(cleanSeg) ? cleanSeg : null
    const tab =
      pathTab ||
      new URLSearchParams(window.location.search).get('tab') ||
      sessionStorage.getItem('pixelworld_admin_tab')
    if (tab) setActivePage(tab)
  }, [])

  const selectAdminTab = (tabId: string) => {
    setActivePage(tabId)
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('pixelworld_admin_tab', tabId)
      try {
        const targetPath = tabId === 'overview' ? '/' : `/${encodeURIComponent(tabId)}`
        window.history.replaceState(window.history.state, '', targetPath)
      } catch {}
    }
  }
  const [stats, setStats] = useState<{
    totalUsers: number
    activeAdvertisers: number
    totalCampaigns: number
    activeCampaigns: number
    pendingReviews: number
    pendingVerificationCount: number
    expiringThisWeek: number
    occupancyRate: string
    monthlyRevenue: string
    failedPayments: number
    totalImpressions: number
    totalClicks: number
    avgCtr: string
    cityPerformance: Array<{ city: string; slug?: string; totalSpaces?: number; ads: number; rev: string; occ: number }>
  }>({
    totalUsers: 0,
    activeAdvertisers: 0,
    totalCampaigns: 0,
    activeCampaigns: 0,
    pendingReviews: 0,
    pendingVerificationCount: 0,
    expiringThisWeek: 0,
    occupancyRate: '0%',
    monthlyRevenue: '₹0',
    failedPayments: 0,
    totalImpressions: 0,
    totalClicks: 0,
    avgCtr: '0.0%',
    cityPerformance: [],
  })
  const [users, setUsers] = useState<AdminUser[]>([])
  const [campaigns, setCampaigns] = useState<AdminCampaign[]>([])
  const [payments, setPayments] = useState<AdminPayment[]>([])
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [verifyingId, setVerifyingId] = useState<string | number | null>(null)
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | number | null>(null)
  const [verifyNotice, setVerifyNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // User Details, Ban & Delete Management
  const [selectedUserDetail, setSelectedUserDetail] = useState<AdminUserDetail | null>(null)
  const [loadingUserId, setLoadingUserId] = useState<string | number | null>(null)
  const [actingUserId, setActingUserId] = useState<string | number | null>(null)
  const [userNotice, setUserNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 15000)
    return () => clearInterval(tick)
  }, [])

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  // Refund Management
  const [selectedPaymentForRefund, setSelectedPaymentForRefund] = useState<AdminPayment | null>(null)
  const [refundReason, setRefundReason] = useState('')
  const [isRefunding, setIsRefunding] = useState(false)
  const [refundMessage, setRefundMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const handleProcessRefund = async () => {
    if (!selectedPaymentForRefund) return
    setIsRefunding(true)
    setRefundMessage(null)
    try {
      const res = await fetch('/api/admin/payments/refund', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...previewAuthorizationHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({
          paymentId: selectedPaymentForRefund.id,
          reason: refundReason.trim() || 'Refund processed by Admin upon user request',
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to process refund')
      setRefundMessage({ type: 'success', text: data.message || 'Refund successfully processed!' })
      fetchStats()
      setTimeout(() => {
        setSelectedPaymentForRefund(null)
        setRefundReason('')
        setRefundMessage(null)
      }, 1500)
    } catch (err: any) {
      setRefundMessage({ type: 'error', text: err.message || 'Error processing refund' })
    } finally {
      setIsRefunding(false)
    }
  }

  const fetchStats = (silent = false) => {
    if (!silent) setLoading(true)
    fetch('/api/admin/stats', {
      credentials: 'include',
      cache: 'no-store',
      headers: previewAuthorizationHeaders(),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.stats) {
          setStats(data.stats)
        }
        if (data?.users) {
          setUsers(data.users)
        }
        if (data?.campaigns) {
          setCampaigns(data.campaigns)
        }
        if (data?.payments) {
          setPayments(data.payments)
        }
        if (data?.auditLogs) {
          setAuditLogs(data.auditLogs)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!silent) setLoading(false)
      })
  }

  const handleVerifyPayment = async (payment: AdminPayment, decision: 'approve' | 'reject') => {
    setVerifyingId(payment.id)
    setVerifyNotice(null)
    try {
      const res = await fetch('/api/admin/payments/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...previewAuthorizationHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({
          paymentId: payment.paymentId || payment.id,
          decision,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Verification failed')
      setVerifyNotice({ type: 'success', text: data.message })
      fetchStats(true)
    } catch (err: any) {
      setVerifyNotice({ type: 'error', text: err.message || 'Unable to update payment status' })
    } finally {
      setVerifyingId(null)
    }
  }

  const handleDeletePayment = async (payment: AdminPayment) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(
        `Remove payment ₹${payment.amount.toLocaleString('en-IN')} (${payment.paymentId || `#${payment.id}`}) and its linked invoice?`,
      )
    ) {
      return
    }
    setDeletingPaymentId(payment.id)
    setVerifyNotice(null)
    try {
      const res = await fetch('/api/admin/payments/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...previewAuthorizationHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({ paymentId: payment.paymentId || payment.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Delete failed')
      setVerifyNotice({ type: 'success', text: data.message })
      fetchStats(true)
    } catch (err: any) {
      setVerifyNotice({ type: 'error', text: err.message || 'Unable to delete payment record' })
    } finally {
      setDeletingPaymentId(null)
    }
  }

  const handleViewUserDetails = async (u: AdminUser) => {
    setLoadingUserId(u.id)
    setUserNotice(null)
    try {
      const res = await fetch(`/api/admin/users?id=${encodeURIComponent(String(u.id))}`, {
        credentials: 'include',
        cache: 'no-store',
        headers: previewAuthorizationHeaders(),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Unable to load user details.')
      setSelectedUserDetail({
        user: data.user,
        campaigns: data.campaigns || [],
        payments: data.payments || [],
      })
    } catch (err: any) {
      setUserNotice({ type: 'error', text: err.message || 'Unable to inspect user.' })
    } finally {
      setLoadingUserId(null)
    }
  }

  const handleToggleBanUser = async (u: AdminUser) => {
    const currentlyBanned = u.status === 'suspended'
    const action = currentlyBanned ? 'unban' : 'ban'
    if (
      typeof window !== 'undefined' &&
      !window.confirm(
        currentlyBanned
          ? `Reactivate account ${u.email} so they can sign in again?`
          : `Ban ${u.email}? They will be locked out immediately and active ads will be unpublished.`,
      )
    ) {
      return
    }
    setActingUserId(u.id)
    setUserNotice(null)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...previewAuthorizationHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({ userId: u.id, action }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Action failed.')
      setUserNotice({ type: 'success', text: data.message })
      if (selectedUserDetail && String(selectedUserDetail.user.id) === String(u.id)) {
        setSelectedUserDetail({
          ...selectedUserDetail,
          user: { ...selectedUserDetail.user, status: data.status },
        })
      }
      fetchStats(true)
    } catch (err: any) {
      setUserNotice({ type: 'error', text: err.message || 'Unable to update user status.' })
    } finally {
      setActingUserId(null)
    }
  }

  const handleDeleteUser = async (u: AdminUser) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(
        `Permanently delete user ${u.email} and all their campaigns, invoices, and payments? This cannot be undone.`,
      )
    ) {
      return
    }
    setActingUserId(u.id)
    setUserNotice(null)
    try {
      const res = await fetch(`/api/admin/users?id=${encodeURIComponent(String(u.id))}`, {
        method: 'DELETE',
        headers: previewAuthorizationHeaders(),
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Delete failed.')
      setUserNotice({ type: 'success', text: data.message })
      if (selectedUserDetail && String(selectedUserDetail.user.id) === String(u.id)) {
        setSelectedUserDetail(null)
      }
      fetchStats(true)
    } catch (err: any) {
      setUserNotice({ type: 'error', text: err.message || 'Unable to delete user.' })
    } finally {
      setActingUserId(null)
    }
  }

  useEffect(() => {
    fetchStats(false)
    const interval = setInterval(() => fetchStats(true), 15000)
    return () => clearInterval(interval)
  }, [])

  const adminNav = [
    { id: 'overview', icon: LayoutDashboard, label: 'Overview' },
    { id: 'users', icon: Users, label: 'Users', badge: users.length ? String(users.length) : undefined },
    { id: 'advertisers', icon: Building2, label: 'Advertisers' },
    { id: 'campaigns', icon: Megaphone, label: 'Campaigns', badge: campaigns.length ? String(campaigns.length) : undefined },
    { id: 'ads', icon: FileImage, label: 'Creatives & Media' },
    {
      id: 'canvas',
      icon: Layers,
      label: 'Canvas Management',
      action: () => onNavigate('admin-canvas'),
    },
    { id: 'locations', icon: MapPin, label: 'Locations' },
    {
      id: 'moderation',
      icon: Shield,
      label: 'Moderation',
      action: () => onNavigate('admin-mod'),
      badge: stats.pendingReviews > 0 ? stats.pendingReviews.toString() : undefined,
    },
    {
      id: 'payments',
      icon: CreditCard,
      label: 'Payments & Billing',
      badge: stats.pendingVerificationCount > 0 ? String(stats.pendingVerificationCount) : undefined,
    },
    { id: 'pricing', icon: IndianRupee, label: 'Pricing Tiers' },
    { id: 'analytics', icon: Activity, label: 'Analytics' },
    { id: 'audit', icon: BookOpen, label: 'Audit Logs' },
    { id: 'settings', icon: Settings, label: 'Settings' },
  ]

  const metrics = [
    {
      label: 'Total Users',
      value: stats.totalUsers.toLocaleString(),
      change: stats.totalUsers > 0 ? `${stats.totalUsers} registered` : 'No registered users yet',
      icon: Users,
      color: '#6C5FE6',
    },
    {
      label: 'Active Advertisers',
      value: stats.activeAdvertisers.toLocaleString(),
      change: stats.activeAdvertisers > 0 ? `${stats.activeAdvertisers} verified` : 'No advertisers yet',
      icon: Building2,
      color: '#00A882',
    },
    {
      label: 'Active Campaigns',
      value: stats.activeCampaigns.toLocaleString(),
      change: stats.activeCampaigns > 0 ? 'Serving live impressions' : 'Zero active campaigns',
      icon: Megaphone,
      color: '#EC4899',
    },
    {
      label: 'Pending Ad Reviews',
      value: stats.pendingReviews.toLocaleString(),
      change: stats.pendingReviews > 0 ? 'Action required' : 'All clear',
      icon: Clock,
      color: stats.pendingReviews > 0 ? '#F59E0B' : '#00A882',
    },
    {
      label: 'Expiring This Week',
      value: stats.expiringThisWeek.toLocaleString(),
      change: 'Needs renewal check',
      icon: AlertTriangle,
      color: stats.expiringThisWeek > 0 ? '#E03E4D' : '#6B7491',
    },
    {
      label: 'Canvas Occupancy',
      value: stats.occupancyRate,
      change: 'Across active Indian metros',
      icon: Grid3X3,
      color: '#6C5FE6',
    },
    {
      label: 'Total Revenue',
      value: stats.monthlyRevenue,
      change: 'Razorpay Verified Settlements',
      icon: IndianRupee,
      color: '#00A882',
    },
    {
      label: 'Failed Payments',
      value: stats.failedPayments.toLocaleString(),
      change: stats.failedPayments === 0 ? 'Zero failures' : 'Review needed',
      icon: AlertTriangle,
      color: stats.failedPayments === 0 ? '#00A882' : '#E03E4D',
    },
  ]

  const cityStatsByKey = (cityName: string, slugHint: string) =>
    stats.cityPerformance.find(
      (c) =>
        c.slug?.toLowerCase() === slugHint ||
        c.city.toLowerCase() === cityName.toLowerCase() ||
        c.city.toLowerCase().includes(slugHint),
    )

  const indianCities = [
    { name: 'Chennai', slug: 'chennai', state: 'Tamil Nadu', price: '₹50 - ₹300' },
    { name: 'Mumbai', slug: 'mumbai', state: 'Maharashtra', price: '₹50 - ₹300' },
    { name: 'Bangalore', slug: 'bangalore', state: 'Karnataka', price: '₹50 - ₹300' },
    { name: 'Delhi NCR', slug: 'delhi', state: 'Delhi', price: '₹50 - ₹300' },
    { name: 'Hyderabad', slug: 'hyderabad', state: 'Telangana', price: '₹50 - ₹300' },
    { name: 'Kolkata', slug: 'kolkata', state: 'West Bengal', price: '₹50 - ₹300' },
    { name: 'Ahmedabad', slug: 'ahmedabad', state: 'Gujarat', price: '₹50 - ₹300' },
    { name: 'Pune', slug: 'pune', state: 'Maharashtra', price: '₹50 - ₹300' },
  ].map((entry) => {
    const perf = cityStatsByKey(entry.name, entry.slug)
    return {
      ...entry,
      total: perf?.totalSpaces ?? 0,
      occ: perf?.occ ?? 0,
    }
  })

  const filteredUsers = users.filter((u) => {
    const match = (u.email + u.firstName + u.lastName + u.company).toLowerCase().includes(searchQuery.toLowerCase())
    if (activePage === 'advertisers') {
      return match && u.role !== 'admin' && u.role !== 'super-admin' && !isOwnerEmail(u.email)
    }
    return match
  })

  const filteredCampaigns = campaigns.filter((c) => {
    const match = (c.name + c.brandName + c.city).toLowerCase().includes(searchQuery.toLowerCase())
    if (statusFilter === 'all') return match
    return match && c.status === statusFilter
  })

  return (
    <div className="min-h-screen bg-[#F4F6FB] flex">
      {/* Admin sidebar */}
      <aside className="w-60 bg-[#FAFBFF] border-r border-black/5 flex flex-col fixed top-0 bottom-0 left-0 z-40">
        <div className="p-5 border-b border-black/5">
          <div className="flex items-center gap-2">
            <PwLogo size="sm" />
            <Badge color="purple">Admin</Badge>
          </div>
        </div>

        <nav className="flex-1 p-3 overflow-y-auto">
          {adminNav.map(({ id, icon: Icon, label, action, badge }) => (
            <button
              key={id}
              onClick={() => {
                if (action) {
                  action()
                } else {
                  selectAdminTab(id)
                  setSearchQuery('')
                  setStatusFilter('all')
                }
              }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl mb-0.5 text-sm font-['Outfit'] font-medium transition-all cursor-pointer ${
                activePage === id
                  ? 'bg-[#E03E4D]/15 text-[#E03E4D]'
                  : 'text-muted-foreground hover:text-foreground hover:bg-black/4'
              }`}
            >
              <Icon size={16} />
              <span className="flex-1 text-left">{label}</span>
              {badge && (
                <span className="text-xs bg-[#F59E0B] text-white px-1.5 py-0.5 rounded-full font-['JetBrains_Mono']">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-black/5 space-y-1">
          <button
            onClick={() => onNavigate('admin-canvas')}
            className="w-full flex items-center gap-3 px-4 py-2 rounded-xl text-sm font-['Outfit'] text-muted-foreground hover:text-foreground hover:bg-black/4 transition-all cursor-pointer"
          >
            <Grid3X3 size={16} /> Canvas Space Control
          </button>
          <button
            onClick={() => onNavigate('canvas')}
            className="w-full flex items-center gap-3 px-4 py-2 rounded-xl text-sm font-['Outfit'] text-muted-foreground hover:text-foreground hover:bg-black/4 transition-all cursor-pointer"
          >
            <Layers size={16} /> Public Canvas
          </button>
          {onLogout && (
            <button
              type="button"
              onClick={() => onLogout()}
              className="w-full flex items-center gap-3 px-4 py-2 rounded-xl text-sm font-['Outfit'] font-semibold text-red-600 hover:bg-red-500/10 transition-all cursor-pointer"
            >
              <LogOut size={16} /> Sign Out
            </button>
          )}
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 ml-60 min-h-screen">
        <header className="sticky top-0 z-30 flex items-center justify-between px-8 py-4 border-b border-black/5 bg-[rgba(244,246,251,0.95)] backdrop-blur-xl">
          <div className="flex items-center gap-4">
            <button
              onClick={() => onNavigate('canvas')}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-black/8 hover:bg-black/5 text-muted-foreground hover:text-foreground text-xs font-['Outfit'] font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} /> Back to Canvas
            </button>
            <div className="w-px h-6 bg-black/10" />
            <div>
              <h1 className="font-['Outfit'] font-black text-2xl text-foreground capitalize">
                {activePage === 'overview' && 'Admin Control Panel'}
                {activePage === 'users' && 'User Accounts Management'}
                {activePage === 'advertisers' && 'Registered Advertisers'}
                {activePage === 'campaigns' && 'Campaigns & Ad Inventory'}
                {activePage === 'ads' && 'Ad Creatives & Media Assets'}
                {activePage === 'locations' && 'Metro Locations & Canvases'}
                {activePage === 'payments' && 'Payments & Settlement Log'}
                {activePage === 'pricing' && 'Pricing Tiers Configuration'}
                {activePage === 'analytics' && 'Platform Analytics'}
                {activePage === 'audit' && 'System Audit Logs'}
                {activePage === 'settings' && 'System Settings & Infrastructure'}
              </h1>
              <p className="text-sm text-muted-foreground font-['Inter']">
                Live operational metrics connected directly to Supabase PostgreSQL & Cloudflare R2.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => fetchStats(false)}
              title="Refresh Real-time Data"
              className="p-2 rounded-xl bg-black/5 hover:bg-black/8 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              onClick={() => onNavigate('admin-mod')}
              className="px-3.5 py-1.5 rounded-xl bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-amber-700 text-xs font-['Outfit'] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Shield size={14} /> Moderation Queue ({stats.pendingReviews})
            </button>
            <button
              onClick={() => onNavigate('admin-canvas')}
              className="px-3.5 py-1.5 rounded-xl bg-[#6C5FE6]/10 hover:bg-[#6C5FE6]/20 text-[#6C5FE6] text-xs font-['Outfit'] font-semibold cursor-pointer"
            >
              Manage Slots →
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={() => onLogout()}
                className="px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-['Outfit'] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut size={13} /> Sign Out
              </button>
            )}
          </div>
        </header>

        <div className="p-8">
          {loading ? (
            <div className="flex items-center justify-center py-24 text-muted-foreground gap-2">
              <Loader2 className="animate-spin" size={20} />
              <span className="text-sm font-['Outfit']">Syncing database state...</span>
            </div>
          ) : (
            <>
              {/* VIEW: OVERVIEW */}
              {activePage === 'overview' && (
                <>
                  {stats.pendingVerificationCount > 0 && (
                    <div className="mb-6 rounded-2xl border border-amber-400/40 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Clock size={18} className="text-amber-600 shrink-0" />
                        <div className="text-xs sm:text-sm font-['Outfit'] text-amber-950">
                          <strong>{stats.pendingVerificationCount} Razorpay payment{stats.pendingVerificationCount > 1 ? 's' : ''}</strong> pending gateway settlement sync before ad activation.
                        </div>
                      </div>
                      <button
                        onClick={() => setActivePage('payments')}
                        className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-['Outfit'] font-bold cursor-pointer shrink-0"
                      >
                        Review Payments →
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                    {metrics.map((m) => (
                      <div key={m.label} className="rounded-2xl border border-black/5 bg-[#F0F2F9] p-5">
                        <div className="flex items-center justify-between mb-3">
                          <m.icon size={16} style={{ color: m.color }} />
                          <MoreHorizontal size={14} className="text-muted-foreground" />
                        </div>
                        <div className="text-2xl font-['Outfit'] font-black text-foreground">
                          {m.value}
                        </div>
                        <div className="text-xs text-muted-foreground font-['JetBrains_Mono'] mt-0.5">
                          {m.label}
                        </div>
                        <div className="text-xs mt-1.5 font-['Inter']" style={{ color: m.color }}>
                          {m.change}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-6 mb-6">
                    {/* Geographic overview */}
                    <div className="col-span-2 rounded-2xl border border-black/5 bg-[#F0F2F9] p-6">
                      <div className="flex items-center justify-between mb-5">
                        <h3 className="font-['Outfit'] font-bold text-lg text-foreground">
                          Live Performance by City
                        </h3>
                        <button
                          onClick={() => setActivePage('locations')}
                          className="text-xs text-[#6C5FE6] font-['Outfit'] font-semibold hover:underline flex items-center gap-1"
                        >
                          View all cities <ArrowRight size={12} />
                        </button>
                      </div>
                      {stats.cityPerformance.length === 0 ? (
                        <div className="py-8 text-center text-sm text-muted-foreground">
                          No city bookings recorded yet.
                        </div>
                      ) : (
                        stats.cityPerformance.map((c) => (
                          <div
                            key={c.city}
                            className="flex items-center gap-4 py-2.5 border-b border-black/4 last:border-0"
                          >
                            <div className="w-28 font-['Outfit'] font-semibold text-sm text-foreground">
                              {c.city}
                            </div>
                            <div className="flex-1 h-2 rounded-full bg-black/5 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#6C5FE6] to-[#00A882]"
                                style={{ width: `${Math.max(0, c.occ)}%` }}
                              />
                            </div>
                            <div className="text-xs font-['JetBrains_Mono'] text-muted-foreground w-14">
                              {c.occ}% occ
                            </div>
                            <div className="text-xs font-['JetBrains_Mono'] text-[#00A882] w-24 text-right">
                              {c.rev}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Action required */}
                    <div className="rounded-2xl border border-black/5 bg-[#F0F2F9] p-6">
                      <h3 className="font-['Outfit'] font-bold text-lg text-foreground mb-5">
                        Action Required
                      </h3>
                      {[
                        {
                          label: 'Ads Pending Review',
                          count: stats.pendingReviews,
                          color: stats.pendingReviews > 0 ? '#F59E0B' : '#00A882',
                          action: () => onNavigate('admin-mod'),
                        },
                        {
                          label: 'Failed Payments',
                          count: stats.failedPayments,
                          color: stats.failedPayments === 0 ? '#00A882' : '#E03E4D',
                          action: () => setActivePage('payments'),
                        },
                        {
                          label: 'Expiring This Week',
                          count: stats.expiringThisWeek,
                          color: stats.expiringThisWeek === 0 ? '#00A882' : '#EC4899',
                          action: () => setActivePage('campaigns'),
                        },
                      ].map((a) => (
                        <button
                          key={a.label}
                          onClick={a.action}
                          className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-black/4 transition-all mb-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-2 h-2 rounded-full" style={{ background: a.color }} />
                            <span className="text-sm font-['Outfit'] text-foreground">{a.label}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className="font-['Outfit'] font-black text-sm"
                              style={{ color: a.color }}
                            >
                              {a.count}
                            </span>
                            <ChevronRight size={12} className="text-muted-foreground" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* VIEW: USERS & ADVERTISERS */}
              {(activePage === 'users' || activePage === 'advertisers') && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between gap-4">
                    <div className="relative flex-1 max-w-md">
                      <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by email, name, company..."
                        className="w-full bg-[#FAFBFF] border border-black/8 rounded-xl pl-10 pr-4 py-2.5 text-sm font-['Outfit'] focus:outline-none focus:border-[#6C5FE6]"
                      />
                    </div>
                    <div className="text-xs font-['JetBrains_Mono'] text-muted-foreground">
                      Showing {filteredUsers.length} {activePage === 'advertisers' ? 'advertisers' : 'accounts'}
                    </div>
                  </div>

                  {userNotice && (
                    <div
                      className={`rounded-xl px-4 py-3 text-xs font-['Outfit'] font-semibold border ${
                        userNotice.type === 'success'
                          ? 'bg-[#00A882]/10 border-[#00A882]/25 text-[#007A5E]'
                          : 'bg-red-500/10 border-red-500/20 text-red-600'
                      }`}
                    >
                      {userNotice.text}
                    </div>
                  )}

                  <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-black/5 bg-black/2 text-xs font-['JetBrains_Mono'] text-muted-foreground uppercase">
                          <th className="py-3.5 px-6">User / Email</th>
                          <th className="py-3.5 px-6">Company / Brand</th>
                          <th className="py-3.5 px-6">Role</th>
                          <th className="py-3.5 px-6">Joined</th>
                          <th className="py-3.5 px-6">Status</th>
                          <th className="py-3.5 px-6 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5 text-sm font-['Outfit']">
                        {filteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-muted-foreground">
                              No accounts found matching your query.
                            </td>
                          </tr>
                        ) : (
                          filteredUsers.map((u) => {
                            const isAdminRow = u.role === 'super-admin' || u.role === 'admin' || isOwnerEmail(u.email)
                            const isBanned = u.status === 'suspended' || u.status === 'deactivated'
                            return (
                            <tr key={u.id} className="hover:bg-black/2 transition-colors">
                              <td className="py-4 px-6">
                                <div className="font-semibold text-foreground">
                                  {u.firstName || u.lastName
                                    ? `${u.firstName} ${u.lastName}`.trim()
                                    : isAdminRow
                                      ? 'Platform Admin'
                                      : 'Advertiser User'}
                                </div>
                                <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">{u.email}</div>
                              </td>
                              <td className="py-4 px-6 text-foreground font-medium">
                                {isAdminRow ? (
                                  <span className="text-xs font-['JetBrains_Mono'] text-[#6C5FE6]">
                                    PixelWord Administration
                                  </span>
                                ) : (
                                  u.company || 'Direct Advertiser'
                                )}
                              </td>
                              <td className="py-4 px-6">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold font-['Outfit'] ${
                                  u.role === 'super-admin'
                                    ? 'bg-[#E03E4D]/15 text-[#E03E4D]'
                                    : u.role === 'admin'
                                    ? 'bg-[#6C5FE6]/15 text-[#6C5FE6]'
                                    : 'bg-[#00A882]/15 text-[#00A882]'
                                }`}>
                                  {u.role}
                                </span>
                              </td>
                              <td className="py-4 px-6 text-xs text-muted-foreground font-['JetBrains_Mono']">
                                {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : 'Recent'}
                              </td>
                              <td className="py-4 px-6">
                                {isBanned ? (
                                  <span className="inline-flex items-center gap-1 text-xs text-red-600 font-semibold">
                                    <Ban size={13} /> Banned
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 text-xs text-[#00A882] font-semibold">
                                    <CheckCircle2 size={13} /> Active
                                  </span>
                                )}
                              </td>
                              <td className="py-4 px-6 text-right">
                                <div className="inline-flex items-center gap-1.5 justify-end">
                                  <button
                                    type="button"
                                    onClick={() => void handleViewUserDetails(u)}
                                    disabled={loadingUserId === u.id}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#6C5FE6]/10 hover:bg-[#6C5FE6]/20 text-[#6C5FE6] text-xs font-semibold cursor-pointer disabled:opacity-50"
                                    title="View user details"
                                  >
                                    {loadingUserId === u.id ? <Loader2 size={12} className="animate-spin" /> : <Eye size={12} />} View
                                  </button>
                                  {!isAdminRow && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleToggleBanUser(u)}
                                        disabled={actingUserId === u.id}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                                          isBanned
                                            ? 'bg-[#00A882]/10 hover:bg-[#00A882]/20 text-[#00A882]'
                                            : 'bg-amber-500/12 hover:bg-amber-500/20 text-amber-700'
                                        }`}
                                        title={isBanned ? 'Unban user' : 'Ban user'}
                                      >
                                        <Ban size={12} /> {isBanned ? 'Unban' : 'Ban'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteUser(u)}
                                        disabled={actingUserId === u.id}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                        title="Delete user"
                                      >
                                        <Trash2 size={12} /> Delete
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* VIEW: CAMPAIGNS & ADS */}
              {(activePage === 'campaigns' || activePage === 'ads') && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between gap-4">
                    <div className="relative flex-1 max-w-md">
                      <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search campaign name, brand, city..."
                        className="w-full bg-[#FAFBFF] border border-black/8 rounded-xl pl-10 pr-4 py-2.5 text-sm font-['Outfit'] focus:outline-none focus:border-[#6C5FE6]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      {['all', 'published', 'expired', 'draft'].map((s) => (
                        <button
                          key={s}
                          onClick={() => setStatusFilter(s)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-['Outfit'] font-semibold capitalize cursor-pointer transition-all ${
                            statusFilter === s ? 'bg-[#6C5FE6] text-white' : 'bg-black/5 text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-black/5 bg-black/2 text-xs font-['JetBrains_Mono'] text-muted-foreground uppercase">
                          <th className="py-3.5 px-6">Campaign / Creative</th>
                          <th className="py-3.5 px-6">Brand Name</th>
                          <th className="py-3.5 px-6">City</th>
                          <th className="py-3.5 px-6">Format & Dimensions</th>
                          <th className="py-3.5 px-6">Status</th>
                          <th className="py-3.5 px-6 text-right">Settlement</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5 text-sm font-['Outfit']">
                        {filteredCampaigns.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-muted-foreground">
                              No campaigns recorded in this view.
                            </td>
                          </tr>
                        ) : (
                          filteredCampaigns.map((c) => {
                            const sizeCls = classifySlotByDimensions(c.width, c.height)
                            const sizeLabel = `${sizeCls.label} (${c.width}×${c.height})`
                            const timer = c.status === 'published' && c.endsAt ? formatRemainingTime(c.endsAt, nowMs) : null
                            return (
                              <tr key={c.id} className="hover:bg-black/2 transition-colors">
                                <td className="py-4 px-6">
                                  <div className="flex items-center gap-3">
                                    {c.creativeUrl ? (
                                      <img
                                        src={c.creativeUrl}
                                        alt={c.name}
                                        className="w-10 h-10 rounded-lg object-cover border border-black/10 bg-black/5"
                                      />
                                    ) : (
                                      <div className="w-10 h-10 rounded-lg bg-[#6C5FE6]/10 border border-[#6C5FE6]/20 flex items-center justify-center text-[#6C5FE6]">
                                        <FileImage size={18} />
                                      </div>
                                    )}
                                    <div>
                                      <div className="font-semibold text-foreground">{c.name}</div>
                                      <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                                        ID #{c.id}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-4 px-6 text-foreground font-medium">
                                  {c.brandName || '—'}
                                </td>
                                <td className="py-4 px-6 text-muted-foreground font-medium">
                                  {c.city}
                                </td>
                                <td className="py-4 px-6">
                                  <span className="text-xs font-semibold text-foreground px-2 py-0.5 rounded-md bg-black/5 font-['JetBrains_Mono']">
                                    {sizeLabel}
                                  </span>
                                </td>
                                <td className="py-4 px-6">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold font-['Outfit'] ${
                                    c.status === 'published'
                                      ? 'bg-[#00A882]/15 text-[#00A882]'
                                      : c.status === 'draft'
                                      ? 'bg-[#F59E0B]/15 text-amber-700'
                                      : 'bg-[#E03E4D]/15 text-[#E03E4D]'
                                  }`}>
                                    {c.status}
                                  </span>
                                  {timer && (
                                    <div className="mt-1 flex items-center gap-1 text-[11px] font-['JetBrains_Mono'] text-[#6C5FE6]">
                                      <Clock size={10} /> {timer.shortLabel}
                                    </div>
                                  )}
                                </td>
                                <td className="py-4 px-6 text-right font-['JetBrains_Mono'] font-bold text-foreground">
                                  ₹{(c.totalAmount || 0).toLocaleString('en-IN')}
                                </td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* VIEW: LOCATIONS */}
              {activePage === 'locations' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-4 gap-4">
                    {indianCities.map((city) => (
                      <div key={city.name} className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-5 hover:border-black/10 transition-all">
                        <div className="flex items-center justify-between mb-3">
                          <div className="font-['Outfit'] font-black text-lg text-foreground">{city.name}</div>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-[#00A882]/10 text-[#00A882] font-semibold">
                            Live Canvas
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground font-['Inter'] mb-4">{city.state}</div>
                        <div className="space-y-2 mb-4 text-xs font-['Outfit']">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Total Grid Slots:</span>
                            <span className="font-bold text-foreground">{city.total} spaces</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Current Occupancy:</span>
                            <span className="font-bold text-[#6C5FE6]">{city.occ}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Daily Tier Rate:</span>
                            <span className="font-bold text-[#00A882]">{city.price}/day</span>
                          </div>
                        </div>
                        <button
                          onClick={() => onNavigate('admin-canvas')}
                          className="w-full py-2 rounded-xl bg-black/5 hover:bg-black/10 text-xs font-['Outfit'] font-semibold text-foreground transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          Manage Canvas Slots <ArrowRight size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* VIEW: PAYMENTS & REVENUE */}
              {activePage === 'payments' && (
                <div className="space-y-6">
                  {/* Revenue Summary Cards */}
                  {(() => {
                    const grossRevenue = payments
                      .filter((p) => p.status === 'completed' || p.status === 'success')
                      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
                    const totalRefunds = payments
                      .filter((p) => p.status === 'refunded')
                      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
                    const netRevenue = grossRevenue - totalRefunds

                    return (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-5">
                          <div className="text-xs font-['JetBrains_Mono'] uppercase tracking-wider text-muted-foreground mb-1">
                            Total Gross Revenue
                          </div>
                          <div className="text-2xl font-black font-['Outfit'] text-foreground">
                            ₹{grossRevenue.toLocaleString('en-IN')}
                          </div>
                          <div className="text-xs text-[#00A882] font-['Outfit'] font-semibold mt-1">
                            Collected via Razorpay
                          </div>
                        </div>

                        <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-5">
                          <div className="text-xs font-['JetBrains_Mono'] uppercase tracking-wider text-muted-foreground mb-1">
                            Total Refunds Processed
                          </div>
                          <div className="text-2xl font-black font-['Outfit'] text-red-500">
                            ₹{totalRefunds.toLocaleString('en-IN')}
                          </div>
                          <div className="text-xs text-muted-foreground font-['Outfit'] mt-1">
                            Returned upon user dispute/report
                          </div>
                        </div>

                        <div className="rounded-2xl border border-[#6C5FE6]/20 bg-[#6C5FE6]/5 p-5">
                          <div className="text-xs font-['JetBrains_Mono'] uppercase tracking-wider text-[#6C5FE6] font-bold mb-1">
                            Net Platform Revenue
                          </div>
                          <div className="text-2xl font-black font-['Outfit'] text-[#6C5FE6]">
                            ₹{netRevenue.toLocaleString('en-IN')}
                          </div>
                          <div className="text-xs text-muted-foreground font-['Outfit'] mt-1">
                            Realized creator / platform income
                          </div>
                        </div>
                      </div>
                    )
                  })()}

                  {verifyNotice && (
                    <div
                      className={`p-3.5 rounded-xl text-xs font-['Outfit'] font-semibold border ${
                        verifyNotice.type === 'success'
                          ? 'bg-green-50 text-green-800 border-green-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                      }`}
                    >
                      {verifyNotice.text}
                    </div>
                  )}

                  <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-black/5 bg-black/2 text-xs font-['JetBrains_Mono'] text-muted-foreground uppercase">
                          <th className="py-3.5 px-6">Campaign / User</th>
                          <th className="py-3.5 px-6">Gateway / UTR Ref</th>
                          <th className="py-3.5 px-6">Invoice #</th>
                          <th className="py-3.5 px-6">Amount</th>
                          <th className="py-3.5 px-6">Status</th>
                          <th className="py-3.5 px-6">Date</th>
                          <th className="py-3.5 px-6 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5 text-sm font-['Outfit']">
                        {payments.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-12 text-center text-muted-foreground">
                              No payment transactions recorded yet.
                            </td>
                          </tr>
                        ) : (
                          payments.map((p) => (
                            <tr key={p.id} className="hover:bg-black/2 transition-colors">
                              <td className="py-4 px-6">
                                <div className="font-semibold text-foreground">{p.campaignName || 'Ad Booking'}</div>
                                <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                                  {p.userEmail || 'Advertiser'}
                                </div>
                              </td>
                              <td className="py-4 px-6 text-xs text-foreground font-['JetBrains_Mono'] font-semibold">
                                {p.utr || p.upiId}
                              </td>
                              <td className="py-4 px-6 font-['JetBrains_Mono'] text-xs font-bold text-[#6C5FE6]">
                                {p.invoiceNumber}
                              </td>
                              <td className="py-4 px-6 font-['JetBrains_Mono'] font-bold text-foreground">
                                ₹{p.amount.toLocaleString('en-IN')}
                              </td>
                              <td className="py-4 px-6">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold font-['Outfit'] ${
                                    p.status === 'completed' || p.status === 'success'
                                      ? 'bg-[#00A882]/15 text-[#00A882]'
                                      : p.status === 'pending'
                                        ? 'bg-amber-100 text-amber-800'
                                        : p.status === 'refunded'
                                          ? 'bg-slate-200 text-slate-700'
                                          : 'bg-[#E03E4D]/15 text-[#E03E4D]'
                                  }`}
                                >
                                  {p.status === 'pending' ? 'pending settlement' : p.status}
                                </span>
                              </td>
                              <td className="py-4 px-6 text-xs text-muted-foreground font-['JetBrains_Mono']">
                                {p.createdAt ? new Date(p.createdAt).toLocaleDateString('en-IN') : 'Recent'}
                              </td>
                              <td className="py-4 px-6 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  {p.status === 'pending' ? (
                                    <>
                                      <button
                                        onClick={() => handleVerifyPayment(p, 'approve')}
                                        disabled={verifyingId === p.id || deletingPaymentId === p.id}
                                        className="px-3 py-1 bg-[#00A882] hover:bg-[#009472] text-white rounded-lg text-xs font-semibold font-['Outfit'] transition-colors cursor-pointer disabled:opacity-50"
                                      >
                                        {verifyingId === p.id ? 'Processing...' : 'Verify & Activate'}
                                      </button>
                                      <button
                                        onClick={() => handleVerifyPayment(p, 'reject')}
                                        disabled={verifyingId === p.id || deletingPaymentId === p.id}
                                        className="px-3 py-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-xs font-semibold font-['Outfit'] transition-colors cursor-pointer disabled:opacity-50"
                                      >
                                        Reject
                                      </button>
                                    </>
                                  ) : p.status === 'completed' || p.status === 'success' ? (
                                    <button
                                      onClick={() => {
                                        setSelectedPaymentForRefund(p)
                                        setRefundReason('')
                                        setRefundMessage(null)
                                      }}
                                      disabled={deletingPaymentId === p.id}
                                      className="px-3 py-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-xs font-semibold font-['Outfit'] transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      Process Refund
                                    </button>
                                  ) : p.status === 'refunded' ? (
                                    <span className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                                      Refunded
                                    </span>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">—</span>
                                  )}
                                  <button
                                    onClick={() => handleDeletePayment(p)}
                                    disabled={deletingPaymentId === p.id || verifyingId === p.id}
                                    title="Remove payment record"
                                    className="p-1.5 rounded-lg border border-black/8 text-muted-foreground hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Refund Modal */}
                  {selectedPaymentForRefund && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                      <div className="bg-card w-full max-w-md rounded-2xl border border-black/10 shadow-2xl p-6">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="font-['Outfit'] font-bold text-lg text-foreground">
                            Process Payment Refund
                          </h3>
                          <button
                            onClick={() => setSelectedPaymentForRefund(null)}
                            className="p-1 text-muted-foreground hover:text-foreground rounded-lg"
                          >
                            <X size={18} />
                          </button>
                        </div>

                        <div className="space-y-4">
                          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                            Refunding will set payment status to <strong>refunded</strong>, unpublish any associated active campaign back to draft, release its slot, and notify the advertiser.
                          </div>

                          <div className="space-y-2 text-xs font-['Outfit']">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Invoice #:</span>
                              <span className="font-bold text-foreground">{selectedPaymentForRefund.invoiceNumber}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Gateway Ref:</span>
                              <span className="font-mono text-foreground">{selectedPaymentForRefund.upiId}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Refund Amount:</span>
                              <span className="font-bold text-lg text-red-600">₹{selectedPaymentForRefund.amount.toLocaleString('en-IN')}</span>
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-foreground mb-1 font-['Outfit']">
                              Reason for Refund
                            </label>
                            <textarea
                              value={refundReason}
                              onChange={(e) => setRefundReason(e.target.value)}
                              placeholder="e.g. User reported creative alignment issue, customer request, etc."
                              rows={3}
                              className="w-full text-xs p-3 rounded-xl border border-black/10 focus:border-[#6C5FE6] focus:outline-none bg-background resize-none"
                            />
                          </div>

                          {refundMessage && (
                            <div className={`p-3 rounded-xl text-xs font-['Outfit'] font-semibold ${
                              refundMessage.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
                            }`}>
                              {refundMessage.text}
                            </div>
                          )}

                          <div className="flex justify-end gap-3 pt-2">
                            <button
                              onClick={() => setSelectedPaymentForRefund(null)}
                              disabled={isRefunding}
                              className="px-4 py-2 rounded-xl text-xs font-semibold border border-black/10 hover:bg-black/5"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={handleProcessRefund}
                              disabled={isRefunding}
                              className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {isRefunding ? 'Processing...' : 'Confirm & Process Refund'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* VIEW: PRICING */}
              {activePage === 'pricing' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-6 mb-6">
                    <h3 className="font-['Outfit'] font-black text-xl text-foreground mb-2">
                      Active Campaign Ad Dimensions & Pricing
                    </h3>
                    <p className="text-sm text-muted-foreground font-['Inter'] mb-6">
                      PixelWord standardized advertising formats. All other custom billboard formats are strictly restricted to ensure clean grid alignment across all canvas displays.
                    </p>

                    <div className="grid grid-cols-3 gap-6">
                      {[
                        {
                          title: 'Small Ad',
                          dims: '100 × 100 px',
                          rate: '₹50 / day',
                          gst: '₹9 GST (18%)',
                          total: '₹59 / day total',
                          use: 'Best for brand icons, app logos, and startup badges.',
                          color: '#6C5FE6',
                        },
                        {
                          title: 'Medium Ad',
                          dims: '200 × 200 px',
                          rate: '₹150 / day',
                          gst: '₹27 GST (18%)',
                          total: '₹177 / day total',
                          use: 'Square post banner with high visual contrast and clickability.',
                          color: '#00A882',
                        },
                        {
                          title: 'Large Ad',
                          dims: '400 × 200 px',
                          rate: '₹300 / day',
                          gst: '₹54 GST (18%)',
                          total: '₹354 / day total',
                          use: 'Wide premium landscape billboard banner dominating canvas view.',
                          color: '#EC4899',
                        },
                      ].map((tier) => (
                        <div key={tier.title} className="rounded-2xl border border-black/8 bg-white p-6 shadow-sm">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-['Outfit'] font-bold text-foreground">{tier.title}</span>
                            <span className="text-xs font-['JetBrains_Mono'] px-2 py-0.5 rounded bg-black/5 text-muted-foreground">
                              {tier.dims}
                            </span>
                          </div>
                          <div className="text-3xl font-['Outfit'] font-black mb-1" style={{ color: tier.color }}>
                            {tier.rate}
                          </div>
                          <div className="text-xs text-muted-foreground font-['JetBrains_Mono'] mb-4">
                            + {tier.gst} · {tier.total}
                          </div>
                          <p className="text-xs text-muted-foreground font-['Inter'] leading-relaxed">
                            {tier.use}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* VIEW: ANALYTICS */}
              {activePage === 'analytics' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-5">
                      <div className="text-xs font-['JetBrains_Mono'] text-muted-foreground mb-1">Canvas Impressions</div>
                      <div className="text-2xl font-['Outfit'] font-black text-foreground">
                        {stats.totalImpressions.toLocaleString('en-IN')}
                      </div>
                      <div className="text-xs text-[#00A882] mt-1 font-['Inter']">Real-time tracked views</div>
                    </div>
                    <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-5">
                      <div className="text-xs font-['JetBrains_Mono'] text-muted-foreground mb-1">Interactions &amp; Clicks</div>
                      <div className="text-2xl font-['Outfit'] font-black text-foreground">
                        {stats.totalClicks.toLocaleString('en-IN')}
                      </div>
                      <div className="text-xs text-[#6C5FE6] mt-1 font-['Inter']">Tracked tile &amp; CTA clicks</div>
                    </div>
                    <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-5">
                      <div className="text-xs font-['JetBrains_Mono'] text-muted-foreground mb-1">Average CTR</div>
                      <div className="text-2xl font-['Outfit'] font-black text-[#00A882]">
                        {stats.avgCtr}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1 font-['Inter']">Calculated from live events</div>
                    </div>
                    <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-5">
                      <div className="text-xs font-['JetBrains_Mono'] text-muted-foreground mb-1">Settled Gross</div>
                      <div className="text-2xl font-['Outfit'] font-black text-[#EC4899]">
                        {stats.monthlyRevenue}
                      </div>
                      <div className="text-xs text-[#00A882] mt-1 font-['Inter']">Verified UPI Settlements</div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-6">
                    <h3 className="font-['Outfit'] font-bold text-base text-foreground mb-4">
                      Real-Time Performance by Campaign
                    </h3>
                    {campaigns.length === 0 ? (
                      <div className="py-8 text-center text-xs text-muted-foreground">
                        No campaign analytics recorded yet.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {campaigns.map((c) => {
                          const imps = c.impressions || 0
                          const clks = c.clicks || 0
                          const ctr = imps > 0 ? ((clks / imps) * 100).toFixed(1) : '0.0'
                          return (
                            <div
                              key={c.id}
                              className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-white border border-black/5 text-xs font-['JetBrains_Mono']"
                            >
                              <div>
                                <div className="font-['Outfit'] font-bold text-sm text-foreground">{c.name}</div>
                                <div className="text-muted-foreground">{c.city} · {c.status}</div>
                              </div>
                              <div className="flex items-center gap-6">
                                <div>
                                  <span className="text-[10px] text-muted-foreground block">Views</span>
                                  <span className="font-bold text-foreground">{imps.toLocaleString('en-IN')}</span>
                                </div>
                                <div>
                                  <span className="text-[10px] text-muted-foreground block">Clicks</span>
                                  <span className="font-bold text-[#6C5FE6]">{clks.toLocaleString('en-IN')}</span>
                                </div>
                                <div>
                                  <span className="text-[10px] text-muted-foreground block">CTR</span>
                                  <span className="font-bold text-[#00A882]">{ctr}%</span>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* VIEW: AUDIT LOGS */}
              {activePage === 'audit' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="font-['Outfit'] font-bold text-lg text-foreground">
                          Essential Platform Audit Trail
                        </h3>
                        <p className="text-xs text-muted-foreground font-['Inter'] mt-0.5">
                          Showing critical payment settlements, moderation decisions, account actions, and campaign lifecycle events (excludes noisy ad view/click telemetry).
                        </p>
                      </div>
                      <span className="text-[11px] font-['JetBrains_Mono'] px-2.5 py-1 rounded-full bg-[#6C5FE6]/10 text-[#6C5FE6] font-bold">
                        {auditLogs.length} Essential Events
                      </span>
                    </div>
                    {auditLogs.length === 0 ? (
                      <div className="py-8 text-center text-xs text-muted-foreground">
                        No essential audit events recorded yet. Payment settlements, moderation decisions, and admin actions appear here automatically.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {auditLogs.map((item) => {
                          const labelMap: Record<string, string> = {
                            'payment.verified': 'Payment Verified & Settled',
                            'payment.rejected': 'Payment Verification Rejected',
                            'payment.refunded': 'Refund Processed',
                            'payment.deleted': 'Payment Record Deleted',
                            'moderation.approved': 'Campaign Approved Live',
                            'moderation.rejected': 'Campaign Moderation Rejected',
                            'moderation.flagged': 'Campaign Flagged for Review',
                            'moderation.taken_down': 'Campaign Taken Down',
                            'user.banned': 'User Account Suspended',
                            'user.unbanned': 'User Account Reactivated',
                            'user.deleted': 'User Account Deleted',
                            'campaign.deleted': 'Campaign Deleted',
                            'campaign.expired_notified': 'Campaign Expired & Slot Released',
                            'auth.password_changed': 'Account Password Changed',
                          }
                          const readableTitle = labelMap[item.action] || item.action
                          const isWarning =
                            item.status !== 'success' ||
                            item.action.includes('rejected') ||
                            item.action.includes('banned') ||
                            item.action.includes('deleted') ||
                            item.action.includes('taken_down') ||
                            item.action.includes('refunded')
                          return (
                            <div
                              key={item.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-white border border-black/5"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-['Outfit'] font-bold text-sm text-foreground">
                                    {readableTitle}
                                  </span>
                                  <span className="text-[10px] font-['JetBrains_Mono'] px-2 py-0.5 rounded bg-black/5 text-muted-foreground">
                                    {item.action}
                                  </span>
                                </div>
                                <div className="text-xs text-muted-foreground font-['JetBrains_Mono'] mt-0.5">
                                  {item.actorEmail} · {item.resourceType} #{item.resourceId}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`text-[11px] font-['JetBrains_Mono'] px-2.5 py-0.5 rounded-full font-semibold ${
                                    isWarning
                                      ? 'bg-amber-500/12 text-amber-700'
                                      : 'bg-[#00A882]/12 text-[#007A5E]'
                                  }`}
                                >
                                  {item.status}
                                </span>
                                <span className="text-xs font-['JetBrains_Mono'] text-muted-foreground">
                                  {new Date(item.createdAt).toLocaleString('en-IN')}
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* VIEW: SETTINGS */}
              {activePage === 'settings' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-black/5 bg-[#FAFBFF] p-6">
                    <h3 className="font-['Outfit'] font-bold text-lg text-foreground mb-4">
                      Super-Admin & Infrastructure Configuration
                    </h3>
                    <div className="space-y-4 text-sm font-['Outfit']">
                      <div className="flex items-center justify-between py-3 border-b border-black/5">
                        <div>
                          <div className="font-semibold text-foreground">Authorized Super-Admins</div>
                          <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">{ADMIN_EMAILS.join(' · ')}</div>
                        </div>
                        <Badge color="purple">Owner & Super-Admin</Badge>
                      </div>

                      <div className="flex items-center justify-between py-3 border-b border-black/5">
                        <div>
                          <div className="font-semibold text-foreground">Cloudflare R2 Object Storage</div>
                          <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                            Direct serverless banner uploads to S3 bucket (pixelworld-media)
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#00A882] flex items-center gap-1">
                          <CheckCircle2 size={13} /> Active
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-3 border-b border-black/5">
                        <div>
                          <div className="font-semibold text-foreground">Transactional Email Provider</div>
                          <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                            Resend REST API (Order confirmations, 18% GST Invoices, Password resets)
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#00A882] flex items-center gap-1">
                          <CheckCircle2 size={13} /> Active
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-3 border-b border-black/5">
                        <div>
                          <div className="font-semibold text-foreground">Database Engine</div>
                          <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                            Supabase PostgreSQL (AWS ap-south-1 Mumbai)
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#00A882] flex items-center gap-1">
                          <CheckCircle2 size={13} /> Connected
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-3">
                        <div>
                          <div className="font-semibold text-foreground">Payment Engine</div>
                          <div className="text-xs text-muted-foreground font-['JetBrains_Mono']">
                            Razorpay Live Payment Gateway (Dynamic UPI QR, Intent, Cards &amp; NetBanking + Webhooks)
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#00A882] flex items-center gap-1">
                          <CheckCircle2 size={13} /> Active
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* User Details Modal */}
      {selectedUserDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-black/10 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-black/6 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-['Outfit'] font-black text-xl text-foreground">
                    {`${selectedUserDetail.user.firstName} ${selectedUserDetail.user.lastName}`.trim() ||
                      selectedUserDetail.user.email}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-['Outfit'] ${
                      selectedUserDetail.user.status === 'suspended'
                        ? 'bg-red-500/12 text-red-600'
                        : 'bg-[#00A882]/15 text-[#00A882]'
                    }`}
                  >
                    {selectedUserDetail.user.status === 'suspended' ? 'Banned' : 'Active'}
                  </span>
                </div>
                <div className="text-xs font-['JetBrains_Mono'] text-muted-foreground mt-1">
                  ID #{selectedUserDetail.user.id} · {selectedUserDetail.user.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserDetail(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-black/5 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs font-['Outfit']">
              <div className="rounded-xl border border-black/6 bg-[#FAFBFF] p-3.5 space-y-1.5">
                <div className="text-muted-foreground font-['JetBrains_Mono'] uppercase text-[10px]">
                  Account Details
                </div>
                <div><strong>Phone:</strong> {selectedUserDetail.user.phone || 'Not provided'}</div>
                <div><strong>Company:</strong> {selectedUserDetail.user.company || 'Direct Advertiser'}</div>
                <div><strong>Account Type:</strong> {selectedUserDetail.user.accountType || 'advertiser'}</div>
                <div>
                  <strong>Joined:</strong>{' '}
                  {selectedUserDetail.user.createdAt
                    ? new Date(selectedUserDetail.user.createdAt).toLocaleString('en-IN')
                    : '—'}
                </div>
              </div>

              <div className="rounded-xl border border-black/6 bg-[#FAFBFF] p-3.5 space-y-1.5">
                <div className="text-muted-foreground font-['JetBrains_Mono'] uppercase text-[10px]">
                  Activity Summary
                </div>
                <div><strong>Role:</strong> {selectedUserDetail.user.role}</div>
                <div><strong>Total Campaigns:</strong> {selectedUserDetail.campaigns.length}</div>
                <div><strong>Payment Records:</strong> {selectedUserDetail.payments.length}</div>
                <div>
                  <strong>Total Settled Spend:</strong>{' '}
                  <span className="font-['JetBrains_Mono'] font-bold text-[#00A882]">
                    ₹{selectedUserDetail.user.totalSpent.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-['JetBrains_Mono'] uppercase text-muted-foreground mb-2">
                User Campaigns ({selectedUserDetail.campaigns.length})
              </div>
              {selectedUserDetail.campaigns.length === 0 ? (
                <div className="text-xs text-muted-foreground bg-[#FAFBFF] rounded-xl p-3 border border-black/5">
                  No campaigns created by this user.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {selectedUserDetail.campaigns.map((camp) => (
                    <div
                      key={camp.id}
                      className="flex items-center justify-between text-xs bg-[#FAFBFF] border border-black/6 rounded-xl px-3.5 py-2"
                    >
                      <div>
                        <span className="font-semibold text-foreground">{camp.name}</span>{' '}
                        <span className="font-['JetBrains_Mono'] text-muted-foreground">
                          (#{camp.id} · {camp.width}×{camp.height})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {camp.status === 'published' && camp.endsAt && (
                          <span className="font-['JetBrains_Mono'] text-[#6C5FE6]">
                            {formatRemainingTime(camp.endsAt, nowMs).shortLabel}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-black/5 font-semibold">
                          {camp.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="text-xs font-['JetBrains_Mono'] uppercase text-muted-foreground mb-2">
                Payments ({selectedUserDetail.payments.length})
              </div>
              {selectedUserDetail.payments.length === 0 ? (
                <div className="text-xs text-muted-foreground bg-[#FAFBFF] rounded-xl p-3 border border-black/5">
                  No payments recorded for this user.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {selectedUserDetail.payments.map((pay) => (
                    <div
                      key={pay.id}
                      className="flex items-center justify-between text-xs bg-[#FAFBFF] border border-black/6 rounded-xl px-3.5 py-2 font-['JetBrains_Mono']"
                    >
                      <span>
                        {pay.campaignName} ({pay.city}) · {pay.utr || pay.paymentId}
                      </span>
                      <span className="font-bold text-foreground">
                        ₹{pay.amount.toLocaleString('en-IN')} ({pay.status})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedUserDetail.user.role !== 'super-admin' &&
              selectedUserDetail.user.role !== 'admin' &&
              !isOwnerEmail(selectedUserDetail.user.email) && (
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/6">
                  <button
                    type="button"
                    disabled={actingUserId === selectedUserDetail.user.id}
                    onClick={() => void handleToggleBanUser(selectedUserDetail.user)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-['Outfit'] font-bold cursor-pointer disabled:opacity-50 ${
                      selectedUserDetail.user.status === 'suspended'
                        ? 'bg-[#00A882] text-white hover:bg-[#009472]'
                        : 'bg-amber-500 text-white hover:bg-amber-600'
                    }`}
                  >
                    <Ban size={13} />
                    {selectedUserDetail.user.status === 'suspended' ? 'Unban User' : 'Ban User'}
                  </button>
                  <button
                    type="button"
                    disabled={actingUserId === selectedUserDetail.user.id}
                    onClick={() => void handleDeleteUser(selectedUserDetail.user)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-['Outfit'] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 size={13} /> Delete User
                  </button>
                </div>
              )}
          </div>
        </div>
      )}
    </div>
  )
}
