import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'Zeno';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          height: '100%',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          background:
            'radial-gradient(circle at 15% 0%, rgba(47,123,255,0.5), transparent 45%), radial-gradient(circle at 100% 10%, rgba(34,211,238,0.35), transparent 45%), linear-gradient(135deg, #050b1a 0%, #0a1428 100%)',
          color: '#f2f6ff',
          fontSize: 72,
          fontWeight: 700,
          letterSpacing: '-0.03em',
          gap: 16,
        }}
      >
        <div
          style={{
            fontSize: 96,
            backgroundImage: 'linear-gradient(120deg, #fff1b8 0%, #ffcc4d 45%, #f2a916 75%, #ffe08a 100%)',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          ◧
        </div>
        <div
          style={{
            backgroundImage: 'linear-gradient(120deg, #1a3fb8 0%, #2f7bff 55%, #22d3ee 100%)',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          Zeno
        </div>
        <div style={{ fontSize: 28, color: '#ffcc4d' }}>Search by image, not words</div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
