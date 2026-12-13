/**
 * Procedural image synthesis.
 *
 * Real pixels are generated from a seeded value-noise field, so the same
 * (style, palette, seed, detail) tuple always produces the same artwork. Pure
 * functions only — no DOM — which keeps it testable in Node and reusable by the
 * motion studio.
 */

import { hashString, mulberry32, clamp } from './random.js';

export const PALETTES = {
  aurora: { label: 'Aurora', stops: ['#030616', '#0e4f6e', '#22d3ee', '#a5f3fc', '#f5d0fe'] },
  violet: { label: 'Violet drift', stops: ['#08030f', '#3b0a63', '#7c3aed', '#c4b5fd', '#fdf4ff'] },
  ember: { label: 'Ember', stops: ['#0a0402', '#5a1408', '#ea580c', '#fbbf24', '#fff7ed'] },
  lime: { label: 'Lime signal', stops: ['#020806', '#0f3d2e', '#34d399', '#bef264', '#f7fee7'] },
  mono: { label: 'Signal mono', stops: ['#050505', '#1f2937', '#6b7280', '#d1d5db', '#ffffff'] },
  sakura: { label: 'Sakura', stops: ['#0b0510', '#4a0d3a', '#db2777', '#f9a8d4', '#fff1f7'] },
};

export const STYLES = [
  { id: 'nebula', label: 'Nebula field' },
  { id: 'circuit', label: 'Circuit lattice' },
  { id: 'bloom', label: 'Radial bloom' },
  { id: 'grid', label: 'Kinetic grid' },
];

export const SIZES = [
  { id: 'square', label: 'Square 1:1', width: 900, height: 900 },
  { id: 'wide', label: 'Wide 16:9', width: 1280, height: 720 },
  { id: 'portrait', label: 'Portrait 4:5', width: 880, height: 1100 },
];

export function hexToRgb(hex) {
  const clean = String(hex).replace('#', '');
  const value = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

export function mixRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

export function sampleRamp(stops, t) {
  const clamped = clamp(t, 0, 1);
  const scaled = clamped * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  return mixRgb(stops[index], stops[index + 1], scaled - index);
}

function makeNoiseGrid(rng, size) {
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rng();
  return grid;
}

function sampleGrid(grid, size, x, y) {
  const fx = x * (size - 1);
  const fy = y * (size - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(size - 1, x0 + 1);
  const y1 = Math.min(size - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const top = grid[y0 * size + x0] * (1 - sx) + grid[y0 * size + x1] * sx;
  const bottom = grid[y1 * size + x0] * (1 - sx) + grid[y1 * size + x1] * sx;
  return top * (1 - sy) + bottom * sy;
}

function blendPixel(data, width, height, x, y, rgb, alpha = 1) {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const index = (y * width + x) * 4;
  const a = clamp(alpha, 0, 1);
  data[index] = data[index] + (rgb[0] - data[index]) * a;
  data[index + 1] = data[index + 1] + (rgb[1] - data[index + 1]) * a;
  data[index + 2] = data[index + 2] + (rgb[2] - data[index + 2]) * a;
  data[index + 3] = 255;
}

function addPixel(data, width, height, x, y, rgb, intensity = 1) {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const index = (y * width + x) * 4;
  data[index] = clamp(data[index] + rgb[0] * intensity, 0, 255);
  data[index + 1] = clamp(data[index + 1] + rgb[1] * intensity, 0, 255);
  data[index + 2] = clamp(data[index + 2] + rgb[2] * intensity, 0, 255);
  data[index + 3] = 255;
}

function plotLine(data, width, height, x0, y0, x1, y1, rgb, intensity = 1, glow = 0.35) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(x0 + dx * t);
    const y = Math.round(y0 + dy * t);
    addPixel(data, width, height, x, y, rgb, intensity);
    if (glow > 0) {
      addPixel(data, width, height, x + 1, y, rgb, intensity * glow);
      addPixel(data, width, height, x, y + 1, rgb, intensity * glow);
      addPixel(data, width, height, x - 1, y, rgb, intensity * glow * 0.6);
      addPixel(data, width, height, x, y - 1, rgb, intensity * glow * 0.6);
    }
  }
}

function fillCircle(data, width, height, cx, cy, radius, rgb, intensity = 1) {
  const r = Math.max(1, radius);
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
      const distance = Math.hypot(x - cx, y - cy);
      if (distance > r) continue;
      const falloff = 1 - distance / r;
      addPixel(data, width, height, x, y, rgb, intensity * falloff * falloff);
    }
  }
}

