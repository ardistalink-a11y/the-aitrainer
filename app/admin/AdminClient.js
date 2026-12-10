'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { EvaloraMark } from '../EvaloraLogo';
import RemoteAntigravityPanel from './RemoteAntigravityPanel';

// Official EvaloraHub & Elora Brand Palette:
// Primary = Black (#0D0D0D) + Warm Cream (#F6F1E7); Forest Green (#0F6B48) = Accent Only!
const C = {
  paper: '#F6F1E7',
  surface: '#FFFDF9',
  surfaceSoft: '#FBF8F1',
  sand: '#E8DFD1',
  sandStrong: '#D6C9B6',
  black: '#0D0D0D',
  blackSoft: '#222423',
  forest: '#0F6B48',
  forestDark: '#0A5236',
  forestSoft: '#E6F3EC',
  forestBorder: '#B7DFC8',
  terracotta: '#C4512D',
  terracottaSoft: '#FBECE6',
  terracottaBorder: '#F2C4B4',
  ink: '#0D0D0D',
  muted: '#5C6963',
  faint: '#8A9690',
  danger: '#B91C1C',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  amberSoft: '#FEF7E6',
  amberText: '#9A5B0B',
  amberBorder: '#F5DCA0',
};

const FONT_SANS = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const FONT_DISPLAY = "'Outfit', 'Plus Jakarta Sans', sans-serif";
const FONT_SERIF = "'Instrument Serif', Georgia, serif";

const S = {
  page: {
    minHeight: '100vh',
    background: `radial-gradient(circle at 12% 0%, #FFFDF8 0%, ${C.paper} 45%, #EFE7D8 100%)`,
    color: C.ink,
    fontFamily: FONT_SANS,
    paddingBottom: 92,
  },
  wrap: {
    maxWidth: 1120,
    margin: '0 auto',
    padding: '22px 18px 40px',
  },
  card: {
    background: C.surface,
    border: `1px solid ${C.sand}`,
    borderRadius: 18,
    padding: 20,
    boxShadow: '0 6px 24px rgba(24, 32, 29, 0.04)',
  },
  softCard: {
    background: C.surfaceSoft,
    border: `1px solid ${C.sand}`,
    borderRadius: 14,
    padding: 16,
  },
  pill: (bg, color, border) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '5px 11px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 700,
    background: bg,
    color,
    border: `1px solid ${border || 'transparent'}`,
    letterSpacing: '0.01em',
  }),
  btn: (variant = 'primary') => {
    const map = {
      primary: { bg: C.black, color: '#FFFDF9', border: C.black },
      accent: { bg: C.forest, color: '#FFFDF9', border: C.forest },
      success: { bg: C.black, color: '#FFFDF9', border: C.black },
      soft: { bg: C.forestSoft, color: C.forestDark, border: C.forestBorder },
      danger: { bg: C.dangerSoft, color: C.danger, border: C.dangerBorder },
      ghost: { bg: C.surface, color: C.ink, border: C.sandStrong },
    }[variant] || { bg: C.black, color: '#FFFDF9', border: C.black };
    return {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      padding: '10px 16px',
      borderRadius: 12,
      fontSize: 13,
      fontWeight: 700,
      fontFamily: FONT_SANS,
      background: map.bg,
      color: map.color,
      border: `1px solid ${map.border}`,
      cursor: 'pointer',
      boxShadow: variant === 'primary' || variant === 'accent' || variant === 'success'
        ? '0 4px 12px rgba(13, 13, 13, 0.16)'
        : 'none',
    };
  },
  input: {
    width: '100%',
    background: '#FFFFFF',
    color: C.ink,
    border: `1px solid ${C.sandStrong}`,
    borderRadius: 12,
    padding: '11px 14px',
    fontSize: 14,
    fontFamily: FONT_SANS,
    outline: 'none',
  },
};

const QUICK_PROMPTS = [
  'Kasih 3 ide konten ringan ala Lora soal kerjaan AI unik minggu ini',
  'Analisa performa FB terbaru & topik apa yang paling enak dilanjutin?',
  'Cek status antrean jadwal FB — aman sampai kapan?',
  'Buatin 1 draft curhat santai FB Personal soal kerja remote AI',
];

