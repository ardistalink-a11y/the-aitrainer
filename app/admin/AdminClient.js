'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

const S = {
  page: {
    minHeight: '100vh',
    background: '#07070a',
    color: '#e2e8f0',
    fontFamily: 'var(--font-sans), system-ui, -apple-system, sans-serif',
    paddingBottom: 84,
  },
  wrap: {
    maxWidth: 1080,
    margin: '0 auto',
    padding: '16px 16px 32px',
  },
  card: {
    background: '#111218',
    border: '1px solid #1f2230',
    borderRadius: 14,
    padding: 16,
  },
  pill: (bg, color, border) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 10px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 600,
    background: bg,
    color,
    border: `1px solid ${border || 'transparent'}`,
  }),
  btn: (variant = 'primary') => {
    const map = {
      primary: { bg: '#2563eb', color: '#fff', border: '#3b82f6' },
      success: { bg: '#059669', color: '#fff', border: '#10b981' },
      danger: { bg: '#dc2626', color: '#fff', border: '#ef4444' },
      ghost: { bg: '#181a24', color: '#cbd5e1', border: '#2a2e3f' },
    }[variant] || { bg: '#2563eb', color: '#fff', border: '#3b82f6' };
    return {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      padding: '9px 14px',
      borderRadius: 10,
      fontSize: 13,
      fontWeight: 600,
      background: map.bg,
      color: map.color,
      border: `1px solid ${map.border}`,
      cursor: 'pointer',
      transition: 'opacity 0.15s',
    };
  },
  input: {
    width: '100%',
    background: '#0b0c10',
    color: '#f8fafc',
    border: '1px solid #262a3a',
    borderRadius: 10,
    padding: '11px 14px',
    fontSize: 14,
    outline: 'none',
  },
};

const QUICK_PROMPTS = [
  'Analisa performa FB minggu ini & topik apa yang paling ramai?',
  'Kasih 5 job gaji tertinggi yang paling cuan buat aku pasang referral hari ini',
  'Antrean jadwal FB aman sampai kapan? Apa yang perlu aku lakukan hari ini?',
  'Buatin 1 ide post berita AI paling menarik hari ini dalam English',
];

