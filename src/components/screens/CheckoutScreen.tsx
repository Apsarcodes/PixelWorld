'use client'

import React, { useState, useEffect, useMemo } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Loader2,
  Printer,
  QrCode,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { Screen, StoredCampaign, AppUser } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn, Badge } from '@/components/common/UIComponents'
import { CreativeImage } from '@/components/common/CreativeImage'
import { previewAuthorizationHeaders, savePreviewSession } from '@/lib/session'
import { calculateDynamicPrice, validateIndianGstin } from '@/lib/pricing'
import { downloadGstInvoicePdf, printGstInvoicePdf } from '@/lib/invoice-pdf'

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void
      on: (event: string, cb: (response: any) => void) => void
    }
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false)
  if (window.Razorpay) return Promise.resolve(true)

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    )
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true })
      existing.addEventListener('error', () => resolve(false), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve(Boolean(window.Razorpay))
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

export function CheckoutScreen({
  onNavigate,
  onBack,
  campaign,
  user,
  onAuthenticated,
  onBeforeCheckout,
  onPaymentConfirmed,
}: {
  onNavigate: (s: Screen) => void
  onBack?: () => void
  campaign: StoredCampaign | null
  user?: AppUser | null
  onAuthenticated?: (user: AppUser) => void
  onBeforeCheckout?: () => Promise<StoredCampaign | null>
  onPaymentConfirmed?: () => void
}) {
  const [method, setMethod] = useState<'upi' | 'card' | 'netbanking'>('upi')
  const [gstin, setGstin] = useState('')
  const [gstinError, setGstinError] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [paymentSuccess, setPaymentSuccess] = useState(false)
  const [paymentRef, setPaymentRef] = useState('')
  const [showTaxInvoice, setShowTaxInvoice] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)

  // Delayed Sign-Up / Sign-In state right inside Checkout for guests
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup')
  const [authFirstName, setAuthFirstName] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPhone, setAuthPhone] = useState('')
  const [authCompany, setAuthCompany] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')

  const [paymentDetails, setPaymentDetails] = useState<{
    orderId: string
    paymentId: string
    gateway?: 'razorpay' | 'youpi'
    razorpayOrderId?: string
    razorpayKeyId?: string
    invoiceNumber?: string
    amount: number
    subtotal?: number
    gstAmount?: number
    checkoutUrl?: string
    liveGateway?: boolean
  } | null>(null)

  // Polling backup for Razorpay webhook settlement confirmation
  useEffect(() => {
    if (!isConfirming || paymentSuccess || !paymentDetails?.paymentId) return

    const pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/payments/verify?paymentId=${paymentDetails.paymentId}`, {
          headers: previewAuthorizationHeaders(),
          credentials: 'include',
        })
        if (res.ok) {
          const data = await res.json()
          if (data.status === 'success') {
            setIsConfirming(false)
            setPaymentSuccess(true)
            onPaymentConfirmed?.()
          } else if (data.status === 'failed') {
            setIsConfirming(false)
            setError('Payment verification failed or was declined. Please retry via Razorpay Checkout.')
          }
        }
      } catch {
        // Continue polling
      }
    }, 2500)

    return () => clearInterval(pollInterval)
  }, [isConfirming, paymentSuccess, paymentDetails, onPaymentConfirmed])

  const pricing = useMemo(() => {
    return calculateDynamicPrice({
      city: campaign?.city || 'Chennai',
      sizeCategory: (campaign?.sizeCategory as any) || 'medium',
      width: campaign?.width || 100,
      height: campaign?.height || 100,
      durationDays: campaign?.durationDays || 30,
      addons: campaign?.addons,
    })
  }, [campaign])

  const handleInlineAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    if (authLoading) return
    setAuthError('')

    if (!authEmail.trim() || !authPassword) {
      setAuthError('Email and password are required.')
      return
    }
    if (authMode === 'signup' && (!authFirstName.trim() || !authPhone.trim())) {
      setAuthError('Please enter your name and phone number to continue.')
      return
    }

    setAuthLoading(true)
    try {
      const endpoint = authMode === 'signup' ? '/api/app-auth/signup' : '/api/app-auth/login'
      const payloadBody =
        authMode === 'signup'
          ? {
              firstName: authFirstName.trim(),
              email: authEmail.trim(),
              phone: authPhone.trim(),
              company: authCompany.trim(),
              password: authPassword,
              accountType: 'advertiser',
              agreed: true,
            }
          : {
              email: authEmail.trim(),
              password: authPassword,
            }

      const authRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payloadBody),
      })
      const authJson = await authRes.json().catch(() => ({}))
      if (!authRes.ok) {
        throw new Error(authJson.error || 'Authentication failed. Please check your details.')
      }

      savePreviewSession(authJson.token || authJson.previewToken)
      if (typeof window !== 'undefined') {
        localStorage.removeItem('pixelworld_signed_out')
      }

      const meRes = await fetch('/api/app-auth/me', {
        credentials: 'include',
        cache: 'no-store',
        headers: previewAuthorizationHeaders(),
      })
      const meJson = await meRes.json().catch(() => ({}))
      if (!meJson.user) {
        throw new Error('Session verified failed. Please try signing in again.')
      }

      onAuthenticated?.(meJson.user)
      if (onBeforeCheckout) {
        await onBeforeCheckout()
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to authenticate.')
    } finally {
      setAuthLoading(false)
    }
  }

  const handlePay = async () => {
    if (loading) return
    setError('')
    setGstinError('')

    if (!user) {
      setError('Please sign in or create your free advertiser account below to proceed to UPI payment.')
      return
    }

    const gstinCheck = validateIndianGstin(gstin)
    if (!gstinCheck.valid) {
      setGstinError(gstinCheck.error || 'Invalid GSTIN format.')
      return
    }

    setLoading(true)

    try {
      let resolvedCampaign = campaign
      if ((!resolvedCampaign || resolvedCampaign.id === 'guest-draft') && onBeforeCheckout) {
        resolvedCampaign = await onBeforeCheckout()
      }

      const res = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...previewAuthorizationHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({
          campaignId: resolvedCampaign?.id && resolvedCampaign.id !== 'guest-draft' ? resolvedCampaign.id : 1,
          campaignName: resolvedCampaign?.name || resolvedCampaign?.brandName,
          slotId: resolvedCampaign?.slotId || 1,
          durationDays: pricing.durationDays,
          sizeCategory: pricing.sizeCategory,
          city: pricing.city,
          width: resolvedCampaign?.width,
          height: resolvedCampaign?.height,
          addons: resolvedCampaign?.addons,
          ...(gstinCheck.gstin ? { gstin: gstinCheck.gstin } : {}),
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to initialize payment.')
      }

      setPaymentDetails({
        orderId: data.orderId,
        paymentId: data.paymentId,
        gateway: data.gateway,
        razorpayOrderId: data.razorpayOrderId,
        razorpayKeyId: data.razorpayKeyId,
        amount: data.amount,
        subtotal: data.subtotal,
        gstAmount: data.gstAmount,
        checkoutUrl: data.checkoutUrl,
        liveGateway: Boolean(data.liveGateway),
      })

      if (data.gateway !== 'razorpay' || !data.razorpayKeyId || !data.razorpayOrderId) {
        throw new Error(
          'Razorpay Checkout is not configured right now. Please try again shortly or contact founder@pixelword.in.',
        )
      }

      const scriptLoaded = await loadRazorpayCheckoutScript()
      if (!scriptLoaded || !window.Razorpay) {
        throw new Error(
          'Unable to load Razorpay Checkout. Please disable any ad-blocker and try again.',
        )
      }

      const rzp = new window.Razorpay({
        key: data.razorpayKeyId,
        amount: data.amountPaise || Math.round(Number(data.amount) * 100),
        currency: 'INR',
        name: 'PixelWord',
        description: `${resolvedCampaign?.brandName || resolvedCampaign?.name || 'Ad Slot'} · ${pricing.city}`,
        order_id: data.razorpayOrderId,
        prefill: {
          name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || undefined,
          email: user.email,
          contact: user.phone || undefined,
        },
        notes: {
          orderId: data.orderId,
          city: pricing.city,
        },
        theme: {
          color: '#6C5FE6',
        },
        handler: async (rzpResponse: Record<string, string>) => {
          setIsConfirming(true)
          setError('')
          try {
            const verifyRes = await fetch('/api/payments/verify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...previewAuthorizationHeaders(),
              },
              credentials: 'include',
              body: JSON.stringify({
                razorpay_order_id: rzpResponse.razorpay_order_id,
                razorpay_payment_id: rzpResponse.razorpay_payment_id,
                razorpay_signature: rzpResponse.razorpay_signature,
                orderId: data.orderId,
                campaignId:
                  resolvedCampaign?.id && resolvedCampaign.id !== 'guest-draft'
                    ? resolvedCampaign.id
                    : undefined,
                slotId: resolvedCampaign?.slotId,
                campaignName: resolvedCampaign?.name || resolvedCampaign?.brandName,
                city: pricing.city,
                days: pricing.durationDays,
                ...(gstinCheck.gstin ? { gstin: gstinCheck.gstin } : {}),
              }),
            })

            const verifyData = await verifyRes.json().catch(() => ({}))
            if (!verifyRes.ok) {
              throw new Error(verifyData.error || 'Payment verification failed.')
            }

            setPaymentRef(verifyData.utr || rzpResponse.razorpay_payment_id)
            setPaymentDetails((prev) =>
              prev
                ? {
                    ...prev,
                    paymentId: verifyData.paymentId || rzpResponse.razorpay_payment_id,
                    invoiceNumber: verifyData.invoiceNumber,
                  }
                : prev,
            )
            setPaymentSuccess(true)
            onPaymentConfirmed?.()
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment completed on Razorpay, verifying settlement...',
            )
          } finally {
            setIsConfirming(false)
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false)
          },
        },
      })

      rzp.on('payment.failed', (failureRes: any) => {
        setError(
          failureRes?.error?.description ||
            'Payment was declined or cancelled. Please retry.',
        )
        setLoading(false)
      })

      rzp.open()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment initiation failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (paymentSuccess) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-black/8 bg-card p-8 shadow-xl text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#00A882]/15 text-[#00A882] flex items-center justify-center mx-auto">
            <CheckCircle2 size={36} />
          </div>
          <h2 className="font-['Outfit'] font-black text-2xl text-foreground">
            Payment & Booking Confirmed!
          </h2>
          <p className="text-sm text-muted-foreground font-['Inter']">
            Your payment for{' '}
            <span className="font-semibold text-foreground">
              {campaign?.brandName || 'your campaign'}
            </span>{' '}
            has been verified and confirmed.
          </p>
          <div className="rounded-xl border border-black/6 bg-[#EDF0F8] p-4 text-xs font-['JetBrains_Mono'] space-y-1.5 text-left">
            <div>
              Order ID: <span className="text-foreground font-semibold">{paymentDetails?.orderId}</span>
            </div>
            <div>
              Payment ID: <span className="text-foreground font-semibold">{paymentDetails?.paymentId}</span>
            </div>
            <div>
              Amount Paid: <span className="text-[#00A882] font-semibold">₹{paymentDetails?.amount?.toLocaleString()} (incl. 18% GST)</span>
            </div>
            <div>
              Status: <span className="text-[#00A882] font-semibold">Confirmed · Published Live on Canvas</span>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <PrimaryBtn className="flex-1 justify-center" onClick={() => onNavigate('canvas')}>
              View Live on Canvas <ArrowRight size={16} />
            </PrimaryBtn>
            <GhostBtn className="flex-1 justify-center" onClick={() => setShowTaxInvoice(true)}>
              <Receipt size={15} /> GST Tax Invoice
            </GhostBtn>
            <GhostBtn className="flex-1 justify-center" onClick={() => onNavigate('dashboard')}>
              Dashboard
            </GhostBtn>
          </div>
        </div>

        {showTaxInvoice && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
            <div className="bg-white border border-black/10 rounded-3xl max-w-xl w-full p-6 sm:p-7 shadow-2xl space-y-5 relative max-h-[92vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => setShowTaxInvoice(false)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer print:hidden"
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
                    INVOICE #{paymentDetails?.invoiceNumber || paymentDetails?.orderId || 'PAID'}
                  </div>
                  <div className="text-[10px] font-['JetBrains_Mono'] uppercase tracking-wider text-white/80 mt-0.5">
                    18% GST Tax Invoice · SAC 998361
                  </div>
                </div>
                <div className="sm:col-span-2 bg-[#1C1C24] text-white px-4 py-3.5 text-[11px] flex flex-col justify-center gap-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-300">Order</span>
                    <span className="font-['JetBrains_Mono'] font-bold truncate">{paymentDetails?.orderId}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-300">Date</span>
                    <span className="font-['JetBrains_Mono'] font-bold">{new Date().toLocaleDateString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-300">Status</span>
                    <span className="font-['Outfit'] font-extrabold text-[#34D399]">PAID</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-['Inter']">
                <div className="border-l-2 border-[#6C5FE6] pl-3 space-y-0.5">
                  <div className="text-[10px] font-['JetBrains_Mono'] uppercase font-bold text-muted-foreground">Billed To</div>
                  <div className="font-['Outfit'] font-bold text-foreground">
                    {user?.company || `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Advertiser'}
                  </div>
                  <div className="text-muted-foreground">{user?.email || 'Advertiser'}</div>
                  {gstin && (
                    <div className="font-['JetBrains_Mono'] font-bold text-foreground">
                      GSTIN: {gstin.toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="border-l-2 border-slate-200 pl-3 space-y-1">
                  <div className="text-[10px] font-['JetBrains_Mono'] uppercase font-bold text-muted-foreground">Payment &amp; Placement</div>
                  <div className="font-semibold text-foreground">{pricing.city} · {pricing.durationDays} Days</div>
                  <div className="text-muted-foreground">Razorpay Checkout</div>
                  {paymentRef && (
                    <div className="font-['JetBrains_Mono'] text-[11px] font-semibold text-[#6C5FE6]">
                      Ref: {paymentRef}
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
                    <div className="font-['Outfit'] font-bold text-foreground">{campaign?.name || 'Digital Ad Placement'}</div>
                    <div className="text-[11px] text-muted-foreground">{pricing.city} · {pricing.dimensions} · SAC 998361</div>
                  </div>
                  <div className="col-span-3 font-['JetBrains_Mono'] text-foreground">{pricing.durationDays} Days</div>
                  <div className="col-span-3 text-right font-['JetBrains_Mono'] font-semibold text-foreground">
                    ₹{(paymentDetails?.subtotal ?? pricing.subtotal).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="grid grid-cols-12 bg-white px-4 py-2.5 text-xs items-center">
                  <div className="col-span-6 font-semibold text-foreground">GST (18% Govt. Tax)</div>
                  <div className="col-span-3 font-['JetBrains_Mono'] text-muted-foreground">18%</div>
                  <div className="col-span-3 text-right font-['JetBrains_Mono'] font-semibold text-foreground">
                    ₹{(paymentDetails?.gstAmount ?? pricing.gstAmount).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <div className="w-60 space-y-1 text-xs">
                  <div className="flex justify-between px-3 py-1.5 bg-[#F4F6FB] rounded">
                    <span className="text-muted-foreground">Taxable Subtotal</span>
                    <span className="font-['JetBrains_Mono'] font-semibold">₹{(paymentDetails?.subtotal ?? pricing.subtotal).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between px-3 py-1.5">
                    <span className="text-muted-foreground">GST (18%)</span>
                    <span className="font-['JetBrains_Mono'] font-semibold">₹{(paymentDetails?.gstAmount ?? pricing.gstAmount).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between px-3 py-2 bg-[#EDF0F8] border-l-3 border-[#6C5FE6] font-['Outfit'] font-black text-sm text-[#6C5FE6]">
                    <span className="text-[#1C1C24]">Grand Total</span>
                    <span>₹{(paymentDetails?.amount ?? pricing.totalAmount).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <PrimaryBtn
                  className="flex-1 justify-center"
                  disabled={downloadingPdf}
                  onClick={async () => {
                    setDownloadingPdf(true)
                    try {
                      await downloadGstInvoicePdf({
                        invoiceNumber: paymentDetails?.invoiceNumber,
                        paymentId: paymentDetails?.paymentId,
                        campaignId: campaign?.id && campaign.id !== 'guest-draft' ? campaign.id : undefined,
                        fallbackInvoice: {
                          invoiceNumber: paymentDetails?.invoiceNumber || paymentDetails?.orderId || 'INV-PIXELWORD',
                          orderId: paymentDetails?.orderId,
                          issueDate: new Date().toLocaleDateString('en-IN'),
                          status: 'PAID',
                          customerName:
                            user?.company ||
                            `${user?.firstName || ''} ${user?.lastName || ''}`.trim() ||
                            'Advertiser',
                          customerEmail: user?.email || 'customer@pixelword.in',
                          customerGstin: gstin ? gstin.toUpperCase() : undefined,
                          campaignName: campaign?.name || campaign?.brandName || 'Digital Ad Placement',
                          city: pricing.city,
                          dimensions: pricing.dimensions,
                          durationDays: pricing.durationDays,
                          utr: paymentRef || paymentDetails?.paymentId || undefined,
                          subtotalDisplay: `₹${(paymentDetails?.subtotal ?? pricing.subtotal).toLocaleString('en-IN')}`,
                          gstDisplay: `₹${(paymentDetails?.gstAmount ?? pricing.gstAmount).toLocaleString('en-IN')}`,
                          totalDisplay: `₹${(paymentDetails?.amount ?? pricing.totalAmount).toLocaleString('en-IN')}`,
                          totalNumeric: paymentDetails?.amount ?? pricing.totalAmount,
                        },
                      })
                    } finally {
                      setDownloadingPdf(false)
                    }
                  }}
                >
                  {downloadingPdf ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                  Download Invoice PDF
                </PrimaryBtn>
                <GhostBtn
                  className="justify-center"
                  onClick={() =>
                    printGstInvoicePdf({
                      invoiceNumber: paymentDetails?.invoiceNumber || paymentDetails?.orderId || 'INV-PIXELWORD',
                      orderId: paymentDetails?.orderId,
                      issueDate: new Date().toLocaleDateString('en-IN'),
                      status: 'PAID',
                      customerName:
                        user?.company ||
                        `${user?.firstName || ''} ${user?.lastName || ''}`.trim() ||
                        'Advertiser',
                      customerEmail: user?.email || 'customer@pixelword.in',
                      customerGstin: gstin ? gstin.toUpperCase() : undefined,
                      campaignName: campaign?.name || campaign?.brandName || 'Digital Ad Placement',
                      city: pricing.city,
                      dimensions: pricing.dimensions,
                      durationDays: pricing.durationDays,
                      utr: paymentRef || paymentDetails?.paymentId || undefined,
                      subtotalDisplay: `₹${(paymentDetails?.subtotal ?? pricing.subtotal).toLocaleString('en-IN')}`,
                      gstDisplay: `₹${(paymentDetails?.gstAmount ?? pricing.gstAmount).toLocaleString('en-IN')}`,
                      totalDisplay: `₹${(paymentDetails?.amount ?? pricing.totalAmount).toLocaleString('en-IN')}`,
                      totalNumeric: paymentDetails?.amount ?? pricing.totalAmount,
                    })
                  }
                >
                  <Printer size={15} /> Print
                </GhostBtn>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="flex items-center justify-between px-4 sm:px-8 py-3.5 sm:py-4 border-b border-black/6 sticky top-0 z-50 bg-[rgba(245,247,252,0.95)] backdrop-blur-xl">
        <div className="flex items-center gap-2 sm:gap-4">
          <button
            onClick={() => (onBack ? onBack() : onNavigate('create-ad'))}
            className="flex items-center gap-1.5 sm:gap-2 text-muted-foreground hover:text-foreground text-xs sm:text-sm font-['Outfit'] cursor-pointer transition-colors"
          >
            <ArrowLeft size={16} /> <span className="hidden sm:inline">Back to Ad Setup</span><span className="sm:hidden">Back</span>
          </button>
          <div className="w-px h-4 sm:h-5 bg-black/10" />
          <PwLogo size="sm" />
        </div>
        <h2 className="font-['Outfit'] font-bold text-sm sm:text-lg text-foreground truncate max-w-[140px] sm:max-w-none">
          Secure Checkout
        </h2>
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('canvas')}
            className="text-xs text-muted-foreground hover:text-foreground font-['Outfit']"
          >
            Canvas
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 flex flex-col lg:grid lg:grid-cols-5 gap-8">
        {/* Summary */}
        <div className="lg:col-span-3 space-y-6">
          <div className="rounded-2xl border border-black/8 bg-card p-6">
            <h3 className="font-['Outfit'] font-bold text-lg text-foreground mb-5">
              Campaign Summary
            </h3>
            {campaign?.creative.url && (
              <div className="relative mb-5 aspect-video overflow-hidden rounded-xl bg-[#EDF0F8]">
                <CreativeImage campaign={campaign} sizes="480px" />
              </div>
            )}
            <div className="space-y-3">
              {[
                ['Location', `${pricing.city}, India`],
                ['Ad Placement', 'Live Interactive Billboard'],
                ['Ad Space ID', campaign?.slotIdentifier || `CHN-A-${campaign?.slotId || 1024}`],
                ['Size / Dimensions', `${pricing.dimensions} (${pricing.sizeCategory})`],
                ['Duration', `${pricing.durationDays} Day${pricing.durationDays !== 1 ? 's' : ''}`],
                ['Payment Method', 'Razorpay (UPI QR, Cards & NetBanking)'],
              ].map(([k, v]) => (
                <div
                  key={k}
                  className="flex justify-between py-2 border-b border-black/5 last:border-0"
                >
                  <span className="text-sm text-muted-foreground font-['JetBrains_Mono']">{k}</span>
                  <span className="text-sm text-foreground font-['Outfit'] font-semibold">{v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Delayed Sign Up / Sign In at Checkout for Guests */}
          {!user && (
            <div className="rounded-2xl border-2 border-[#6C5FE6]/35 bg-card p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-4 border-b border-black/6">
                <div>
                  <div className="text-[11px] font-['JetBrains_Mono'] font-bold text-[#6C5FE6] uppercase tracking-wider">
                    Final Step Before Payment
                  </div>
                  <h3 className="font-['Outfit'] font-bold text-lg text-foreground">
                    {authMode === 'signup' ? 'Create Free Advertiser Account' : 'Sign In to Your Account'}
                  </h3>
                  <p className="text-xs text-muted-foreground font-['Inter'] mt-0.5">
                    Your uploaded banner, city slot, and pricing stay locked here while you verify.
                  </p>
                </div>
                <div className="inline-flex rounded-xl bg-[#EDF0F8] p-1 self-start">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup')
                      setAuthError('')
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-['Outfit'] font-bold transition-all cursor-pointer ${
                      authMode === 'signup' ? 'bg-white text-[#6C5FE6] shadow-xs' : 'text-muted-foreground'
                    }`}
                  >
                    New User
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login')
                      setAuthError('')
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-['Outfit'] font-bold transition-all cursor-pointer ${
                      authMode === 'login' ? 'bg-white text-[#6C5FE6] shadow-xs' : 'text-muted-foreground'
                    }`}
                  >
                    Sign In
                  </button>
                </div>
              </div>

              {authError && (
                <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 font-['Inter'] flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={handleInlineAuth} className="space-y-3">
                {authMode === 'signup' && (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      value={authFirstName}
                      onChange={(e) => setAuthFirstName(e.target.value)}
                      placeholder="Your Name *"
                      className="bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]/50"
                    />
                    <input
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      placeholder="Phone (+91) *"
                      type="tel"
                      className="bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]/50"
                    />
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="Business Email *"
                    type="email"
                    className="bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]/50"
                  />
                  <input
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder={authMode === 'signup' ? 'Create Password *' : 'Password *'}
                    type="password"
                    className="bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]/50"
                  />
                </div>
                {authMode === 'signup' && (
                  <input
                    value={authCompany}
                    onChange={(e) => setAuthCompany(e.target.value)}
                    placeholder="Business / Brand Name (Optional)"
                    className="w-full bg-[#EDF0F8] border border-black/8 rounded-xl px-4 py-2.5 text-sm font-['Outfit'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]/50"
                  />
                )}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3.5 px-6 rounded-xl bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white font-['Outfit'] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {authLoading ? (
                    <>
                      <Loader2 size={15} className="animate-spin" /> Saving Draft &amp; Signing In…
                    </>
                  ) : authMode === 'signup' ? (
                    <>
                      Create Account &amp; Unlock Payment <ArrowRight size={15} />
                    </>
                  ) : (
                    <>
                      Sign In &amp; Unlock Payment <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* Payment method */}
          <div className="rounded-2xl border border-black/8 bg-card p-6">
            <h3 className="font-['Outfit'] font-bold text-lg text-foreground mb-5">
              Payment Method
            </h3>
            <div className="grid grid-cols-3 gap-3 mb-5">
              {(['upi', 'card', 'netbanking'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMethod(m)}
                  className={`p-3 rounded-xl border text-sm font-['Outfit'] font-semibold capitalize transition-all ${
                    method === m
                      ? 'border-[#6C5FE6] bg-[#6C5FE6]/10 text-[#6C5FE6]'
                      : 'border-black/8 text-muted-foreground hover:border-black/12'
                  }`}
                >
                  {m === 'upi' ? 'UPI / QR' : m === 'card' ? 'Card' : 'Net Banking'}
                </button>
              ))}
            </div>

            {method === 'upi' && (
              <div className="p-4 rounded-xl bg-[#6C5FE6]/5 border border-[#6C5FE6]/20 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#6C5FE6]/15 flex items-center justify-center text-[#6C5FE6] shrink-0">
                  <QrCode size={22} />
                </div>
                <div>
                  <div className="text-sm font-['Outfit'] font-bold text-foreground">
                    Instant UPI QR &amp; App Intent
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Scan Dynamic UPI QR or tap GPay, PhonePe, Paytm, or BHIM inside Razorpay Checkout — closes automatically once paid.
                  </div>
                </div>
              </div>
            )}

            {method === 'card' && (
              <div className="p-4 rounded-xl bg-[#6C5FE6]/5 border border-[#6C5FE6]/20 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#6C5FE6]/15 flex items-center justify-center text-[#6C5FE6] shrink-0">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <div className="text-sm font-['Outfit'] font-bold text-foreground">
                    Credit &amp; Debit Cards (PCI-DSS Secured)
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Visa, Mastercard &amp; RuPay details are entered securely inside Razorpay Checkout when you click Pay below.
                  </div>
                </div>
              </div>
            )}

            {method === 'netbanking' && (
              <div className="p-4 rounded-xl bg-[#6C5FE6]/5 border border-[#6C5FE6]/20 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#6C5FE6]/15 flex items-center justify-center text-[#6C5FE6] shrink-0">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <div className="text-sm font-['Outfit'] font-bold text-foreground">
                    Indian Bank NetBanking &amp; Wallets
                  </div>
                  <div className="text-xs text-muted-foreground">
                    HDFC, ICICI, SBI, Axis, Kotak and all major banks are available inside Razorpay Checkout.
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Price summary */}
        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-black/8 bg-card p-6 sticky top-24 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-['Outfit'] font-bold text-lg text-foreground">Order Total</h3>
              <Badge color="purple">{pricing.durationDays} Days</Badge>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 text-xs font-['Inter'] flex flex-col gap-2">
                <span>{error}</span>
                {error.toLowerCase().includes('sign in') && (
                  <button
                    onClick={() => onNavigate('login')}
                    className="text-[#6C5FE6] font-['Outfit'] font-bold text-xs underline text-left"
                  >
                    Go to Sign In →
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground font-['Outfit']">Space Rental ({pricing.dimensions})</span>
                <span className="text-foreground font-semibold font-['JetBrains_Mono']">
                  ₹{pricing.spaceRentalSubtotal.toLocaleString()}
                </span>
              </div>
              {pricing.durationDiscountPct > 0 && (
                <div className="flex justify-between text-xs text-[#00A882]">
                  <span>Duration Bulk Savings</span>
                  <span className="font-semibold font-['JetBrains_Mono']">-{pricing.durationDiscountPct}% applied</span>
                </div>
              )}
              {pricing.addonsTotal > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground font-['Outfit']">Power-Ups ({pricing.activeAddons.length})</span>
                  <span className="text-foreground font-semibold font-['JetBrains_Mono']">
                    +₹{pricing.addonsTotal.toLocaleString()}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground font-['Outfit']">GST (18% Govt. Tax)</span>
                <span className="text-foreground font-semibold font-['JetBrains_Mono']">
                  ₹{pricing.gstAmount.toLocaleString()}
                </span>
              </div>
            </div>
            <div className="border-t border-black/8 pt-4 flex justify-between items-center">
              <div>
                <span className="font-['Outfit'] font-bold text-foreground text-lg">Total Due</span>
                <div className="text-[11px] text-muted-foreground">Secured by Razorpay Checkout</div>
              </div>
              <span className="font-['Outfit'] font-black text-2xl text-[#6C5FE6]">
                ₹{pricing.totalAmount.toLocaleString()}
              </span>
            </div>

            {/* Optional GSTIN input for Input Tax Credit */}
            <div className="rounded-xl border border-black/8 bg-[#F8FAFC] p-3.5 space-y-1.5">
              <label className="block text-xs font-['Outfit'] font-bold text-foreground">
                Business GSTIN (Optional — for 18% GST ITC)
              </label>
              <input
                value={gstin}
                onChange={(e) => {
                  setGstin(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15))
                  setGstinError('')
                }}
                maxLength={15}
                placeholder="e.g. 33AABCU9603R1ZM"
                className="w-full bg-white border border-black/10 rounded-lg px-3 py-2 text-xs font-['JetBrains_Mono'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]"
              />
              {gstinError ? (
                <p className="text-[11px] text-red-500 font-['Inter']">{gstinError}</p>
              ) : (
                <p className="text-[11px] text-muted-foreground font-['Inter']">
                  Recorded on your downloadable GST invoice &amp; confirmation email.
                </p>
              )}
            </div>

            <PrimaryBtn
              className="w-full justify-center"
              onClick={handlePay}
              disabled={loading || isConfirming || !user}
            >
              {!user ? (
                <>Complete Sign In Left to Pay</>
              ) : isConfirming ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Confirming Settlement…
                </>
              ) : loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Opening Razorpay…
                </>
              ) : (
                <>
                  Pay ₹{pricing.totalAmount.toLocaleString()} <ArrowRight size={16} />
                </>
              )}
            </PrimaryBtn>

            <button
              type="button"
              onClick={() => (onBack ? onBack() : onNavigate('create-ad'))}
              className="w-full py-2.5 rounded-xl border border-black/10 hover:bg-black/5 text-muted-foreground hover:text-foreground text-xs font-['Outfit'] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft size={13} /> Back to Ad Customization
            </button>

            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#00A882]/8 border border-[#00A882]/20">
              <ShieldCheck size={14} className="text-[#00A882] mt-0.5 shrink-0" />
              <p className="text-xs text-[#007A5E] font-['Inter'] leading-relaxed">
                Instant Activation: Once Razorpay confirms payment, your ad goes live on the selected city canvas automatically and your 18% GST invoice is issued.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
