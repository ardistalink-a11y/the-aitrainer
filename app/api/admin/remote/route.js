import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

const ALLOWED_WORKSPACES = new Set(['EvaloraHub-Social-Automation', 'the-aitrainer']);
const ALLOWED_MODES = new Set(['full', 'readonly']);

export async function GET(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { searchParams } = new URL(request.url);
    const requestedSessionId = (searchParams.get('sessionId') || '').trim();

    let { data: sessions, error: sErr } = await sb
      .from('remote_agent_sessions')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(15);

    if (sErr) throw sErr;

    if (!sessions || sessions.length === 0) {
      const { data: created, error: cErr } = await sb
        .from('remote_agent_sessions')
        .insert({
          title: 'Sesi Remote Utama',
          workspace: 'EvaloraHub-Social-Automation',
          mode: 'full',
          status: 'idle',
        })
        .select()
        .single();
      if (cErr) throw cErr;
      sessions = [created];
    }

    const activeSession =
      sessions.find((s) => s.id === requestedSessionId) || sessions[0];

    const [{ data: messages, error: mErr }, { data: hbRows }] = await Promise.all([
      sb
        .from('remote_agent_messages')
        .select('*')
        .eq('session_id', activeSession.id)
        .order('created_at', { ascending: true })
        .limit(80),
      sb
        .from('remote_agent_heartbeats')
        .select('*')
        .eq('host_id', 'laptop-primary')
        .limit(1),
    ]);

    if (mErr) throw mErr;

    const hb = hbRows?.[0] || null;
    const ageSec = hb?.last_seen_at
      ? Math.max(0, Math.round((Date.now() - Date.parse(hb.last_seen_at)) / 1000))
      : null;

    return NextResponse.json({
      ok: true,
      sessions,
      activeSession,
      messages: messages || [],
      laptop: hb
        ? {
            ...hb,
            ageSec,
            online: ageSec !== null && ageSec <= 50,
          }
        : { online: false, ageSec: null, hostname: 'Laptop belum terdeteksi' },
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const action = String(body.action || '');
    const sb = getSupabaseAdmin();

    if (action === 'new_session') {
      const workspace = ALLOWED_WORKSPACES.has(body.workspace)
        ? body.workspace
        : 'EvaloraHub-Social-Automation';
      const mode = ALLOWED_MODES.has(body.mode) ? body.mode : 'full';
      const { data, error } = await sb
        .from('remote_agent_sessions')
        .insert({ title: 'Sesi Remote Baru', workspace, mode, status: 'idle' })
        .select()
        .single();
      if (error) throw error;
      return NextResponse.json({ ok: true, session: data });
    }

    if (action === 'update_session') {
      const sessionId = String(body.sessionId || '').trim();
      if (!sessionId) return NextResponse.json({ error: 'sessionId wajib diisi' }, { status: 400 });
      const patch = { updated_at: new Date().toISOString() };
      if (ALLOWED_WORKSPACES.has(body.workspace)) patch.workspace = body.workspace;
      if (ALLOWED_MODES.has(body.mode)) patch.mode = body.mode;
      const { data, error } = await sb
        .from('remote_agent_sessions')
        .update(patch)
        .eq('id', sessionId)
        .select()
        .single();
      if (error) throw error;
      return NextResponse.json({ ok: true, session: data });
    }

    if (action === 'send_message') {
      const sessionId = String(body.sessionId || '').trim();
      const content = String(body.content || '').trim();
      if (!sessionId || !content) {
        return NextResponse.json({ error: 'sessionId & content wajib diisi' }, { status: 400 });
      }
      const { data, error } = await sb
        .from('remote_agent_messages')
        .insert({
          session_id: sessionId,
          role: 'user',
          content: content.slice(0, 4000),
          status: 'queued',
        })
        .select()
        .single();
      if (error) throw error;

      await sb
        .from('remote_agent_sessions')
        .update({ status: 'running', updated_at: new Date().toISOString() })
        .eq('id', sessionId);

      return NextResponse.json({ ok: true, message: data });
    }

    if (action === 'resolve_approval') {
      const messageId = String(body.messageId || '').trim();
      const decision = body.decision === 'approve' ? 'approved' : 'denied';
      if (!messageId) return NextResponse.json({ error: 'messageId wajib diisi' }, { status: 400 });
      const { data, error } = await sb
        .from('remote_agent_messages')
        .update({ status: decision, updated_at: new Date().toISOString() })
        .eq('id', messageId)
        .eq('status', 'pending_approval')
        .select()
        .single();
      if (error) throw error;
      return NextResponse.json({ ok: true, message: data });
    }

    if (action === 'delete_session') {
      const sessionId = String(body.sessionId || '').trim();
      if (!sessionId) return NextResponse.json({ error: 'sessionId wajib diisi' }, { status: 400 });
      const { error } = await sb.from('remote_agent_sessions').delete().eq('id', sessionId);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Action tidak dikenal' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
