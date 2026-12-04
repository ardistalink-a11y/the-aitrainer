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
          background: '#F6F1E7',
          color: '#0D0D0D',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 14,
                background: '#0D0D0D',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 5,
                padding: '12px',
              }}
            >
              <div style={{ width: '100%', height: 6, borderRadius: 3, background: '#FFFDF9' }} />
              <div style={{ width: '70%', height: 6, borderRadius: 3, background: '#FFFDF9' }} />
              <div style={{ width: '100%', height: 6, borderRadius: 3, background: '#FFFDF9' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontSize: 38, letterSpacing: '-0.04em', lineHeight: 1 }}>
                <span style={{ fontWeight: 800, color: '#0D0D0D' }}>evalora</span>
                <span style={{ fontWeight: 400, color: '#3F4642' }}>hub</span>
              </div>
              <div style={{ fontSize: 14, color: '#5C6963', letterSpacing: '0.16em', textTransform: 'uppercase', marginTop: 4 }}>
                REMOTE AI &amp; HUMAN WORK
              </div>
            </div>
          </div>
          <div
            style={{
              padding: '9px 20px',
              borderRadius: 999,
              background: '#E6F3EC',
              border: '1.5px solid #B7DFC8',
              color: '#0F6B48',
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: '0.08em',
            }}
          >
            LIVE JOB BOARD
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 940 }}>
          <div style={{ fontSize: 62, fontWeight: 800, lineHeight: 1.06, letterSpacing: '-0.04em', color: '#0D0D0D' }}>
            AI Evaluator &amp; Data Training Projects Worldwide.
          </div>
          <div style={{ fontSize: 25, color: '#5C6963', lineHeight: 1.4 }}>
            Refreshed daily across 16+ platforms · Verified remote roles · Curated AI News &amp; Career Insights
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, fontSize: 18, color: '#0D0D0D', fontWeight: 600 }}>
          <div style={{ padding: '10px 20px', borderRadius: 999, background: '#FFFDF9', border: '1.5px solid #DED4C3' }}>
            16+ Tracked Platforms
          </div>
          <div style={{ padding: '10px 20px', borderRadius: 999, background: '#FFFDF9', border: '1.5px solid #DED4C3' }}>
            AI-Verified Locations
          </div>
          <div style={{ padding: '10px 20px', borderRadius: 999, background: '#0D0D0D', color: '#FFFDF9' }}>
            evalorahub.vercel.app
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
