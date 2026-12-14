import { appAuth } from '@/lib/app-auth'
import { isOwnerEmail } from '@/constants/auth'
import { sendEmail } from '@/lib/email/resend'
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter'
import { isValidEmail } from '@/lib/security'

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const rateLimit = checkRateLimit(`admin_test_email:${ip}`, { limit: 15, windowMs: 60000 })
    if (!rateLimit.success) {
      return Response.json({ error: 'Too many requests' }, { status: 429 })
    }

    const user = await appAuth.payloadUser(request)
    const isAdmin =
      user &&
      ((user as any).role === 'admin' ||
        (user as any).collection === 'admins' ||
        isOwnerEmail(user.email))

    if (!isAdmin) {
      return Response.json({ error: 'Forbidden. Admin privileges required.' }, { status: 403 })
    }

    const apiKey = process.env.RESEND_API_KEY?.trim()
    if (!apiKey) {
      return Response.json(
        {
          error:
            'RESEND_API_KEY is not configured in environment variables on this server.',
        },
        { status: 400 },
      )
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const to =
      typeof body.to === 'string' && isValidEmail(body.to.trim())
        ? body.to.trim().toLowerCase()
        : 'founder@pixelword.in'

    let domainStatus = 'unknown'
    try {
      const domRes = await fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(5000),
      })
      if (domRes.ok) {
        const domJson = (await domRes.json()) as {
          data?: Array<{ name?: string; status?: string }>
        }
        const pwDomain = (domJson.data || []).find((d) => d.name === 'pixelword.in')
        domainStatus = pwDomain?.status || 'not_added'
      }
    } catch {}

    const sendRes = await sendEmail({
      to,
      from: 'PixelWord <notifications@pixelword.in>',
      replyTo: 'founder@pixelword.in',
      subject: 'PixelWord Resend Live Delivery Test',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; background: #f4f6fb;">
          <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 28px; border: 1px solid #e2e8f0;">
            <h2 style="margin: 0 0 10px 0; color: #0f172a;">Resend Email Test Succeeded</h2>
            <p style="margin: 0 0 12px 0; font-size: 14px; color: #334155; line-height: 1.6;">
              This live test confirms that PixelWord transactional emails via Resend are delivering cleanly.
            </p>
            <div style="background: #f8fafc; border-radius: 10px; padding: 12px 16px; font-size: 12px; color: #475569; line-height: 1.7;">
              <div><strong>Recipient:</strong> ${to}</div>
              <div><strong>Domain Status (pixelword.in):</strong> ${domainStatus}</div>
              <div><strong>Reply-To:</strong> founder@pixelword.in</div>
              <div><strong>Timestamp (IST):</strong> ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</div>
            </div>
          </div>
        </div>
      `,
    })

    if (!sendRes.success) {
      return Response.json(
        { error: sendRes.error || 'Resend rejected test email.', domainStatus },
        { status: 400 },
      )
    }

    return Response.json({
      ok: true,
      id: sendRes.id,
      to,
      domainStatus,
      message: `Test email sent to ${to} (Resend ID: ${sendRes.id}, pixelword.in domain: ${domainStatus}).`,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to send test email.'
    return Response.json({ error: message }, { status: 400 })
  }
}
