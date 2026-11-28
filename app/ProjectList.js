'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import NewsTab from './NewsTab';
import FaqTab from './FaqTab';

const PAGE = 24;
const KEY = 'digestai.marks';
const NEW_WINDOW_MS = 48 * 3600 * 1000;
const DATE_FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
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

const PLATFORM_COLORS = [
  '#f43f5e',
  '#38bdf8',
  '#a78bfa',
  '#34d399',
  '#fbbf24',
  '#22d3ee',
  '#fb7185',
  '#818cf8',
];

const TZ_COUNTRY_HINTS = {
  'Asia/Jakarta': 'ID',
  'Asia/Makassar': 'ID',
  'Asia/Jayapura': 'ID',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Manila': 'PH',
  'Asia/Singapore': 'SG',
  'Asia/Tokyo': 'JP',
  'Asia/Seoul': 'KR',
  'Europe/London': 'GB',
  'Europe/Berlin': 'DE',
  'Europe/Paris': 'FR',
  'Europe/Madrid': 'ES',
  'Europe/Warsaw': 'PL',
  'America/Sao_Paulo': 'BR',
  'America/Mexico_City': 'MX',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
};

function detectVisitorCountry() {
  if (typeof window === 'undefined') return null;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TZ_COUNTRY_HINTS[tz]) return TZ_COUNTRY_HINTS[tz];
    if (tz && /^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Detroit|Anchorage)/.test(tz)) {
      return 'US';
    }
    const lang = navigator.language || '';
    const regionMatch = lang.match(/[-_]([A-Z]{2})\b/);
    if (regionMatch) return regionMatch[1];
  } catch {}
  return null;
}

function platformColor(name) {
  let hash = 0;
  for (const ch of String(name || '')) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PLATFORM_COLORS[hash % PLATFORM_COLORS.length];
}

function countryLabel(code) {
  try {
    return REGION_NAMES?.of(code) || code;
  } catch {
    return code;
  }
}

function formatProjectLocation(project, selectedCountry) {
  const raw = String(project.raw_location || project.country || '').trim();
  const codes = Array.isArray(project.country_codes) ? project.country_codes : [];
  const isRemote =
    /\bremote\b/i.test(raw) ||
    String(project.work_mode || '').toLowerCase() === 'remote';

  if (
    project.indonesia_status === 'worldwide' ||
    codes.length >= 200 ||
    /\b(?:world\s*wide|global|anywhere|all\s+countries)\b/i.test(raw) ||
    /Andorra.*United Arab Emirates.*Afghanistan/i.test(raw)
  ) {
    return isRemote ? 'Worldwide (Remote)' : 'Worldwide';
  }

  if (
    selectedCountry &&
    selectedCountry !== 'all' &&
    selectedCountry !== 'worldwide' &&
    codes.includes(selectedCountry)
  ) {
    const selectedName = countryLabel(selectedCountry);
    if (codes.length > 4) {
      return `${selectedName} · +${codes.length - 1} other countries${isRemote ? ' (Remote)' : ''}`;
    }
    if (codes.length > 1 && !raw.toLowerCase().includes(selectedName.toLowerCase())) {
      const others = codes
        .filter((c) => c !== selectedCountry)
        .map((c) => countryLabel(c));
      return `${[selectedName, ...others].join(' · ')}${isRemote ? ' (Remote)' : ''}`;
    }
  }

  if (!raw) return '';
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
    return `${parts.slice(0, 4).join(' · ')} +${parts.length - 4} more`;
  }
  return parts.join(' · ');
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

function isNewProject(createdAt) {
  if (!createdAt) return false;
  const ts = Date.parse(createdAt);
  return Number.isFinite(ts) && Date.now() - ts <= NEW_WINDOW_MS;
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
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.95H1.3v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.18 7.18 0 0 1 0-4.6V6.61H1.3a12 12 0 0 0 0 10.78l4-3.09Z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.3 6.61l4 3.09c.94-2.84 3.58-4.95 6.7-4.95Z" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function ArrowUpRightIcon() {
  return (
    <svg className="ext-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 17 17 7" />
      <path d="M7 7h10v10" />
    </svg>
  );
}

