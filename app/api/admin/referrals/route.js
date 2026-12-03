import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

const REF_PARAMS = new Set([
  'referralcode', 'referral_code', 'ref', 'refcode', 'r', 'via', 'gh_src',
  'lever-source', 'source', 'invite', 'invitecode', 'referrer', 'utm_source',
  'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid',
]);

function extractHints(rawUrl) {
  const str = String(rawUrl || '').trim();
  let parsed;
  try {
    parsed = new URL(str);
  } catch {
    return [];
  }
  const clean = new URL(parsed.href);
  clean.hash = '';
  for (const k of [...clean.searchParams.keys()]) {
    if (REF_PARAMS.has(k.toLowerCase()) || k.toLowerCase().startsWith('utm_')) {
      clean.searchParams.delete(k);
    }
  }
  const host = clean.hostname.toLowerCase();
  const path = clean.pathname;
  const hints = [
    { eq: clean.href.replace(/\/$/, '') },
    { eq: clean.href },
  ];
  const mercor = path.match(/(list_[A-Za-z0-9_-]{8,})/);
  if (mercor) hints.push({ ilike: `%${mercor[1]}%` });
  const uuid = (path + ' ' + clean.search).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (uuid) hints.push({ ilike: `%${uuid[0]}%` });
  const jobId = clean.searchParams.get('jobId') || clean.searchParams.get('jobPostingId');
  if (jobId) hints.push({ ilike: `%${jobId}%` });
  if (path.length > 6 && path !== '/') {
    hints.push({ ilike: `%${host}${path.replace(/\/$/, '')}%` });
  }
  return hints;
}

export async function POST(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { projectId, referralUrl } = await request.json();
    const url = String(referralUrl || '').trim();
    if (!/^https?:\/\//i.test(url)) {
      return NextResponse.json({ error: 'Link referral harus diawali http:// atau https://' }, { status: 400 });
    }

    const sb = getSupabaseAdmin();
    let target = null;

    if (projectId) {
      const { data } = await sb.from('projects').select('id, platform, project_name, pay').eq('id', projectId).maybeSingle();
      target = data;
    } else {
      for (const h of extractHints(url)) {
        const q = sb.from('projects').select('id, platform, project_name, pay').limit(1);
        const { data } = h.eq ? await q.eq('source_url', h.eq) : await q.ilike('source_url', h.ilike);
        if (data?.length) {
          target = data[0];
          break;
        }
      }
    }

    if (!target) {
      return NextResponse.json(
        { error: 'Job tidak ditemukan otomatis di database EvaloraHub. Coba pilih langsung dari daftar Radar Cuan.' },
        { status: 404 }
      );
    }

    const { error: upErr } = await sb
      .from('projects')
      .update({ referral_url: url, is_referral: true })
      .eq('id', target.id);

    if (upErr) throw upErr;

    return NextResponse.json({
      ok: true,
      matched: target,
      message: `Link referral berhasil dipasang di Website EvaloraHub untuk ${target.platform}: ${target.project_name}!`,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
