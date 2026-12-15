import fs from 'fs'
import os from 'os'
import path from 'path'
import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { isAllowedImageMimeType, sanitizeString } from '@/lib/security'
import { ensureUserOrganization } from '@/lib/organization'
import { sendCampaignDeletedEmail } from '@/lib/email/resend'
import { isCampaignExpired } from '@/lib/campaigns/expiry'
import type { Campaign } from '@/payload-types'

const CTA_VALUES = [
  'Visit Website',
  'Call Now',
  'WhatsApp',
  'Get Directions',
  'Shop Now',
  'Book Now',
  'Learn More',
] as const
type CallToAction = (typeof CTA_VALUES)[number]
const CTA_OPTIONS = new Set<string>(CTA_VALUES)

const text = (form: FormData, key: string, maxLength: number) => {
  const value = form.get(key)
  return sanitizeString(value, maxLength)
}

const integer = (form: FormData, key: string) => {
  const value = Number(form.get(key))
  return Number.isInteger(value) ? value : NaN
}

const relationshipID = (value: unknown) =>
  value && typeof value === 'object' && 'id' in value
    ? (value as { id: string | number }).id
    : value

const serializeCampaign = (
  campaign: Campaign,
  extras?: { city?: string; slotId?: number | string; totalAmount?: number },
) => {
  const creative =
    campaign.creative && typeof campaign.creative === 'object' ? campaign.creative : null
  const paidAmount = extras?.totalAmount ?? 0
  const expired =
    (campaign._status === 'published' || paidAmount > 0) && isCampaignExpired(campaign)

  return {
    id: campaign.id,
    name: campaign.name,
    brandName: campaign.brandName,
    headline: campaign.headline,
    description: campaign.description ?? '',
    callToAction: campaign.callToAction,
    width: campaign.width,
    height: campaign.height,
    startsAt: campaign.startsAt,
    endsAt: campaign.endsAt,
    status: expired ? 'expired' : campaign._status,
    ...(extras?.city ? { city: extras.city } : {}),
    ...(extras?.slotId ? { slotId: extras.slotId } : {}),
    ...(extras?.totalAmount !== undefined ? { totalAmount: extras.totalAmount } : {}),
    creative: creative
      ? {
          id: creative.id,
          url: (creative as any).externalURL || creative.url,
          alt: creative.alt,
          width: creative.width,
          height: creative.height,
        }
      : { id: relationshipID(campaign.creative) },
  }
}

export async function GET(request: Request) {
  const user = await appAuth.payloadUser(request)
  if (!user) return Response.json({ error: 'Please sign in to view campaigns.' }, { status: 401 })

  const rateLimit = checkRateLimit(`campaigns_get:${user.id}`, { limit: 100, windowMs: 60000 })
  if (!rateLimit.success) {
    return Response.json({ error: 'Too many requests. Please slow down.' }, { status: 429 })
  }

  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'campaigns',
    overrideAccess: false,
    user,
    draft: true,
    depth: 1,
    limit: 50,
    sort: '-updatedAt',
  })

  const validDocs = result.docs.filter((doc) => doc?.id !== null && doc?.id !== undefined)
  const campaignIds = validDocs.map((doc) => doc.id)

  const extrasByCampaignId: Record<
    string,
    { city?: string; slotId?: number | string; totalAmount?: number }
  > = {}

  if (campaignIds.length > 0) {
    const [slotsResult, paymentsResult] = await Promise.all([
      payload
        .find({
          collection: 'inventory-slots' as any,
          where: { activeCampaign: { in: campaignIds } },
          depth: 1,
          limit: 100,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] })),
      payload
        .find({
          collection: 'payments' as any,
          where: { campaign: { in: campaignIds } },
          depth: 0,
          limit: 100,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] })),
    ])

    for (const s of slotsResult.docs as any[]) {
      const cid = relationshipID(s.activeCampaign)
      if (!cid) continue
      const cityObj = s.city && typeof s.city === 'object' ? s.city : null
      extrasByCampaignId[String(cid)] = {
        ...extrasByCampaignId[String(cid)],
        city: cityObj?.name || cityObj?.slug || extrasByCampaignId[String(cid)]?.city,
        slotId: s.id,
      }
    }

    for (const p of paymentsResult.docs as any[]) {
      const cid = relationshipID(p.campaign)
      if (!cid) continue
      const key = String(cid)
      const prev = extrasByCampaignId[key] || {}
      const metaCity = p.metadata?.city ? String(p.metadata.city) : undefined
      const amt = Number(p.amount) || 0
      extrasByCampaignId[key] = {
        city: prev.city || metaCity,
        slotId: prev.slotId || p.metadata?.slotId,
        totalAmount:
          p.status === 'success' || p.status === 'completed'
            ? (prev.totalAmount || 0) + amt
            : prev.totalAmount ?? amt,
      }
    }
  }

  return Response.json({
    campaigns: validDocs.map((doc) => serializeCampaign(doc, extrasByCampaignId[String(doc.id)])),
  })
}

