'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

const PAGE = 24;
const KEY = 'digestai.marks';
const FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const REGION_NAMES =
  typeof Intl !== 'undefined' && Intl.DisplayNames
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

const MARKS = {
  none: 'Not applied',
  applied: 'Applied',
  process: 'In process',
};

// Role dicocokkan dari kata kunci di judul / tipe tugas (selaras dengan notify-new-projects.mjs)
const ROLES = {
  Transcription: ['transcri'],
  'Translation & Localization': ['translat', 'locali', 'linguist'],
  'Annotation & Labeling': ['annotat', 'label'],
  'Evaluation & Rating': ['evaluat', 'rater', 'rating'],
  'Quality Control': ['quality', 'qc', 'review'],
  'AI Trainer': ['trainer', 'ai train'],
  'Coding & Engineering': ['coding', 'developer', 'engineer', 'software', 'programm'],
  'Domain Expert': ['expert', 'finance', 'legal', 'medical', 'math', 'physics', 'chemistry', 'biology'],
  'Operations & Coordination': ['coordinator', 'operations', 'manager'],
};

function countryLabel(code) {
  try {
    return REGION_NAMES?.of(code) || code;
  } catch {
    return code;
  }
}

function formatLocation(value) {
  if (!value) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  if (/\b(?:world\s*wide|global|anywhere|all\s+countries)\b/i.test(raw)) {
    return /\bremote\b/i.test(raw) ? 'Worldwide (Remote)' : 'Worldwide';
  }
  const seen = new Set();
  const parts = [];
  for (const piece of raw.split(/\s*\/\s*|\s*;\s*|\s*\|\s*|\s*•\s*|\s*[\r\n]+\s*/)) {
    const cleanPart = piece.trim().replace(/,+$/, '');
    if (!cleanPart) continue;
    const key = cleanPart.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(cleanPart);
  }
  if (!parts.length) return '';
  if (parts.length > 5) {
    return `${parts.slice(0, 4).join(' / ')} +${parts.length - 4} more`;
  }
  return parts.join(' / ');
}

function formatPay(value) {
  if (!value) return '';
  const text = String(value).trim();
  if (!text) return '';
  if (/^\s*(?:USD|\$)?\s*0\.0[01]\b/i.test(text)) return '';
  return text
    .replace(/\bUSD\s*\$/gi, '$')
    .replace(/\s*-to-\s*/gi, '–')
    .replace(/\s*(?:per|\/)\s*(?:hour|hr)\b/gi, ' / hr')
    .trim();
}

function formatWorkMode(mode) {
  if (!mode) return '';
  const clean = String(mode).trim().toLowerCase();
  if (!clean || clean === 'unspecified') return '';
  if (clean === 'remote') return 'Remote';
  if (clean === 'hybrid') return 'Hybrid';
  if (clean === 'onsite' || clean === 'on-site') return 'On-site';
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

function pageList(cur, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const s = new Set([1, total, cur - 1, cur, cur + 1]);
  if (cur <= 3) [2, 3, 4].forEach((n) => s.add(n));
  if (cur >= total - 2) [total - 1, total - 2, total - 3].forEach((n) => s.add(n));
  const arr = [...s].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out = [];
  arr.forEach((n, i) => {
    if (i && n - arr[i - 1] > 1) out.push('gap' + i);
    out.push(n);
  });
  return out;
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.95H1.3v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.3a7.18 7.18 0 0 1 0-4.6V6.61H1.3a12 12 0 0 0 0 10.78l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.3 6.61l4 3.09c.94-2.84 3.58-4.95 6.7-4.95Z"
      />
    </svg>
  );
}