export default function AdminClient() {
  const [authState, setAuthState] = useState({ loading: true, authenticated: false, configured: true });
  const [pin, setPin] = useState('');
  const [pinErr, setPinErr] = useState('');

  const [tab, setTab] = useState('copilot');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');

  // Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const chatEndRef = useRef(null);

  // Referral paste state
  const [quickRefUrl, setQuickRefUrl] = useState('');
  const [inlineRefMap, setInlineRefMap] = useState({});
  const [busyKey, setBusyKey] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 4500);
  };

  const fetchOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthState((s) => ({ ...s, authenticated: false }));
        return;
      }
      const json = await res.json();
      if (res.ok) setData(json);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch('/api/admin/auth', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        setAuthState({ loading: false, authenticated: Boolean(j.authenticated), configured: Boolean(j.configured) });
        if (j.authenticated) fetchOverview();
      })
      .catch(() => setAuthState({ loading: false, authenticated: false, configured: true }));
  }, [fetchOverview]);

  // Auto-refresh every 30s while authenticated
  useEffect(() => {
    if (!authState.authenticated) return;
    const t = setInterval(() => fetchOverview(true), 30000);
    return () => clearInterval(t);
  }, [authState.authenticated, fetchOverview]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [data?.chatMessages?.length, chatSending]);

  async function handleLogin(e) {
    e.preventDefault();
    setPinErr('');
    const res = await fetch('/api/admin/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    const j = await res.json();
    if (!res.ok) {
      setPinErr(j.error || 'Login gagal');
      return;
    }
    setPin('');
    setAuthState({ loading: false, authenticated: true, configured: true });
    fetchOverview();
  }

  async function handleLogout() {
    await fetch('/api/admin/auth', { method: 'DELETE' });
    setAuthState({ loading: false, authenticated: false, configured: true });
    setData(null);
  }

  async function sendChat(textOverride) {
    const text = (textOverride ?? chatInput).trim();
    if (!text || chatSending) return;
    setChatInput('');
    setChatSending(true);
    // Optimistic append
    setData((prev) =>
      prev ? { ...prev, chatMessages: [...(prev.chatMessages || []), { id: 'tmp-u', role: 'user', content: text }] } : prev
    );
    try {
      const res = await fetch('/api/admin/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal menghubungi Co-Pilot');
      await fetchOverview(true);
    } catch (err) {
      notify('⚠️ ' + err.message);
      await fetchOverview(true);
    } finally {
      setChatSending(false);
    }
  }

  async function clearChat() {
    await fetch('/api/admin/chat', { method: 'DELETE' });
    await fetchOverview(true);
    notify('🧹 Riwayat chat dibersihkan');
  }

  async function queueCommand(command, label) {
    setBusyKey(command);
    try {
      const res = await fetch('/api/admin/commands', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal');
      notify(
        data?.laptop?.online
          ? `✅ ${label} dikirim ke n8n laptop (jalan dalam ~5 detik)`
          : `🕒 ${label} masuk antrean — otomatis jalan begitu laptop hidup!`
      );
      await fetchOverview(true);
    } catch (e) {
      notify('⚠️ ' + e.message);
    } finally {
      setBusyKey('');
    }
  }

  async function triggerCloudBriefing() {
    setBusyKey('cloud_briefing');
    try {
      const res = await fetch('/api/admin/cron?force=1');
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal');
      notify(j.emailed ? `📩 Email briefing terkirim: ${j.subject}` : '⚠️ Email belum terkirim (cek EMAIL_WEBHOOK_URL)');
    } catch (e) {
      notify('⚠️ ' + e.message);
    } finally {
      setBusyKey('');
    }
  }

  async function decideApproval(id, action) {
    setBusyKey(`${id}-${action}`);
    try {
      const res = await fetch('/api/admin/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal');
      notify(action === 'approve' ? '✅ Approved! Sedang dijadwalkan ke Facebook & Website.' : '❌ Batch ditolak.');
      await fetchOverview(true);
    } catch (e) {
      notify('⚠️ ' + e.message);
    } finally {
      setBusyKey('');
    }
  }

  async function publishBreakingCloud(story, idx) {
    setBusyKey(`brk-${idx}`);
    try {
      const res = await fetch('/api/admin/breaking-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(story),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal publish');
      notify(`🚀 Terbit langsung dari Cloud! "${j.headline}" (FB: ${j.fbResult?.ok ? 'OK' : 'Web Only'})`);
      await fetchOverview(true);
    } catch (e) {
      notify('⚠️ ' + e.message);
    } finally {
      setBusyKey('');
    }
  }

  async function attachReferral(projectId, url) {
    const key = projectId || 'quick';
    setBusyKey(`ref-${key}`);
    try {
      const res = await fetch('/api/admin/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: projectId || null, referralUrl: url }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal pasang referral');
      notify(`✅ ${j.message}`);
      if (!projectId) setQuickRefUrl('');
      else setInlineRefMap((m) => ({ ...m, [projectId]: '' }));
      await fetchOverview(true);
    } catch (e) {
      notify('⚠️ ' + e.message);
    } finally {
      setBusyKey('');
    }
  }

  if (authState.loading) {
    return (
      <div style={{ ...S.page, display: 'grid', placeItems: 'center' }}>
        <div style={{ color: '#94a3b8', fontSize: 14 }}>Memuat EvaloraHub Co-Pilot...</div>
      </div>
    );
  }

  if (!authState.authenticated) {
    return (
      <div style={{ ...S.page, display: 'grid', placeItems: 'center', padding: 20 }}>
        <form onSubmit={handleLogin} style={{ ...S.card, width: '100%', maxWidth: 380, padding: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <span style={{ width: 10, height: 24, borderRadius: 3, background: '#38bdf8', display: 'inline-block' }} />
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#fff' }}>EvaloraHub Co-Pilot</h1>
          </div>
          <p style={{ margin: '0 0 20px', fontSize: 13, color: '#94a3b8', lineHeight: 1.5 }}>
            Dashboard pribadi 24/7 untuk kontrol konten, radar referral, analitik FB, dan asisten AI.
          </p>
          {!authState.configured && (
            <div style={{ background: '#451a03', border: '1px solid #92400e', color: '#fde68a', padding: 12, borderRadius: 10, fontSize: 12, marginBottom: 14 }}>
              Set variabel <code>ADMIN_PIN</code> di Vercel Environment Variables terlebih dahulu lalu Redeploy.
            </div>
          )}
          <input
            type="password"
            placeholder="Masukkan PIN Admin..."
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            autoFocus
            style={{ ...S.input, marginBottom: 12, letterSpacing: 2 }}
          />
          {pinErr && <div style={{ color: '#f87171', fontSize: 12, marginBottom: 12 }}>{pinErr}</div>}
          <button type="submit" style={{ ...S.btn('primary'), width: '100%', padding: '11px 16px' }}>
            Masuk Co-Pilot
          </button>
        </form>
      </div>
    );
  }

  const pendingApprovals = (data?.approvals || []).filter((a) => a.status === 'pending');
  const laptopOnline = Boolean(data?.laptop?.online);
  const fbRunway = data?.stats?.fbRunwayDays || 0;

  return (
    <div style={S.page}>
      {/* Sticky Top Header */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          background: 'rgba(7, 7, 10, 0.88)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid #1a1d29',
        }}
      >
        <div style={{ maxWidth: 1080, margin: '0 auto', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 8, height: 22, borderRadius: 2, background: '#38bdf8' }} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, color: '#fff', letterSpacing: 0.3 }}>EVALORAHUB CO-PILOT</div>
              <div style={{ fontSize: 11, color: '#64748b' }}>{data?.nowWib || '24/7 Cloud Control'}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span
              style={
                laptopOnline
                  ? S.pill('#052e16', '#4ade80', '#166534')
                  : S.pill('#1e1b2e', '#94a3b8', '#334155')
              }
              title={`Terakhir terlihat: ${data?.laptop?.lastSeenWib || '-'}`}
            >
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: laptopOnline ? '#22c55e' : '#64748b' }} />
              {laptopOnline ? 'Laptop n8n Online' : 'Laptop Offline · Cloud 24/7'}
            </span>
            <button onClick={() => fetchOverview()} style={S.btn('ghost')} disabled={loading}>
              {loading ? '...' : '↻'}
            </button>
            <button onClick={handleLogout} style={S.btn('ghost')}>
              Keluar
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: 72,
            right: 16,
            left: 16,
            maxWidth: 460,
            margin: '0 auto',
            zIndex: 50,
            background: '#172554',
            border: '1px solid #3b82f6',
            color: '#eff6ff',
            padding: '12px 16px',
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 600,
            boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
          }}
        >
          {toast}
        </div>
      )}

      <div style={S.wrap}>
        {/* Proactive Co-Pilot Alert Strip — ALWAYS notifies when queue is empty/low, approvals pending, or breaking news hits */}
        {data && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
            {(data.stats?.fbScheduled || 0) === 0 && pendingApprovals.length === 0 && (
              <div
                style={{
                  background: laptopOnline ? '#0c2744' : '#3b0d14',
                  border: laptopOnline ? '1px solid #38bdf8' : '1px solid #e11d48',
                  borderRadius: 12,
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ fontSize: 13, color: laptopOnline ? '#e0f2fe' : '#ffe4e6', lineHeight: 1.45 }}>
                  {laptopOnline ? (
                    <>
                      <b>🤖 Co-Pilot Otomatis Bekerja:</b> Antrean FB terdeteksi kosong — sistem di laptopmu <b>sedang otomatis menyiapkan draft Referral & Berita 5 hari</b> ke tab <b>✅ Approval</b>. Tunggu ~1–2 menit lalu kamu tinggal klik Approve!
                    </>
                  ) : (
                    <>
                      <b>⚠️ Antrean FB Kosong (0 post):</b> Laptop n8n sedang offline — nyalakan laptop sebentar agar Co-Pilot otomatis menyiapkan draft 5 hari ke tab <b>✅ Approval</b>.
                    </>
                  )}
                </div>
              </div>
            )}
            {(data.stats?.fbScheduled || 0) > 0 && fbRunway < 2 && (
              <div
                style={{
                  background: '#422006',
                  border: '1px solid #d97706',
                  borderRadius: 12,
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  fontSize: 13,
                  color: '#fef3c7',
                }}
              >
                <span>⏳ <b>Antrean FB menipis</b> (sisa ±{fbRunway} hari, sampai {data.fb?.furthestWib}). Waktunya top-up jadwal 5 hari!</span>
                <button style={S.btn('primary')} onClick={() => queueCommand('run_news', 'Top-Up News 5-Day')}>Top-Up Sekarang</button>
              </div>
            )}
            {pendingApprovals.length > 0 && (
              <div
                style={{
                  background: '#0c2744',
                  border: '1px solid #38bdf8',
                  borderRadius: 12,
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  fontSize: 13,
                  color: '#e0f2fe',
                }}
              >
                <span>✅ Ada <b>{pendingApprovals.length} batch konten</b> siap review & dijadwalkan ke Facebook!</span>
                <button style={S.btn('success')} onClick={() => setTab('approvals')}>Review & Approve →</button>
              </div>
            )}
            {(data.highPayJobs?.[0]?.maxHourly || 0) >= 90 && (
              <div
                style={{
                  background: '#052e16',
                  border: '1px solid #16a34a',
                  borderRadius: 12,
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  fontSize: 13,
                  color: '#dcfce7',
                }}
              >
                <span>
                  💰 <b>Peluang Cuan Tinggi:</b> Ada job <b>{data.highPayJobs[0].project_name}</b> ({data.highPayJobs[0].pay}) di {data.highPayJobs[0].platform} belum pakai link referral kamu!
                </span>
                <button style={S.btn('ghost')} onClick={() => setTab('radar')}>Buka Radar Cuan →</button>
              </div>
            )}
          </div>
        )}

        {/* Desktop Tabs */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, overflowX: 'auto', paddingBottom: 4 }}>
          {[
            { id: 'copilot', label: '🤖 Co-Pilot' },
            { id: 'approvals', label: `✅ Approval${pendingApprovals.length ? ` (${pendingApprovals.length})` : ''}` },
            { id: 'radar', label: `💰 Radar Cuan (${data?.highPayJobs?.length || 0})` },
            { id: 'fb', label: `📊 FB & Jadwal (${data?.stats?.fbScheduled || 0})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                padding: '9px 15px',
                borderRadius: 10,
                fontSize: 13,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                border: tab === t.id ? '1px solid #38bdf8' : '1px solid #1f2230',
                background: tab === t.id ? '#0c2744' : '#111218',
                color: tab === t.id ? '#38bdf8' : '#94a3b8',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ==================== TAB 1: CO-PILOT ==================== */}
        {tab === 'copilot' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* 4 Key Metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <div style={S.card}>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>JADWAL FB AKTIF</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: fbRunway < 2 ? '#fbbf24' : '#38bdf8' }}>
                  {data?.stats?.fbScheduled ?? '-'}
                </div>
                <div style={{ fontSize: 11, color: fbRunway < 2 ? '#fcd34d' : '#64748b' }}>
                  {fbRunway > 0 ? `Aman ±${fbRunway} hari` : 'Antrean kosong!'}
                </div>
              </div>
              <div style={S.card}>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>REFERRAL AKTIF WEB</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: '#34d399' }}>{data?.stats?.activeReferrals ?? '-'}</div>
                <div style={{ fontSize: 11, color: '#64748b' }}>Dari {(data?.stats?.openJobs || 0).toLocaleString()} job</div>
              </div>
              <div style={{ ...S.card, cursor: 'pointer' }} onClick={() => setTab('approvals')}>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>BUTUH APPROVAL</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: pendingApprovals.length ? '#f43f5e' : '#e2e8f0' }}>
                  {pendingApprovals.length}
                </div>
                <div style={{ fontSize: 11, color: '#64748b' }}>Tap untuk review</div>
              </div>
              <div style={{ ...S.card, cursor: 'pointer' }} onClick={() => setTab('approvals')}>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>BREAKING 24 JAM</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: '#f59e0b' }}>{data?.stats?.breaking24h ?? 0}</div>
                <div style={{ fontSize: 11, color: '#64748b' }}>Bisa terbit dari Cloud</div>
              </div>
            </div>

            {/* Quick Action Controls */}
            <div style={{ ...S.card, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600 }}>⚡ Aksi Cepat:</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  style={S.btn('primary')}
                  disabled={busyKey === 'run_referral'}
                  onClick={() => queueCommand('run_referral', 'Referral 5-Day Scheduler')}
                >
                  💼 Run Referral (5-Day)
                </button>
                <button
                  style={S.btn('primary')}
                  disabled={busyKey === 'run_news'}
                  onClick={() => queueCommand('run_news', 'Daily News 5-Day Scheduler')}
                >
                  📰 Run News (5-Day)
                </button>
                <button
                  style={S.btn('ghost')}
                  disabled={busyKey === 'cloud_briefing'}
                  onClick={triggerCloudBriefing}
                >
                  📩 Kirim Briefing Email (Cloud)
                </button>
              </div>
            </div>

            {/* Conversational AI Co-Pilot */}
            <div style={{ ...S.card, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: '#fff' }}>🤖 Chat AI Co-Pilot (24/7 Live Data)</div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    Ngobrol santai soal performa FB, strategi cuan referral, berita AI, atau minta draft konten.
                  </div>
                </div>
                {(data?.chatMessages?.length || 0) > 0 && (
                  <button onClick={clearChat} style={{ ...S.btn('ghost'), padding: '6px 10px', fontSize: 12 }}>
                    Reset Chat
                  </button>
                )}
              </div>

              {/* Starter chips */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {QUICK_PROMPTS.map((qp, i) => (
                  <button
                    key={i}
                    onClick={() => sendChat(qp)}
                    disabled={chatSending}
                    style={{
                      background: '#161925',
                      border: '1px solid #262c3f',
                      color: '#93c5fd',
                      borderRadius: 999,
                      padding: '6px 12px',
                      fontSize: 12,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    {qp}
                  </button>
                ))}
              </div>

              {/* Messages */}
              <div
                style={{
                  minHeight: 240,
                  maxHeight: 420,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  padding: '8px 4px',
                }}
              >
                {(data?.chatMessages || []).length === 0 && (
                  <div style={{ color: '#64748b', fontSize: 13, padding: '24px 12px', textAlign: 'center' }}>
                    Halo! Aku Co-Pilot 24/7 EvaloraHub. Pilih pertanyaan cepat di atas atau langsung ketik apa saja di bawah 👇
                  </div>
                )}
                {(data?.chatMessages || []).map((m) => (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                      maxWidth: '88%',
                      background: m.role === 'user' ? '#1d4ed8' : '#181b26',
                      border: m.role === 'user' ? '1px solid #3b82f6' : '1px solid #272b3b',
                      color: '#f1f5f9',
                      borderRadius: 12,
                      padding: '10px 14px',
                      fontSize: 13.5,
                      lineHeight: 1.55,
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {m.content}
                  </div>
                ))}
                {chatSending && (
                  <div style={{ alignSelf: 'flex-start', color: '#94a3b8', fontSize: 12, padding: '6px 10px' }}>
                    Co-Pilot sedang menganalisa data live...
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Input bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendChat();
                }}
                style={{ display: 'flex', gap: 8 }}
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Tanya performa FB, cari job gaji tinggi, atau minta ide konten..."
                  style={S.input}
                  disabled={chatSending}
                />
                <button type="submit" style={{ ...S.btn('primary'), whiteSpace: 'nowrap' }} disabled={chatSending}>
                  Kirim
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: APPROVAL & BREAKING 24/7 ==================== */}
        {tab === 'approvals' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={S.card}>
              <h2 style={{ margin: '0 0 12px', fontSize: 16, color: '#fff' }}>
                ✅ Antrean Approval Visual ({pendingApprovals.length})
              </h2>
              {pendingApprovals.length === 0 ? (
                <div style={{ color: '#64748b', fontSize: 13, padding: '16px 0' }}>
                  Belum ada batch menunggu approval. Klik <b>Run Referral (5-Day)</b> atau <b>Run News (5-Day)</b> di tab Co-Pilot untuk membuat antrean baru.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {pendingApprovals.map((ap) => {
                    const posts = Array.isArray(ap.posts) ? ap.posts : [];
                    return (
                      <div key={ap.id} style={{ background: '#0b0c12', border: '1px solid #262b3d', borderRadius: 12, padding: 14 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                          <div>
                            <span style={S.pill('#0c2744', '#38bdf8', '#0284c7')}>{ap.kind.toUpperCase()}</span>
                            <span style={{ marginLeft: 10, fontWeight: 700, fontSize: 15, color: '#fff' }}>{ap.title}</span>
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              style={S.btn('success')}
                              disabled={busyKey === `${ap.id}-approve`}
                              onClick={() => decideApproval(ap.id, 'approve')}
                            >
                              ✅ Approve & Schedule ({posts.length})
                            </button>
                            <button
                              style={S.btn('danger')}
                              disabled={busyKey === `${ap.id}-reject`}
                              onClick={() => decideApproval(ap.id, 'reject')}
                            >
                              ❌ Reject
                            </button>
                          </div>
                        </div>

                        {/* Visual Grid of Cover Cards / White Job Cards */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10, marginTop: 10 }}>
                          {posts.slice(0, 12).map((p, idx) => (
                            <div key={idx} style={{ background: '#12141d', border: '1px solid #1f2433', borderRadius: 10, overflow: 'hidden' }}>
                              {p.image_url && (
                                <img
                                  src={p.image_url}
                                  alt={p.job_title || p.cover_headline || 'Cover'}
                                  style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', display: 'block' }}
                                />
                              )}
                              <div style={{ padding: 10 }}>
                                <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 700 }}>{p.scheduled_label || 'Instant'}</div>
                                <div style={{ fontSize: 13, fontWeight: 700, color: '#f8fafc', marginTop: 3 }}>
                                  {p.job_title || p.cover_headline || p.web_title}
                                </div>
                                {p.pay && <div style={{ fontSize: 11, color: '#34d399', marginTop: 2 }}>{p.pay}</div>}
                              </div>
                            </div>
                          ))}
                        </div>
                        {posts.length > 12 && (
                          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 8 }}>
                            + {posts.length - 12} post lainnya ikut terjadwal dalam batch ini.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 24/7 Cloud Breaking News Publisher (works even when laptop is OFF!) */}
            <div style={S.card}>
              <h2 style={{ margin: '0 0 4px', fontSize: 16, color: '#fff' }}>🚨 Breaking News AI 24 Jam Terakhir</h2>
              <p style={{ margin: '0 0 14px', fontSize: 12, color: '#94a3b8' }}>
                Bisa langsung terbit ke Website EvaloraHub & Facebook Page langsung dari Cloud — <b>walau laptop & n8n sedang mati!</b>
              </p>
              {(data?.breakingNews || []).length === 0 ? (
                <div style={{ color: '#64748b', fontSize: 13 }}>Belum ada breaking news besar dalam 24 jam terakhir.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {(data?.breakingNews || []).map((b, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                        background: '#0b0c12',
                        border: '1px solid #262a3b',
                        borderRadius: 10,
                        padding: 12,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <div style={{ fontSize: 11, color: '#f59e0b', fontWeight: 700 }}>{b.source}</div>
                        <a
                          href={b.url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: '#f8fafc', fontSize: 14, fontWeight: 700, textDecoration: 'none' }}
                        >
                          {b.title} ↗
                        </a>
                      </div>
                      <button
                        style={S.btn('primary')}
                        disabled={busyKey === `brk-${i}`}
                        onClick={() => publishBreakingCloud(b, i)}
                      >
                        {busyKey === `brk-${i}` ? 'Menerbitkan...' : '🚀 Terbit Instan (Cloud)'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: RADAR CUAN REFERRAL ==================== */}
        {tab === 'radar' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Quick Paste Referral Box */}
            <div style={S.card}>
              <h2 style={{ margin: '0 0 6px', fontSize: 16, color: '#fff' }}>🔗 Pasang Link Referral Cepat dari HP</h2>
              <p style={{ margin: '0 0 12px', fontSize: 12, color: '#94a3b8' }}>
                Paste link referral apa saja (micro1, Mercor, Outlier, REX, Alignerr) → otomatis mencocokkan & mengganti link apply di Website EvaloraHub secara instan!
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (quickRefUrl.trim()) attachReferral(null, quickRefUrl.trim());
                }}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
              >
                <input
                  value={quickRefUrl}
                  onChange={(e) => setQuickRefUrl(e.target.value)}
                  placeholder="https://jobs.micro1.ai/post/...?referralCode=..."
                  style={{ ...S.input, flex: 1, minWidth: 220 }}
                />
                <button type="submit" style={S.btn('success')} disabled={busyKey === 'ref-quick'}>
                  {busyKey === 'ref-quick' ? 'Mencocokkan...' : 'Pasang ke Web'}
                </button>
              </form>
            </div>

            {/* Ranked High-Pay Unreferred Jobs */}
            <div style={S.card}>
              <h2 style={{ margin: '0 0 4px', fontSize: 16, color: '#fff' }}>💰 Radar Job Gaji Tertinggi (Belum Ada Referral!)</h2>
              <p style={{ margin: '0 0 14px', fontSize: 12, color: '#94a3b8' }}>
                Prioritas cuan tertinggi dari database 4.900+ job EvaloraHub yang belum kamu pasang link referral-nya.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {(data?.highPayJobs || []).map((job) => (
                  <div
                    key={job.id}
                    style={{
                      background: '#0b0c12',
                      border: '1px solid #222638',
                      borderRadius: 12,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={S.pill('#172554', '#93c5fd', '#1d4ed8')}>{job.platform}</span>
                          <span style={S.pill('#052e16', '#34d399', '#047857')}>{job.pay}</span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 15, color: '#fff', marginTop: 6 }}>{job.project_name}</div>
                      </div>
                      <a href={job.source_url} target="_blank" rel="noreferrer" style={{ ...S.btn('ghost'), textDecoration: 'none', fontSize: 12 }}>
                        Buka Job ↗
                      </a>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        value={inlineRefMap[job.id] || ''}
                        onChange={(e) => setInlineRefMap((m) => ({ ...m, [job.id]: e.target.value }))}
                        placeholder="Paste link referral untuk job ini..."
                        style={{ ...S.input, padding: '8px 12px', fontSize: 13 }}
                      />
                      <button
                        style={{ ...S.btn('success'), whiteSpace: 'nowrap', padding: '8px 12px' }}
                        disabled={busyKey === `ref-${job.id}` || !(inlineRefMap[job.id] || '').trim()}
                        onClick={() => attachReferral(job.id, inlineRefMap[job.id])}
                      >
                        Pasang
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: FB & JADWAL ==================== */}
        {tab === 'fb' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Scheduled Queue on Meta */}
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2 style={{ margin: 0, fontSize: 16, color: '#fff' }}>
                  🗓️ Antrean Terjadwal Live di Server Facebook ({data?.fb?.scheduledCount || 0})
                </h2>
                <span style={S.pill(fbRunway < 2 ? '#451a03' : '#052e16', fbRunway < 2 ? '#fcd34d' : '#4ade80')}>
                  {fbRunway > 0 ? `Sampai ${data?.fb?.furthestWib}` : 'Kosong'}
                </span>
              </div>
              {data?.fb?.error && <div style={{ color: '#f87171', fontSize: 12, marginBottom: 8 }}>FB API: {data.fb.error}</div>}
              {(data?.fb?.scheduled || []).length === 0 ? (
                <div style={{ color: '#64748b', fontSize: 13 }}>Belum ada post terjadwal di Facebook Page.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {data.fb.scheduled.map((s) => (
                    <div
                      key={s.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '8px 10px',
                        background: '#0b0c12',
                        borderRadius: 8,
                        border: '1px solid #1e2230',
                        fontSize: 13,
                      }}
                    >
                      <span style={{ color: '#38bdf8', fontWeight: 700, whiteSpace: 'nowrap' }}>{s.scheduledWib}</span>
                      <span style={{ color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {s.preview || '(Postingan terjadwal)'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Published FB Posts Performance */}
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 16, color: '#fff' }}>📈 10 Postingan FB Terbaru ({data?.fb?.pageName || 'Evalora'})</h2>
                {data?.fb?.followersCount > 0 && (
                  <span style={S.pill('#172554', '#93c5fd', '#1d4ed8')}>👥 {data.fb.followersCount} Followers</span>
                )}
              </div>
              {(data?.fb?.recentPosts || []).length === 0 ? (
                <div style={{ color: '#64748b', fontSize: 13 }}>Belum ada postingan terbaca.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {(data?.fb?.recentPosts || []).map((p) => (
                    <div
                      key={p.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                        background: '#0b0c12',
                        border: '1px solid #1e2230',
                        borderRadius: 10,
                        padding: 10,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 200 }}>
                        {p.picture && (
                          <img src={p.picture} alt="" style={{ width: 52, height: 40, objectFit: 'cover', borderRadius: 6 }} />
                        )}
                        <div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{p.createdWib}</div>
                          <a href={p.permalink} target="_blank" rel="noreferrer" style={{ color: '#f1f5f9', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>
                            {p.preview} ↗
                          </a>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 10, fontSize: 12, fontWeight: 700 }}>
                        <span style={{ color: '#34d399' }}>↗️ {p.shares} shares</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Laptop Command Queue */}
            <div style={S.card}>
              <h2 style={{ margin: '0 0 10px', fontSize: 15, color: '#fff' }}>💻 Riwayat Perintah ke Laptop n8n</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(data?.commands || []).map((c) => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '6px 10px', background: '#0b0c12', borderRadius: 8 }}>
                    <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{c.command}</span>
                    <span style={{ color: c.status === 'done' ? '#4ade80' : c.status === 'failed' ? '#f87171' : '#fbbf24' }}>
                      {c.status.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
