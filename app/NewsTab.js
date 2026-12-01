'use client';

import { useEffect, useState } from 'react';

const TAGS = ['All', 'Breaking', 'AI Training', 'Research & Models', 'AI Industry'];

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
          alt=""
          loading={large ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  const tone =
    item.tag === 'Research & Models'
      ? 'tone-violet'
      : item.tag === 'AI Training'
        ? 'tone-cyan'
        : 'tone-blue';

  return (
    <div className={`news-media news-placeholder ${tone}${large ? ' large' : ''}`} aria-hidden="true">
      <span className="ph-tag">{item.tag}</span>
      <span className="ph-source">{item.source}</span>
    </div>
  );
}

export default function NewsTab() {
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tag, setTag] = useState('All');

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
        if (!cancelled) setError(err.message || 'Could not load AI news right now.');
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
  const briefs = (articles.filter((a) => a.tag === 'AI Training').length >= 4
    ? articles.filter((a) => a.tag === 'AI Training')
    : articles
  ).slice(0, 6);

  return (
    <section className="tab-section news-editorial" aria-label="AI training news">
      <div className="section-bar">
        <div>
          <p className="eyebrow">EVALORA DISPATCH</p>
          <h2 className="section-title">AI Training &amp; Frontier News</h2>
          <p className="section-sub">
            Top stories across RLHF research, data annotation platforms, and AI model labs. Refreshed every 30 minutes.
          </p>
        </div>
        <div className="quick-chips" role="group" aria-label="Filter news topic">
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
        <div className="notice">Could not load news feed: {error}</div>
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
          <h3>No articles in this category yet</h3>
          <p>Switch back to All to see the latest headlines.</p>
          <button type="button" className="btn btn-sm" onClick={() => setTag('All')}>
            Show all news
          </button>
        </div>
      ) : (
        <>
          {/* 1. HERO TOP STORY */}
          <article className="news-hero-card">
            <EditorialCover item={heroStory} large />
            <div className="news-hero-body">
              <div className="news-meta">
                <span className="top-story-badge">TOP STORY</span>
                <span className="news-tag">{heroStory.tag}</span>
                <span className="news-source">{heroStory.source}</span>
                {heroStory.publishedAt ? (
                  <time className="news-time" dateTime={heroStory.publishedAt}>
                    {formatRelativeDate(heroStory.publishedAt)}
                  </time>
                ) : null}
              </div>
              <h3 className="news-hero-title">
                <a href={heroStory.url} target="_blank" rel="noopener noreferrer">
                  {heroStory.title}
                </a>
              </h3>
              {heroStory.summary ? <p className="news-hero-summary">{heroStory.summary}</p> : null}
              <div className="news-hero-foot">
                <span className="read-cta">Read full story ↗</span>
              </div>
            </div>
          </article>

          {/* 2. SECONDARY HIGHLIGHTS (3 visual editorial cards) */}
          {secondaryStories.length > 0 ? (
            <div className="news-highlights">
              {secondaryStories.map((item) => (
                <article key={item.id} className="highlight-card">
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
                      <a href={item.url} target="_blank" rel="noopener noreferrer">
                        {item.title}
                      </a>
                    </h3>
                  </div>
                </article>
              ))}
            </div>
          ) : null}

          {/* 3. EDITORIAL FEED (LEFT) + NUMBERED BRIEFS SIDEBAR (RIGHT) */}
          <div className="news-columns">
            <div className="news-stream">
              <div className="stream-head">Latest Stories</div>
              {feedStories.length === 0 ? (
                <p className="stream-empty">All stories in this topic are highlighted above.</p>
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
                          <a href={item.url} target="_blank" rel="noopener noreferrer">
                            {item.title} <span className="stream-arrow" aria-hidden="true">↗</span>
                          </a>
                        </h4>
                        {item.summary ? <p className="stream-summary">{item.summary}</p> : null}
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

            <aside className="news-sidebar" aria-label="AI Training Briefs">
              <div className="sidebar-box">
                <div className="sidebar-head">
                  <span className="pulse" aria-hidden="true" />
                  <span>AI Training Pulse</span>
                </div>
                <ol className="briefs-list">
                  {briefs.map((b, idx) => (
                    <li key={b.id} className="brief-item">
                      <span className="brief-num">{String(idx + 1).padStart(2, '0')}</span>
                      <div className="brief-body">
                        <a href={b.url} target="_blank" rel="noopener noreferrer">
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
        </>
      )}
    </section>
  );
}
