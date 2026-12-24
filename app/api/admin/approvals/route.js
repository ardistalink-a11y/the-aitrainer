import { NextResponse } from 'next/server';
import { isAuthenticatedRequest } from '../../../../lib/adminAuth';
import { getSupabaseAdmin, logAdminAlert } from '../../../../lib/adminServer';

export const dynamic = 'force-dynamic';

async function scheduleSingleFbPhoto({ imageUrl, caption, scheduledForIso }) {
  const pageId = process.env.FB_PAGE_ID;
  const token = process.env.FB_PAGE_ACCESS_TOKEN;
  if (!pageId || !token) {
    throw new Error('FB_PAGE_ID atau FB_PAGE_ACCESS_TOKEN belum diset di Vercel.');
  }

  // Meta requires scheduled_publish_time to be between +10 minutes and +30 days from now
  const nowSec = Math.floor(Date.now() / 1000);
  const targetSec = scheduledForIso ? Math.floor(Date.parse(scheduledForIso) / 1000) : nowSec + 1200;
  const safeSchedSec = Math.max(nowSec + 900, Number.isFinite(targetSec) ? targetSec : nowSec + 1200);

  const form = new URLSearchParams();
  form.set('url', imageUrl);
  form.set('caption', caption || '');
  form.set('published', 'false');
  form.set('scheduled_publish_time', String(safeSchedSec));
  form.set('access_token', token);

  const res = await fetch(`https://graph.facebook.com/v21.0/${pageId}/photos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error?.message || `FB Graph API HTTP ${res.status}`);
  }
  return {
    fbPostId: data.post_id || data.id || null,
    scheduledUnix: safeSchedSec,
  };
}

export async function POST(request) {
  if (!isAuthenticatedRequest()) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id, action, caption, first_comment, scheduled_for, style, reject_target, reject_reason } = await request.json();
    if (!id || !['approve', 'approve_concept', 'rerender_style', 'reject', 'update'].includes(action)) {
      return NextResponse.json({ error: 'Invalid id or action' }, { status: 400 });
    }

    const sb = getSupabaseAdmin();
    const { data: item, error: fetchErr } = await sb
      .from('admin_approvals')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !item) {
      return NextResponse.json({ error: 'Konten tidak ditemukan' }, { status: 404 });
    }

    if (action === 'update') {
      const patch = {};
      if (typeof caption === 'string') patch.caption = caption;
      if (typeof scheduled_for === 'string' && scheduled_for) patch.scheduled_for = scheduled_for;
      await sb.from('admin_approvals').update(patch).eq('id', id);
      return NextResponse.json({ ok: true, id, updated: true });
    }

    if (action === 'rerender_style') {
      const nextOutline = {
        ...(item.concept_outline || {}),
        ...(typeof reject_reason === 'string' && reject_reason.trim() ? { visual_feedback: reject_reason.trim() } : {}),
      };
      await sb.from('admin_approvals').update({ concept_outline: nextOutline }).eq('id', id);
      const payload = { approval_id: item.id, platform: item.platform };
      if (typeof style === 'string' && style) payload.style = style;
      await sb.from('admin_commands').insert({
        command: 'rerender_style',
        payload,
        status: 'pending',
      });
      return NextResponse.json({ ok: true, id, queuedRerender: true });
    }

    if (action === 'reject') {
      const target = ['poster', 'content', 'both'].includes(reject_target) ? reject_target : 'content';
      const reason = typeof reject_reason === 'string' ? reject_reason.trim() : '';
      const curOutline = item.concept_outline || {};

      // Reject POSTER ONLY -> Keep approved content/caption, log visual feedback, & immediately re-render new visual!
      if (target === 'poster') {
        const nextOutline = {
          ...curOutline,
          visual_feedback: reason || 'User rejected previous visual style; try a fresh different visual.',
          rejected_styles: [...(curOutline.rejected_styles || []), curOutline.render_style].filter(Boolean),
        };
        await sb
          .from('admin_approvals')
          .update({
            concept_outline: nextOutline,
            summary: `Revisi Poster: ${reason || 'Ganti desain baru'}`,
          })
          .eq('id', id);

        await sb.from('admin_commands').insert({
          command: 'rerender_style',
          payload: { approval_id: item.id, platform: item.platform, reason },
          status: 'pending',
        });
        return NextResponse.json({ ok: true, id, status: 'pending', rejectedPosterOnly: true, queuedRerender: true });
      }

      // Reject CONTENT or BOTH -> Mark rejected & store structured feedback so AI Concept Generator learns!
      const nextOutline = {
        ...curOutline,
        reject_target: target,
        reject_reason: reason || (target === 'both' ? 'Konten & poster kurang cocok' : 'Isi konten/topik kurang cocok'),
      };
      await sb
        .from('admin_approvals')
        .update({
          status: 'rejected',
          concept_outline: nextOutline,
          summary: `Ditolak (${target === 'both' ? 'Konten & Poster' : 'Isi Konten'})${reason ? ': ' + reason : ''}`,
          decided_at: new Date().toISOString(),
        })
        .eq('id', id);
      return NextResponse.json({ ok: true, id, status: 'rejected', rejectTarget: target });
    }

    // STAGE 1 -> STAGE 2: Approve concept so ONLY approved concepts spend render/TTS tokens!
    if (action === 'approve_concept') {
      const finalCaption = typeof caption === 'string' && caption.trim() ? caption.trim() : (item.caption || '');
      const isTextOnly = item.media_format === 'TEXT_ONLY' || ['fb_personal'].includes(item.platform);
      const isDriveTxtPlatform = ['threads', 'reddit'].includes(item.platform);

      if (isTextOnly && !isDriveTxtPlatform) {
        const studioTitle =
          (['reddit', 'threads'].includes(item.platform) && item.concept_outline?.final_title_en)
            ? item.concept_outline.final_title_en
            : item.title;
        await sb.from('admin_studio_packs').insert({
          platform: item.platform || 'fb_personal',
          pillar_type: item.pillar_type || 'AI_NEWS',
          media_format: 'TEXT_ONLY',
          language: item.language || 'id',
          title: studioTitle,
          caption: finalCaption,
          extra_text: item.extra_text || '',
          media_urls: [],
          meta: { from_concept_id: item.id, story_arc: item.concept_outline?.story_arc || [], pitch_title_id: item.title },
          status: 'ready',
        });
        await sb
          .from('admin_approvals')
          .update({ status: 'executed', caption: finalCaption, decided_at: new Date().toISOString() })
          .eq('id', id);
        return NextResponse.json({ ok: true, id, status: 'executed', movedToStudio: true });
      }

      await sb
        .from('admin_approvals')
        .update({ status: 'concept_approved', caption: finalCaption })
        .eq('id', id);

      await sb.from('admin_commands').insert({
        command: 'render_concept',
        payload: { approval_id: item.id, platform: item.platform, media_format: item.media_format },
        status: 'pending',
      });

      return NextResponse.json({ ok: true, id, status: 'concept_approved', queuedRender: true });
    }

    // action === 'approve' -> Per-item direct publishing from Cloud!
    const finalCaption = typeof caption === 'string' && caption.trim() ? caption.trim() : (item.caption || '');
    const finalSched = scheduled_for || item.scheduled_for;

    // Website Article (`web_article`) -> Publish directly to `news_posts` on evalorahub.vercel.app/?tab=articles!
    if (item.platform === 'web_article' || item.media_format === 'WEB_ARTICLE') {
      const outline = item.concept_outline || {};
      const webTitle = outline.headline_en || item.title;
      const { data: artRow, error: artErr } = await sb
        .from('news_posts')
        .insert({
          title: webTitle,
          summary: finalCaption,
          tag: outline.tag || 'Remote Tips',
          source_name: 'EvaloraHub · Lora',
          source_url: '',
          image_url: item.image_url || null,
          is_breaking: false,
          status: 'published',
          published_at: new Date().toISOString(),
        })
        .select('id')
        .single();

      if (artErr) throw new Error(`Gagal terbit ke website: ${artErr.message}`);

      await sb
        .from('admin_approvals')
        .update({
          status: 'executed',
          caption: finalCaption,
          decided_at: new Date().toISOString(),
        })
        .eq('id', id);

      return NextResponse.json({
        ok: true,
        id,
        status: 'executed',
        publishedWebArticleId: artRow?.id,
      });
    }

    if (item.image_url) {
      // Auto First Comment is ACTIVE -> keep main FB caption 100% URL-free for max organic reach!
      const urlFreeCaption = finalCaption
        .replace(/^\s*(?:👉|🔗)?\s*[^\n]*https?:\/\/\S+[^\n]*$/gim, '')
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      const fbRes = await scheduleSingleFbPhoto({
        imageUrl: item.image_url,
        caption: urlFreeCaption || finalCaption,
        scheduledForIso: finalSched,
      });

      // Opsi B: Auto First Comment ONLY when a referral first_comment is present! Empty = no comment posted.
      const firstCommentText = (
        typeof first_comment === 'string' ? first_comment : (item.first_comment || '')
      ).trim();
      const hasFirstComment = Boolean(firstCommentText);

      await sb
        .from('admin_approvals')
        .update({
          status: 'executed',
          caption: urlFreeCaption || finalCaption,
          first_comment: firstCommentText,
          first_comment_posted: !hasFirstComment,
          scheduled_for: new Date(fbRes.scheduledUnix * 1000).toISOString(),
          fb_post_id: fbRes.fbPostId,
          decided_at: new Date().toISOString(),
        })
        .eq('id', id);

      return NextResponse.json({
        ok: true,
        id,
        status: 'executed',
        fbPostId: fbRes.fbPostId,
        autoFirstCommentQueued: hasFirstComment,
      });
    }

    // Legacy fallback if an older batch item has resume_url
    await sb
      .from('admin_approvals')
      .update({ status: 'approved', decided_at: new Date().toISOString() })
      .eq('id', id);

    if (item.resume_url) {
      await sb.from('admin_commands').insert({
        command: 'resume_approval',
        payload: { approval_id: item.id, resume_url: item.resume_url, action: 'approve' },
        status: 'pending',
      });
    }

    return NextResponse.json({ ok: true, id, status: 'approved' });
  } catch (err) {
    await logAdminAlert({
      level: 'error',
      source: 'Approvals / FB Schedule',
      title: 'Gagal memproses approval atau jadwal FB',
      detail: err.message,
    });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
