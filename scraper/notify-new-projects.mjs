// Mengirim email ringkasan harian (daily digest) via Resend untuk user yang mengaktifkan alert.
import { db, sleep } from './common.mjs';

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM || 'The AITrainer <onboarding@resend.dev>';
const SITE_URL = (process.env.SITE_URL || 'https://theaitrainer.vercel.app').replace(/\/+$/, '');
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
  const filterParts = [];
  if (alert.country_code && alert.country_code !== 'all') {
    filterParts.push(alert.country_code === 'worldwide' ? 'Worldwide only' : `Country: ${alert.country_code}`);
  }
  if (alert.role) filterParts.push(`Role: ${alert.role}`);
  if (alert.platform) filterParts.push(`Platform: ${alert.platform}`);
  const filterSummary = filterParts.length ? filterParts.join(' · ') : 'All new AI training projects';

  const subject = `${projects.length} new AI training project${projects.length === 1 ? '' : 's'} on The AITrainer`;

  const rowsHtml = shown.map((p) => {
    const meta = [p.pay, p.raw_location].filter(Boolean).map(escapeHtml).join(' &bull; ');
    return `
      <tr>
        <td style="padding:14px 0;border-bottom:1px solid #ece4e5;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#d4202f;margin-bottom:4px;">
            ${escapeHtml(p.platform)}
          </div>
          <a href="${escapeHtml(p.source_url)}" style="font-size:16px;font-weight:600;color:#1b1517;text-decoration:none;line-height:1.35;">
            ${escapeHtml(p.project_name)}
          </a>
          ${meta ? `<div style="font-size:13px;color:#6c6164;margin-top:4px;">${meta}</div>` : ''}
        </td>
      </tr>
    `;
  }).join('');

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;padding:24px 20px;color:#1b1517;background:#ffffff;">
      <div style="border-top:4px solid #d4202f;padding-top:16px;margin-bottom:16px;">
        <h1 style="margin:0;font-size:24px;letter-spacing:-0.03em;">The <span style="color:#d4202f;">AI</span>Trainer</h1>
        <p style="margin:6px 0 0;font-size:14px;color:#6c6164;">
          <strong>${projects.length}</strong> new project${projects.length === 1 ? '' : 's'} found &middot; ${escapeHtml(filterSummary)}
        </p>
      </div>
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        ${rowsHtml}
      </table>
      ${remaining > 0 ? `<p style="font-size:13px;color:#6c6164;margin:16px 0 0;">+ ${remaining} more new project${remaining === 1 ? '' : 's'} available on the board.</p>` : ''}
      <div style="margin-top:24px;">
        <a href="${escapeHtml(SITE_URL)}" style="display:inline-block;background:#d4202f;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;">
          Browse all projects
        </a>
      </div>
      <p style="margin-top:28px;padding-top:16px;border-top:1px solid #ece4e5;font-size:12px;color:#6c6164;">
        You received this email because you enabled daily new-project alerts on The AITrainer.
        <a href="${escapeHtml(SITE_URL)}/?alerts=1" style="color:#d4202f;">Manage or pause alerts</a>.
      </p>
    </div>
  `;

  const text = [
    `The AITrainer — ${projects.length} new project(s)`,
    `Filters: ${filterSummary}`,
    '',
    ...shown.map((p) => {
      const meta = [p.pay, p.raw_location].filter(Boolean).join(' | ');
      return `- [${p.platform}] ${p.project_name}${meta ? ` (${meta})` : ''}\n  ${p.source_url}`;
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

const { data: alerts, error: alertsError } = await db
  .from('email_alerts')
  .select('user_id, email, country_code, role, platform, last_notified_at')
  .eq('enabled', true);

if (alertsError) throw alertsError;

if (!alerts || alerts.length === 0) {
  console.log('Notifikasi email: tidak ada subscriber aktif.');
  process.exit(0);
}

const earliestCutoff = alerts.reduce((minIso, sub) => {
  const candidate = sub.last_notified_at || defaultSinceIso;
  return candidate < minIso ? candidate : minIso;
}, defaultSinceIso);

const { data: recentProjects, error: projError } = await db
  .from('projects')
  .select('id, project_name, platform, task_type, raw_location, country_codes, indonesia_status, pay, source_url, created_at')
  .eq('status', 'open')
  .gt('created_at', earliestCutoff)
  .order('created_at', { ascending: false })
  .limit(500);

if (projError) throw projError;

if (!recentProjects || recentProjects.length === 0) {
  console.log('Notifikasi email: belum ada proyek baru sejak ' + earliestCutoff);
  process.exit(0);
}

let sent = 0;
let skipped = 0;
let failed = 0;

for (const alert of alerts) {
  const since = alert.last_notified_at || defaultSinceIso;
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
