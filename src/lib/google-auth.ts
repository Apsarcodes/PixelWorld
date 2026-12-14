import 'server-only'
import { isOwnerEmail } from '@/constants/auth'
import crypto from 'crypto'
import { getPayloadClient } from '@/lib/payload'
import { appAuth } from '@/lib/app-auth'
import { ensureUserOrganization } from '@/lib/organization'

export interface GoogleUserProfile {
  email: string
  firstName: string
  lastName?: string
  picture?: string
  sub?: string
}

export function getSiteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  if (process.env.NODE_ENV === 'production') return 'https://pixelword.in'
  return 'http://localhost:3000'
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
}

export function getGoogleRedirectUri(origin?: string): string {
  const siteUrl = origin || getSiteUrl()
  return `${siteUrl.replace(/\/+$/, '')}/api/app-auth/google/callback`
}

export function generateOAuthState(): string {
  return crypto.randomBytes(32).toString('hex')
}

export function getGoogleAuthorizationUrl(state: string, origin?: string): string {
  const siteUrl = origin || getSiteUrl()
  if (!isGoogleOAuthConfigured()) {
    return `${siteUrl}/?auth_error=google_oauth_credentials_missing`
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!
  const redirectUri = getGoogleRedirectUri(origin)
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account',
  })

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
}

export async function exchangeGoogleCodeForProfile(
  code: string,
  redirectUriParam?: string,
): Promise<GoogleUserProfile> {
  const clientId = process.env.GOOGLE_CLIENT_ID!
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET!
  const redirectUri = redirectUriParam || getGoogleRedirectUri()

  // 1. Exchange code for access token
  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  })

  if (!tokenResponse.ok) {
    const errorBody = await tokenResponse.text()
    throw new Error(`Google token exchange failed: ${errorBody}`)
  }

  const tokenData = await tokenResponse.json()
  const accessToken = tokenData.access_token

  // 2. Fetch user profile with access token
  const userinfoResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!userinfoResponse.ok) {
    throw new Error('Failed to fetch user information from Google.')
  }

  const userinfo = await userinfoResponse.json()

  if (!userinfo.email || !userinfo.email_verified) {
    throw new Error('Google account email is missing or unverified.')
  }

  return {
    email: userinfo.email.toLowerCase().trim(),
    firstName: userinfo.given_name || userinfo.name || 'User',
    lastName: userinfo.family_name || '',
    picture: userinfo.picture,
    sub: userinfo.sub,
  }
}

export async function upsertGoogleAccount(profile: GoogleUserProfile) {
  const payload = await getPayloadClient()
  const email = profile.email.toLowerCase().trim()
  const assignedRole: 'admin' | 'user' = isOwnerEmail(email) ? 'admin' : 'user'

  // 1. Check if user already exists
  const existing = await payload.find({
    collection: 'users',
    where: { email: { equals: email } },
    limit: 1,
    overrideAccess: true,
  })

  let userDoc = existing.docs[0]

  if (userDoc && (userDoc as any).status && (userDoc as any).status !== 'active') {
    throw new Error('This account has been suspended by PixelWord administration.')
  }

  if (!userDoc) {
    // 2. Create new user account with secure random password for OAuth accounts
    const secureRandomPassword = crypto.randomBytes(32).toString('hex') + 'Aa1!'
    userDoc = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email,
        password: secureRandomPassword,
        firstName: profile.firstName || 'User',
        lastName: profile.lastName || '',
        accountType: 'advertiser',
        role: assignedRole,
        status: 'active',
        termsAcceptedAt: new Date().toISOString(),
      },
    })
  } else if (assignedRole === 'admin' && (userDoc as any).role !== 'admin') {
    userDoc = await payload.update({
      collection: 'users',
      id: userDoc.id,
      overrideAccess: true,
      data: { role: 'admin' },
    })
  }

  // Ensure organization is linked to the user
  try {
    const orgId = await ensureUserOrganization(userDoc as any, payload)
    ;(userDoc as any).defaultOrganization = orgId
  } catch (orgErr) {
    console.warn('[Google Auth] Organization provisioning warning:', orgErr)
  }

  // 3. Issue authentic session token and set session cookie
  const session = await appAuth.issueSessionForUser(userDoc as any)

  return {
    user: session.user,
    token: session.token,
  }
}
