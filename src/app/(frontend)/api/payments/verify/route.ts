import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { ensureUserOrganization } from '@/lib/organization'
import { validateIndianGstin } from '@/lib/pricing'
import {
  isRazorpayConfigured,
  razorpayPaymentProvider,
  verifyRazorpayCheckoutSignature,
} from '@/lib/payments/razorpay-provider'
import { defaultPaymentProvider } from '@/lib/payments/youpi-provider'
import {
  finalizeVerifiedPaymentSettlement,
  isLiveExternalGatewayConfigured,
} from '@/lib/payments/settlement'
import { sanitizeString } from '@/lib/security'

export async function GET(request: Request) {
  try {
    const user = await appAuth.payloadUser(request)
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`verify_pay:${user.id}_${ip}`, { limit: 60, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Rate limit exceeded' }, { status: 429 })
    }

    const { searchParams } = new URL(request.url)
    const paymentId = searchParams.get('paymentId')

    if (!paymentId) {
      return Response.json({ error: 'paymentId is required' }, { status: 400 })
    }

    let dbDoc: any = null
    try {
      const payload = await getPayloadClient()
      const existing = await payload.find({
        collection: 'payments' as any,
        where: {
          or: [
            { paymentId: { equals: paymentId } },
            { transactionHash: { equals: paymentId } },
          ],
        },
        limit: 1,
        overrideAccess: true,
      })

      if (existing.docs.length > 0) {
        dbDoc = existing.docs[0] as any
        if (dbDoc.status === 'success' || dbDoc.status === 'completed') {
          return Response.json({ status: 'success', verification: dbDoc })
        }
        if (dbDoc.status === 'failed') {
          return Response.json({ status: 'failed', verification: dbDoc })
        }
      }

      if (
        isRazorpayConfigured() &&
        (paymentId.startsWith('order_') || paymentId.startsWith('pay_') || dbDoc?.provider === 'razorpay')
      ) {
        const verification = await razorpayPaymentProvider.verifyPayment(paymentId)
        if (verification.status === 'success') {
          if (dbDoc) {
            const txHash = verification.bankRefNumber || verification.paymentId
            dbDoc = await payload.update({
              collection: 'payments' as any,
              id: dbDoc.id,
              data: {
                transactionHash: txHash,
                metadata: {
                  ...(dbDoc.metadata || {}),
                  razorpayPaymentId: verification.paymentId,
                  razorpayOrderId: verification.orderId || dbDoc.paymentId,
                  utr: txHash,
                  method: verification.method,
                  source: 'razorpay_poll_verified',
                },
              },
              overrideAccess: true,
            })
            const { invoiceNumber } = await finalizeVerifiedPaymentSettlement({
              payload,
              paymentDoc: dbDoc,
            })
            return Response.json({
              status: 'success',
              invoiceNumber,
              utr: txHash,
              verification,
            })
          }
          return Response.json({ status: 'success', verification })
        }
        if (verification.status === 'failed') {
          return Response.json({ status: 'failed', verification })
        }
      } else if (isLiveExternalGatewayConfigured()) {
        const verification = await defaultPaymentProvider.verifyPayment(paymentId)
        if (verification.status === 'success') {
          if (dbDoc) {
            const { invoiceNumber } = await finalizeVerifiedPaymentSettlement({
              payload,
              paymentDoc: dbDoc,
            })
            return Response.json({
              status: 'success',
              invoiceNumber,
              verification,
            })
          }
          return Response.json({ status: 'success', verification })
        }
      }

      if (dbDoc?.metadata?.verificationStatus === 'pending_verification') {
        return Response.json({ status: 'pending_verification', verification: dbDoc })
      }
    } catch {
      // Continue to provider check
    }

    return Response.json({ status: 'pending' })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Payment verification failed'
    return Response.json({ error: message }, { status: 400 })
  }
}

