import crypto from 'crypto'
import { getPayloadClient } from '@/lib/payload'

interface StoredOtp {
  hash: string
  expiresAt: number
  attempts: number
  resetToken?: string
  consumed?: boolean
}

const otpCache = new Map<string, StoredOtp>()

function hashOtp(email: string, otp: string): string {
  const secret = process.env.PAYLOAD_SECRET || 'pixelworld-otp-secret'
  return crypto.createHmac('sha256', secret).update(`${email.toLowerCase()}:${otp}`).digest('hex')
}

export async function savePasswordResetOtp(email: string, otp: string): Promise<void> {
  const normalized = email.toLowerCase().trim()
  const hash = hashOtp(normalized, otp)
  const record: StoredOtp = {
    hash,
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0,
  }
  otpCache.set(normalized, record)

  try {
    const payload = await getPayloadClient()
    await payload.create({
      collection: 'audit-logs' as any,
      data: {
        actorType: 'system',
        actorId: normalized,
        actorEmail: normalized,
        action: 'auth.otp_challenge',
        resourceType: 'user',
        resourceId: normalized,
        changes: record,
        status: 'success',
      },
      overrideAccess: true,
    })
  } catch {
    // In-memory fallback already populated
  }
}

export async function verifyPasswordResetOtp(
  email: string,
  otp: string,
): Promise<{ valid: boolean; resetToken?: string; error?: string }> {
  const normalized = email.toLowerCase().trim()
  let record: StoredOtp | undefined = otpCache.get(normalized)
  let logDocId: string | number | undefined

  try {
    const payload = await getPayloadClient()
    const logs = await payload.find({
      collection: 'audit-logs' as any,
      where: {
        and: [
          { action: { equals: 'auth.otp_challenge' } },
          { resourceId: { equals: normalized } },
        ],
      },
      limit: 1,
      sort: '-createdAt',
      overrideAccess: true,
    })
    if (logs.docs.length > 0) {
      const doc = logs.docs[0] as any
      logDocId = doc.id
      if (doc.changes) {
        record = doc.changes as StoredOtp
      }
    }
  } catch {
    // Fallback to otpCache
  }

  if (!record || record.consumed) {
    return { valid: false, error: 'Reset code expired or not found. Please request a new code.' }
  }

  if (Date.now() > record.expiresAt) {
    otpCache.delete(normalized)
    return { valid: false, error: 'Reset code has expired. Please request a new one.' }
  }

  if ((record.attempts || 0) >= 5) {
    otpCache.delete(normalized)
    return { valid: false, error: 'Too many incorrect attempts. Please request a new code.' }
  }

  record.attempts = (record.attempts || 0) + 1
  const providedHash = hashOtp(normalized, otp)

  if (record.hash !== providedHash) {
    otpCache.set(normalized, record)
    if (logDocId) {
      // AuditLogs update is blocked by collection access; write updated state entry
      try {
        const payload = await getPayloadClient()
        await payload.create({
          collection: 'audit-logs' as any,
          data: {
            actorType: 'system',
            actorId: normalized,
            actorEmail: normalized,
            action: 'auth.otp_challenge',
            resourceType: 'user',
            resourceId: normalized,
            changes: record,
            status: 'failure',
          },
          overrideAccess: true,
        })
      } catch {}
    }
    return { valid: false, error: 'Incorrect 6-digit code. Please try again.' }
  }

  const resetToken = crypto.randomBytes(32).toString('hex')
  const verifiedRecord: StoredOtp = {
    ...record,
    resetToken,
    expiresAt: Date.now() + 15 * 60 * 1000,
  }
  otpCache.set(normalized, verifiedRecord)

  try {
    const payload = await getPayloadClient()
    await payload.create({
      collection: 'audit-logs' as any,
      data: {
        actorType: 'system',
        actorId: normalized,
        actorEmail: normalized,
        action: 'auth.otp_challenge',
        resourceType: 'user',
        resourceId: normalized,
        changes: verifiedRecord,
        status: 'success',
      },
      overrideAccess: true,
    })
  } catch {}

  return { valid: true, resetToken }
}

export async function consumeResetToken(email: string, resetToken: string): Promise<boolean> {
  const normalized = email.toLowerCase().trim()
  let record: StoredOtp | undefined = otpCache.get(normalized)

  try {
    const payload = await getPayloadClient()
    const logs = await payload.find({
      collection: 'audit-logs' as any,
      where: {
        and: [
          { action: { equals: 'auth.otp_challenge' } },
          { resourceId: { equals: normalized } },
        ],
      },
      limit: 1,
      sort: '-createdAt',
      overrideAccess: true,
    })
    if (logs.docs.length > 0 && (logs.docs[0] as any).changes) {
      record = (logs.docs[0] as any).changes as StoredOtp
    }
  } catch {}

  if (!record || record.consumed || !record.resetToken || record.resetToken !== resetToken) {
    return false
  }

  if (Date.now() > record.expiresAt) {
    otpCache.delete(normalized)
    return false
  }

  otpCache.delete(normalized)
  try {
    const payload = await getPayloadClient()
    await payload.create({
      collection: 'audit-logs' as any,
      data: {
        actorType: 'system',
        actorId: normalized,
        actorEmail: normalized,
        action: 'auth.otp_challenge',
        resourceType: 'user',
        resourceId: normalized,
        changes: { ...record, consumed: true, resetToken: undefined },
        status: 'success',
      },
      overrideAccess: true,
    })
  } catch {}

  return true
}
