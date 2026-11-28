import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'EvaloraHub — Global AI Evaluator & Data Training Hub';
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
          background: '#07070a',
          color: '#fafafa',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          backgroundImage:
            'radial-gradient(circle at 82% 14%, rgba(99, 102, 241, 0.28), transparent 46%), radial-gradient(circle at 18% 88%, rgba(14, 165, 233, 0.2), transparent 46%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                width: 54,
                height: 54,
                borderRadius: 14,
                background: 'linear-gradient(135deg, #0ea5e9 0%, #3b82f6 50%, #6366f1 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 30,
                fontWeight: 800,
                color: '#ffffff',
              }}
            >
              E
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em' }}>
                Evalora<span style={{ color: '#6366f1' }}>Hub</span>
              </div>
              <div style={{ fontSize: 16, color: '#94a3b8', letterSpacing: '0.16em', textTransform: 'uppercase' }}>
                Learn · Explore · Grow
              </div>
            </div>
          </div>
          <div
            style={{
              padding: '8px 18px',
              borderRadius: 999,
              background: 'rgba(14, 165, 233, 0.14)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              color: '#38bdf8',
              fontSize: 16,
              fontWeight: 600,
              letterSpacing: '0.08em',
            }}
          >
            LIVE JOB BOARD
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 940 }}>
          <div style={{ fontSize: 62, fontWeight: 800, lineHeight: 1.06, letterSpacing: '-0.04em' }}>
            AI Evaluator &amp; Data Training Projects Worldwide.
          </div>
          <div style={{ fontSize: 26, color: '#a1a1aa', lineHeight: 1.4 }}>
            Refreshed daily across 16+ platforms · Accurate country &amp; worldwide filters · Editorial AI News · Email digests
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, fontSize: 19, color: '#e4e4e7' }}>
          <div style={{ padding: '10px 20px', borderRadius: 999, background: '#111218', border: '1px solid #262733' }}>
            16+ Tracked Platforms
          </div>
          <div style={{ padding: '10px 20px', borderRadius: 999, background: '#111218', border: '1px solid #262733' }}>
            AI-Verified Locations
          </div>
          <div style={{ padding: '10px 20px', borderRadius: 999, background: '#111218', border: '1px solid #262733' }}>
            Daily &amp; Weekly Digests
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
