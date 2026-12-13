import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';

const FALLBACK_DOMAINS = [
  { id: 'ai', label: 'AI & agents' },
  { id: 'climate', label: 'Climate & energy' },
  { id: 'health', label: 'Health & care' },
  { id: 'education', label: 'Learning' },
  { id: 'finance', label: 'Finance & ops' },
  { id: 'creator', label: 'Creator tools' },
  { id: 'urban', label: 'Cities & mobility' },
  { id: 'space', label: 'Space & geospatial' },
];

function ScoreBar({ label, value }) {
  return (
    <div className="score-row">
      <span>{label}</span>
      <div className="score-track">
        <div className="score-fill" style={{ width: `${Math.max(4, Math.min(100, value))}%` }} />
      </div>
      <strong>{value}</strong>
    </div>
  );
}

export default function Ideas({ preset = {}, onNavigate }) {
  const [domains, setDomains] = useState(FALLBACK_DOMAINS);
  const [domain, setDomain] = useState(preset.domain || 'ai');
  const [focus, setFocus] = useState(preset.focus || '');
  const [count, setCount] = useState(6);
  const [seed, setSeed] = useState(1);
  const [ideas, setIdeas] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(null);

  useEffect(() => {
    let alive = true;
    api
      .domains()
      .then((payload) => {
        if (alive && Array.isArray(payload.domains) && payload.domains.length > 0) setDomains(payload.domains);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const run = async (nextSeed = seed) => {
    setBusy(true);
    setError(null);
    try {
      const payload = await api.ideas({ domain, focus, count, seed: nextSeed });
      setIdeas(payload.ideas ?? []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    run(seed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reroll = () => {
    const next = Math.floor(Math.random() * 99991);
    setSeed(next);
    run(next);
  };

  const copyIdea = async (idea) => {
    const text = `${idea.title}\n\n${idea.pitch}\n\nWhy now: ${idea.whyNow}\nFirst step: ${idea.firstStep}\nScores — novelty ${idea.scores.novelty}, feasibility ${idea.scores.feasibility}, impact ${idea.scores.impact}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(idea.id);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setError('Clipboard is unavailable in this browser context.');
    }
  };

  const activeDomain = useMemo(() => domains.find((entry) => entry.id === domain), [domains, domain]);

  return (
    <div className="stack">
      <section className="card control-bar">
        <div className="control-grid">
          <label className="field">
            <span>Domain</span>
            <select value={domain} onChange={(event) => setDomain(event.target.value)}>
              {domains.map((entry) => (
                <option key={entry.id} value={entry.id}>{entry.label}</option>
              ))}
            </select>
          </label>
          <label className="field field-grow">
            <span>Focus (optional)</span>
            <input
              value={focus}
              onChange={(event) => setFocus(event.target.value)}
              placeholder="e.g. on-device video, clinical triage, fleet routing"
            />
          </label>
          <label className="field">
            <span>Concepts · {count}</span>
            <input
              type="range"
              min="3"
              max="12"
              value={count}
              onChange={(event) => setCount(Number(event.target.value))}
            />
          </label>
          <div className="control-actions">
            <button type="button" className="btn btn-primary" onClick={() => run(seed)} disabled={busy}>
              {busy ? 'Forging…' : 'Generate'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={reroll} disabled={busy}>
              Re-roll
            </button>
          </div>
        </div>
        <p className="muted small">
          {activeDomain?.label} · seed {seed} · deterministic, so the same seed always rebuilds the same set.
        </p>
      </section>

      {error ? <div className="banner banner-warn">{error}</div> : null}

      <section className="idea-grid">
        {ideas.map((idea, index) => (
          <article key={idea.id} className="card idea-card">
            <header className="idea-head">
              <span className="rank">#{index + 1}</span>
              <span className="tag tag-muted">{idea.domain}</span>
              <span className="score-chip big">{idea.scores.score}</span>
            </header>
            <h3>{idea.title}</h3>
            <p className="idea-pitch">{idea.pitch}</p>

            <div className="score-block">
              <ScoreBar label="Novelty" value={idea.scores.novelty} />
              <ScoreBar label="Feasibility" value={idea.scores.feasibility} />
              <ScoreBar label="Impact" value={idea.scores.impact} />
            </div>

            <div className="idea-notes">
              <p><strong>Why now</strong> {idea.whyNow}</p>
              <p><strong>First step</strong> {idea.firstStep}</p>
              <p><strong>Track</strong> {idea.metric}</p>
            </div>

            <div className="tag-row">
              {idea.tags.map((tag) => (
                <span key={tag} className="tag tag-soft">{tag}</span>
              ))}
            </div>

            <div className="idea-actions">
              <button type="button" className="btn btn-tiny" onClick={() => copyIdea(idea)}>
                {copied === idea.id ? 'Copied' : 'Copy brief'}
              </button>
              <button
                type="button"
                className="btn btn-tiny btn-ghost"
                onClick={() => onNavigate('image', { prompt: idea.title })}
              >
                Visualize
              </button>
              <button
                type="button"
                className="btn btn-tiny btn-ghost"
                onClick={() => onNavigate('assistant', { prompt: `Build a plan for: ${idea.title}` })}
              >
                Brief JARVIS
              </button>
            </div>
          </article>
        ))}
        {ideas.length === 0 && !busy ? <p className="muted">No concepts yet — hit generate.</p> : null}
      </section>
    </div>
  );
}
