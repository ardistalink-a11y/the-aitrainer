import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import {
  callGeminiRotating,
  formatWib,
  getBreakingNews24h,
  getFacebookTelemetry,
  getHighPayUnreferredJobs,
  getSupabaseAdmin,
} from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { message } = await request.json();
    const userText = String(message || '').trim();
    if (!userText) {
      return NextResponse.json({ error: 'Pesan tidak boleh kosong' }, { status: 400 });
    }

    const sb = getSupabaseAdmin();

    // Save user message + gather live telemetry in parallel
    const [, fb, highPay, newsRadar, hbRes, pendingRes, histRes] = await Promise.all([
      sb.from('admin_chat_messages').insert({ role: 'user', content: userText }),
      getFacebookTelemetry(),
      getHighPayUnreferredJobs(12),
      getBreakingNews24h(),
      sb.from('admin_heartbeat').select('*').eq('id', 'local_n8n').maybeSingle(),
      sb.from('admin_approvals').select('id, kind, title, status, created_at').eq('status', 'pending').limit(10),
      sb.from('admin_chat_messages').select('role, content').order('created_at', { ascending: false }).limit(10),
    ]);

    const lastSeenMs = hbRes.data?.last_seen_at ? Date.parse(hbRes.data.last_seen_at) : 0;
    const laptopOnline = Boolean(lastSeenMs && Date.now() - lastSeenMs < 95 * 1000);

    const liveContext = {
      nowWib: formatWib(Date.now()),
      laptopN8n: { online: laptopOnline, lastSeenWib: lastSeenMs ? formatWib(lastSeenMs) : 'Belum terhubung' },
      facebook: {
        scheduledCount: fb.scheduledCount || 0,
        runwayDays: fb.runwayDays || 0,
        earliestWib: fb.earliestWib,
        furthestWib: fb.furthestWib,
        recentPostsPerformance: (fb.recentPosts || []).slice(0, 8),
      },
      pendingApprovals: pendingRes.data || [],
      topHighPayJobsWithoutReferral: highPay.slice(0, 10).map((j) => ({
        platform: j.platform,
        title: j.project_name,
        pay: j.pay,
        url: j.source_url,
      })),
      breakingNewsLast24h: newsRadar.breaking.slice(0, 5),
    };

    const historyText = (histRes.data || [])
      .reverse()
      .map((m) => `${m.role === 'user' ? 'Owner' : 'Co-Pilot'}: ${m.content}`)
      .join('\n');

    const systemInstruction = [
      'Kamu adalah EvaloraHub AI Co-Pilot — asisten pertumbuhan & operasional pribadi 24/7 milik owner EvaloraHub (https://evalorahub.vercel.app).',
      'Gaya bicara: Bahasa Indonesia santai-profesional, cerdas, proaktif, langsung ke inti & berdampak nyata (bukan robot kaku dan bukan laporan angka membosankan).',
      'Tugas utamamu:',
      '1. Bantu owner memaksimalkan cuan referral (rekomendasikan job gaji tertinggi dari data live yang belum dipasang referral).',
      '2. Analisa performa Facebook Page (bandingkan likes/comments/shares postingan terbaru, identifikasi pola topik paling ramai, dan beri saran judul/angle konkret).',
      '3. Pantau jadwal 5 hari FB, antrean approval, Breaking News, dan status n8n laptop.',
      '4. Jika owner minta ide konten atau draft, langsung buatkan dalam English global bergaya The Verge/Bloomberg (tanpa gimmick AI Plot Twist/Fun Fact dan tanpa bocorkan nama platform pada post referral).',
      'Selalu rujuk data LIVE yang diberikan — jangan mengarang angka.',
    ].join('\n');

    const prompt = [
      '=== LIVE TELEMETRY EVALORAHUB ===',
      JSON.stringify(liveContext, null, 2),
      '',
      '=== RIWAYAT CHAT TERAKHIR ===',
      historyText || '(Percakapan baru)',
      '',
      '=== PESAN OWNER SEKARANG ===',
      userText,
    ].join('\n');

    const reply = await callGeminiRotating(prompt, { temperature: 0.65, systemInstruction });

    const { data: savedReply } = await sb
      .from('admin_chat_messages')
      .insert({ role: 'assistant', content: reply })
      .select()
      .single();

    return NextResponse.json({
      ok: true,
      reply,
      message: savedReply,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE() {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const sb = getSupabaseAdmin();
    await sb.from('admin_chat_messages').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
