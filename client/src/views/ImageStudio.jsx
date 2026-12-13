import { useEffect, useRef, useState } from 'react';
import { PALETTES, SIZES, STYLES, drawArtworkToCanvas, generateArtwork } from '../lib/artEngine.js';

export default function ImageStudio({ preset = {} }) {
  const [prompt, setPrompt] = useState(preset.prompt || 'nexora command center');
  const [style, setStyle] = useState('nebula');
  const [palette, setPalette] = useState('aurora');
  const [seed, setSeed] = useState('nexora-01');
  const [detail, setDetail] = useState(0.6);
  const [sizeId, setSizeId] = useState('square');
  const [meta, setMeta] = useState(null);
  const [busy, setBusy] = useState(true);
  const canvasRef = useRef(null);

  const size = SIZES.find((entry) => entry.id === sizeId) || SIZES[0];
  const effectiveSeed = `${prompt.trim() || 'nexora'}::${seed}`;

  useEffect(() => {
    setBusy(true);
    const handle = requestAnimationFrame(() => {
      try {
        const artwork = generateArtwork({
          width: size.width,
          height: size.height,
          style,
          palette,
          seed: effectiveSeed,
          detail,
        });
        drawArtworkToCanvas(canvasRef.current, artwork);
        setMeta(artwork.meta);
      } finally {
        setBusy(false);
      }
    });
    return () => cancelAnimationFrame(handle);
  }, [style, palette, effectiveSeed, detail, size.width, size.height]);

  const download = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `nexora-${style}-${palette}-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }, 'image/png');
  };

  const randomize = () => {
    setSeed(Math.random().toString(36).slice(2, 8));
  };

  return (
    <div className="studio-layout">
      <section className="card studio-controls">
        <header className="card-head">
          <h3>Synthesis controls</h3>
          <span className="tag tag-muted">SEEDED</span>
        </header>

        <label className="field">
          <span>Prompt (drives the seed)</span>
          <textarea
            rows="2"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Describe the feeling you want…"
          />
        </label>

        <label className="field">
          <span>Seed</span>
          <div className="inline-field">
            <input value={seed} onChange={(event) => setSeed(event.target.value)} />
            <button type="button" className="btn btn-tiny" onClick={randomize}>Random</button>
          </div>
        </label>

        <div className="field">
          <span>Style</span>
          <div className="option-grid">
            {STYLES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`option ${style === entry.id ? 'is-active' : ''}`}
                onClick={() => setStyle(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span>Palette</span>
          <div className="palette-grid">
            {Object.entries(PALETTES).map(([id, entry]) => (
              <button
                key={id}
                type="button"
                className={`palette ${palette === id ? 'is-active' : ''}`}
                onClick={() => setPalette(id)}
                title={entry.label}
              >
                <span
                  className="palette-swatch"
                  style={{ background: `linear-gradient(90deg, ${entry.stops.join(', ')})` }}
                />
                <span>{entry.label}</span>
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span>Detail · {Math.round(detail * 100)}%</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={detail}
            onChange={(event) => setDetail(Number(event.target.value))}
          />
        </label>

        <label className="field">
          <span>Canvas</span>
          <select value={sizeId} onChange={(event) => setSizeId(event.target.value)}>
            {SIZES.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.label}</option>
            ))}
          </select>
        </label>

        <div className="control-actions">
          <button type="button" className="btn btn-primary" onClick={download} disabled={busy}>
            Download PNG
          </button>
          <button type="button" className="btn btn-ghost" onClick={randomize} disabled={busy}>
            New seed
          </button>
        </div>

        <p className="muted small">
          Pixels are generated in your browser from a seeded value-noise field — no image service, no uploads.
        </p>
      </section>

      <section className="card studio-canvas">
        <header className="card-head">
          <h3>Render</h3>
          <span className="tag tag-live">{busy ? 'SYNTHESISING' : 'READY'}</span>
        </header>
        <div className="canvas-frame">
          <canvas ref={canvasRef} aria-label="Generated artwork" />
          {busy ? <div className="canvas-overlay">rendering field…</div> : null}
        </div>
        <div className="meta-row">
          <span>{size.width}×{size.height}</span>
          <span>{STYLES.find((entry) => entry.id === style)?.label}</span>
          <span>{PALETTES[palette]?.label}</span>
          <span>fingerprint {meta?.fingerprint ?? '—'}</span>
        </div>
      </section>
    </div>
  );
}
