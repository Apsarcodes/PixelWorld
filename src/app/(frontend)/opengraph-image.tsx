import fs from 'node:fs'
import path from 'node:path'
import { ImageResponse } from 'next/og'

export const dynamic = 'force-static'
export const alt = 'PixelWord — Location-Based Digital Advertising Marketplace'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

function getBrandIconDataUri(): string | null {
  try {
    const iconPath = path.join(process.cwd(), 'public', 'pixelword-icon.png')
    const data = fs.readFileSync(iconPath)
    return `data:image/png;base64,${data.toString('base64')}`
  } catch {
    return null
  }
}

export default function OpenGraphImage() {
  const iconDataUri = getBrandIconDataUri()
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: 'linear-gradient(135deg, #F5F7FC 0%, #EEF2FF 55%, #ECFDF5 100%)',
          color: '#0F1117',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {iconDataUri ? (
              <img
                src={iconDataUri}
                width={56}
                height={56}
                style={{ width: 56, height: 56, borderRadius: 14 }}
              />
            ) : (
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  background: 'linear-gradient(135deg, #6C5FE6 0%, #00A882 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                  fontSize: 26,
                  fontWeight: 900,
                }}
              >
                PW
              </div>
            )}
            <div style={{ display: 'flex', fontSize: 34, fontWeight: 900 }}>
              <span style={{ color: '#6C5FE6' }}>Pixel</span>
              <span style={{ color: '#0F1117' }}>Word</span>
            </div>
          </div>

          <div
            style={{
              padding: '10px 22px',
              borderRadius: 999,
              background: 'rgba(108, 95, 230, 0.12)',
              color: '#6C5FE6',
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            pixelword.in
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 960 }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 16,
              fontSize: 70,
              fontWeight: 900,
              lineHeight: 1.05,
              letterSpacing: '-0.03em',
            }}
          >
            <span>Own Your Space.</span>
            <span style={{ color: '#6C5FE6' }}>Get Discovered.</span>
          </div>
          <div style={{ display: 'flex', fontSize: 28, color: '#4B5563', lineHeight: 1.4 }}>
            Interactive Digital Advertising Canvas across 8 Indian Metros — Mumbai, Delhi NCR,
            Bangalore, Chennai, Hyderabad, Pune, Kolkata & Ahmedabad.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 20 }}>
          {[
            'Small 100×100 · ₹50/day',
            'Medium 200×200 · ₹150/day',
            'Large 400×200 · ₹300/day',
            'Instant UPI Activation',
          ].map((pill) => (
            <div
              key={pill}
              style={{
                padding: '12px 20px',
                borderRadius: 14,
                background: '#FFFFFF',
                border: '1px solid rgba(15, 17, 23, 0.08)',
                fontSize: 19,
                fontWeight: 700,
                color: '#0F1117',
              }}
            >
              {pill}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  )
}