async function storeCreativeMedia(params: {
  file: File
  alt: string
  user: any
  organizationID: string | number
  payload: any
}) {
  const { file, alt, user, organizationID, payload } = params
  const fileBuffer = Buffer.from(await file.arrayBuffer())
  let r2PublicUrl: string | null = null

  try {
    const { uploadToR2 } = await import('@/lib/storage/r2')
    r2PublicUrl = await uploadToR2({
      buffer: fileBuffer,
      filename: file.name,
      mimeType: file.type,
    })
  } catch (err) {
    console.warn('[R2 Storage] R2 upload skipped or unconfigured:', err)
  }

  const dataUri = `data:${file.type};base64,${fileBuffer.toString('base64')}`
  const finalMediaUrl = r2PublicUrl || dataUri

  const uploadDir =
    process.env.VERCEL || process.env.NODE_ENV === 'production'
      ? os.tmpdir()
      : path.resolve(process.cwd(), 'media')

  try {
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true })
    }
  } catch {}

  let safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  if (!safeFilename.includes('.')) {
    const ext =
      file.type === 'image/jpeg'
        ? '.jpg'
        : file.type === 'image/png'
          ? '.png'
          : file.type === 'image/webp'
            ? '.webp'
            : '.gif'
    safeFilename = `${safeFilename}${ext}`
  }

  try {
    return await payload.create({
      collection: 'media',
      overrideAccess: true,
      user,
      data: {
        alt,
        purpose: 'creative',
        uploadedBy: user.id,
        organization: organizationID as any,
        externalURL: finalMediaUrl,
      } as any,
      file: {
        data: fileBuffer,
        mimetype: file.type,
        name: safeFilename,
        size: file.size,
      },
    })
  } catch (uploadError) {
    console.warn('[Media Upload Fallback] Local disk upload failed, creating media with externalURL:', uploadError)
    return await payload.create({
      collection: 'media',
      overrideAccess: true,
      user,
      data: {
        alt,
        purpose: 'creative',
        uploadedBy: user.id,
        organization: organizationID as any,
        externalURL: finalMediaUrl,
        filename: safeFilename,
        filesize: file.size,
        mimeType: file.type,
      } as any,
    })
  }
}