export default function ProjectList() {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [country, setCountry] = useState('all');
  const [countries, setCountries] = useState([]);
  const [platform, setPlatform] = useState('');
  const [platforms, setPlatforms] = useState([]);
  const [role, setRole] = useState('');
  const [mine, setMine] = useState('all');
  const [showClosed, setShowClosed] = useState(false);
  const [page, setPage] = useState(1);
  const [marks, setMarks] = useState({});
  const [ready, setReady] = useState(false);
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');

  // Email alert preferences
  const [showAlerts, setShowAlerts] = useState(false);
  const [alertLoading, setAlertLoading] = useState(false);
  const [alertSaving, setAlertSaving] = useState(false);
  const [alertEnabled, setAlertEnabled] = useState(false);
  const [alertCountry, setAlertCountry] = useState('all');
  const [alertRole, setAlertRole] = useState('');
  const [alertPlatform, setAlertPlatform] = useState('');
  const [alertMsg, setAlertMsg] = useState('');

  const marksRef = useRef({});
  const reqId = useRef(0);
  const userId = user?.id ?? null;
  const totalPages = Math.max(1, Math.ceil(count / PAGE));

  const sortedCountries = useMemo(() => {
    return countries
      .map((code) => ({ code, label: countryLabel(code) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [countries]);

  const hasActiveFilters = Boolean(
    q.trim() || role || platform || country !== 'all' || mine !== 'all' || showClosed
  );

  // Load filter options (platforms + countries) using fast views with safe fallback
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      const [platRes, countryRes] = await Promise.all([
        supabase.from('platform_list').select('platform').order('platform'),
        supabase.from('available_countries').select('code'),
      ]);

      if (!cancelled && !platRes.error && platRes.data) {
        setPlatforms(
          platRes.data
            .map((r) => r.platform)
            .filter((p) => p && !/^Contoh Platform/i.test(p))
        );
      }

      if (!countryRes.error && countryRes.data) {
        if (!cancelled) {
          setCountries(countryRes.data.map((r) => r.code).filter(Boolean));
        }
        return;
      }

      // Fallback jika view available_countries belum dijalankan di Supabase
      const codes = new Set();
      for (let offset = 0; ; offset += 1000) {
        const { data, error: err } = await supabase
          .from('projects')
          .select('country_codes')
          .eq('status', 'open')
          .range(offset, offset + 999);
        if (err || !data) break;
        data.forEach((row) => (row.country_codes || []).forEach((code) => codes.add(code)));
        if (data.length < 1000) break;
      }
      if (!cancelled) setCountries([...codes]);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Login session & URL param handling (?alerts=1 or OAuth errors)
  useEffect(() => {
    if (!supabase) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('alerts') === '1') {
      setShowAlerts(true);
    }
    const oauthErr = params.get('error_description') || params.get('error');
    if (oauthErr) {
      setShowAuth(true);
      setAuthMsg(decodeURIComponent(oauthErr.replace(/\+/g, ' ')));
    }

    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setAuthChecked(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (event === 'SIGNED_IN') {
        setShowAuth(false);
        setAuthMsg('');
        // Clean OAuth code/hash from URL bar
        if (window.location.search.includes('code=') || window.location.hash.includes('access_token=')) {
          const cleanUrl = window.location.pathname + (params.get('alerts') === '1' ? '?alerts=1' : '');
          window.history.replaceState({}, '', cleanUrl);
        }
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Load saved email alert preference for logged-in user
  useEffect(() => {
    if (!authChecked || !supabase || !userId) {
      setAlertEnabled(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setAlertLoading(true);
      const { data, error: err } = await supabase
        .from('email_alerts')
        .select('enabled, country_code, role, platform')
        .eq('user_id', userId)
        .maybeSingle();
      if (cancelled) return;
      setAlertLoading(false);
      if (!err && data) {
        setAlertEnabled(Boolean(data.enabled));
        setAlertCountry(data.country_code || 'all');
        setAlertRole(data.role || '');
        setAlertPlatform(data.platform || '');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authChecked, userId]);

  // Load application marks: from the account if signed in, else from this browser
  useEffect(() => {
    if (!authChecked || !supabase) return;
    let cancelled = false;
    (async () => {
      setReady(false);
      let local = {};
      try {
        local = JSON.parse(localStorage.getItem(KEY) || '{}');
      } catch {}
      let map = local;
      if (userId) {
        const entries = Object.entries(local);
        if (entries.length) {
          const up = await supabase.from('user_marks').upsert(
            entries.map(([project_id, mark]) => ({ user_id: userId, project_id, mark })),
            { onConflict: 'user_id,project_id' }
          );
          if (!up.error) {
            try {
              localStorage.removeItem(KEY);
            } catch {}
          }
        }
        const { data } = await supabase.from('user_marks').select('project_id, mark');
        map = {};
        (data || []).forEach((r) => {
          map[r.project_id] = r.mark;
        });
      }
      if (cancelled) return;
      marksRef.current = map;
      setMarks(map);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [authChecked, userId]);

  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim().replace(/[,()%*]/g, ' ').trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  async function run() {
    if (!supabase) return;
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    const offset = (page - 1) * PAGE;

    let qy = supabase
      .from('projects')
      .select('*', { count: 'exact' })
      .order('last_seen', { ascending: false })
      .order('id')
      .range(offset, offset + PAGE - 1);

    if (!showClosed) qy = qy.eq('status', 'open');
    if (platform) qy = qy.eq('platform', platform);
    if (country === 'worldwide') qy = qy.eq('indonesia_status', 'worldwide');
    else if (country !== 'all') qy = qy.or(`country_codes.cs.{${country}},indonesia_status.eq.worldwide`);

    if (role) {
      const kws = ROLES[role] || [];
      qy = qy.or(
        kws.flatMap((k) => [`project_name.ilike.%${k}%`, `task_type.ilike.%${k}%`]).join(',')
      );
    }
    if (term) {
      qy = qy.or(
        `project_name.ilike.%${term}%,task_type.ilike.%${term}%,language.ilike.%${term}%,platform.ilike.%${term}%`
      );
    }

    if (mine !== 'all') {
      const ids = Object.keys(marksRef.current);
      if (mine === 'none') {
        if (ids.length) qy = qy.not('id', 'in', `(${ids.join(',')})`);
      } else {
        const sel = ids.filter((k) => marksRef.current[k] === mine);
        if (sel.length === 0) {
          if (id === reqId.current) {
            setRows([]);
            setCount(0);
            setLoading(false);
          }
          return;
        }
        qy = qy.in('id', sel);
      }
    }

    const { data, count: total, error: err } = await qy;
    if (id !== reqId.current) return;
    if (err) setError(err.message);
    else {
      setRows(data);
      setCount(total ?? 0);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (ready) run();
  }, [ready, term, country, platform, role, mine, showClosed, page]);

  const change = (setter) => (v) => {
    setter(v);
    setPage(1);
  };

  function resetFilters() {
    setQ('');
    setTerm('');
    setCountry('all');
    setPlatform('');
    setRole('');
    setMine('all');
    setShowClosed(false);
    setPage(1);
  }

  async function setMark(id, value) {
    const next = { ...marksRef.current };
    if (value === 'none') delete next[id];
    else next[id] = value;
    marksRef.current = next;
    setMarks(next);
    setSyncMsg('');

    if (userId) {
      const res =
        value === 'none'
          ? await supabase.from('user_marks').delete().eq('project_id', id)
          : await supabase
              .from('user_marks')
              .upsert({ user_id: userId, project_id: id, mark: value }, { onConflict: 'user_id,project_id' });
      if (res.error) setSyncMsg('Could not save status: ' + res.error.message);
    } else {
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    setAuthMsg('');
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (err) {
      setBusy(false);
      setAuthMsg(err.message);
    }
  }

  async function submitAuth(mode) {
    setBusy(true);
    setAuthMsg('');
    const creds = { email: email.trim(), password };
    const { data, error: err } =
      mode === 'signup'
        ? await supabase.auth.signUp(creds)
        : await supabase.auth.signInWithPassword(creds);
    setBusy(false);
    if (err) {
      setAuthMsg(err.message);
      return;
    }
    if (mode === 'signup' && !data.session) {
      setAuthMsg('Account created. Check your email to confirm, then sign in.');
      return;
    }
    setShowAuth(false);
    setPassword('');
  }

  async function saveAlertSettings(e) {
    e.preventDefault();
    if (!userId || !user?.email) return;
    setAlertSaving(true);
    setAlertMsg('');
    const { error: err } = await supabase.from('email_alerts').upsert(
      {
        user_id: userId,
        email: user.email,
        enabled: alertEnabled,
        country_code: alertCountry,
        role: alertRole,
        platform: alertPlatform,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    setAlertSaving(false);
    if (err) {
      setAlertMsg('Could not save alert settings: ' + err.message);
      return;
    }
    setAlertMsg(
      alertEnabled
        ? `Daily digest enabled for ${user.email}.`
        : 'Email alerts paused.'
    );
  }

  function applyCurrentFiltersToAlert() {
    setAlertCountry(country);
    setAlertRole(role);
    setAlertPlatform(platform);
    setAlertEnabled(true);
    setAlertMsg('');
  }

  if (!supabase) {
    return <p className="notice">Supabase environment variables are not set.</p>;
  }

  const avatarUrl = user?.user_metadata?.avatar_url;

  return (
    <section>
      <div className="auth-bar">
        {user ? (
          <div className="auth-signed">
            <span className="user-pill">
              {avatarUrl ? (
                <img className="avatar" src={avatarUrl} alt="" referrerPolicy="no-referrer" />
              ) : null}
              <span>{user.email}</span>
            </span>
            <button
              type="button"
              className={`btn btn-sm${alertEnabled ? ' alert-on' : ''}`}
              onClick={() => {
                setShowAlerts((v) => !v);
                setAlertMsg('');
              }}
            >
              Email alerts: {alertEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => {
                setShowAlerts(false);
                supabase.auth.signOut();
              }}
            >
              Sign out
            </button>
          </div>
        ) : (
          <div className="auth-guest">
            <span className="auth-hint">
              Sign in to sync application status &amp; get daily new-project emails.
            </span>
            <div className="auth-actions">
              <button
                type="button"
                className="btn google-btn"
                disabled={busy}
                onClick={signInWithGoogle}
              >
                <GoogleIcon />
                Continue with Google
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setShowAuth((v) => !v);
                  setAuthMsg('');
                }}
              >
                {showAuth ? 'Close' : 'Email sign in'}
              </button>
            </div>
          </div>
        )}

        {!user && showAuth ? (
          <form
            className="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              submitAuth('signin');
            }}
          >
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              autoComplete="email"
              required
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min. 6 characters)"
              autoComplete="current-password"
              minLength={6}
              required
            />
            <button className="btn primary" type="submit" disabled={busy}>
              Sign in
            </button>
            <button className="btn" type="button" disabled={busy} onClick={() => submitAuth('signup')}>
              Sign up
            </button>
          </form>
        ) : null}

        {authMsg ? <p className="msg">{authMsg}</p> : null}
        {syncMsg ? <p className="msg">{syncMsg}</p> : null}
      </div>

      {user && showAlerts ? (
        <form className="alert-panel" onSubmit={saveAlertSettings}>
          <div className="alert-head">
            <div>
              <h3>Daily New-Project Email Digest</h3>
              <p>
                Sent once a day to <strong>{user.email}</strong> when newly scraped projects match your filters.
              </p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={alertEnabled}
                onChange={(e) => {
                  setAlertEnabled(e.target.checked);
                  setAlertMsg('');
                }}
                disabled={alertLoading}
              />
              <span>{alertEnabled ? 'Enabled' : 'Paused'}</span>
            </label>
          </div>

          <div className="alert-grid">
            <label>
              <span>Country</span>
              <select value={alertCountry} onChange={(e) => setAlertCountry(e.target.value)}>
                <option value="all">All countries</option>
                <option value="worldwide">Worldwide only</option>
                {sortedCountries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Role</span>
              <select value={alertRole} onChange={(e) => setAlertRole(e.target.value)}>
                <option value="">All roles</option>
                {Object.keys(ROLES).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Platform</span>
              <select value={alertPlatform} onChange={(e) => setAlertPlatform(e.target.value)}>
                <option value="">All platforms</option>
                {platforms.map((pl) => (
                  <option key={pl} value={pl}>
                    {pl}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="alert-foot">
            <button type="button" className="btn btn-sm" onClick={applyCurrentFiltersToAlert}>
              Use current board filters
            </button>
            <div className="alert-foot-right">
              {alertMsg ? <span className="alert-status">{alertMsg}</span> : null}
              <button type="submit" className="btn primary" disabled={alertSaving || alertLoading}>
                {alertSaving ? 'Saving…' : 'Save alert'}
              </button>
            </div>
          </div>
        </form>
      ) : null}

      <div className="toolbar">
        <div className="toolbar-top">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search projects, skills, languages…"
            aria-label="Search projects"
          />
          <select value={platform} onChange={(e) => change(setPlatform)(e.target.value)} aria-label="Filter by platform">
            <option value="">All platforms</option>
            {platforms.map((pl) => (
              <option key={pl} value={pl}>
                {pl}
              </option>
            ))}
          </select>
          <select value={role} onChange={(e) => change(setRole)(e.target.value)} aria-label="Filter by role">
            <option value="">All roles</option>
            {Object.keys(ROLES).map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <select value={mine} onChange={(e) => change(setMine)(e.target.value)} aria-label="Filter by application status">
            <option value="all">All statuses</option>
            <option value="none">Not applied</option>
            <option value="applied">Applied</option>
            <option value="process">In process</option>
          </select>
        </div>
        <div className="toolbar-bottom">
          <select
            className="country-filter"
            value={country}
            onChange={(e) => change(setCountry)(e.target.value)}
            aria-label="Filter by country"
          >
            <option value="all">All countries</option>
            {sortedCountries.length ? <option value="worldwide">Worldwide only</option> : null}
            {sortedCountries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
          <label className="check">
            <input type="checkbox" checked={showClosed} onChange={(e) => change(setShowClosed)(e.target.checked)} />
            Show closed projects
          </label>
          {hasActiveFilters ? (
            <button type="button" className="link reset-link" onClick={resetFilters}>
              Reset filters
            </button>
          ) : null}
          <span className="count" aria-live="polite">
            {loading && rows.length === 0 ? 'Loading…' : `${count.toLocaleString('en-US')} project${count === 1 ? '' : 's'}`}
          </span>
        </div>
      </div>

      {error ? (
        <p className="notice">Could not load projects: {error}</p>
      ) : !loading && rows.length === 0 ? (
        <p className="notice">No projects match your filters. Try changing or clearing them.</p>
      ) : (
        <ul className="grid">
          {rows.map((p) => {
            const m = marks[p.id] || 'none';
            const closed = p.status !== 'open';
            const loc = formatLocation(p.raw_location || p.country || '');
            const pay = formatPay(p.pay);
            const workMode = formatWorkMode(p.work_mode);
            const taskType = p.task_type && p.task_type.length <= 42 ? p.task_type : '';
            const showRemoteChip = workMode && !loc.toLowerCase().includes(workMode.toLowerCase());

            return (
              <li key={p.id} className={`card${closed ? ' closed' : ''}`}>
                <div className="card-head">
                  <span className="platform">{p.platform}</span>
                  {pay ? <span className="pay">{pay}</span> : null}
                </div>

                <h2 className="name">
                  <a href={p.source_url} target="_blank" rel="noopener noreferrer">
                    {p.project_name}
                  </a>
                </h2>

                {loc ? (
                  <p className="loc" title={p.raw_location || loc}>
                    {loc}
                  </p>
                ) : null}

                {showRemoteChip || taskType ? (
                  <div className="chips">
                    {showRemoteChip ? <span className="chip-mode">{workMode}</span> : null}
                    {taskType ? <span>{taskType}</span> : null}
                  </div>
                ) : null}

                <div className="foot-row">
                  {closed ? (
                    <span className="badge">Closed</span>
                  ) : (
                    <select
                      className="mark"
                      data-mark={m}
                      value={m}
                      onChange={(e) => setMark(p.id, e.target.value)}
                      aria-label={`Application status: ${p.project_name}`}
                    >
                      {Object.entries(MARKS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  )}
                  {p.last_seen ? <small>Checked {FMT.format(new Date(p.last_seen))}</small> : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 ? (
        <nav className="pager" aria-label="Pagination">
          <button
            disabled={page === 1}
            onClick={() => {
              setPage(page - 1);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            Prev
          </button>
          {pageList(page, totalPages).map((n) =>
            typeof n === 'string' ? (
              <span key={n} className="gap">
                …
              </span>
            ) : (
              <button
                key={n}
                className={n === page ? 'on' : ''}
                aria-current={n === page ? 'page' : undefined}
                onClick={() => {
                  setPage(n);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                {n}
              </button>
            )
          )}
          <button
            disabled={page === totalPages}
            onClick={() => {
              setPage(page + 1);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            Next
          </button>
        </nav>
      ) : null}
    </section>
  );
}
