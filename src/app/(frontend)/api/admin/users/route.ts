import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { isOwnerEmail } from '@/constants/auth'

async function requireAdmin(request: Request) {
  const user = await appAuth.payloadUser(request)
  const isAdmin =
    user &&
    ((user as any).role === 'admin' ||
      (user as any).collection === 'admins' ||
      isOwnerEmail(user.email))
  return isAdmin ? user : null
}

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`admin_user_get:${ip}`, { limit: 60, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests' }, { status: 429 })
    }

    const adminUser = await requireAdmin(request)
    if (!adminUser) {
      return Response.json({ error: 'Forbidden. Admin privileges required.' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('id')
    if (!userId) {
      return Response.json({ error: 'User ID is required.' }, { status: 400 })
    }

    const payload = await getPayloadClient()
    const targetUser = (await payload.findByID({
      collection: 'users',
      id: userId,
      depth: 0,
      overrideAccess: true,
    })) as any

    if (!targetUser) {
      return Response.json({ error: 'User not found.' }, { status: 404 })
    }

    const [campaignsRes, paymentsRes] = await Promise.all([
      payload
        .find({
          collection: 'campaigns',
          where: { createdBy: { equals: targetUser.id } },
          draft: true,
          limit: 50,
          sort: '-createdAt',
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] })),
      payload
        .find({
          collection: 'payments' as any,
          where: { user: { equals: targetUser.id } },
          limit: 50,
          sort: '-createdAt',
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] })),
    ])

    const payments = (paymentsRes.docs as any[]).map((p) => ({
      id: p.id,
      paymentId: p.paymentId,
      amount: Number(p.amount) || 0,
      status: p.status || 'pending',
      provider: p.provider || 'razorpay',
      utr: p.transactionHash || p.metadata?.utr || '',
      city: p.metadata?.city || '—',
      campaignName: p.metadata?.campaignName || `Order #${p.id}`,
      createdAt: p.createdAt,
    }))

    const totalSpent = payments
      .filter((p) => p.status === 'success' || p.status === 'completed')
      .reduce((sum, p) => sum + p.amount, 0)

    const campaigns = (campaignsRes.docs as any[]).map((c) => ({
      id: c.id,
      name: c.name,
      brandName: c.brandName || '',
      status: c._status || 'draft',
      width: c.width || 100,
      height: c.height || 100,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      createdAt: c.createdAt,
    }))

    return Response.json({
      ok: true,
      user: {
        id: targetUser.id,
        email: targetUser.email,
        firstName: targetUser.firstName || '',
        lastName: targetUser.lastName || '',
        phone: targetUser.phone || '',
        company: targetUser.company || '',
        accountType: targetUser.accountType || 'advertiser',
        role: isOwnerEmail(targetUser.email) ? 'super-admin' : targetUser.role || 'user',
        status: targetUser.status || 'active',
        onboardingGoal: targetUser.onboardingGoal || '',
        termsAcceptedAt: targetUser.termsAcceptedAt || null,
        createdAt: targetUser.createdAt,
        totalSpent,
      },
      campaigns,
      payments,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to fetch user details.'
    return Response.json({ error: message }, { status: 400 })
  }
}

