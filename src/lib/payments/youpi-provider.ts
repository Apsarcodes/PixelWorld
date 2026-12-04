import crypto from 'crypto'
import type {
  PaymentProvider,
  CreatePaymentOrderParams,
  PaymentOrderResult,
  PaymentVerificationResult,
  WebhookVerificationOptions,
  VerifiedWebhookEvent,
  PaymentStatus,
} from './types'

export interface YoupiProviderConfig {
  apiUrl?: string
  merchantId?: string
  apiKey?: string
  webhookSecret?: string
}

export class YoupiPaymentProvider implements PaymentProvider {
  readonly name = 'youpi-pg'
  private readonly apiUrl: string
  private readonly merchantId: string
  private readonly apiKey: string
  private readonly webhookSecret: string

  constructor(config: YoupiProviderConfig = {}) {
    let url =
      config.apiUrl ||
      process.env.YOUPI_API_URL ||
      process.env.PAYMENT_API_URL ||
      'http://localhost:6100'
    while (url.endsWith('/')) url = url.slice(0, -1)
    this.apiUrl = url
    this.merchantId = config.merchantId || process.env.YOUPI_MERCHANT_ID || 'pixelworld_dev_merchant'
    this.apiKey = config.apiKey || process.env.YOUPI_API_KEY || 'youpi_dev_api_key'
    this.webhookSecret =
      config.webhookSecret || process.env.YOUPI_WEBHOOK_SECRET || 'youpi_dev_webhook_secret_32bytes'
  }

  private hasRemoteGateway(): boolean {
    return !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(this.apiUrl)
  }

  /**
   * Dispatches order creation to YouPI-PG
   */
  async createOrder(params: CreatePaymentOrderParams): Promise<PaymentOrderResult> {
    const url = `${this.apiUrl}/api/v1/payments`
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Merchant-Id': this.merchantId,
      'X-Merchant-Key': this.apiKey || this.webhookSecret,
    }

    if (params.idempotencyKey) {
      headers['Idempotency-Key'] = params.idempotencyKey
    }