function paintBackground(data, width, height, stops, mode = 'vertical') {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const t = mode === 'vertical' ? y / height : mode === 'radial'
        ? clamp(Math.hypot(x / width - 0.5, y / height - 0.5) * 1.7, 0, 1)
        : (x / width + y / height) / 2;
      const rgb = sampleRamp(stops.slice(0, 3), 0.08 + t * 0.42);
      const index = (y * width + x) * 4;
      data[index] = rgb[0];
      data[index + 1] = rgb[1];
      data[index + 2] = rgb[2];
      data[index + 3] = 255;
    }
  }
}

function renderNebula(data, width, height, stops, rng, detail) {
  const small = makeNoiseGrid(rng, 12);
  const medium = makeNoiseGrid(rng, 28);
  const fine = makeNoiseGrid(rng, 64);
  const tiny = makeNoiseGrid(rng, 120);
  const phase = rng() * Math.PI * 2;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = x / width;
      const v = y / height;
      const warp = sampleGrid(small, 12, u, v);
      const n =
        sampleGrid(medium, 28, u + warp * 0.18, v + warp * 0.12) * 0.42 +
        sampleGrid(fine, 64, u * 1.7 + warp * 0.2, v * 1.7) * 0.3 +
        sampleGrid(tiny, 120, u * 3.1, v * 3.1 + warp) * 0.18 * detail;
      const radial = 1 - clamp(Math.hypot(u - 0.5, v - 0.5) * 1.85, 0, 1);
      const filament = 0.5 + 0.5 * Math.sin((u * 5.5 + v * 3.2) * Math.PI + phase + n * 5);
      const t = clamp(n * 1.35 + radial * 0.55 + filament * 0.16 * detail - 0.14, 0, 1);
      const rgb = sampleRamp(stops, t);
      const index = (y * width + x) * 4;
      data[index] = rgb[0];
      data[index + 1] = rgb[1];
      data[index + 2] = rgb[2];
      data[index + 3] = 255;
    }
  }

  const starCount = Math.round(90 + detail * 260);
  for (let i = 0; i < starCount; i += 1) {
    const x = Math.floor(rng() * width);
    const y = Math.floor(rng() * height);
    const intensity = 0.35 + rng() * 0.9;
    addPixel(data, width, height, x, y, [255, 255, 255], intensity * 0.75);
    if (rng() > 0.86) {
      addPixel(data, width, height, x + 1, y, [190, 230, 255], intensity * 0.4);
      addPixel(data, width, height, x - 1, y, [190, 230, 255], intensity * 0.4);
      addPixel(data, width, height, x, y + 1, [190, 230, 255], intensity * 0.4);
      addPixel(data, width, height, x, y - 1, [190, 230, 255], intensity * 0.4);
    }
  }
}

function renderCircuit(data, width, height, stops, rng, detail) {
  paintBackground(data, width, height, stops, 'diagonal');
  const bright = hexToRgb(stops[stops.length - 1]);
  const mid = hexToRgb(stops[stops.length - 2]);
  const accent = hexToRgb(stops[3] || stops[stops.length - 2]);
  const pathCount = Math.round(14 + detail * 30);
  const step = Math.max(10, Math.round(Math.min(width, height) / 26));

  for (let p = 0; p < pathCount; p += 1) {
    let x = Math.round(rng() * width);
    let y = Math.round(rng() * height);
    const segments = 8 + Math.floor(rng() * 22);
    const color = rng() > 0.55 ? bright : mid;
    const intensity = 0.25 + rng() * 0.6;

    for (let s = 0; s < segments; s += 1) {
      const horizontal = rng() > 0.5;
      const distance = step * (1 + Math.floor(rng() * 5));
      const nx = horizontal ? x + (rng() > 0.5 ? distance : -distance) : x;
      const ny = horizontal ? y : y + (rng() > 0.5 ? distance : -distance);
      plotLine(data, width, height, x, y, nx, ny, color, intensity, 0.28);
      x = nx;
      y = ny;
    }
    fillCircle(data, width, height, x, y, 2 + rng() * 3.4, accent, 0.9);
    if (rng() > 0.6) fillCircle(data, width, height, x, y, 7 + rng() * 6, accent, 0.16);
  }
}

