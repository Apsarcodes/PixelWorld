import { appAuth } from '@/lib/app-auth'
import { isOwnerEmail } from '@/constants/auth'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { isValidEmail } from '@/lib/security'
import { sendLoginAlertEmail } from '@/lib/email/resend'

export async function POST(request: Request) {
  try {
    const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '')
      .split(':')[0]
      .toLowerCase()
      .trim()
    const isAdminHost = host.startsWith('admin.')

    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`login:${ip}`, { limit: 10, windowMs: 15 * 60 * 1000 })
    if (!rateLimit.success) {
      return Response.json(
        { error: 'Too many login attempts. Please wait a few minutes before trying again.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(Math.ceil(rateLimit.resetMs / 1000)),
          },
        },
      )
    }

    const input = (await request.json()) as Record<string, unknown>
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
    const password = typeof input.password === 'string' ? input.password : ''

    if (!email || !password || !isValidEmail(email)) {
      return Response.json({ error: 'Valid email and password are required.' }, { status: 400 })
    }

    if (isAdminHost && !isOwnerEmail(email)) {
      return Response.json(
        { error: 'Access denied. Only authorized PixelWord super-admin accounts can sign in here.' },
        { status: 403 },
      )
    }

    const result = await appAuth.login(email, password)
    if (isAdminHost && result.user?.role !== 'admin' && !isOwnerEmail(result.user?.email)) {
      await appAuth.logout().catch(() => {})
      return Response.json(
        { error: 'Access denied. Only authorized PixelWord super-admin accounts can sign in here.' },
        { status: 403 },
      )
    }

    sendLoginAlertEmail({
      to: email,
      firstName: result.user?.firstName,
      ipAddress: ip,
    }).catch(() => {})
    return Response.json({
      user: result.user,
      token: result.token,
      previewToken: result.token,
    })
  } catch {
    return Response.json({ error: 'Invalid email or password.' }, { status: 401 })
  }
}
