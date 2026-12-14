import { appAuth } from '@/lib/app-auth'
import { isOwnerEmail } from '@/constants/auth'
import { getPayloadClient } from '@/lib/payload'
import { generateGstInvoicePdfBuffer } from '@/lib/pdf/invoice-generator'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'

function extractRelationId(rel: any): string | number | null {
  if (!rel) return null
  if (typeof rel === 'object' && 'id' in rel) return rel.id
  return rel
}

export async function GET(request: Request) {
  try {
    const user = await appAuth.payloadUser(request)
    if (!user) {
      return Response.json({ error: 'Please sign in to download invoices.' }, { status: 401 })
    }

    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`invoice_pdf:${user.id}_${ip}`, {
      limit: 60,
      windowMs: 60000,
    })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests' }, { status: 429 })
    }

    const { searchParams } = new URL(request.url)
    const invoiceNumber = searchParams.get('invoiceNumber')?.trim() || ''
    const campaignId = searchParams.get('campaignId')?.trim() || ''
    const paymentIdParam = searchParams.get('paymentId')?.trim() || ''
    const inlineMode = searchParams.get('disposition') === 'inline'

    if (!invoiceNumber && !campaignId && !paymentIdParam) {
      return Response.json(
        { error: 'Specify invoiceNumber, campaignId, or paymentId.' },
        { status: 400 },
      )
    }

    const isAdmin =
      (user as any).role === 'admin' ||
      (user as any).collection === 'admins' ||
      isOwnerEmail(user.email)

    const payload = await getPayloadClient()

    let invDoc: any = null
    let payDoc: any = null
    let campDoc: any = null

    // 1. Lookup invoice by invoiceNumber, campaign, or payment
    if (invoiceNumber) {
      const invRes = await payload.find({
        collection: 'invoices' as any,
        where: { invoiceNumber: { equals: invoiceNumber } },
        limit: 1,
        depth: 2,
        overrideAccess: true,
      })
      invDoc = invRes.docs[0] || null
    }

    if (!invDoc && campaignId) {
      const numCamp = Number(campaignId)
      const invRes = await payload.find({
        collection: 'invoices' as any,
        where: { campaign: { equals: Number.isFinite(numCamp) ? numCamp : campaignId } },
        limit: 1,
        sort: '-createdAt',
        depth: 2,
        overrideAccess: true,
      })
      invDoc = invRes.docs[0] || null
    }

    if (!invDoc && paymentIdParam) {
      const payRes = await payload.find({
        collection: 'payments' as any,
        where: {
          or: [
            { paymentId: { equals: paymentIdParam } },
            { transactionHash: { equals: paymentIdParam } },
            ...(Number.isFinite(Number(paymentIdParam))
              ? [{ id: { equals: Number(paymentIdParam) } }]
              : []),
          ],
        },
        limit: 1,
        depth: 2,
        overrideAccess: true,
      })
      payDoc = payRes.docs[0] || null
      if (payDoc) {
        const invRes = await payload.find({
          collection: 'invoices' as any,
          where: { payment: { equals: payDoc.id } },
          limit: 1,
          depth: 2,
          overrideAccess: true,
        })
        invDoc = invRes.docs[0] || null
      }
    }

    // Fallback: lookup paid payment by campaignId if invoice record missing
    if (!invDoc && !payDoc && campaignId) {
      const numCamp = Number(campaignId)
      const payRes = await payload.find({
        collection: 'payments' as any,
        where: {
          and: [
            { campaign: { equals: Number.isFinite(numCamp) ? numCamp : campaignId } },
            { status: { in: ['success', 'completed'] } },
          ],
        },
        limit: 1,
        sort: '-createdAt',
        depth: 2,
        overrideAccess: true,
      })
      payDoc = payRes.docs[0] || null
    }

    if (!invDoc && !payDoc) {
      return Response.json({ error: 'Invoice not found.' }, { status: 404 })
    }

    // Extract linked documents cleanly
    if (invDoc) {
      if (!payDoc && invDoc.payment) {
        if (typeof invDoc.payment === 'object') {
          payDoc = invDoc.payment
        } else {
          payDoc = await payload
            .findByID({ collection: 'payments' as any, id: invDoc.payment, depth: 1, overrideAccess: true })
            .catch(() => null)
        }
      }
      if (invDoc.campaign) {
        campDoc =
          typeof invDoc.campaign === 'object'
            ? invDoc.campaign
            : await payload
                .findByID({ collection: 'campaigns', id: invDoc.campaign, depth: 1, overrideAccess: true })
                .catch(() => null)
      }
    }

    if (!campDoc && payDoc?.campaign) {
      campDoc =
        typeof payDoc.campaign === 'object'
          ? payDoc.campaign
          : await payload
              .findByID({ collection: 'campaigns', id: payDoc.campaign, depth: 1, overrideAccess: true })
              .catch(() => null)
    }

    // Verify ownership (owner user or admin)
    const ownerId =
      extractRelationId(invDoc?.user) ??
      extractRelationId(payDoc?.user) ??
      extractRelationId(campDoc?.createdBy)

    if (!isAdmin && (!ownerId || String(ownerId) !== String(user.id))) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    let ownerDoc: any =
      (invDoc?.user && typeof invDoc.user === 'object' ? invDoc.user : null) ||
      (payDoc?.user && typeof payDoc.user === 'object' ? payDoc.user : null) ||
      null

    if (!ownerDoc && ownerId) {
      ownerDoc = await payload
        .findByID({ collection: 'users', id: ownerId, overrideAccess: true })
        .catch(() => null)
    }

    const meta = (payDoc?.metadata || {}) as Record<string, any>
    const totalNumeric = Number(invDoc?.totalAmount ?? payDoc?.amount) || 0
    const subtotalNumeric =
      Number(invDoc?.amount) || Math.round(totalNumeric / 1.18)
    const gstNumeric =
      Number(invDoc?.tax) ?? Math.max(0, totalNumeric - subtotalNumeric)

    const resolvedInvoiceNo =
      invDoc?.invoiceNumber ||
      (payDoc ? `INV-${new Date(payDoc.createdAt || Date.now()).getFullYear()}-${String(payDoc.id).padStart(4, '0')}` : 'INV-PIXELWORD')

    const customerName =
      ownerDoc?.company ||
      `${ownerDoc?.firstName || ''} ${ownerDoc?.lastName || ''}`.trim() ||
      ownerDoc?.email ||
      meta.customerEmail ||
      'Advertiser'

    const customerEmail = ownerDoc?.email || meta.customerEmail || user.email || ''
    const issuedDateSource = invDoc?.issuedAt || payDoc?.verifiedAt || payDoc?.createdAt || new Date().toISOString()
    const issueDate = new Date(issuedDateSource).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }) + ' IST'

    const dimensions =
      campDoc?.width && campDoc?.height
        ? `${campDoc.width} × ${campDoc.height} px`
        : meta.dimensions || undefined

    const pdfBytes = await generateGstInvoicePdfBuffer({
      invoiceNumber: resolvedInvoiceNo,
      orderId: meta.orderId || payDoc?.paymentId || undefined,
      issueDate,
      status: invDoc?.status || (payDoc?.status === 'success' ? 'paid' : payDoc?.status) || 'paid',
      customerName,
      customerEmail,
      customerGstin: meta.gstin ? String(meta.gstin).toUpperCase() : undefined,
      campaignName:
        campDoc?.name ||
        campDoc?.brandName ||
        meta.campaignName ||
        `Campaign #${campDoc?.id || meta.campaignId || ''}`,
      city: meta.city || (typeof campDoc?.city === 'string' ? campDoc.city : undefined) || 'India',
      dimensions,
      durationDays: meta.days || meta.durationDays || undefined,
      utr: payDoc?.transactionHash || meta.utr || payDoc?.paymentId || undefined,
      subtotalNumeric,
      gstNumeric,
      totalNumeric,
    })

    const safeFileName = `${resolvedInvoiceNo.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`

    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${inlineMode ? 'inline' : 'attachment'}; filename="${safeFileName}"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to generate invoice PDF.'
    return Response.json({ error: message }, { status: 500 })
  }
}
