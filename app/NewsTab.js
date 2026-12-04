'use client';

import { useEffect, useState } from 'react';

const TAGS = ['All', 'Unique Roles', 'Remote Tips', 'Behind AI', 'AI Updates'];

function formatRelativeDate(iso) {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 60) return `${Math.max(1, diffMin)}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(ts));
}

function EditorialCover({ item, large = false }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (item.image && !imgFailed) {
    return (
      <div className={`news-media${large ? ' large' : ''}`}>
        <img
          src={item.image}
          alt={item.title || ''}
          loading={large ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className={`news-media news-placeholder tone-cyan${large ? ' large' : ''}`} aria-hidden="true">
      <span className="ph-tag">{item.tag}</span>
      <span className="ph-source">{item.source || 'EvaloraHub'}</span>
    </div>
  );
}

export default function NewsTab() {
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tag, setTag] = useState('All');
  const [activeArticle, setActiveArticle] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/news');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!cancelled) setArticles(Array.isArray(data.articles) ? data.articles : []);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load articles right now.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = tag === 'All' ? articles : articles.filter((a) => a.tag === tag);
  const heroStory = filtered[0] || null;
  const secondaryStories = filtered.slice(1, 4);
  const feedStories = filtered.slice(4, 16);
  const briefs = articles.slice(0, 6);

  function openArticle(e, item) {
    const isExternal = item.url && /^https?:\/\//i.test(item.url) && !item.url.includes('evalorahub.vercel.app');
    if (!isExternal) {
      e.preventDefault();
      setActiveArticle(item);
    }
  }

  return (
    <section className="tab-section news-editorial" aria-label="EvaloraHub Articles">
      <div className="section-bar">
        <div>
          <p className="eyebrow">EVALORAHUB ARTICLES</p>
          <h2 className="section-title">Remote AI Guides &amp; Stories</h2>
          <p className="section-sub">
            Honest breakdowns of unexpected remote AI roles, qualification tips, and behind-the-scenes stories from our editorial desk.
          </p>
        </div>
        <div className="quick-chips" role="group" aria-label="Filter article topic">
          {TAGS.map((t) => (
            <button
              key={t}
              type="button"
              className={`qchip${tag === t ? ' active' : ''}`}
              onClick={() => setTag(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="notice">Could not load articles: {error}</div>
      ) : loading ? (
        <div className="news-skeleton-wrap" aria-busy="true">
          <div className="news-hero-card skeleton-card">
            <div className="sk sk-hero-img" />
            <div className="sk-hero-body">
              <div className="sk sk-head" />
              <div className="sk sk-title" />
              <div className="sk sk-title short" />
              <div className="sk sk-loc" />
            </div>
          </div>
        </div>
      ) : !heroStory ? (
        <div className="empty-state">
          <h3>{articles.length === 0 ? 'Fresh original articles are on the way' : 'No articles in this topic yet'}</h3>
          <p>
            {articles.length === 0
              ? 'We are curating new remote AI guides, honest tips, and behind-the-scenes stories right now.'
              : 'Switch back to All to read all published EvaloraHub articles.'}
          </p>
          {tag !== 'All' ? (
            <button type="button" className="btn btn-sm" onClick={() => setTag('All')}>
              Show all articles
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* 1. HERO ARTICLE */}
          <article className="news-hero-card" style={{ cursor: 'pointer' }} onClick={(e) => openArticle(e, heroStory)}>
            <EditorialCover item={heroStory} large />
            <div className="news-hero-body">
              <div className="news-meta">
                <span className="top-story-badge">FEATURED</span>
                <span className="news-tag">{heroStory.tag}</span>
                <span className="news-source">{heroStory.source}</span>
                {heroStory.publishedAt ? (
                  <time className="news-time" dateTime={heroStory.publishedAt}>
                    {formatRelativeDate(heroStory.publishedAt)}
                  </time>
                ) : null}
              </div>
              <h3 className="news-hero-title">
                <a href={heroStory.url || '#'} onClick={(e) => openArticle(e, heroStory)}>
                  {heroStory.title}
                </a>
              </h3>
              {heroStory.summary ? (
                <p className="news-hero-summary">
                  {heroStory.summary.length > 220 ? `${heroStory.summary.slice(0, 217)}…` : heroStory.summary}
                </p>
              ) : null}
              <div className="news-hero-foot">
                <span className="read-cta">Read article →</span>
              </div>
            </div>
          </article>

          {/* 2. SECONDARY HIGHLIGHTS */}
          {secondaryStories.length > 0 ? (
            <div className="news-highlights">
              {secondaryStories.map((item) => (
                <article key={item.id} className="highlight-card" style={{ cursor: 'pointer' }} onClick={(e) => openArticle(e, item)}>
                  <EditorialCover item={item} />
                  <div className="highlight-body">
                    <div className="news-meta">
                      <span className="news-tag">{item.tag}</span>
                      <span className="news-source">{item.source}</span>
                      {item.publishedAt ? (
                        <time className="news-time" dateTime={item.publishedAt}>
                          {formatRelativeDate(item.publishedAt)}
                        </time>
                      ) : null}
                    </div>
                    <h3 className="highlight-title">
                      <a href={item.url || '#'} onClick={(e) => openArticle(e, item)}>
                        {item.title}
                      </a>
                    </h3>
                  </div>
                </article>
              ))}
            </div>
          ) : null}

          {/* 3. STREAM + SIDEBAR */}
          {feedStories.length > 0 || briefs.length > 1 ? (
            <div className="news-columns">
              <div className="news-stream">
                <div className="stream-head">More Articles</div>
                {feedStories.length === 0 ? (
                  <p className="stream-empty">All published articles in this category are highlighted above.</p>
                ) : (
                  <ul className="stream-list">
                    {feedStories.map((item) => (
                      <li key={item.id} className="stream-row">
                        <div className="stream-copy">
                          <div className="news-meta">
                            <span className="news-source">{item.source}</span>
                            <span className="news-dot" aria-hidden="true">·</span>
                            <span className="stream-tag">{item.tag}</span>
                            {item.publishedAt ? (
                              <>
                                <span className="news-dot" aria-hidden="true">·</span>
                                <time className="news-time-inline" dateTime={item.publishedAt}>
                                  {formatRelativeDate(item.publishedAt)}
                                </time>
                              </>
                            ) : null}
                          </div>
                          <h4 className="stream-title">
                            <a href={item.url || '#'} onClick={(e) => openArticle(e, item)}>
                              {item.title} <span className="stream-arrow" aria-hidden="true">→</span>
                            </a>
                          </h4>
                          {item.summary ? (
                            <p className="stream-summary">
                              {item.summary.length > 180 ? `${item.summary.slice(0, 177)}…` : item.summary}
                            </p>
                          ) : null}
                        </div>
                        {item.image ? (
                          <div className="stream-thumb">
                            <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" />
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <aside className="news-sidebar" aria-label="Popular Guides">
                <div className="sidebar-box">
                  <div className="sidebar-head">
                    <span className="pulse" aria-hidden="true" />
                    <span>Editor&apos;s Picks</span>
                  </div>
                  <ol className="briefs-list">
                    {briefs.map((b, idx) => (
                      <li key={b.id} className="brief-item">
                        <span className="brief-num">{String(idx + 1).padStart(2, '0')}</span>
                        <div className="brief-body">
                          <a href={b.url || '#'} onClick={(e) => openArticle(e, b)}>
                            {b.title}
                          </a>
                          <div className="brief-meta">
                            <span>{b.source}</span>
                            {b.publishedAt ? <span> · {formatRelativeDate(b.publishedAt)}</span> : null}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </aside>
            </div>
          ) : null}
        </>
      )}

      {/* Clean In-Page Article Reader Modal for EvaloraHub Original Stories */}
      {activeArticle ? (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveArticle(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(13, 13, 13, 0.56)',
            backdropFilter: 'blur(6px)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 720,
              maxHeight: '88vh',
              overflowY: 'auto',
              background: '#FFFDF9',
              color: '#0D0D0D',
              borderRadius: 20,
              border: '1px solid #E8DFD1',
              boxShadow: '0 24px 64px rgba(13, 13, 13, 0.28)',
              padding: '24px 26px 28px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12, fontWeight: 700 }}>
                <span style={{ background: '#E6F3EC', color: '#0F6B48', padding: '4px 10px', borderRadius: 999 }}>{activeArticle.tag}</span>
                <span style={{ color: '#5C6963' }}>{activeArticle.source}</span>
                {activeArticle.publishedAt ? <span style={{ color: '#8A9690' }}>· {formatRelativeDate(activeArticle.publishedAt)}</span> : null}
              </div>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                style={{
                  background: '#F6F1E7',
                  border: '1px solid #D6C9B6',
                  borderRadius: 999,
                  padding: '6px 12px',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  color: '#0D0D0D',
                }}
              >
                ✕ Close
              </button>
            </div>
            {activeArticle.image ? (
              <img
                src={activeArticle.image}
                alt={activeArticle.title}
                style={{ width: '100%', maxHeight: 360, objectFit: 'cover', borderRadius: 14, marginBottom: 18, display: 'block' }}
              />
            ) : null}
            <h2 style={{ margin: '0 0 14px', fontSize: 28, lineHeight: 1.2, fontWeight: 800, letterSpacing: '-0.03em' }}>
              {activeArticle.title}
            </h2>
            <div style={{ fontSize: 15.5, lineHeight: 1.75, color: '#2E3431', whiteSpace: 'pre-wrap' }}>
              {activeArticle.summary}
            </div>
            <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid #E8DFD1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <span style={{ fontSize: 13, color: '#5C6963' }}>Looking for verified remote AI projects?</span>
              <a
                href="/?tab=projects"
                style={{
                  background: '#0D0D0D',
                  color: '#FFFDF9',
                  padding: '10px 18px',
                  borderRadius: 999,
                  textDecoration: 'none',
                  fontSize: 13.5,
                  fontWeight: 700,
                }}
              >
                Explore Open Roles →
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