    const formattedAmount = Number(params.amount).toFixed(2)
    const payload = {
      orderId: params.orderId,
      amount: formattedAmount,
      currency: params.currency || 'INR',
      method: 'UPI',
      returnUrl: params.returnUrl,
      customer: params.customer
        ? {
            name: params.customer.fullName,
            email: params.customer.email,
            phoneNumber: params.customer.phoneNumber,
          }
        : undefined,
      description:
        typeof params.metadata?.campaignName === 'string' && params.metadata.campaignName
          ? `PixelWord Ad: ${params.metadata.campaignName}`
          : `PixelWord Order ${params.orderId}`,
      metadata: params.metadata,
    }

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      })

      if (res.ok) {
        const data = await res.json()
        const merchantVpa = process.env.YOUPI_MERCHANT_VPA || 'rafimmedia-1@oksbi'
        const upiIntentUrl =
          data.upiIntentUrl ||
          `upi://pay?pa=${merchantVpa}&pn=PixelWord&am=${formattedAmount}&cu=INR&tr=${encodeURIComponent(params.orderId)}&tn=${encodeURIComponent(`PixelWord-${params.orderId}`)}`
        return {
          paymentId: data.paymentId || data.id,
          orderId: data.orderId || params.orderId,
          amount: Number(data.amount) || params.amount,
          amountPaise: Number(data.amountPaise) || Math.round(params.amount * 100),
          currency: data.currency || 'INR',
          status: this.mapStatus(data.status),
          checkoutUrl: data.checkoutUrl || `${this.apiUrl}/checkout/${data.paymentId}`,
          upiIntentUrl,
          upiQrString: data.upiQrString || upiIntentUrl,
        }
      }

      if (this.hasRemoteGateway()) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.message || errData.error || `Payment gateway returned HTTP ${res.status}`)
      }
    } catch (err) {
      if (this.hasRemoteGateway()) {
        throw err instanceof Error ? err : new Error('Unable to reach payment gateway.')
      }
      // Local/unconfigured fallback: direct merchant VPA UPI QR
      const merchantVpa = process.env.YOUPI_MERCHANT_VPA || 'rafimmedia-1@oksbi'
      const upiIntentUrl = `upi://pay?pa=${merchantVpa}&pn=PixelWord&am=${formattedAmount}&cu=INR&tr=${encodeURIComponent(params.orderId)}&tn=${encodeURIComponent(`PixelWord-${params.orderId}`)}`
      const paymentId = `youpi_${crypto.randomBytes(8).toString('hex')}`
      return {
        paymentId,
        orderId: params.orderId,
        amount: params.amount,
        amountPaise: Math.round(params.amount * 100),
        currency: params.currency || 'INR',
        status: 'pending',
        checkoutUrl: `${params.returnUrl}${params.returnUrl.includes('?') ? '&' : '?'}paymentId=${paymentId}&orderId=${params.orderId}`,
        upiIntentUrl,
        upiQrString: upiIntentUrl,
      }
    }

    throw new Error('Payment gateway returned an unexpected response')
  }

  /**
   * Queries payment status directly from YouPI-PG
   */
  async verifyPayment(paymentId: string): Promise<PaymentVerificationResult> {
    const url = `${this.apiUrl}/api/v1/payments/${encodeURIComponent(paymentId)}`
    const headers: Record<string, string> = {
      'X-Merchant-Id': this.merchantId,
      'X-Merchant-Key': this.apiKey || this.webhookSecret,
    }

    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(5000) })
      if (res.ok) {
        const data = await res.json()
        return {
          paymentId: data.paymentId || paymentId,
          orderId: data.orderId,
          amount: Number(data.amount),
          amountPaise: Number(data.amountPaise),
          currency: data.currency || 'INR',
          status: this.mapStatus(data.status),
          method: data.method,
          completedAt: data.completedAt,
          bankRefNumber: data.utr || data.bankRefNumber || data.rrn,
          raw: data,
        }
      }
    } catch {
      // Live query failed or awaiting bank settlement
    }

    return {
      paymentId,
      orderId: `ORDER-${paymentId}`,
      amount: 0,
      amountPaise: 0,
      currency: 'INR',
      status: 'pending',
    }
  }

  /**
   * Verifies incoming webhook authenticity using HMAC-SHA256 signature
   * and timestamp freshness window
   */
  async verifyWebhook(
    rawBody: string,
    options: WebhookVerificationOptions,
  ): Promise<VerifiedWebhookEvent> {
    const { signatureHeader, timestampHeader, deliveryId, toleranceMs = 2 * 60 * 60 * 1000 } = options

    if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
      throw new Error('Invalid signature header format. Expected sha256=...')
    }

    const expectedSignature = signatureHeader.replace('sha256=', '').trim()

    // Check timestamp freshness if supplied
    if (timestampHeader) {
      const tsNum = Number(timestampHeader)
      if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > toleranceMs) {
        throw new Error('Webhook timestamp is outside tolerance window (possible replay attack).')
      }
    }

    // Verify HMAC-SHA256 against raw body or timestamped payload
    const matchesRaw = this.verifyHmac(rawBody, this.webhookSecret, expectedSignature)
    const matchesTimestamped =
      timestampHeader !== null &&
      timestampHeader !== undefined &&
      this.verifyHmac(`${timestampHeader}.${rawBody}`, this.webhookSecret, expectedSignature)

    if (!matchesRaw && !matchesTimestamped) {
      throw new Error('Webhook HMAC signature mismatch.')
    }

    const parsed = JSON.parse(rawBody)

    // Verify deliveryId deduplication if supplied
    if (deliveryId && parsed.deliveryId && String(deliveryId) !== String(parsed.deliveryId)) {
      throw new Error('Webhook deliveryId header mismatch.')
    }

    const resolvedStatus = this.mapStatus(parsed.status || parsed.event)

    return {
      event: parsed.event || 'payment.success',
      paymentId: parsed.paymentId || parsed.id,
      orderId: parsed.orderId,
      amount: Number(parsed.amount),
      status: resolvedStatus,
      timestamp: Number(parsed.timestamp) || Date.now(),
      deliveryId: parsed.deliveryId || deliveryId || undefined,
      transactionId: parsed.utr || parsed.bankRefNumber || parsed.transactionId || undefined,
      metadata: parsed.metadata && typeof parsed.metadata === 'object' ? parsed.metadata : undefined,
      raw: parsed,
    }
  }

  private verifyHmac(payload: string, secret: string, expectedHash: string): boolean {
    const hmac = crypto.createHmac('sha256', secret)
    hmac.update(payload)
    const calculatedHash = hmac.digest('hex')

    if (calculatedHash.length !== expectedHash.length) return false
    return crypto.timingSafeEqual(Buffer.from(calculatedHash), Buffer.from(expectedHash))
  }

  private mapStatus(status: unknown): PaymentStatus {
    const s = String(status || '').toUpperCase()
    if (
      s === 'SUCCESS' ||
      s === 'OBSERVED_SUCCESS' ||
      s === 'RECONCILED' ||
      s === 'PAID' ||
      s === 'COMPLETED'
    ) {
      return 'success'
    }
    if (s === 'FAILED' || s === 'ERROR' || s === 'CANCELLED') return 'failed'
    if (s === 'EXPIRED') return 'expired'
    if (s === 'REFUNDED') return 'refunded'
    return 'pending'
  }
}

export const defaultPaymentProvider = new YoupiPaymentProvider()
