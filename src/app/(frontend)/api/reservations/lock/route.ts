import crypto from 'crypto'
import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { paymentService } from '@/lib/payments/service'
import type { SizeCategory } from '@/lib/pricing'

export async function POST(request: Request) {
  try {
    const user = await appAuth.payloadUser(request)
    if (!user) {
      return Response.json(
        { error: 'Please sign in to reserve this advertising space.' },
        { status: 401 },
      )
    }

    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`lock:${user.id}_${ip}`, { limit: 20, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json(
        { error: 'Too many reservation requests. Please wait a moment.' },
        { status: 429 },
      )
    }

    const body = (await request.json()) as Record<string, unknown>
    const slotId = body.slotId as string | number
    if (!slotId) {
      return Response.json({ error: 'Slot ID is required to create a reservation.' }, { status: 400 })
    }

    const rawDays = Number(body.durationDays)
    const durationDays =
      Number.isFinite(rawDays) && rawDays >= 1 ? Math.min(365, Math.round(rawDays)) : 1
    const city = typeof body.city === 'string' && body.city.trim() ? body.city.trim() : 'Mumbai'
    const sizeCategory: SizeCategory =
      body.sizeCategory === 'small' || body.sizeCategory === 'large'
        ? body.sizeCategory
        : 'medium'
    const campaignId = body.campaignId as string | number | undefined

    const organizationId =
      user.defaultOrganization &&
      typeof user.defaultOrganization === 'object' &&
      'id' in user.defaultOrganization
        ? (user.defaultOrganization as { id: string | number }).id
        : user.defaultOrganization || user.id

    const lockExpiresAt = new Date(Date.now() + 15 * 60 * 1000)
    const pricing = paymentService.calculatePrice({ city, sizeCategory, durationDays })
    const reservationCode = `RES-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`

    const reservationRecord = {
      reservationCode,
      slotId,
      campaignId: campaignId || null,
      organizationId,
      userId: user.id,
      durationDays,
      subtotal: pricing.subtotal,
      gstAmount: pricing.gstAmount,
      totalAmount: pricing.totalAmount,
      lockedUntil: lockExpiresAt.toISOString(),
      status: 'pending_payment',
    }

    try {
      const payload = await getPayloadClient()

      const existingLocks = await payload.find({
        collection: 'reservations' as any,
        where: {
          and: [
            { slot: { equals: slotId } },
            { status: { equals: 'pending_payment' } },
            { lockedUntil: { greater_than: new Date().toISOString() } },
          ],
        },
        limit: 1,
        overrideAccess: true,
      })

      if (existingLocks.docs.length > 0) {
        const lock = existingLocks.docs[0] as any
        const isSelfLock = lock.user === user.id || lock.user?.id === user.id
        if (!isSelfLock) {
          return Response.json(
            {
              error:
                'This advertising space is currently on hold by another advertiser. Please select an adjacent tile or check back shortly.',
            },
            { status: 409 },
          )
        }
      }

      // Lock inventory slot directly ONLY if DB slot matches requested city
      try {
        const dbSlot = (await payload.findByID({
          collection: 'inventory-slots' as any,
          id: slotId,
          depth: 1,
          overrideAccess: true,
        })) as any
        const slotCityObj = dbSlot?.city && typeof dbSlot.city === 'object' ? dbSlot.city : null
        const slotCityNorm = String(slotCityObj?.slug || slotCityObj?.name || '')
          .toLowerCase()
          .replace(/\s+ncr$/i, '')
          .trim()
        const reqCityNorm = city.toLowerCase().replace(/\s+ncr$/i, '').trim()
        const cityMatches =
          !slotCityNorm ||
          slotCityNorm === reqCityNorm ||
          slotCityNorm.includes(reqCityNorm) ||
          reqCityNorm.includes(slotCityNorm)

        if (dbSlot && cityMatches) {
          const lockActive =
            dbSlot.status === 'reserved' &&
            dbSlot.reservedUntil &&
            new Date(dbSlot.reservedUntil).getTime() > Date.now()
          const reservedById =
            dbSlot.reservedBy && typeof dbSlot.reservedBy === 'object'
              ? dbSlot.reservedBy.id
              : dbSlot.reservedBy
          if (lockActive && reservedById && String(reservedById) !== String(user.id)) {
            return Response.json(
              {
                error:
                  'This advertising space is currently held by another advertiser. Please choose another slot.',
              },
              { status: 409 },
            )
          }
          if (dbSlot.status !== 'occupied') {
            await payload.update({
              collection: 'inventory-slots' as any,
              id: dbSlot.id,
              data: {
                status: 'reserved',
                reservedBy: user.id,
                reservedUntil: lockExpiresAt.toISOString(),
              },
              overrideAccess: true,
            })
          }
        }
      } catch {
        // Virtual grid slot ID
      }

      if (campaignId) {
        const created = await payload.create({
          collection: 'reservations' as any,
          data: {
            reservationCode,
            slot: slotId,
            campaign: campaignId,
            organization: organizationId,
            user: user.id,
            durationDays,
            startDate: new Date().toISOString(),
            endDate: new Date(Date.now() + durationDays * 86400 * 1000).toISOString(),
            totalAmount: pricing.totalAmount,
            status: 'pending_payment',
            lockedUntil: lockExpiresAt.toISOString(),
          },
          overrideAccess: true,
        })
        if (created?.id) {
          reservationRecord.reservationCode =
            (created as any).reservationCode || reservationCode
        }
      }
    } catch {
      // Fallback lock payload
    }

    return Response.json({
      ok: true,
      reservation: reservationRecord,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to lock slot.'
    return Response.json({ error: message }, { status: 400 })
  }
}
