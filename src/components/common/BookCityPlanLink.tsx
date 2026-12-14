'use client'

import Link from 'next/link'
import React from 'react'

export function BookCityPlanLink({
  citySlug,
  sizeKey,
  durationDays = 7,
  className,
  children,
}: {
  citySlug: string
  sizeKey: 'small' | 'medium' | 'large'
  durationDays?: number
  className?: string
  children: React.ReactNode
}) {
  return (
    <Link
      href={`/canvas/${encodeURIComponent(citySlug)}`}
      onClick={() => {
        try {
          sessionStorage.setItem(
            'pixelworld_canvas_preset',
            JSON.stringify({ size: sizeKey, duration: durationDays }),
          )
        } catch {}
      }}
      className={className}
    >
      {children}
    </Link>
  )
}
