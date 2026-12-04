import crypto from 'crypto'
import { defaultPaymentProvider } from './youpi-provider'
import {
  finalizeVerifiedPaymentSettlement,
  isLiveExternalGatewayConfigured,
} from './settlement'
import type { PaymentProvider, PaymentOrderResult } from './types'
import { calculateDynamicPrice, type PricingOptions, type SizeCategory } from '@/lib/pricing'

export interface InitiateBookingParams {
  userId: string | number
  organizationId: string | number
  campaignId: string | number
  campaignName?: string
  slotId: string | number
  durationDays?: number
  sizeCategory?: SizeCategory
  city?: string
  width?: number
  height?: number
  addons?: {
    whatsappCta?: boolean
    verifiedBadge?: boolean
    priorityPlacement?: boolean
    analyticsPro?: boolean
  }
  returnUrl: string
  gstin?: string
  customer?: {
    fullName?: string
    phoneNumber?: string
    email?: string
  }
}

export interface BookingOrderResult {
  orderId: string
  paymentId: string
  checkoutUrl: string
  upiIntentUrl?: string
  upiQrString?: string
  liveGateway: boolean
  amount: number
  subtotal: number
  gstAmount: number
  durationDays: number
  expiresAt: string
}

export class PaymentService {
  constructor(private readonly provider: PaymentProvider = defaultPaymentProvider) {}

  /**
   * Calculates tamper-proof pricing strictly on the server
   */
  calculatePrice(options: PricingOptions = {}): {
    subtotal: number
    gstAmount: number
    totalAmount: number
    durationDays: number
  } {
    const breakdown = calculateDynamicPrice(options)
    return {
      subtotal: breakdown.subtotal,
      gstAmount: breakdown.gstAmount,
      totalAmount: breakdown.totalAmount,
      durationDays: breakdown.durationDays,
    }
  }

  /**
   * Initiates a booking order with a 15-minute lock and records a pending payment row
   */
  async initiateBooking(params: InitiateBookingParams): Promise<BookingOrderResult> {
    const pricing = this.calculatePrice({
      city: params.city,
      sizeCategory: params.sizeCategory,
      durationDays: params.durationDays,
      width: params.width,
      height: params.height,
      addons: params.addons,
    })
    const { totalAmount, subtotal, gstAmount, durationDays } = pricing

    const orderId = `PW-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
    const idempotencyKey = `idemp_${orderId}`
    const lockExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
    const liveGateway = isLiveExternalGatewayConfigured()

    const orderMetadata: Record<string, unknown> = {
      orderId,
      campaignId: params.campaignId,
      campaignName: params.campaignName || `Campaign #${params.campaignId}`,
      slotId: params.slotId,
      city: params.city || 'Chennai',
      days: durationDays,
      durationDays,
      subtotal,
      gstAmount,
      organizationId: params.organizationId,
      userId: params.userId,
      customerEmail: params.customer?.email,
      lockExpiresAt,
      merchantVpa: process.env.YOUPI_MERCHANT_VPA || 'rafimmedia-1@oksbi',
      source: liveGateway ? 'youpi_pg_live' : 'upi_direct_fallback',
      ...(params.gstin ? { gstin: params.gstin } : {}),
    }

    const orderResult: PaymentOrderResult = await this.provider.createOrder({
      orderId,
      amount: totalAmount,
      currency: 'INR',
      returnUrl: params.returnUrl,
      customer: params.customer,
      idempotencyKey,
      metadata: orderMetadata,
    })

    // Persist pending payment row immediately so gateway webhooks & polling match cleanly
    try {
      const { getPayloadClient } = await import('@/lib/payload')
      const payload = await getPayloadClient()

      const existing = await payload.find({
        collection: 'payments' as any,
        where: { paymentId: { equals: orderResult.paymentId } },
        limit: 1,
        overrideAccess: true,
      })

      if (existing.docs.length === 0) {
        const numericCampaignId = Number(params.campaignId)
        await payload.create({
          collection: 'payments' as any,
          data: {
            paymentId: orderResult.paymentId,
            provider: 'youpi-pg',
            amount: totalAmount,
            currency: 'INR',
            status: 'pending',
            ...(Number.isFinite(numericCampaignId) && numericCampaignId > 0
              ? { campaign: numericCampaignId }
              : {}),
            ...(params.organizationId ? { organization: params.organizationId } : {}),
            ...(params.userId ? { user: params.userId } : {}),
            metadata: {
              ...orderMetadata,
              verificationStatus: liveGateway ? 'awaiting_gateway' : 'awaiting_utr',
            },
          },
          overrideAccess: true,
        })
      }
    } catch (persistErr) {
      console.warn(
        '[PaymentService] Pending payment pre-create notice:',
        persistErr instanceof Error ? persistErr.message : persistErr,
      )
    }

