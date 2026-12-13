import crypto from 'crypto'
import type {
  CreatePaymentOrderParams,
  PaymentOrderResult,
  PaymentProvider,
  PaymentStatus,
  PaymentVerificationResult,
  VerifiedWebhookEvent,
  WebhookVerificationOptions,
} from './types'

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1'

export function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
  )
}

export function getRazorpayPublicKeyId(): string {
  return (
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() ||
    process.env.RAZORPAY_KEY_ID?.trim() ||
    ''
  )
}

function getRazorpayAuthHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || ''
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || ''
  if (!keyId || !keySecret) {
    throw new Error('Razorpay API credentials are not configured.')
  }
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`
}

function safeCompareHex(a: string, b: string): boolean {
  if (!a || !b) return false
  const bufA = Buffer.from(a.trim().toLowerCase(), 'utf8')
  const bufB = Buffer.from(b.trim().toLowerCase(), 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function verifyRazorpayCheckoutSignature(params: {
  razorpayOrderId: string
  razorpayPaymentId: string
  razorpaySignature: string
}): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim()
  if (!keySecret) return false
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest('hex')
  return safeCompareHex(expected, params.razorpaySignature)
}

export async function refundRazorpayPayment(params: {
  razorpayPaymentId: string
  amountRupees?: number
  notes?: Record<string, string>
}): Promise<{ id: string; status: string; amountPaise: number }> {
  const auth = getRazorpayAuthHeader()
  const payload: Record<string, unknown> = {}
  if (typeof params.amountRupees === 'number' && params.amountRupees > 0) {
    payload.amount = Math.round(params.amountRupees * 100)
  }
  if (params.notes) {
    payload.notes = params.notes
  }

  const res = await fetch(
    `${RAZORPAY_API_BASE}/payments/${encodeURIComponent(params.razorpayPaymentId)}/refund`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: auth,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    },
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(
      data?.error?.description || data?.error?.reason || `Razorpay refund failed (${res.status})`,
    )
  }
  return {
    id: String(data.id),
    status: String(data.status || 'processed'),
    amountPaise: Number(data.amount || 0),
  }
}

export class RazorpayPaymentProvider implements PaymentProvider {
  readonly name = 'razorpay'

  async createOrder(params: CreatePaymentOrderParams): Promise<PaymentOrderResult> {
    const auth = getRazorpayAuthHeader()
    const amountPaise = Math.round(Number(params.amount) * 100)
    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      throw new Error('Minimum payable order amount is ₹1.00.')
    }

    const notes: Record<string, string> = {
      orderId: params.orderId,
    }
    if (params.metadata) {
      for (const [k, v] of Object.entries(params.metadata)) {
        if (v !== undefined && v !== null && Object.keys(notes).length < 15) {
          notes[k] = String(v).slice(0, 240)
        }
      }
    }

    const res = await fetch(`${RAZORPAY_API_BASE}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: auth,
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: params.currency || 'INR',
        receipt: params.orderId.slice(0, 40),
        notes,
      }),
      signal: AbortSignal.timeout(10000),
    })

    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.id) {
      throw new Error(
        data?.error?.description ||
          data?.error?.reason ||
          `Failed to create Razorpay order (${res.status})`,
      )
    }

    return {
      paymentId: String(data.id), // Razorpay order_... identifier
      razorpayOrderId: String(data.id),
      orderId: params.orderId,
      amount: Math.round(Number(data.amount || amountPaise)) / 100,
      amountPaise: Number(data.amount || amountPaise),
      currency: String(data.currency || 'INR'),
      status: 'created',
      checkoutUrl: params.returnUrl,
    }
  }

  /**
   * Queries either a Razorpay payment ID (`pay_...`) or order ID (`order_...`)
   */
  async verifyPayment(paymentOrOrderId: string): Promise<PaymentVerificationResult> {
    const auth = getRazorpayAuthHeader()

    if (paymentOrOrderId.startsWith('order_')) {
      const res = await fetch(
        `${RAZORPAY_API_BASE}/orders/${encodeURIComponent(paymentOrOrderId)}/payments`,
        {
          headers: { Authorization: auth },
          signal: AbortSignal.timeout(8000),
        },
      )
      const data = await res.json().catch(() => ({}))
      const items = Array.isArray(data?.items) ? data.items : []
      const captured = items.find((p: any) => p.status === 'captured') || items[0]
      if (!captured) {
        return {
          paymentId: paymentOrOrderId,
          orderId: paymentOrOrderId,
          amount: 0,
          amountPaise: 0,
          currency: 'INR',
          status: 'pending',
        }
      }
      return this.mapRazorpayPaymentEntity(captured)
    }

    const res = await fetch(
      `${RAZORPAY_API_BASE}/payments/${encodeURIComponent(paymentOrOrderId)}`,
      {
        headers: { Authorization: auth },
        signal: AbortSignal.timeout(8000),
      },
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.id) {
      return {
        paymentId: paymentOrOrderId,
        orderId: paymentOrOrderId,
        amount: 0,
        amountPaise: 0,
        currency: 'INR',
        status: 'pending',
      }
    }

    // Auto-capture if authorized cleanly and not yet captured
    if (data.status === 'authorized' && data.amount) {
      try {
        const capRes = await fetch(
          `${RAZORPAY_API_BASE}/payments/${encodeURIComponent(data.id)}/capture`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: auth,
            },
            body: JSON.stringify({
              amount: Number(data.amount),
              currency: data.currency || 'INR',
            }),
            signal: AbortSignal.timeout(8000),
          },
        )
        const capData = await capRes.json().catch(() => null)
        if (capRes.ok && capData?.id) {
          return this.mapRazorpayPaymentEntity(capData)
        }
      } catch {}
    }

    return this.mapRazorpayPaymentEntity(data)
  }

  private mapRazorpayPaymentEntity(p: any): PaymentVerificationResult {
    const acquirer = (p.acquirer_data || {}) as Record<string, unknown>
    const bankRef = String(
      acquirer.rrn || acquirer.upi_transaction_id || acquirer.bank_transaction_id || p.id || '',
    )
    return {
      paymentId: String(p.id),
      orderId: String(p.order_id || ''),
      amount: Number(p.amount || 0) / 100,
      amountPaise: Number(p.amount || 0),
      currency: String(p.currency || 'INR'),
      status: this.mapStatus(p.status),
      method: p.method ? String(p.method) : undefined,
      completedAt: p.created_at ? new Date(Number(p.created_at) * 1000).toISOString() : undefined,
      bankRefNumber: bankRef,
      raw: p,
    }
  }

  async verifyWebhook(
    rawBody: string,
    options: WebhookVerificationOptions,
  ): Promise<VerifiedWebhookEvent> {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
    if (!webhookSecret) {
      throw new Error('RAZORPAY_WEBHOOK_SECRET is not configured.')
    }
    if (!options.signatureHeader) {
      throw new Error('Missing x-razorpay-signature header.')
    }

    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex')

    if (!safeCompareHex(expected, options.signatureHeader)) {
      throw new Error('Invalid Razorpay webhook signature.')
    }

    let parsed: any
    try {
      parsed = JSON.parse(rawBody)
    } catch {
      throw new Error('Invalid Razorpay webhook JSON payload.')
    }

    const eventName = String(parsed.event || '')
    const paymentEntity = parsed?.payload?.payment?.entity || null
    const orderEntity = parsed?.payload?.order?.entity || null
    const refundEntity = parsed?.payload?.refund?.entity || null

    const razorpayOrderId = String(
      paymentEntity?.order_id || orderEntity?.id || '',
    )
    const razorpayPaymentId = String(
      paymentEntity?.id || refundEntity?.payment_id || razorpayOrderId || '',
    )
    const notes = {
      ...(orderEntity?.notes || {}),
      ...(paymentEntity?.notes || {}),
      ...(refundEntity?.notes || {}),
    } as Record<string, unknown>

    const acquirer = (paymentEntity?.acquirer_data || {}) as Record<string, unknown>
    const utrOrRef = String(
      acquirer.rrn ||
        acquirer.upi_transaction_id ||
        acquirer.bank_transaction_id ||
        razorpayPaymentId,
    )

    const amountPaise = Number(
      paymentEntity?.amount || orderEntity?.amount_paid || orderEntity?.amount || 0,
    )

    let status: PaymentStatus = 'pending'
    if (eventName === 'payment.captured' || eventName === 'order.paid') {
      status = 'success'
    } else if (eventName === 'payment.failed') {
      status = 'failed'
    } else if (eventName === 'refund.processed') {
      status = 'refunded'
    } else if (eventName === 'refund.created' || eventName === 'refund.failed') {
      status = 'pending'
    } else if (paymentEntity?.status) {
      status = this.mapStatus(paymentEntity.status)
    }

    return {
      event: eventName,
      paymentId: razorpayOrderId || razorpayPaymentId,
      razorpayPaymentId,
      razorpayOrderId,
      orderId: String(notes.orderId || orderEntity?.receipt || razorpayOrderId),
      amount: amountPaise / 100,
      status,
      timestamp: Number(parsed.created_at || Math.floor(Date.now() / 1000)) * 1000,
      deliveryId: options.deliveryId || undefined,
      transactionId: utrOrRef,
      vpa: paymentEntity?.vpa ? String(paymentEntity.vpa) : undefined,
      method: paymentEntity?.method ? String(paymentEntity.method) : undefined,
      metadata: {
        ...notes,
        ...(refundEntity?.id ? { gatewayRefundId: String(refundEntity.id) } : {}),
        ...(refundEntity?.status ? { refundStatus: String(refundEntity.status) } : {}),
      },
      raw: parsed,
    }
  }

  private mapStatus(rawStatus: string): PaymentStatus {
    const s = String(rawStatus || '').toLowerCase()
    if (s === 'captured' || s === 'paid' || s === 'success') return 'success'
    if (s === 'failed' || s === 'cancelled') return 'failed'
    if (s === 'refunded') return 'refunded'
    if (s === 'created') return 'created'
    return 'pending'
  }
}

export const razorpayPaymentProvider = new RazorpayPaymentProvider()
