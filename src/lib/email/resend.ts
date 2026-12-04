/**
 * Resend Email Service for PixelWord
 *
 * Dedicated sender identities on verified pixelword.in domain:
 * - welcome@pixelword.in       : Signup welcome & login security alerts
 * - security@pixelword.in      : Password reset OTPs & password changed confirmations
 * - billing@pixelword.in       : Booking UTR receipts, GST tax invoices, payment rejections & refunds
 * - notifications@pixelword.in : Moderation updates, campaign deletion, and expiry reminders
 *
 * Uses Resend REST API with automatic fallback to onboarding@resend.dev
 * when custom domain DNS verification is still in progress.
 */

interface SendEmailParams {
  to: string | string[]
  subject: string
  html: string
  from?: string
  replyTo?: string
}

const SENDERS = {
  welcome: 'PixelWord <welcome@pixelword.in>',
  security: 'PixelWord Security <security@pixelword.in>',
  billing: 'PixelWord Billing <billing@pixelword.in>',
  notifications: 'PixelWord <notifications@pixelword.in>',
} as const

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function wrapEmailLayout(options: {
  badge: string
  heading: string
  subheading: string
  accentGradient?: string
  bodyHtml: string
  ctaLabel?: string
  ctaUrl?: string
  recipientEmail: string
  supportEmail?: string
}): string {
  const gradient = options.accentGradient || 'linear-gradient(135deg, #6C5FE6, #4434B8)'
  const supportEmail = options.supportEmail || 'support@pixelword.in'

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f6fb; color: #1c1c24; margin: 0; padding: 24px 12px;">
  <div style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 6px 24px rgba(15,23,42,0.06); border: 1px solid #e2e8f0;">
    <div style="background: ${gradient}; padding: 32px 28px; text-align: center; color: #ffffff;">
      <div style="display: inline-block; background: rgba(255,255,255,0.2); padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 12px;">
        ${esc(options.badge)}
      </div>
      <h1 style="margin: 0 0 6px 0; font-size: 22px; font-weight: 800; letter-spacing: -0.3px;">${esc(options.heading)}</h1>
      <p style="margin: 0; font-size: 13px; opacity: 0.9;">${esc(options.subheading)}</p>
    </div>

    <div style="padding: 28px;">
      ${options.bodyHtml}
      ${
        options.ctaLabel && options.ctaUrl
          ? `<div style="text-align: center; margin: 28px 0 8px 0;">
               <a href="${esc(options.ctaUrl)}" style="background: #6C5FE6; color: #ffffff !important; padding: 13px 26px; border-radius: 10px; font-size: 14px; font-weight: 700; text-decoration: none; display: inline-block;">
                 ${esc(options.ctaLabel)}
               </a>
             </div>`
          : ''
      }
    </div>

    <div style="text-align: center; padding: 20px 28px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; line-height: 1.6;">
      <p style="margin: 0 0 4px 0; font-weight: 600; color: #334155;">PixelWord · Rafim Media (Chennai, Tamil Nadu, India)</p>
      <p style="margin: 0;">Recipient: ${esc(options.recipientEmail)} • Support: <a href="mailto:${esc(supportEmail)}" style="color: #6C5FE6; text-decoration: none;">${esc(supportEmail)}</a></p>
    </div>
  </div>
</body>
</html>`
}

function detailsTable(rows: Array<[string, string]>): string {
  return `<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px 20px; margin: 18px 0;">
    ${rows
      .map(
        ([label, val], idx) => `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; ${idx < rows.length - 1 ? 'border-bottom: 1px solid #edf2f7;' : ''} font-size: 13px;">
        <span style="color: #64748b; font-weight: 500;">${esc(label)}</span>
        <span style="color: #0f172a; font-weight: 700; text-align: right;">${esc(val)}</span>
      </div>`,
      )
      .join('')}
  </div>`
}

export async function sendEmail({
  to,
  subject,
  html,
  from,
  replyTo,
}: SendEmailParams): Promise<{ success: boolean; id?: string; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY

  if (!apiKey) {
    console.log(`[Email Mock (No RESEND_API_KEY)] To: ${to} | Subject: ${subject}`)
    return { success: true, id: 'mock-email-id' }
  }

  const sender = process.env.RESEND_FROM_EMAIL || from || SENDERS.notifications
  const resolvedReplyTo = replyTo || 'support@pixelword.in'

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: sender,
        to: Array.isArray(to) ? to : [to],
        subject,
        html,
        reply_to: resolvedReplyTo,
      }),
    })

    const data = await res.json()

    if (!res.ok) {
      console.error('[Resend Error]', data)
      const msg = String(data?.message || '')
      if (
        (msg.includes('domain is not verified') || msg.includes('testing domain') || msg.includes('from_email')) &&
        !sender.includes('onboarding@resend.dev')
      ) {
        console.warn('[Resend] Domain verification pending in Resend dashboard. Falling back to onboarding@resend.dev...')
        try {
          const fallbackRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              from: 'PixelWord <onboarding@resend.dev>',
              to: Array.isArray(to) ? to : [to],
              subject,
              html,
              reply_to: resolvedReplyTo,
            }),
          })
          const fallbackData = await fallbackRes.json()
          if (fallbackRes.ok) {
            console.log('[Resend] Sent successfully via onboarding@resend.dev fallback:', fallbackData.id)
            return { success: true, id: fallbackData.id }
          }
        } catch (fallbackErr) {
          console.error('[Resend Fallback Error]', fallbackErr)
        }
      }
      return { success: false, error: data?.message || 'Failed to send email' }
    }

    return { success: true, id: data.id }
  } catch (err: any) {
    console.error('[Resend Exception]', err)
    return { success: false, error: err?.message || 'Network error' }
  }
}

/**
 * 1. Welcome Email on Account Creation
 */
export async function sendWelcomeEmail(params: { to: string; firstName: string }) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const html = wrapEmailLayout({
    badge: 'Welcome to PixelWord',
    heading: `Welcome aboard, ${params.firstName || 'Advertiser'}!`,
    subheading: 'Your PixelWord digital canvas account is ready.',
    bodyHtml: `
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-top: 0;">
        Thank you for joining <strong>PixelWord</strong> — India's location-based interactive digital advertising canvas across 8 major metros.
      </p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        You can pick any Small (100×100 px), Medium (200×200 px), or Large (400×200 px) space starting from <strong>₹50/day</strong>, attach direct WhatsApp/Call/Website CTAs, and download 18% GST tax invoices with your Business GSTIN.
      </p>`,
    ctaLabel: 'Explore Live City Canvases →',
    ctaUrl: `${siteUrl}/canvas`,
    recipientEmail: params.to,
    supportEmail: 'support@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: 'Welcome to PixelWord — Start Advertising Across 8 Indian Metros',
    html,
    from: SENDERS.welcome,
    replyTo: 'support@pixelword.in',
  })
}

/**
 * 2. Sign-In Notification Email
 */
export async function sendLoginAlertEmail(params: {
  to: string
  firstName?: string
  ipAddress?: string
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const when = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
  const html = wrapEmailLayout({
    badge: 'Account Sign-In',
    heading: 'New Sign-In to Your PixelWord Account',
    subheading: 'We noticed a new login session on your advertiser account.',
    bodyHtml: `
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-top: 0;">
        Hi <strong>${esc(params.firstName || params.to.split('@')[0])}</strong>,
      </p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        Your PixelWord account was just signed in:
      </p>
      ${detailsTable([
        ['Account', params.to],
        ['Time (IST)', when],
        ['IP Address', params.ipAddress || 'Web Session'],
      ])}
      <p style="font-size: 13px; color: #64748b; line-height: 1.6;">
        If this was you, no action is needed. If you didn’t recognize this sign-in, please reset your password immediately or email <strong>support@pixelword.in</strong>.
      </p>`,
    ctaLabel: 'Open My Dashboard →',
    ctaUrl: `${siteUrl}/?screen=dashboard`,
    recipientEmail: params.to,
    supportEmail: 'support@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: 'New Sign-In to Your PixelWord Account',
    html,
    from: SENDERS.welcome,
    replyTo: 'support@pixelword.in',
  })
}

/**
 * 3. Forgot Password 6-Digit OTP Verification Code Email
 */
export async function sendPasswordResetOtpEmail(params: { to: string; otp: string }) {
  const html = wrapEmailLayout({
    badge: 'Security Verification',
    heading: 'Password Reset Code',
    subheading: 'Use this 6-digit code to reset your PixelWord password.',
    bodyHtml: `
      <div style="background: #f1f5f9; border-radius: 12px; padding: 20px; text-align: center; margin: 12px 0 22px 0; border: 1px dashed #cbd5e1;">
        <span style="font-size: 34px; font-weight: 900; letter-spacing: 10px; color: #6C5FE6; font-family: monospace;">${esc(params.otp)}</span>
      </div>
      <p style="font-size: 13px; color: #64748b; line-height: 1.6; text-align: center; margin: 0;">
        This code expires in <strong>10 minutes</strong>. If you did not request a password reset, you can safely ignore this email.
      </p>`,
    recipientEmail: params.to,
    supportEmail: 'support@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: `${params.otp} is your PixelWord password reset code`,
    html,
    from: SENDERS.security,
    replyTo: 'support@pixelword.in',
  })
}

/**
 * 4. Password Changed Security Confirmation Email
 */
export async function sendPasswordChangedEmail(params: { to: string; firstName?: string }) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const when = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
  const html = wrapEmailLayout({
    badge: 'Security Update',
    heading: 'Your Password Was Updated',
    subheading: 'Confirmation of a recent password change on PixelWord.',
    accentGradient: 'linear-gradient(135deg, #00A882, #007A5E)',
    bodyHtml: `
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-top: 0;">
        Hi <strong>${esc(params.firstName || params.to.split('@')[0])}</strong>,
      </p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        Your PixelWord account password was successfully updated at <strong>${esc(when)}</strong> IST.
      </p>
      <p style="font-size: 13px; color: #64748b; line-height: 1.6;">
        If you did not authorize this change, please contact <strong>support@pixelword.in</strong> immediately.
      </p>`,
    ctaLabel: 'Sign In to Account',
    ctaUrl: `${siteUrl}/?screen=login`,
    recipientEmail: params.to,
    supportEmail: 'support@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: 'Security Alert: Your PixelWord password was changed',
    html,
    from: SENDERS.security,
    replyTo: 'support@pixelword.in',
  })
}

/**
 * 5. Ad Booking Pending Verification Receipt (Issued upon UTR Submission)
 */
export async function sendPaymentPendingReceiptEmail(params: {
  to: string
  customerName: string
  orderId: string
  utr: string
  campaignName: string
  city: string
  days: number
  subtotal: number
  gstAmount: number
  totalAmount: number
  gstin?: string
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const rows: Array<[string, string]> = [
    ['Order Reference', params.orderId],
    ['Submitted 12-Digit UTR', params.utr],
    ['Campaign', params.campaignName],
    ['Target City', `${params.city} (${params.days} Days)`],
    ['Taxable Base Amount', `₹${params.subtotal.toLocaleString('en-IN')}`],
    ['GST (18%)', `₹${params.gstAmount.toLocaleString('en-IN')}`],
    ['Total Amount Submitted', `₹${params.totalAmount.toLocaleString('en-IN')}`],
  ]
  if (params.gstin) rows.splice(4, 0, ['Buyer GSTIN (ITC)', params.gstin])

  const html = wrapEmailLayout({
    badge: 'Booking Receipt • Pending Bank Check',
    heading: 'UPI UTR Received',
    subheading: 'Your slot is held while bank settlement verification completes.',
    accentGradient: 'linear-gradient(135deg, #D97706, #B45309)',
    bodyHtml: `
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-top: 0;">
        Hi <strong>${esc(params.customerName)}</strong>,
      </p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        We received your 12-digit UPI UTR reference for <strong>${esc(params.campaignName)}</strong>. As soon as settlement matches in our bank ledger, your campaign goes live automatically and your official PAID GST Tax Invoice will be sent.
      </p>
      ${detailsTable(rows)}
      <p style="font-size: 12px; color: #64748b; line-height: 1.6;">
        If activation takes longer than 4 business hours, reply to this email or write to <strong>billing@pixelword.in</strong> with your Order ID &amp; UTR.
      </p>`,
    ctaLabel: 'Track Booking in Dashboard →',
    ctaUrl: `${siteUrl}/?screen=dashboard`,
    recipientEmail: params.to,
    supportEmail: 'billing@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: `Booking Receipt (${params.orderId}) — UTR Pending Verification | PixelWord`,
    html,
    from: SENDERS.billing,
    replyTo: 'billing@pixelword.in',
  })
}

/**
 * 6. Official Order Confirmation & 18% GST Tax Invoice Email
 */
export async function sendOrderConfirmationEmail(params: {
  to: string
  customerName: string
  invoiceNumber: string
  campaignName: string
  city: string
  slotName?: string
  days: number
  subtotal: number
  gstAmount: number
  totalAmount: number
  utr?: string
  gstin?: string
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const canvasUrl = `${siteUrl}/canvas?city=${encodeURIComponent(params.city.toLowerCase())}`
  const rows: Array<[string, string]> = [
    ['Invoice Number', params.invoiceNumber],
    ['Campaign Title', params.campaignName],
    ['Target City', params.city],
    ['Duration', `${params.days} Days`],
  ]
  if (params.utr) rows.push(['UPI UTR / Reference', params.utr])
  if (params.gstin) rows.push(['Buyer GSTIN (ITC)', params.gstin])
  rows.push(['Taxable Base Amount', `₹${params.subtotal.toLocaleString('en-IN')}`])
  rows.push(['GST (18% Govt. Tax)', `₹${params.gstAmount.toLocaleString('en-IN')}`])
  rows.push(['Total Paid (Inc. Taxes)', `₹${params.totalAmount.toLocaleString('en-IN')}`])

  const html = wrapEmailLayout({
    badge: 'Tax Invoice • Paid & Confirmed',
    heading: 'Payment Confirmed & Ad Live!',
    subheading: `Official GST Receipt ${params.invoiceNumber}`,
    accentGradient: 'linear-gradient(135deg, #6C5FE6, #00A882)',
    bodyHtml: `
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-top: 0;">
        Hi <strong>${esc(params.customerName)}</strong>,
      </p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        Your UPI payment has been verified and your ad space is now <strong>LIVE</strong> on the <strong>${esc(params.city)}</strong> canvas. You can also download a printable A4 GST Tax Invoice PDF anytime from your Dashboard.
      </p>
      ${detailsTable(rows)}`,
    ctaLabel: 'View Live on Canvas →',
    ctaUrl: canvasUrl,
    recipientEmail: params.to,
    supportEmail: 'billing@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: `Payment Confirmed & GST Invoice ${params.invoiceNumber} — PixelWord`,
    html,
    from: SENDERS.billing,
    replyTo: 'billing@pixelword.in',
  })
}

/**
 * 7. Payment Verification Rejected Alert
 */
export async function sendPaymentRejectedEmail(params: {
  to: string
  customerName: string
  paymentId: string
  utr?: string
  amount: number
  reason?: string
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const html = wrapEmailLayout({
    badge: 'Payment Action Required',
    heading: 'UPI Transaction Could Not Be Verified',
    subheading: `Reference #${params.paymentId}`,
    accentGradient: 'linear-gradient(135deg, #DC2626, #991B1B)',
    bodyHtml: `
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-top: 0;">
        Hi <strong>${esc(params.customerName)}</strong>,
      </p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        We could not match your submitted UPI reference in our bank settlement ledger, so the held slot has been released and your campaign remains in Draft.
      </p>
      ${detailsTable([
        ['Payment ID', params.paymentId],
        ['Submitted UTR', params.utr || '—'],
        ['Amount', `₹${params.amount.toLocaleString('en-IN')}`],
        ['Note', params.reason || 'UTR could not be matched with settlement.'],
      ])}
      <p style="font-size: 13px; color: #64748b; line-height: 1.6;">
        If your bank was debited, reply to this email with your payment screenshot or email <strong>billing@pixelword.in</strong> for immediate manual review.
      </p>`,
    ctaLabel: 'Review Booking in Dashboard',
    ctaUrl: `${siteUrl}/?screen=dashboard`,
    recipientEmail: params.to,
    supportEmail: 'billing@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: `Action Needed: UPI Verification Update (${params.paymentId}) — PixelWord`,
    html,
    from: SENDERS.billing,
    replyTo: 'billing@pixelword.in',
  })
}

