import { ImageResponse } from 'next/og'

export const dynamic = 'force-static'
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 36,
          background: 'linear-gradient(135deg, #6C5FE6 0%, #00A882 100%)',
          color: '#FFFFFF',
          fontSize: 78,
          fontWeight: 900,
          letterSpacing: '-0.04em',
        }}
      >
        PW
      </div>
    ),
    { ...size },
  )
}
