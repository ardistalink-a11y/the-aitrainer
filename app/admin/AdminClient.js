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

  // Per-content approval caption edits & filters
  const [captionDrafts, setCaptionDrafts] = useState({});
  const [conceptPlatformTab, setConceptPlatformTab] = useState('fb_page');
  const [approvalFilter, setApprovalFilter] = useState('ALL');
  const [studioFilter, setStudioFilter] = useState('ALL');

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

  async function copyText(text, label = 'Teks') {
    try {
      await navigator.clipboard.writeText(text || '');
      notify(`📋 ${label} disalin! Tinggal paste.`);
    } catch {
      notify('⚠️ Gagal menyalin otomatis — blok & salin manual.');
    }
  }

  async function decideApproval(id, action) {
    setBusyKey(`${id}-${action}`);
    try {
      const editedCaption = captionDrafts[id];
      const res = await fetch('/api/admin/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          action,
          ...(typeof editedCaption === 'string' ? { caption: editedCaption } : {}),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal');
      notify(
        action === 'approve_concept'
          ? (j.movedToStudio ? '✅ Konsep disetujui & langsung masuk tab Studio!' : '✅ Konsep disetujui! Studio laptop sedang merender visual & audio untuk item ini saja.')
          : action === 'approve'
            ? '✅ Konten di-Approve & langsung terjadwal di server Facebook!'
            : '❌ Konsep/draft ditolak & dihapus (hemat token render!).'
      );
      await fetchOverview(true);
    } catch (e) {
      notify('⚠️ ' + e.message);
    } finally {
      setBusyKey('');
    }
  }

  async function updateStudioStatus(id, status) {
    setBusyKey(`st-${id}`);
    try {
      const res = await fetch('/api/admin/studio', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal update status');
      notify(status === 'posted' ? '✅ Ditandai sudah diposting!' : '↩️ Dikembalikan ke status siap posting.');
      await fetchOverview(true);
    } catch (e) {
      notify('⚠️ ' + e.message);
    } finally {
      setBusyKey('');
    }
  }

  function formatSchedWib(iso) {
    if (!iso) return 'Jadwal otomatis';
    try {
      const d = new Date(iso);
      const wib = new Date(d.getTime() + 7 * 3600 * 1000);
      return `${wib.toISOString().slice(0, 10)} ${wib.toISOString().slice(11, 16)} WIB`;
    } catch {
      return iso;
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

  const conceptApprovals = (data?.approvals || []).filter((a) => ['concept_pending', 'concept_approved', 'rendering'].includes(a.status));
  const pendingApprovals = (data?.approvals || []).filter((a) => a.status === 'pending');
  const totalApprovalBadge = conceptApprovals.filter((a) => a.status === 'concept_pending').length + pendingApprovals.length;
  const studioPacks = data?.studioPacks || [];
  const readyStudioPacks = studioPacks.filter((p) => p.status === 'ready');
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
                  background: '#0c2744',
                  border: '1px solid #38bdf8',
                  borderRadius: 12,
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ fontSize: 13, color: '#e0f2fe', lineHeight: 1.45 }}>
                  <b>🛡️ Mode Draft Aman Aktif:</b> Belum ada post yang otomatis terbit ke Facebook (0 terjadwal). Semua konten baru masuk sebagai <b>draft 1-per-1</b> di tab <b>✅ Approval</b> untuk kamu cek dulu.
                </div>
                <button
                  style={S.btn('primary')}
                  disabled={busyKey === 'generate_fb_drafts'}
                  onClick={() => queueCommand('generate_fb_drafts', 'Draft FB 1-per-1 (Maks 4/Hari)')}
                >
                  📝 Buat Draft FB Baru
                </button>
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
                <span>⏳ <b>Antrean FB menipis</b> (sisa ±{fbRunway} hari, sampai {data.fb?.furthestWib}). Siapkan draft baru (maks 4 post/hari)!</span>
                <button style={S.btn('primary')} onClick={() => queueCommand('generate_fb_drafts', 'Draft FB Baru')}>Siapkan Draft</button>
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
                <span>✅ Ada <b>{pendingApprovals.length} konten FB Page</b> menunggu review 1-per-1 sebelum dijadwalkan!</span>
                <button style={S.btn('success')} onClick={() => setTab('approvals')}>Review 1-per-1 →</button>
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
            { id: 'approvals', label: `✅ Approval 2-Tahap${totalApprovalBadge ? ` (${totalApprovalBadge})` : ''}` },
            { id: 'studio', label: `🎬 Studio Multi-Platform${readyStudioPacks.length ? ` (${readyStudioPacks.length})` : ''}` },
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
              <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600 }}>⚡ Aksi Cepat (Konsep Dulu — Hemat Token!):</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  style={S.btn('primary')}
                  disabled={busyKey === 'generate_concepts'}
                  onClick={() => queueCommand('generate_concepts', 'Buat Konsep Tahap 1 (Belum Render)')}
                >
                  💡 Ajukan Konsep Baru (Tahap 1)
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

        {/* ==================== TAB 2: APPROVAL 2-TAHAP (KONSEP DULU -> BARU RENDER FINAL) ==================== */}
        {tab === 'approvals' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* TAHAP 1: KONSEP & STRATEGI (DIPISAH PER PLATFORM · 100% BAHASA INDONESIA · ZERO RENDER COST!) */}
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 16, color: '#fff' }}>
                    💡 Tahap 1: Pengajuan Konsep & Alasan ({conceptApprovals.length})
                  </h2>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
                    <b>100% Bahasa Indonesia & belum dirender!</b> Dipisah per platform biar gampang dicek. Hanya konsep yang kamu setujui yang lanjut dirender (hemat token Canva/TTS).
                  </div>
                </div>
                <button
                  style={S.btn('primary')}
                  disabled={busyKey === 'generate_concepts'}
                  onClick={() => queueCommand('generate_concepts', 'Ajukan Konsep Ringan Baru (Lora)')}
                >
                  💡 Ajukan Konsep Baru
                </button>
              </div>

              {/* Separate Sub-Tabs per Platform for Stage 1! */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14, paddingBottom: 10, borderBottom: '1px solid #1f2230' }}>
                {[
                  { id: 'fb_page', label: '📘 FB Page' },
                  { id: 'tiktok', label: '🎵 TikTok 10k' },
                  { id: 'fb_personal', label: '👤 FB Personal' },
                  { id: 'reddit', label: '🟠 Reddit' },
                  { id: 'threads', label: '🧵 Threads' },
                ].map((pt) => {
                  const cnt = conceptApprovals.filter((x) => (x.platform || 'fb_page') === pt.id).length;
                  const active = conceptPlatformTab === pt.id;
                  return (
                    <button
                      key={pt.id}
                      onClick={() => setConceptPlatformTab(pt.id)}
                      style={{
                        padding: '7px 13px',
                        borderRadius: 10,
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: active ? '1px solid #38bdf8' : '1px solid #262b3d',
                        background: active ? '#0c2744' : '#0b0c12',
                        color: active ? '#38bdf8' : '#94a3b8',
                      }}
                    >
                      {pt.label} ({cnt})
                    </button>
                  );
                })}
              </div>

              {conceptApprovals.filter((x) => (x.platform || 'fb_page') === conceptPlatformTab).length === 0 ? (
                <div style={{ color: '#64748b', fontSize: 13, padding: '12px 0' }}>
                  Belum ada konsep Tahap 1 untuk tab platform ini. Pilih tab platform lain di atas atau klik <b>💡 Ajukan Konsep Baru</b>.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {conceptApprovals
                    .filter((x) => (x.platform || 'fb_page') === conceptPlatformTab)
                    .map((c) => {
                      const outline = c.concept_outline || {};
                      const storyArc = Array.isArray(outline.story_arc) ? outline.story_arc : [];
                      const slides = Array.isArray(outline.slides) ? outline.slides : [];
                      const isRendering = c.status === 'concept_approved' || c.status === 'rendering';
                      const captionValue = captionDrafts[c.id] !== undefined ? captionDrafts[c.id] : (c.caption || '');
                      const langTarget = (c.language || 'en') === 'id' ? 'Output: Bahasa Indonesia' : 'Output Akhir: English Santai';

                      return (
                        <div
                          key={c.id}
                          style={{
                            background: '#0b0c12',
                            border: isRendering ? '1px solid #f59e0b' : '1px solid #2b3248',
                            borderRadius: 14,
                            padding: 15,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 11,
                          }}
                        >
                          {/* Top Badges */}
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            <span style={S.pill('#1e1b4b', '#c4b5fd', '#6d28d9')}>TAHAP 1 · KONSEP</span>
                            {outline.category_label_id && (
                              <span style={S.pill('#0c2744', '#38bdf8', '#0284c7')}>{outline.category_label_id}</span>
                            )}
                            <span style={S.pill('#181a24', '#e2e8f0', '#334155')}>{(c.media_format || 'FB_CARD').replace('_', ' ')}</span>
                            <span style={S.pill('#172554', '#93c5fd', '#1d4ed8')}>{langTarget}</span>
                            {c.use_locked_persona ? (
                              <span style={S.pill('#052e16', '#4ade80', '#16a34a')}>👩 Karakter: Lora (Locked)</span>
                            ) : (
                              <span style={S.pill('#451a03', '#fbbf24', '#d97706')}>📸 Subjek Asli / Teks Organik</span>
                            )}
                            {isRendering && <span style={S.pill('#422006', '#fde68a', '#f59e0b')}>⏳ Sedang Dirender...</span>}
                          </div>

                          <div style={{ fontWeight: 800, fontSize: 16.5, color: '#fff', lineHeight: 1.35 }}>
                            {c.title}
                          </div>

                          {/* WHY / STRATEGY RATIONALE BOX (100% Indonesian) */}
                          {c.concept_rationale && (
                            <div style={{ background: '#111827', border: '1px solid #1e3a5f', borderLeft: '4px solid #38bdf8', borderRadius: 10, padding: '10px 12px', fontSize: 13, color: '#e0f2fe', lineHeight: 1.55 }}>
                              <div style={{ fontSize: 11, fontWeight: 800, color: '#38bdf8', marginBottom: 4, letterSpacing: 0.4 }}>
                                🧠 KENAPA DIBUAT SEPERTI INI (ALASAN & STRATEGI):
                              </div>
                              {c.concept_rationale}
                            </div>
                          )}

                          {/* Indonesian Content Summary (so even EN platforms read cleanly in ID!) */}
                          {outline.ringkasan_isi_id && (
                            <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 10, padding: '10px 12px', fontSize: 13, color: '#e2e8f0', lineHeight: 1.55 }}>
                              <div style={{ fontSize: 11, fontWeight: 800, color: '#34d399', marginBottom: 4 }}>
                                💬 RINGKASAN OBROLAN KONTEN (BAHASA INDONESIA):
                              </div>
                              {outline.ringkasan_isi_id}
                            </div>
                          )}

                          {/* STORY ARC & VISUAL DIRECTION */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                            {storyArc.length > 0 && (
                              <div style={{ background: '#11131d', border: '1px solid #1f2433', borderRadius: 10, padding: 11 }}>
                                <div style={{ fontSize: 11, fontWeight: 800, color: '#34d399', marginBottom: 6 }}>
                                  📖 ALUR OBROLAN (MENGALIR):
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.48 }}>
                                  {storyArc.map((step, idx) => (
                                    <div key={idx}>• {step}</div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {outline.visual_direction && (
                              <div style={{ background: '#11131d', border: '1px solid #1f2433', borderRadius: 10, padding: 11 }}>
                                <div style={{ fontSize: 11, fontWeight: 800, color: '#fbbf24', marginBottom: 6 }}>
                                  🎨 RENCANA VISUAL / CANVA ({c.use_locked_persona ? 'LORA' : 'SUBJEK ASLI'}):
                                </div>
                                <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.48 }}>
                                  {outline.visual_direction}
                                </div>
                                {outline.voiceover_script && (
                                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #1f2433', fontSize: 12, color: '#a5b4fc' }}>
                                    <b>🎙️ Draft Voiceover Lora:</b> &ldquo;{outline.voiceover_script}&rdquo;
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Carousel slides outline preview if applicable */}
                          {slides.length > 0 && (
                            <div style={{ background: '#11131d', border: '1px solid #1f2433', borderRadius: 10, padding: 11 }}>
                              <div style={{ fontSize: 11, fontWeight: 800, color: '#d8b4fe', marginBottom: 6 }}>
                                🖼️ RENCANA {slides.length} SLIDE CAROUSEL:
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
                                {slides.map((sl, idx) => (
                                  <div key={idx} style={{ background: '#0b0c12', border: '1px solid #23283b', borderRadius: 8, padding: 8, fontSize: 12 }}>
                                    <div style={{ fontWeight: 800, color: '#38bdf8', marginBottom: 3 }}>Slide {sl.slide || idx + 1}: {sl.title}</div>
                                    <div style={{ color: '#cbd5e1', lineHeight: 1.4 }}>{sl.body}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Editable Final Caption Draft */}
                          <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', marginBottom: 4 }}>
                              DRAFT CAPTION / TEKS AKHIR ({(c.language || 'en') === 'id' ? 'Bahasa Indonesia Santai' : 'Conversational English'} — bisa langsung diedit):
                            </div>
                            <textarea
                              rows={4}
                              value={captionValue}
                              onChange={(e) => setCaptionDrafts((m) => ({ ...m, [c.id]: e.target.value }))}
                              style={{ ...S.input, fontFamily: 'inherit', fontSize: 13, lineHeight: 1.5, resize: 'vertical' }}
                            />
                          </div>

                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button
                              style={{ ...S.btn('success'), flex: 1 }}
                              disabled={isRendering || busyKey === `${c.id}-approve_concept`}
                              onClick={() => decideApproval(c.id, 'approve_concept')}
                            >
                              {isRendering
                                ? '⏳ Sedang Dirender di Laptop...'
                                : c.media_format === 'TEXT_ONLY'
                                  ? '✅ Setujui Konsep → Kirim ke Studio'
                                  : '✅ Setujui Konsep → Eksekusi Render Visual/Audio'}
                            </button>
                            <button
                              style={S.btn('danger')}
                              disabled={busyKey === `${c.id}-reject`}
                              onClick={() => decideApproval(c.id, 'reject')}
                            >
                              ❌ Tolak (Hemat Token)
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* TAHAP 2: VISUAL FINAL SIAP APPROVE & JADWALKAN */}
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 16, color: '#fff' }}>
                    🎨 Tahap 2: Visual Final Siap Jadwal ({pendingApprovals.length})
                  </h2>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
                    Maks 4 post/hari · English · Link ke <code>evalorahub.vercel.app</code> · Tidak ada yang terpost sebelum kamu klik Approve di bawah.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[
                    { id: 'ALL', label: 'Semua' },
                    { id: 'AI_NEWS', label: '📰 AI News' },
                    { id: 'JOB_HIGHLIGHT', label: '💼 Job Highlight' },
                    { id: 'TIPS_COMPARE', label: '🎓 Edukasi' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setApprovalFilter(f.id)}
                      style={{
                        padding: '5px 11px',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: approvalFilter === f.id ? '1px solid #38bdf8' : '1px solid #262b3d',
                        background: approvalFilter === f.id ? '#0c2744' : '#0b0c12',
                        color: approvalFilter === f.id ? '#38bdf8' : '#94a3b8',
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {pendingApprovals.length === 0 ? (
                <div style={{ color: '#64748b', fontSize: 13, padding: '16px 0' }}>
                  Belum ada draft FB Page menunggu approval. Klik <b>📝 Buat Draft FB (Maks 4/Hari)</b> di tab Co-Pilot untuk membuat draft baru (tidak otomatis terbit).
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {pendingApprovals
                    .filter((ap) => approvalFilter === 'ALL' || (ap.pillar_type || ap.kind || '').toUpperCase() === approvalFilter)
                    .map((ap) => {
                      const pillar = (ap.pillar_type || ap.kind || 'AI_NEWS').toUpperCase();
                      const pillarStyle =
                        pillar === 'JOB_HIGHLIGHT'
                          ? S.pill('#052e16', '#34d399', '#059669')
                          : pillar === 'TIPS_COMPARE'
                            ? S.pill('#451a03', '#fbbf24', '#d97706')
                            : S.pill('#0c2744', '#38bdf8', '#0284c7');
                      const imgUrl = ap.image_url || ap.posts?.[0]?.image_url || '';
                      const captionValue = captionDrafts[ap.id] !== undefined ? captionDrafts[ap.id] : (ap.caption || ap.posts?.[0]?.caption || '');

                      return (
                        <div
                          key={ap.id}
                          style={{
                            background: '#0b0c12',
                            border: '1px solid #262b3d',
                            borderRadius: 14,
                            padding: 14,
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                            gap: 16,
                            alignItems: 'start',
                          }}
                        >
                          {/* Left: Full 4:5 Card Preview */}
                          <div>
                            {imgUrl ? (
                              <a href={imgUrl} target="_blank" rel="noreferrer" title="Buka gambar resolusi penuh">
                                <img
                                  src={imgUrl}
                                  alt={ap.title}
                                  style={{
                                    width: '100%',
                                    maxWidth: 360,
                                    aspectRatio: '4/5',
                                    objectFit: 'cover',
                                    borderRadius: 12,
                                    border: '1px solid #1f2433',
                                    display: 'block',
                                  }}
                                />
                              </a>
                            ) : (
                              <div style={{ padding: 24, background: '#12141d', borderRadius: 12, color: '#64748b', fontSize: 12 }}>
                                Tidak ada preview gambar
                              </div>
                            )}
                          </div>

                          {/* Right: Metadata, Editable Caption, & Individual Approve/Reject */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                              <span style={pillarStyle}>{pillar.replace('_', ' ')}</span>
                              <span style={S.pill('#172554', '#93c5fd', '#1d4ed8')}>EN · FB PAGE</span>
                              <span style={S.pill('#181a24', '#cbd5e1', '#2e3347')}>🗓️ {formatSchedWib(ap.scheduled_for)}</span>
                            </div>

                            <div style={{ fontWeight: 800, fontSize: 16, color: '#fff', lineHeight: 1.35 }}>
                              {ap.title}
                            </div>

                            <div>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', marginBottom: 5 }}>
                                CAPTION FACEBOOK (Bisa langsung diedit sebelum Approve):
                              </div>
                              <textarea
                                rows={7}
                                value={captionValue}
                                onChange={(e) => setCaptionDrafts((m) => ({ ...m, [ap.id]: e.target.value }))}
                                style={{
                                  ...S.input,
                                  fontFamily: 'inherit',
                                  fontSize: 13,
                                  lineHeight: 1.5,
                                  resize: 'vertical',
                                }}
                              />
                            </div>

                            <div style={{ fontSize: 11.5, color: '#94a3b8', background: '#11131d', border: '1px solid #1f2433', borderRadius: 8, padding: '8px 10px' }}>
                              🔗 <b>Target Web:</b> {ap.target_url || 'https://evalorahub.vercel.app'}
                              <div style={{ color: '#64748b', marginTop: 3 }}>
                                Catatan: Link ditaruh di bawah caption sampai izin First Comment Meta (<code>pages_manage_engagement</code>) selesai diperbaiki.
                              </div>
                            </div>

                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                              <button
                                style={{ ...S.btn('success'), flex: 1 }}
                                disabled={busyKey === `${ap.id}-approve`}
                                onClick={() => decideApproval(ap.id, 'approve')}
                              >
                                {busyKey === `${ap.id}-approve` ? 'Menjadwalkan...' : '✅ Approve & Jadwalkan (1 Post)'}
                              </button>
                              <button
                                style={S.btn('ghost')}
                                onClick={() => copyText(captionValue, 'Caption FB')}
                              >
                                📋 Copy
                              </button>
                              <button
                                style={S.btn('danger')}
                                disabled={busyKey === `${ap.id}-reject`}
                                onClick={() => decideApproval(ap.id, 'reject')}
                              >
                                ❌ Tolak
                              </button>
                            </div>
                          </div>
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

        {/* ==================== TAB 3: STUDIO MULTI-PLATFORM (TIKTOK · FB PRO · REDDIT · THREADS) ==================== */}
        {tab === 'studio' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 16, color: '#fff' }}>
                    🎬 Studio Multi-Platform Zero-Shooting ({readyStudioPacks.length} Siap Posting)
                  </h2>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
                    Dual-Track: <b>TikTok 10k & FB Personal = Indonesia</b> · <b>Reddit & Threads = English</b>. 100% aman (tidak auto-post ke akun personal/Reddit).
                  </div>
                </div>
                <button
                  style={S.btn('primary')}
                  disabled={busyKey === 'generate_studio_pack'}
                  onClick={() => queueCommand('generate_studio_pack', 'Generate Paket Studio Baru')}
                >
                  🎬 Generate Paket Baru
                </button>
              </div>

              {/* Platform Filter Chips */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                {[
                  { id: 'ALL', label: `Semua (${studioPacks.length})` },
                  { id: 'tiktok', label: '🎵 TikTok 10k (ID)' },
                  { id: 'fb_personal', label: '👤 FB Personal Monet (ID)' },
                  { id: 'reddit', label: '🟠 Reddit (EN)' },
                  { id: 'threads', label: '🧵 Threads (EN)' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setStudioFilter(f.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: studioFilter === f.id ? '1px solid #38bdf8' : '1px solid #262b3d',
                      background: studioFilter === f.id ? '#0c2744' : '#0b0c12',
                      color: studioFilter === f.id ? '#38bdf8' : '#94a3b8',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {studioPacks.length === 0 ? (
                <div style={{ color: '#64748b', fontSize: 13, padding: '16px 0' }}>
                  Belum ada paket studio. Klik <b>🎬 Generate Paket Baru</b> untuk membuat Carousel 5-Slide, Auto-Scroll Demo, Motion Video + Voiceover, dan draft FB Personal / Reddit.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {studioPacks
                    .filter((p) => studioFilter === 'ALL' || p.platform === studioFilter)
                    .map((pack) => {
                      const urls = Array.isArray(pack.media_urls) ? pack.media_urls : [];
                      const isVideo = pack.media_format === 'AUTOSCROLL' || pack.media_format === 'MOTION_VIDEO';
                      const isCarousel = pack.media_format === 'CAROUSEL';
                      const isPosted = pack.status === 'posted';
                      const platBadge = {
                        tiktok: { label: '🎵 TIKTOK 10K · ID', bg: '#2e1065', color: '#d8b4fe', border: '#7c3aed' },
                        fb_personal: { label: '👤 FB PERSONAL MONET · ID', bg: '#052e16', color: '#4ade80', border: '#16a34a' },
                        reddit: { label: '🟠 REDDIT · EN', bg: '#431407', color: '#fdba74', border: '#ea580c' },
                        threads: { label: '🧵 THREADS · EN', bg: '#1e293b', color: '#e2e8f0', border: '#475569' },
                      }[pack.platform] || { label: pack.platform.toUpperCase(), bg: '#181a24', color: '#cbd5e1', border: '#334155' };

                      return (
                        <div
                          key={pack.id}
                          style={{
                            background: '#0b0c12',
                            border: isPosted ? '1px solid #1e293b' : '1px solid #262b3d',
                            opacity: isPosted ? 0.65 : 1,
                            borderRadius: 14,
                            padding: 15,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 12,
                          }}
                        >
                          {/* Header Badges */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                              <span style={S.pill(platBadge.bg, platBadge.color, platBadge.border)}>{platBadge.label}</span>
                              <span style={S.pill('#172554', '#93c5fd', '#1d4ed8')}>{pack.media_format}</span>
                              {isPosted && <span style={S.pill('#052e16', '#34d399', '#047857')}>✓ SUDAH DIPOSTING</span>}
                            </div>
                            <button
                              style={S.btn(isPosted ? 'ghost' : 'success')}
                              disabled={busyKey === `st-${pack.id}`}
                              onClick={() => updateStudioStatus(pack.id, isPosted ? 'ready' : 'posted')}
                            >
                              {isPosted ? '↩️ Tandai Belum Posting' : '✅ Tandai Sudah Posting'}
                            </button>
                          </div>

                          <div style={{ fontWeight: 800, fontSize: 16, color: '#fff' }}>{pack.title}</div>

                          {/* Media Preview: 5-Slide Carousel */}
                          {isCarousel && urls.length > 0 && (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))', gap: 8 }}>
                              {urls.map((u, idx) => (
                                <div key={idx} style={{ background: '#11131d', borderRadius: 10, overflow: 'hidden', border: '1px solid #1f2433' }}>
                                  <a href={u} target="_blank" rel="noreferrer">
                                    <img src={u} alt={`Slide ${idx + 1}`} style={{ width: '100%', aspectRatio: '4/5', objectFit: 'cover', display: 'block' }} />
                                  </a>
                                  <div style={{ padding: '6px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
                                    <span style={{ color: '#94a3b8', fontWeight: 700 }}>Slide {idx + 1}</span>
                                    <a href={u} download={`tiktok-slide-${idx + 1}.png`} target="_blank" rel="noreferrer" style={{ color: '#38bdf8', textDecoration: 'none', fontWeight: 700 }}>
                                      ⬇️ Simpan
                                    </a>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Media Preview: 9:16 Video Player (Auto-Scroll / Motion Video + Edge-TTS) */}
                          {isVideo && urls[0] && (
                            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                              <video
                                src={urls[0]}
                                controls
                                playsInline
                                preload="metadata"
                                style={{
                                  width: '100%',
                                  maxWidth: 270,
                                  aspectRatio: '9/16',
                                  borderRadius: 12,
                                  border: '1px solid #262b3d',
                                  background: '#000',
                                }}
                              />
                              <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <a
                                  href={urls[0]}
                                  download
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ ...S.btn('primary'), textDecoration: 'none', alignSelf: 'flex-start' }}
                                >
                                  ⬇️ Download MP4 Bersih (Tanpa Watermark)
                                </a>
                                {pack.extra_text && (
                                  <div style={{ background: '#11131d', border: '1px solid #1f2433', borderRadius: 10, padding: 10, fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#38bdf8', marginBottom: 4 }}>CATATAN / SKRIP VOICEOVER:</div>
                                    {pack.extra_text}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Text / Caption Box */}
                          <div style={{ background: '#11131d', border: '1px solid #1f2433', borderRadius: 10, padding: 12 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>
                                {pack.platform === 'reddit' ? 'ISI POST REDDIT (PASTE MANUAL):' : pack.platform === 'fb_personal' ? 'DRAFT STATUS FB PERSONAL (PASTE MANUAL):' : 'CAPTION / TEKS UTAMA:'}
                              </span>
                              <button
                                style={{ ...S.btn('ghost'), padding: '5px 10px', fontSize: 12 }}
                                onClick={() =>
                                  copyText(
                                    pack.platform === 'reddit' ? `${pack.title}\n\n${pack.caption}` : pack.caption,
                                    `Draft ${pack.platform}`
                                  )
                                }
                              >
                                📋 Copy Teks
                              </button>
                            </div>
                            <div style={{ whiteSpace: 'pre-wrap', fontSize: 13.5, lineHeight: 1.55, color: '#f1f5f9' }}>
                              {pack.caption}
                            </div>
                          </div>

                          {/* Extra Info / Threads Reply / Safety Note */}
                          {!isVideo && pack.extra_text && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: '#121520', border: '1px solid #222738', borderRadius: 10, padding: '9px 12px', fontSize: 12, color: '#94a3b8' }}>
                              <span>{pack.extra_text}</span>
                              {pack.platform === 'threads' && (
                                <button
                                  style={{ ...S.btn('ghost'), padding: '5px 10px', fontSize: 11.5 }}
                                  onClick={() => copyText(pack.extra_text, 'Reply Threads')}
                                >
                                  📋 Copy Reply Link
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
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
