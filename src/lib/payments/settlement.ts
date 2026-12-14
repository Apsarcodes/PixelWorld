import type { Payload } from 'payload'
import { sendOrderConfirmationEmail } from '@/lib/email/resend'
import { isRazorpayConfigured } from './razorpay-provider'

const INVALID_UTRS = new Set([
  '000000000000',
  '111111111111',
  '222222222222',
  '333333333333',
  '444444444444',
  '555555555555',
  '666666666666',
  '777777777777',
  '888888888888',
  '999999999999',
  '123456789012',
  '012345678901',
  '987654321098',
])

export function validateUpiUtr(rawUtr: unknown): { valid: boolean; utr: string; error?: string } {
  const utr = String(rawUtr ?? '').trim()
  if (!/^\d{12}$/.test(utr)) {
    return {
      valid: false,
      utr,
      error: 'Please enter a valid 12-digit numeric UPI UTR / Reference number from your payment app.',
    }
  }
  if (/^(\d)\1{11}$/.test(utr) || INVALID_UTRS.has(utr)) {
    return {
      valid: false,
      utr,
      error: 'Please enter the genuine 12-digit UTR number from your bank or UPI transaction receipt.',
    }
  }
  return { valid: true, utr }
}

export function isLiveExternalGatewayConfigured(): boolean {
  if (isRazorpayConfigured()) return true
  const url = process.env.YOUPI_API_URL || process.env.PAYMENT_API_URL
  if (!url) return false
  return !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(url.trim())
}

