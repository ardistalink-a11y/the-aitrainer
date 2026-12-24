import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import {
  formatWib,
  getBreakingNews24h,
  getFacebookTelemetry,
  getSupabaseAdmin,
} from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: pauseRow } = await sb.from('admin_heartbeat').select('meta').eq('id', 'fb_automation_state').maybeSingle();
    const pauseMeta = pauseRow?.meta || {};
    const pp = pauseMeta.paused_platforms || {};
    const fbPaused = Boolean(pauseMeta.paused || pp.fb || pp.fb_page);
    const fbPersonalPaused = Boolean(pauseMeta.fb_personal_paused || pp.fb_personal);
    const tiktokPaused = Boolean(pauseMeta.tiktok_paused || pp.tiktok);

    const [
      fb,
      newsRadar,
      totalOpenRes,
      activeRefRes,
      approvalsRes,
      studioRes,
      heartbeatRes,
      commandsRes,
      chatRes,
      alertsRes,
    ] = await Promise.all([
      fbPaused
        ? Promise.resolve({ configured: true, paused: true, pageName: 'Evalora', scheduledCount: 0, runwayDays: 0, earliestWib: 'Dijeda sementara', furthestWib: 'Dijeda sementara', scheduled: [], recentPosts: [], error: null })
        : getFacebookTelemetry(),
      getBreakingNews24h(),
      sb.from('projects').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      sb.from('projects').select('id', { count: 'exact', head: true }).eq('is_referral', true),
      sb.from('admin_approvals').select('*').order('scheduled_for', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false }).limit(40),
      sb.from('admin_studio_packs').select('*').neq('status', 'archived').order('created_at', { ascending: false }).limit(30),
      sb.from('admin_heartbeat').select('*').eq('id', 'local_n8n').maybeSingle(),
      sb.from('admin_commands').select('*').order('created_at', { ascending: false }).limit(12),
      sb.from('admin_chat_messages').select('*').order('created_at', { ascending: false }).limit(30),
      sb.from('admin_alerts').select('*').eq('resolved', false).order('created_at', { ascending: false }).limit(25),
    ]);

    const hb = heartbeatRes.data;
    const lastSeenMs = hb?.last_seen_at ? Date.parse(hb.last_seen_at) : 0;
    const laptopOnline = Boolean(lastSeenMs && Date.now() - lastSeenMs < 95 * 1000);

    const approvals = approvalsRes.data || [];
    const conceptApprovals = approvals.filter((a) => ['concept_pending', 'concept_approved', 'rendering'].includes(a.status));
    const pendingApprovals = approvals.filter((a) => a.status === 'pending');
    const studioPacks = studioRes.data || [];
    const readyStudioPacks = studioPacks.filter((p) => p.status === 'ready');
    const commands = commandsRes.data || [];

    // Live synthesized health alerts + persisted DB alerts (so NOTHING fails silently!)
    const liveAlerts = [];
    if (!fbPaused && fb.error) {
      liveAlerts.push({
        id: 'live-fb-error',
        level: 'error',
        source: 'Facebook Graph API',
        title: 'Koneksi / Token Facebook Page bermasalah',
        detail: String(fb.error),
        created_at: new Date().toISOString(),
        ephemeral: true,
      });
    }
    const pendingCmds = commands.filter((c) => c.status === 'pending');
    if (!laptopOnline && pendingCmds.length > 0) {
      liveAlerts.push({
        id: 'live-laptop-offline-queue',
        level: 'warning',
        source: 'Studio Laptop',
        title: `${pendingCmds.length} perintah menunggu (Studio Laptop sedang offline)`,
        detail: 'Perintah render/konsep akan langsung jalan otomatis begitu laptop dinyalakan.',
        created_at: pendingCmds[0].created_at,
        ephemeral: true,
      });
    }
    const failedFirstComments = fbPaused ? [] : approvals.filter(
      (a) => a.platform === 'fb_page' && a.status === 'executed' && a.first_comment_posted === false && a.scheduled_for && Date.parse(a.scheduled_for) < Date.now() - 20 * 60 * 1000
    );
    if (failedFirstComments.length > 0) {
      liveAlerts.push({
        id: 'live-first-comment-delay',
        level: 'warning',
        source: 'Auto First Comment',
        title: `${failedFirstComments.length} post FB belum terkirim Komentar Pertamanya`,
        detail: 'Pastikan FB_PAGE_ACCESS_TOKEN terbaru sudah dipasang di Vercel & ADMIN_CRON_SECRET sudah dipasang di GitHub Actions.',
        created_at: new Date().toISOString(),
        ephemeral: true,
      });
    }
    const dbAlerts = (alertsRes.data || []).map((a) => ({ ...a, createdWib: formatWib(a.created_at) }));
    const allAlerts = [...liveAlerts.map((a) => ({ ...a, createdWib: formatWib(a.created_at) })), ...dbAlerts];

    return NextResponse.json(
      {
        nowWib: formatWib(Date.now()),
        laptop: {
          online: laptopOnline,
          lastSeenWib: lastSeenMs ? formatWib(lastSeenMs) : 'Belum pernah terhubung',
          meta: hb?.meta || {},
        },
        stats: {
          openJobs: totalOpenRes.count || 0,
          activeReferrals: activeRefRes.count || 0,
          fbScheduled: fb.scheduledCount || 0,
          fbRunwayDays: fb.runwayDays || 0,
          conceptPending: conceptApprovals.filter((a) => a.status === 'concept_pending').length,
          pendingApprovals: pendingApprovals.length,
          readyStudioPacks: readyStudioPacks.length,
          breaking24h: newsRadar.breaking.length,
          alertCount: allAlerts.length,
        },
        fb,
        pausedPlatforms: { fb: fbPaused, fb_page: fbPaused, fb_personal: fbPersonalPaused, tiktok: tiktokPaused },
        approvals,
        studioPacks,
        commands,
        alerts: allAlerts,
        breakingNews: newsRadar.breaking,
        chatMessages: (chatRes.data || []).reverse(),
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0' } }
    );
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