export async function POST(request: Request) {
  const user = await appAuth.payloadUser(request)
  if (!user)
    return Response.json({ error: 'Please sign in before creating a campaign.' }, { status: 401 })

  const ip = getClientIp(request)
  const rateLimit = checkRateLimit(`campaigns_post:${user.id}_${ip}`, { limit: 20, windowMs: 60000 })
  if (!rateLimit.success) {
    return Response.json({ error: 'Too many requests. Please wait before creating another campaign.' }, { status: 429 })
  }

  const form = await request.formData()
  const file = form.get('creative')
  const name = text(form, 'name', 120) || 'My Ad Campaign'
  const brandName = text(form, 'brandName', 120) || 'PixelWord Advertiser'
  const headline = text(form, 'headline', 180) || 'Exclusive Promotion'
  const description = text(form, 'description', 1000)
  const callToAction = text(form, 'callToAction', 40)
  const width = integer(form, 'width')
  const height = integer(form, 'height')
  const startsAt = text(form, 'startsAt', 30)
  const endsAt = text(form, 'endsAt', 30)

  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ error: 'Choose an image creative.' }, { status: 400 })
  }
  if (!isAllowedImageMimeType(file.type)) {
    return Response.json(
      { error: 'Creative must be a JPG, PNG, GIF, or WebP image. SVG or executable formats are not allowed.' },
      { status: 400 },
    )
  }
  if (file.size > 10 * 1024 * 1024) {
    return Response.json({ error: 'Creative must be smaller than 10 MB.' }, { status: 400 })
  }
  if (!name || !brandName || !headline) {
    return Response.json(
      { error: 'Campaign name, business name, and headline are required.' },
      { status: 400 },
    )
  }
  if (!CTA_OPTIONS.has(callToAction)) {
    return Response.json({ error: 'Choose a valid call to action.' }, { status: 400 })
  }
  if (width < 80 || width > 1200 || height < 80 || height > 1200) {
    return Response.json(
      { error: 'Creative dimensions must be between 80 and 1200 pixels.' },
      { status: 400 },
    )
  }
  let starts = new Date(startsAt)
  let ends = new Date(endsAt)
  if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime()) || ends <= starts) {
    return Response.json({ error: 'Choose a valid campaign date range.' }, { status: 400 })
  }
  // If client passed bare calendar dates (YYYY-MM-DD), preserve full 24h-per-day duration from current time
  if (/^\d{4}-\d{2}-\d{2}$/.test(startsAt.trim()) && /^\d{4}-\d{2}-\d{2}$/.test(endsAt.trim())) {
    const durationDays = Math.max(1, Math.round((ends.getTime() - starts.getTime()) / 86400000))
    starts = new Date()
    ends = new Date(starts.getTime() + durationDays * 24 * 60 * 60 * 1000)
  }

  const payload = await getPayloadClient()
  let mediaID: string | number | null = null
  let organizationID: string | number

  try {
    organizationID = await ensureUserOrganization(user as any, payload)
    user.defaultOrganization = organizationID as any
  } catch (orgErr) {
    console.error('[Campaigns] Failed to resolve or provision organization:', orgErr)
    return Response.json(
      { error: 'Your account does not have an active organization.' },
      { status: 403 },
    )
  }

  const fileBuffer = Buffer.from(await file.arrayBuffer())
  let r2PublicUrl: string | null = null

  // Upload to Cloudflare R2 if configured
  try {
    const { uploadToR2 } = await import('@/lib/storage/r2')
    r2PublicUrl = await uploadToR2({
      buffer: fileBuffer,
      filename: file.name,
      mimeType: file.type,
    })
  } catch (err) {
    console.warn('[R2 Storage] R2 upload skipped or unconfigured:', err)
  }

  // Data URI ensures image is visible across all serverless containers and devices immediately
  const dataUri = `data:${file.type};base64,${fileBuffer.toString('base64')}`
  const finalMediaUrl = r2PublicUrl || dataUri

  // Ensure upload directory exists dynamically at request time
  const uploadDir =
    process.env.VERCEL || process.env.NODE_ENV === 'production'
      ? os.tmpdir()
      : path.resolve(process.cwd(), 'media')

  try {
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true })
    }
  } catch {}

  let safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  if (!safeFilename.includes('.')) {
    const ext =
      file.type === 'image/jpeg'
        ? '.jpg'
        : file.type === 'image/png'
          ? '.png'
          : file.type === 'image/webp'
            ? '.webp'
            : '.gif'
    safeFilename = `${safeFilename}${ext}`
  }

  try {
    const mediaDoc = await storeCreativeMedia({
      file,
      alt: `${brandName} — ${headline}`,
      user,
      organizationID,
      payload,
    })
    mediaID = mediaDoc.id

    const campaign = await payload.create({
      collection: 'campaigns',
      overrideAccess: true,
      user,
      draft: true,
      depth: 1,
      data: {
        name,
        brandName,
        headline,
        description,
        callToAction: callToAction as CallToAction,
        creative: mediaDoc.id,
        organization: organizationID as any,
        createdBy: user.id,
        width,
        height,
        startsAt: starts.toISOString(),
        endsAt: ends.toISOString(),
      },
    })

    return Response.json({ campaign: serializeCampaign(campaign) }, { status: 201 })
  } catch (error) {
    if (mediaID !== null) {
      await payload
        .delete({ collection: 'media', id: mediaID, overrideAccess: true, user })
        .catch(() => undefined)
    }
    const message = error instanceof Error ? error.message : 'Unable to save the campaign.'
    console.error('[Campaign Save Error]', error)
    return Response.json({ error: message }, { status: 400 })
  }
}