export async function PATCH(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`admin_user_patch:${ip}`, { limit: 30, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests' }, { status: 429 })
    }

    const adminUser = await requireAdmin(request)
    if (!adminUser) {
      return Response.json({ error: 'Forbidden. Admin privileges required.' }, { status: 403 })
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const userId = body.userId as string | number
    const action = String(body.action || '').toLowerCase()

    if (!userId || !['ban', 'unban', 'suspend', 'activate'].includes(action)) {
      return Response.json({ error: 'Valid userId and action are required.' }, { status: 400 })
    }

    const payload = await getPayloadClient()
    const targetUser = (await payload.findByID({
      collection: 'users',
      id: userId,
      depth: 0,
      overrideAccess: true,
    })) as any

    if (!targetUser) {
      return Response.json({ error: 'User not found.' }, { status: 404 })
    }

    if (targetUser.role === 'admin' || isOwnerEmail(targetUser.email)) {
      return Response.json(
        { error: 'Protected super-admin accounts cannot be banned.' },
        { status: 403 },
      )
    }

    const nextStatus = action === 'ban' || action === 'suspend' ? 'suspended' : 'active'

    const updated = await payload.update({
      collection: 'users',
      id: targetUser.id,
      data: { status: nextStatus } as any,
      overrideAccess: true,
    })

    // Unpublish active campaigns belonging to a banned user and release slots cleanly
    if (nextStatus === 'suspended') {
      try {
        const userCampaigns = await payload.find({
          collection: 'campaigns',
          where: { createdBy: { equals: targetUser.id } },
          draft: true,
          limit: 100,
          depth: 0,
          overrideAccess: true,
        })
        for (const camp of userCampaigns.docs as any[]) {
          if (camp._status === 'published') {
            await payload
              .update({
                collection: 'campaigns',
                id: camp.id,
                data: { _status: 'draft' } as any,
                overrideAccess: true,
              })
              .catch(() => {})
          }
          const linkedSlots = await payload
            .find({
              collection: 'inventory-slots' as any,
              where: { activeCampaign: { equals: camp.id } },
              limit: 20,
              depth: 0,
              overrideAccess: true,
            })
            .catch(() => ({ docs: [] }))
          for (const slot of linkedSlots.docs as any[]) {
            await payload
              .update({
                collection: 'inventory-slots' as any,
                id: slot.id,
                data: { status: 'available', activeCampaign: null, reservedBy: null, reservedUntil: null },
                overrideAccess: true,
              })
              .catch(() => {})
          }
        }
      } catch {}
    }

    try {
      await payload.create({
        collection: 'audit-logs' as any,
        data: {
          actorType: 'admin',
          actorId: String(adminUser.id),
          actorEmail: adminUser.email,
          action: nextStatus === 'suspended' ? 'user.banned' : 'user.unbanned',
          resourceType: 'user',
          resourceId: String(targetUser.id),
          changes: { targetEmail: targetUser.email, status: nextStatus },
          status: 'success',
        },
        overrideAccess: true,
      })
    } catch {}

    return Response.json({
      ok: true,
      status: (updated as any)?.status || nextStatus,
      message:
        nextStatus === 'suspended'
          ? `Account ${targetUser.email} has been banned and locked out.`
          : `Account ${targetUser.email} has been reactivated.`,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to update user status.'
    return Response.json({ error: message }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`admin_user_delete:${ip}`, { limit: 20, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests' }, { status: 429 })
    }

    const adminUser = await requireAdmin(request)
    if (!adminUser) {
      return Response.json({ error: 'Forbidden. Admin privileges required.' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('id')
    if (!userId) {
      return Response.json({ error: 'User ID is required.' }, { status: 400 })
    }

    const payload = await getPayloadClient()
    const targetUser = (await payload.findByID({
      collection: 'users',
      id: userId,
      depth: 0,
      overrideAccess: true,
    })) as any

    if (!targetUser) {
      return Response.json({ error: 'User not found.' }, { status: 404 })
    }

    if (
      String(targetUser.id) === String(adminUser.id) ||
      targetUser.role === 'admin' ||
      isOwnerEmail(targetUser.email)
    ) {
      return Response.json(
        { error: 'Protected super-admin accounts cannot be deleted.' },
        { status: 403 },
      )
    }

    // 1. Release reserved or active inventory slots held by this user / their campaigns
    const userCampaigns = await payload
      .find({
        collection: 'campaigns',
        where: { createdBy: { equals: targetUser.id } },
        draft: true,
        limit: 100,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => ({ docs: [] }))

    for (const camp of userCampaigns.docs as any[]) {
      const slots = await payload
        .find({
          collection: 'inventory-slots' as any,
          where: { activeCampaign: { equals: camp.id } },
          limit: 20,
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] }))
      for (const s of slots.docs as any[]) {
        await payload
          .update({
            collection: 'inventory-slots' as any,
            id: s.id,
            data: { status: 'available', activeCampaign: null, reservedBy: null, reservedUntil: null },
            overrideAccess: true,
          })
          .catch(() => {})
      }
      await payload
        .delete({ collection: 'campaigns', id: camp.id, overrideAccess: true })
        .catch(() => {})
    }

    const reservedSlots = await payload
      .find({
        collection: 'inventory-slots' as any,
        where: { reservedBy: { equals: targetUser.id } },
        limit: 50,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => ({ docs: [] }))
    for (const s of reservedSlots.docs as any[]) {
      await payload
        .update({
          collection: 'inventory-slots' as any,
          id: s.id,
          data: { status: 'available', reservedBy: null, reservedUntil: null },
          overrideAccess: true,
        })
        .catch(() => {})
    }

    // 2. Clean user-owned notifications, memberships, invoices, payments, and personal orgs
    for (const col of ['notifications', 'invoices', 'payments', 'organization-memberships'] as const) {
      const res = await payload
        .find({
          collection: col as any,
          where: { user: { equals: targetUser.id } },
          limit: 200,
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] }))
      for (const doc of res.docs as any[]) {
        await payload
          .delete({ collection: col as any, id: doc.id, overrideAccess: true })
          .catch(() => {})
      }
    }

    // Clear defaultOrganization before removing user/org
    await payload
      .update({
        collection: 'users',
        id: targetUser.id,
        data: { defaultOrganization: null } as any,
        overrideAccess: true,
      })
      .catch(() => {})

    const ownedOrgs = await payload
      .find({
        collection: 'organizations' as any,
        where: { owner: { equals: targetUser.id } },
        limit: 20,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => ({ docs: [] }))
    for (const org of ownedOrgs.docs as any[]) {
      await payload
        .delete({ collection: 'organizations' as any, id: org.id, overrideAccess: true })
        .catch(() => {})
    }

    // 3. Delete the user
    await payload.delete({
      collection: 'users',
      id: targetUser.id,
      overrideAccess: true,
    })

    try {
      await payload.create({
        collection: 'audit-logs' as any,
        data: {
          actorType: 'admin',
          actorId: String(adminUser.id),
          actorEmail: adminUser.email,
          action: 'user.deleted',
          resourceType: 'user',
          resourceId: String(targetUser.id),
          changes: { deletedEmail: targetUser.email },
          status: 'success',
        },
        overrideAccess: true,
      })
    } catch {}

    return Response.json({
      ok: true,
      message: `User ${targetUser.email} has been permanently deleted.`,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to delete user.'
    return Response.json({ error: message }, { status: 400 })
  }
}
