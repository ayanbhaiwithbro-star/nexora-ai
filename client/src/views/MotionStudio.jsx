import { useEffect, useRef, useState } from 'react';
import { PALETTES } from '../lib/artEngine.js';
import { SCENES, drawMotionFrame } from '../lib/motionEngine.js';

const ASPECTS = [
  { id: 'wide', label: '16:9 · 1280×720', width: 1280, height: 720 },
  { id: 'square', label: '1:1 · 900×900', width: 900, height: 900 },
  { id: 'portrait', label: '9:16 · 720×1280', width: 720, height: 1280 },
];

const DURATIONS = [3, 5, 8];
const RATES = [24, 30];

export default function MotionStudio({ preset = {} }) {
  const [scene, setScene] = useState('orbital');
  const [palette, setPalette] = useState('aurora');
  const [seed, setSeed] = useState(preset.prompt ? String(preset.prompt).slice(0, 24) : 'nexora-01');
  const [duration, setDuration] = useState(5);
  const [fps, setFps] = useState(30);
  const [aspectId, setAspectId] = useState('wide');
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [videoUrl, setVideoUrl] = useState(null);
  const [error, setError] = useState(null);

  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const recordStartRef = useRef(0);
  const durationRef = useRef(duration);
  const recordingRef = useRef(false);
  const stopRef = useRef(null);
  const urlRef = useRef(null);
  const mountedRef = useRef(true);

  const aspect = ASPECTS.find((entry) => entry.id === aspectId) || ASPECTS[0];
  durationRef.current = duration;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelAnimationFrame(rafRef.current);
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      recordingRef.current = false;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    const start = performance.now();

    const tick = () => {
      const t = (performance.now() - start) / 1000;
      drawMotionFrame(ctx, {
        width: canvas.width,
        height: canvas.height,
        t,
        scene,
        seed,
        palette,
      });

      if (recordingRef.current) {
        const ratio = Math.min(1, (performance.now() - recordStartRef.current) / (durationRef.current * 1000));
        setProgress(ratio);
        if (ratio >= 1) stopRef.current?.();
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [scene, seed, palette, aspect.width, aspect.height]);

  const setVideo = (nextUrl) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = nextUrl;
    setVideoUrl(nextUrl);
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    recordingRef.current = false;
    setRecording(false);
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  };
  stopRef.current = stopRecording;

  const startRecording = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      setError('This browser cannot capture a canvas stream. Try Chrome, Edge or Firefox.');
      return;
    }

    try {
      const stream = canvas.captureStream(fps);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        stream.getTracks().forEach((track) => track.stop());
        if (!mountedRef.current) return;
        if (blob.size > 0) {
          setVideo(URL.createObjectURL(blob));
          setProgress(1);
        } else {
          setError('The recorder produced an empty clip — try again.');
        }
      };

      recorder.start(200);
      recorderRef.current = recorder;
      recordStartRef.current = performance.now();
      recordingRef.current = true;
      setError(null);
      setProgress(0);
      setVideo(null);
      setRecording(true);
    } catch (recordError) {
      setError(recordError.message);
    }
  };

  return (
    <div className="studio-layout">
      <section className="card studio-controls">
        <header className="card-head">
          <h3>Scene controls</h3>
          <span className="tag tag-muted">REAL-TIME</span>
        </header>

        <div className="field">
          <span>Scene</span>
          <div className="option-grid">
            {SCENES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`option ${scene === entry.id ? 'is-active' : ''}`}
                onClick={() => setScene(entry.id)}
                disabled={recording}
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
                disabled={recording}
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
          <span>Seed</span>
          <div className="inline-field">
            <input value={seed} onChange={(event) => setSeed(event.target.value)} disabled={recording} />
            <button
              type="button"
              className="btn btn-tiny"
              onClick={() => setSeed(Math.random().toString(36).slice(2, 8))}
              disabled={recording}
            >
              Random
            </button>
          </div>
        </label>

        <div className="field">
          <span>Length</span>
          <div className="option-grid">
            {DURATIONS.map((entry) => (
              <button
                key={entry}
                type="button"
                className={`option ${duration === entry ? 'is-active' : ''}`}
                onClick={() => setDuration(entry)}
                disabled={recording}
              >
                {entry}s
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span>Frame rate</span>
          <div className="option-grid">
            {RATES.map((entry) => (
              <button
                key={entry}
                type="button"
                className={`option ${fps === entry ? 'is-active' : ''}`}
                onClick={() => setFps(entry)}
                disabled={recording}
              >
                {entry} fps
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span>Format</span>
          <select value={aspectId} onChange={(event) => setAspectId(event.target.value)} disabled={recording}>
            {ASPECTS.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.label}</option>
            ))}
          </select>
        </label>

        <div className="control-actions">
          {recording ? (
            <button type="button" className="btn btn-danger" onClick={stopRecording}>
              Stop · {Math.round(progress * 100)}%
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={startRecording}>
              Record clip
            </button>
          )}
          {videoUrl ? (
            <a className="btn btn-ghost" href={videoUrl} download={`nexora-${scene}-${Date.now()}.webm`}>
              Download WebM
            </a>
          ) : null}
        </div>

        {error ? <div className="banner banner-warn">{error}</div> : null}
        <p className="muted small">
          Frames are drawn live in the browser and captured with MediaRecorder — nothing is uploaded, and the same seed
          always rebuilds the same clip.
        </p>
      </section>

      <section className="card studio-canvas">
        <header className="card-head">
          <h3>Preview</h3>
          <span className={`tag ${recording ? 'tag-rec' : 'tag-live'}`}>{recording ? 'RECORDING' : 'LIVE'}</span>
        </header>

        <div className="canvas-frame motion-frame">
          <canvas ref={canvasRef} width={aspect.width} height={aspect.height} aria-label="Animated scene preview" />
        </div>

        <div className="progress" aria-hidden={!recording}>
          <div className="progress-bar" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>

        {videoUrl ? (
          <div className="video-block">
            <video src={videoUrl} controls loop playsInline />
            <p className="muted small">Captured clip · WebM (VP9 where supported)</p>
          </div>
        ) : (
          <p className="muted small">Record a clip to preview and download the captured video.</p>
        )}
      </section>
    </div>
  );
}
