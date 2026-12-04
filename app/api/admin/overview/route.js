import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import {
  formatWib,
  getBreakingNews24h,
  getFacebookTelemetry,
  getHighPayUnreferredJobs,
  getSupabaseAdmin,
} from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sb = getSupabaseAdmin();

    const [
      fb,
      highPayJobs,
      newsRadar,
      totalOpenRes,
      activeRefRes,
      approvalsRes,
      studioRes,
      heartbeatRes,
      commandsRes,
      chatRes,
    ] = await Promise.all([
      getFacebookTelemetry(),
      getHighPayUnreferredJobs(20),
      getBreakingNews24h(),
      sb.from('projects').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      sb.from('projects').select('id, platform, project_name, pay, referral_url').eq('is_referral', true).order('created_at', { ascending: false }).limit(50),
      sb.from('admin_approvals').select('*').order('scheduled_for', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false }).limit(40),
      sb.from('admin_studio_packs').select('*').neq('status', 'archived').order('created_at', { ascending: false }).limit(30),
      sb.from('admin_heartbeat').select('*').eq('id', 'local_n8n').maybeSingle(),
      sb.from('admin_commands').select('*').order('created_at', { ascending: false }).limit(12),
      sb.from('admin_chat_messages').select('*').order('created_at', { ascending: false }).limit(30),
    ]);

    const hb = heartbeatRes.data;
    const lastSeenMs = hb?.last_seen_at ? Date.parse(hb.last_seen_at) : 0;
    const laptopOnline = Boolean(lastSeenMs && Date.now() - lastSeenMs < 95 * 1000);

    const approvals = approvalsRes.data || [];
    const conceptApprovals = approvals.filter((a) => ['concept_pending', 'concept_approved', 'rendering'].includes(a.status));
    const pendingApprovals = approvals.filter((a) => a.status === 'pending');
    const studioPacks = studioRes.data || [];
    const readyStudioPacks = studioPacks.filter((p) => p.status === 'ready');

    return NextResponse.json({
      nowWib: formatWib(Date.now()),
      laptop: {
        online: laptopOnline,
        lastSeenWib: lastSeenMs ? formatWib(lastSeenMs) : 'Belum pernah terhubung',
        meta: hb?.meta || {},
      },
      stats: {
        openJobs: totalOpenRes.count || 0,
        activeReferrals: (activeRefRes.data || []).length,
        fbScheduled: fb.scheduledCount || 0,
        fbRunwayDays: fb.runwayDays || 0,
        conceptPending: conceptApprovals.filter((a) => a.status === 'concept_pending').length,
        pendingApprovals: pendingApprovals.length,
        readyStudioPacks: readyStudioPacks.length,
        breaking24h: newsRadar.breaking.length,
      },
      fb,
      highPayJobs,
      activeReferralList: activeRefRes.data || [],
      approvals,
      studioPacks,
      commands: commandsRes.data || [],
      breakingNews: newsRadar.breaking,
      chatMessages: (chatRes.data || []).reverse(),
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
