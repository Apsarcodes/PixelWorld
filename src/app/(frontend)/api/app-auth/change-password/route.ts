import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { sendPasswordChangedEmail } from '@/lib/email/resend'

export async function POST(request: Request) {
  try {
    const user = await appAuth.payloadUser(request)
    if (!user) {
      return Response.json({ error: 'Please sign in to change your password.' }, { status: 401 })
    }

    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`change_pw:${user.id}_${ip}`, { limit: 10, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      currentPassword?: unknown
      newPassword?: unknown
      confirmPassword?: unknown
    }

    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : ''
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : ''

    if (!currentPassword || !newPassword) {
      return Response.json(
        { error: 'Current password and new password are required.' },
        { status: 400 },
      )
    }
    if (newPassword.length < 8) {
      return Response.json(
        { error: 'New password must be at least 8 characters long.' },
        { status: 400 },
      )
    }
    if (confirmPassword && newPassword !== confirmPassword) {
      return Response.json(
        { error: 'New password and confirmation do not match.' },
        { status: 400 },
      )
    }

    const payload = await getPayloadClient()

    // Verify existing password before allowing update
    try {
      await payload.login({
        collection: 'users',
        data: {
          email: user.email,
          password: currentPassword,
        },
      })
    } catch {
      return Response.json({ error: 'Current password is incorrect.' }, { status: 400 })
    }

    await payload.update({
      collection: 'users',
      id: user.id,
      data: { password: newPassword },
      overrideAccess: false,
      user,
    })

    try {
      await payload.create({
        collection: 'audit-logs' as any,
        data: {
          actorType: 'user',
          actorId: String(user.id),
          actorEmail: user.email,
          action: 'auth.password_changed',
          resourceType: 'user',
          resourceId: String(user.id),
          ipAddress: ip,
          status: 'success',
        },
        overrideAccess: true,
      })
    } catch {}

    sendPasswordChangedEmail({
      to: user.email,
      firstName: (user as any).firstName,
    }).catch(() => {})

    return Response.json({ ok: true, message: 'Password updated successfully.' })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to update password.'
    return Response.json({ error: message }, { status: 400 })
  }
}
