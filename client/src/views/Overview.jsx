import { useEffect, useState } from 'react';
import { api, timeAgo } from '../lib/api.js';

const FEATURES = [
  {
    id: 'assistant',
    glyph: '✦',
    title: 'JARVIS assistant',
    text: 'Routes every request to the right engine, briefs you on system state and hands off to studios.',
    cta: 'Talk to JARVIS',
  },
  {
    id: 'ideas',
    glyph: '✧',
    title: 'Idea forge',
    text: 'Combinatorial concept engine across eight domains, scored on novelty, feasibility and impact.',
    cta: 'Forge ideas',
  },
  {
    id: 'image',
    glyph: '▣',
    title: 'Image synthesis',
    text: 'Seeded field renderer with four styles and six palettes, exported as full-resolution PNG.',
    cta: 'Open studio',
  },
  {
    id: 'motion',
    glyph: '▶',
    title: 'Motion render',
    text: 'Animate the same field model and record a downloadable WebM clip in the browser.',
    cta: 'Render motion',
  },
  {
    id: 'news',
    glyph: '◎',
    title: 'Live news',
    text: 'Aggregates keyless public feeds with a 90-second cache and honest fallback labelling.',
    cta: 'Open feed',
  },
];

export default function Overview({ status, statusError, onNavigate }) {
  const [news, setNews] = useState(null);
  const [ideas, setIdeas] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([api.news({ limit: 5 }), api.ideas({ domain: 'ai', count: 3, seed: 7 })]).then(([newsResult, ideasResult]) => {
      if (!alive) return;
      if (newsResult.status === 'fulfilled') setNews(newsResult.value);
      if (ideasResult.status === 'fulfilled') setIdeas(ideasResult.value);
      if (newsResult.status === 'rejected' && ideasResult.status === 'rejected') {
        setError('Backend engines are still warming up.');
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const enginesOnline = status?.engines?.filter((engine) => engine.status === 'online').length ?? 0;

  return (
    <div className="stack">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><span className="pulse-dot" /> System online</span>
          <h2>
            One command center for <em>thinking, seeing</em> and <em>shipping</em> AI work.
          </h2>
          <p>
            Nexora combines a JARVIS-style assistant, a scored idea forge, procedural image and motion studios,
            and a live news sweep — all running on engines you can inspect, with no API keys required.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary" onClick={() => onNavigate('assistant')}>
              Ask JARVIS
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('ideas', { domain: 'ai' })}>
              Generate ideas
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => onNavigate('image')}>
              Synthesize an image
            </button>
          </div>
        </div>
        <div className="hero-panel">
          <div className="orbit" aria-hidden="true">
            <span className="orbit-ring ring-1" />
            <span className="orbit-ring ring-2" />
            <span className="orbit-ring ring-3" />
            <span className="orbit-core" />
            <span className="orbit-node node-1" />
            <span className="orbit-node node-2" />
            <span className="orbit-node node-3" />
          </div>
          <div className="hero-metrics">
            <div>
              <span>Engines</span>
              <strong>{enginesOnline}/5</strong>
            </div>
            <div>
              <span>Uptime</span>
              <strong>{status ? `${Math.floor((status.uptimeSeconds || 0) / 60)}m` : '—'}</strong>
            </div>
            <div>
              <span>Requests</span>
              <strong>{status?.requests ?? 0}</strong>
            </div>
          </div>
        </div>
      </section>

      {error ? <div className="banner banner-warn">{error}</div> : null}
      {statusError ? <div className="banner banner-warn">API link down: {statusError}. Engines may be starting.</div> : null}

      <section className="feature-grid">
        {FEATURES.map((feature) => (
          <article key={feature.id} className="card feature-card">
            <div className="feature-glyph" aria-hidden="true">{feature.glyph}</div>
            <h3>{feature.title}</h3>
            <p>{feature.text}</p>
            <button type="button" className="link-btn" onClick={() => onNavigate(feature.id)}>
              {feature.cta} →
            </button>
          </article>
        ))}
      </section>

      <section className="split">
        <article className="card">
          <header className="card-head">
            <h3>Live signal</h3>
            <span className={`tag ${news?.source === 'live' ? 'tag-live' : 'tag-muted'}`}>
              {news ? (news.source === 'live' ? 'LIVE' : news.source === 'cache' ? 'CACHED' : 'SAMPLE') : 'SYNCING'}
            </span>
          </header>
          <ul className="feed-list">
            {(news?.items ?? []).slice(0, 5).map((item) => (
              <li key={item.id}>
                <a href={item.url} target="_blank" rel="noreferrer noopener">{item.title}</a>
                <span className="feed-meta">{item.source} · {timeAgo(item.publishedAt)}</span>
              </li>
            ))}
            {!news ? <li className="muted">Sweeping public feeds…</li> : null}
          </ul>
          <button type="button" className="link-btn" onClick={() => onNavigate('news')}>Open live feed →</button>
        </article>

        <article className="card">
          <header className="card-head">
            <h3>Top concepts</h3>
            <span className="tag tag-muted">IDEA FORGE</span>
          </header>
          <ul className="idea-mini-list">
            {(ideas?.ideas ?? []).map((idea) => (
              <li key={idea.id}>
                <div className="idea-mini-head">
                  <strong>{idea.title}</strong>
                  <span className="score-chip">{idea.scores.score}</span>
                </div>
                <p>{idea.pitch}</p>
              </li>
            ))}
            {!ideas ? <li className="muted">Scoring concepts…</li> : null}
          </ul>
          <button type="button" className="link-btn" onClick={() => onNavigate('ideas')}>Open idea forge →</button>
        </article>
      </section>

      <section className="card system-card">
        <header className="card-head">
          <h3>System matrix</h3>
          <span className="tag tag-muted">LOCAL-FIRST</span>
        </header>
        <div className="matrix">
          {(status?.engines ?? [
            { id: 'assistant', label: 'Assistant core', status: 'online' },
            { id: 'ideas', label: 'Idea engine', status: 'online' },
            { id: 'news', label: 'Live news', status: 'online' },
            { id: 'image', label: 'Image synthesis', status: 'online' },
            { id: 'motion', label: 'Motion render', status: 'online' },
          ]).map((engine) => (
            <div key={engine.id} className="matrix-row">
              <span className={`dot ${engine.status === 'online' ? 'ok' : ''}`} />
              <span>{engine.label}</span>
              <span className="matrix-state">{engine.status}</span>
            </div>
          ))}
        </div>
        <p className="muted small">
          Runtime {status?.node ?? 'node'} · {status?.capabilities?.cloudAssistant ? 'cloud assistant link configured' : 'assistant running on the local core'} ·
          {' '}{status?.capabilities?.domains ?? 8} idea domains · {status?.capabilities?.newsFeeds ?? 3} public feeds.
        </p>
      </section>
    </div>
  );
}
