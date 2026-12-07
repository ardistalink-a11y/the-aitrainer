import { createClient } from '@supabase/supabase-js';

const WIB_MS = 7 * 3600 * 1000;
let _geminiKeyCursor = 0;

export function getSupabaseAdmin() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY in Vercel Environment Variables');
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init = {}) => fetch(input, { ...init, cache: 'no-store' }),
    },
  });
}

export function formatWib(dateInput) {
  const ms = typeof dateInput === 'number' ? dateInput : Date.parse(dateInput);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms + WIB_MS).toISOString().slice(0, 16).replace('T', ' ') + ' WIB';
}

export async function callGeminiRotating(prompt, { temperature = 0.6, jsonMode = false, systemInstruction = '' } = {}) {
  const rawKeys = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '';
  const keys = rawKeys.split(',').map((k) => k.trim()).filter(Boolean);
  if (!keys.length) throw new Error('Missing GEMINI_API_KEYS in environment');

  const startIdx = _geminiKeyCursor % keys.length;
  _geminiKeyCursor = (startIdx + 1) % keys.length;

  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  let lastErr = 'Unknown Gemini error';
  for (let ki = 0; ki < keys.length; ki++) {
    const key = keys[(startIdx + ki) % keys.length];
    for (const model of ['gemini-3-flash-preview', 'gemini-3.1-flash-lite']) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        );
        if (!res.ok) {
          lastErr = `${model} HTTP ${res.status}`;
          continue;
        }
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
      } catch (e) {
        lastErr = e.message;
      }
    }
  }
  throw new Error(`All Gemini keys failed: ${lastErr}`);
}

export async function getFacebookTelemetry() {
  const pageId = (process.env.FB_PAGE_ID || '').trim();
  const token = (process.env.FB_PAGE_ACCESS_TOKEN || '').trim();
  if (!pageId || !token) {
    return { configured: false, scheduled: [], recentPosts: [], error: 'Missing FB_PAGE_ID or FB_PAGE_ACCESS_TOKEN' };
  }

  const [schedRes, postsRes, pageRes] = await Promise.all([
    fetch(
      `https://graph.facebook.com/v21.0/${pageId}/scheduled_posts?fields=id,scheduled_publish_time,message&limit=50&access_token=${encodeURIComponent(token)}`,
      { cache: 'no-store' }
    ).then((r) => r.json()).catch((e) => ({ error: { message: e.message } })),
    fetch(
      `https://graph.facebook.com/v21.0/${pageId}/published_posts?fields=id,message,created_time,permalink_url,full_picture,shares&limit=10&access_token=${encodeURIComponent(token)}`,
      { cache: 'no-store' }
    ).then((r) => r.json()).catch((e) => ({ error: { message: e.message } })),
    fetch(
      `https://graph.facebook.com/v21.0/${pageId}?fields=id,name,followers_count,fan_count&access_token=${encodeURIComponent(token)}`,
      { cache: 'no-store' }
    ).then((r) => r.json()).catch(() => ({})),
  ]);

  const scheduled = (schedRes.data || [])
    .map((p) => {
      const unix = Number(p.scheduled_publish_time || 0);
      return {
        id: p.id,
        unix,
        scheduledWib: unix ? formatWib(unix * 1000) : '',
        preview: String(p.message || '').split('\n')[0].slice(0, 120),
      };
    })
    .sort((a, b) => a.unix - b.unix);

  const recentPosts = (postsRes.data || []).map((p) => ({
    id: p.id,
    createdWib: formatWib(p.created_time),
    preview: String(p.message || '(Photo/Media post)').split('\n')[0].slice(0, 110),
    permalink: p.permalink_url || '',
    picture: p.full_picture || '',
    shares: p.shares?.count || 0,
  }));

  const nowSec = Math.floor(Date.now() / 1000);
  const furthestSec = scheduled.length ? scheduled[scheduled.length - 1].unix : 0;
  const runwayDays = furthestSec > nowSec ? Math.round(((furthestSec - nowSec) / 86400) * 10) / 10 : 0;

  return {
    configured: true,
    pageName: pageRes.name || 'Evalora',
    followersCount: pageRes.followers_count || pageRes.fan_count || 0,
    scheduledCount: scheduled.length,
    runwayDays,
    earliestWib: scheduled[0]?.scheduledWib || 'Belum ada',
    furthestWib: scheduled[scheduled.length - 1]?.scheduledWib || 'Belum ada',
    scheduled,
    recentPosts,
    error: schedRes.error?.message || postsRes.error?.message || null,
  };
}

export function parseMaxHourlyPay(payStr) {
  const s = String(payStr || '');
  if (!s || /\b(month|mo|year|yr|annum|task|project|word)\b/i.test(s) && !/\b(hr|hour)\b/i.test(s)) {
    return 0;
  }
  const nums = [...s.matchAll(/\$?\s*(\d{2,4}(?:\.\d+)?)/g)]
    .map((m) => Number(m[1]))
    .filter((n) => n >= 15 && n <= 350);
  return nums.length ? Math.max(...nums) : 0;
}

