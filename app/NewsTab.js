'use client';

import { useEffect, useState } from 'react';

const TAGS = ['All', 'AI Training', 'Research & Models', 'AI Industry'];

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

  return (
    <section className="tab-section" aria-label="AI training news">
      <div className="section-bar">
        <div>
          <h2 className="section-title">AI Training &amp; RLHF News</h2>
          <p className="section-sub">
            Live coverage on AI training platforms, RLHF research, data labeling, and frontier labs. Refreshed every 30 minutes.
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
        <ul className="news-grid" aria-busy="true">
          {Array.from({ length: 6 }).map((_, idx) => (
            <li key={idx} className="news-card skeleton-card">
              <div className="sk sk-head" />
              <div className="sk sk-title" />
              <div className="sk sk-title short" />
              <div className="sk sk-loc" />
            </li>
          ))}
        </ul>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h3>No articles in this category yet</h3>
          <p>Switch back to All to see the latest AI training headlines.</p>
          <button type="button" className="btn btn-sm" onClick={() => setTag('All')}>
            Show all news
          </button>
        </div>
      ) : (
        <ul className="news-grid">
          {filtered.map((item) => (
            <li key={item.id} className="news-card">
              <div className="news-meta">
                <span className="news-tag">{item.tag}</span>
                <span className="news-dot" aria-hidden="true">·</span>
                <span className="news-source">{item.source}</span>
                {item.publishedAt ? (
                  <time className="news-time" dateTime={item.publishedAt}>
                    {formatRelativeDate(item.publishedAt)}
                  </time>
                ) : null}
              </div>
              <h3 className="news-title">
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  <span>{item.title}</span>
                  <span className="news-arrow" aria-hidden="true">↗</span>
                </a>
              </h3>
              {item.summary ? <p className="news-summary">{item.summary}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