export async function POST(request: Request) {
  try {
    const user = await appAuth.payloadUser(request)
    if (!user) {
      return Response.json({ error: 'Please sign in to verify payment.' }, { status: 401 })
    }

    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`verify_pay_post:${user.id}_${ip}`, {
      limit: 30,
      windowMs: 60000,
    })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many verification attempts. Please wait.' }, { status: 429 })
    }

    if (!isRazorpayConfigured()) {
      return Response.json(
        { error: 'Razorpay gateway is not configured on this server.' },
        { status: 503 },
      )
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const razorpayOrderId = sanitizeString(body.razorpay_order_id || '', 100)
    const razorpayPaymentId = sanitizeString(body.razorpay_payment_id || '', 100)
    const razorpaySignature = sanitizeString(body.razorpay_signature || '', 200)

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return Response.json(
        { error: 'Missing Razorpay payment confirmation parameters.' },
        { status: 400 },
      )
    }

    const signatureValid = verifyRazorpayCheckoutSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    })

    if (!signatureValid) {
      return Response.json(
        { error: 'Razorpay signature verification failed.' },
        { status: 400 },
      )
    }

    const gstinCheck = validateIndianGstin(body.gstin)
    if (!gstinCheck.valid) {
      return Response.json({ error: gstinCheck.error }, { status: 400 })
    }

    // Confirm captured status & amount directly from Razorpay REST API
    const verification = await razorpayPaymentProvider.verifyPayment(razorpayPaymentId)
    if (verification.status !== 'success') {
      return Response.json(
        {
          error: `Payment status is "${verification.status}". Settlement will complete automatically once captured.`,
          status: verification.status,
        },
        { status: 400 },
      )
    }

    if (verification.orderId && verification.orderId !== razorpayOrderId) {
      return Response.json(
        { error: 'Order mismatch detected during Razorpay verification.' },
        { status: 400 },
      )
    }

    const payload = await getPayloadClient()

    const existing = await payload.find({
      collection: 'payments' as any,
      where: {
        or: [
          { paymentId: { equals: razorpayOrderId } },
          { paymentId: { equals: razorpayPaymentId } },
          { transactionHash: { equals: razorpayPaymentId } },
        ],
      },
      limit: 1,
      overrideAccess: true,
    })

    const txHash = verification.bankRefNumber || razorpayPaymentId
    let paymentDoc: any = existing.docs[0] || null

    if (paymentDoc) {
      if (paymentDoc.status === 'success' || paymentDoc.status === 'completed') {
        return Response.json({
          ok: true,
          status: 'success',
          idempotent: true,
          paymentId: razorpayPaymentId,
          razorpayOrderId,
          orderId: paymentDoc?.metadata?.orderId || razorpayOrderId,
          utr: txHash,
          amount: paymentDoc.amount,
        })
      }

      if (Number(paymentDoc.amount) > 0 && verification.amount + 1 < Number(paymentDoc.amount)) {
        return Response.json(
          { error: 'Paid amount does not match the order total.' },
          { status: 400 },
        )
      }

      paymentDoc = await payload.update({
        collection: 'payments' as any,
        id: paymentDoc.id,
        data: {
          provider: 'razorpay',
          transactionHash: txHash,
          upiId: (verification.raw?.vpa as string) || razorpayPaymentId,
          metadata: {
            ...(paymentDoc.metadata || {}),
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature,
            utr: txHash,
            method: verification.method,
            vpa: verification.raw?.vpa,
            ...(gstinCheck.gstin ? { gstin: gstinCheck.gstin } : {}),
            source: 'razorpay_checkout_verified',
          },
        },
        overrideAccess: true,
      })
    } else {
      let organizationId: string | number | undefined
      try {
        organizationId = await ensureUserOrganization(user as any, payload)
      } catch {
        organizationId = undefined
      }

      const rawCampaignId = body.campaignId as string | number | undefined
      const numericCampaignId = Number(rawCampaignId)
      const totalAmount = verification.amount
      const subtotal = Math.round(totalAmount / 1.18)
      const gstAmount = Math.max(0, totalAmount - subtotal)

      paymentDoc = await payload.create({
        collection: 'payments' as any,
        data: {
          paymentId: razorpayOrderId,
          provider: 'razorpay',
          transactionHash: txHash,
          upiId: (verification.raw?.vpa as string) || razorpayPaymentId,
          amount: totalAmount,
          currency: 'INR',
          status: 'pending',
          ...(Number.isFinite(numericCampaignId) && numericCampaignId > 0
            ? { campaign: numericCampaignId }
            : {}),
          ...(organizationId ? { organization: organizationId } : {}),
          user: user.id,
          metadata: {
            orderId: sanitizeString(body.orderId || razorpayOrderId, 80),
            razorpayOrderId,
            razorpayPaymentId,
            utr: txHash,
            method: verification.method,
            vpa: verification.raw?.vpa,
            slotId: body.slotId,
            campaignName: sanitizeString(body.campaignName || '', 120),
            city: sanitizeString(body.city || '', 60),
            days: Math.max(1, Number(body.days) || 1),
            subtotal,
            gstAmount,
            customerEmail: user.email,
            ...(gstinCheck.gstin ? { gstin: gstinCheck.gstin } : {}),
            source: 'razorpay_checkout_verified',
          },
        },
        overrideAccess: true,
      })
    }

    const { invoiceNumber } = await finalizeVerifiedPaymentSettlement({
      payload,
      paymentDoc,
    })

    return Response.json({
      ok: true,
      status: 'success',
      paymentId: razorpayPaymentId,
      razorpayOrderId,
      orderId: paymentDoc?.metadata?.orderId || razorpayOrderId,
      invoiceNumber,
      utr: txHash,
      amount: paymentDoc.amount,
    })
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : 'Unable to verify Razorpay payment.'
    console.error('[Razorpay Verify Error]', error)
    const safeMessage = /Failed query:|select |insert |update |params:/i.test(rawMessage)
      ? 'Payment was received by Razorpay, but recording settlement encountered a temporary server issue. Automatic webhook sync will complete activation shortly.'
      : rawMessage
    return Response.json({ error: safeMessage }, { status: 400 })
  }
}
