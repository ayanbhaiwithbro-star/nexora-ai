import { useEffect, useState } from 'react';
import { api, timeAgo } from '../lib/api.js';

const QUICK_TOPICS = ['ai', 'climate', 'health', 'space', 'agents'];

export default function News({ onNavigate }) {
  const [topic, setTopic] = useState('');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(null);

  const load = async ({ refresh = false, nextTopic = topic } = {}) => {
    setBusy(true);
    setError(null);
    try {
      const payload = await api.news({ topic: nextTopic, limit: 24, refresh });
      setData(payload);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    load({ nextTopic: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyTopic = (nextTopic) => {
    setTopic(nextTopic);
    load({ nextTopic });
  };

  const badge = data?.source === 'live' ? 'LIVE' : data?.source === 'cache' ? 'CACHED' : 'SAMPLE';

  return (
    <div className="stack">
      <section className="card control-bar">
        <form
          className="news-search"
          onSubmit={(event) => {
            event.preventDefault();
            load({});
          }}
        >
          <input
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="Filter by topic — agents, chips, climate, health…"
            aria-label="Filter news by topic"
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Sweeping…' : 'Filter'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => load({ refresh: true })} disabled={busy}>
            Refresh live
          </button>
        </form>

        <div className="tag-row">
          <button type="button" className={`chip ${topic === '' ? 'is-active' : ''}`} onClick={() => applyTopic('')}>
            All signals
          </button>
          {QUICK_TOPICS.map((entry) => (
            <button
              key={entry}
              type="button"
              className={`chip ${topic === entry ? 'is-active' : ''}`}
              onClick={() => applyTopic(entry)}
            >
              {entry}
            </button>
          ))}
        </div>

        <div className="source-row">
          {(data?.sources ?? []).map((source) => (
            <span key={source.id} className={`source-chip ${source.status === 'live' ? 'is-live' : 'is-down'}`}>
              <span className="dot" />
              {source.label}
              <em>{source.status === 'live' ? `${source.count} items` : source.error || 'unavailable'}</em>
            </span>
          ))}
          {data ? (
            <span className={`tag ${data.source === 'live' ? 'tag-live' : 'tag-muted'}`}>{badge}</span>
          ) : null}
        </div>
      </section>

      {error ? <div className="banner banner-warn">Feed request failed: {error}</div> : null}
      {data?.note ? <p className="muted small">{data.note}</p> : null}

      <section className="news-grid">
        {(data?.items ?? []).map((item, index) => (
          <article key={item.id} className="card news-card">
            <header className="news-head">
              <span className="rank">{String(index + 1).padStart(2, '0')}</span>
              <span className="tag tag-soft">{item.source}</span>
              <span className="muted small">{timeAgo(item.publishedAt)}</span>
            </header>
            <h3>
              <a href={item.url} target="_blank" rel="noreferrer noopener">{item.title}</a>
            </h3>
            {item.summary ? <p className="news-summary">{item.summary}</p> : null}
            <div className="tag-row">
              {(item.tags ?? []).map((tag) => (
                <span key={tag} className="tag tag-soft">{tag}</span>
              ))}
            </div>
            <a className="link-btn" href={item.url} target="_blank" rel="noreferrer noopener">
              Read at source ↗
            </a>
          </article>
        ))}
        {busy && !data ? <p className="muted">Aggregating public feeds…</p> : null}
        {!busy && data && data.items.length === 0 ? (
          <p className="muted">No items matched that topic. Try a broader filter.</p>
        ) : null}
      </section>

      <section className="card">
        <header className="card-head">
          <h3>Turn signal into concepts</h3>
          <span className="tag tag-muted">HANDOFF</span>
        </header>
        <p className="muted">
          Send the current topic to the idea forge, or ask JARVIS to summarise what matters in the feed.
        </p>
        <div className="control-actions">
          <button type="button" className="btn" onClick={() => onNavigate('ideas', { focus: topic })}>
            Forge ideas from “{topic || 'everything'}”
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onNavigate('assistant')}>
            Ask JARVIS to summarise
          </button>
        </div>
      </section>
    </div>
  );
}