/**
 * 8. Refund Processed Confirmation Email
 */
export async function sendPaymentRefundedEmail(params: {
  to: string
  customerName: string
  paymentId: string
  amount: number
  reason: string
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const html = wrapEmailLayout({
    badge: 'Refund Processed',
    heading: 'Your Refund Has Been Initiated',
    subheading: `Payment #${params.paymentId}`,
    accentGradient: 'linear-gradient(135deg, #0284C7, #0369A1)',
    bodyHtml: `
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-top: 0;">
        Hi <strong>${esc(params.customerName)}</strong>,
      </p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        A refund of <strong>₹${params.amount.toLocaleString('en-IN')}</strong> has been processed back to your original UPI / bank account (typically credited within 5–7 business days).
      </p>
      ${detailsTable([
        ['Payment ID', params.paymentId],
        ['Refund Amount', `₹${params.amount.toLocaleString('en-IN')}`],
        ['Reason', params.reason],
      ])}`,
    ctaLabel: 'Open Billing History',
    ctaUrl: `${siteUrl}/?screen=dashboard`,
    recipientEmail: params.to,
    supportEmail: 'billing@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: `Refund Processed (₹${params.amount.toLocaleString('en-IN')}) — PixelWord`,
    html,
    from: SENDERS.billing,
    replyTo: 'billing@pixelword.in',
  })
}

/**
 * 9. Ad Moderation & Status Update Email
 */
export async function sendCampaignModerationEmail(params: {
  to: string
  customerName: string
  campaignName: string
  action: 'approve' | 'reject' | 'flag' | 'takedown'
  reason?: string
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const isApproved = params.action === 'approve'
  const statusLabel = isApproved
    ? 'Approved & Live on Canvas'
    : params.action === 'reject'
      ? 'Not Approved (Draft)'
      : params.action === 'flag'
        ? 'Flagged for Review'
        : 'Taken Down'

  const html = wrapEmailLayout({
    badge: isApproved ? 'Ad Approved' : 'Ad Status Update',
    heading: isApproved
      ? `Your Ad "${params.campaignName}" Is Now Live!`
      : `Campaign Update: ${statusLabel}`,
    subheading: 'PixelWord Moderation & Quality Team',
    accentGradient: isApproved
      ? 'linear-gradient(135deg, #00A882, #007A5E)'
      : 'linear-gradient(135deg, #D97706, #991B1B)',
    bodyHtml: `
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-top: 0;">
        Hi <strong>${esc(params.customerName)}</strong>,
      </p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        ${
          isApproved
            ? `Great news! Your campaign <strong>${esc(params.campaignName)}</strong> passed moderation review and is live on PixelWord.`
            : `Your campaign <strong>${esc(params.campaignName)}</strong> status was updated to <strong>${esc(statusLabel)}</strong>.`
        }
      </p>
      ${detailsTable([
        ['Campaign', params.campaignName],
        ['Current Status', statusLabel],
        ...(params.reason ? [['Reviewer Note', params.reason] as [string, string]] : []),
      ])}`,
    ctaLabel: isApproved ? 'View on Live Canvas →' : 'Open Dashboard →',
    ctaUrl: isApproved ? `${siteUrl}/canvas` : `${siteUrl}/?screen=dashboard`,
    recipientEmail: params.to,
    supportEmail: 'support@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: isApproved
      ? `Ad Live: "${params.campaignName}" Approved — PixelWord`
      : `Campaign Update (${statusLabel}): "${params.campaignName}" — PixelWord`,
    html,
    from: SENDERS.notifications,
    replyTo: 'support@pixelword.in',
  })
}

/**
 * 10. Ad Deleted Confirmation Email
 */
export async function sendCampaignDeletedEmail(params: {
  to: string
  customerName: string
  campaignName: string
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const when = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
  const html = wrapEmailLayout({
    badge: 'Campaign Deleted',
    heading: 'Ad Campaign Removed',
    subheading: 'Your campaign has been deleted and its slot released.',
    accentGradient: 'linear-gradient(135deg, #475569, #334155)',
    bodyHtml: `
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-top: 0;">
        Hi <strong>${esc(params.customerName)}</strong>,
      </p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        This confirms your ad campaign <strong>${esc(params.campaignName)}</strong> was deleted from your account and any linked canvas slot was released back to open inventory. Historical paid GST invoices remain accessible in your billing records.
      </p>
      ${detailsTable([
        ['Deleted Campaign', params.campaignName],
        ['Removed At (IST)', when],
      ])}`,
    ctaLabel: 'Open Advertiser Dashboard',
    ctaUrl: `${siteUrl}/?screen=dashboard`,
    recipientEmail: params.to,
    supportEmail: 'support@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: `Campaign Deleted: "${params.campaignName}" — PixelWord`,
    html,
    from: SENDERS.notifications,
    replyTo: 'support@pixelword.in',
  })
}

/**
 * 11. Ad Expiring Soon / Expired Notification Email
 */
export async function sendCampaignExpiryEmail(params: {
  to: string
  customerName: string
  campaignName: string
  endsAt: string
  expired: boolean
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const endDateStr = new Date(params.endsAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const html = wrapEmailLayout({
    badge: params.expired ? 'Campaign Ended' : 'Renewal Reminder',
    heading: params.expired
      ? `Your Ad "${params.campaignName}" Has Ended`
      : `Your Ad "${params.campaignName}" Expires Soon`,
    subheading: params.expired
      ? 'Renew anytime to reclaim your spot on the canvas.'
      : `Scheduled end date: ${endDateStr}`,
    accentGradient: params.expired
      ? 'linear-gradient(135deg, #64748B, #334155)'
      : 'linear-gradient(135deg, #F59E0B, #D97706)',
    bodyHtml: `
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin-top: 0;">
        Hi <strong>${esc(params.customerName)}</strong>,
      </p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        ${
          params.expired
            ? `Your campaign <strong>${esc(params.campaignName)}</strong> reached its scheduled end date (${esc(endDateStr)}) and has moved back to draft/ended status.`
            : `Your campaign <strong>${esc(params.campaignName)}</strong> is scheduled to expire on <strong>${esc(endDateStr)}</strong>. Renew now to keep your canvas slot live without interruption.`
        }
      </p>
      ${detailsTable([
        ['Campaign', params.campaignName],
        ['End Date', endDateStr],
        ['Status', params.expired ? 'Expired' : 'Expiring Soon'],
      ])}`,
    ctaLabel: 'Renew Campaign Now →',
    ctaUrl: `${siteUrl}/?screen=expiring`,
    recipientEmail: params.to,
    supportEmail: 'support@pixelword.in',
  })

  return sendEmail({
    to: params.to,
    subject: params.expired
      ? `Campaign Ended: "${params.campaignName}" — Renew on PixelWord`
      : `Expiring Soon (${endDateStr}): "${params.campaignName}" — PixelWord`,
    html,
    from: SENDERS.notifications,
    replyTo: 'support@pixelword.in',
  })
}

export async function sendPasswordResetEmail(params: { to: string; resetToken: string }) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelword.in'
  const resetUrl = `${siteUrl}/reset-password?token=${params.resetToken}`
  const html = wrapEmailLayout({
    badge: 'Password Reset',
    heading: 'Reset Your PixelWord Password',
    subheading: 'Click below to set a new password.',
    bodyHtml: `<p style="font-size: 14px; color: #475569; line-height: 1.6;">If you did not request this reset, you can ignore this email.</p>`,
    ctaLabel: 'Reset Password',
    ctaUrl: resetUrl,
    recipientEmail: params.to,
    supportEmail: 'support@pixelword.in',
  })
  return sendEmail({
    to: params.to,
    subject: 'Reset your PixelWord password',
    html,
    from: SENDERS.security,
    replyTo: 'support@pixelword.in',
  })
}
