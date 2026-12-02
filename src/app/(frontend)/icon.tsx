import { ImageResponse } from 'next/og'

export const dynamic = 'force-static'
export const size = { width: 32, height: 32 }
export const contentType = 'image/png'

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 8,
          background: 'linear-gradient(135deg, #6C5FE6 0%, #00A882 100%)',
          color: '#FFFFFF',
          fontSize: 16,
          fontWeight: 900,
          letterSpacing: '-0.05em',
        }}
      >
        PW
      </div>
    ),
    { ...size },
  )
}