function renderBloom(data, width, height, stops, rng, detail) {
  paintBackground(data, width, height, stops, 'radial');
  const cx = width * (0.42 + rng() * 0.16);
  const cy = height * (0.42 + rng() * 0.16);
  const petals = 4 + Math.floor(rng() * 7);
  const phase = rng() * Math.PI * 2;
  const scale = Math.max(width, height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const radius = Math.hypot(dx, dy) / (scale * 0.5);
      const theta = Math.atan2(dy, dx);
      const petal = 0.5 + 0.5 * Math.sin(theta * petals + phase + radius * 4);
      const rings = 0.5 + 0.5 * Math.sin(radius * 34 - phase * 2);
      const falloff = clamp(1 - radius * 1.12, 0, 1);
      const t = clamp(falloff * (0.42 + petal * 0.5) + rings * 0.16 * detail, 0, 1);
      const rgb = sampleRamp(stops, t);
      const index = (y * width + x) * 4;
      const glow = falloff * falloff;
      data[index] = clamp(rgb[0] + 200 * glow * 0.25, 0, 255);
      data[index + 1] = clamp(rgb[1] + 220 * glow * 0.2, 0, 255);
      data[index + 2] = clamp(rgb[2] + 255 * glow * 0.22, 0, 255);
      data[index + 3] = 255;
    }
  }

  const core = hexToRgb(stops[stops.length - 1]);
  for (let i = 0; i < 40; i += 1) {
    const angle = rng() * Math.PI * 2;
    const distance = rng() * scale * 0.42;
    fillCircle(
      data,
      width,
      height,
      cx + Math.cos(angle) * distance,
      cy + Math.sin(angle) * distance,
      1 + rng() * 2.4,
      core,
      0.5,
    );
  }
}

function renderGrid(data, width, height, stops, rng, detail) {
  paintBackground(data, width, height, stops, 'diagonal');
  const line = hexToRgb(stops[stops.length - 1]);
  const accent = hexToRgb(stops[3] || stops[stops.length - 2]);
  const horizon = height * 0.42;
  const columns = 18 + Math.round(detail * 14);

  for (let i = 0; i <= columns; i += 1) {
    const t = i / columns;
    const topX = width * (0.5 + (t - 0.5) * 0.24);
    const bottomX = width * (t - 0.5) * 2.2 + width / 2;
    plotLine(data, width, height, topX, horizon, bottomX, height, line, 0.22 + t * 0.2, 0.2);
  }

  for (let i = 1; i <= 16; i += 1) {
    const t = i / 16;
    const y = horizon + (height - horizon) * t * t;
    plotLine(data, width, height, 0, y, width, y, line, 0.16 + t * 0.24, 0.18);
  }

  for (let i = 0; i < 7; i += 1) {
    const startX = rng() * width;
    const amplitude = 10 + rng() * 90;
    const y = horizon - rng() * horizon * 0.7;
    let prevX = startX;
    let prevY = y;
    for (let s = 1; s <= 22; s += 1) {
      const x = startX + s * (width / 22);
      const ny = y + Math.sin(s * 0.7 + rng()) * amplitude * (1 - s / 30);
      plotLine(data, width, height, prevX, prevY, x, ny, accent, 0.5, 0.4);
      prevX = x;
      prevY = ny;
    }
  }

  fillCircle(data, width, height, width / 2, horizon, 5, accent, 0.8);
  fillCircle(data, width, height, width / 2, horizon, 40, accent, 0.12);
}

/**
 * @returns {{width:number,height:number,data:Uint8ClampedArray,meta:object}}
 */
export function generateArtwork({
  width = 900,
  height = 900,
  style = 'nebula',
  palette = 'aurora',
  seed = 'nexora',
  detail = 0.6,
} = {}) {
  const safeWidth = clamp(Math.round(width), 64, 2048);
  const safeHeight = clamp(Math.round(height), 64, 2048);
  const paletteData = PALETTES[palette] || PALETTES.aurora;
  const stops = paletteData.stops.map(hexToRgb);
  const styleId = STYLES.some((s) => s.id === style) ? style : 'nebula';
  const rng = mulberry32(hashString(`${styleId}|${palette}|${seed}|${detail}`));
  const data = new Uint8ClampedArray(safeWidth * safeHeight * 4);
  const detailValue = clamp(Number(detail) || 0, 0, 1);

  if (styleId === 'circuit') renderCircuit(data, safeWidth, safeHeight, stops, rng, detailValue);
  else if (styleId === 'bloom') renderBloom(data, safeWidth, safeHeight, stops, rng, detailValue);
  else if (styleId === 'grid') renderGrid(data, safeWidth, safeHeight, stops, rng, detailValue);
  else renderNebula(data, safeWidth, safeHeight, stops, rng, detailValue);

  return {
    width: safeWidth,
    height: safeHeight,
    data,
    meta: {
      style: styleId,
      palette: paletteData.label,
      seed: String(seed),
      detail: detailValue,
      fingerprint: hashString(`${styleId}|${palette}|${seed}|${detailValue}`).toString(16),
    },
  };
}

export function drawArtworkToCanvas(canvas, artwork) {
  if (!canvas) return;
  canvas.width = artwork.width;
  canvas.height = artwork.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const image = ctx.createImageData(artwork.width, artwork.height);
  image.data.set(artwork.data);
  ctx.putImageData(image, 0, 0);
}
