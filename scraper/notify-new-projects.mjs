// Mengirim email ringkasan (daily / weekly digest) via Resend untuk user EvaloraHub yang mengaktifkan alert.
import { db, sleep } from './common.mjs';

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM || 'EvaloraHub <onboarding@resend.dev>';
const SITE_URL = (process.env.SITE_URL || 'https://evalorahub.vercel.app').replace(/\/+$/, '');
const LOOKBACK_HOURS = Number(process.env.NOTIFY_LOOKBACK_HOURS || 26);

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

if (!RESEND_API_KEY) {
  console.log('RESEND_API_KEY belum diset di environment/secrets; pengiriman email dilewati.');
  process.exit(0);
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function matchesAlert(project, alert) {
  const country = alert.country_code || 'all';
  if (country === 'worldwide') {
    if (project.indonesia_status !== 'worldwide') return false;
  } else if (country !== 'all') {
    const codes = Array.isArray(project.country_codes) ? project.country_codes : [];
    if (!codes.includes(country) || project.indonesia_status === 'worldwide') return false;
  }

  if (alert.platform && project.platform !== alert.platform) {
    return false;
  }

  if (alert.role) {
    const keywords = ROLES[alert.role] || [];
    const hay = `${project.project_name || ''} ${project.task_type || ''}`.toLowerCase();
    if (keywords.length && !keywords.some((kw) => hay.includes(kw))) return false;
  }

  return true;
}

function buildEmail(projects, alert) {
  const shown = projects.slice(0, 25);
  const remaining = projects.length - shown.length;
  const freqLabel = alert.frequency === 'weekly' ? 'weekly' : 'daily';
  const filterParts = [];
  if (alert.country_code && alert.country_code !== 'all') {
    filterParts.push(alert.country_code === 'worldwide' ? 'Worldwide only' : `Country: ${alert.country_code}`);
  }
  if (alert.role) filterParts.push(`Role: ${alert.role}`);
  if (alert.platform) filterParts.push(`Platform: ${alert.platform}`);
  const filterSummary = filterParts.length ? filterParts.join(' · ') : 'All new AI training roles';

  const subject = `${projects.length} new AI training role${projects.length === 1 ? '' : 's'} on EvaloraHub`;

  const rowsHtml = shown.map((p) => {
    const meta = [p.raw_location].filter(Boolean).map(escapeHtml).join(' · ');
    return `
      <tr>
        <td style="padding:14px 0;border-bottom:1px solid #23242d;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#38bdf8;margin-bottom:4px;">
            ${escapeHtml(p.platform)}${p.pay ? ` &nbsp;&middot;&nbsp; <span style="color:#34d399;">${escapeHtml(p.pay)}</span>` : ''}
          </div>
          <a href="${escapeHtml(p.referral_url || p.source_url)}" style="font-size:15px;font-weight:600;color:#fafafa;text-decoration:none;line-height:1.4;">
            ${escapeHtml(p.project_name)}
          </a>
          ${meta ? `<div style="font-size:12px;color:#8e8e99;margin-top:4px;">${meta}</div>` : ''}
        </td>
      </tr>
    `;
  }).join('');

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;max-width:600px;margin:0 auto;padding:28px 22px;color:#fafafa;background:#09090b;">
      <div style="border-top:3px solid #3b82f6;padding-top:18px;margin-bottom:18px;">
        <h1 style="margin:0;font-size:22px;letter-spacing:-0.03em;color:#fafafa;">Evalora<span style="color:#6366f1;">Hub</span></h1>
        <p style="margin:6px 0 0;font-size:14px;color:#a1a1aa;">
          <strong style="color:#fafafa;">${projects.length}</strong> new role${projects.length === 1 ? '' : 's'} in your ${freqLabel} digest &middot; ${escapeHtml(filterSummary)}
        </p>
      </div>
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        ${rowsHtml}
      </table>
      ${remaining > 0 ? `<p style="font-size:13px;color:#8e8e99;margin:16px 0 0;">+ ${remaining} more new role${remaining === 1 ? '' : 's'} available on EvaloraHub.</p>` : ''}
      <div style="margin-top:24px;">
        <a href="${escapeHtml(SITE_URL)}" style="display:inline-block;background:#3b82f6;color:#ffffff;padding:10px 18px;border-radius:999px;text-decoration:none;font-size:14px;font-weight:600;">
          Explore all roles &rarr;
        </a>
      </div>
      <p style="margin-top:28px;padding-top:16px;border-top:1px solid #23242d;font-size:12px;color:#71717a;">
        EvaloraHub &middot; Learn &bull; Explore &bull; Grow.<br/>
        You received this email because you enabled ${freqLabel} alerts.
        <a href="${escapeHtml(SITE_URL)}/?alerts=1" style="color:#38bdf8;">Manage or pause alerts</a>.
      </p>
    </div>
  `;

  const text = [
    `EvaloraHub — ${projects.length} new role(s) (${freqLabel} digest)`,
    `Filters: ${filterSummary}`,
    '',
    ...shown.map((p) => {
      const meta = [p.pay, p.raw_location].filter(Boolean).join(' | ');
      return `- [${p.platform}] ${p.project_name}${meta ? ` (${meta})` : ''}\n  ${p.referral_url || p.source_url}`;
    }),
    remaining > 0 ? `\n+ ${remaining} more on ${SITE_URL}` : '',
    `\nManage or pause alerts: ${SITE_URL}/?alerts=1`,
  ].join('\n');

  return { subject, html, text };
}

async function sendResendEmail({ to, subject, html, text }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [to],
      subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Resend HTTP ${res.status}: ${errText.slice(0, 300)}`);
  }
  return res.json();
}

