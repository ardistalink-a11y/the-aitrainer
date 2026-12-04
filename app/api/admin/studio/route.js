import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

export async function PATCH(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id, status } = await request.json();
    if (!id || !['ready', 'posted', 'archived'].includes(status)) {
      return NextResponse.json({ error: 'Invalid id or status' }, { status: 400 });
    }

    const sb = getSupabaseAdmin();
    const patch = {
      status,
      posted_at: status === 'posted' ? new Date().toISOString() : null,
    };
    const { error } = await sb.from('admin_studio_packs').update(patch).eq('id', id);
    if (error) throw error;

    return NextResponse.json({ ok: true, id, status });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    const sb = getSupabaseAdmin();
    const { error } = await sb.from('admin_studio_packs').delete().eq('id', id);
    if (error) throw error;

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
