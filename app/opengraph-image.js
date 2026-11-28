import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'The AITrainer — Curated Global AI Training & RLHF Projects';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 84px',
          background: '#09090b',
          color: '#fafafa',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          backgroundImage:
            'radial-gradient(circle at 85% 15%, rgba(244, 63, 94, 0.22), transparent 45%), radial-gradient(circle at 15% 90%, rgba(56, 189, 248, 0.12), transparent 45%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: '#18181b',
              border: '1px solid #27272a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 26,
              fontWeight: 800,
              color: '#fafafa',
            }}
          >
            AI
          </div>
          <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.03em' }}>
            The <span style={{ color: '#f43f5e' }}>AI</span>Trainer
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 940 }}>
          <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.06, letterSpacing: '-0.04em' }}>
            Global AI training &amp; RLHF projects in one minimal board.
          </div>
          <div style={{ fontSize: 28, color: '#a1a1aa', lineHeight: 1.4 }}>
            Updated daily across 16+ platforms · Country &amp; Worldwide filters · AI News · Daily email digests
          </div>
        </div>

        <div style={{ display: 'flex', gap: 16, fontSize: 20, color: '#d4d4d8' }}>
          <div style={{ padding: '10px 20px', borderRadius: 999, background: '#18181b', border: '1px solid #27272a' }}>
            16+ Platforms
          </div>
          <div style={{ padding: '10px 20px', borderRadius: 999, background: '#18181b', border: '1px solid #27272a' }}>
            250 Countries
          </div>
          <div style={{ padding: '10px 20px', borderRadius: 999, background: '#18181b', border: '1px solid #27272a' }}>
            Daily Digest Alerts
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
