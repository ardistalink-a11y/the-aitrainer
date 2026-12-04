import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import { getSupabaseAdmin, logAdminAlert } from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('admin_alerts')
      .select('*')
      .eq('resolved', false)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) throw error;
    return NextResponse.json({ ok: true, alerts: data || [] });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { action, id, level, source, title, detail } = await request.json();
    const sb = getSupabaseAdmin();

    if (action === 'resolve' && id) {
      await sb
        .from('admin_alerts')
        .update({ resolved: true, resolved_at: new Date().toISOString() })
        .eq('id', id);
      return NextResponse.json({ ok: true, resolvedId: id });
    }

    if (action === 'resolve_all') {
      await sb
        .from('admin_alerts')
        .update({ resolved: true, resolved_at: new Date().toISOString() })
        .eq('resolved', false);
      return NextResponse.json({ ok: true, resolvedAll: true });
    }

    if (action === 'test') {
      const res = await logAdminAlert({
        level: 'info',
        source: 'Tes Notifikasi',
        title: 'Notifikasi EvaloraHub Studio aktif!',
        detail: 'Setiap kali ada error FB, render gagal, token bermasalah, atau stok menipis, peringatan langsung muncul di sini & di HP kamu.',
      });
      return NextResponse.json({ ok: true, tested: true, id: res.id });
    }

    if (action === 'create' && title) {
      const res = await logAdminAlert({ level: level || 'error', source: source || 'admin', title, detail: detail || '' });
      return NextResponse.json({ ok: true, id: res.id });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
