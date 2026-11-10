import { ImageResponse } from 'next/og'

export const runtime = 'edge'
export const size = { width: 32, height: 32 }
export const contentType = 'image/png'

// shortcut: satori (next/og) cannot read CSS variables, so brand colors are inlined.
// 32x32 with `borderRadius: 50%` gives a crisp circle; the PNG keeps the corners transparent.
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
          backgroundColor: '#2F523E',
          borderRadius: '50%',
          padding: '4px',
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.4 19 2c1 2 2 4.1 2 9 0 4.9-4 9-9 9z" />
          <path d="M11 20v-5a4 4 0 0 1 4-4h5" />
        </svg>
      </div>
    ),
    { ...size },
  )
}
