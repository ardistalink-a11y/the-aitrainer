import { NextResponse } from 'next/server';

export const revalidate = 300; // Refresh CDN every 5 minutes so scheduled news posts appear promptly

const FEEDS = [
  {
    name: 'The Verge',
    tag: 'AI Industry',
    url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml',
    limit: 10,
  },
  {
    name: 'Hugging Face',
    tag: 'Research & Models',
    url: 'https://huggingface.co/blog/feed.xml',
    limit: 10,
  },
  {
    name: 'Google News',
    tag: 'AI Training',
    url: 'https://news.google.com/rss/search?q=%22AI+training%22+OR+%22RLHF%22+OR+%22data+annotation%22+OR+%22Outlier+AI%22+OR+%22Mercor%22+OR+%22Scale+AI%22&hl=en-US&gl=US&ceid=US:en',
    limit: 16,
  },
];

function stripCdata(value) {
  return String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .trim();
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, code) => {
      const point = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : parseInt(code, 10);
      return Number.isFinite(point) ? String.fromCodePoint(point) : _;
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function cleanText(value) {
  return decodeEntities(stripCdata(value))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? m[1] : '';
}

function getAtomLink(block) {
  const alt = block.match(/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i);
  if (alt) return alt[1];
  const any = block.match(/<link\b[^>]*href=["']([^"']+)["']/i);
  if (any) return any[1];
  return stripCdata(getTag(block, 'link'));
}

function extractImage(block) {
  const patterns = [
    /<media:content\b[^>]*url=["']([^"']+)["']/i,
    /<media:thumbnail\b[^>]*url=["']([^"']+)["']/i,
    /<enclosure\b[^>]*type=["']image\/[^"']+["'][^>]*url=["']([^"']+)["']/i,
    /<enclosure\b[^>]*url=["']([^"']+\.(?:jpg|jpeg|png|webp|avif)[^"']*)["']/i,
    /<img\b[^>]*src=["']([^"']+)["']/i,
  ];
  const unescaped = decodeEntities(stripCdata(block));
  for (const re of patterns) {
    const m = unescaped.match(re);
    if (m?.[1] && /^https?:\/\//i.test(m[1]) && !/pixel|1x1|favicon|googleusercontent\.com\/.*=s\d+-c/i.test(m[1])) {
      return m[1];
    }
  }
  return null;
}

function parseFeed(xml, feed) {
  const items = [];
  const rssBlocks = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)];
  const atomBlocks = rssBlocks.length ? [] : [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)];
  const blocks = rssBlocks.length ? rssBlocks : atomBlocks;

  for (const match of blocks.slice(0, feed.limit)) {
    const block = match[1];
    let title = cleanText(getTag(block, 'title'));
    const link = decodeEntities(rssBlocks.length ? stripCdata(getTag(block, 'link')) : getAtomLink(block)).trim();
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;

    let source = cleanText(getTag(block, 'source')) || feed.name;
    if (feed.name === 'Google News') {
      const dashIdx = title.lastIndexOf(' - ');
      if (dashIdx > 24) {
        if (source === feed.name) source = title.slice(dashIdx + 3).trim();
        title = title.slice(0, dashIdx).trim();
      }
    }

    const rawDesc = getTag(block, 'description') || getTag(block, 'summary') || getTag(block, 'content');
    let summary = cleanText(rawDesc);
    if (feed.name === 'Google News' || summary.length < 30 || summary.toLowerCase().startsWith(title.toLowerCase().slice(0, 35))) {
      summary = '';
    } else if (summary.length > 210) {
      summary = summary.slice(0, 207).replace(/\s+\S*$/, '') + '…';
    }

    const rawDate = stripCdata(
      getTag(block, 'pubDate') || getTag(block, 'published') || getTag(block, 'updated')
    );
    const ts = Date.parse(rawDate);
    const publishedAt = Number.isFinite(ts) ? new Date(ts).toISOString() : null;
    const image = extractImage(block);

    items.push({
      id: link,
      title,
      url: link,
      source,
      tag: feed.tag,
      summary,
      image,
      publishedAt,
    });
  }

  return items;
}

async function fetchOgImage(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EvaloraHubBot/1.0)' },
      redirect: 'follow',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 40000);
    const m =
      html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i) ||
      html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i) ||
      html.match(/<meta\b[^>]*name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i);
    const img = m?.[1] ? decodeEntities(m[1]).trim() : null;
    return img && /^https?:\/\//i.test(img) ? img : null;
  } catch {
    return null;
  }
}