export async function PATCH(request: Request) {
  const user = await appAuth.payloadUser(request)
  if (!user) {
    return Response.json({ error: 'Please sign in before updating a campaign.' }, { status: 401 })
  }

  const ip = getClientIp(request)
  const rateLimit = checkRateLimit(`campaigns_patch:${user.id}_${ip}`, {
    limit: 30,
    windowMs: 60000,
  })
  if (!rateLimit.success) {
    return Response.json(
      { error: 'Too many requests. Please wait before updating again.' },
      { status: 429 },
    )
  }

  const form = await request.formData()
  const rawId = form.get('id')
  const campaignId = rawId !== null ? String(rawId).trim() : ''
  if (!campaignId) {
    return Response.json({ error: 'Campaign id is required.' }, { status: 400 })
  }

  const payload = await getPayloadClient()

  let existing: Campaign | null = null
  try {
    existing = await payload.findByID({
      collection: 'campaigns',
      id: campaignId,
      overrideAccess: false,
      user,
      draft: true,
      depth: 1,
    })
  } catch {
    existing = null
  }

  if (!existing) {
    return Response.json(
      { error: 'Campaign not found or you do not have permission to edit it.' },
      { status: 404 },
    )
  }

  const name = text(form, 'name', 120) || existing.name
  const brandName = text(form, 'brandName', 120) || existing.brandName
  const headline = text(form, 'headline', 180) || existing.headline
  const descriptionRaw = form.get('description')
  const description =
    descriptionRaw !== null ? sanitizeString(descriptionRaw, 1000) : existing.description ?? ''
  const ctaInput = text(form, 'callToAction', 40)
  const callToAction = CTA_OPTIONS.has(ctaInput) ? ctaInput : existing.callToAction
  const file = form.get('creative')

  const isLive = existing._status === 'published' && !isCampaignExpired(existing)
  const updateData: Record<string, any> = {
    name,
    brandName,
    headline,
    description,
    callToAction: callToAction as CallToAction,
  }

  // Only draft (unpaid) campaigns may modify dimensions or rental dates
  if (!isLive) {
    const width = integer(form, 'width')
    const height = integer(form, 'height')
    if (width >= 80 && width <= 1200 && height >= 80 && height <= 1200) {
      updateData.width = width
      updateData.height = height
    }
    const startsAt = text(form, 'startsAt', 30)
    const endsAt = text(form, 'endsAt', 30)
    if (startsAt && endsAt) {
      let starts = new Date(startsAt)
      let ends = new Date(endsAt)
      if (!Number.isNaN(starts.getTime()) && !Number.isNaN(ends.getTime()) && ends > starts) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(startsAt.trim()) && /^\d{4}-\d{2}-\d{2}$/.test(endsAt.trim())) {
          const durationDays = Math.max(1, Math.round((ends.getTime() - starts.getTime()) / 86400000))
          starts = new Date()
          ends = new Date(starts.getTime() + durationDays * 24 * 60 * 60 * 1000)
        }
        updateData.startsAt = starts.toISOString()
        updateData.endsAt = ends.toISOString()
      }
    }
  } else {
    // Preserve live status & active window without requiring repayment
    updateData._status = 'published'
  }

  let newMediaID: string | number | null = null
  try {
    if (file instanceof File && file.size > 0) {
      if (!isAllowedImageMimeType(file.type)) {
        return Response.json(
          { error: 'Creative must be a JPG, PNG, GIF, or WebP image.' },
          { status: 400 },
        )
      }
      if (file.size > 10 * 1024 * 1024) {
        return Response.json({ error: 'Creative must be smaller than 10 MB.' }, { status: 400 })
      }
      const organizationID =
        relationshipID(existing.organization) || (await ensureUserOrganization(user as any, payload))
      const mediaDoc = await storeCreativeMedia({
        file,
        alt: `${brandName} — ${headline}`,
        user,
        organizationID: organizationID as string | number,
        payload,
      })
      newMediaID = mediaDoc.id
      updateData.creative = mediaDoc.id
    }

    const updated = await payload.update({
      collection: 'campaigns',
      id: existing.id,
      overrideAccess: true,
      draft: !isLive,
      depth: 1,
      data: updateData,
    })

    return Response.json({ campaign: serializeCampaign(updated) }, { status: 200 })
  } catch (error) {
    if (newMediaID !== null) {
      await payload
        .delete({ collection: 'media', id: newMediaID, overrideAccess: true, user })
        .catch(() => undefined)
    }
    const message = error instanceof Error ? error.message : 'Unable to update campaign.'
    console.error('[Campaign Update Error]', error)
    return Response.json({ error: message }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await appAuth.payloadUser(request)
    if (!user) {
      return Response.json({ error: 'Please sign in to delete a campaign.' }, { status: 401 })
    }

    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`campaigns_delete:${user.id}_${ip}`, { limit: 30, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many delete requests. Please wait a moment.' }, { status: 429 })
    }

    const url = new URL(request.url)
    let id: string | number | null = url.searchParams.get('id')
    if (!id) {
      try {
        const body = (await request.json()) as { id?: string | number }
        if (body?.id !== undefined && body?.id !== null) {
          id = body.id
        }
      } catch {
        // Optional body
      }
    }

    if (!id) {
      return Response.json({ error: 'Campaign id is required.' }, { status: 400 })
    }

    const payload = await getPayloadClient()

    // Enforce user/org access before modifying any related records
    let existing: Campaign | null = null
    try {
      existing = await payload.findByID({
        collection: 'campaigns',
        id,
        overrideAccess: false,
        user,
        draft: true,
      })
    } catch {
      existing = null
    }

    if (!existing) {
      return Response.json({ error: 'Campaign not found or you do not have permission to delete it.' }, { status: 404 })
    }

    // Release any inventory slots referencing this campaign so they return to available
    try {
      const slots = await payload.find({
        collection: 'inventory-slots' as any,
        where: { activeCampaign: { equals: existing.id } },
        limit: 50,
        overrideAccess: true,
      })
      for (const slot of slots.docs as any[]) {
        await payload.update({
          collection: 'inventory-slots' as any,
          id: slot.id,
          data: {
            status: 'available',
            activeCampaign: null,
            reservedBy: null,
            reservedUntil: null,
          },
          overrideAccess: true,
        })
      }
    } catch (slotErr) {
      console.warn('[Campaign Delete] Slot release note:', slotErr)
    }

    // Remove dependent reservations and unlink historical billing references
    try {
      const reservations = await payload.find({
        collection: 'reservations' as any,
        where: { campaign: { equals: existing.id } },
        limit: 50,
        overrideAccess: true,
      })
      for (const resv of reservations.docs as any[]) {
        await payload.delete({
          collection: 'reservations' as any,
          id: resv.id,
          overrideAccess: true,
        })
      }
    } catch (resErr) {
      console.warn('[Campaign Delete] Reservation cleanup note:', resErr)
    }

    for (const col of ['payments', 'invoices'] as const) {
      try {
        const linked = await payload.find({
          collection: col as any,
          where: { campaign: { equals: existing.id } },
          limit: 50,
          overrideAccess: true,
        })
        for (const doc of linked.docs as any[]) {
          await payload.update({
            collection: col as any,
            id: doc.id,
            data: { campaign: null },
            overrideAccess: true,
          })
        }
      } catch {}
    }

    await payload.delete({
      collection: 'campaigns',
      id: existing.id,
      overrideAccess: false,
      user,
    })

    sendCampaignDeletedEmail({
      to: user.email,
      customerName: (user as any).firstName || user.email.split('@')[0],
      campaignName: existing.name || `Campaign #${existing.id}`,
    }).catch(() => {})

    try {
      await payload.create({
        collection: 'audit-logs' as any,
        data: {
          actorType: 'user',
          actorId: String(user.id),
          actorEmail: user.email,
          action: 'campaign.deleted',
          resourceType: 'campaign',
          resourceId: String(existing.id),
          ipAddress: ip,
          changes: { name: existing.name, status: existing._status },
          status: 'success',
        },
        overrideAccess: true,
      })
    } catch {}

    return Response.json({ ok: true, deletedId: existing.id })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to delete campaign.'
    console.error('[Campaign Delete Error]', error)
    return Response.json({ error: message }, { status: 400 })
  }
}
