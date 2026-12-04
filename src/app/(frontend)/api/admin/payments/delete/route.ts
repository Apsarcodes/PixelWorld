import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { isOwnerEmail } from '@/constants/auth'

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`admin_delete_pay:${ip}`, { limit: 30, windowMs: 60000 })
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
    if (!paymentId) {
      return Response.json({ error: 'Payment ID is required.' }, { status: 400 })
    }

    const payload = await getPayloadClient()

    const paymentResult = await payload.find({
      collection: 'payments' as any,
      where: {
        or: [
          { id: { equals: paymentId } },
          { paymentId: { equals: paymentId } },
        ],
      },
      limit: 1,
      overrideAccess: true,
    })

    const paymentDoc = paymentResult.docs[0] as any
    if (!paymentDoc) {
      return Response.json({ error: 'Payment record not found.' }, { status: 404 })
    }

    // Delete any linked invoices first
    try {
      const linkedInvoices = await payload.find({
        collection: 'invoices' as any,
        where: { payment: { equals: paymentDoc.id } },
        limit: 20,
        overrideAccess: true,
      })
      for (const inv of linkedInvoices.docs) {
        await payload.delete({
          collection: 'invoices' as any,
          id: inv.id,
          overrideAccess: true,
        })
      }
    } catch {}

    // Release any slot only temporarily reserved for this payment
    const meta = (paymentDoc.metadata || {}) as Record<string, any>
    if (meta.slotId) {
      try {
        const slot = (await payload.findByID({
          collection: 'inventory-slots' as any,
          id: meta.slotId,
          overrideAccess: true,
        })) as any
        if (slot && slot.status === 'reserved' && !slot.activeCampaign) {
          await payload.update({
            collection: 'inventory-slots' as any,
            id: slot.id,
            data: { status: 'available', reservedBy: null, reservedUntil: null },
            overrideAccess: true,
          })
        }
      } catch {}
    }

    await payload.delete({
      collection: 'payments' as any,
      id: paymentDoc.id,
      overrideAccess: true,
    })

    try {
      await payload.create({
        collection: 'audit-logs' as any,
        data: {
          action: 'payment.deleted',
          actorId: String(user.id),
          actorEmail: user.email,
          resourceType: 'payments',
          resourceId: String(paymentDoc.id),
          status: 'success',
          changes: {
            paymentId: paymentDoc.paymentId,
            amount: paymentDoc.amount,
            previousStatus: paymentDoc.status,
          },
        },
        overrideAccess: true,
      })
    } catch {}

    return Response.json({
      ok: true,
      message: `Removed payment ${paymentDoc.paymentId || `#${paymentDoc.id}`} cleanly.`,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to delete payment record'
    return Response.json({ error: message }, { status: 500 })
  }
}
