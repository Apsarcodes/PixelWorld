import React, { useEffect, useState, useCallback } from 'react'
import { isOwnerEmail } from '@/constants/auth'
import { previewAuthorizationHeaders } from '@/lib/session'
import { downloadGstInvoicePdf, printGstInvoicePdf } from '@/lib/invoice-pdf'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart2,
  Bell,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileImage,
  FileText,
  Grid3X3,
  Globe,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Megaphone,
  MousePointer,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Target,
  Trash2,
  User,
  UserCircle,
  Wallet,
  X,
} from 'lucide-react'
import type { Screen, StoredCampaign, AppUser } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn, Badge } from '@/components/common/UIComponents'
import { CreativeImage } from '@/components/common/CreativeImage'
import { formatRemainingTime } from '@/lib/campaigns/timer'

export function DashboardScreen({
  onNavigate,
  campaigns,
  onOpenCampaign,
  onCampaignDeleted,
  user,
  onLogout,
  onUserUpdated,
}: {
  onNavigate: (s: Screen) => void
  campaigns: StoredCampaign[]
  onOpenCampaign: (campaign: StoredCampaign) => void
  onCampaignDeleted?: (id: string | number) => void
  user?: AppUser | null
  onLogout?: () => void
  onUserUpdated?: (user: AppUser) => void
}) {
  const [activePage, setActivePage] = useState('overview')

  useEffect(() => {
    if (typeof window === 'undefined') return
    const pathMatch = window.location.pathname.match(/^\/dashboard\/([a-z0-9-]+)$/i)
    const pathTab = pathMatch?.[1]?.toLowerCase()
    const tab =
      pathTab ||
      new URLSearchParams(window.location.search).get('tab') ||
      sessionStorage.getItem('pixelworld_user_tab')
    if (tab) setActivePage(tab)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    sessionStorage.setItem('pixelworld_user_tab', activePage)
    try {
      if (window.location.pathname === '/dashboard' || window.location.pathname.startsWith('/dashboard/')) {
        const target = activePage === 'overview' ? '/dashboard' : `/dashboard/${encodeURIComponent(activePage)}`
        if (window.location.pathname !== target || window.location.search) {
          window.history.replaceState(window.history.state, '', target)
        }
      }
    } catch {}
  }, [activePage])
  const [campaignSearch, setCampaignSearch] = useState('')
  const [campaignFilter, setCampaignFilter] = useState<'all' | 'published' | 'expired' | 'draft'>('all')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | number | null>(null)
  const [deletingId, setDeletingId] = useState<string | number | null>(null)
  const [deleteError, setDeleteError] = useState('')

  // Profile Form State
  const [firstName, setFirstName] = useState(user?.firstName || '')
  const [lastName, setLastName] = useState(user?.lastName || '')
  const [company, setCompany] = useState(user?.company || '')
  const [phone, setPhone] = useState(user?.phone || '')
  const [profileSaved, setProfileSaved] = useState(false)
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')

  useEffect(() => {
    if (!user) return
    setFirstName(user.firstName || '')
    setLastName(user.lastName || '')
    setCompany(user.company || '')
    setPhone(user.phone || '')
  }, [user])

  // Settings State
  const [notifyOrder, setNotifyOrder] = useState(true)
  const [notifyExpiry, setNotifyExpiry] = useState(true)
  const [notifyWeekly, setNotifyWeekly] = useState(false)

  // Real-time Analytics, Payments, Invoices & Notifications
  const [analyticsTotals, setAnalyticsTotals] = useState({ impressions: 0, clicks: 0, ctr: '0.0' })
  const [byCampaign, setByCampaign] = useState<
    Record<string, { impressions: number; clicks: number; ctr: number }>
  >({})
  const [recentEvents, setRecentEvents] = useState<
    Array<{
      id: string | number
      type: 'impression' | 'click'
      campaignId: string
      city: string
      cta: string
      createdAt: string
    }>
  >([])
  const [realPayments, setRealPayments] = useState<
    Array<{
      id: string | number
      paymentId: string
      utr: string
      amount: number
      status: string
      verificationStatus: string
      campaignName: string
      createdAt: string
    }>
  >([])
  const [invoices, setInvoices] = useState<
    Array<{
      id: string
      campaignId?: string
      paymentId?: string
      campaign: string
      date: string
      subtotal: string
      gst: string
      amount: string
      totalNumeric?: number
      status: string
      gstin?: string
      utr?: string
      orderId?: string
      city?: string
      durationDays?: number
      dimensions?: string
    }>
  >([])
  const [selectedInvoice, setSelectedInvoice] = useState<{
    id: string
    campaignId?: string
    paymentId?: string
    campaign: string
    date: string
    subtotal: string
    gst: string
    amount: string
    totalNumeric?: number
    status: string
    gstin?: string
    utr?: string
    orderId?: string
    city?: string
    durationDays?: number
    dimensions?: string
  } | null>(null)
  const [downloadingPdfKey, setDownloadingPdfKey] = useState<string | null>(null)
  const [isRefreshingAnalytics, setIsRefreshingAnalytics] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('')

  const [notifications, setNotifications] = useState<
    Array<{
      id: string | number
      title: string
      message: string
      time: string
      read: boolean
    }>
  >([])

  const fetchRealtimeAnalytics = useCallback(async (silent = false) => {
    if (!silent) setIsRefreshingAnalytics(true)
    try {
      const res = await fetch('/api/analytics', {
        credentials: 'include',
        cache: 'no-store',
        headers: previewAuthorizationHeaders(),
      })
      if (!res.ok) return
      const data = await res.json()
      if (data?.totals) setAnalyticsTotals(data.totals)
      if (data?.byCampaign) setByCampaign(data.byCampaign)
      if (Array.isArray(data?.recentEvents)) setRecentEvents(data.recentEvents)
      if (Array.isArray(data?.payments)) setRealPayments(data.payments)
      if (Array.isArray(data?.invoices)) setInvoices(data.invoices)
      if (Array.isArray(data?.notifications)) setNotifications(data.notifications)
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour12: false }))
    } catch {
      // Keep last known metrics
    } finally {
      if (!silent) setIsRefreshingAnalytics(false)
    }
  }, [])

  useEffect(() => {
    fetchRealtimeAnalytics(false)
    const timer = setInterval(() => {
      fetchRealtimeAnalytics(true)
    }, 10000)
    return () => clearInterval(timer)
  }, [fetchRealtimeAnalytics])

  const sidebarItems = [
    { id: 'overview', icon: LayoutDashboard, label: 'Overview' },
    { id: 'campaigns', icon: Megaphone, label: 'My Campaigns', badge: campaigns.length ? String(campaigns.length) : undefined },
    { id: 'spaces', icon: Grid3X3, label: 'My Ad Spaces' },
    { id: 'creatives', icon: FileImage, label: 'Creative Assets' },
    { id: 'analytics', icon: BarChart2, label: 'Analytics' },
    { id: 'payments', icon: Wallet, label: 'Invoices & Billing' },
    { id: 'notifications', icon: Bell, label: 'Notifications', badge: notifications.filter((n) => !n.read).length ? String(notifications.filter((n) => !n.read).length) : undefined },
    { id: 'profile', icon: UserCircle, label: 'Business Profile' },
    { id: 'settings', icon: Settings, label: 'Settings' },
  ]

  const filteredCampaigns = campaigns.filter((c) => {
    const matchesSearch =
      (c.name || '').toLowerCase().includes(campaignSearch.toLowerCase()) ||
      (c.brandName || '').toLowerCase().includes(campaignSearch.toLowerCase())
    if (campaignFilter === 'published') return matchesSearch && c.status === 'published'
    if (campaignFilter === 'expired') return matchesSearch && c.status === 'expired'
    if (campaignFilter === 'draft') return matchesSearch && c.status === 'draft'
    return matchesSearch
  })

  const publishedCount = campaigns.filter((c) => c.status === 'published').length
  const expiredCount = campaigns.filter((c) => c.status === 'expired').length
  const draftCount = campaigns.filter((c) => c.status === 'draft').length
  const totalImpressions = analyticsTotals.impressions
  const totalClicks = analyticsTotals.clicks

  const findInvoiceForCampaign = (c: StoredCampaign) => {
    return (
      invoices.find((inv) => inv.campaignId && String(inv.campaignId) === String(c.id)) ||
      invoices.find(
        (inv) =>
          c.name &&
          inv.campaign &&
          inv.campaign.trim().toLowerCase() === c.name.trim().toLowerCase(),
      ) ||
      null
    )
  }

  const handleDownloadInvoicePdf = async (opts: {
    key: string
    invoice?: (typeof invoices)[number] | null
    campaign?: StoredCampaign
  }) => {
    setDownloadingPdfKey(opts.key)
    try {
      const inv = opts.invoice
      const camp = opts.campaign
      await downloadGstInvoicePdf({
        invoiceNumber: inv?.id,
        campaignId: inv?.campaignId || camp?.id,
        paymentId: inv?.paymentId,
        fallbackInvoice: inv
          ? {
              invoiceNumber: inv.id,
              orderId: inv.orderId,
              issueDate: inv.date,
              status: inv.status,
              customerName:
                company || `${firstName} ${lastName}`.trim() || user?.email || 'Advertiser',
              customerEmail: user?.email || '',
              customerGstin: inv.gstin || undefined,
              campaignName: inv.campaign,
              city: inv.city || undefined,
              dimensions: inv.dimensions || undefined,
              durationDays: inv.durationDays,
              utr: inv.utr || undefined,
              subtotalDisplay: inv.subtotal,
              gstDisplay: inv.gst,
              totalDisplay: inv.amount,
              totalNumeric: inv.totalNumeric,
            }
          : undefined,
      })
    } finally {
      setDownloadingPdfKey(null)
    }
  }

  const handleDeleteCampaign = async (campaign: StoredCampaign) => {
    if (deletingId) return
    setDeleteError('')
    setDeletingId(campaign.id)
    try {
      const res = await fetch(`/api/campaigns?id=${encodeURIComponent(String(campaign.id))}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: previewAuthorizationHeaders(),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete campaign.')
      }
      setConfirmDeleteId(null)
      onCampaignDeleted?.(campaign.id)
      void fetchRealtimeAnalytics(true)
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete campaign.')
    } finally {
      setDeletingId(null)
    }
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileError('')
    setProfileSaving(true)
    try {
      const res = await fetch('/api/app-auth/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...previewAuthorizationHeaders(),
        },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          company: company.trim(),
          phone: phone.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save profile.')
      }
      if (data.user && onUserUpdated) {
        onUserUpdated(data.user)
      }
      setProfileSaved(true)
      setTimeout(() => setProfileSaved(false), 3000)
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile details.')
    } finally {
      setProfileSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6FB] flex">
      {/* Sidebar */}
      <aside className="w-60 bg-white border-r border-black/6 flex flex-col fixed top-0 bottom-0 left-0 z-40">
        <div className="p-6 border-b border-black/6">
          <PwLogo size="sm" />
        </div>
        <nav className="flex-1 p-3 overflow-y-auto">
          {sidebarItems.map(({ id, icon: Icon, label, badge }) => (
            <button
              key={id}
              onClick={() => setActivePage(id)}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl mb-0.5 text-sm font-['Outfit'] font-medium transition-all cursor-pointer ${
                activePage === id
                  ? 'bg-[#6C5FE6]/15 text-[#6C5FE6] font-bold'
                  : 'text-muted-foreground hover:text-foreground hover:bg-black/4'
              }`}
            >
              <Icon size={16} />
              <span className="flex-1 text-left">{label}</span>
              {badge && (
                <span className="text-[10px] bg-[#6C5FE6] text-white px-1.5 py-0.5 rounded-full font-['JetBrains_Mono']">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-black/6">
          <button
            onClick={() => onNavigate('canvas')}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-['Outfit'] text-muted-foreground hover:text-foreground hover:bg-black/4 transition-all cursor-pointer"
          >
            <Grid3X3 size={16} /> Live Canvas
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 ml-60 min-h-screen">
        <header className="sticky top-0 z-30 flex items-center justify-between px-8 py-4 border-b border-black/6 bg-[rgba(244,246,251,0.95)] backdrop-blur-xl">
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
                {activePage === 'overview' && 'Dashboard Overview'}
                {activePage === 'campaigns' && 'My Ad Campaigns'}
                {activePage === 'spaces' && 'My Booked Ad Spaces'}
                {activePage === 'creatives' && 'Creative Assets Gallery'}
                {activePage === 'analytics' && 'Campaign Analytics'}
                {activePage === 'payments' && 'Tax Invoices & Billing'}
                {activePage === 'notifications' && 'Notifications'}
                {activePage === 'profile' && 'Business Profile Settings'}
                {activePage === 'settings' && 'Account Settings'}
              </h1>
              <p className="text-xs text-muted-foreground font-['Inter'] mt-0.5">
                {user ? `Logged in as ${user.email}` : 'Advertiser Portal'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => fetchRealtimeAnalytics(false)}
              title="Refresh real-time analytics"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-black/8 bg-white hover:bg-black/4 text-xs font-['JetBrains_Mono'] text-muted-foreground cursor-pointer"
            >
              <RefreshCw size={12} className={isRefreshingAnalytics ? 'animate-spin text-[#6C5FE6]' : 'text-[#00A882]'} />
              <span className="hidden sm:inline">{lastSyncedAt ? `Synced ${lastSyncedAt}` : 'Live Sync'}</span>
            </button>
            {(user?.role === 'admin' || isOwnerEmail(user?.email)) && (
              <button
                onClick={() => onNavigate('admin')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#6C5FE6]/10 hover:bg-[#6C5FE6]/20 text-[#6C5FE6] text-xs font-['Outfit'] font-bold transition-all cursor-pointer"
              >
                <Shield size={14} /> Owner Admin Panel
              </button>
            )}
            <PrimaryBtn small onClick={() => onNavigate('canvas')}>
              + Book New Space
            </PrimaryBtn>
          </div>
        </header>

        <div className="p-8">
          {/* TAB 1: OVERVIEW */}
          {activePage === 'overview' && (
            <div className="space-y-8">
              {/* Metric Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Active Campaigns', value: publishedCount.toString(), icon: Megaphone, color: '#6C5FE6' },
                  { label: 'Pending Drafts', value: draftCount.toString(), icon: Clock, color: '#F59E0B' },
                  { label: 'Total Impressions', value: totalImpressions.toLocaleString(), icon: Eye, color: '#00A882' },
                  { label: 'CTA Clicks', value: totalClicks.toLocaleString(), icon: MousePointer, color: '#EC4899' },
                ].map((m) => (
                  <div key={m.label} className="rounded-2xl border border-black/6 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                      <m.icon size={18} style={{ color: m.color }} />
                      <span className="text-xs font-['Outfit'] font-semibold" style={{ color: m.color }}>Live</span>
                    </div>
                    <div className="text-3xl font-['Outfit'] font-black text-foreground">{m.value}</div>
                    <div className="text-xs text-muted-foreground font-['Outfit'] mt-1">{m.label}</div>
                  </div>
                ))}
              </div>

              {/* Recent Campaigns Section */}
              <div className="rounded-2xl border border-black/6 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h3 className="font-['Outfit'] font-bold text-lg text-foreground">Recent Campaigns</h3>
                    <p className="text-xs text-muted-foreground font-['Inter']">Manage your published ads and drafts</p>
                  </div>
                  <button
                    onClick={() => setActivePage('campaigns')}
                    className="text-xs font-['Outfit'] font-bold text-[#6C5FE6] hover:underline cursor-pointer"
                  >
                    View All →
                  </button>
                </div>

                {campaigns.length === 0 ? (
                  <div className="py-12 text-center rounded-xl border border-dashed border-black/10 bg-[#FAFBFD]">
                    <Megaphone className="w-10 h-10 mx-auto text-muted-foreground/30 mb-3" />
                    <div className="font-['Outfit'] font-bold text-foreground text-sm">No campaigns created yet</div>
                    <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                      Choose an available slot on the digital canvas, upload your image creative, and launch your ad in 2 minutes.
                    </p>
                    <button
                      onClick={() => onNavigate('canvas')}
                      className="mt-4 px-4 py-2 rounded-xl bg-[#6C5FE6] text-white text-xs font-['Outfit'] font-bold hover:bg-[#584bd4] transition-all cursor-pointer"
                    >
                      Book Ad Space Now →
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {campaigns.slice(0, 3).map((c) => {
                      const campInvoice = findInvoiceForCampaign(c)
                      return (
                      <div
                        key={c.id}
                        onClick={() => onOpenCampaign(c)}
                        className="rounded-xl border border-black/6 p-4 hover:border-[#6C5FE6]/40 hover:shadow-md transition-all cursor-pointer bg-card flex flex-col justify-between"
                      >
                        <div className="aspect-video bg-[#EDF0F8] rounded-lg overflow-hidden relative mb-3">
                          <CreativeImage campaign={c} sizes="280px" />
                        </div>
                        <div>
                          <div className="font-['Outfit'] font-bold text-sm text-foreground truncate">{c.name}</div>
                          <div className="text-xs text-muted-foreground font-['Inter'] mt-0.5">{c.brandName} · {c.city || 'Chennai'}</div>
                        </div>
                        <div className="flex items-center justify-between mt-3 pt-2 border-t border-black/4 gap-2">
                          <Badge
                            color={
                              c.status === 'published'
                                ? 'teal'
                                : c.status === 'expired'
                                  ? 'red'
                                  : 'purple'
                            }
                          >
                            {c.status}
                          </Badge>
                          <div className="flex items-center gap-1.5">
                            {(campInvoice || c.status === 'published' || c.status === 'expired') && (
                              <>
                                {campInvoice && (
                                  <button
                                    type="button"
                                    title="View GST Invoice"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setSelectedInvoice(campInvoice)
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-black/10 hover:bg-black/5 text-[11px] font-['Outfit'] font-semibold text-foreground cursor-pointer"
                                  >
                                    <Receipt size={11} /> Invoice
                                  </button>
                                )}
                                <button
                                  type="button"
                                  title="Download PDF Invoice"
                                  disabled={downloadingPdfKey === `card-${c.id}`}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    void handleDownloadInvoicePdf({
                                      key: `card-${c.id}`,
                                      invoice: campInvoice,
                                      campaign: c,
                                    })
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#00A882]/12 hover:bg-[#00A882]/22 text-[11px] font-['Outfit'] font-bold text-[#007A5E] cursor-pointer disabled:opacity-50"
                                >
                                  {downloadingPdfKey === `card-${c.id}` ? (
                                    <Loader2 size={11} className="animate-spin" />
                                  ) : (
                                    <Download size={11} />
                                  )}
                                  PDF
                                </button>
                              </>
                            )}
                            {confirmDeleteId === c.id ? (
                              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  disabled={deletingId === c.id}
                                  onClick={() => void handleDeleteCampaign(c)}
                                  className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-['Outfit'] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  {deletingId === c.id ? 'Deleting...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-0.5 rounded bg-black/5 text-muted-foreground text-[11px] font-['Outfit'] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                title="Delete ad"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setConfirmDeleteId(c.id)
                                }}
                                className="p-1 rounded-lg text-muted-foreground hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                            <span className="text-xs text-[#6C5FE6] font-['Outfit'] font-bold">
                              {c.status === 'expired' ? 'Renew →' : 'Open →'}
                            </span>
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

          {/* TAB 2: CAMPAIGNS */}
          {activePage === 'campaigns' && (
            <div className="space-y-6">
              {deleteError && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 text-xs font-['Outfit'] font-semibold flex items-center gap-2">
                  <AlertTriangle size={14} /> {deleteError}
                </div>
              )}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  {(['all', 'published', 'expired', 'draft'] as const).map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setCampaignFilter(filter)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-['Outfit'] font-bold capitalize transition-all cursor-pointer ${
                        campaignFilter === filter
                          ? 'bg-[#6C5FE6] text-white shadow-xs'
                          : 'bg-white border border-black/6 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {filter === 'all'
                        ? `All (${campaigns.length})`
                        : filter === 'published'
                          ? `Live (${publishedCount})`
                          : filter === 'expired'
                            ? `Expired (${expiredCount})`
                            : `Drafts (${draftCount})`}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={campaignSearch}
                    onChange={(e) => setCampaignSearch(e.target.value)}
                    placeholder="Search campaigns..."
                    className="bg-white border border-black/8 rounded-xl pl-9 pr-4 py-2 text-xs font-['Outfit'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6] w-64 shadow-xs"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-black/6 bg-white overflow-hidden shadow-xs">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-black/6 bg-[#FAFBFD]">
                      {['Creative', 'Campaign Name', 'Target City', 'Size', 'Status', 'Dates', 'Actions'].map((h) => (
                        <th key={h} className="text-left px-6 py-3.5 text-xs font-['JetBrains_Mono'] text-muted-foreground uppercase tracking-wider">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCampaigns.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-6 py-12 text-center text-muted-foreground text-xs font-['Outfit']">
                          No campaigns match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredCampaigns.map((c) => {
                        const campInvoice = findInvoiceForCampaign(c)
                        return (
                        <tr key={c.id} className="border-b border-black/4 hover:bg-black/2 transition-colors">
                          <td className="px-6 py-3">
                            <div className="w-12 h-10 rounded-lg overflow-hidden bg-[#EDF0F8] relative">
                              <CreativeImage campaign={c} sizes="48px" />
                            </div>
                          </td>
                          <td className="px-6 py-3">
                            <div className="font-['Outfit'] font-bold text-sm text-foreground">{c.name}</div>
                            <div className="text-xs text-muted-foreground">{c.brandName}</div>
                          </td>
                          <td className="px-6 py-3 font-['Outfit'] text-xs font-semibold text-foreground">
                            {c.city || 'Chennai'}
                          </td>
                          <td className="px-6 py-3 font-['JetBrains_Mono'] text-xs text-muted-foreground">
                            {c.width} × {c.height} px
                          </td>
                          <td className="px-6 py-3">
                            <Badge
                              color={
                                c.status === 'published'
                                  ? 'teal'
                                  : c.status === 'expired'
                                    ? 'red'
                                    : 'purple'
                              }
                            >
                              {c.status}
                            </Badge>
                          </td>
                          <td className="px-6 py-3 text-xs font-['JetBrains_Mono'] text-muted-foreground">
                            <div>
                              {c.startsAt ? new Date(c.startsAt).toLocaleDateString('en-IN') : 'Now'} → {c.endsAt ? new Date(c.endsAt).toLocaleDateString('en-IN') : '1D'}
                            </div>
                            {c.status === 'published' && c.endsAt && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#00A882]">
                                <Clock size={11} /> {formatRemainingTime(c.endsAt).label}
                              </div>
                            )}
                            {c.status === 'expired' && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-red-500">
                                <Clock size={11} /> Expired
                              </div>
                            )}
                          </td>
                          <td className="px-6 py-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                onClick={() => onOpenCampaign(c)}
                                className="px-3 py-1 rounded-lg bg-[#6C5FE6]/10 text-[#6C5FE6] text-xs font-['Outfit'] font-bold hover:bg-[#6C5FE6]/20 cursor-pointer"
                              >
                                {c.status === 'expired' ? 'Renew Ad' : 'Edit / Preview'}
                              </button>
                              {(campInvoice || c.status === 'published' || c.status === 'expired') && (
                                <>
                                  {campInvoice && (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedInvoice(campInvoice)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/10 hover:bg-black/5 text-foreground text-xs font-['Outfit'] font-semibold cursor-pointer"
                                    >
                                      <Receipt size={12} /> Invoice
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={downloadingPdfKey === `camp-${c.id}`}
                                    onClick={() =>
                                      void handleDownloadInvoicePdf({
                                        key: `camp-${c.id}`,
                                        invoice: campInvoice,
                                        campaign: c,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#00A882]/12 hover:bg-[#00A882]/22 text-[#007A5E] text-xs font-['Outfit'] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {downloadingPdfKey === `camp-${c.id}` ? (
                                      <Loader2 size={12} className="animate-spin" />
                                    ) : (
                                      <Download size={12} />
                                    )}
                                    PDF
                                  </button>
                                </>
                              )}
                              {confirmDeleteId === c.id ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={deletingId === c.id}
                                    onClick={() => void handleDeleteCampaign(c)}
                                    className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-['Outfit'] font-bold hover:bg-red-700 cursor-pointer disabled:opacity-50"
                                  >
                                    {deletingId === c.id ? 'Deleting...' : 'Confirm Delete'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded-lg bg-black/5 text-muted-foreground text-xs font-['Outfit'] font-semibold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(c.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/10 text-red-600 text-xs font-['Outfit'] font-bold hover:bg-red-500/20 cursor-pointer"
                                >
                                  <Trash2 size={12} /> Delete
                                </button>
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

          {/* TAB 3: MY AD SPACES */}
          {activePage === 'spaces' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-['Outfit'] font-bold text-lg text-foreground">Active Canvas Slots</h2>
                <p className="text-xs text-muted-foreground font-['Inter']">Your booked billboard coordinates across India</p>
              </div>

              {campaigns.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-black/10 bg-white p-12 text-center shadow-xs">
                  <Grid3X3 className="w-10 h-10 mx-auto text-muted-foreground/30 mb-3" />
                  <div className="font-['Outfit'] font-bold text-foreground text-sm">No ad spaces booked yet</div>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                    Visit the live digital canvas, choose your coordinates, and secure your ad placement.
                  </p>
                  <button
                    onClick={() => onNavigate('canvas')}
                    className="mt-4 px-4 py-2 rounded-xl bg-[#6C5FE6] text-white text-xs font-['Outfit'] font-bold hover:bg-[#584bd4] transition-all cursor-pointer"
                  >
                    Go to Canvas →
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {campaigns.map((c) => (
                    <div key={c.id} className="rounded-2xl border border-black/6 bg-white p-5 shadow-xs space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="font-['Outfit'] font-bold text-sm text-foreground">{c.city || 'Chennai'} Canvas</span>
                        <Badge
                          color={
                            c.status === 'published'
                              ? 'teal'
                              : c.status === 'expired'
                                ? 'red'
                                : 'purple'
                          }
                        >
                          {c.status}
                        </Badge>
                      </div>
                      <div className="aspect-video bg-[#EDF0F8] rounded-xl overflow-hidden relative">
                        <CreativeImage campaign={c} sizes="320px" />
                      </div>
                      <div className="space-y-1.5 text-xs font-['JetBrains_Mono']">
                        <div className="flex justify-between text-muted-foreground">
                          <span>Dimensions:</span>
                          <span className="font-bold text-foreground">{c.width} × {c.height} px</span>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>Status:</span>
                          <span
                            className={`font-bold ${
                              c.status === 'published'
                                ? 'text-[#00A882]'
                                : c.status === 'expired'
                                  ? 'text-red-500'
                                  : 'text-amber-500'
                            }`}
                          >
                            {c.status === 'published'
                              ? 'Broadcasting Live'
                              : c.status === 'expired'
                                ? 'Campaign Ended'
                                : 'Pending Payment'}
                          </span>
                        </div>
                        {c.status === 'published' && c.endsAt && (
                          <div className="flex justify-between text-muted-foreground">
                            <span>Time Remaining:</span>
                            <span className="text-[#6C5FE6] font-bold">{formatRemainingTime(c.endsAt).label}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => (c.status === 'expired' ? onOpenCampaign(c) : onNavigate('canvas'))}
                          className="flex-1 py-2 rounded-xl border border-black/8 hover:bg-black/3 text-xs font-['Outfit'] font-bold text-foreground transition-all cursor-pointer"
                        >
                          {c.status === 'expired' ? 'Renew Slot →' : 'View Slot →'}
                        </button>
                        {confirmDeleteId === c.id ? (
                          <button
                            type="button"
                            disabled={deletingId === c.id}
                            onClick={() => void handleDeleteCampaign(c)}
                            className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-['Outfit'] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === c.id ? '...' : 'Confirm'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(c.id)}
                            title="Delete ad & release slot"
                            className="p-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 transition-all cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: CREATIVE ASSETS GALLERY */}
          {activePage === 'creatives' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-['Outfit'] font-bold text-lg text-foreground">Creative Assets Gallery</h2>
                <p className="text-xs text-muted-foreground font-['Inter']">All your uploaded banners stored securely on Cloudflare R2</p>
              </div>

              {campaigns.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-black/10 bg-white p-12 text-center shadow-xs">
                  <FileImage className="w-10 h-10 mx-auto text-muted-foreground/30 mb-3" />
                  <div className="font-['Outfit'] font-bold text-foreground text-sm">No creative banners uploaded yet</div>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                    Upload your high-res banners during campaign creation to see them here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
                  {campaigns.map((c) => (
                    <div key={c.id} className="rounded-2xl border border-black/6 bg-white overflow-hidden shadow-xs group">
                      <div className="aspect-square bg-[#EDF0F8] relative">
                        <CreativeImage campaign={c} sizes="240px" />
                      </div>
                      <div className="p-4">
                        <div className="font-['Outfit'] font-bold text-xs text-foreground truncate">{c.name}</div>
                        <div className="text-[11px] text-muted-foreground font-['JetBrains_Mono'] mt-0.5">
                          {c.width} × {c.height} px
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ANALYTICS */}
          {activePage === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-black/6 bg-white p-5 shadow-xs">
                  <div className="text-xs font-['Outfit'] text-muted-foreground mb-1">Total Impressions</div>
                  <div className="text-3xl font-['Outfit'] font-black text-foreground">{totalImpressions.toLocaleString('en-IN')}</div>
                  <div className="text-xs text-[#00A882] font-['Outfit'] mt-1">Real-time tracked canvas views</div>
                </div>
                <div className="rounded-2xl border border-black/6 bg-white p-5 shadow-xs">
                  <div className="text-xs font-['Outfit'] text-muted-foreground mb-1">Total Ad Clicks</div>
                  <div className="text-3xl font-['Outfit'] font-black text-[#6C5FE6]">{totalClicks.toLocaleString('en-IN')}</div>
                  <div className="text-xs text-muted-foreground font-['Outfit'] mt-1">Tracked tile &amp; CTA interactions</div>
                </div>
                <div className="rounded-2xl border border-black/6 bg-white p-5 shadow-xs">
                  <div className="text-xs font-['Outfit'] text-muted-foreground mb-1">Avg. Click-Through Rate (CTR)</div>
                  <div className="text-3xl font-['Outfit'] font-black text-[#00A882]">{analyticsTotals.ctr}%</div>
                  <div className="text-xs text-muted-foreground font-['Outfit'] mt-1">Calculated from live events</div>
                </div>
              </div>

              <div className="rounded-2xl border border-black/6 bg-white p-6 shadow-xs">
                <h3 className="font-['Outfit'] font-bold text-lg text-foreground mb-4">Performance by Campaign</h3>
                {campaigns.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">No campaign data to analyze yet.</div>
                ) : (
                  <div className="space-y-3">
                    {campaigns.map((c) => {
                      const stats = byCampaign[String(c.id)] || { impressions: 0, clicks: 0, ctr: 0 }
                      return (
                        <div key={c.id} className="flex items-center justify-between p-3.5 rounded-xl border border-black/4 hover:bg-black/2 transition-colors">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-[#EDF0F8] overflow-hidden relative">
                              <CreativeImage campaign={c} sizes="32px" />
                            </div>
                            <div>
                              <div className="font-['Outfit'] font-bold text-sm text-foreground">{c.name}</div>
                              <div className="text-[11px] text-muted-foreground">{c.city || 'India'} · {c.width} × {c.height}px · {c.status}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-6 text-xs font-['JetBrains_Mono']">
                            <div>
                              <span className="text-muted-foreground block text-[10px]">Impressions</span>
                              <span className="font-bold text-foreground">{stats.impressions.toLocaleString('en-IN')}</span>
                            </div>
                            <div>
                              <span className="text-muted-foreground block text-[10px]">Clicks</span>
                              <span className="font-bold text-[#6C5FE6]">{stats.clicks.toLocaleString('en-IN')}</span>
                            </div>
                            <div>
                              <span className="text-muted-foreground block text-[10px]">CTR</span>
                              <span className="font-bold text-[#00A882]">{stats.ctr.toFixed(1)}%</span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-black/6 bg-white p-6 shadow-xs">
                <h3 className="font-['Outfit'] font-bold text-base text-foreground mb-3">Recent Live Activity Stream</h3>
                {recentEvents.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">
                    No live canvas impressions or CTA clicks recorded yet. Events appear automatically as visitors view and interact with your published ad.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {recentEvents.map((ev) => (
                      <div key={ev.id} className="flex items-center justify-between py-2 border-b border-black/4 last:border-0 text-xs font-['JetBrains_Mono']">
                        <div className="flex items-center gap-2.5">
                          <Badge color={ev.type === 'click' ? 'purple' : 'teal'}>{ev.type}</Badge>
                          <span className="text-foreground font-['Outfit'] font-semibold">{ev.cta}</span>
                          <span className="text-muted-foreground">on {ev.city} canvas</span>
                        </div>
                        <span className="text-muted-foreground">
                          {new Date(ev.createdAt).toLocaleTimeString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: INVOICES & BILLING */}
          {activePage === 'payments' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-['Outfit'] font-bold text-lg text-foreground">Payments &amp; GST Tax Invoices</h2>
                  <p className="text-xs text-muted-foreground font-['Inter'] mt-0.5">
                    Official 18% GST invoices are issued automatically upon Razorpay settlement
                  </p>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#00A882]/10 border border-[#00A882]/20 text-[#00A882] text-xs font-['Outfit'] font-semibold">
                  <CheckCircle2 size={14} /> Instant Razorpay Reconciliation
                </div>
              </div>

              {realPayments.length > 0 && (
                <div className="rounded-2xl border border-black/6 bg-white overflow-hidden shadow-xs">
                  <div className="px-6 py-4 border-b border-black/6 bg-[#FAFBFD] font-['Outfit'] font-bold text-sm text-foreground">
                    Payment Transactions
                  </div>
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-black/6 bg-[#FAFBFD]">
                        {['Payment ID', 'Campaign', 'Gateway / UTR Ref', 'Amount', 'Status', 'Date'].map((h) => (
                          <th key={h} className="text-left px-6 py-3 text-xs font-['JetBrains_Mono'] text-muted-foreground uppercase">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {realPayments.map((p) => (
                        <tr key={p.id} className="border-b border-black/4 last:border-0">
                          <td className="px-6 py-3.5 font-['JetBrains_Mono'] text-xs text-foreground">{p.paymentId}</td>
                          <td className="px-6 py-3.5 font-['Outfit'] text-sm font-semibold text-foreground">{p.campaignName}</td>
                          <td className="px-6 py-3.5 font-['JetBrains_Mono'] text-xs text-foreground">{p.utr || '—'}</td>
                          <td className="px-6 py-3.5 font-['Outfit'] text-sm font-bold text-[#6C5FE6]">₹{p.amount.toLocaleString('en-IN')}</td>
                          <td className="px-6 py-3.5">
                            <Badge
                              color={
                                p.status === 'success'
                                  ? 'teal'
                                  : p.status === 'failed'
                                    ? 'red'
                                    : 'amber'
                              }
                            >
                              {p.status === 'success'
                                ? 'Verified & Paid'
                                : p.status === 'failed'
                                  ? 'Not Verified / Failed'
                                  : p.status === 'refunded'
                                    ? 'Refunded'
                                    : 'Pending Settlement'}
                            </Badge>
                          </td>
                          <td className="px-6 py-3.5 font-['JetBrains_Mono'] text-xs text-muted-foreground">
                            {p.createdAt ? new Date(p.createdAt).toLocaleDateString('en-IN') : 'Recent'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="rounded-2xl border border-black/6 bg-white overflow-hidden shadow-xs">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-black/6 bg-[#FAFBFD]">
                      {['Invoice #', 'Campaign', 'Date', 'Base Price', 'GST (18%)', 'Total Paid', 'Status', 'Action'].map((h) => (
                        <th key={h} className="text-left px-6 py-3.5 text-xs font-['JetBrains_Mono'] text-muted-foreground uppercase tracking-wider">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-6 py-12 text-center text-xs text-muted-foreground font-['Outfit']">
                          No paid tax invoices generated yet. Invoices are issued automatically once payment is verified.
                        </td>
                      </tr>
                    ) : (
                      invoices.map((inv) => (
                        <tr key={inv.id} className="border-b border-black/4 hover:bg-black/2 transition-colors">
                          <td className="px-6 py-4 font-['JetBrains_Mono'] text-xs font-bold text-foreground">{inv.id}</td>
                          <td className="px-6 py-4 font-['Outfit'] text-sm font-semibold text-foreground">{inv.campaign}</td>
                          <td className="px-6 py-4 font-['JetBrains_Mono'] text-xs text-muted-foreground">{inv.date}</td>
                          <td className="px-6 py-4 font-['JetBrains_Mono'] text-xs text-foreground">{inv.subtotal}</td>
                          <td className="px-6 py-4 font-['JetBrains_Mono'] text-xs text-muted-foreground">{inv.gst}</td>
                          <td className="px-6 py-4 font-['Outfit'] text-sm font-bold text-[#6C5FE6]">{inv.amount}</td>
                          <td className="px-6 py-4">
                            <Badge color={inv.status === 'paid' ? 'teal' : 'amber'}>{inv.status}</Badge>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => setSelectedInvoice(inv)}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/8 hover:bg-black/5 text-xs font-['Outfit'] font-semibold text-foreground transition-all cursor-pointer"
                              >
                                <Eye size={12} /> View
                              </button>
                              <button
                                type="button"
                                disabled={downloadingPdfKey === `inv-${inv.id}`}
                                onClick={() =>
                                  void handleDownloadInvoicePdf({
                                    key: `inv-${inv.id}`,
                                    invoice: inv,
                                  })
                                }
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white text-xs font-['Outfit'] font-semibold transition-all cursor-pointer disabled:opacity-50"
                              >
                                {downloadingPdfKey === `inv-${inv.id}` ? (
                                  <Loader2 size={12} className="animate-spin" />
                                ) : (
                                  <Download size={12} />
                                )}
                                PDF
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 7: NOTIFICATIONS */}
          {activePage === 'notifications' && (
            <div className="space-y-4 max-w-3xl">
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-['Outfit'] font-bold text-lg text-foreground">Notifications & Alerts</h2>
                <button
                  onClick={() => setNotifications((n) => n.map((x) => ({ ...x, read: true })))}
                  className="text-xs text-[#6C5FE6] font-['Outfit'] font-bold hover:underline cursor-pointer"
                >
                  Mark all as read
                </button>
              </div>
              <div className="space-y-3">
                {notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={`p-5 rounded-2xl border transition-all ${
                      notif.read ? 'border-black/6 bg-white opacity-70' : 'border-[#6C5FE6]/30 bg-white shadow-xs'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-['Outfit'] font-bold text-sm text-foreground">{notif.title}</div>
                        <p className="text-xs text-muted-foreground font-['Inter'] mt-1">{notif.message}</p>
                      </div>
                      <span className="text-[11px] font-['JetBrains_Mono'] text-muted-foreground shrink-0 ml-4">
                        {notif.time}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 8: BUSINESS PROFILE */}
          {activePage === 'profile' && (
            <div className="max-w-2xl bg-white rounded-2xl border border-black/6 p-8 shadow-xs">
              <h2 className="font-['Outfit'] font-bold text-xl text-foreground mb-1">Business Profile</h2>
              <p className="text-xs text-muted-foreground font-['Inter'] mb-6">
                Update your business details for billing, GST invoices, and platform recognition.
              </p>

              {profileSaved && (
                <div className="mb-6 p-4 rounded-xl bg-[#00A882]/10 border border-[#00A882]/20 text-[#00A882] text-xs font-['Outfit'] font-bold flex items-center gap-2">
                  <CheckCircle2 size={16} /> Profile details saved successfully!
                </div>
              )}
              {profileError && (
                <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 text-xs font-['Outfit'] font-bold flex items-center gap-2">
                  <AlertTriangle size={16} /> {profileError}
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1">First Name</label>
                    <input
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Your First Name"
                      className="w-full bg-[#FAFBFD] border border-black/8 rounded-xl px-3.5 py-2 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1">Last Name</label>
                    <input
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Your Last Name"
                      className="w-full bg-[#FAFBFD] border border-black/8 rounded-xl px-3.5 py-2 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1">Email Address</label>
                  <input
                    value={user?.email || ''}
                    disabled
                    className="w-full bg-black/4 border border-black/8 rounded-xl px-3.5 py-2 text-sm font-['Outfit'] text-muted-foreground cursor-not-allowed"
                  />
                  <span className="text-[10px] text-muted-foreground font-['Inter'] mt-1 block">Account login email (cannot be modified)</span>
                </div>

                <div>
                  <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1">Company / Brand Name</label>
                  <input
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g. PixelWord Media"
                    className="w-full bg-[#FAFBFD] border border-black/8 rounded-xl px-3.5 py-2 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-['Outfit'] font-semibold text-muted-foreground mb-1">Phone Number</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full bg-[#FAFBFD] border border-black/8 rounded-xl px-3.5 py-2 text-sm font-['Outfit'] text-foreground focus:outline-none focus:border-[#6C5FE6]"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="px-4 py-2 rounded-xl bg-[#6C5FE6] text-white text-xs font-['Outfit'] font-bold hover:bg-[#5b4fd6] transition-all cursor-pointer shadow-sm disabled:opacity-60"
                  >
                    {profileSaving ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 9: SETTINGS */}
          {activePage === 'settings' && (
            <div className="max-w-2xl bg-white rounded-2xl border border-black/6 p-8 shadow-xs space-y-6">
              <div>
                <h2 className="font-['Outfit'] font-bold text-xl text-foreground mb-1">Account Settings</h2>
                <p className="text-xs text-muted-foreground font-['Inter']">Manage your notification preferences and platform security</p>
              </div>

              {/* Notification preferences */}
              <div className="space-y-4 pt-4 border-t border-black/6">
                <h3 className="font-['Outfit'] font-bold text-sm text-foreground">Email Notifications (via Resend)</h3>
                
                {[
                  {
                    label: 'Order Confirmation & GST Tax Invoices',
                    desc: 'Receive immediate email receipts with official invoice breakdown',
                    checked: notifyOrder,
                    toggle: () => setNotifyOrder(!notifyOrder),
                  },
                  {
                    label: 'Campaign Expiry Warnings',
                    desc: 'Get notified 48 hours before an ad slot expires on the canvas',
                    checked: notifyExpiry,
                    toggle: () => setNotifyExpiry(!notifyExpiry),
                  },
                  {
                    label: 'Weekly Performance Digest',
                    desc: 'Weekly summary of total impressions and CTA interactions',
                    checked: notifyWeekly,
                    toggle: () => setNotifyWeekly(!notifyWeekly),
                  },
                ].map((pref) => (
                  <div key={pref.label} className="flex items-center justify-between p-3.5 rounded-xl border border-black/4 bg-[#FAFBFD]">
                    <div>
                      <div className="font-['Outfit'] font-semibold text-sm text-foreground">{pref.label}</div>
                      <div className="text-xs text-muted-foreground font-['Inter']">{pref.desc}</div>
                    </div>
                    <button
                      onClick={pref.toggle}
                      className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                        pref.checked ? 'bg-[#6C5FE6]' : 'bg-black/15'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${
                          pref.checked ? 'left-6' : 'left-1'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>

              {/* Danger Zone */}
              <div className="pt-6 border-t border-red-100 space-y-3">
                <h3 className="font-['Outfit'] font-bold text-sm text-red-600">Session & Danger Zone</h3>
                <div className="flex items-center justify-between p-4 rounded-xl border border-red-200 bg-red-50/50">
                  <div>
                    <div className="font-['Outfit'] font-bold text-sm text-red-950">Sign Out of Session</div>
                    <div className="text-xs text-red-700 font-['Inter']">Terminates active session and clears local credentials</div>
                  </div>
                  <button
                    onClick={() => {
                      if (onLogout) {
                        onLogout()
                        return
                      }
                      fetch('/api/app-auth/logout', { method: 'POST' }).finally(() => {
                        if (typeof window !== 'undefined') {
                          window.localStorage.clear()
                          window.sessionStorage.clear()
                        }
                        onNavigate('login')
                      })
                    }}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-['Outfit'] font-bold transition-all cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Clean GST Tax Invoice Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="bg-white border border-black/10 rounded-3xl max-w-xl w-full p-6 sm:p-7 shadow-2xl space-y-5 relative max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedInvoice(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer print:hidden"
              aria-label="Close invoice"
            >
              <X size={18} />
            </button>

            <div className="flex items-start justify-between pr-6">
              <PwLogo size="sm" />
              <div className="text-right text-[11px] font-['Inter'] text-muted-foreground leading-snug">
                <div className="font-['Outfit'] font-bold text-[#1C1C24] text-xs">PixelWord</div>
                <div>India · https://pixelword.in</div>
                <div>founder@pixelword.in</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 rounded-xl overflow-hidden shadow-xs">
              <div className="sm:col-span-3 bg-[#6C5FE6] text-white px-5 py-4 flex flex-col justify-center">
                <div className="font-['Outfit'] font-black text-base sm:text-lg tracking-tight">
                  INVOICE #{selectedInvoice.id}
                </div>
                <div className="text-[10px] font-['JetBrains_Mono'] uppercase tracking-wider text-white/80 mt-0.5">
                  18% GST Tax Invoice · SAC 998361
                </div>
              </div>
              <div className="sm:col-span-2 bg-[#1C1C24] text-white px-4 py-3.5 text-[11px] flex flex-col justify-center gap-1">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-300">Order</span>
                  <span className="font-['JetBrains_Mono'] font-bold truncate">
                    {selectedInvoice.orderId || selectedInvoice.id}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-300">Date</span>
                  <span className="font-['JetBrains_Mono'] font-bold">{selectedInvoice.date}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-300">Status</span>
                  <span className="font-['Outfit'] font-extrabold text-[#34D399] uppercase">
                    {selectedInvoice.status}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-['Inter']">
              <div className="border-l-2 border-[#6C5FE6] pl-3 space-y-0.5">
                <div className="text-[10px] font-['JetBrains_Mono'] uppercase font-bold text-muted-foreground">Billed To</div>
                <div className="font-['Outfit'] font-bold text-foreground">
                  {company || `${firstName} ${lastName}`.trim() || user?.email || 'Advertiser'}
                </div>
                <div className="text-muted-foreground">{user?.email}</div>
                {selectedInvoice.gstin && (
                  <div className="font-['JetBrains_Mono'] font-bold text-foreground">
                    GSTIN: {selectedInvoice.gstin}
                  </div>
                )}
              </div>
              <div className="border-l-2 border-slate-200 pl-3 space-y-1">
                <div className="text-[10px] font-['JetBrains_Mono'] uppercase font-bold text-muted-foreground">Payment &amp; Placement</div>
                <div className="font-semibold text-foreground capitalize">
                  {selectedInvoice.city || 'India'} Canvas
                  {selectedInvoice.durationDays ? ` · ${selectedInvoice.durationDays} Days` : ''}
                </div>
                <div className="text-muted-foreground">Razorpay Checkout</div>
                {selectedInvoice.utr && (
                  <div className="font-['JetBrains_Mono'] text-[11px] font-semibold text-[#6C5FE6] truncate">
                    Ref: {selectedInvoice.utr}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl overflow-hidden border border-black/8">
              <div className="grid grid-cols-12 bg-[#1C1C24] text-white text-[11px] font-['Outfit'] font-bold px-4 py-2.5">
                <div className="col-span-6">Items</div>
                <div className="col-span-3">Duration</div>
                <div className="col-span-3 text-right">Subtotal</div>
              </div>
              <div className="grid grid-cols-12 bg-[#F4F6FB] px-4 py-3 text-xs items-start border-b border-black/5">
                <div className="col-span-6 pr-2">
                  <div className="font-['Outfit'] font-bold text-foreground">{selectedInvoice.campaign}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {[selectedInvoice.city, selectedInvoice.dimensions, 'SAC 998361']
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <div className="col-span-3 font-['JetBrains_Mono'] text-foreground">
                  {selectedInvoice.durationDays ? `${selectedInvoice.durationDays} Days` : '1 Booking'}
                </div>
                <div className="col-span-3 text-right font-['JetBrains_Mono'] font-semibold text-foreground">
                  {selectedInvoice.subtotal}
                </div>
              </div>
              <div className="grid grid-cols-12 bg-white px-4 py-2.5 text-xs items-center">
                <div className="col-span-6 font-semibold text-foreground">GST (18% Govt. Tax)</div>
                <div className="col-span-3 font-['JetBrains_Mono'] text-muted-foreground">18%</div>
                <div className="col-span-3 text-right font-['JetBrains_Mono'] font-semibold text-foreground">
                  {selectedInvoice.gst}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <div className="w-60 space-y-1 text-xs">
                <div className="flex justify-between px-3 py-1.5 bg-[#F4F6FB] rounded">
                  <span className="text-muted-foreground">Taxable Subtotal</span>
                  <span className="font-['JetBrains_Mono'] font-semibold">{selectedInvoice.subtotal}</span>
                </div>
                <div className="flex justify-between px-3 py-1.5">
                  <span className="text-muted-foreground">GST (18%)</span>
                  <span className="font-['JetBrains_Mono'] font-semibold">{selectedInvoice.gst}</span>
                </div>
                <div className="flex justify-between px-3 py-2 bg-[#EDF0F8] border-l-3 border-[#6C5FE6] font-['Outfit'] font-black text-sm text-[#6C5FE6]">
                  <span className="text-[#1C1C24]">Grand Total</span>
                  <span>{selectedInvoice.amount}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <PrimaryBtn
                className="flex-1 justify-center"
                disabled={downloadingPdfKey === `modal-${selectedInvoice.id}`}
                onClick={() =>
                  void handleDownloadInvoicePdf({
                    key: `modal-${selectedInvoice.id}`,
                    invoice: selectedInvoice,
                  })
                }
              >
                {downloadingPdfKey === `modal-${selectedInvoice.id}` ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                Download PDF Invoice
              </PrimaryBtn>
              <GhostBtn
                className="justify-center"
                onClick={() =>
                  printGstInvoicePdf({
                    invoiceNumber: selectedInvoice.id,
                    orderId: selectedInvoice.orderId,
                    issueDate: selectedInvoice.date,
                    status: selectedInvoice.status,
                    customerName:
                      company || `${firstName} ${lastName}`.trim() || user?.email || 'Advertiser',
                    customerEmail: user?.email || '',
                    customerGstin: selectedInvoice.gstin || undefined,
                    campaignName: selectedInvoice.campaign,
                    city: selectedInvoice.city || undefined,
                    dimensions: selectedInvoice.dimensions || undefined,
                    durationDays: selectedInvoice.durationDays,
                    utr: selectedInvoice.utr || undefined,
                    subtotalDisplay: selectedInvoice.subtotal,
                    gstDisplay: selectedInvoice.gst,
                    totalDisplay: selectedInvoice.amount,
                    totalNumeric: selectedInvoice.totalNumeric,
                  })
                }
              >
                <Printer size={14} /> Print
              </GhostBtn>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