async function fetchEvaloraNewsPosts() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  try {
    const nowIso = encodeURIComponent(new Date().toISOString());
    const endpoint = `${url.replace(/\/+$/, '')}/rest/v1/news_posts?select=id,title,summary,tag,source_name,source_url,image_url,is_breaking,published_at&status=eq.published&or=(published_at.is.null,published_at.lte.${nowIso})&order=published_at.desc&limit=20`;
    const res = await fetch(endpoint, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((r) => r?.title)
      .map((r) => ({
        id: `evalora-${r.id}`,
        title: r.title,
        url: r.source_url || '',
        source: r.source_name || 'EvaloraHub · Lora',
        tag: r.tag || 'Remote Tips',
        summary: r.summary || '',
        image: r.image_url || null,
        publishedAt: r.published_at || null,
        isEditorial: true,
      }));
  } catch {
    return [];
  }
}

const STOP_WORDS = new Set([
  'about', 'after', 'amid', 'behind', 'beyond', 'could', 'from', 'into', 'more', 'over',
  'that', 'their', 'these', 'this', 'under', 'what', 'when', 'where', 'which', 'while',
  'will', 'with', 'your', 'news', 'breaking', 'report', 'update', 'says', 'experts',
]);

function titleTokens(title) {
  return new Set(
    String(title || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
  );
}

function isNearDuplicate(candidate, kept) {
  const candUrl = String(candidate.url || '').split('?')[0].replace(/\/+$/, '').toLowerCase();
  const candTokens = titleTokens(candidate.title);
  for (const prev of kept) {
    if (
      candUrl &&
      !candUrl.includes('evalorahub.vercel.app') &&
      candUrl === String(prev.url || '').split('?')[0].replace(/\/+$/, '').toLowerCase()
    ) {
      return true;
    }
    const prevTokens = titleTokens(prev.title);
    if (!candTokens.size || !prevTokens.size) continue;
    let inter = 0;
    for (const t of candTokens) if (prevTokens.has(t)) inter++;
    const minLen = Math.min(candTokens.size, prevTokens.size);
    if (inter >= 3 && inter / minLen >= 0.5) return true;
  }
  return false;
}

export async function GET(request) {
  const includeRss = new URL(request.url).searchParams.get('rss') === '1';
  const editorialPosts = await fetchEvaloraNewsPosts();

  // Default website feed: 100% EvaloraHub's own original articles ONLY (no external RSS clutter!)
  if (!includeRss) {
    return NextResponse.json(
      {
        updatedAt: new Date().toISOString(),
        articles: editorialPosts,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      }
    );
  }

  const results = await Promise.all(
    FEEDS.map(async (feed) => {
      try {
        const res = await fetch(feed.url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EvaloraHub/1.0)' },
          next: { revalidate: 1800 },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const xml = await res.text();
        return { status: 'fulfilled', value: parseFeed(xml, feed) };
      } catch (err) {
        return { status: 'rejected', reason: err };
      }
    })
  );

  const seen = new Set();
  const articles = [];
  for (const item of editorialPosts) {
    const key = item.title.toLowerCase().slice(0, 58);
    if (seen.has(key) || isNearDuplicate(item, articles)) continue;
    seen.add(key);
    articles.push(item);
  }
  const rssArticles = [];
  for (const res of results) {
    if (res.status !== 'fulfilled') continue;
    for (const item of res.value) {
      const key = item.title.toLowerCase().slice(0, 58);
      if (seen.has(key) || isNearDuplicate(item, rssArticles)) continue;
      seen.add(key);
      rssArticles.push(item);
    }
  }

  rssArticles.sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return tb - ta;
  });

  // Ensure editorial n8n-polished posts stay at the top, followed by live RSS
  const top = [...articles, ...rssArticles].slice(0, 24);
  const enrichTargets = top
    .filter((a) => !a.image && !a.url.includes('news.google.com'))
    .slice(0, 4);

  if (enrichTargets.length) {
    await Promise.allSettled(
      enrichTargets.map(async (article) => {
        const og = await fetchOgImage(article.url);
        if (og) article.image = og;
      })
    );
  }

  // Only promote an RSS hero if there is no editorial post at index 0
  if (!top[0]?.isEditorial) {
    const heroIdx = top.findIndex((a) => a.image && a.summary);
    if (heroIdx > 0) {
      const [hero] = top.splice(heroIdx, 1);
      top.unshift(hero);
    }
  }

  return NextResponse.json(
    {
      updatedAt: new Date().toISOString(),
      articles: top,
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=1800',
      },
    }
  );
}