export default function ProjectList() {
  const [activeTab, setActiveTab] = useState('projects');
  const [urlHydrated, setUrlHydrated] = useState(false);
  const [visitorCountry, setVisitorCountry] = useState(null);

  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [country, setCountry] = useState('all');
  const [countries, setCountries] = useState([]);
  const [platform, setPlatform] = useState('');
  const [platforms, setPlatforms] = useState([]);
  const [role, setRole] = useState('');
  const [mine, setMine] = useState('all');
  const [sortBy, setSortBy] = useState('last_seen');
  const [includeWorldwide, setIncludeWorldwide] = useState(false);
  const [onlyNew, setOnlyNew] = useState(false);
  const [onlyWithPay, setOnlyWithPay] = useState(false);
  const [onlyRemote, setOnlyRemote] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [page, setPage] = useState(1);

  const [marks, setMarks] = useState({});
  const [ready, setReady] = useState(false);
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [totalOpen, setTotalOpen] = useState(null);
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

  const isSpecificCountry = country !== 'all' && country !== 'worldwide';

  const hasActiveFilters = Boolean(
    q.trim() ||
      role ||
      platform ||
      country !== 'all' ||
      mine !== 'all' ||
      includeWorldwide ||
      onlyNew ||
      onlyWithPay ||
      onlyRemote ||
      showClosed ||
      sortBy !== 'last_seen'
  );

  // Hydrate initial filters & tab from URL query params + detect visitor's local country
  useEffect(() => {
    setVisitorCountry(detectVisitorCountry());
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (t === 'news' || t === 'faq' || t === 'projects') setActiveTab(t);
    if (params.get('alerts') === '1') setShowAlerts(true);

    const pq = params.get('q');
    if (pq) {
      setQ(pq);
      setTerm(pq.trim().replace(/[,()%*]/g, ' ').trim());
    }
    const pc = params.get('country');
    if (pc) setCountry(pc);
    if (params.get('ww') === '1') setIncludeWorldwide(true);
    const pp = params.get('platform');
    if (pp) setPlatform(pp);
    const pr = params.get('role');
    if (pr && ROLES[pr]) setRole(pr);
    const ps = params.get('sort');
    if (ps === 'created_at' || ps === 'last_seen') setSortBy(ps);
    if (params.get('new') === '1') setOnlyNew(true);
    if (params.get('pay') === '1') setOnlyWithPay(true);
    if (params.get('remote') === '1') setOnlyRemote(true);
    if (params.get('closed') === '1') setShowClosed(true);

    setUrlHydrated(true);
  }, []);

  // Sync active tab & filters back to URL for easy global sharing
  useEffect(() => {
    if (!urlHydrated) return;
    if (window.location.search.includes('code=') || window.location.hash.includes('access_token=')) return;
    const params = new URLSearchParams();
    if (activeTab !== 'projects') params.set('tab', activeTab);
    if (term) params.set('q', term);
    if (country !== 'all') params.set('country', country);
    if (includeWorldwide && isSpecificCountry) params.set('ww', '1');
    if (platform) params.set('platform', platform);
    if (role) params.set('role', role);
    if (sortBy !== 'last_seen') params.set('sort', sortBy);
    if (onlyNew) params.set('new', '1');
    if (onlyWithPay) params.set('pay', '1');
    if (onlyRemote) params.set('remote', '1');
    if (showClosed) params.set('closed', '1');
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    if (nextUrl !== window.location.pathname + window.location.search) {
      window.history.replaceState({}, '', nextUrl);
    }
  }, [
    urlHydrated,
    activeTab,
    term,
    country,
    includeWorldwide,
    isSpecificCountry,
    platform,
    role,
    sortBy,
    onlyNew,
    onlyWithPay,
    onlyRemote,
    showClosed,
  ]);

  // Load filter options + total open count
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      const [platRes, countryRes, openCountRes] = await Promise.all([
        supabase.from('platform_list').select('platform').order('platform'),
        supabase.from('available_countries').select('code'),
        supabase.from('projects').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      ]);

      if (!cancelled && !openCountRes.error && typeof openCountRes.count === 'number') {
        setTotalOpen(openCountRes.count);
      }

      if (!cancelled && !platRes.error && platRes.data) {
        setPlatforms(
          platRes.data
            .map((r) => r.platform)
            .filter((p) => p && !/^Contoh Platform/i.test(p))
        );
      }

      if (!countryRes.error && countryRes.data) {
        if (!cancelled) setCountries(countryRes.data.map((r) => r.code).filter(Boolean));
        return;
      }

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

  // Auth session & OAuth error handling
  useEffect(() => {
    if (!supabase) return;
    const params = new URLSearchParams(window.location.search);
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
        if (window.location.search.includes('code=') || window.location.hash.includes('access_token=')) {
          window.history.replaceState({}, '', window.location.pathname);
        }
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Load saved email alert preferences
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

  // Load application marks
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
    }, 260);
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
      .order(sortBy, { ascending: false })
      .order('id')
      .range(offset, offset + PAGE - 1);

    if (!showClosed) qy = qy.eq('status', 'open');
    if (platform) qy = qy.eq('platform', platform);
    if (onlyWithPay) qy = qy.not('pay', 'is', null).neq('pay', '');
    if (onlyRemote) qy = qy.or('work_mode.ilike.%remote%,raw_location.ilike.%remote%,indonesia_status.eq.worldwide');
    if (onlyNew) {
      const cutoff = new Date(Date.now() - NEW_WINDOW_MS).toISOString();
      qy = qy.gte('created_at', cutoff);
    }

    if (country === 'worldwide') {
      qy = qy.eq('indonesia_status', 'worldwide');
    } else if (country !== 'all') {
      if (includeWorldwide) {
        qy = qy.or(`country_codes.cs.{${country}},indonesia_status.eq.worldwide`);
      } else {
        qy = qy.contains('country_codes', [country]).neq('indonesia_status', 'worldwide');
      }
    }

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
    if (ready && urlHydrated && activeTab === 'projects') run();
  }, [ready, urlHydrated, activeTab, term, country, includeWorldwide, platform, role, mine, sortBy, onlyNew, onlyWithPay, onlyRemote, showClosed, page]);

  const change = (setter) => (v) => {
    setter(v);
    setPage(1);
  };

  function selectCountry(nextCountry) {
    setCountry(nextCountry);
    if (nextCountry === 'all' || nextCountry === 'worldwide') {
      setIncludeWorldwide(false);
    }
    setPage(1);
  }

  function resetFilters() {
    setQ('');
    setTerm('');
    setCountry('all');
    setIncludeWorldwide(false);
    setPlatform('');
    setRole('');
    setMine('all');
    setSortBy('last_seen');
    setOnlyNew(false);
    setOnlyWithPay(false);
    setOnlyRemote(false);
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
        ? `Daily digest active for ${user.email}.`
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

  const avatarUrl = user?.user_metadata?.avatar_url;
  const displayName = user?.user_metadata?.full_name || user?.email;
  const showVisitorChip = visitorCountry && countries.includes(visitorCountry);

  return (
    <>
      <nav className="topbar">
        <div className="wrap topbar-inner">
          <a
            href="/"
            className="brand-lockup"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('projects');
              resetFilters();
            }}
          >
            <span className="brand-mark" aria-hidden="true">AI</span>
            <span className="brand-word">
              The <span>AI</span>Trainer
            </span>
          </a>

          <div className="nav-tabs" role="tablist" aria-label="Main sections">
            {[
              ['projects', 'Projects'],
              ['news', 'News'],
              ['faq', 'FAQ'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                className={`nav-tab${activeTab === key ? ' active' : ''}`}
                onClick={() => setActiveTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="nav-right">
            {user ? (
              <>
                <button
                  type="button"
                  className={`btn btn-sm nav-alert-btn${alertEnabled ? ' alert-on' : ''}`}
                  onClick={() => {
                    setShowAlerts((v) => !v);
                    setAlertMsg('');
                  }}
                >
                  <BellIcon />
                  <span>Alerts</span>
                  <span className={`dot${alertEnabled ? ' on' : ''}`} aria-hidden="true" />
                </button>
                <span className="user-pill" title={user.email}>
                  {avatarUrl ? (
                    <img className="avatar" src={avatarUrl} alt="" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="avatar-fallback">{String(displayName || 'U')[0].toUpperCase()}</span>
                  )}
                  <span className="user-name">{displayName}</span>
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setShowAlerts(false);
                    supabase?.auth.signOut();
                  }}
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-sm google-btn"
                  disabled={busy || !supabase}
                  onClick={signInWithGoogle}
                >
                  <GoogleIcon />
                  <span>Sign in</span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setShowAuth((v) => !v);
                    setAuthMsg('');
                  }}
                >
                  {showAuth ? 'Close' : 'Email'}
                </button>
              </>
            )}
          </div>
        </div>
      </nav>

      <main className="wrap main-content">
        {!user && (showAuth || authMsg) ? (
          <div className="drawer">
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
                placeholder="Email address"
                autoComplete="email"
                required
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min. 6 chars)"
                autoComplete="current-password"
                minLength={6}
                required
              />
              <button className="btn primary" type="submit" disabled={busy}>
                Sign in
              </button>
              <button className="btn" type="button" disabled={busy} onClick={() => submitAuth('signup')}>
                Create account
              </button>
            </form>
            {authMsg ? <p className="msg">{authMsg}</p> : null}
          </div>
        ) : null}

        {syncMsg ? <p className="msg standalone-msg">{syncMsg}</p> : null}

        {user && showAlerts ? (
          <form className="alert-panel" onSubmit={saveAlertSettings}>
            <div className="alert-head">
              <div>
                <h3>Daily New-Project Email Digest</h3>
                <p>
                  Sent once a day to <strong>{user.email}</strong> whenever newly scraped roles match your filters.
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
                <span className="switch-track" aria-hidden="true" />
                <span className="switch-label">{alertEnabled ? 'Active' : 'Paused'}</span>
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
                Copy current board filters
              </button>
              <div className="alert-foot-right">
                {alertMsg ? <span className="alert-status">{alertMsg}</span> : null}
                <button type="submit" className="btn primary btn-sm" disabled={alertSaving || alertLoading}>
                  {alertSaving ? 'Saving…' : 'Save preferences'}
                </button>
              </div>
            </div>
          </form>
        ) : null}

        {activeTab === 'news' ? (
          <NewsTab />
        ) : activeTab === 'faq' ? (
          <FaqTab onGoProjects={() => setActiveTab('projects')} />
        ) : (
          <>
            <header className="hero">
              <div className="hero-badge">
                <span className="pulse" aria-hidden="true" />
                Updated daily · {totalOpen != null ? `${totalOpen.toLocaleString('en-US')} open roles` : 'Live board'} · {platforms.length || 16} platforms
              </div>
              <h1 className="hero-title">
                AI training &amp; RLHF projects, <span>curated globally.</span>
              </h1>
              <p className="hero-lede">
                Browse open annotation, coding, evaluation, and domain-expert projects across leading AI platforms. Filter cleanly by country, track applications, and get daily digests.
              </p>
            </header>

            {!supabase ? (
              <p className="notice">Supabase environment variables are not set.</p>
            ) : (
              <>
                <section className="command-bar" aria-label="Search and filters">
                  <div className="search-row">
                    <div className="search-wrap">
                      <SearchIcon />
                      <input
                        type="search"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Search roles, skills, languages, platforms…"
                        aria-label="Search projects"
                      />
                      {q ? (
                        <button type="button" className="clear-search" onClick={() => setQ('')} aria-label="Clear search">
                          ×
                        </button>
                      ) : null}
                    </div>

                    <select value={country} onChange={(e) => selectCountry(e.target.value)} aria-label="Filter by country">
                      <option value="all">All countries</option>
                      {sortedCountries.length ? <option value="worldwide">Worldwide only</option> : null}
                      {sortedCountries.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>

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

                    <select value={sortBy} onChange={(e) => change(setSortBy)(e.target.value)} aria-label="Sort projects">
                      <option value="last_seen">Recently verified</option>
                      <option value="created_at">Newest added</option>
                    </select>
                  </div>

                  <div className="quick-row">
                    <div className="quick-chips" role="group" aria-label="Quick filters">
                      <button
                        type="button"
                        className={`qchip${onlyNew ? ' active' : ''}`}
                        onClick={() => change(setOnlyNew)(!onlyNew)}
                      >
                        New (48h)
                      </button>

                      {showVisitorChip ? (
                        <button
                          type="button"
                          className={`qchip${country === visitorCountry ? ' active' : ''}`}
                          onClick={() => selectCountry(country === visitorCountry ? 'all' : visitorCountry)}
                        >
                          {countryLabel(visitorCountry)}
                        </button>
                      ) : null}

                      {isSpecificCountry ? (
                        <button
                          type="button"
                          className={`qchip qchip-ww${includeWorldwide ? ' active' : ''}`}
                          onClick={() => change(setIncludeWorldwide)(!includeWorldwide)}
                          title="Also show Worldwide projects open to all countries"
                        >
                          {includeWorldwide ? '✓ Including worldwide' : '+ Include worldwide'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`qchip${country === 'worldwide' ? ' active' : ''}`}
                          onClick={() => selectCountry(country === 'worldwide' ? 'all' : 'worldwide')}
                        >
                          Worldwide
                        </button>
                      )}

                      <button
                        type="button"
                        className={`qchip${onlyWithPay ? ' active' : ''}`}
                        onClick={() => change(setOnlyWithPay)(!onlyWithPay)}
                      >
                        Has pay rate
                      </button>

                      <button
                        type="button"
                        className={`qchip${onlyRemote ? ' active' : ''}`}
                        onClick={() => change(setOnlyRemote)(!onlyRemote)}
                      >
                        Remote
                      </button>

                      <select
                        className="inline-select"
                        value={mine}
                        onChange={(e) => change(setMine)(e.target.value)}
                        aria-label="Filter by application status"
                      >
                        <option value="all">Status: All</option>
                        <option value="none">Not applied</option>
                        <option value="applied">Applied</option>
                        <option value="process">In process</option>
                      </select>

                      <label className="check-chip">
                        <input
                          type="checkbox"
                          checked={showClosed}
                          onChange={(e) => change(setShowClosed)(e.target.checked)}
                        />
                        <span>Closed</span>
                      </label>
                    </div>

                    <div className="meta-right">
                      {hasActiveFilters ? (
                        <button type="button" className="reset-btn" onClick={resetFilters}>
                          Reset
                        </button>
                      ) : null}
                      <span className="count" aria-live="polite">
                        {loading && rows.length === 0
                          ? 'Loading…'
                          : `${count.toLocaleString('en-US')} project${count === 1 ? '' : 's'}`}
                      </span>
                    </div>
                  </div>
                </section>

                {error ? (
                  <div className="notice">
                    <strong>Could not load projects:</strong> {error}
                  </div>
                ) : loading && rows.length === 0 ? (
                  <ul className="grid" aria-busy="true" aria-label="Loading projects">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <li key={idx} className="card skeleton-card">
                        <div className="sk sk-head" />
                        <div className="sk sk-title" />
                        <div className="sk sk-title short" />
                        <div className="sk sk-loc" />
                        <div className="sk sk-foot" />
                      </li>
                    ))}
                  </ul>
                ) : rows.length === 0 ? (
                  <div className="empty-state">
                    <h3>No matching projects found</h3>
                    <p>Try broadening your keywords or clearing one of the active filters.</p>
                    {hasActiveFilters ? (
                      <button type="button" className="btn primary btn-sm" onClick={resetFilters}>
                        Reset filters
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <ul className={`grid${loading ? ' grid-dim' : ''}`}>
                    {rows.map((p) => {
                      const m = marks[p.id] || 'none';
                      const closed = p.status !== 'open';
                      const loc = formatProjectLocation(p, country);
                      const pay = formatPay(p.pay);
                      const workMode = formatWorkMode(p.work_mode);
                      const taskType = p.task_type && p.task_type.length <= 40 ? p.task_type : '';
                      const showRemoteChip = workMode && !loc.toLowerCase().includes(workMode.toLowerCase());
                      const fresh = !closed && isNewProject(p.created_at);

                      return (
                        <li key={p.id} className={`card${closed ? ' closed' : ''}`}>
                          <div className="card-head">
                            <div className="platform-wrap">
                              <span
                                className="plat-dot"
                                style={{ backgroundColor: platformColor(p.platform) }}
                                aria-hidden="true"
                              />
                              <span className="platform">{p.platform}</span>
                              {fresh ? <span className="new-pill">New</span> : null}
                            </div>
                            {pay ? <span className="pay" title={pay}>{pay}</span> : null}
                          </div>

                          <h2 className="name">
                            <a href={p.source_url} target="_blank" rel="noopener noreferrer">
                              <span>{p.project_name}</span>
                              <ArrowUpRightIcon />
                            </a>
                          </h2>

                          {loc ? (
                            <p className="loc" title={p.raw_location || loc}>
                              <PinIcon />
                              <span>{loc}</span>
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
                            {p.last_seen ? <small>Checked {DATE_FMT.format(new Date(p.last_seen))}</small> : null}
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
                      ← Prev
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
                      Next →
                    </button>
                  </nav>
                ) : null}
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}
