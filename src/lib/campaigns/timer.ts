export interface RemainingTimeInfo {
  remainingMs: number
  expired: boolean
  label: string
  shortLabel: string
}

export function formatRemainingTime(
  endsAt?: string | Date | null,
  nowMs: number = Date.now(),
): RemainingTimeInfo {
  if (!endsAt) {
    return {
      remainingMs: 0,
      expired: false,
      label: 'Active',
      shortLabel: 'Live',
    }
  }

  const endMs = typeof endsAt === 'string' ? new Date(endsAt).getTime() : endsAt.getTime()
  if (!Number.isFinite(endMs)) {
    return {
      remainingMs: 0,
      expired: false,
      label: 'Active',
      shortLabel: 'Live',
    }
  }

  const remainingMs = Math.max(0, endMs - nowMs)
  if (remainingMs <= 0) {
    return {
      remainingMs: 0,
      expired: true,
      label: 'Expired',
      shortLabel: 'Expired',
    }
  }

  const totalSeconds = Math.floor(remainingMs / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  if (days >= 1) {
    return {
      remainingMs,
      expired: false,
      label: `${days}d ${hours}h ${minutes}m left`,
      shortLabel: `${days}d ${hours}h left`,
    }
  }

  if (hours >= 1) {
    return {
      remainingMs,
      expired: false,
      label: `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s left`,
      shortLabel: `${hours}h ${minutes}m left`,
    }
  }

  return {
    remainingMs,
    expired: false,
    label: `${minutes}m ${String(seconds).padStart(2, '0')}s left`,
    shortLabel: `${minutes}m left`,
  }
}
