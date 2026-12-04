import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

const ALLOWED = new Set([
  'run_referral',
  'run_news',
  'run_breaking',
  'run_briefing',
  'generate_fb_drafts',
  'generate_studio_pack',
  'generate_all',
  'generate_concepts',
  'render_concept',
]);

export async function POST(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { command, payload = {} } = await request.json();
    if (!ALLOWED.has(command)) {
      return NextResponse.json({ error: 'Command tidak dikenal' }, { status: 400 });
    }

    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('admin_commands')
      .insert({ command, payload, status: 'pending' })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ ok: true, command: data });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