export async function finalizeVerifiedPaymentSettlement({
  payload,
  paymentDoc,
  verifiedByEmail,
}: {
  payload: Payload
  paymentDoc: any
  verifiedByEmail?: string
}): Promise<{ invoiceNumber: string }> {
  const meta = (paymentDoc?.metadata || {}) as Record<string, any>
  const totalAmount = Number(paymentDoc?.amount) || 0
  const subtotal = Number(meta.subtotal) || Math.round(totalAmount / 1.18)
  const gstAmount = Number(meta.gstAmount) || Math.max(0, totalAmount - subtotal)
  const campaignId =
    paymentDoc?.campaign && typeof paymentDoc.campaign === 'object'
      ? paymentDoc.campaign.id
      : paymentDoc?.campaign
  const organizationId =
    paymentDoc?.organization && typeof paymentDoc.organization === 'object'
      ? paymentDoc.organization.id
      : paymentDoc?.organization
  const userObj =
    paymentDoc?.user && typeof paymentDoc.user === 'object' ? paymentDoc.user : null
  const userId = userObj ? userObj.id : paymentDoc?.user
  const slotId = meta.slotId
  const utr = String(paymentDoc?.transactionHash || meta.utr || paymentDoc?.paymentId || '')

  // 1. Mark payment success
  await payload.update({
    collection: 'payments' as any,
    id: paymentDoc.id,
    data: {
      status: 'success',
      verifiedAt: new Date().toISOString(),
      metadata: {
        ...meta,
        verificationStatus: 'verified',
        ...(verifiedByEmail ? { verifiedBy: verifiedByEmail } : {}),
      },
    },
    overrideAccess: true,
  })

  // 2. Avoid duplicate paid invoice for the same payment
  let invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`
  try {
    const existingInv = await payload.find({
      collection: 'invoices' as any,
      where: { payment: { equals: paymentDoc.id } },
      limit: 1,
      overrideAccess: true,
    })
    if (existingInv.docs.length > 0) {
      invoiceNumber = (existingInv.docs[0] as any).invoiceNumber || invoiceNumber
    } else if (userId) {
      await payload.create({
        collection: 'invoices' as any,
        data: {
          invoiceNumber,
          ...(organizationId ? { organization: organizationId } : {}),
          user: userId,
          ...(campaignId ? { campaign: campaignId } : {}),
          payment: paymentDoc.id,
          amount: subtotal,
          tax: gstAmount,
          totalAmount,
          currency: 'INR',
          status: 'paid',
          issuedAt: new Date().toISOString(),
          paidAt: new Date().toISOString(),
        },
        overrideAccess: true,
      })
    }
  } catch (invErr) {
    console.warn('[Payment Settlement] Invoice creation note:', invErr)
  }

  // 3. Publish campaign so it goes live for exact paid duration (1d = 24 hours from settlement)
  if (campaignId) {
    try {
      const durationDays = Math.max(1, Number(meta.days || meta.durationDays) || 1)
      const nowMs = Date.now()
      const startsAtIso = new Date(nowMs).toISOString()
      const endsAtIso = new Date(nowMs + durationDays * 24 * 60 * 60 * 1000).toISOString()
      await payload.update({
        collection: 'campaigns',
        id: campaignId,
        data: {
          _status: 'published',
          startsAt: startsAtIso,
          endsAt: endsAtIso,
        } as any,
        overrideAccess: true,
      })
    } catch (campErr) {
      console.warn('[Payment Settlement] Campaign publish note:', campErr)
    }
  }

  // 4. Mark inventory slot occupied ONLY if a valid DB slot exists AND belongs to the booked city
  if (slotId) {
    try {
      const existingSlot = (await payload.findByID({
        collection: 'inventory-slots' as any,
        id: slotId,
        depth: 1,
        overrideAccess: true,
      })) as any

      const slotCityObj =
        existingSlot?.city && typeof existingSlot.city === 'object' ? existingSlot.city : null
      const slotCityNorm = String(slotCityObj?.slug || slotCityObj?.name || '')
        .toLowerCase()
        .replace(/\s+ncr$/i, '')
        .trim()
      const metaCityNorm = String(meta.city || '')
        .toLowerCase()
        .replace(/\s+ncr$/i, '')
        .trim()

      const cityMatches =
        !metaCityNorm ||
        !slotCityNorm ||
        slotCityNorm === metaCityNorm ||
        slotCityNorm.includes(metaCityNorm) ||
        metaCityNorm.includes(slotCityNorm)

      if (existingSlot && cityMatches) {
        await payload.update({
          collection: 'inventory-slots' as any,
          id: existingSlot.id,
          data: {
            status: 'occupied',
            ...(campaignId ? { activeCampaign: campaignId } : {}),
          },
          overrideAccess: true,
        })
      }
    } catch (slotErr) {
      console.warn('[Payment Settlement] Slot status note:', slotErr)
    }
  }

  // 5. Notify user
  if (userId) {
    try {
      const refText = utr ? ` (Ref: ${utr})` : ''
      await payload.create({
        collection: 'notifications' as any,
        data: {
          user: userId,
          ...(organizationId ? { organization: organizationId } : {}),
          title: 'Payment Verified & Ad Live',
          message: `Your payment${refText} of ₹${totalAmount.toLocaleString('en-IN')} has been verified. Your campaign #${campaignId || ''} is now LIVE on the canvas!`,
          type: 'success',
          read: false,
        },
        overrideAccess: true,
      })
    } catch {}
  }

  // 6. Resolve email recipient and send GST invoice via Resend
  let recipientEmail = userObj?.email || meta.customerEmail
  let customerName = userObj?.firstName || ''
  if (!recipientEmail && userId) {
    try {
      const userDoc = await payload.findByID({
        collection: 'users',
        id: userId,
        overrideAccess: true,
      })
      recipientEmail = userDoc?.email
      customerName = (userDoc as any)?.firstName || ''
    } catch {}
  }

  if (recipientEmail) {
    sendOrderConfirmationEmail({
      to: recipientEmail,
      customerName: customerName || recipientEmail.split('@')[0],
      invoiceNumber,
      campaignName: String(meta.campaignName || `Campaign #${campaignId || ''}`),
      city: String(meta.city || 'India'),
      days: Number(meta.days) || 1,
      subtotal,
      gstAmount,
      totalAmount,
      utr: utr || undefined,
      gstin: meta.gstin ? String(meta.gstin) : undefined,
    }).catch((err) => console.error('[Order Confirmation Email Error]', err))
  }

  // 7. Write immutable audit log
  try {
    await payload.create({
      collection: 'audit-logs' as any,
      data: {
        actorType: verifiedByEmail ? 'admin' : 'system',
        actorId: verifiedByEmail || 'payment-gateway',
        actorEmail: verifiedByEmail || 'system@pixelword.in',
        action: 'payment.verified',
        resourceType: 'payment',
        resourceId: String(paymentDoc.id),
        changes: {
          paymentId: paymentDoc.paymentId,
          utr,
          amount: totalAmount,
          campaignId,
          invoiceNumber,
        },
        status: 'success',
      },
      overrideAccess: true,
    })
  } catch {}

  return { invoiceNumber }
}
