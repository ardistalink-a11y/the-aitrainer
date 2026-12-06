'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

const C = {
  paper: '#F6F1E7',
  surface: '#FFFDF9',
  surfaceSoft: '#FBF8F1',
  sand: '#E8DFD1',
  sandStrong: '#D6C9B6',
  black: '#0D0D0D',
  forest: '#0F6B48',
  forestDark: '#0A5236',
  forestSoft: '#E6F3EC',
  forestBorder: '#B7DFC8',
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

const QUICK_COMMANDS = [
  { label: '🩺 Cek Kesehatan Laptop & n8n', prompt: 'Cek kesehatan laptop, status n8n, antrean konten, dan semua 8 API sekarang.' },
  { label: '⚡ Generate Stok 1 Hari', prompt: 'Tolong jalankan generate stok konten 1 hari untuk semua platform.' },
  { label: '📁 Lihat Skrip Media Studio', prompt: 'Lihat daftar file di folder scripts/media-studio dan jelaskan singkat fungsinya.' },
  { label: '🎬 Cek Format Video TikTok', prompt: 'Cek isi awal scripts/media-studio/render-motion-video.mjs untuk memastikan format Full-Video + Sketsa sudah aktif.' },
];

function renderFormattedText(text = '') {
  const lines = String(text || '').split('\n');
  return lines.map((line, idx) => {
    const parts = line.split(/(\*\*.*?\*\*|`[^`]+`)/g);
    return (
      <div key={idx} style={{ minHeight: line.trim() ? undefined : 8, lineHeight: 1.55 }}>
        {parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={pIdx} style={{ fontWeight: 800 }}>{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code
                key={pIdx}
                style={{
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  fontSize: '0.9em',
                  background: 'rgba(13,13,13,0.08)',
                  padding: '1px 5px',
                  borderRadius: 5,
                }}
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return <span key={pIdx}>{part}</span>;
        })}
      </div>
    );
  });
}

export default function RemoteAntigravityPanel({ view = 'remote_chat', onSelectTab, onNotify }) {
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [messages, setMessages] = useState([]);
  const [laptop, setLaptop] = useState({ online: false });
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [inputText, setInputText] = useState('');
  const scrollRef = useRef(null);
  const prevMsgCountRef = useRef(0);

  const loadRemote = useCallback(async (sessId = selectedSessionId, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qs = sessId ? `?sessionId=${encodeURIComponent(sessId)}` : '';
      const res = await fetch(`/api/admin/remote${qs}`, { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.ok) {
        setSessions(json.sessions || []);
        setActiveSession(json.activeSession || null);
        if (!sessId && json.activeSession?.id) setSelectedSessionId(json.activeSession.id);
        setMessages(json.messages || []);
        setLaptop(json.laptop || { online: false });
      }
    } catch {}
    if (!silent) setLoading(false);
  }, [selectedSessionId]);

  useEffect(() => {
    loadRemote(selectedSessionId, false);
    const id = setInterval(() => loadRemote(selectedSessionId, true), 2500);
    return () => clearInterval(id);
  }, [loadRemote, selectedSessionId]);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  const sendMessage = async (textOverride) => {
    const text = String(textOverride !== undefined ? textOverride : inputText).trim();
    if (!text || !activeSession?.id || sending) return;
    setSending(true);
    if (textOverride === undefined) setInputText('');
    try {
      const res = await fetch('/api/admin/remote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_message',
          sessionId: activeSession.id,
          content: text,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal mengirim pesan');
      await loadRemote(activeSession.id, true);
    } catch (err) {
      onNotify?.(`Gagal kirim: ${err.message}`);
    } finally {
      setSending(false);
    }
  };

  const handleUpdateSession = async (patch) => {
    if (!activeSession?.id) return;
    try {
      const res = await fetch('/api/admin/remote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_session', sessionId: activeSession.id, ...patch }),
      });
      const json = await res.json();
      if (res.ok && json.session) {
        setActiveSession(json.session);
        onNotify?.(
          patch.mode
            ? `Mode diubah ke ${patch.mode === 'readonly' ? '🔒 Read-Only' : '⚡ Full Tools'}`
            : `Workspace diubah ke ${patch.workspace}`
        );
      }
    } catch {}
  };

  const handleNewSession = async () => {
    setBusyId('new-session');
    try {
      const res = await fetch('/api/admin/remote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'new_session',
          workspace: activeSession?.workspace || 'EvaloraHub-Social-Automation',
          mode: activeSession?.mode || 'full',
        }),
      });
      const json = await res.json();
      if (res.ok && json.session) {
        setSelectedSessionId(json.session.id);
        await loadRemote(json.session.id, false);
        onSelectTab?.('remote_chat');
        onNotify?.('Sesi Remote baru dibuat!');
      }
    } finally {
      setBusyId('');
    }
  };

  const handleDeleteSession = async (id) => {
    setBusyId(`del-${id}`);
    try {
      await fetch('/api/admin/remote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_session', sessionId: id }),
      });
      const nextId = selectedSessionId === id ? '' : selectedSessionId;
      setSelectedSessionId(nextId);
      await loadRemote(nextId, false);
      onNotify?.('Sesi dihapus');
    } finally {
      setBusyId('');
    }
  };

  const handleApproval = async (messageId, decision) => {
    setBusyId(`perm-${messageId}`);
    try {
      const res = await fetch('/api/admin/remote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resolve_approval', messageId, decision }),
      });
      if (res.ok) {
        onNotify?.(decision === 'approve' ? '✓ Diizinkan! Laptop sedang mengeksekusi...' : '✕ Perintah dibatalkan.');
        await loadRemote(activeSession?.id, true);
      }
    } finally {
      setBusyId('');
    }
  };

  const isRunning = activeSession?.status === 'running' || messages.some((m) => ['queued', 'processing'].includes(m.status));

  // ==================== VIEW B: SESI & STATUS LAPTOP ====================
  if (view === 'remote_sessions') {
    return (
      <div className="eh-fade" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.sand}`,
            borderRadius: 18,
            padding: 18,
            boxShadow: '0 6px 24px rgba(24,32,29,0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>🖥️ Status Laptop Host (Remote Antigravity)</div>
              <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
                {laptop?.hostname || 'Laptop'} · {laptop?.agent_engine || 'Antigravity Bridge'}
              </div>
            </div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 12px',
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 800,
                background: laptop?.online ? C.forestSoft : C.dangerSoft,
                color: laptop?.online ? C.forestDark : C.danger,
                border: `1px solid ${laptop?.online ? C.forestBorder : C.dangerBorder}`,
              }}
            >
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: laptop?.online ? C.forest : C.danger }} />
              {laptop?.online ? `ONLINE (${laptop.ageSec}d lalu)` : 'OFFLINE'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
            <div style={{ background: C.paper, border: `1px solid ${C.sand}`, borderRadius: 13, padding: 12 }}>
              <div style={{ fontSize: 11, color: C.muted }}>CPU Laptop</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, marginTop: 2 }}>{laptop?.cpu_pct ?? '-'}%</div>
            </div>
            <div style={{ background: C.paper, border: `1px solid ${C.sand}`, borderRadius: 13, padding: 12 }}>
              <div style={{ fontSize: 11, color: C.muted }}>RAM Terpakai</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.ink, marginTop: 2 }}>
                {laptop?.ram_used_gb ?? '-'} / {laptop?.ram_total_gb ?? '-'} GB
              </div>
            </div>
            <div style={{ background: C.paper, border: `1px solid ${C.sand}`, borderRadius: 13, padding: 12 }}>
              <div style={{ fontSize: 11, color: C.muted }}>n8n Lokal (:5678)</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: laptop?.n8n_ok ? C.forest : C.danger, marginTop: 4 }}>
                {laptop?.n8n_ok ? '✓ HTTP 200 OK' : '✕ Tidak aktif'}
              </div>
            </div>
            <div style={{ background: C.paper, border: `1px solid ${C.sand}`, borderRadius: 13, padding: 12 }}>
              <div style={{ fontSize: 11, color: C.muted }}>Bridge Status</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: laptop?.online ? C.forest : C.muted, marginTop: 4 }}>
                {laptop?.online ? '✓ Siap 24/7' : 'Menunggu...'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
            <button
              onClick={() => loadRemote(selectedSessionId, false)}
              style={{
                padding: '9px 15px',
                borderRadius: 11,
                background: C.black,
                color: '#FFFDF9',
                border: `1px solid ${C.black}`,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              📡 Refresh Heartbeat
            </button>
            <button
              onClick={handleNewSession}
              disabled={busyId === 'new-session'}
              style={{
                padding: '9px 15px',
                borderRadius: 11,
                background: C.forest,
                color: '#FFFDF9',
                border: `1px solid ${C.forest}`,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              + Mulai Sesi Chat Baru
            </button>
          </div>
        </div>

        {/* Session History */}
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.sand}`,
            borderRadius: 18,
            padding: 18,
            boxShadow: '0 6px 24px rgba(24,32,29,0.04)',
          }}
        >
          <div style={{ fontSize: 14.5, fontWeight: 800, color: C.ink, marginBottom: 12 }}>
            Riwayat Sesi Remote ({sessions.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sessions.map((s) => {
              const isAct = s.id === activeSession?.id;
              return (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '11px 13px',
                    borderRadius: 13,
                    background: isAct ? C.forestSoft : C.surfaceSoft,
                    border: `1px solid ${isAct ? C.forestBorder : C.sand}`,
                  }}
                >
                  <button
                    onClick={() => {
                      setSelectedSessionId(s.id);
                      onSelectTab?.('remote_chat');
                    }}
                    style={{
                      flex: 1,
                      textAlign: 'left',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink }}>{s.title}</div>
                    <div style={{ fontSize: 11.5, color: C.muted, marginTop: 2 }}>
                      📁 {s.workspace} · {s.mode === 'readonly' ? '🔒 Read-Only' : '⚡ Full Tools'} · {s.status}
                    </div>
                  </button>
                  {sessions.length > 1 && (
                    <button
                      onClick={() => handleDeleteSession(s.id)}
                      disabled={busyId === `del-${s.id}`}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 9,
                        background: C.dangerSoft,
                        color: C.danger,
                        border: `1px solid ${C.dangerBorder}`,
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Hapus
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== VIEW A: CHAT & PERINTAH REMOTE ANTIGRAVITY ====================
  return (
    <div
      className="eh-fade"
      style={{
        background: C.surface,
        border: `1px solid ${C.sand}`,
        borderRadius: 18,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        height: 'calc(100vh - 140px)',
        minHeight: 520,
        boxShadow: '0 8px 28px rgba(24,32,29,0.05)',
      }}
    >
      {/* Official Antigravity Desktop Direct Remote Banner */}
      <div
        style={{
          padding: '12px 14px',
          background: C.forestSoft,
          borderBottom: `1px solid ${C.forestBorder}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: C.forestDark }}>
            🌐 Hubungkan Langsung ke Sesi Antigravity Desktop di Laptop (Resmi)
          </div>
          <div style={{ fontSize: 11.5, color: C.muted, marginTop: 2 }}>
            Pastikan di Antigravity Laptop aktif: <b>Settings → Application → Enable Remote Control</b>, lalu tap tombol kanan untuk langsung masuk ke chat yang sama.
          </div>
        </div>
        <a
          href="https://antigravity.google.com"
          target="_blank"
          rel="noreferrer"
          style={{
            padding: '9px 14px',
            borderRadius: 11,
            background: C.forest,
            color: '#FFFDF9',
            fontSize: 12.5,
            fontWeight: 800,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 12px rgba(15,107,72,0.22)',
          }}
        >
          🚀 Buka Antigravity Laptop ↗
        </a>
      </div>

      {/* Top Control Strip: Workspace + Mode + New Session */}
      <div
        style={{
          padding: '11px 14px',
          background: C.surfaceSoft,
          borderBottom: `1px solid ${C.sand}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 800,
              background: laptop?.online ? C.forestSoft : C.dangerSoft,
              color: laptop?.online ? C.forestDark : C.danger,
              border: `1px solid ${laptop?.online ? C.forestBorder : C.dangerBorder}`,
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: laptop?.online ? C.forest : C.danger }} />
            {laptop?.online ? 'Laptop Online' : 'Laptop Offline'}
          </span>

          <select
            value={activeSession?.workspace || 'EvaloraHub-Social-Automation'}
            onChange={(e) => handleUpdateSession({ workspace: e.target.value })}
            style={{
              background: '#FFFFFF',
              border: `1px solid ${C.sandStrong}`,
              borderRadius: 10,
              padding: '5px 10px',
              fontSize: 12,
              fontWeight: 700,
              color: C.ink,
              cursor: 'pointer',
            }}
          >
            <option value="EvaloraHub-Social-Automation">📁 EvaloraHub-Social-Automation</option>
            <option value="the-aitrainer">📁 the-aitrainer (Website &amp; /admin)</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <button
            onClick={() => handleUpdateSession({ mode: activeSession?.mode === 'readonly' ? 'full' : 'readonly' })}
            style={{
              padding: '5px 11px',
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: 800,
              cursor: 'pointer',
              background: activeSession?.mode === 'readonly' ? C.amberSoft : C.forestSoft,
              color: activeSession?.mode === 'readonly' ? C.amberText : C.forestDark,
              border: `1px solid ${activeSession?.mode === 'readonly' ? C.amberBorder : C.forestBorder}`,
            }}
            title="Klik untuk ganti antara Full Tools (dengan izin tombol) vs Read-Only"
          >
            {activeSession?.mode === 'readonly' ? '🔒 Read-Only' : '⚡ Full Tools'}
          </button>
          <button
            onClick={handleNewSession}
            disabled={busyId === 'new-session'}
            style={{
              padding: '5px 10px',
              borderRadius: 10,
              fontSize: 11.5,
              fontWeight: 700,
              background: '#FFFFFF',
              color: C.ink,
              border: `1px solid ${C.sandStrong}`,
              cursor: 'pointer',
            }}
          >
            + Baru
          </button>
        </div>
      </div>

      {/* Chat Stream */}
      <div
        ref={scrollRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          background: C.paper,
        }}
      >
        {loading && messages.length === 0 ? (
          <div style={{ textAlign: 'center', fontSize: 13, color: C.muted, padding: 24 }}>
            Menghubungkan ke Remote Antigravity Bridge...
          </div>
        ) : messages.length === 0 ? (
          <div
            style={{
              background: C.surface,
              border: `1px solid ${C.sand}`,
              borderRadius: 16,
              padding: 16,
              maxWidth: 520,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 800, color: C.forest, marginBottom: 6 }}>
              🤖 Antigravity Remote AI · Siap di Laptop
            </div>
            <div style={{ fontSize: 13.5, color: C.ink, lineHeight: 1.55 }}>
              Halo! Sekarang kamu bisa langsung menyuruh saya dari HP: cek kesehatan n8n &amp; 8-API, baca kode, generate stok konten, atau jalankan perintah di laptop.
              Setiap perintah yang mengubah file/eksekusi skrip akan selalu minta konfirmasi tombol <b>✓ Izinkan / ✕ Tolak</b> dulu!
            </div>
          </div>
        ) : (
          messages.map((m) => {
            if (m.role === 'user') {
              return (
                <div key={m.id} style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <div
                    style={{
                      background: C.black,
                      color: '#FFFDF9',
                      borderRadius: '18px 18px 4px 18px',
                      padding: '10px 14px',
                      maxWidth: '84%',
                      fontSize: 13.5,
                      lineHeight: 1.5,
                      boxShadow: '0 4px 12px rgba(13,13,13,0.12)',
                    }}
                  >
                    {m.content}
                    {m.status === 'queued' && (
                      <div style={{ fontSize: 10.5, opacity: 0.7, marginTop: 4 }}>⏳ Mengirim ke laptop...</div>
                    )}
                  </div>
                </div>
              );
            }

            if (m.role === 'approval') {
              const isPending = m.status === 'pending_approval';
              const decision = m.meta?.decision || m.status;
              return (
                <div key={m.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 9,
                      background: C.forest,
                      color: '#FFFDF9',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 12,
                      fontWeight: 900,
                      flexShrink: 0,
                    }}
                  >
                    🔐
                  </div>
                  <div
                    style={{
                      background: C.surface,
                      border: `2px solid ${isPending ? C.forest : C.sand}`,
                      borderRadius: 16,
                      padding: 13,
                      maxWidth: '88%',
                      width: 460,
                      boxShadow: '0 6px 18px rgba(15,107,72,0.08)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: C.forest, letterSpacing: '0.04em' }}>
                        IZIN EKSEKUSI DI LAPTOP
                      </span>
                      <span style={{ fontSize: 11, color: C.muted }}>{m.meta?.tool || 'tool'}</span>
                    </div>
                    <div style={{ fontSize: 13, color: C.ink, marginBottom: 8 }}>{m.content}</div>
                    <div
                      style={{
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontSize: 11.5,
                        background: C.paper,
                        border: `1px solid ${C.sand}`,
                        borderRadius: 10,
                        padding: '8px 10px',
                        color: C.ink,
                        wordBreak: 'break-word',
                        marginBottom: 10,
                      }}
                    >
                      {m.meta?.preview || JSON.stringify(m.meta?.args || {})}
                    </div>

                    {isPending ? (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          onClick={() => handleApproval(m.id, 'approve')}
                          disabled={busyId === `perm-${m.id}`}
                          style={{
                            flex: 1,
                            padding: '8px 12px',
                            borderRadius: 10,
                            background: C.forest,
                            color: '#FFFDF9',
                            border: 'none',
                            fontSize: 12.5,
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          ✓ Izinkan Jalankan
                        </button>
                        <button
                          onClick={() => handleApproval(m.id, 'deny')}
                          disabled={busyId === `perm-${m.id}`}
                          style={{
                            padding: '8px 14px',
                            borderRadius: 10,
                            background: C.dangerSoft,
                            color: C.danger,
                            border: `1px solid ${C.dangerBorder}`,
                            fontSize: 12.5,
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          ✕ Tolak
                        </button>
                      </div>
                    ) : (
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 800,
                          color: decision === 'denied' ? C.danger : C.forestDark,
                        }}
                      >
                        {decision === 'denied'
                          ? '✕ Dibatalkan dari HP'
                          : m.status === 'processing' || m.status === 'approved'
                            ? '⏳ Sedang dijalankan di laptop...'
                            : '✓ Sudah diizinkan & selesai dieksekusi'}
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            // Assistant message
            const toolsUsed = Array.isArray(m.meta?.tools_used) ? m.meta.tools_used : [];
            return (
              <div key={m.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    background: C.black,
                    color: '#FFFDF9',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 11,
                    fontWeight: 900,
                    flexShrink: 0,
                  }}
                >
                  AG
                </div>
                <div
                  style={{
                    background: C.surface,
                    border: `1px solid ${m.status === 'error' ? C.dangerBorder : C.sand}`,
                    borderRadius: '4px 18px 18px 18px',
                    padding: '11px 14px',
                    maxWidth: '86%',
                    fontSize: 13.5,
                    color: C.ink,
                    boxShadow: '0 4px 12px rgba(24,32,29,0.04)',
                  }}
                >
                  {toolsUsed.length > 0 && (
                    <div style={{ fontSize: 10.5, fontWeight: 800, color: C.forest, marginBottom: 6 }}>
                      ✓ Tool: {toolsUsed.join(' · ')}
                    </div>
                  )}
                  {renderFormattedText(m.content)}
                </div>
              </div>
            );
          })
        )}

        {isRunning && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: C.forestDark, fontWeight: 700, paddingLeft: 38 }}>
            <span>⚙️ Laptop sedang memproses perintah kamu...</span>
          </div>
        )}
      </div>

      {/* Quick Chips + Input Bar */}
      <div style={{ padding: '10px 12px', background: C.surface, borderTop: `1px solid ${C.sand}` }}>
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 8 }}>
          {QUICK_COMMANDS.map((q) => (
            <button
              key={q.label}
              onClick={() => sendMessage(q.prompt)}
              disabled={sending}
              style={{
                padding: '5px 11px',
                borderRadius: 999,
                background: C.paper,
                border: `1px solid ${C.sandStrong}`,
                color: C.ink,
                fontSize: 11.5,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              {q.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          style={{ display: 'flex', gap: 8 }}
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              laptop?.online
                ? 'Ketik perintah untuk Antigravity di laptop...'
                : 'Laptop sedang offline (pesan akan masuk antrean)...'
            }
            style={{
              flex: 1,
              background: C.paper,
              border: `1px solid ${C.sandStrong}`,
              borderRadius: 12,
              padding: '10px 13px',
              fontSize: 13.5,
              color: C.ink,
              outline: 'none',
            }}
          />
          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            style={{
              padding: '10px 16px',
              borderRadius: 12,
              background: C.black,
              color: '#FFFDF9',
              border: 'none',
              fontSize: 13,
              fontWeight: 800,
              cursor: sending || !inputText.trim() ? 'not-allowed' : 'pointer',
              opacity: sending || !inputText.trim() ? 0.55 : 1,
            }}
          >
            {sending ? '...' : 'Kirim ↑'}
          </button>
        </form>
      </div>
    </div>
  );
}
