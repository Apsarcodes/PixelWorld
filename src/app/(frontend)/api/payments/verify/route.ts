import { appAuth } from '@/lib/app-auth'
import { defaultPaymentProvider } from '@/lib/payments/youpi-provider'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import {
  finalizeVerifiedPaymentSettlement,
  isLiveExternalGatewayConfigured,
} from '@/lib/payments/settlement'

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
      const { getPayloadClient } = await import('@/lib/payload')
      const payload = await getPayloadClient()
      const existing = await payload.find({
        collection: 'payments' as any,
        where: { paymentId: { equals: paymentId } },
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

      if (isLiveExternalGatewayConfigured()) {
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

    const verification = await defaultPaymentProvider.verifyPayment(paymentId)
    return Response.json({ status: verification.status, verification })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Payment verification failed'
    return Response.json({ error: message }, { status: 400 })
  }
}
