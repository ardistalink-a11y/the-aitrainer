'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { EvaloraWordmark } from './EvaloraLogo';
import NewsTab from './NewsTab';
import FaqTab from './FaqTab';

const PAGE = 30;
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
    return isRemote ? 'Remote · Worldwide' : 'Worldwide';
  }

  if (
    selectedCountry &&
    selectedCountry !== 'all' &&
    selectedCountry !== 'worldwide' &&
    codes.includes(selectedCountry)
  ) {
    const selectedName = countryLabel(selectedCountry);
    if (codes.length > 3) {
      return `${selectedName} · +${codes.length - 1} countries${isRemote ? ' · Remote' : ''}`;
    }
    if (codes.length > 1 && !raw.toLowerCase().includes(selectedName.toLowerCase())) {
      const others = codes
        .filter((c) => c !== selectedCountry)
        .map((c) => countryLabel(c));
      return `${[selectedName, ...others].join(' · ')}${isRemote ? ' · Remote' : ''}`;
    }
  }

  if (!raw) return isRemote ? 'Remote' : '';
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
  if (!parts.length) return isRemote ? 'Remote' : '';
  const joined = parts.length > 4
    ? `${parts.slice(0, 3).join(' · ')} +${parts.length - 3} more`
    : parts.join(' · ');
  if (isRemote && !/\bremote\b/i.test(joined)) return `Remote · ${joined}`;
  return joined;
}

