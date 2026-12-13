/**
 * Motion scene engine.
 *
 * Frames are deterministic in time: the same (scene, seed, t) always produces
 * the same particle layout, so the recorded clip is reproducible and the math
 * can be tested without a canvas.
 */

import { hashString, mulberry32, clamp } from './random.js';
import { PALETTES, hexToRgb } from './artEngine.js';

export const SCENES = [
  { id: 'orbital', label: 'Orbital core' },
  { id: 'warp', label: 'Warp tunnel' },
  { id: 'pulse', label: 'Pulse field' },
];

export function createParticles(seed = 'nexora', count = 140) {
  const rng = mulberry32(hashString(`motion|${seed}`));
  return Array.from({ length: count }, (_, index) => ({
    id: index,
    angle: rng() * Math.PI * 2,
    orbit: 0.08 + rng() * 0.42,
    speed: 0.15 + rng() * 0.85,
    size: 0.6 + rng() * 2.6,
    depth: rng(),
    hue: rng(),
  }));
}

/** Normalised position of a particle at time t (seconds). */
export function particlePosition(particle, t, scene = 'orbital') {
  if (scene === 'warp') {
    const travel = ((particle.orbit + t * particle.speed * 0.35) % 1);
    const angle = particle.angle + t * 0.06;
    return {
      x: clamp(0.5 + Math.cos(angle) * travel * 0.72, 0, 1),
      y: clamp(0.5 + Math.sin(angle) * travel * 0.72, 0, 1),
      scale: 0.15 + travel * 1.4,
      trail: travel * 0.16,
    };
  }

  if (scene === 'pulse') {
    const wave = Math.sin(t * 1.6 + particle.angle * 3) * 0.06;
    return {
      x: clamp(0.5 + Math.cos(particle.angle) * (particle.orbit + wave), 0, 1),
      y: clamp(0.5 + Math.sin(particle.angle) * (particle.orbit + wave) * 0.82, 0, 1),
      scale: 0.4 + particle.depth * 0.9,
      trail: 0,
    };
  }

  const angle = particle.angle + t * particle.speed;
  const orbit = particle.orbit * (0.82 + 0.18 * Math.sin(t * 0.9 + particle.angle));
  return {
    x: clamp(0.5 + Math.cos(angle) * orbit, 0, 1),
    y: clamp(0.5 + Math.sin(angle) * orbit * 0.92, 0, 1),
    scale: 0.35 + particle.depth * 1.1,
    trail: 0.05 + particle.depth * 0.12,
  };
}

function glow(ctx, x, y, radius, rgb, alpha) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, radius));
  gradient.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`);
  gradient.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(1, radius), 0, Math.PI * 2);
  ctx.fill();
}

export function drawMotionFrame(ctx, { width, height, t = 0, scene = 'orbital', seed = 'nexora', palette = 'aurora' }) {
  const stops = (PALETTES[palette] || PALETTES.aurora).stops.map(hexToRgb);
  const base = stops[0];
  const mid = stops[2] || stops[1];
  const bright = stops[stops.length - 1];
  const accent = stops[3] || stops[stops.length - 2];
  const particles = createParticles(seed, 150);
  const sceneId = SCENES.some((s) => s.id === scene) ? scene : 'orbital';

  ctx.clearRect(0, 0, width, height);
  const backdrop = ctx.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, Math.max(width, height) * 0.75);
  backdrop.addColorStop(0, `rgb(${base[0] + 18},${base[1] + 20},${base[2] + 30})`);
  backdrop.addColorStop(1, `rgb(${base[0]},${base[1]},${base[2]})`);
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, width, height);

  ctx.globalCompositeOperation = 'lighter';

  if (sceneId === 'pulse') {
    for (let ring = 0; ring < 5; ring += 1) {
      const phase = (t * 0.35 + ring / 5) % 1;
      const radius = phase * Math.max(width, height) * 0.6;
      ctx.strokeStyle = `rgba(${accent[0]},${accent[1]},${accent[2]},${0.32 * (1 - phase)})`;
      ctx.lineWidth = 1 + (1 - phase) * 4;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (sceneId === 'warp') {
    for (let i = 0; i < 26; i += 1) {
      const angle = (i / 26) * Math.PI * 2 + t * 0.08;
      const inner = ((t * 0.4 + i / 26) % 1) * Math.max(width, height) * 0.5;
      const outer = inner + 40 + (i % 5) * 16;
      ctx.strokeStyle = `rgba(${bright[0]},${bright[1]},${bright[2]},0.16)`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(width / 2 + Math.cos(angle) * inner, height / 2 + Math.sin(angle) * inner);
      ctx.lineTo(width / 2 + Math.cos(angle) * outer, height / 2 + Math.sin(angle) * outer);
      ctx.stroke();
    }
  }

  for (const particle of particles) {
    const position = particlePosition(particle, t, sceneId);
    const x = position.x * width;
    const y = position.y * height;
    const color = particle.hue > 0.72 ? bright : particle.hue > 0.36 ? accent : mid;
    const radius = particle.size * position.scale * (width / 900) * 3.4;
    const alpha = 0.28 + particle.depth * 0.55;

    if (position.trail > 0) {
      const previous = particlePosition(particle, Math.max(0, t - 0.12), sceneId);
      ctx.strokeStyle = `rgba(${color[0]},${color[1]},${color[2]},${alpha * 0.5})`;
      ctx.lineWidth = Math.max(1, radius * 0.6);
      ctx.beginPath();
      ctx.moveTo(previous.x * width, previous.y * height);
      ctx.lineTo(x, y);
      ctx.stroke();
    }

    glow(ctx, x, y, radius * 4.2, color, alpha * 0.5);
    ctx.fillStyle = `rgba(${color[0]},${color[1]},${color[2]},${clamp(alpha + 0.25, 0, 1)})`;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.7, radius), 0, Math.PI * 2);
    ctx.fill();
  }

  if (sceneId === 'orbital') {
    glow(ctx, width / 2, height / 2, Math.min(width, height) * 0.16, bright, 0.34);
    ctx.strokeStyle = `rgba(${accent[0]},${accent[1]},${accent[2]},0.28)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(width / 2, height / 2, width * 0.34, height * 0.19, t * 0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(width / 2, height / 2, width * 0.22, height * 0.3, -t * 0.18, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.globalCompositeOperation = 'source-over';

  const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.25, width / 2, height / 2, Math.max(width, height) * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}