export default function AdminClient() {
  const [authState, setAuthState] = useState({ loading: true, authenticated: false, configured: true });
  const [pin, setPin] = useState('');
  const [pinErr, setPinErr] = useState('');

  const [tab, setTab] = useState('approval1');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');

  // Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const chatEndRef = useRef(null);

  const [busyKey, setBusyKey] = useState('');
  const [captionDrafts, setCaptionDrafts] = useState({});
  const [firstCommentDrafts, setFirstCommentDrafts] = useState({});
  const [rejectOpenId, setRejectOpenId] = useState('');
  const [rejectNote, setRejectNote] = useState('');
  const [conceptPlatformTab, setConceptPlatformTab] = useState('fb_page');
  const [batchDays, setBatchDays] = useState(1);
  const [approvalFilter, setApprovalFilter] = useState('ALL');
  const [studioFilter, setStudioFilter] = useState('ALL');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [notifPerm, setNotifPerm] = useState('default');
  const [installPrompt, setInstallPrompt] = useState(null);
  const seenAlertsRef = useRef(new Set());
  const firstAlertSyncRef = useRef(true);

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

  useEffect(() => {
    if (!authState.authenticated) return;
    const t = setInterval(() => fetchOverview(true), 30000);
    return () => clearInterval(t);
  }, [authState.authenticated, fetchOverview]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [data?.chatMessages?.length, chatSending]);

  // Register PWA Service Worker, capture Android Install Prompt, & track Notification Permission
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('Notification' in window) setNotifPerm(Notification.permission);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw-admin.js').catch(() => {});
    }
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  // Fire native Android APK or Browser/PWA notification whenever a brand-new error/alert arrives!
  const fireDeviceNotification = useCallback((title, body) => {
    try {
      if (typeof window !== 'undefined' && window.EvaloraAndroid && typeof window.EvaloraAndroid.notify === 'function') {
        window.EvaloraAndroid.notify(title, body);
        return;
      }
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready.then((reg) => {
            reg.showNotification(title, { body, icon: '/icon.svg', badge: '/icon.svg', tag: `evalora-${Date.now()}` });
          }).catch(() => {
            new Notification(title, { body, icon: '/icon.svg' });
          });
        } else {
          new Notification(title, { body, icon: '/icon.svg' });
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    const list = data?.alerts || [];
    if (!list.length) return;
    if (firstAlertSyncRef.current) {
      for (const a of list) seenAlertsRef.current.add(a.id);
      firstAlertSyncRef.current = false;
      return;
    }
    for (const a of list) {
      if (!seenAlertsRef.current.has(a.id)) {
        seenAlertsRef.current.add(a.id);
        fireDeviceNotification(`EvaloraStudio · ${a.source}`, `${a.title}${a.detail ? ' — ' + a.detail.slice(0, 120) : ''}`);
      }
    }
  }, [data?.alerts, fireDeviceNotification]);

  async function enableMobileNotifications() {
    if (typeof window !== 'undefined' && window.EvaloraAndroid) {
      notify('🔔 Notifikasi APK Android sudah aktif otomatis!');
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      notify('⚠️ Browser ini belum mendukung notifikasi — gunakan APK Android atau Chrome Android.');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === 'granted') {
      fireDeviceNotification('EvaloraHub Studio', 'Notifikasi peringatan & error sudah aktif di perangkat ini!');
      notify('🔔 Notifikasi HP/Browser aktif!');
    } else {
      notify('⚠️ Izin notifikasi ditolak di pengaturan browser.');
    }
  }

  async function triggerPwaInstall() {
    if (!installPrompt) return;
    installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res?.outcome === 'accepted') {
      setInstallPrompt(null);
      notify('📲 EvaloraStudio berhasil dipasang ke layar utama HP!');
    }
  }

  async function handleAlertAction(action, id = '') {
    setBusyKey(`alert-${action}-${id}`);
    try {
      const res = await fetch('/api/admin/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...(id ? { id } : {}) }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal');
      if (action === 'test') {
        fireDeviceNotification('Tes Notifikasi EvaloraStudio', 'Semua peringatan error akan langsung muncul seperti ini!');
        notify('🧪 Notifikasi tes dikirim!');
      } else if (action === 'resolve_all') {
        notify('✓ Semua peringatan sudah dibersihkan.');
      }
      await fetchOverview(true);
    } catch (e) {
      notify('⚠️ ' + e.message);
    } finally {
      setBusyKey('');
    }
  }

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
      setPinErr(j.error || 'PIN tidak cocok');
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
    notify('🧹 Riwayat obrolan dibersihkan');
  }

  async function queueCommand(command, label, payload = {}) {
    setBusyKey(command);
    try {
      const res = await fetch('/api/admin/commands', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command, payload }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal');
      notify(
        data?.laptop?.online
          ? `✅ ${label} sedang diproses di Studio Laptop (konsep masuk bertahap per hari!)`
          : `🕒 ${label} masuk antrean — jalan otomatis begitu laptop hidup!`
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
      notify(j.emailed ? `📩 Briefing email terkirim: ${j.subject}` : '⚠️ Email belum terkirim');
    } catch (e) {
      notify('⚠️ ' + e.message);
    } finally {
      setBusyKey('');
    }
  }

  async function copyText(text, label = 'Teks') {
    try {
      await navigator.clipboard.writeText(text || '');
      notify(`📋 ${label} tersalin — tinggal paste!`);
    } catch {
      notify('⚠️ Gagal salin otomatis — blok & salin manual.');
    }
  }

  async function decideApproval(id, action, extra = {}) {
    setBusyKey(`${id}-${action}`);
    try {
      const editedCaption = captionDrafts[id];
      const editedFirstComment = firstCommentDrafts[id];
      const res = await fetch('/api/admin/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          action,
          ...extra,
          ...(typeof editedCaption === 'string' ? { caption: editedCaption } : {}),
          ...(typeof editedFirstComment === 'string' ? { first_comment: editedFirstComment } : {}),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal');
      setRejectOpenId('');
      setRejectNote('');
      notify(
        j.rejectedPosterOnly || action === 'rerender_style'
          ? '🎨 Poster ditolak — konten tetap disimpan! Studio sedang merender visual baru sesuai catatanmu (~7 detik)...'
          : action === 'approve_concept'
            ? (j.movedToStudio ? '✅ Konsep disetujui & masuk tab Studio Siap Posting!' : '✅ Konsep disetujui! Studio sedang merender visual/audio untuk item ini.')
            : action === 'approve'
              ? (j.publishedWebArticleId ? '✅ Artikel langsung terbit di Website (tab Articles)!' : '✅ Terjadwal langsung ke Facebook Page!')
              : j.rejectTarget === 'both'
                ? '🗑️ Konten & poster dihapus. Catatan sudah disimpan biar AI tidak mengulangi!'
                : '✍️ Isi konten ditolak & dicatat — AI akan menghindari topik/gaya ini di pengajuan berikutnya!'
      );
      await fetchOverview(true);
      if (j.rejectedPosterOnly || action === 'rerender_style') {
        setTimeout(() => fetchOverview(true), 6500);
        setTimeout(() => fetchOverview(true), 13000);
      }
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
      if (!res.ok) throw new Error(j.error || 'Gagal');
      notify(status === 'posted' ? '✅ Ditandai sudah diposting!' : '↩️ Dikembalikan ke siap posting.');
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
      notify(`🚀 Terbit dari Cloud: "${j.headline}"`);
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
      return `${wib.toISOString().slice(0, 10)} · ${wib.toISOString().slice(11, 16)} WIB`;
    } catch {
      return iso;
    }
  }

  if (authState.loading) {
    return (
      <div className="eh-studio" style={{ ...S.page, display: 'grid', placeItems: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: FONT_SERIF, fontSize: 32, color: C.forest }}>EvaloraHub Studio</div>
          <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>Menyiapkan ruang kerja Lora...</div>
        </div>
      </div>
    );
  }

  if (!authState.authenticated) {
    return (
      <div className="eh-studio" style={{ ...S.page, display: 'grid', placeItems: 'center', padding: 20 }}>
        <form onSubmit={handleLogin} className="eh-fade" style={{ ...S.card, width: '100%', maxWidth: 400, padding: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: C.black, color: '#FFFDF9', display: 'grid', placeItems: 'center' }}>
              <EvaloraMark size={24} color="#FFFDF9" />
            </div>
            <div>
              <div style={{ fontFamily: FONT_DISPLAY, fontSize: 28, lineHeight: 1, letterSpacing: '-0.04em', color: C.black }}>
                <strong style={{ fontWeight: 800 }}>evalora</strong><span style={{ fontWeight: 400, color: '#3F4642' }}>hub</span>
              </div>
              <div style={{ fontSize: 11, fontWeight: 800, color: C.forest, letterSpacing: '0.1em', textTransform: 'uppercase', marginTop: 3 }}>
                Studio · Lora Workspace
              </div>
            </div>
          </div>
          <p style={{ margin: '14px 0 22px', fontSize: 13.5, color: C.muted, lineHeight: 1.55 }}>
            Ruang kerja pribadi untuk review konsep 2-tahap, studio multi-platform, dan kontrol konten harian.
          </p>
          {!authState.configured && (
            <div style={{ background: C.amberSoft, border: `1px solid ${C.amberBorder}`, color: C.amberText, padding: 12, borderRadius: 12, fontSize: 12, marginBottom: 14 }}>
              Set variabel <code>ADMIN_PIN</code> di Vercel terlebih dahulu lalu Redeploy.
            </div>
          )}
          <input
            type="password"
            placeholder="Masukkan PIN Studio..."
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            autoFocus
            style={{ ...S.input, marginBottom: 12, letterSpacing: 3, fontSize: 15 }}
          />
          {pinErr && <div style={{ color: C.danger, fontSize: 12.5, fontWeight: 600, marginBottom: 12 }}>{pinErr}</div>}
          <button type="submit" style={{ ...S.btn('primary'), width: '100%', padding: '12px 16px' }}>
            Masuk ke Studio →
          </button>
        </form>
      </div>
    );
  }

  const conceptApprovals = (data?.approvals || []).filter((a) => ['concept_pending', 'concept_approved', 'rendering'].includes(a.status));
  const pendingApprovals = (data?.approvals || []).filter((a) => a.status === 'pending');
  const approval1Badge = conceptApprovals.filter((a) => a.status === 'concept_pending').length;
  const approval2Badge = pendingApprovals.length;
  const studioPacks = data?.studioPacks || [];
  const readyStudioPacks = studioPacks.filter((p) => p.status === 'ready');
  const laptopOnline = Boolean(data?.laptop?.online);
  const fbPaused = Boolean(data?.pausedPlatforms?.fb || data?.fb?.paused);
  const tiktokPaused = Boolean(data?.pausedPlatforms?.tiktok);
  const fbRunway = data?.stats?.fbRunwayDays || 0;
  const alerts = data?.alerts || [];
  const errorAlertCount = alerts.filter((a) => a.level === 'error').length;

  const activeTabMeta = {
    approval1: { title: 'Approval 1', sub: 'Pengajuan Konsep Tahap 1 (Hemat Token)' },
    approval2: { title: 'Approval 2', sub: 'Review Visual Final & Siap Publish' },
    studio: { title: 'Studio Ready', sub: 'TikTok Reels, Carousel & Platform Manual' },
    schedule_fb: { title: 'Schedule FB', sub: 'Antrean Jadwal Tayang di Facebook Page' },
    report_fb: { title: 'Report FB Page', sub: 'Performa Postingan Terbaru & Followers Evalora' },
    copilot: { title: 'Co-Pilot & Ringkasan', sub: 'Chat Co-Pilot & Statistik Harian' },
    remote_chat: { title: 'Remote Antigravity AI', sub: 'Kendalikan AI & Laptop langsung dari HP' },
    remote_sessions: { title: 'Sesi & Status Laptop', sub: 'Heartbeat CPU, RAM, n8n & Riwayat Sesi' },
  }[tab] || { title: 'EvaloraStudio', sub: 'Editorial Control Center' };

  const selectSidebarTab = (nextTab) => {
    setTab(nextTab);
    setSidebarOpen(false);
  };

  return (
    <div className="eh-studio" style={S.page}>
      <style>{`
        .eh-shell { display: flex; min-height: 100vh; }
        .eh-sidebar-backdrop { display: none; position: fixed; inset: 0; background: rgba(13,13,13,0.46); z-index: 44; }
        .eh-sidebar-backdrop.open { display: block; }
        .eh-sidebar {
          position: fixed; top: 0; bottom: 0; left: 0; width: 272px; z-index: 45;
          background: #FFFDF9; border-right: 1px solid #E8DFD1;
          display: flex; flex-direction: column; justify-content: space-between;
          transform: translateX(-100%); transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
          box-shadow: 0 18px 42px rgba(13,13,13,0.16);
        }
        .eh-sidebar.open { transform: translateX(0); }
        .eh-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
        .eh-mobile-menu-btn { display: inline-flex; }
        .eh-mobile-close-btn { display: inline-flex; }
        @media (min-width: 960px) {
          .eh-sidebar-backdrop { display: none !important; }
          .eh-sidebar {
            position: sticky; top: 0; height: 100vh; transform: none !important;
            box-shadow: none; flex-shrink: 0;
          }
          .eh-mobile-menu-btn { display: none !important; }
          .eh-mobile-close-btn { display: none !important; }
        }
      `}</style>

      <div className="eh-shell">
        {/* Mobile Sidebar Backdrop */}
        <div
          className={`eh-sidebar-backdrop${sidebarOpen ? ' open' : ''}`}
          onClick={() => setSidebarOpen(false)}
        />

        {/* Unified Left Sidebar (Admin Studio Konten + Remote Antigravity) */}
        <aside className={`eh-sidebar${sidebarOpen ? ' open' : ''}`}>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {/* Sidebar Brand Header */}
            <div style={{ padding: '16px 16px 14px', borderBottom: `1px solid ${C.sand}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: C.black, color: '#FFFDF9', display: 'grid', placeItems: 'center' }}>
                  <EvaloraMark size={20} color="#FFFDF9" />
                </div>
                <div>
                  <div style={{ fontFamily: FONT_DISPLAY, fontSize: 19, lineHeight: 1, letterSpacing: '-0.03em', color: C.black }}>
                    <strong style={{ fontWeight: 800 }}>evalora</strong><span style={{ fontWeight: 400, color: '#3F4642' }}>studio</span>
                  </div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: C.muted, marginTop: 2 }}>All-in-One Control APK</div>
                </div>
              </div>
              <button
                className="eh-mobile-close-btn"
                onClick={() => setSidebarOpen(false)}
                style={{ width: 30, height: 30, borderRadius: 9, border: `1px solid ${C.sand}`, background: C.paper, color: C.ink, fontWeight: 800, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Laptop Status Card */}
            <div style={{ padding: '14px 14px 6px' }}>
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: laptopOnline ? C.forestSoft : C.surfaceSoft,
                  border: `1px solid ${laptopOnline ? C.forestBorder : C.sand}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: laptopOnline ? C.forest : C.faint }} />
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 800, color: laptopOnline ? C.forestDark : C.ink }}>
                      {laptopOnline ? 'Laptop Online' : 'Cloud Mode 24/7'}
                    </div>
                    <div style={{ fontSize: 10.5, color: C.muted }}>Bridge + n8n</div>
                  </div>
                </div>
                <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 6, background: 'rgba(255,255,255,0.75)', color: C.ink }}>
                  24/7
                </span>
              </div>
            </div>

            {/* GROUP 1: ADMIN STUDIO KONTEN */}
            <div style={{ padding: '14px 14px 4px' }}>
              <div style={{ padding: '0 8px 8px', fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint }}>
                Admin Studio Konten
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {[
                  { id: 'approval1', icon: '💡', label: 'Approval 1', count: approval1Badge, badgeBg: C.black, badgeCol: '#FFFDF9' },
                  { id: 'approval2', icon: '✅', label: 'Approval 2', count: approval2Badge, badgeBg: C.terracotta, badgeCol: '#FFFDF9' },
                  { id: 'studio', icon: '🎬', label: 'Studio Ready', count: readyStudioPacks.length, badgeBg: C.forest, badgeCol: '#FFFDF9' },
                  { id: 'schedule_fb', icon: '🗓️', label: fbPaused ? 'Schedule FB ⏸️' : 'Schedule FB', count: fbPaused ? 0 : (data?.fb?.scheduledCount || 0), badgeBg: C.paper, badgeCol: C.muted },
                  { id: 'report_fb', icon: '📊', label: fbPaused ? 'Report FB Page ⏸️' : 'Report FB Page', count: 0 },
                ].map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => selectSidebarTab(item.id)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: 12,
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: 13,
                        fontWeight: 700,
                        background: active ? C.black : 'transparent',
                        color: active ? '#FFFDF9' : C.ink,
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <span>{item.icon}</span>
                        <span>{item.label}</span>
                      </span>
                      {item.count > 0 && (
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: 999,
                            fontSize: 10.5,
                            fontWeight: 800,
                            background: active ? 'rgba(255,253,249,0.22)' : item.badgeBg,
                            color: active ? '#FFFDF9' : item.badgeCol,
                          }}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ margin: '12px 18px', borderTop: `1px solid ${C.sand}` }} />

            {/* GROUP 2: REMOTE ANTIGRAVITY (DEDICATED SEPARATE SECTION) */}
            <div style={{ padding: '4px 14px 16px' }}>
              <div style={{ padding: '0 8px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.forest }}>
                  Remote Antigravity
                </span>
                <span style={{ fontSize: 9.5, fontWeight: 800, padding: '2px 6px', borderRadius: 6, background: C.forestSoft, color: C.forestDark }}>
                  LAPTOP
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <a
                  href="https://antigravity.google.com"
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setSidebarOpen(false)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '11px 12px',
                    borderRadius: 12,
                    textDecoration: 'none',
                    fontSize: 13,
                    fontWeight: 800,
                    background: C.forest,
                    color: '#FFFDF9',
                    boxShadow: '0 4px 12px rgba(15,107,72,0.22)',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span>🌐</span>
                    <span>Antigravity Laptop</span>
                  </span>
                  <span style={{ fontSize: 12, opacity: 0.9 }}>↗</span>
                </a>
                {[
                  { id: 'copilot', icon: '✨', label: 'Co-Pilot & Ringkasan', dot: false },
                  { id: 'remote_chat', icon: '🤖', label: 'Remote Hub & Bridge', dot: laptopOnline },
                  { id: 'remote_sessions', icon: '🖥️', label: 'Status Laptop (CPU/n8n)', dot: false },
                ].map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => selectSidebarTab(item.id)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: 12,
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: 13,
                        fontWeight: 700,
                        background: active ? C.black : 'transparent',
                        color: active ? '#FFFDF9' : C.ink,
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <span>{item.icon}</span>
                        <span>{item.label}</span>
                      </span>
                      {item.dot && (
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: active ? '#8CE5BE' : C.forest }} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sidebar Footer */}
          <div style={{ padding: '12px 14px', borderTop: `1px solid ${C.sand}`, background: C.surfaceSoft, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: C.ink }}>Admin Terkunci 🔒</div>
              <div style={{ fontSize: 10.5, color: C.muted }}>{data?.nowWib || 'Unified v2.0'}</div>
            </div>
            <button onClick={handleLogout} style={{ ...S.btn('ghost'), padding: '6px 10px', fontSize: 11.5 }}>
              Keluar
            </button>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="eh-main">
          {/* Warm Translucent Sticky Top Bar */}
          <header
            style={{
              position: 'sticky',
              top: 0,
              zIndex: 30,
              background: 'rgba(246, 241, 231, 0.90)',
              backdropFilter: 'blur(14px)',
              borderBottom: `1px solid ${C.sand}`,
            }}
          >
            <div style={{ maxWidth: 1120, margin: '0 auto', padding: '11px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <button
                  className="eh-mobile-menu-btn"
                  onClick={() => setSidebarOpen(true)}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 11,
                    border: `1px solid ${C.sandStrong}`,
                    background: C.surface,
                    color: C.ink,
                    fontSize: 18,
                    fontWeight: 800,
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                  title="Buka Sidebar Menu"
                >
                  ☰
                </button>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: C.black, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {activeTabMeta.title}
                  </div>
                  <div style={{ fontSize: 11.5, color: C.muted, marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {activeTabMeta.sub}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
                <a
                  href="https://antigravity.google.com"
                  target="_blank"
                  rel="noreferrer"
                  style={{ ...S.btn('accent'), padding: '7px 11px', fontSize: 12, textDecoration: 'none' }}
                  title="Buka Sesi Antigravity Laptop Resmi"
                >
                  🌐 Antigravity ↗
                </a>
                {installPrompt && (
                  <button onClick={triggerPwaInstall} style={{ ...S.btn('forest'), padding: '7px 11px', fontSize: 12 }}>
                    📲 Install
                  </button>
                )}
                <button
                  onClick={() => setAlertsOpen((v) => !v)}
                  style={{ ...S.btn(errorAlertCount > 0 ? 'danger' : 'ghost'), padding: '7px 11px', fontSize: 12 }}
                  title="Pusat Peringatan & Log Error"
                >
                  🔔{alerts.length > 0 ? ` ${alerts.length}` : ''}
                </button>
                <button onClick={() => fetchOverview()} style={{ ...S.btn('ghost'), padding: '7px 10px', fontSize: 12.5 }} disabled={loading} title="Refresh data">
                  {loading ? '...' : '↻'}
                </button>
              </div>
            </div>
          </header>

      {/* Live Error Banner + Alert Center Drawer */}
      {(errorAlertCount > 0 || alertsOpen) && (
        <div style={{ maxWidth: 1120, margin: '14px auto 0', padding: '0 16px' }}>
          {errorAlertCount > 0 && !alertsOpen && (
            <div
              className="eh-fade"
              onClick={() => setAlertsOpen(true)}
              style={{
                background: '#FEF2F2',
                border: '1.5px solid #F5B5B5',
                borderRadius: 16,
                padding: '13px 18px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 18 }}>🚨</span>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: '#991B1B' }}>
                    Ada {errorAlertCount} Error Membutuhkan Perhatian — {alerts.find((a) => a.level === 'error')?.title}
                  </div>
                  <div style={{ fontSize: 12, color: '#7F1D1D', marginTop: 2 }}>
                    Klik di sini untuk lihat detail error & solusinya.
                  </div>
                </div>
              </div>
              <span style={{ ...S.pill('#FFFFFF', '#991B1B', '#F5B5B5') }}>Lihat Detail →</span>
            </div>
          )}

          {alertsOpen && (
            <div className="eh-fade" style={{ ...S.card, border: `1.5px solid ${errorAlertCount > 0 ? '#F5B5B5' : C.sandStrong}`, marginTop: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>🔔 Pusat Peringatan, Error & Notifikasi HP</div>
                  <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
                    Semua error dari FB Graph API, Auto First Comment, Studio Laptop, dan Render muncul otomatis di sini.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {notifPerm !== 'granted' && (
                    <button style={{ ...S.btn('forest'), padding: '7px 12px', fontSize: 12 }} onClick={enableMobileNotifications}>
                      🔔 Aktifkan Notifikasi HP
                    </button>
                  )}
                  <button
                    style={{ ...S.btn('ghost'), padding: '7px 12px', fontSize: 12 }}
                    disabled={busyKey === 'alert-test-'}
                    onClick={() => handleAlertAction('test')}
                  >
                    🧪 Tes Notif
                  </button>
                  <a
                    href="https://github.com/ardistalink-a11y/the-aitrainer/releases/download/evalora-studio-apk/EvaloraStudio-Admin.apk"
                    target="_blank"
                    rel="noreferrer"
                    style={{ ...S.btn('primary'), padding: '7px 12px', fontSize: 12, textDecoration: 'none' }}
                  >
                    🤖 Download APK Android
                  </a>
                  {alerts.some((a) => !a.ephemeral) && (
                    <button
                      style={{ ...S.btn('ghost'), padding: '7px 12px', fontSize: 12 }}
                      disabled={busyKey === 'alert-resolve_all-'}
                      onClick={() => handleAlertAction('resolve_all')}
                    >
                      ✓ Bersihkan Semua
                    </button>
                  )}
                  <button style={{ ...S.btn('ghost'), padding: '7px 11px', fontSize: 12 }} onClick={() => setAlertsOpen(false)}>
                    ✕ Tutup
                  </button>
                </div>
              </div>

              {alerts.length === 0 ? (
                <div style={{ ...S.softCard, padding: '16px', textAlign: 'center', fontSize: 13, color: C.forestDark, background: C.forestSoft, borderColor: C.forestBorder }}>
                  ✅ Semua sistem sehat! Tidak ada error di Facebook, Cloud, maupun Studio Laptop.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {alerts.map((al) => {
                    const isErr = al.level === 'error';
                    const isWarn = al.level === 'warning';
                    return (
                      <div
                        key={al.id}
                        style={{
                          background: isErr ? '#FEF2F2' : isWarn ? '#FFFBEB' : C.surfaceSoft,
                          border: `1px solid ${isErr ? '#F5B5B5' : isWarn ? '#FDE68A' : C.sandStrong}`,
                          borderRadius: 12,
                          padding: '12px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 12,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 220 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={S.pill(isErr ? '#991B1B' : isWarn ? '#B45309' : C.black, '#FFFDF9', 'transparent')}>
                              {isErr ? 'ERROR' : isWarn ? 'PERINGATAN' : 'INFO'} · {al.source}
                            </span>
                            <span style={{ fontSize: 11.5, color: C.muted }}>{al.createdWib || ''}</span>
                          </div>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, marginTop: 6 }}>{al.title}</div>
                          {al.detail && (
                            <div style={{ fontSize: 12.5, color: C.muted, marginTop: 4, lineHeight: 1.45, wordBreak: 'break-word' }}>
                              {al.detail}
                            </div>
                          )}
                        </div>
                        {!al.ephemeral && (
                          <button
                            style={{ ...S.btn('ghost'), padding: '6px 11px', fontSize: 12 }}
                            disabled={busyKey === `alert-resolve-${al.id}`}
                            onClick={() => handleAlertAction('resolve', al.id)}
                          >
                            ✓ Selesai
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className="eh-fade"
          style={{
            position: 'fixed',
            top: 78,
            right: 16,
            left: 16,
            maxWidth: 460,
            margin: '0 auto',
            zIndex: 50,
            background: C.ink,
            color: '#FFFDF9',
            padding: '13px 18px',
            borderRadius: 14,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: '0 14px 36px rgba(24, 32, 29, 0.28)',
          }}
        >
          {toast}
        </div>
      )}

      <div style={S.wrap}>
        {/* ==================== DEDICATED REMOTE ANTIGRAVITY TABS ==================== */}
        {(tab === 'remote_chat' || tab === 'remote_sessions') && (
          <RemoteAntigravityPanel
            view={tab}
            onSelectTab={(nextTab) => selectSidebarTab(nextTab)}
            onNotify={notify}
          />
        )}

        {/* ==================== TAB 1: APPROVAL 1 (TAHAP 1 KONSEP) ==================== */}
        {tab === 'approval1' && (
          <div className="eh-fade" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* TAHAP 1: PENGAJUAN KONSEP (DIPISAH PER PLATFORM, 100% BAHASA INDONESIA) */}
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={S.pill(C.terracottaSoft, C.terracotta, C.terracottaBorder)}>TAHAP 1</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: C.muted }}>Hemat Token · Belum Dirender</span>
                  </div>
                  <h2 style={{ fontFamily: FONT_SERIF, fontSize: 30, fontWeight: 400, margin: '6px 0 4px', color: C.ink }}>
                    Pengajuan Konsep & Alasan ({conceptApprovals.length})
                  </h2>
                  <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
                    Semua pitch <b>100% Bahasa Indonesia</b> & dipisah per platform. Setujui yang ngalir saja biar hanya konsep terbaik yang lanjut dirender.
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'inline-flex', background: C.surfaceSoft, border: `1px solid ${C.sandStrong}`, borderRadius: 999, padding: 3, gap: 3 }}>
                    {[1, 3, 5, 7].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setBatchDays(d)}
                        style={{
                          padding: '6px 11px',
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 700,
                          border: 'none',
                          cursor: 'pointer',
                          background: batchDays === d ? C.black : 'transparent',
                          color: batchDays === d ? '#FFFDF9' : C.muted,
                        }}
                      >
                        {d} Hari
                      </button>
                    ))}
                  </div>
                  <button
                    style={S.btn('primary')}
                    disabled={busyKey === 'generate_concepts'}
                    onClick={() => queueCommand('generate_concepts', fbPaused ? `Ajukan Stok ${batchDays} Hari (Artikel & Platform Aktif)` : `Ajukan Stok ${batchDays} Hari (${batchDays * 4} FB + Sosmed + Artikel)`, { scope: 'all', days: batchDays })}
                  >
                    {fbPaused ? `💡 Ajukan Konten Aktif (${batchDays} Hari)` : `💡 Ajukan Stok ${batchDays} Hari (${batchDays * 4} FB)`}
                  </button>
                </div>
              </div>

              {(fbPaused || tiktokPaused) && (
                <div style={{ marginBottom: 14, padding: '10px 14px', borderRadius: 12, background: C.amberSoft, border: `1px solid ${C.sandStrong}`, color: C.amberText, fontSize: 12.5, fontWeight: 600 }}>
                  ⏸️ Mode Jeda Aktif: {[fbPaused && 'Facebook (Page & Personal)', tiktokPaused && 'TikTok'].filter(Boolean).join(' & ')} sedang dijeda sementara di Studio (akses FB di n8n sudah dihapus). Artikel Website, Reddit & Threads tetap aktif.
                </div>
              )}

              {/* Separate Platform Sub-Tabs */}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18, paddingBottom: 14, borderBottom: `1px solid ${C.sand}` }}>
                {[
                  { id: 'web_article', label: '📝 Artikel Web' },
                  { id: 'fb_page', label: fbPaused ? '📘 FB Page ⏸️' : '📘 FB Page' },
                  { id: 'tiktok', label: tiktokPaused ? '🎵 TikTok 10k ⏸️' : '🎵 TikTok 10k' },
                  { id: 'fb_personal', label: fbPaused ? '👤 FB Personal ⏸️' : '👤 FB Personal' },
                  { id: 'reddit', label: '🟠 Reddit' },
                  { id: 'threads', label: '🧵 Threads' },
                ].map((pt) => {
                  const cnt = conceptApprovals.filter((x) => (x.platform || 'fb_page').toLowerCase() === pt.id).length;
                  const active = conceptPlatformTab === pt.id;
                  return (
                    <button
                      key={pt.id}
                      onClick={() => setConceptPlatformTab(pt.id)}
                      style={{
                        padding: '8px 14px',
                        borderRadius: 999,
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: active ? `1px solid ${C.forest}` : `1px solid ${C.sandStrong}`,
                        background: active ? C.forestSoft : C.surfaceSoft,
                        color: active ? C.forestDark : C.muted,
                      }}
                    >
                      {pt.label} · {cnt}
                    </button>
                  );
                })}
              </div>

              {conceptApprovals.filter((x) => (x.platform || 'fb_page').toLowerCase() === conceptPlatformTab).length === 0 ? (
                <div style={{ ...S.softCard, textAlign: 'center', padding: '28px 16px', color: C.muted, fontSize: 13.5 }}>
                  Belum ada konsep untuk platform ini. Pilih tab platform lain di atas atau klik <b>💡 Ajukan Konsep Baru</b>.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {conceptApprovals
                    .filter((x) => (x.platform || 'fb_page').toLowerCase() === conceptPlatformTab)
                    .map((c) => {
                      const outline = c.concept_outline || {};
                      const storyArc = Array.isArray(outline.story_arc) ? outline.story_arc : [];
                      const slides = Array.isArray(outline.slides) ? outline.slides : [];
                      const isRendering = c.status === 'concept_approved' || c.status === 'rendering';
                      const captionValue = captionDrafts[c.id] !== undefined ? captionDrafts[c.id] : (c.caption || '');
                      const langTarget = (c.language || 'en') === 'id' ? 'Output: Indonesia Santai' : 'Output: English Santai';

                      return (
                        <div
                          key={c.id}
                          className="eh-card"
                          style={{
                            ...S.softCard,
                            padding: 18,
                            border: isRendering ? `1.5px solid ${C.terracotta}` : `1px solid ${C.sand}`,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 13,
                          }}
                        >
                          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
                            {outline.category_label_id && (
                              <span style={S.pill(C.terracottaSoft, C.terracotta, C.terracottaBorder)}>{outline.category_label_id}</span>
                            )}
                            <span style={S.pill('#FFFFFF', C.ink, C.sandStrong)}>{(c.media_format || 'FB_CARD').replace('_', ' ')}</span>
                            <span style={S.pill('#FFFFFF', C.muted, C.sand)}>{langTarget}</span>
                            {c.use_locked_persona ? (
                              <span style={S.pill(C.forestSoft, C.forestDark, C.forestBorder)}>👩 Karakter: Lora (Locked)</span>
                            ) : (
                              <span style={S.pill(C.amberSoft, C.amberText, C.amberBorder)}>📸 Subjek Asli / Teks Organik</span>
                            )}
                            {isRendering && <span style={S.pill(C.amberSoft, C.amberText, C.amberBorder)}>⏳ Sedang Dirender...</span>}
                          </div>

                          <div style={{ fontFamily: FONT_SERIF, fontSize: 27, lineHeight: 1.2, color: C.ink }}>
                            {c.title}
                          </div>

                          {/* Rationale */}
                          {c.concept_rationale && (
                            <div style={{ background: C.forestSoft, border: `1px solid ${C.forestBorder}`, borderLeft: `4px solid ${C.forest}`, borderRadius: 12, padding: '12px 14px', fontSize: 13.5, color: C.ink, lineHeight: 1.55 }}>
                              <div style={{ fontSize: 11, fontWeight: 800, color: C.forestDark, marginBottom: 4, letterSpacing: '0.05em' }}>
                                🧠 KENAPA DIBUAT SEPERTI INI
                              </div>
                              {c.concept_rationale}
                            </div>
                          )}

                          {/* Indonesian Summary */}
                          {outline.ringkasan_isi_id && (
                            <div style={{ background: '#FFFFFF', border: `1px solid ${C.sand}`, borderRadius: 12, padding: '12px 14px', fontSize: 13.5, color: C.ink, lineHeight: 1.55 }}>
                              <div style={{ fontSize: 11, fontWeight: 800, color: C.terracotta, marginBottom: 4, letterSpacing: '0.05em' }}>
                                💬 RINGKASAN OBROLAN (BAHASA INDONESIA)
                              </div>
                              {outline.ringkasan_isi_id}
                            </div>
                          )}

                          {/* Story Arc & Visual Plan */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 12 }}>
                            {storyArc.length > 0 && (
                              <div style={{ background: '#FFFFFF', border: `1px solid ${C.sand}`, borderRadius: 12, padding: 13 }}>
                                <div style={{ fontSize: 11, fontWeight: 800, color: C.forest, marginBottom: 7, letterSpacing: '0.05em' }}>
                                  📖 ALUR OBROLAN
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
                                  {storyArc.map((step, idx) => (
                                    <div key={idx}>• {step}</div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {outline.visual_direction && (
                              <div style={{ background: '#FFFFFF', border: `1px solid ${C.sand}`, borderRadius: 12, padding: 13 }}>
                                <div style={{ fontSize: 11, fontWeight: 800, color: C.terracotta, marginBottom: 7, letterSpacing: '0.05em' }}>
                                  🎨 ARAHAN VISUAL / CANVA ({c.use_locked_persona ? 'LORA' : 'ASLI'})
                                </div>
                                <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
                                  {outline.visual_direction}
                                </div>
                                {outline.voiceover_script && (
                                  <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.sand}`, fontSize: 12.5, color: C.ink }}>
                                    <b>🎙️ Skrip Voiceover Lora:</b> &ldquo;{outline.voiceover_script}&rdquo;
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Carousel Slides Plan */}
                          {slides.length > 0 && (
                            <div style={{ background: '#FFFFFF', border: `1px solid ${C.sand}`, borderRadius: 12, padding: 13 }}>
                              <div style={{ fontSize: 11, fontWeight: 800, color: C.forest, marginBottom: 8, letterSpacing: '0.05em' }}>
                                🖼️ RENCANA {slides.length} SLIDE CAROUSEL
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: 9 }}>
                                {slides.map((sl, idx) => (
                                  <div key={idx} style={{ background: C.surfaceSoft, border: `1px solid ${C.sand}`, borderRadius: 10, padding: 10, fontSize: 12.5 }}>
                                    <div style={{ fontWeight: 800, color: C.forestDark, marginBottom: 4 }}>Slide {sl.slide || idx + 1}: {sl.title}</div>
                                    <div style={{ color: C.muted, lineHeight: 1.45 }}>{sl.body}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Editable Caption */}
                          <div>
                            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 5 }}>
                              DRAFT TEKS AKHIR ({(c.language || 'en') === 'id' ? 'Bahasa Indonesia Santai' : 'Conversational English'} — bisa langsung diedit):
                            </div>
                            <textarea
                              rows={4}
                              value={captionValue}
                              onChange={(e) => setCaptionDrafts((m) => ({ ...m, [c.id]: e.target.value }))}
                              style={{ ...S.input, fontSize: 13.5, lineHeight: 1.55, resize: 'vertical' }}
                            />
                          </div>

                          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 2 }}>
                            <button
                              style={{ ...S.btn('primary'), flex: 1 }}
                              disabled={isRendering || busyKey === `${c.id}-approve_concept`}
                              onClick={() => decideApproval(c.id, 'approve_concept')}
                            >
                              {isRendering
                                ? '⏳ Sedang Dirender...'
                                : c.media_format === 'TEXT_ONLY'
                                  ? '✅ Setujui Konsep → Masuk Studio'
                                  : '✅ Setujui Konsep → Eksekusi Render'}
                            </button>
                            <button
                              style={S.btn('danger')}
                              disabled={busyKey === `${c.id}-reject`}
                              onClick={() => {
                                setRejectOpenId(rejectOpenId === c.id ? '' : c.id);
                                setRejectNote('');
                              }}
                            >
                              🗑️ Tolak Konsep
                            </button>
                          </div>
                          {rejectOpenId === c.id && (
                            <div style={{ background: '#FFFDF9', border: `1.5px solid ${C.terracottaBorder}`, borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
                              <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>Kenapa konsep ini ditolak? (Biar AI makin paham seleramu)</div>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {['Topik kurang menarik', 'Terlalu kaku/teknis', 'Sudah sering dibahas', 'Kurang relevan'].map((chip) => (
                                  <button
                                    key={chip}
                                    type="button"
                                    onClick={() => setRejectNote(chip)}
                                    style={{
                                      padding: '5px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                                      border: `1px solid ${rejectNote === chip ? C.black : C.sandStrong}`,
                                      background: rejectNote === chip ? C.black : C.surfaceSoft,
                                      color: rejectNote === chip ? '#FFFDF9' : C.ink,
                                    }}
                                  >
                                    {chip}
                                  </button>
                                ))}
                              </div>
                              <input
                                value={rejectNote}
                                onChange={(e) => setRejectNote(e.target.value)}
                                placeholder="Catatan tambahan (opsional)..."
                                style={{ ...S.input, fontSize: 12.5, padding: '8px 10px' }}
                              />
                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                <button
                                  style={S.btn('danger')}
                                  disabled={busyKey === `${c.id}-reject`}
                                  onClick={() => decideApproval(c.id, 'reject', { reject_target: 'content', reject_reason: rejectNote })}
                                >
                                  ✍️ Konfirmasi Tolak Isi Konsep
                                </button>
                                <button style={S.btn('ghost')} onClick={() => setRejectOpenId('')}>Batal</button>
                              </div>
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

        {/* ==================== TAB 2: APPROVAL 2 (VISUAL FINAL SIAP PUBLISH) ==================== */}
        {tab === 'approval2' && (
          <div className="eh-fade" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* TAHAP 2: VISUAL FINAL SIAP APPROVE (DISATUKAN DALAM 1 DAFTAR BERSIH) */}
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={S.pill(C.forestSoft, C.forestDark, C.forestBorder)}>TAHAP 2</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: C.muted }}>Final 1-per-1 · Maks 4 Post FB/Hari</span>
                  </div>
                  <h2 style={{ fontFamily: FONT_SERIF, fontSize: 30, fontWeight: 400, margin: '6px 0 4px', color: C.ink }}>
                    Visual Final Siap Jadwal ({pendingApprovals.length})
                  </h2>
                  <div style={{ fontSize: 13, color: C.muted }}>
                    Semua konten yang sudah lolos Tahap 1 & selesai dirender muncul di sini untuk persetujuan akhir sebelum dijadwalkan ke Facebook.
                  </div>
                </div>
                {pendingApprovals.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {[
                      { id: 'ALL', label: 'Semua' },
                      { id: 'JOB_HIGHLIGHT', label: '💼 Job Unik' },
                      { id: 'TIPS_COMPARE', label: '✨ Tips Jujur' },
                      { id: 'AI_NEWS', label: '📰 AI Ringan' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setApprovalFilter(f.id)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: approvalFilter === f.id ? `1px solid ${C.forest}` : `1px solid ${C.sandStrong}`,
                          background: approvalFilter === f.id ? C.forestSoft : C.surfaceSoft,
                          color: approvalFilter === f.id ? C.forestDark : C.muted,
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {pendingApprovals.length === 0 ? (
                <div style={{ ...S.softCard, textAlign: 'center', padding: '26px 16px', color: C.muted, fontSize: 13.5 }}>
                  Belum ada visual final menunggu jadwal. Setujui konsep di <b>Tahap 1</b> di atas terlebih dahulu ya!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {pendingApprovals
                    .filter((ap) => approvalFilter === 'ALL' || (ap.pillar_type || ap.kind || '').toUpperCase() === approvalFilter)
                    .map((ap) => {
                      const isWebArticle = ap.platform === 'web_article' || ap.media_format === 'WEB_ARTICLE';
                      const imgUrl = ap.image_url || ap.posts?.[0]?.image_url || '';
                      const captionValue = captionDrafts[ap.id] !== undefined ? captionDrafts[ap.id] : (ap.caption || '');
                      return (
                        <div
                          key={ap.id}
                          className="eh-card"
                          style={{
                            ...S.softCard,
                            padding: 16,
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                            gap: 18,
                            alignItems: 'start',
                          }}
                        >
                          <div>
                            {imgUrl ? (
                              <a href={imgUrl} target="_blank" rel="noreferrer">
                                <img
                                  src={imgUrl}
                                  alt={ap.title}
                                  style={{ width: '100%', maxWidth: isWebArticle ? 460 : 360, aspectRatio: isWebArticle ? '16/9' : '4/5', objectFit: 'cover', borderRadius: 14, border: `1px solid ${C.sand}`, display: 'block' }}
                                />
                              </a>
                            ) : (
                              <div style={{ padding: 28, background: '#FFFFFF', borderRadius: 12, color: C.muted, fontSize: 13 }}>Tanpa gambar</div>
                            )}
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                              {isWebArticle ? (
                                <span style={S.pill(C.forestSoft, C.forestDark, C.forestBorder)}>📝 ARTIKEL WEBSITE · EN</span>
                              ) : (
                                <>
                                  <span style={S.pill(C.forestSoft, C.forestDark, C.forestBorder)}>🗓️ {formatSchedWib(ap.scheduled_for)}</span>
                                  <span style={S.pill('#FFFFFF', C.muted, C.sandStrong)}>FB PAGE · EN</span>
                                </>
                              )}
                              {ap.concept_outline?.render_style_label && (
                                <span style={S.pill('#EFE8DA', C.ink, C.sandStrong)}>🎨 {ap.concept_outline.render_style_label}</span>
                              )}
                            </div>
                            <div style={{ fontFamily: FONT_SERIF, fontSize: 26, color: C.ink, lineHeight: 1.2 }}>
                              {isWebArticle ? (ap.concept_outline?.headline_en || ap.title) : ap.title}
                            </div>
                            <textarea
                              rows={7}
                              value={captionValue}
                              onChange={(e) => setCaptionDrafts((m) => ({ ...m, [ap.id]: e.target.value }))}
                              style={{ ...S.input, fontSize: 13.5, lineHeight: 1.55, resize: 'vertical' }}
                            />
                            {isWebArticle ? (
                              <div style={{ fontSize: 12, color: C.muted, background: '#FFFFFF', border: `1px solid ${C.sand}`, borderRadius: 10, padding: '8px 11px' }}>
                                🌐 Klik Approve untuk langsung menerbitkan artikel ini ke tab Articles di evalorahub.vercel.app.
                              </div>
                            ) : (
                              <div style={{ background: '#FFFFFF', border: `1px solid ${C.sand}`, borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: 11.5, fontWeight: 800, color: (firstCommentDrafts[ap.id] !== undefined ? firstCommentDrafts[ap.id] : (ap.first_comment || '')).trim() ? C.forestDark : C.muted }}>
                                    {(firstCommentDrafts[ap.id] !== undefined ? firstCommentDrafts[ap.id] : (ap.first_comment || '')).trim()
                                      ? '💰 Auto First Comment AKTIF (Link Referral Langsung)'
                                      : 'ℹ️ Tanpa First Comment (Bukan Post Referral)'}
                                  </span>
                                  {(firstCommentDrafts[ap.id] !== undefined ? firstCommentDrafts[ap.id] : (ap.first_comment || '')).trim() && (
                                    <button
                                      type="button"
                                      onClick={() => setFirstCommentDrafts((m) => ({ ...m, [ap.id]: '' }))}
                                      style={{ fontSize: 11, fontWeight: 700, color: C.terracotta, background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}
                                    >
                                      ✕ Kosongkan
                                    </button>
                                  )}
                                </div>
                                <input
                                  value={firstCommentDrafts[ap.id] !== undefined ? firstCommentDrafts[ap.id] : (ap.first_comment || '')}
                                  onChange={(e) => setFirstCommentDrafts((m) => ({ ...m, [ap.id]: e.target.value }))}
                                  placeholder="Kosongkan jika bukan post referral — atau tempel teks + link referral langsung..."
                                  style={{ ...S.input, fontSize: 12.5, padding: '7px 10px' }}
                                />
                              </div>
                            )}
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              <button
                                style={{ ...S.btn('primary'), flex: 1 }}
                                disabled={busyKey === `${ap.id}-approve`}
                                onClick={() => decideApproval(ap.id, 'approve')}
                              >
                                {busyKey === `${ap.id}-approve`
                                  ? (isWebArticle ? 'Menerbitkan...' : 'Menjadwalkan...')
                                  : (isWebArticle ? '✅ Approve & Terbitkan ke Web (Articles)' : '✅ Approve & Jadwalkan (1 Post)')}
                              </button>
                              <button
                                style={S.btn('ghost')}
                                disabled={busyKey === `${ap.id}-rerender_style`}
                                onClick={() => decideApproval(ap.id, 'rerender_style')}
                                title="Render ulang poster ini dengan gaya desain lain"
                              >
                                {busyKey === `${ap.id}-rerender_style` ? '⏳ Mengganti...' : '🎲 Ganti Gaya'}
                              </button>
                              <button style={S.btn('ghost')} onClick={() => copyText(captionValue, 'Caption')}>📋 Copy</button>
                              <button
                                style={S.btn('danger')}
                                disabled={busyKey === `${ap.id}-reject`}
                                onClick={() => {
                                  setRejectOpenId(rejectOpenId === ap.id ? '' : ap.id);
                                  setRejectNote('');
                                }}
                              >
                                🗑️ Tolak / Revisi
                              </button>
                            </div>
                            {rejectOpenId === ap.id && (
                              <div style={{ background: '#FFFDF9', border: `1.5px solid ${C.terracottaBorder}`, borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <div style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>
                                  Yang mau ditolak / direvisi bagian mana?
                                </div>
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                  {['Ganti foto nyata', 'Ganti ilustrasi', 'Jangan gelap', 'Minim teks', 'Pakai foto Lora', 'Topik kurang pas'].map((chip) => (
                                    <button
                                      key={chip}
                                      type="button"
                                      onClick={() => setRejectNote(chip)}
                                      style={{
                                        padding: '5px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                                        border: `1px solid ${rejectNote === chip ? C.black : C.sandStrong}`,
                                        background: rejectNote === chip ? C.black : C.surfaceSoft,
                                        color: rejectNote === chip ? '#FFFDF9' : C.ink,
                                      }}
                                    >
                                      {chip}
                                    </button>
                                  ))}
                                </div>
                                <input
                                  value={rejectNote}
                                  onChange={(e) => setRejectNote(e.target.value)}
                                  placeholder="Catatan revisi (opsional), misal: ganti jadi foto terang / ganti ilustrasi..."
                                  style={{ ...S.input, fontSize: 12.5, padding: '8px 11px' }}
                                />
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                  <button
                                    style={{ ...S.btn('primary'), padding: '9px 14px', fontSize: 12.5 }}
                                    disabled={busyKey === `${ap.id}-reject`}
                                    onClick={() => decideApproval(ap.id, 'reject', { reject_target: 'poster', reject_reason: rejectNote })}
                                  >
                                    🎨 Tolak Posternya Saja (Revisi Visual)
                                  </button>
                                  <button
                                    style={{ ...S.btn('danger'), padding: '9px 14px', fontSize: 12.5 }}
                                    disabled={busyKey === `${ap.id}-reject`}
                                    onClick={() => decideApproval(ap.id, 'reject', { reject_target: 'content', reject_reason: rejectNote })}
                                  >
                                    ✍️ Tolak Isi Kontennya
                                  </button>
                                  <button
                                    style={{ ...S.btn('ghost'), padding: '9px 13px', fontSize: 12.5 }}
                                    disabled={busyKey === `${ap.id}-reject`}
                                    onClick={() => decideApproval(ap.id, 'reject', { reject_target: 'both', reject_reason: rejectNote })}
                                  >
                                    🗑️ Tolak Keduanya
                                  </button>
                                  <button style={{ ...S.btn('ghost'), padding: '9px 12px', fontSize: 12.5 }} onClick={() => setRejectOpenId('')}>
                                    Batal
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: STUDIO SIAP POSTING ==================== */}
        {tab === 'studio' && (
          <div className="eh-fade" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
                <div>
                  <h2 style={{ fontFamily: FONT_SERIF, fontSize: 30, fontWeight: 400, margin: 0, color: C.ink }}>
                    Studio Siap Posting ({readyStudioPacks.length})
                  </h2>
                  <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
                    Paket siap download & paste manual untuk <b>TikTok 10k</b>, <b>FB Personal Monet</b>, <b>Reddit</b>, dan <b>Threads</b>.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[
                    { id: 'ALL', label: `Semua (${studioPacks.length})` },
                    { id: 'tiktok', label: tiktokPaused ? '🎵 TikTok ⏸️' : '🎵 TikTok' },
                    { id: 'fb_personal', label: fbPaused ? '👤 FB Pro ⏸️' : '👤 FB Pro' },
                    { id: 'reddit', label: '🟠 Reddit' },
                    { id: 'threads', label: '🧵 Threads' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setStudioFilter(f.id)}
                      style={{
                        padding: '7px 13px',
                        borderRadius: 999,
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: studioFilter === f.id ? `1px solid ${C.forest}` : `1px solid ${C.sandStrong}`,
                        background: studioFilter === f.id ? C.forestSoft : C.surfaceSoft,
                        color: studioFilter === f.id ? C.forestDark : C.muted,
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {studioPacks.length === 0 ? (
                <div style={{ ...S.softCard, textAlign: 'center', padding: '32px 16px', color: C.muted, fontSize: 13.5 }}>
                  Studio sudah bersih! Setujui konsep di tab <b>💡 Approval 2-Tahap</b> — aset siap posting (Carousel, Video Suara Lora, FB Pro, Reddit, Threads) otomatis muncul di sini.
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
                      return (
                        <div key={pack.id} className="eh-card" style={{ ...S.softCard, opacity: isPosted ? 0.65 : 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                              <span style={S.pill(C.forestSoft, C.forestDark, C.forestBorder)}>{pack.platform.toUpperCase()}</span>
                              <span style={S.pill('#FFFFFF', C.muted, C.sandStrong)}>{pack.media_format}</span>
                              {isPosted && <span style={S.pill(C.terracottaSoft, C.terracotta, C.terracottaBorder)}>✓ SUDAH DIPOSTING</span>}
                            </div>
                            <button
                              style={S.btn(isPosted ? 'ghost' : 'soft')}
                              disabled={busyKey === `st-${pack.id}`}
                              onClick={() => updateStudioStatus(pack.id, isPosted ? 'ready' : 'posted')}
                            >
                              {isPosted ? '↩️ Belum Posting' : '✅ Tandai Sudah Posting'}
                            </button>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <div style={{ fontFamily: FONT_SERIF, fontSize: 25, color: C.ink }}>{pack.title}</div>
                            {pack.platform === 'reddit' && (
                              <button
                                style={{ ...S.btn('ghost'), padding: '5px 11px', fontSize: 12 }}
                                onClick={() => copyText(pack.title, 'Judul Reddit (EN)')}
                              >
                                📋 Copy Judul
                              </button>
                            )}
                          </div>

                          {isCarousel && urls.length > 0 && (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 }}>
                              {urls.map((u, idx) => (
                                <div key={idx} style={{ background: '#FFFFFF', borderRadius: 12, overflow: 'hidden', border: `1px solid ${C.sand}` }}>
                                  <a href={u} target="_blank" rel="noreferrer">
                                    <img src={u} alt={`Slide ${idx + 1}`} style={{ width: '100%', aspectRatio: '4/5', objectFit: 'cover', display: 'block' }} />
                                  </a>
                                  <div style={{ padding: '7px 10px', display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                                    <span style={{ color: C.muted, fontWeight: 700 }}>Slide {idx + 1}</span>
                                    <a href={u} download target="_blank" rel="noreferrer" style={{ color: C.forest, textDecoration: 'none', fontWeight: 800 }}>⬇️ Simpan</a>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {isVideo && urls[0] && (
                            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                              <video key={urls[0]} src={urls[0]} controls playsInline preload="metadata" style={{ width: '100%', maxWidth: 260, aspectRatio: '9/16', borderRadius: 14, border: `1px solid ${C.sand}`, background: '#111' }} />
                              <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                  <a href={urls[0]} download target="_blank" rel="noreferrer" style={{ ...S.btn('primary'), textDecoration: 'none' }}>
                                    ⬇️ Download MP4
                                  </a>
                                  <a href={urls[0]} target="_blank" rel="noreferrer" style={{ ...S.btn('ghost'), textDecoration: 'none' }}>
                                    🔊 Buka di Player
                                  </a>
                                </div>
                                {pack.extra_text && (
                                  <div style={{ background: '#FFFFFF', border: `1px solid ${C.sand}`, borderRadius: 12, padding: 12, fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
                                    {pack.extra_text}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          <div style={{ background: '#FFFFFF', border: `1px solid ${C.sand}`, borderRadius: 12, padding: 13 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                              <span style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: '0.05em' }}>TEKS / CAPTION</span>
                              <button
                                style={{ ...S.btn('ghost'), padding: '5px 11px', fontSize: 12 }}
                                onClick={() => copyText(pack.platform === 'reddit' ? `${pack.title}\n\n${pack.caption}` : pack.caption, pack.platform)}
                              >
                                📋 Copy Teks
                              </button>
                            </div>
                            <div style={{ whiteSpace: 'pre-wrap', fontSize: 13.5, lineHeight: 1.6, color: C.ink }}>{pack.caption}</div>
                          </div>

                          {!isVideo && pack.extra_text && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: C.forestSoft, border: `1px solid ${C.forestBorder}`, borderRadius: 10, padding: '9px 12px', fontSize: 12.5, color: C.forestDark }}>
                              <span>{pack.extra_text}</span>
                              {pack.platform === 'threads' && (
                                <button style={{ ...S.btn('ghost'), padding: '5px 10px', fontSize: 12 }} onClick={() => copyText(pack.extra_text, 'Reply Threads')}>
                                  📋 Copy Reply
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

        {/* ==================== TAB 3: CO-PILOT & RINGKASAN ==================== */}
        {tab === 'copilot' && (
          <div className="eh-fade" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* 4 Clean Editorial Stat Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
              <div className="eh-card" style={{ ...S.card, padding: 18, cursor: 'pointer' }} onClick={() => setTab('approval1')}>
                <div style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: '0.06em' }}>KONSEP TAHAP 1</div>
                <div style={{ fontFamily: FONT_SERIF, fontSize: 42, lineHeight: 1.1, color: C.terracotta, marginTop: 4 }}>
                  {data?.stats?.conceptPending ?? 0}
                </div>
                <div style={{ fontSize: 12, color: C.muted }}>Menunggu review ide (0 token render)</div>
              </div>
              <div className="eh-card" style={{ ...S.card, padding: 18, cursor: 'pointer' }} onClick={() => setTab('studio')}>
                <div style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: '0.06em' }}>STUDIO SIAP POSTING</div>
                <div style={{ fontFamily: FONT_SERIF, fontSize: 42, lineHeight: 1.1, color: C.forest, marginTop: 4 }}>
                  {readyStudioPacks.length}
                </div>
                <div style={{ fontSize: 12, color: C.muted }}>TikTok · FB Pro · Reddit · Threads</div>
              </div>
              <div className="eh-card" style={{ ...S.card, padding: 18, cursor: 'pointer' }} onClick={() => setTab('schedule_fb')}>
                <div style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: '0.06em' }}>JADWAL FB AKTIF</div>
                <div style={{ fontFamily: FONT_SERIF, fontSize: 42, lineHeight: 1.1, color: C.ink, marginTop: 4 }}>
                  {data?.stats?.fbScheduled ?? 0}
                </div>
                <div style={{ fontSize: 12, color: C.muted }}>{fbRunway > 0 ? `Aman ±${fbRunway} hari` : 'Mode draft aman (0 post)'}</div>
              </div>
              <div className="eh-card" style={{ ...S.card, padding: 18 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: '0.06em' }}>LOWONGAN LIVE WEB</div>
                <div style={{ fontFamily: FONT_SERIF, fontSize: 42, lineHeight: 1.1, color: C.forest, marginTop: 4 }}>
                  {(data?.stats?.openJobs || 0).toLocaleString()}
                </div>
                <div style={{ fontSize: 12, color: C.muted }}>{data?.stats?.activeReferrals ?? 0} referral aktif (via Sheets)</div>
              </div>
            </div>

            {/* Quick Actions */}
            <div style={{ ...S.card, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 14, color: C.ink }}>⚡ Aksi Cepat Studio Lora</div>
                <div style={{ fontSize: 12.5, color: C.muted }}>Semua pengajuan masuk Tahap 1 dulu dalam Bahasa Indonesia — aman & hemat token.</div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button style={S.btn('primary')} disabled={busyKey === 'generate_concepts'} onClick={() => queueCommand('generate_concepts', 'Ajukan Konsep Ringan Baru')}>
                  💡 Ajukan Konsep Baru
                </button>
                <button style={S.btn('ghost')} disabled={busyKey === 'cloud_briefing'} onClick={triggerCloudBriefing}>
                  📩 Kirim Briefing Email
                </button>
              </div>
            </div>

            {/* Conversational Co-Pilot Chat */}
            <div style={{ ...S.card, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h2 style={{ fontFamily: FONT_SERIF, fontSize: 28, fontWeight: 400, margin: 0, color: C.ink }}>Obrolan Co-Pilot 24/7</h2>
                  <div style={{ fontSize: 12.5, color: C.muted }}>Diskusi ide konten ringan bareng Lora, cek data FB, atau minta poles sudut cerita.</div>
                </div>
                {(data?.chatMessages?.length || 0) > 0 && (
                  <button onClick={clearChat} style={{ ...S.btn('ghost'), padding: '6px 12px', fontSize: 12 }}>
                    Bersihkan Chat
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                {QUICK_PROMPTS.map((qp, i) => (
                  <button
                    key={i}
                    onClick={() => sendChat(qp)}
                    disabled={chatSending}
                    style={{
                      background: C.surfaceSoft,
                      border: `1px solid ${C.sandStrong}`,
                      color: C.forestDark,
                      borderRadius: 999,
                      padding: '7px 13px',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {qp}
                  </button>
                ))}
              </div>

              <div
                style={{
                  minHeight: 220,
                  maxHeight: 400,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  padding: '12px',
                  background: C.surfaceSoft,
                  border: `1px solid ${C.sand}`,
                  borderRadius: 14,
                }}
              >
                {(data?.chatMessages || []).length === 0 && (
                  <div style={{ color: C.muted, fontSize: 13.5, padding: '28px 12px', textAlign: 'center' }}>
                    Halo! Pilih topik cepat di atas atau langsung ngobrol di bawah 👇
                  </div>
                )}
                {(data?.chatMessages || []).map((m) => (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                      maxWidth: '86%',
                      background: m.role === 'user' ? C.forest : '#FFFFFF',
                      border: m.role === 'user' ? `1px solid ${C.forest}` : `1px solid ${C.sand}`,
                      color: m.role === 'user' ? '#FFFDF9' : C.ink,
                      borderRadius: 14,
                      padding: '11px 15px',
                      fontSize: 13.5,
                      lineHeight: 1.6,
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {m.content}
                  </div>
                ))}
                {chatSending && (
                  <div style={{ alignSelf: 'flex-start', color: C.muted, fontSize: 12.5, padding: '4px 8px' }}>
                    Co-Pilot sedang mengetik...
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={(e) => { e.preventDefault(); sendChat(); }} style={{ display: 'flex', gap: 8 }}>
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Tanya ide konten ringan, performa FB, atau minta poles skrip..."
                  style={S.input}
                  disabled={chatSending}
                />
                <button type="submit" style={{ ...S.btn('primary'), whiteSpace: 'nowrap' }} disabled={chatSending}>
                  Kirim →
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: SCHEDULE FB (KHUSUS JADWAL SAJA) ==================== */}
        {tab === 'schedule_fb' && (
          <div className="eh-fade" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ fontFamily: FONT_SERIF, fontSize: 28, fontWeight: 400, margin: 0, color: C.ink }}>
                  Schedule FB Page {fbPaused ? '(Dijeda ⏸️)' : `(${data?.fb?.scheduledCount || 0})`}
                </h2>
                <span style={S.pill(fbPaused ? C.amberSoft : (fbRunway > 0 ? C.forestSoft : C.amberSoft), fbPaused ? C.amberText : (fbRunway > 0 ? C.forestDark : C.amberText))}>
                  {fbPaused ? '⏸️ Dijeda Sementara' : (fbRunway > 0 ? `Aman sampai ${data?.fb?.furthestWib}` : 'Kosong (Mode Draft)')}
                </span>
              </div>
              {fbPaused && (
                <div style={{ ...S.softCard, marginBottom: 12, background: C.amberSoft, color: C.amberText, fontSize: 13 }}>
                  ⏸️ Otomasi Facebook sedang dijeda di Studio & akses FB di n8n sudah dihapus. Tidak ada panggilan ke Facebook Graph API sampai diaktifkan lagi.
                </div>
              )}
              {data?.fb?.error && <div style={{ color: C.danger, fontSize: 12.5, marginBottom: 8 }}>FB API: {data.fb.error}</div>}
              {(data?.fb?.scheduled || []).length === 0 ? (
                <div style={{ color: C.muted, fontSize: 13.5 }}>Belum ada post terjadwal di Facebook Page.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {data.fb.scheduled.map((s) => (
                    <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 12px', background: C.surfaceSoft, borderRadius: 10, border: `1px solid ${C.sand}`, fontSize: 13 }}>
                      <span style={{ color: C.forest, fontWeight: 800, whiteSpace: 'nowrap' }}>{s.scheduledWib}</span>
                      <span style={{ color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.preview || '(Postingan terjadwal)'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 5: REPORT FB PAGE ==================== */}
        {tab === 'report_fb' && (
          <div className="eh-fade" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ fontFamily: FONT_SERIF, fontSize: 28, fontWeight: 400, margin: 0, color: C.ink }}>
                  Report FB Page ({data?.fb?.pageName || 'Evalora'}) {fbPaused ? '⏸️' : ''}
                </h2>
                {fbPaused ? (
                  <span style={S.pill(C.amberSoft, C.amberText)}>⏸️ Dijeda Sementara</span>
                ) : data?.fb?.followersCount > 0 && (
                  <span style={S.pill(C.forestSoft, C.forestDark, C.forestBorder)}>👥 {data.fb.followersCount} Followers</span>
                )}
              </div>
              {fbPaused ? (
                <div style={{ ...S.softCard, background: C.amberSoft, color: C.amberText, fontSize: 13.5 }}>
                  ⏸️ Penarikan data & laporan Facebook Page sedang dijeda sesuai permintaan.
                </div>
              ) : (data?.fb?.recentPosts || []).length === 0 ? (
                <div style={{ color: C.muted, fontSize: 13.5 }}>Belum ada postingan terbaca.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  {(data?.fb?.recentPosts || []).map((p) => (
                    <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', background: C.surfaceSoft, border: `1px solid ${C.sand}`, borderRadius: 12, padding: 11 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 200 }}>
                        {p.picture && <img src={p.picture} alt="" style={{ width: 52, height: 42, objectFit: 'cover', borderRadius: 8 }} />}
                        <div>
                          <div style={{ fontSize: 11.5, color: C.muted }}>{p.createdWib}</div>
                          <a href={p.permalink} target="_blank" rel="noreferrer" style={{ color: C.ink, fontSize: 13.5, fontWeight: 700, textDecoration: 'none' }}>
                            {p.preview} ↗
                          </a>
                        </div>
                      </div>
                      <span style={{ color: C.forest, fontSize: 12.5, fontWeight: 800 }}>↗️ {p.shares} shares</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Optional Breaking News Radar */}
            {(data?.breakingNews || []).length > 0 && (
              <div style={S.card}>
                <h2 style={{ fontFamily: FONT_SERIF, fontSize: 26, fontWeight: 400, margin: '0 0 6px', color: C.ink }}>Berita AI 24 Jam Terakhir (Opsional)</h2>
                <p style={{ margin: '0 0 12px', fontSize: 12.5, color: C.muted }}>Hanya pakai kalau ada berita yang beneran ngaruh ke skill/pekerjaan audiens.</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  {(data?.breakingNews || []).map((b, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', background: C.surfaceSoft, border: `1px solid ${C.sand}`, borderRadius: 12, padding: 12 }}>
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <div style={{ fontSize: 11, color: C.terracotta, fontWeight: 800 }}>{b.source}</div>
                        <a href={b.url} target="_blank" rel="noreferrer" style={{ color: C.ink, fontSize: 13.5, fontWeight: 700, textDecoration: 'none' }}>{b.title} ↗</a>
                      </div>
                      <button style={S.btn('ghost')} disabled={busyKey === `brk-${i}`} onClick={() => publishBreakingCloud(b, i)}>
                        {busyKey === `brk-${i}` ? 'Menerbitkan...' : '🚀 Terbit Instan'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
        </div>
      </div>
    </div>
  );
}
