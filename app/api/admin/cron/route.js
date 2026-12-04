import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import {
  callGeminiRotating,
  formatWib,
  getBreakingNews24h,
  getFacebookTelemetry,
  getHighPayUnreferredJobs,
  getSupabaseAdmin,
  processPendingFirstComments,
  sendEmailAlert,
} from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

function isAuthorizedCron(request) {
  if (isAuthenticatedRequest()) return true;
  const secret = (process.env.CRON_SECRET || process.env.ADMIN_PIN || '').trim();
  if (!secret) return false;
  const auth = request.headers.get('authorization') || '';
  const q = new URL(request.url).searchParams.get('secret') || '';
  return auth === `Bearer ${secret}` || q === secret;
}

export async function GET(request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const urlObj = new URL(request.url);
    const force = urlObj.searchParams.get('force') === '1';
    const commentsOnly = urlObj.searchParams.get('comments_only') === '1';
    const sb = getSupabaseAdmin();
    // Always post any due Facebook First Comments first (24/7 Cloud automation!)
    const firstCommentRun = await processPendingFirstComments().catch((e) => ({ posted: 0, error: e.message }));
    if (commentsOnly) {
      return NextResponse.json({ ok: true, mode: 'comments_only', firstCommentRun });
    }
    const [fb, highPay, newsRadar, hbRes, pendingRes] = await Promise.all([
      getFacebookTelemetry(),
      getHighPayUnreferredJobs(8),
      getBreakingNews24h(),
      sb.from('admin_heartbeat').select('*').eq('id', 'local_n8n').maybeSingle(),
      sb.from('admin_approvals').select('id, kind, title').eq('status', 'pending'),
    ]);

    const lowQueue = (fb.runwayDays || 0) < 2;
    const hasPending = (pendingRes.data || []).length > 0;
    const hasBreaking = newsRadar.breaking.length > 0;
    const topCuan = highPay.filter((j) => j.maxHourly >= 90).slice(0, 5);

    // Only email proactively if forced (daily briefing) OR an important alert condition is active
    if (!force && !lowQueue && !hasPending && !hasBreaking) {
      return NextResponse.json({ ok: true, emailed: false, reason: 'Semua aman, tidak perlu spam email.' });
    }

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://evalorahub.vercel.app').replace(/\/+$/, '');
    const telemetry = {
      nowWib: formatWib(Date.now()),
      fbScheduledCount: fb.scheduledCount || 0,
      fbRunwayDays: fb.runwayDays || 0,
      fbFurthestWib: fb.furthestWib,
      lowQueueWarning: lowQueue,
      recentTopPost: (fb.recentPosts || []).sort((a, b) => (b.likes + b.comments * 2 + b.shares * 3) - (a.likes + a.comments * 2 + a.shares * 3))[0] || null,
      pendingApprovals: pendingRes.data || [],
      breakingNews24h: newsRadar.breaking.slice(0, 4),
      topHighPayUnreferredJobs: topCuan.map((j) => ({ platform: j.platform, title: j.project_name, pay: j.pay, url: j.source_url })),
      dashboardUrl: `${siteUrl}/admin`,
    };

    const prompt = [
      'Kamu adalah EvaloraHub AI Co-Pilot 24/7 yang mengirim email briefing/alert proaktif bernilai tinggi (Bahasa Indonesia santai-profesional, bukan angka kaku).',
      'Sertakan insight yang benar-benar membantu cuan & pertumbuhan: kondisi antrean FB (peringatkan jika < 2 hari), performa post terbaik, rekomendasi top job gaji tinggi ($90+/hr) untuk segera dipasang link referral, Breaking News terbaru, dan tombol jelas menuju Dashboard Co-Pilot.',
      'Data live: ' + JSON.stringify(telemetry, null, 2),
      'Return STRICT JSON: { "subject": "...", "html_body": "HTML email modern inline CSS (#F8FAFC background, kartu putih #FFFFFF, tombol biru besar ke ' + telemetry.dashboardUrl + ')" }',
    ].join('\n');

    const raw = await callGeminiRotating(prompt, { temperature: 0.45, jsonMode: true });
    const report = JSON.parse(raw);
    const mailRes = await sendEmailAlert(report.subject, report.html_body);

    await sb.from('admin_heartbeat').upsert({
      id: 'cloud_monitor',
      last_seen_at: new Date().toISOString(),
      meta: { emailed: mailRes.ok, subject: report.subject, fbScheduled: fb.scheduledCount || 0 },
    });

    return NextResponse.json({ ok: true, emailed: mailRes.ok, subject: report.subject, telemetry });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
