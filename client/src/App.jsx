import { useCallback, useEffect, useState } from 'react';
import { api } from './lib/api.js';
import Overview from './views/Overview.jsx';
import Assistant from './views/Assistant.jsx';
import ImageStudio from './views/ImageStudio.jsx';
import MotionStudio from './views/MotionStudio.jsx';
import News from './views/News.jsx';
import Ideas from './views/Ideas.jsx';

const NAV = [
  { id: 'overview', label: 'Command center', glyph: '◈', blurb: 'System overview' },
  { id: 'assistant', label: 'JARVIS', glyph: '✦', blurb: 'Assistant' },
  { id: 'ideas', label: 'Idea forge', glyph: '✧', blurb: 'Concept engine' },
  { id: 'image', label: 'Image studio', glyph: '▣', blurb: 'Synthesis' },
  { id: 'motion', label: 'Motion studio', glyph: '▶', blurb: 'Render' },
  { id: 'news', label: 'Live feed', glyph: '◎', blurb: 'Real-time news' },
];

export default function App() {
  const [view, setView] = useState('overview');
  const [route, setRoute] = useState({ payload: {}, nonce: 0 });
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState(null);
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    api
      .status()
      .then((payload) => {
        if (alive) setStatus(payload);
      })
      .catch((error) => {
        if (alive) setStatusError(error.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  const navigate = useCallback((nextView, payload = {}) => {
    setView(nextView);
    setRoute((current) => ({ payload, nonce: current.nonce + 1 }));
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const active = NAV.find((item) => item.id === view) || NAV[0];
  const online = Boolean(status) && !statusError;

  const renderView = () => {
    switch (view) {
      case 'assistant':
        return <Assistant key={route.nonce} preset={route.payload} onNavigate={navigate} />;
      case 'ideas':
        return <Ideas key={route.nonce} preset={route.payload} onNavigate={navigate} />;
      case 'image':
        return <ImageStudio key={route.nonce} preset={route.payload} />;
      case 'motion':
        return <MotionStudio key={route.nonce} preset={route.payload} />;
      case 'news':
        return <News key={route.nonce} onNavigate={navigate} />;
      default:
        return <Overview status={status} statusError={statusError} onNavigate={navigate} />;
    }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <span />
          </div>
          <div>
            <div className="brand-name">NEXORA<span>AI</span></div>
            <div className="brand-sub">Command center</div>
          </div>
        </div>

        <nav className="nav" aria-label="Primary">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${view === item.id ? 'is-active' : ''}`}
              onClick={() => navigate(item.id)}
              aria-current={view === item.id ? 'page' : undefined}
            >
              <span className="nav-glyph" aria-hidden="true">{item.glyph}</span>
              <span className="nav-text">
                <span className="nav-label">{item.label}</span>
                <span className="nav-blurb">{item.blurb}</span>
              </span>
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className={`status-pill ${online ? 'is-online' : 'is-offline'}`}>
            <span className="dot" />
            {online ? 'All engines online' : statusError ? 'Backend unreachable' : 'Connecting…'}
          </div>
          <div className="sidebar-meta">
            <span>{status?.capabilities?.newsFeeds ?? 3} public feeds</span>
            <span>{status?.capabilities?.domains ?? 8} idea domains</span>
            <span>{status?.capabilities?.cloudAssistant ? 'Cloud link active' : 'Local core'}</span>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-heading">
            <span className="topbar-eyebrow">{active.blurb}</span>
            <h1>{active.label}</h1>
          </div>
          <div className="topbar-right">
            <div className="clock">
              <strong>{clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</strong>
              <span>{clock.toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
            </div>
            <div className={`engine-badge ${online ? 'is-online' : ''}`}>
              <span className="dot" />
              {online ? 'ENGINE ONLINE' : 'LINKING'}
            </div>
          </div>
        </header>

        <main className="content">{renderView()}</main>

        <footer className="footer">
          <span>Nexora AI · local-first engines · no credentials required</span>
          <span>
            {status ? `uptime ${Math.floor((status.uptimeSeconds || 0) / 60)}m · ${status.requests ?? 0} requests` : 'connecting to core'}
          </span>
        </footer>
      </div>
    </div>
  );
}
