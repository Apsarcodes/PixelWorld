import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { ensureUserOrganization } from '@/lib/organization'
import { defaultPaymentProvider } from '@/lib/payments/youpi-provider'
import {
  finalizeVerifiedPaymentSettlement,
  isLiveExternalGatewayConfigured,
  validateUpiUtr,
} from '@/lib/payments/settlement'
import { sanitizeString } from '@/lib/security'
import { validateIndianGstin } from '@/lib/pricing'
import { sendPaymentPendingReceiptEmail } from '@/lib/email/resend'

export async function POST(request: Request) {
  try {
    const user = await appAuth.payloadUser(request)
    if (!user) {
      return Response.json({ error: 'Please sign in to confirm payment.' }, { status: 401 })
    }

    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`pay_confirm:${user.id}_${ip}`, { limit: 20, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 })
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const orderId = sanitizeString(body.orderId || '', 80) || `PW-${Date.now()}`
    const paymentId =
      sanitizeString(body.paymentId || '', 80) ||
      `youpi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const rawCampaignId = body.campaignId as string | number | undefined
    const slotId = body.slotId as string | number | undefined

    // Enforce strict 12-digit numeric UPI UTR (no bypass without transaction reference)
    const utrCheck = validateUpiUtr(body.utr)
    if (!utrCheck.valid) {
      return Response.json({ error: utrCheck.error }, { status: 400 })
    }
    const utr = utrCheck.utr

    const gstinCheck = validateIndianGstin(body.gstin)
    if (!gstinCheck.valid) {
      return Response.json({ error: gstinCheck.error }, { status: 400 })
    }

    const payload = await getPayloadClient()

    // Check if this UTR has already been used for another payment
    const duplicateUtr = await payload.find({
      collection: 'payments' as any,
      where: {
        and: [
          { transactionHash: { equals: utr } },
          { paymentId: { not_equals: paymentId } },
        ],
      },
      limit: 1,
      overrideAccess: true,
    })

    if (duplicateUtr.docs.length > 0) {
      return Response.json(
        { error: 'This 12-digit UTR has already been submitted for another transaction.' },
        { status: 409 },
      )
    }

    // Resolve organization (optional for personal accounts)
    let organizationId: string | number | undefined =
      user.defaultOrganization &&
      typeof user.defaultOrganization === 'object' &&
      'id' in user.defaultOrganization
        ? (user.defaultOrganization as any).id
        : (user.defaultOrganization as any)

    if (!organizationId) {
      try {
        organizationId = await ensureUserOrganization(user as any, payload)
        user.defaultOrganization = organizationId as any
      } catch {
        // Optional for personal accounts
      }
    }

    // Verify campaign validity & ownership
    let validCampaignId: string | number | undefined = undefined
    if (rawCampaignId) {
      try {
        const found = await payload.findByID({
          collection: 'campaigns',
          id: rawCampaignId,
          overrideAccess: false,
          user,
        })
        if (found) validCampaignId = found.id
      } catch {
        validCampaignId = undefined
      }
    }

    // Find existing payment if webhook or prior attempt already created it
    let paymentDoc: any = null
    try {
      const existing = await payload.find({
        collection: 'payments' as any,
        where: {
          or: [
            { paymentId: { equals: paymentId } },
            { transactionHash: { equals: utr } },
          ],
        },
        limit: 1,
        overrideAccess: true,
      })
      if (existing.docs.length > 0) paymentDoc = existing.docs[0]
    } catch {}

    const totalAmount = Number(body.amount) || 59
    const subtotal = Number(body.subtotal) || Math.round(totalAmount / 1.18)
    const gstAmount = Number(body.gstAmount) || Math.max(0, totalAmount - subtotal)
    const campaignName = sanitizeString(body.campaignName || `Campaign #${validCampaignId || ''}`, 120)
    const city = sanitizeString(body.city || '', 60)
    const days = Math.max(1, Number(body.days) || 1)

    // Check if an external payment gateway webhook or live API confirms settlement
    let gatewayConfirmed = paymentDoc?.status === 'success' || paymentDoc?.status === 'completed'
    if (!gatewayConfirmed && isLiveExternalGatewayConfigured()) {
      try {
        const verification = await defaultPaymentProvider.verifyPayment(paymentId)
        if (verification.status === 'success' && Number(verification.amount) >= totalAmount) {
          gatewayConfirmed = true
        }
      } catch {
        gatewayConfirmed = false
      }
    }

    const baseMetadata = {
      ...(paymentDoc?.metadata || {}),
      orderId,
      utr,
      slotId,
      subtotal,
      gstAmount,
      campaignName,
      city,
      days,
      customerEmail: user.email,
      ...(gstinCheck.gstin ? { gstin: gstinCheck.gstin } : {}),
      merchantVpa: process.env.YOUPI_MERCHANT_VPA || 'rafimmedia-1@oksbi',
      submittedAt: new Date().toISOString(),
    }

    if (paymentDoc) {
      paymentDoc = await payload.update({
        collection: 'payments' as any,
        id: paymentDoc.id,
        data: {
          transactionHash: utr,
          upiId: utr,
          ...(validCampaignId ? { campaign: validCampaignId } : {}),
          metadata: {
            ...baseMetadata,
            verificationStatus: gatewayConfirmed ? 'verified' : 'pending_verification',
          },
        },
        overrideAccess: true,
      })
    } else {
      paymentDoc = await payload.create({
        collection: 'payments' as any,
        data: {
          paymentId,
          provider: 'youpi-pg',
          transactionHash: utr,
          upiId: utr,
          amount: totalAmount,
          currency: 'INR',
          status: gatewayConfirmed ? 'success' : 'pending',
          ...(validCampaignId ? { campaign: validCampaignId } : {}),
          ...(organizationId ? { organization: organizationId } : {}),
          user: user.id,
          metadata: {
            ...baseMetadata,
            source: gatewayConfirmed ? 'upi_gateway_verified' : 'upi_utr_submission',
            verificationStatus: gatewayConfirmed ? 'verified' : 'pending_verification',
          },
        },
        overrideAccess: true,
      })
    }

    // Only publish campaign & issue GST invoice if verified by a live gateway/webhook
    if (gatewayConfirmed) {
      const { invoiceNumber } = await finalizeVerifiedPaymentSettlement({
        payload,
        paymentDoc,
      })
      return Response.json({
        ok: true,
        status: 'success',
        paymentId: paymentDoc.paymentId,
        orderId,
        utr,
        invoiceNumber,
        amount: totalAmount,
      })
    }

    // Hold slot temporarily as 'reserved' (NOT occupied/published) ONLY if slot matches booked city
    if (slotId) {
      try {
        const dbSlot = (await payload.findByID({
          collection: 'inventory-slots' as any,
          id: slotId,
          depth: 1,
          overrideAccess: true,
        })) as any
        const slotCityObj = dbSlot?.city && typeof dbSlot.city === 'object' ? dbSlot.city : null
        const slotCityNorm = String(slotCityObj?.slug || slotCityObj?.name || '')
          .toLowerCase()
          .replace(/\s+ncr$/i, '')
          .trim()
        const reqCityNorm = city.toLowerCase().replace(/\s+ncr$/i, '').trim()
        const cityMatches =
          !reqCityNorm ||
          !slotCityNorm ||
          slotCityNorm === reqCityNorm ||
          slotCityNorm.includes(reqCityNorm) ||
          reqCityNorm.includes(slotCityNorm)
        if (dbSlot && cityMatches && dbSlot.status !== 'occupied') {
          await payload.update({
            collection: 'inventory-slots' as any,
            id: dbSlot.id,
            data: {
              status: 'reserved',
              reservedBy: user.id,
              reservedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            },
            overrideAccess: true,
          })
        }
      } catch {
        // Virtual slot fallback
      }
    }

    // Notify user that UTR was submitted and awaits verification (in-app + email receipt)
    try {
      await payload.create({
        collection: 'notifications' as any,
        data: {
          user: user.id,
          ...(organizationId ? { organization: organizationId } : {}),
          title: 'UTR Submitted — Pending Verification',
          message: `We received your UPI reference (UTR: ${utr}) for ₹${totalAmount.toLocaleString('en-IN')}. Your ad will go live immediately once bank receipt is confirmed.`,
          type: 'info',
          read: false,
        },
        overrideAccess: true,
      })
    } catch {}

    sendPaymentPendingReceiptEmail({
      to: user.email,
      customerName: (user as any).firstName || user.email.split('@')[0],
      orderId,
      utr,
      campaignName,
      city,
      days,
      subtotal,
      gstAmount,
      totalAmount,
      gstin: gstinCheck.gstin,
    }).catch(() => {})

    // Audit log
    try {
      await payload.create({
        collection: 'audit-logs' as any,
        data: {
          actorType: 'user',
          actorId: String(user.id),
          actorEmail: user.email,
          action: 'payment.utr_submitted',
          resourceType: 'payment',
          resourceId: String(paymentDoc.id),
          ipAddress: ip,
          changes: { orderId, utr, amount: totalAmount, campaignId: validCampaignId },
          status: 'success',
        },
        overrideAccess: true,
      })
    } catch {}

    return Response.json({
      ok: true,
      status: 'pending_verification',
      paymentId: paymentDoc.paymentId,
      orderId,
      utr,
      amount: totalAmount,
      message:
        'UTR submitted for bank verification. Your ad stays in draft until bank settlement is confirmed.',
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to submit payment verification.'
    console.error('[Payment Confirmation Error]', error)
    return Response.json({ error: message }, { status: 400 })
  }
}