const runNow = new Date();
const runIso = runNow.toISOString();
const defaultSinceIso = new Date(runNow.getTime() - LOOKBACK_HOURS * 3600 * 1000).toISOString();

// Query with optional frequency column (fallback cleanly if migration hasn't run yet)
let alertsRes = await db
  .from('email_alerts')
  .select('user_id, email, country_code, role, platform, frequency, last_notified_at')
  .eq('enabled', true);

if (alertsRes.error && /frequency/i.test(alertsRes.error.message || '')) {
  alertsRes = await db
    .from('email_alerts')
    .select('user_id, email, country_code, role, platform, last_notified_at')
    .eq('enabled', true);
}
if (alertsRes.error) throw alertsRes.error;

const alerts = alertsRes.data || [];
if (alerts.length === 0) {
  console.log('Notifikasi email: tidak ada subscriber aktif.');
  process.exit(0);
}

// Filter weekly subscribers: skip if already notified within the last 6.5 days
const WEEKLY_MS = 6.5 * 24 * 3600 * 1000;
const dueAlerts = alerts.filter((sub) => {
  if (sub.frequency !== 'weekly' || !sub.last_notified_at) return true;
  return runNow.getTime() - Date.parse(sub.last_notified_at) >= WEEKLY_MS;
});

if (dueAlerts.length === 0) {
  console.log('Notifikasi email: tidak ada subscriber yang jatuh tempo hari ini.');
  process.exit(0);
}

const earliestCutoff = dueAlerts.reduce((minIso, sub) => {
  const fallback = sub.frequency === 'weekly'
    ? new Date(runNow.getTime() - 7 * 24 * 3600 * 1000).toISOString()
    : defaultSinceIso;
  const candidate = sub.last_notified_at || fallback;
  return candidate < minIso ? candidate : minIso;
}, defaultSinceIso);

const { data: recentProjects, error: projError } = await db
  .from('projects')
  .select('id, project_name, platform, task_type, raw_location, country_codes, indonesia_status, pay, source_url, referral_url, created_at')
  .eq('status', 'open')
  .gt('created_at', earliestCutoff)
  .order('created_at', { ascending: false })
  .limit(600);

if (projError) throw projError;

if (!recentProjects || recentProjects.length === 0) {
  console.log('Notifikasi email: belum ada proyek baru sejak ' + earliestCutoff);
  process.exit(0);
}

let sent = 0;
let skipped = 0;
let failed = 0;

for (const alert of dueAlerts) {
  const fallback = alert.frequency === 'weekly'
    ? new Date(runNow.getTime() - 7 * 24 * 3600 * 1000).toISOString()
    : defaultSinceIso;
  const since = alert.last_notified_at || fallback;
  const matching = recentProjects.filter(
    (p) => p.created_at > since && matchesAlert(p, alert)
  );
  if (matching.length === 0) {
    skipped++;
    continue;
  }

  try {
    const emailPayload = buildEmail(matching, alert);
    await sendResendEmail({ to: alert.email, ...emailPayload });
    const upd = await db
      .from('email_alerts')
      .update({ last_notified_at: runIso, updated_at: runIso })
      .eq('user_id', alert.user_id);
    if (upd.error) console.warn('Gagal update last_notified_at untuk', alert.email, upd.error.message);
    sent++;
    console.log(`Terkirim ke ${alert.email}: ${matching.length} proyek baru`);
  } catch (err) {
    failed++;
    console.error(`Gagal kirim email ke ${alert.email}:`, err.message);
  }
  await sleep(250);
}

console.log(`Ringkasan notifikasi email: ${sent} terkirim, ${skipped} tidak ada proyek cocok, ${failed} gagal.`);
if (failed > 0 && sent === 0) {
  throw new Error(`Semua pengiriman email gagal (${failed})`);
}