function formatPay(value) {
  if (!value) return '';
  const text = String(value).trim();
  if (!text) return '';
  if (/^\s*(?:USD|\$)?\s*0\.0[01]\b/i.test(text)) return '';
  return text
    .replace(/\bUSD\s*\$/gi, '$')
    .replace(/\s*-to-\s*/gi, '–')
    .replace(/\s*(?:per|\/)\s*(?:hour|hr)\b/gi, '/hr')
    .replace(/\s*(?:per|\/)\s*month\b/gi, '/mo')
    .replace(/\s*(?:per|\/)\s*year\b/gi, '/yr')
    .replace(/\s*\/\s*/g, '/')
    .trim();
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

function BellIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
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
  const [sortBy, setSortBy] = useState('created_at');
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
  const [latestSeenDate, setLatestSeenDate] = useState(null);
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

  // Inline Email Alert Card state
  const [showAlertFilters, setShowAlertFilters] = useState(false);
  const [alertLoading, setAlertLoading] = useState(false);
  const [alertSaving, setAlertSaving] = useState(false);
  const [alertEnabled, setAlertEnabled] = useState(false);
  const [alertFrequency, setAlertFrequency] = useState('daily');
  const [alertCountry, setAlertCountry] = useState('all');
  const [alertRole, setAlertRole] = useState('');
  const [alertPlatform, setAlertPlatform] = useState('');
  const [alertMsg, setAlertMsg] = useState('');
  const [guestAlertEmail, setGuestAlertEmail] = useState('');

  const marksRef = useRef({});
  const reqId = useRef(0);
  const alertCardRef = useRef(null);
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
      sortBy !== 'created_at'
  );

  // Hydrate filters & tab from URL
  useEffect(() => {
    setVisitorCountry(detectVisitorCountry());
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (t === 'articles') setActiveTab('news');
    else if (t === 'news' || t === 'faq' || t === 'projects') setActiveTab(t);
    if (params.get('alerts') === '1') setShowAlertFilters(true);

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
    if (ps === 'created_at' || ps === 'last_seen' || ps === 'pay') setSortBy(ps);
    if (params.get('new') === '1') setOnlyNew(true);
    if (params.get('pay') === '1') setOnlyWithPay(true);
    if (params.get('remote') === '1') setOnlyRemote(true);
    if (params.get('closed') === '1') setShowClosed(true);

    setUrlHydrated(true);
  }, []);

  // Sync filters & tab back to URL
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
    if (sortBy !== 'created_at') params.set('sort', sortBy);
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

  // Load filter lists + total open count + latest update timestamp
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      const [platRes, countryRes, openCountRes, latestRes] = await Promise.all([
        supabase.from('platform_list').select('platform').order('platform'),
        supabase.from('available_countries').select('code'),
        supabase.from('projects').select('id', { count: 'exact', head: true }).eq('status', 'open'),
        supabase.from('projects').select('last_seen').eq('status', 'open').order('last_seen', { ascending: false }).limit(1),
      ]);

      if (!cancelled && !openCountRes.error && typeof openCountRes.count === 'number') {
        setTotalOpen(openCountRes.count);
      }
      if (!cancelled && !latestRes.error && latestRes.data?.[0]?.last_seen) {
        setLatestSeenDate(latestRes.data[0].last_seen);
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

  // Auth session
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

  // Load saved email alert preferences (gracefully supports optional frequency column)
  useEffect(() => {
    if (!authChecked || !supabase || !userId) {
      setAlertEnabled(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setAlertLoading(true);
      let res = await supabase
        .from('email_alerts')
        .select('enabled, country_code, role, platform, frequency')
        .eq('user_id', userId)
        .maybeSingle();
      if (res.error && /frequency/i.test(res.error.message || '')) {
        res = await supabase
          .from('email_alerts')
          .select('enabled, country_code, role, platform')
          .eq('user_id', userId)
          .maybeSingle();
      }
      if (cancelled) return;
      setAlertLoading(false);
      if (!res.error && res.data) {
        setAlertEnabled(Boolean(res.data.enabled));
        setAlertFrequency(res.data.frequency === 'weekly' ? 'weekly' : 'daily');
        setAlertCountry(res.data.country_code || 'all');
        setAlertRole(res.data.role || '');
        setAlertPlatform(res.data.platform || '');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authChecked, userId]);

  // Load marks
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
      .select('*', { count: 'exact' });

    if (sortBy === 'pay') {
      qy = qy
        .order('pay', { ascending: false, nullsFirst: false })
        .order('last_seen', { ascending: false })
        .order('id');
    } else {
      qy = qy.order(sortBy, { ascending: false }).order('id');
    }
    qy = qy.range(offset, offset + PAGE - 1);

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
    setSortBy('created_at');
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

  async function saveAlertSettings(e, overrideEnabled) {
    if (e) e.preventDefault();
    if (!userId || !user?.email) {
      if (guestAlertEmail.trim()) setEmail(guestAlertEmail.trim());
      setShowAuth(true);
      setAuthMsg('Sign in with Google or email to activate job alerts.');
      return;
    }
    const nextEnabled = typeof overrideEnabled === 'boolean' ? overrideEnabled : true;
    setAlertSaving(true);
    setAlertMsg('');
    const basePayload = {
      user_id: userId,
      email: user.email,
      enabled: nextEnabled,
      country_code: alertCountry,
      role: alertRole,
      platform: alertPlatform,
      updated_at: new Date().toISOString(),
    };
    let res = await supabase
      .from('email_alerts')
      .upsert({ ...basePayload, frequency: alertFrequency }, { onConflict: 'user_id' });
    if (res.error && /frequency/i.test(res.error.message || '')) {
      res = await supabase.from('email_alerts').upsert(basePayload, { onConflict: 'user_id' });
    }
    setAlertSaving(false);
    if (res.error) {
      setAlertMsg('Could not save alert: ' + res.error.message);
      return;
    }
    setAlertEnabled(nextEnabled);
    setAlertMsg(
      nextEnabled
        ? `${alertFrequency === 'weekly' ? 'Weekly' : 'Daily'} digest active for ${user.email}.`
        : 'Email alerts paused.'
    );
  }

  function scrollToAlerts() {
    setActiveTab('projects');
    setShowAlertFilters(true);
    setTimeout(() => {
      alertCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }

  function applyCurrentFiltersToAlert() {
    setAlertCountry(country);
    setAlertRole(role);
    setAlertPlatform(platform);
    setAlertMsg('');
  }

  const avatarUrl = user?.user_metadata?.avatar_url;
  const displayName = user?.user_metadata?.full_name || user?.email;
  const showVisitorChip = visitorCountry && countries.includes(visitorCountry);

  return (
    <>
      {/* Floating Pill Navbar */}
      <div className="pill-nav-wrap">
        <nav className="pill-nav" aria-label="Primary navigation">
          <a
            href="/"
            className="brand-link"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('projects');
              resetFilters();
            }}
          >
            <EvaloraWordmark size={25} />
          </a>

          <div className="pill-tabs" role="tablist" aria-label="Main sections">
            {[
              ['projects', 'Jobs'],
              ['news', 'Articles'],
              ['faq', 'FAQ'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                className={`pill-tab${activeTab === key ? ' active' : ''}`}
                onClick={() => setActiveTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="pill-actions">
            {user ? (
              <>
                <button
                  type="button"
                  className={`nav-alert-pill${alertEnabled ? ' on' : ''}`}
                  onClick={scrollToAlerts}
                >
                  <BellIcon />
                  <span>{alertEnabled ? 'Alerts ON' : 'Alerts'}</span>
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
                  className="nav-text-btn"
                  onClick={() => supabase?.auth.signOut()}
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="nav-text-btn"
                  onClick={() => {
                    setShowAuth((v) => !v);
                    setAuthMsg('');
                  }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className="nav-cta"
                  disabled={busy || !supabase}
                  onClick={signInWithGoogle}
                >
                  <GoogleIcon />
                  <span>Get Started →</span>
                </button>
              </>
            )}
          </div>
        </nav>
      </div>

      <main className="wrap main-content">
        {!user && (showAuth || authMsg) ? (
          <div className="drawer">
            <div className="drawer-top">
              <button
                type="button"
                className="btn google-btn"
                disabled={busy || !supabase}
                onClick={signInWithGoogle}
              >
                <GoogleIcon />
                <span>Continue with Google</span>
              </button>
              <span className="drawer-or">or sign in with email</span>
            </div>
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
                placeholder="you@example.com"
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
              <button className="btn btn-brand" type="submit" disabled={busy}>
                Sign in
              </button>
              <button className="btn" type="button" disabled={busy} onClick={() => submitAuth('signup')}>
                Sign up
              </button>
            </form>
            {authMsg ? <p className="msg">{authMsg}</p> : null}
          </div>
        ) : null}

        {syncMsg ? <p className="msg standalone-msg">{syncMsg}</p> : null}

        {activeTab === 'news' ? (
          <NewsTab />
        ) : activeTab === 'faq' ? (
          <FaqTab onGoProjects={() => setActiveTab('projects')} />
        ) : (
          <>
            {/* Editorial Hero */}
            <header className="hero">
              <div className="hero-eyebrow">
                <span className="eyebrow-dot" aria-hidden="true" />
                <span>LIVE JOB BOARD</span>
              </div>
              <h1 className="hero-title">
                AI Evaluator &amp; Data
                <br />
                Training Jobs
              </h1>
              <p className="hero-lede">
                Real remote openings for AI evaluators, data annotators, and domain experts — refreshed
                daily from {platforms.length || 16} platforms with public listings. EvaloraHub is
                independent of these platforms.
              </p>
            </header>

            {!supabase ? (
              <p className="notice">Supabase environment variables are not set.</p>
            ) : (
              <>
                {/* Inline Email Alerts Card (matching reference) */}
                <form className="inline-alert-card" ref={alertCardRef} onSubmit={saveAlertSettings}>
                  <div className="inline-alert-head">
                    <div className="inline-alert-title">
                      <BellIcon />
                      <span>Get new roles by email</span>
                      {user && alertEnabled ? <span className="status-chip-on">Active</span> : null}
                    </div>
                    <div className="freq-toggle" role="group" aria-label="Digest frequency">
                      <button
                        type="button"
                        className={alertFrequency === 'weekly' ? 'on' : ''}
                        onClick={() => {
                          setAlertFrequency('weekly');
                          setAlertMsg('');
                        }}
                      >
                        Weekly
                      </button>
                      <button
                        type="button"
                        className={alertFrequency === 'daily' ? 'on' : ''}
                        onClick={() => {
                          setAlertFrequency('daily');
                          setAlertMsg('');
                        }}
                      >
                        Daily
                      </button>
                    </div>
                  </div>

                  <div className="inline-alert-row">
                    {user ? (
                      <input
                        type="email"
                        value={user.email || ''}
                        readOnly
                        className="alert-email-input readonly"
                        aria-label="Your account email"
                      />
                    ) : (
                      <input
                        type="email"
                        value={guestAlertEmail}
                        onChange={(e) => setGuestAlertEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="alert-email-input"
                        aria-label="Email address for job alerts"
                      />
                    )}
                    <button
                      type="submit"
                      className="btn-brand-pill"
                      disabled={alertSaving || alertLoading}
                    >
                      {alertSaving
                        ? 'Saving…'
                        : user && alertEnabled
                          ? 'Update alert'
                          : 'Email me new roles'}
                    </button>
                    {user && alertEnabled ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={alertSaving}
                        onClick={() => saveAlertSettings(null, false)}
                      >
                        Pause
                      </button>
                    ) : null}
                  </div>

                  <div className="inline-alert-sub">
                    <button
                      type="button"
                      className="filter-toggle-link"
                      onClick={() => setShowAlertFilters((v) => !v)}
                    >
                      Filter by country, role, or platform (optional) {showAlertFilters ? '▴' : '▾'}
                    </button>
                    {alertMsg ? <span className="alert-status">{alertMsg}</span> : null}
                  </div>

                  {showAlertFilters ? (
                    <div className="alert-filters-box">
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
                      <button type="button" className="copy-filters-link" onClick={applyCurrentFiltersToAlert}>
                        Use current board filters
                      </button>
                    </div>
                  ) : null}

                  <p className="inline-alert-note">
                    Job alerts only. We never share your email, and you can pause anytime in one click.
                  </p>
                </form>

                {/* Compact Filter Toolbar */}
                <section className="filter-shell" aria-label="Search and filters">
                  <div className="search-wrap">
                    <SearchIcon />
                    <input
                      type="search"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder="Search roles, skills, platforms, or countries…"
                      aria-label="Search projects"
                    />
                    {q ? (
                      <button type="button" className="clear-search" onClick={() => setQ('')} aria-label="Clear search">
                        ×
                      </button>
                    ) : null}
                  </div>

                  <div className="filter-controls-row">
                    <div className="filter-pills">
                      <select value={platform} onChange={(e) => change(setPlatform)(e.target.value)} aria-label="Filter by platform">
                        <option value="">Platform: All</option>
                        {platforms.map((pl) => (
                          <option key={pl} value={pl}>
                            {pl}
                          </option>
                        ))}
                      </select>

                      <select value={country} onChange={(e) => selectCountry(e.target.value)} aria-label="Filter by country">
                        <option value="all">Open to: All</option>
                        {sortedCountries.length ? <option value="worldwide">Worldwide only</option> : null}
                        {sortedCountries.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>

                      <select value={role} onChange={(e) => change(setRole)(e.target.value)} aria-label="Filter by role">
                        <option value="">Field: All</option>
                        {Object.keys(ROLES).map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>

                      <select value={mine} onChange={(e) => change(setMine)(e.target.value)} aria-label="Filter by application status">
                        <option value="all">Status: All</option>
                        <option value="none">Not applied</option>
                        <option value="applied">Applied</option>
                        <option value="process">In process</option>
                      </select>
                    </div>

                    <div className="sort-wrap">
                      <span className="sort-label">SORT</span>
                      <select value={sortBy} onChange={(e) => change(setSortBy)(e.target.value)} aria-label="Sort projects">
                        <option value="created_at">Newest added</option>
                        <option value="last_seen">Recently verified</option>
                        <option value="pay">Listed pay first</option>
                      </select>
                    </div>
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
                        Pay listed
                      </button>

                      <button
                        type="button"
                        className={`qchip${onlyRemote ? ' active' : ''}`}
                        onClick={() => change(setOnlyRemote)(!onlyRemote)}
                      >
                        Remote
                      </button>

                      <label className="check-chip">
                        <input
                          type="checkbox"
                          checked={showClosed}
                          onChange={(e) => change(setShowClosed)(e.target.checked)}
                        />
                        <span>Closed</span>
                      </label>
                    </div>

                    {hasActiveFilters ? (
                      <button type="button" className="reset-btn" onClick={resetFilters}>
                        Reset filters
                      </button>
                    ) : null}
                  </div>
                </section>

                {/* Meta Strip above Board (like reference) */}
                <div className="board-meta">
                  <span>
                    <strong>{loading && rows.length === 0 ? '…' : count.toLocaleString('en-US')}</strong> roles
                    {totalOpen != null ? ` · ${totalOpen.toLocaleString('en-US')} open across ${platforms.length || 16} platforms` : ''}
                  </span>
                  {latestSeenDate ? (
                    <span className="board-updated">
                      UPDATED {DATE_FMT.format(new Date(latestSeenDate)).toUpperCase()}
                    </span>
                  ) : null}
                </div>

                {/* 2-Column Clean List Board */}
                {error ? (
                  <div className="notice">
                    <strong>Could not load roles:</strong> {error}
                  </div>
                ) : loading && rows.length === 0 ? (
                  <div className="role-board">
                    <ul className="role-grid" aria-busy="true">
                      {Array.from({ length: 12 }).map((_, idx) => (
                        <li key={idx} className="role-row skeleton-row">
                          <div className="sk sk-title" />
                          <div className="sk sk-loc" />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : rows.length === 0 ? (
                  <div className="empty-state">
                    <h3>No matching roles found</h3>
                    <p>Try broadening your keywords or clearing one of the active filters.</p>
                    {hasActiveFilters ? (
                      <button type="button" className="btn btn-brand btn-sm" onClick={resetFilters}>
                        Reset filters
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <div className={`role-board${loading ? ' grid-dim' : ''}`}>
                    <ul className="role-grid">
                      {rows.map((p) => {
                        const m = marks[p.id] || 'none';
                        const closed = p.status !== 'open';
                        const loc = formatProjectLocation(p, country);
                        const pay = formatPay(p.pay);
                        const fresh = !closed && isNewProject(p.created_at);
                        const applyUrl = p.referral_url || p.source_url;

                        return (
                          <li key={p.id} className={`role-row${closed ? ' closed' : ''}`}>
                            <div className="role-main">
                              <h2 className="role-title">
                                <a href={applyUrl} target="_blank" rel="noopener noreferrer">
                                  {p.project_name}
                                </a>
                                {fresh ? <span className="new-pill">NEW</span> : null}
                              </h2>
                              <p className="role-sub" title={p.raw_location || loc}>
                                <span className="role-platform">{p.platform}</span>
                                {loc ? (
                                  <>
                                    <span className="sep"> · </span>
                                    <span>{loc}</span>
                                  </>
                                ) : null}
                              </p>
                            </div>

                            <div className="role-right">
                              <div className="role-pay-line">
                                {pay ? <span className="role-pay">{pay}</span> : <span className="role-open-arrow">View</span>}
                                <span className="row-arrow" aria-hidden="true">↗</span>
                              </div>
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
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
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
