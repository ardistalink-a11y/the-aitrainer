import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id, action } = await request.json();
    if (!id || !['approve', 'reject'].includes(action)) {
      return NextResponse.json({ error: 'Invalid id or action' }, { status: 400 });
    }

    const sb = getSupabaseAdmin();
    const { data: item, error: fetchErr } = await sb
      .from('admin_approvals')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !item) {
      return NextResponse.json({ error: 'Approval item not found' }, { status: 404 });
    }

    const newStatus = action === 'approve' ? 'approved' : 'rejected';
    await sb
      .from('admin_approvals')
      .update({ status: newStatus, decided_at: new Date().toISOString() })
      .eq('id', id);

    // Queue resume command for local n8n bridge if this approval came from n8n
    if (item.resume_url) {
      await sb.from('admin_commands').insert({
        command: 'resume_approval',
        payload: {
          approval_id: item.id,
          resume_url: item.resume_url,
          action,
        },
        status: 'pending',
      });
    }

    return NextResponse.json({ ok: true, id, status: newStatus });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