export async function getHighPayUnreferredJobs(limit = 20) {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from('projects')
    .select('id, platform, project_name, pay, raw_location, source_url, is_referral, created_at')
    .eq('status', 'open')
    .or('is_referral.is.false,is_referral.is.null')
    .not('pay', 'is', null)
    .order('created_at', { ascending: false })
    .limit(400);

  if (error || !data) return [];
  return data
    .map((j) => ({ ...j, maxHourly: parseMaxHourlyPay(j.pay) }))
    .filter((j) => j.maxHourly >= 45)
    .sort((a, b) => b.maxHourly - a.maxHourly)
    .slice(0, limit);
}

export async function getBreakingNews24h() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://evalorahub.vercel.app').replace(/\/+$/, '');
  try {
    const res = await fetch(`${siteUrl}/api/news`, { cache: 'no-store' });
    if (!res.ok) return { total: 0, breaking: [] };
    const data = await res.json();
    const arts = (data.articles || []).filter((a) => !a.isEditorial);
    const BREAKING_RE = /\b(openai|anthropic|deepmind|gemini|claude|gpt-?5|scale ai|mercor|outlier|launches?|announces?|releases?|acquires?|raises? \$|funding|breakthrough)\b/i;
    const DAY_MS = 24 * 3600 * 1000;
    const now = Date.now();
    const breaking = arts
      .filter((a) => {
        const ts = a.publishedAt ? Date.parse(a.publishedAt) : 0;
        return ts && now - ts <= DAY_MS && BREAKING_RE.test(a.title || '');
      })
      .slice(0, 6)
      .map((a) => ({
        title: a.title,
        source: a.source,
        summary: a.summary || '',
        url: a.url,
        image: a.image || '',
        publishedAt: a.publishedAt,
      }));
    return { total: arts.length, breaking };
  } catch {
    return { total: 0, breaking: [] };
  }
}

export async function sendEmailAlert(subject, html) {
  const webhook = (process.env.EMAIL_WEBHOOK_URL || '').trim();
  const to = (process.env.REPORT_EMAIL_TO || 'ardistalink@gmail.com').trim();
  if (!webhook) return { ok: false, error: 'EMAIL_WEBHOOK_URL not configured' };
  const res = await fetch(webhook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, subject, html }),
    redirect: 'follow',
  });
  return { ok: res.ok, status: res.status };
}

export async function logAdminAlert({ level = 'error', source = 'system', title = 'System Alert', detail = '' }) {
  try {
    const sb = getSupabaseAdmin();
    // Deduplicate identical unresolved alerts within the last 15 minutes
    const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data: existing } = await sb
      .from('admin_alerts')
      .select('id')
      .eq('resolved', false)
      .eq('source', source)
      .eq('title', title)
      .gte('created_at', cutoff)
      .limit(1);
    if (existing && existing.length > 0) return { deduplicated: true };

    const { data } = await sb
      .from('admin_alerts')
      .insert({
        level: ['error', 'warning', 'info'].includes(level) ? level : 'error',
        source: String(source || 'system').slice(0, 60),
        title: String(title || 'System Alert').slice(0, 180),
        detail: String(detail || '').slice(0, 1000),
      })
      .select('id')
      .single();
    return { ok: true, id: data?.id };
  } catch {
    return { ok: false };
  }
}

export async function processPendingFirstComments() {
  const token = (process.env.FB_PAGE_ACCESS_TOKEN || '').trim();
  if (!token) return { posted: 0, skipped: 0, error: 'Missing FB_PAGE_ACCESS_TOKEN' };

  const sb = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const { data: dueRows, error } = await sb
    .from('admin_approvals')
    .select('id, fb_post_id, first_comment, target_url, scheduled_for')
    .eq('platform', 'fb_page')
    .eq('status', 'executed')
    .eq('first_comment_posted', false)
    .not('fb_post_id', 'is', null)
    .lte('scheduled_for', nowIso)
    .order('scheduled_for', { ascending: true })
    .limit(10);

  if (error || !Array.isArray(dueRows) || !dueRows.length) {
    return { posted: 0, checked: 0 };
  }

  let posted = 0;
  const results = [];
  for (const row of dueRows) {
    const commentText = (row.first_comment || '').trim();
    if (!commentText) {
      await sb.from('admin_approvals').update({ first_comment_posted: true }).eq('id', row.id);
      continue;
    }

    try {
      const form = new URLSearchParams();
      form.set('message', commentText);
      form.set('access_token', token);
      const res = await fetch(`https://graph.facebook.com/v21.0/${row.fb_post_id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      const data = await res.json();
      if (res.ok && data.id) {
        await sb
          .from('admin_approvals')
          .update({ first_comment_posted: true, first_comment_id: data.id })
          .eq('id', row.id);
        posted++;
        results.push({ id: row.id, fbPostId: row.fb_post_id, commentId: data.id, ok: true });
      } else {
        const errMsg = data.error?.message || `HTTP ${res.status}`;
        await logAdminAlert({
          level: 'error',
          source: 'FB First Comment',
          title: `Gagal kirim Komentar Pertama (Post ${row.fb_post_id})`,
          detail: errMsg,
        });
        results.push({ id: row.id, fbPostId: row.fb_post_id, ok: false, error: errMsg });
      }
    } catch (err) {
      await logAdminAlert({
        level: 'error',
        source: 'FB First Comment',
        title: `Error koneksi Komentar Pertama (Post ${row.fb_post_id})`,
        detail: err.message,
      });
      results.push({ id: row.id, fbPostId: row.fb_post_id, ok: false, error: err.message });
    }
  }
  return { posted, checked: dueRows.length, results };
}
