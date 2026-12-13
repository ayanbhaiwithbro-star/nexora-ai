import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';

const GREETING = {
  id: 'greeting',
  role: 'assistant',
  content:
    'Nexora online. I am JARVIS — I can brief you on system state, forge scored ideas, sweep live headlines, or preset the image and motion studios. What are we building?',
  suggestions: ['Give me a system briefing', 'Generate ideas for climate', 'What is happening in AI right now?'],
  actions: [],
  engine: 'local',
};

const QUICK = [
  'System briefing',
  'Ideas for AI agents',
  'Latest AI headlines',
  'Open the motion studio',
  'How does the image engine work?',
];

export default function Assistant({ preset = {}, onNavigate }) {
  const [messages, setMessages] = useState(() => [
    GREETING,
    ...(preset.prompt
      ? [{ id: 'preset', role: 'user', content: preset.prompt, suggestions: [], actions: [], engine: 'local' }]
      : []),
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const idRef = useRef(0);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, busy]);

  const send = async (raw) => {
    const text = String(raw ?? input).trim();
    if (!text || busy) return;
    idRef.current += 1;
    const userMessage = { id: `u-${idRef.current}`, role: 'user', content: text };
    const history = messages
      .filter((message) => message.role === 'user' || message.role === 'assistant')
      .slice(-8)
      .map((message) => ({ role: message.role, content: message.content }));

    setMessages((current) => [...current, userMessage]);
    setInput('');
    setBusy(true);
    setError(null);

    try {
      const answer = await api.ask({ message: text, history });
      idRef.current += 1;
      setMessages((current) => [
        ...current,
        {
          id: `a-${idRef.current}`,
          role: 'assistant',
          content: answer.reply,
          suggestions: answer.suggestions ?? [],
          actions: answer.actions ?? [],
          engine: answer.engine ?? 'local',
          providerError: answer.providerError,
          intent: answer.intent,
        },
      ]);
    } catch (requestError) {
      setError(requestError.message);
      idRef.current += 1;
      setMessages((current) => [
        ...current,
        {
          id: `e-${idRef.current}`,
          role: 'assistant',
          content: `I could not reach the assistant core: ${requestError.message}`,
          suggestions: ['System briefing'],
          actions: [],
          engine: 'offline',
        },
      ]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const handleAction = (action) => {
    if (action?.type === 'navigate' && action.view) {
      onNavigate(action.view, action.payload ?? {});
    }
  };

  return (
    <div className="chat-layout">
      <section className="card chat-card">
        <header className="card-head chat-head">
          <div className="assistant-identity">
            <span className="assistant-orb" aria-hidden="true" />
            <div>
              <h3>JARVIS</h3>
              <p className="muted small">Local reasoning core · routes to every engine</p>
            </div>
          </div>
          <span className="tag tag-live">ONLINE</span>
        </header>

        <div className="chat-log" ref={scrollRef}>
          {messages.map((message) => (
            <div key={message.id} className={`msg ${message.role === 'user' ? 'msg-user' : 'msg-assistant'}`}>
              {message.role === 'assistant' ? (
                <>
                  <div className="bubble">
                    <p>{message.content}</p>
                    {message.providerError ? (
                      <p className="muted small">Cloud link failed ({message.providerError}) — answered on the local core.</p>
                    ) : null}
                    {message.actions?.length ? (
                      <div className="msg-actions">
                        {message.actions.map((action) => (
                          <button key={action.label} type="button" className="btn btn-tiny" onClick={() => handleAction(action)}>
                            {action.label} →
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <span className="msg-meta">
                    {message.engine === 'cloud' ? 'cloud link' : message.engine === 'offline' ? 'offline' : 'local core'}
                    {message.intent ? ` · ${message.intent}` : ''}
                  </span>
                </>
              ) : (
                <div className="bubble bubble-user">
                  <p>{message.content}</p>
                </div>
              )}

              {message.suggestions?.length ? (
                <div className="suggestions">
                  {message.suggestions.map((suggestion) => (
                    <button key={suggestion} type="button" className="chip" onClick={() => send(suggestion)} disabled={busy}>
                      {suggestion}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}

          {busy ? (
            <div className="msg msg-assistant">
              <div className="bubble typing">
                <span /><span /><span />
              </div>
            </div>
          ) : null}
        </div>

        {error ? <div className="banner banner-warn">{error}</div> : null}

        <form
          className="chat-input"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask for a briefing, ideas, headlines, or a studio preset…"
            aria-label="Message JARVIS"
          />
          <button type="submit" className="btn btn-primary" disabled={busy || input.trim().length === 0}>
            {busy ? 'Thinking' : 'Send'}
          </button>
        </form>
      </section>

      <aside className="chat-side">
        <article className="card">
          <h3>Quick commands</h3>
          <div className="suggestions vertical">
            {QUICK.map((command) => (
              <button key={command} type="button" className="chip" onClick={() => send(command)} disabled={busy}>
                {command}
              </button>
            ))}
          </div>
        </article>
        <article className="card">
          <h3>Routing map</h3>
          <ul className="routing">
            <li><span>Briefing</span><em>system status</em></li>
            <li><span>Ideas</span><em>idea forge</em></li>
            <li><span>Headlines</span><em>live news</em></li>
            <li><span>Visuals</span><em>image studio</em></li>
            <li><span>Clips</span><em>motion studio</em></li>
          </ul>
          <p className="muted small">
            The assistant classifies intent locally, then pulls real data from the matching engine before answering.
          </p>
        </article>
      </aside>
    </div>
  );
}
