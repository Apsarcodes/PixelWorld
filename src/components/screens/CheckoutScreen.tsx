'use client'

import React, { useState, useEffect, useMemo } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Printer,
  QrCode,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react'
import type { Screen, StoredCampaign, AppUser } from '@/types/pixelworld'
import { PwLogo, PrimaryBtn, GhostBtn, Badge } from '@/components/common/UIComponents'
import { CreativeImage } from '@/components/common/CreativeImage'
import { previewAuthorizationHeaders, savePreviewSession } from '@/lib/session'
import { calculateDynamicPrice, validateIndianGstin } from '@/lib/pricing'
import { printGstInvoicePdf } from '@/lib/invoice-pdf'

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
  const [upiId, setUpiId] = useState('')
  const [gstin, setGstin] = useState('')
  const [gstinError, setGstinError] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [paymentSuccess, setPaymentSuccess] = useState(false)
  const [pendingVerification, setPendingVerification] = useState(false)
  const [submittedUtr, setSubmittedUtr] = useState('')
  const [showUpiModal, setShowUpiModal] = useState(false)
  const [showTaxInvoice, setShowTaxInvoice] = useState(false)
  const [countdown, setCountdown] = useState(15 * 60) // 15-minute lock timer
  const [utrNumber, setUtrNumber] = useState('')
  const [showManualUtr, setShowManualUtr] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const [copiedVpa, setCopiedVpa] = useState(false)

  // Delayed Sign-Up / Sign-In state right inside Checkout for guests
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup')
  const [authFirstName, setAuthFirstName] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPhone, setAuthPhone] = useState('')
  const [authCompany, setAuthCompany] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')

  const copyVpa = () => {
    if (typeof navigator !== 'undefined') {
      navigator.clipboard.writeText('rafimmedia-1@oksbi')
      setCopiedVpa(true)
      setTimeout(() => setCopiedVpa(false), 2000)
    }
  }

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
    upiIntentUrl?: string
    upiQrString?: string
    liveGateway?: boolean
  } | null>(null)

  // Countdown timer for 15-minute reservation lock
  useEffect(() => {
    if (!showUpiModal || paymentSuccess) return
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [showUpiModal, paymentSuccess])

  // Polling for real-time payment confirmation via gateway webhook or bank verification
  useEffect(() => {
    if ((!showUpiModal && !pendingVerification) || paymentSuccess || !paymentDetails?.paymentId) return

    const pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/payments/verify?paymentId=${paymentDetails.paymentId}`, {
          headers: previewAuthorizationHeaders(),
          credentials: 'include',
        })
        if (res.ok) {
          const data = await res.json()
          if (data.status === 'success') {
            setShowUpiModal(false)
            setPendingVerification(false)
            setPaymentSuccess(true)
            onPaymentConfirmed?.()
          } else if (data.status === 'failed') {
            setShowUpiModal(false)
            setPendingVerification(false)
            setError('Payment verification failed or was rejected. Please verify your UPI transaction and retry.')
          }
        }
      } catch {
        // Continue polling
      }
    }, 2500)

    return () => clearInterval(pollInterval)
  }, [showUpiModal, pendingVerification, paymentSuccess, paymentDetails])

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60)
    const rem = secs % 60
    return `${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`
  }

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
        upiIntentUrl: data.upiIntentUrl,
        upiQrString: data.upiQrString,
        liveGateway: Boolean(data.liveGateway),
      })

      if (data.gateway === 'razorpay' && data.razorpayKeyId && data.razorpayOrderId) {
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

              setSubmittedUtr(verifyData.utr || rzpResponse.razorpay_payment_id)
              setPaymentDetails((prev) =>
                prev
                  ? {
                      ...prev,
                      paymentId: verifyData.paymentId || rzpResponse.razorpay_payment_id,
                      invoiceNumber: verifyData.invoiceNumber,
                    }
                  : prev,
              )
              setPendingVerification(false)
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
        return
      }

      setShowManualUtr(!data.liveGateway)
      setShowUpiModal(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment initiation failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmPayment = async () => {
    if (!paymentDetails || isConfirming) return
    const trimmedUtr = utrNumber.trim()
    if (!/^\d{12}$/.test(trimmedUtr) || /^(\d)\1{11}$/.test(trimmedUtr) || trimmedUtr === '123456789012') {
      setError('Please complete the UPI payment first and enter the valid 12-digit UTR / Reference number from your payment app.')
      return
    }

    const gstinCheck = validateIndianGstin(gstin)
    if (!gstinCheck.valid) {
      setGstinError(gstinCheck.error || 'Invalid GSTIN format.')
      return
    }

    setIsConfirming(true)
    setError('')
    try {
      const res = await fetch('/api/payments/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...previewAuthorizationHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({
          paymentId: paymentDetails.paymentId,
          orderId: paymentDetails.orderId,
          utr: trimmedUtr,
          amount: paymentDetails.amount,
          subtotal: paymentDetails.subtotal,
          gstAmount: paymentDetails.gstAmount,
          campaignId: campaign?.id && campaign.id !== 'guest-draft' ? campaign.id : undefined,
          slotId: campaign?.slotId,
          campaignName: campaign?.name || campaign?.brandName,
          city: campaign?.city,
          days: campaign?.durationDays,
          ...(gstinCheck.gstin ? { gstin: gstinCheck.gstin } : {}),
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to verify payment.')
      }

      setShowUpiModal(false)
      if (data.status === 'success') {
        setPendingVerification(false)
        setPaymentSuccess(true)
        onPaymentConfirmed?.()
      } else {
        setSubmittedUtr(data.utr || trimmedUtr)
        setPendingVerification(true)
        onPaymentConfirmed?.()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit UTR. Please check your 12-digit reference number.')
    } finally {
      setIsConfirming(false)
    }
  }

  if (pendingVerification) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-amber-500/25 bg-card p-8 shadow-xl text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center mx-auto">
            <Clock size={34} />
          </div>
          <h2 className="font-['Outfit'] font-black text-2xl text-foreground">
            UTR Submitted — Pending Verification
          </h2>
          <p className="text-sm text-muted-foreground font-['Inter'] leading-relaxed">
            Your UPI transaction reference for{' '}
            <span className="font-semibold text-foreground">
              {campaign?.brandName || 'your campaign'}
            </span>{' '}
            has been logged. Your ad stays in <strong>Draft</strong> and will go live automatically as soon as bank receipt is confirmed.
          </p>
          <div className="rounded-xl border border-black/6 bg-[#EDF0F8] p-4 text-xs font-['JetBrains_Mono'] space-y-1.5 text-left">
            <div>
              Order ID: <span className="text-foreground font-semibold">{paymentDetails?.orderId}</span>
            </div>
            <div>
              Submitted UTR: <span className="text-foreground font-semibold">{submittedUtr}</span>
            </div>
            <div>
              Amount: <span className="text-foreground font-semibold">₹{paymentDetails?.amount?.toLocaleString()}</span>
            </div>
            <div>
              Status: <span className="text-amber-600 font-semibold">Pending Bank Settlement Check</span>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground font-['Inter']">
            <Loader2 size={13} className="animate-spin text-[#6C5FE6]" />
            <span>Auto-checking confirmation status...</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <PrimaryBtn className="flex-1 justify-center" onClick={() => onNavigate('dashboard')}>
              Track in Dashboard <ArrowRight size={16} />
            </PrimaryBtn>
            <GhostBtn
              className="flex-1 justify-center"
              onClick={() => {
                setPendingVerification(false)
                setShowUpiModal(true)
              }}
            >
              Update UTR
            </GhostBtn>
          </div>
        </div>
      </div>
    )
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
            <div className="bg-white border border-black/10 rounded-3xl max-w-lg w-full p-7 shadow-2xl space-y-5 relative">
              <button
                type="button"
                onClick={() => setShowTaxInvoice(false)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer print:hidden"
              >
                <X size={18} />
              </button>
              <div className="flex items-start justify-between border-b border-black/8 pb-4">
                <div>
                  <PwLogo size="sm" />
                  <div className="text-[11px] font-['JetBrains_Mono'] text-muted-foreground mt-2">
                    PixelWord · pixelword.in
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-['Outfit'] font-bold text-[#00A882] uppercase">TAX INVOICE (PAID)</div>
                  <div className="text-xs font-['JetBrains_Mono'] text-foreground mt-0.5">
                    {paymentDetails?.orderId}
                  </div>
                </div>
              </div>
              <div className="space-y-2 text-xs font-['Inter']">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Billed To:</span>
                  <span className="font-semibold text-foreground">{user?.email || 'Advertiser'}</span>
                </div>
                {gstin && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Buyer GSTIN (ITC):</span>
                    <span className="font-['JetBrains_Mono'] font-bold text-foreground">{gstin.toUpperCase()}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Service (SAC 998361):</span>
                  <span className="font-semibold text-foreground">{campaign?.name || 'Digital Ad Placement'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">City &amp; Duration:</span>
                  <span className="font-semibold text-foreground">{pricing.city} · {pricing.durationDays} Days</span>
                </div>
                {utrNumber && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">12-Digit UPI UTR:</span>
                    <span className="font-['JetBrains_Mono'] font-semibold text-foreground">{utrNumber}</span>
                  </div>
                )}
                <div className="border-t border-black/8 pt-2 mt-2 flex justify-between">
                  <span className="text-muted-foreground">Base Amount:</span>
                  <span className="font-['JetBrains_Mono'] text-foreground">₹{(paymentDetails?.subtotal ?? pricing.subtotal).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">GST (18%):</span>
                  <span className="font-['JetBrains_Mono'] text-foreground">₹{(paymentDetails?.gstAmount ?? pricing.gstAmount).toLocaleString('en-IN')}</span>
                </div>
                <div className="border-t border-black/8 pt-2 flex justify-between text-sm font-['Outfit'] font-black text-[#6C5FE6]">
                  <span>Total Paid:</span>
                  <span>₹{(paymentDetails?.amount ?? pricing.totalAmount).toLocaleString('en-IN')}</span>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <PrimaryBtn
                  className="flex-1 justify-center"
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
                      utr: utrNumber || submittedUtr || undefined,
                      subtotalDisplay: `₹${(paymentDetails?.subtotal ?? pricing.subtotal).toLocaleString('en-IN')}`,
                      gstDisplay: `₹${(paymentDetails?.gstAmount ?? pricing.gstAmount).toLocaleString('en-IN')}`,
                      totalDisplay: `₹${(paymentDetails?.amount ?? pricing.totalAmount).toLocaleString('en-IN')}`,
                      totalNumeric: paymentDetails?.amount ?? pricing.totalAmount,
                    })
                  }
                >
                  <Printer size={15} /> Download / Print Clean A4 PDF
                </PrimaryBtn>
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

            {paymentDetails && paymentDetails.gateway !== 'razorpay' && (
              <button
                type="button"
                onClick={() => setShowUpiModal(true)}
                className="w-full py-2.5 rounded-xl bg-[#00A882]/10 hover:bg-[#00A882]/20 border border-[#00A882]/30 text-[#00A882] text-xs font-['Outfit'] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <QrCode size={14} /> Reopen UPI QR / Confirm Settlement (Order: {paymentDetails.orderId})
              </button>
            )}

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

      {/* Interactive UPI QR Modal */}
      {showUpiModal && paymentDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
          <div className="bg-card border border-black/10 rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setShowUpiModal(false)}
              className="absolute top-4 right-4 sm:top-5 sm:right-5 text-muted-foreground hover:text-foreground p-1 rounded-lg"
              aria-label="Close UPI payment modal"
            >
              <X size={20} />
            </button>

            {/* Modal Header */}
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-[#6C5FE6]/10 flex items-center justify-center text-[#6C5FE6] shrink-0">
                <QrCode size={22} />
              </div>
              <div>
                <h3 className="font-['Outfit'] font-bold text-base sm:text-lg text-foreground">
                  Scan & Pay via Any UPI App
                </h3>
                <div className="flex items-center gap-2 text-xs text-muted-foreground font-['JetBrains_Mono']">
                  <span>Order: {paymentDetails.orderId}</span>
                  <span>•</span>
                  <span className="flex items-center gap-1 text-amber-600 font-semibold">
                    <Clock size={12} /> {formatTimer(countdown)}
                  </span>
                </div>
              </div>
            </div>

            {/* Dynamic UPI QR Code (Standard NPCI compliant format compatible with all UPI apps) */}
            {(() => {
              const formattedAm = Number(paymentDetails.amount).toFixed(2)
              const cleanUpiString = `upi://pay?pa=rafimmedia-1@oksbi&pn=PixelWord&am=${formattedAm}&cu=INR&tr=${encodeURIComponent(paymentDetails.orderId)}&tn=${encodeURIComponent(`PixelWord-${paymentDetails.orderId}`)}`
              return (
                <div className="my-3 sm:my-4 p-4 rounded-2xl bg-[#F8FAFC] border border-black/8 flex flex-col items-center justify-center text-center">
                  <div className="w-48 h-48 bg-white p-2.5 rounded-xl shadow-sm border border-black/5 flex items-center justify-center">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(cleanUpiString)}`}
                      alt="Scan to Pay via UPI"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground font-['Inter'] mt-2.5">
                    Scan with <span className="font-semibold text-foreground">Google Pay, PhonePe, Paytm, BHIM</span> or any bank app
                  </p>
                  <div className="mt-1.5 text-2xl font-black font-['Outfit'] text-[#6C5FE6]">
                    ₹{paymentDetails.amount.toLocaleString()}
                  </div>
                  <div className="flex items-center justify-center gap-2 text-xs font-['JetBrains_Mono'] mt-2 bg-white px-3 py-1.5 rounded-lg border border-black/8 shadow-sm">
                    <span>UPI ID: <strong className="text-foreground">rafimmedia-1@oksbi</strong></span>
                    <button
                      type="button"
                      onClick={copyVpa}
                      className="flex items-center gap-1 text-[11px] font-['Outfit'] font-semibold text-[#6C5FE6] hover:text-[#5B4ED5] cursor-pointer ml-1"
                    >
                      {copiedVpa ? <Check size={13} className="text-[#00A882]" /> : <Copy size={13} />}
                      <span>{copiedVpa ? 'Copied!' : 'Copy'}</span>
                    </button>
                  </div>

                  {/* Direct Mobile UPI Intent Buttons */}
                  <div className="w-full space-y-1.5 mt-4 pt-3 border-t border-black/8">
                    <div className="text-xs font-['Outfit'] font-semibold text-muted-foreground text-left">
                      On mobile? Tap your UPI app to pay directly:
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <a
                        href={cleanUpiString}
                        className="p-2 rounded-xl border border-black/8 bg-card hover:bg-slate-50 text-center flex flex-col items-center gap-0.5 transition-all cursor-pointer"
                      >
                        <Smartphone size={16} className="text-[#4285F4]" />
                        <span className="text-[11px] font-['Outfit'] font-bold text-foreground">GPay</span>
                      </a>
                      <a
                        href={cleanUpiString}
                        className="p-2 rounded-xl border border-black/8 bg-card hover:bg-slate-50 text-center flex flex-col items-center gap-0.5 transition-all cursor-pointer"
                      >
                        <Smartphone size={16} className="text-[#5F259F]" />
                        <span className="text-[11px] font-['Outfit'] font-bold text-foreground">PhonePe</span>
                      </a>
                      <a
                        href={cleanUpiString}
                        className="p-2 rounded-xl border border-black/8 bg-card hover:bg-slate-50 text-center flex flex-col items-center gap-0.5 transition-all cursor-pointer"
                      >
                        <Smartphone size={16} className="text-[#00BAF2]" />
                        <span className="text-[11px] font-['Outfit'] font-bold text-foreground">Paytm</span>
                      </a>
                    </div>
                  </div>
                </div>
              )
            })()}

            {error && (
              <div className="p-3 mb-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500 font-['Inter'] flex items-center gap-2">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Live auto-verification status bar */}
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-[#00A882]/8 border border-[#00A882]/20 px-3 py-2 text-[11px] font-['Outfit'] text-[#007A5E]">
              <span className="flex items-center gap-2 font-semibold">
                <Loader2 size={13} className="animate-spin shrink-0" />
                Waiting for payment — QR closes automatically once settled
              </span>
            </div>

            {paymentDetails.liveGateway && paymentDetails.checkoutUrl && (
              <a
                href={paymentDetails.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-3 w-full py-2.5 px-4 rounded-xl bg-[#00A882] hover:bg-[#009472] text-white text-xs font-['Outfit'] font-bold flex items-center justify-center gap-2 transition-all shadow-sm"
              >
                Open Instant Auto-Verify Portal <ExternalLink size={14} />
              </a>
            )}

            {/* 12-Digit UTR Verification Fallback */}
            {paymentDetails.liveGateway && !showManualUtr ? (
              <button
                type="button"
                onClick={() => setShowManualUtr(true)}
                className="w-full py-2 text-center text-[11px] font-['Outfit'] font-semibold text-muted-foreground hover:text-[#6C5FE6] cursor-pointer"
              >
                Already paid and want to submit 12-digit UTR manually?
              </button>
            ) : (
            <div className="p-3.5 rounded-2xl bg-[#6C5FE6]/6 border border-[#6C5FE6]/20 space-y-3 mb-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-['Outfit'] font-bold text-foreground">
                  {paymentDetails.liveGateway ? 'Optional: Enter 12-Digit UPI UTR' : 'Step 2: Enter 12-Digit UPI UTR Number'}
                </span>
                <span className="text-[10px] text-[#6C5FE6] font-semibold font-['JetBrains_Mono']">
                  Required After Paying
                </span>
              </div>

              <p className="text-[11px] text-muted-foreground font-['Inter'] leading-relaxed">
                After transferring ₹{paymentDetails.amount.toLocaleString()} via GPay, PhonePe, Paytm, or BHIM, paste the <strong>12-digit UTR / UPI Reference ID</strong> from your receipt to submit for verification.
              </p>

              <div className="space-y-2.5">
                <input
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  inputMode="numeric"
                  maxLength={12}
                  placeholder="Enter 12-digit UPI UTR (e.g. 433612345678)"
                  className="w-full bg-white border border-black/10 rounded-xl px-3.5 py-2.5 text-sm font-['JetBrains_Mono'] text-foreground placeholder-muted-foreground focus:outline-none focus:border-[#6C5FE6]"
                />
                <button
                  onClick={() => handleConfirmPayment()}
                  disabled={isConfirming || utrNumber.trim().length !== 12}
                  className="w-full py-3 rounded-xl bg-[#6C5FE6] hover:bg-[#5B4ED5] text-white text-sm font-['Outfit'] font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#6C5FE6]/20 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isConfirming ? (
                    <>
                      <Loader2 size={16} className="animate-spin" /> Submitting UTR for Verification...
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={16} /> Submit 12-Digit UTR for Verification
                    </>
                  )}
                </button>
              </div>
            </div>
            )}

            {/* Status indicator */}
            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground font-['Inter'] py-1">
              <Loader2 size={13} className="animate-spin text-[#6C5FE6]" />
              <span>Listening for gateway settlement or enter 12-digit UTR above...</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