    return {
      orderId,
      paymentId: orderResult.paymentId,
      checkoutUrl: orderResult.checkoutUrl,
      upiIntentUrl: orderResult.upiIntentUrl,
      upiQrString: orderResult.upiQrString,
      liveGateway,
      amount: totalAmount,
      subtotal,
      gstAmount,
      durationDays,
      expiresAt: lockExpiresAt,
    }
  }

  /**
   * Processes verified payment webhooks idempotently and triggers full settlement
   */
  async processWebhook(
    rawBody: string,
    signatureHeader: string,
    timestampHeader?: string | number | null,
    deliveryId?: string | null,
  ) {
    const verifiedEvent = await this.provider.verifyWebhook(rawBody, {
      signatureHeader,
      timestampHeader,
      deliveryId,
    })

    const { getPayloadClient } = await import('@/lib/payload')
    const payload = await getPayloadClient()
    const meta = (verifiedEvent.metadata || {}) as Record<string, any>

    // Lookup existing pending payment created during checkout
    let paymentDoc: any = null
    try {
      const found = await payload.find({
        collection: 'payments' as any,
        where: { paymentId: { equals: verifiedEvent.paymentId } },
        limit: 1,
        overrideAccess: true,
      })
      if (found.docs.length > 0) paymentDoc = found.docs[0]
    } catch {}

    if (verifiedEvent.status === 'success') {
      if (paymentDoc && (paymentDoc.status === 'success' || paymentDoc.status === 'completed')) {
        return {
          success: true,
          idempotent: true,
          orderId: verifiedEvent.orderId,
          paymentId: verifiedEvent.paymentId,
          status: verifiedEvent.status,
          timestamp: verifiedEvent.timestamp,
        }
      }

      const utrValue = verifiedEvent.transactionId || `UPI-${Date.now()}`

      if (paymentDoc) {
        paymentDoc = await payload.update({
          collection: 'payments' as any,
          id: paymentDoc.id,
          data: {
            transactionHash: utrValue,
            upiId: utrValue,
            metadata: {
              ...(paymentDoc.metadata || {}),
              ...meta,
              utr: utrValue,
              source: 'youpi_pg_webhook',
            },
          },
          overrideAccess: true,
        })
      } else {
        const numericCampaignId = Number(meta.campaignId)
        paymentDoc = await payload.create({
          collection: 'payments' as any,
          data: {
            paymentId: verifiedEvent.paymentId,
            provider: 'youpi-pg',
            transactionHash: utrValue,
            upiId: utrValue,
            amount: verifiedEvent.amount,
            currency: 'INR',
            status: 'pending',
            ...(Number.isFinite(numericCampaignId) && numericCampaignId > 0
              ? { campaign: numericCampaignId }
              : {}),
            ...(meta.organizationId ? { organization: meta.organizationId } : {}),
            ...(meta.userId ? { user: meta.userId } : {}),
            metadata: {
              ...meta,
              orderId: verifiedEvent.orderId,
              utr: utrValue,
              source: 'youpi_pg_webhook',
            },
          },
          overrideAccess: true,
        })
      }

      if (meta.reservationCode) {
        try {
          await payload.update({
            collection: 'reservations' as any,
            where: { reservationCode: { equals: meta.reservationCode } },
            data: { status: 'confirmed' },
            overrideAccess: true,
          })
        } catch {}
      }

      await finalizeVerifiedPaymentSettlement({
        payload,
        paymentDoc,
      })
    } else if (verifiedEvent.status === 'failed' || verifiedEvent.status === 'expired') {
      if (paymentDoc && paymentDoc.status !== 'success') {
        await payload.update({
          collection: 'payments' as any,
          id: paymentDoc.id,
          data: {
            status: 'failed',
            metadata: {
              ...(paymentDoc.metadata || {}),
              ...meta,
              verificationStatus: verifiedEvent.status,
            },
          },
          overrideAccess: true,
        })
      }

      const slotId = paymentDoc?.metadata?.slotId || meta.slotId
      if (slotId) {
        try {
          const slot = (await payload.findByID({
            collection: 'inventory-slots' as any,
            id: slotId,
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
    }

    return {
      success: true,
      orderId: verifiedEvent.orderId,
      paymentId: verifiedEvent.paymentId,
      status: verifiedEvent.status,
      timestamp: verifiedEvent.timestamp,
    }
  }
}

export const paymentService = new PaymentService()
