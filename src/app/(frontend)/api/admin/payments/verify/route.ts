import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { isOwnerEmail } from '@/constants/auth'
import { finalizeVerifiedPaymentSettlement } from '@/lib/payments/settlement'
import { sanitizeString } from '@/lib/security'
import { sendPaymentRejectedEmail } from '@/lib/email/resend'

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`admin_verify_pay:${ip}`, { limit: 30, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests' }, { status: 429 })
    }

    const user = await appAuth.payloadUser(request)
    const isAdmin =
      user &&
      ((user as any).role === 'admin' ||
        (user as any).collection === 'admins' ||
        isOwnerEmail(user.email))

    if (!isAdmin) {
      return Response.json({ error: 'Forbidden. Admin privileges required.' }, { status: 403 })
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const paymentId = String(body.paymentId || '').trim()
    const decision = body.decision === 'reject' ? 'reject' : body.decision === 'approve' ? 'approve' : null
    const note = sanitizeString(body.note || '', 300)

    if (!paymentId || !decision) {
      return Response.json(
        { error: 'Payment ID and decision ("approve" or "reject") are required.' },
        { status: 400 },
      )
    }

    const payload = await getPayloadClient()

    const paymentResult = await payload.find({
      collection: 'payments' as any,
      where: {
        or: [
          { id: { equals: paymentId } },
          { paymentId: { equals: paymentId } },
          { transactionHash: { equals: paymentId } },
        ],
      },
      limit: 1,
      overrideAccess: true,
      depth: 1,
    })

    const paymentDoc = paymentResult.docs[0] as any
    if (!paymentDoc) {
      return Response.json({ error: 'Payment record not found.' }, { status: 404 })
    }

    if (paymentDoc.status === 'success' && decision === 'approve') {
      return Response.json({ ok: true, message: 'Payment is already verified.' })
    }

    if (decision === 'approve') {
      const { invoiceNumber } = await finalizeVerifiedPaymentSettlement({
        payload,
        paymentDoc,
        verifiedByEmail: user.email,
      })
      return Response.json({
        ok: true,
        status: 'success',
        invoiceNumber,
        message: `Payment verified and campaign activated! GST Invoice ${invoiceNumber} generated.`,
      })
    }

    // Reject flow: mark failed, release reserved slot, notify user, keep campaign in draft
    const meta = (paymentDoc.metadata || {}) as Record<string, any>
    await payload.update({
      collection: 'payments' as any,
      id: paymentDoc.id,
      data: {
        status: 'failed',
        metadata: {
          ...meta,
          verificationStatus: 'rejected',
          rejectedBy: user.email,
          rejectedAt: new Date().toISOString(),
          rejectionReason: note || 'Payment settlement could not be verified with the gateway.',
        },
      },
      overrideAccess: true,
    })

    if (meta.slotId) {
      try {
        await payload.update({
          collection: 'inventory-slots' as any,
          id: meta.slotId,
          data: { status: 'available', reservedBy: null, reservedUntil: null },
          overrideAccess: true,
        })
      } catch {}
    }

    const recipientUserId =
      paymentDoc.user && typeof paymentDoc.user === 'object' ? paymentDoc.user.id : paymentDoc.user
    const recipientOrgId =
      paymentDoc.organization && typeof paymentDoc.organization === 'object'
        ? paymentDoc.organization.id
        : paymentDoc.organization

    if (recipientUserId) {
      try {
        await payload.create({
          collection: 'notifications' as any,
          data: {
            user: recipientUserId,
            ...(recipientOrgId ? { organization: recipientOrgId } : {}),
            title: 'Payment Verification Failed',
            message:
              note ||
              `We could not verify transaction ${paymentDoc.transactionHash || paymentDoc.paymentId || ''} with gateway settlement. Your campaign remains a draft.`,
            type: 'warning',
            read: false,
          },
          overrideAccess: true,
        })
      } catch {}
    }

    let rejectEmail =
      (paymentDoc.user && typeof paymentDoc.user === 'object' ? paymentDoc.user.email : null) ||
      meta.customerEmail
    let rejectName =
      (paymentDoc.user && typeof paymentDoc.user === 'object' ? paymentDoc.user.firstName : null) || ''
    if (!rejectEmail && recipientUserId) {
      try {
        const u = (await payload.findByID({ collection: 'users', id: recipientUserId, overrideAccess: true })) as any
        rejectEmail = u?.email
        rejectName = u?.firstName || ''
      } catch {}
    }
    if (rejectEmail) {
      sendPaymentRejectedEmail({
        to: rejectEmail,
        customerName: rejectName || rejectEmail.split('@')[0],
        paymentId: paymentDoc.paymentId,
        utr: paymentDoc.transactionHash || meta.utr,
        amount: Number(paymentDoc.amount) || 0,
        reason: note || undefined,
      }).catch(() => {})
    }

    try {
      await payload.create({
        collection: 'audit-logs' as any,
        data: {
          actorType: 'admin',
          actorId: user.email,
          actorEmail: user.email,
          action: 'payment.rejected',
          resourceType: 'payment',
          resourceId: String(paymentDoc.id),
          changes: { utr: paymentDoc.transactionHash, reason: note },
          status: 'success',
        },
        overrideAccess: true,
      })
    } catch {}

    return Response.json({
      ok: true,
      status: 'failed',
      message: 'Payment marked as unverified/rejected and slot released.',
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to process payment verification.'
    return Response.json({ error: message }, { status: 400 })
  }
}
