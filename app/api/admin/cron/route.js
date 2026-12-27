import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import {
  callGeminiRotating,
  formatWib,
  getBreakingNews24h,
  getFacebookTelemetry,
  getHighPayUnreferredJobs,
  getSupabaseAdmin,
  logAdminAlert,
  processPendingFirstComments,
  sendEmailAlert,
} from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

const MIN_RUNWAY_DAYS = 3;
const MAX_STOCK_DAYS = 14;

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
    const { data: fbPauseRow } = await sb.from('admin_heartbeat').select('meta').eq('id', 'fb_automation_state').maybeSingle();
    const pauseMeta = fbPauseRow?.meta || {};
    const pp = pauseMeta.paused_platforms || {};
    const fbPaused = Boolean(pauseMeta.paused || pp.fb || pp.fb_page);
    const fbPersonalPaused = Boolean(pauseMeta.fb_personal_paused || pp.fb_personal);
    const tiktokPaused = Boolean(pauseMeta.tiktok_paused || pp.tiktok);

    // 1. Always post any due Facebook Opsi B Referral First Comments (24/7 Cloud!) unless paused
    const firstCommentRun = fbPaused
      ? { posted: 0, paused: true }
      : await processPendingFirstComments().catch((e) => ({ posted: 0, error: e.message }));
    if (commentsOnly) {
      return NextResponse.json({ ok: true, mode: 'comments_only', fbPaused, firstCommentRun });
    }

    // 2. Full 24/7 System Telemetry Audit (works even when laptop is OFF!)
    const [fb, highPay, newsRadar, hbRes, remoteHbRes, approvalsRes, studioRes, cmdsRes, alertsRes] = await Promise.all([
      fbPaused
        ? Promise.resolve({ configured: true, paused: true, scheduledCount: 0, runwayDays: 0, furthestWib: 'Dijeda sementara', error: null })
        : getFacebookTelemetry(),
      getHighPayUnreferredJobs(6),
      getBreakingNews24h(),
      sb.from('admin_heartbeat').select('*').eq('id', 'local_n8n').maybeSingle(),
      sb.from('remote_agent_heartbeats').select('*').eq('host_id', 'laptop-primary').maybeSingle(),
      sb.from('admin_approvals').select('id, platform, status, title, scheduled_for, first_comment_posted').in('status', ['concept_pending', 'concept_approved', 'rendering', 'pending', 'executed']).order('created_at', { ascending: false }).limit(80),
      sb.from('admin_studio_packs').select('id, platform, media_format, status').eq('status', 'ready'),
      sb.from('admin_commands').select('id, command, status, payload, created_at').in('status', ['pending', 'running']).order('created_at', { ascending: false }).limit(10),
      sb.from('admin_alerts').select('id, level, source, title, detail, created_at').eq('resolved', false).order('created_at', { ascending: false }).limit(15),
    ]);

    const allApprovals = approvalsRes.data || [];
    const conceptPending = allApprovals.filter((a) => a.status === 'concept_pending');
    const stage2Pending = allApprovals.filter((a) => a.status === 'pending');
    const renderingItems = allApprovals.filter((a) => ['concept_approved', 'rendering'].includes(a.status));
    const delayedComments = fbPaused ? [] : allApprovals.filter(
      (a) => a.platform === 'fb_page' && a.status === 'executed' && a.first_comment_posted === false && a.scheduled_for && Date.parse(a.scheduled_for) < Date.now() - 20 * 60 * 1000
    );

    const activeCmds = cmdsRes.data || [];
    const stuckCmds = activeCmds.filter((c) => Date.now() - Date.parse(c.created_at) > 45 * 60 * 1000);
    const unresolvedAlerts = alertsRes.data || [];

    const lastSeenMs = Math.max(
      hbRes.data?.last_seen_at ? Date.parse(hbRes.data.last_seen_at) : 0,
      remoteHbRes.data?.last_seen_at ? Date.parse(remoteHbRes.data.last_seen_at) : 0
    );
    const laptopOnline = Boolean(lastSeenMs && Date.now() - lastSeenMs < 120 * 1000);

    // Fallback estimate from executed DB schedule if Graph API token is temporarily invalidated
    const dbFutureFb = allApprovals
      .filter((a) => a.platform === 'fb_page' && a.status === 'executed' && a.scheduled_for && Date.parse(a.scheduled_for) > Date.now())
      .map((a) => Date.parse(a.scheduled_for))
      .sort((a, b) => a - b);
    const dbFurthestMs = dbFutureFb.length ? dbFutureFb[dbFutureFb.length - 1] : 0;
    const dbRunwayDays = dbFurthestMs ? Math.round(((dbFurthestMs - Date.now()) / 86400000) * 10) / 10 : 0;

    const effectiveScheduledCount = (fb.error || fbPaused) ? dbFutureFb.length : Number(fb.scheduledCount || 0);
    const effectiveFurthestWib = (fb.error || fbPaused) ? (dbFurthestMs ? formatWib(dbFurthestMs) : 'Dijeda sementara') : (fb.furthestWib || 'Belum ada');
    const runwayDays = (fb.error || fbPaused) ? dbRunwayDays : Number(fb.runwayDays || 0);
    // Never auto-queue a 7-day generation batch when FB Graph API is paused or merely reporting an auth error!
    const lowStock = !fbPaused && !fb.error && runwayDays < MIN_RUNWAY_DAYS;
    const stockCapped = runwayDays >= MAX_STOCK_DAYS;

    // 3. Auto-Queue Stock Replenishment (Anti-Flood Hard Guard: max 3 days, 12h cooldown, zero pending/rendering)
    let autoQueuedDays = 0;
    const hasGenCmd = activeCmds.some((c) => c.command === 'generate_concepts');
    const twelveHoursAgoIso = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
    const { data: recentGenCmds } = await sb
      .from('admin_commands')
      .select('id')
      .eq('command', 'generate_concepts')
      .gte('created_at', twelveHoursAgoIso)
      .limit(1);
    const recentlyQueued = (recentGenCmds || []).length > 0;
    if (lowStock && !stockCapped && !hasGenCmd && !recentlyQueued && conceptPending.length === 0 && stage2Pending.length === 0 && renderingItems.length === 0) {
      const targetAddDays = 3;
      const { error: qErr } = await sb.from('admin_commands').insert({
        command: 'generate_concepts',
        payload: { days: targetAddDays, scope: 'all', source: 'cloud_watchdog' },
        status: 'pending',
      });
      if (!qErr) autoQueuedDays = targetAddDays;
    }

    // 4. Compile Faults & Action Tickets for Antigravity Laptop Chief Editor
    const issues = [];
    if (fb.error) issues.push(`Facebook Graph API error: ${fb.error}`);
    if (lowStock) issues.push(`Stok jadwal FB menipis (${runwayDays} hari < minimal ${MIN_RUNWAY_DAYS} hari)${autoQueuedDays ? ` -> sudah auto-queue draft ${autoQueuedDays} hari untuk dieksekusi begitu laptop nyala!` : ''}`);
    if (delayedComments.length > 0) issues.push(`${delayedComments.length} post FB belum terkirim First Comment referral-nya`);
    if (stuckCmds.length > 0) issues.push(`${stuckCmds.length} perintah admin antre > 45 menit (menunggu laptop nyala)`);
    if (unresolvedAlerts.length > 0) issues.push(`${unresolvedAlerts.length} alert error aktif di /admin`);

    const needsLaptopWork = lowStock || conceptPending.length > 0 || stage2Pending.length > 0 || activeCmds.length > 0 || issues.length > 0;

    // Persist Watchdog Ticket in Supabase so Antigravity picks it up automatically on laptop wake!
    const watchdogPayload = {
      checked_at_wib: formatWib(Date.now()),
      policy: { min_days: MIN_RUNWAY_DAYS, max_days: MAX_STOCK_DAYS },
      laptop_online: laptopOnline,
      laptop_last_seen_wib: lastSeenMs ? formatWib(lastSeenMs) : 'Belum tercatat',
      fb_scheduled_count: effectiveScheduledCount,
      fb_runway_days: runwayDays,
      fb_furthest_wib: effectiveFurthestWib,
      paused_platforms: { fb: fbPaused, fb_page: fbPaused, fb_personal: fbPersonalPaused, tiktok: tiktokPaused },
      low_stock: lowStock,
      stock_capped: stockCapped,
      auto_queued_days: autoQueuedDays,
      approval1_pending: conceptPending.length,
      approval2_pending: stage2Pending.length,
      rendering_count: renderingItems.length,
      studio_ready_count: (studioRes.data || []).length,
      active_commands: activeCmds.length,
      issues,
      needs_laptop_work: needsLaptopWork,
    };

    await sb.from('admin_heartbeat').upsert({
      id: 'cloud_watchdog',
      last_seen_at: new Date().toISOString(),
      meta: watchdogPayload,
    });

    if (fb.error) {
      await logAdminAlert({ level: 'error', source: 'Cloud Watchdog', title: 'Gangguan Koneksi Facebook Graph API', detail: fb.error });
    }

    // 5. Email User (`ardistalink@gmail.com`) if daily morning briefing (`force=1`) OR any low-stock/fault/pending condition
    const shouldEmail = force || lowStock || issues.length > 0 || conceptPending.length > 0 || stage2Pending.length > 0;
    if (!shouldEmail) {
      return NextResponse.json({ ok: true, emailed: false, reason: 'Semua stok (>= 3 hari) & sistem sehat, tidak perlu kirim email.', watchdog: watchdogPayload });
    }

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://evalorahub.vercel.app').replace(/\/+$/, '');
    const telemetry = {
      ...watchdogPayload,
      firstCommentRun,
      unresolvedAlerts: unresolvedAlerts.slice(0, 5),
      topHighPayJobs: highPay.filter((j) => j.maxHourly >= 90).slice(0, 3).map((j) => ({ platform: j.platform, title: j.project_name, pay: j.pay })),
      breakingNewsCount: newsRadar.breaking.length,
      dashboardUrl: `${siteUrl}/admin`,
    };

    const statusTag = issues.length > 0 ? 'PERHATIAN' : 'SEHAT';
    const prompt = [
      'Kamu adalah EvaloraHub AI Watchdog 24/7 yang melaporkan kondisi stok konten (aturan: minimal 3 hari, maksimal 14 hari), gangguan sistem, dan tugas yang sudah di-antrekan ke Antigravity laptop.',
      'Tulis dalam Bahasa Indonesia yang ringkas, jelas, mudah dibaca di HP maupun oleh Google Gemini App (Gmail extension).',
      `WAJIB awali subject dengan: "[EvaloraHub AI Watchdog · ${statusTag}] " diikuti ringkasan 4-7 kata.`,
      'Sertakan blok ringkas: (1) Status Stok & Jadwal FB (berapa hari aman dari target 3-14 hari), (2) Gangguan / Error (atau "0 Gangguan" jika bersih), (3) Status Laptop & Antrean Otomatis yang akan langsung dikerjakan Antigravity begitu laptop menyala, (4) Tombol menuju /admin.',
      'Data live: ' + JSON.stringify(telemetry, null, 2),
      'Return STRICT JSON: { "subject": "[EvaloraHub AI Watchdog · ...] ...", "html_body": "HTML email modern rapi inline CSS (#F6F1E7 warm cream background, kartu putih #FFFDF9, aksen #0F6B48 & #0D0D0D)" }',
    ].join('\n');

    let report;
    try {
      const raw = await callGeminiRotating(prompt, { temperature: 0.35, jsonMode: true });
      report = JSON.parse(raw);
    } catch {
      report = {
        subject: `[EvaloraHub AI Watchdog · ${statusTag}] Stok FB ${runwayDays} hari · ${issues.length} catatan`,
        html_body: `<div style="font-family:sans-serif;background:#F6F1E7;padding:20px;color:#0D0D0D"><div style="background:#FFFDF9;border-radius:16px;padding:20px;max-width:600px;margin:auto;border:1px solid #E8DFD1"><h2>EvaloraHub AI Watchdog (${telemetry.checked_at_wib})</h2><p><b>Jadwal FB Page:</b> ${effectiveScheduledCount} post (aman ${runwayDays} hari; target min ${MIN_RUNWAY_DAYS} / maks ${MAX_STOCK_DAYS} hari)</p><p><b>Antrean:</b> Approval 1: ${conceptPending.length} · Approval 2: ${stage2Pending.length} · Studio Ready: ${(studioRes.data || []).length}</p><p><b>Laptop:</b> ${laptopOnline ? 'ONLINE' : 'OFFLINE'} (terakhir: ${telemetry.laptop_last_seen_wib})</p><p><b>Catatan/Gangguan:</b> ${issues.length ? issues.join(' | ') : 'Tidak ada gangguan (0 error).'}</p><p><a href="${telemetry.dashboardUrl}" style="display:inline-block;padding:10px 16px;background:#0D0D0D;color:#FFFDF9;border-radius:10px;text-decoration:none;font-weight:700">Buka EvaloraStudio Admin</a></p></div></div>`,
      };
    }

    if (!String(report.subject || '').includes('[EvaloraHub')) {
      report.subject = `[EvaloraHub AI Watchdog · ${statusTag}] ${report.subject || 'Laporan Kondisi Sistem'}`;
    }

    const mailRes = await sendEmailAlert(report.subject, report.html_body);

    await sb.from('admin_heartbeat').upsert({
      id: 'cloud_monitor',
      last_seen_at: new Date().toISOString(),
      meta: { emailed: mailRes.ok, subject: report.subject, fbScheduled: fb.scheduledCount || 0, runwayDays, issuesCount: issues.length },
    });

    return NextResponse.json({ ok: true, emailed: mailRes.ok, subject: report.subject, watchdog: watchdogPayload });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
