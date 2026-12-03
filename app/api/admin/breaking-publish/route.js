import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import { callGeminiRotating, getSupabaseAdmin } from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const story = await request.json();
    if (!story?.title) {
      return NextResponse.json({ error: 'Missing story title' }, { status: 400 });
    }

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://evalorahub.vercel.app').replace(/\/+$/, '');
    const prompt = [
      'You are the breaking AI news desk for EvaloraHub writing in crisp, authoritative global English (Bloomberg / The Verge style).',
      'Rewrite this BREAKING AI story 100% originally (no gimmick labels like Plot Twist or Fun Fact — go straight to headline and facts).',
      'Story: ' + JSON.stringify({ title: story.title, source: story.source, summary: story.summary || '', url: story.url || '' }),
      'Return STRICT JSON:',
      '{',
      '  "web_title": "Clear breaking headline (max 90 chars)",',
      '  "web_summary": "Crisp 2-sentence summary (max 200 chars)",',
      '  "web_content": "3 crisp Markdown paragraphs explaining what happened and why it matters to AI builders & evaluators.",',
      '  "facebook_post": "450-850 chars. Start directly with the headline on line 1, then 2-3 crisp informative paragraphs + 1 sharp question. NO mention of first comment."',
      '}',
    ].join('\n');

    const raw = await callGeminiRotating(prompt, { temperature: 0.55, jsonMode: true });
    const copy = JSON.parse(raw);

    // 1. Publish to Supabase news_posts (Website EvaloraHub News tab)
    const sb = getSupabaseAdmin();
    const { data: webPost, error: webErr } = await sb
      .from('news_posts')
      .insert({
        title: copy.web_title,
        summary: copy.web_summary,
        content: copy.web_content,
        tag: 'Breaking',
        source_name: 'EvaloraHub Breaking',
        source_url: story.url || null,
        image_url: story.image || null,
        is_breaking: true,
        status: 'published',
        published_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (webErr) throw webErr;

    // 2. Publish directly to Facebook Page from Cloud (works even when laptop is OFF!)
    let fbResult = { ok: false, note: 'FB token not configured' };
    const pageId = (process.env.FB_PAGE_ID || '').trim();
    const token = (process.env.FB_PAGE_ACCESS_TOKEN || '').trim();
    if (pageId && token) {
      const fullCaption = `${copy.facebook_post}\n\n🔗 Read more & explore daily AI training roles: ${siteUrl}/?tab=news`;
      const endpoint = story.image ? `https://graph.facebook.com/v21.0/${pageId}/photos` : `https://graph.facebook.com/v21.0/${pageId}/feed`;
      const payload = story.image
        ? { url: story.image, caption: fullCaption, message: fullCaption, access_token: token }
        : { message: fullCaption, access_token: token };
      const fbRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => r.json());
      fbResult = fbRes.id || fbRes.post_id ? { ok: true, id: fbRes.post_id || fbRes.id } : { ok: false, error: fbRes.error?.message };
    }

    return NextResponse.json({
      ok: true,
      webPost,
      fbResult,
      headline: copy.web_title,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
