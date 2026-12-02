import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { sanitizeString } from '@/lib/security'
import { ensureUserOrganization } from '@/lib/organization'

const ALLOWED_GOALS = new Set(['brand', 'leads', 'sales', 'local', 'explore'])

export async function GET(request: Request) {
  try {
    const user = await appAuth.payloadUser(request)
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const payload = await getPayloadClient()
    let orgId =
      user.defaultOrganization &&
      typeof user.defaultOrganization === 'object' &&
      'id' in user.defaultOrganization
        ? (user.defaultOrganization as any).id
        : (user.defaultOrganization as any)

    if (!orgId) {
      try {
        orgId = await ensureUserOrganization(user as any, payload)
      } catch {
        orgId = undefined
      }
    }

    let teamMembers: Array<{
      id: string | number
      name: string
      email: string
      role: string
      status: string
      joined: string
    }> = []

    if (orgId) {
      try {
        const memberships = await payload.find({
          collection: 'organization-memberships' as any,
          where: { organization: { equals: orgId } },
          depth: 1,
          limit: 50,
          overrideAccess: true,
        })
        teamMembers = memberships.docs.map((m: any) => {
          const memberUser = m.user && typeof m.user === 'object' ? m.user : null
          const fullName = memberUser
            ? `${memberUser.firstName || ''} ${memberUser.lastName || ''}`.trim()
            : ''
          return {
            id: m.id,
            name: fullName || memberUser?.email?.split('@')[0] || 'Member',
            email: memberUser?.email || '',
            role: m.role || 'member',
            status: m.status || 'active',
            joined: m.createdAt ? new Date(m.createdAt).toLocaleDateString('en-IN') : 'Active',
          }
        })
      } catch {}
    }

    return Response.json({
      ok: true,
      profile: {
        id: user.id,
        email: user.email,
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        phone: user.phone || '',
        company: user.company || '',
        role: user.role || 'user',
        onboardingGoal: (user as any).onboardingGoal || '',
      },
      teamMembers,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load profile.'
    return Response.json({ error: message }, { status: 400 })
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await appAuth.payloadUser(request)
    if (!user) {
      return Response.json({ error: 'Please sign in to update your profile.' }, { status: 401 })
    }

    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`profile_update:${user.id}_${ip}`, { limit: 30, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests. Please slow down.' }, { status: 429 })
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const updateData: Record<string, unknown> = {}

    if (typeof body.firstName === 'string') {
      const cleaned = sanitizeString(body.firstName, 80)
      if (!cleaned) {
        return Response.json({ error: 'First name cannot be empty.' }, { status: 400 })
      }
      updateData.firstName = cleaned
    }
    if (typeof body.lastName === 'string') {
      updateData.lastName = sanitizeString(body.lastName, 80)
    }
    if (typeof body.phone === 'string') {
      updateData.phone = sanitizeString(body.phone, 30)
    }
    if (typeof body.company === 'string') {
      updateData.company = sanitizeString(body.company, 120)
    }
    if (typeof body.onboardingGoal === 'string' && ALLOWED_GOALS.has(body.onboardingGoal)) {
      updateData.onboardingGoal = body.onboardingGoal
    }

    if (Object.keys(updateData).length === 0) {
      return Response.json({ error: 'No valid profile fields provided.' }, { status: 400 })
    }

    const payload = await getPayloadClient()
    const updated = await payload.update({
      collection: 'users',
      id: user.id,
      data: updateData,
      overrideAccess: false,
      user,
    })

    return Response.json({
      ok: true,
      user: {
        id: updated.id,
        email: updated.email,
        firstName: updated.firstName,
        lastName: updated.lastName ?? null,
        phone: updated.phone ?? null,
        accountType: updated.accountType,
        role: updated.role,
        company: updated.company ?? null,
        onboardingGoal: (updated as any).onboardingGoal ?? null,
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to save profile.'
    return Response.json({ error: message }, { status: 400 })
  }
}
