import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTES, SIZES, STYLES, generateArtwork } from '../client/src/lib/artEngine.js';
import { SCENES, createParticles, drawMotionFrame, particlePosition } from '../client/src/lib/motionEngine.js';

test('artwork exposes styles, palettes and sizes', () => {
  assert.ok(STYLES.length >= 3);
  assert.ok(Object.keys(PALETTES).length >= 6);
  assert.ok(SIZES.length >= 2);
});

test('artwork pixels are deterministic for a seed', () => {
  const a = generateArtwork({ width: 96, height: 64, style: 'nebula', palette: 'aurora', seed: 'test', detail: 0.5 });
  const b = generateArtwork({ width: 96, height: 64, style: 'nebula', palette: 'aurora', seed: 'test', detail: 0.5 });
  assert.equal(a.data.length, 96 * 64 * 4);
  assert.equal(a.width, 96);
  assert.equal(a.height, 64);
  assert.equal(a.meta.fingerprint, b.meta.fingerprint);
  assert.deepEqual(Array.from(a.data.slice(0, 4096)), Array.from(b.data.slice(0, 4096)));
});

test('a different seed or style changes the pixels', () => {
  const base = generateArtwork({ width: 64, height: 64, style: 'nebula', seed: 'one' });
  const otherSeed = generateArtwork({ width: 64, height: 64, style: 'nebula', seed: 'two' });
  const otherStyle = generateArtwork({ width: 64, height: 64, style: 'circuit', seed: 'one' });
  assert.notEqual(base.meta.fingerprint, otherSeed.meta.fingerprint);
  assert.notEqual(base.meta.fingerprint, otherStyle.meta.fingerprint);
  assert.notDeepEqual(Array.from(base.data.slice(0, 1024)), Array.from(otherStyle.data.slice(0, 1024)));
});

test('every style renders opaque pixels', () => {
  for (const style of STYLES.map((entry) => entry.id)) {
    const art = generateArtwork({ width: 48, height: 48, style, palette: 'aurora', seed: style });
    assert.equal(art.meta.style, style);
    for (let i = 3; i < art.data.length; i += 4) {
      assert.equal(art.data[i], 255, `alpha must be opaque for ${style}`);
    }
  }
});

test('sizes are clamped to a safe range', () => {
  const tiny = generateArtwork({ width: 1, height: 1 });
  assert.equal(tiny.width, 64);
  assert.equal(tiny.height, 64);
  const huge = generateArtwork({ width: 99999, height: 99999 });
  assert.equal(huge.width, 2048);
  assert.equal(huge.height, 2048);
});

test('motion particles stay inside the frame', () => {
  const particles = createParticles('nexora', 60);
  assert.equal(particles.length, 60);
  for (const scene of SCENES.map((entry) => entry.id)) {
    for (const t of [0, 0.4, 1.5, 4]) {
      for (const particle of particles) {
        const { x, y } = particlePosition(particle, t, scene);
        assert.ok(Number.isFinite(x) && Number.isFinite(y), `${scene} produced NaN at t=${t}`);
        assert.ok(x >= 0 && x <= 1, `${scene} x out of bounds: ${x}`);
        assert.ok(y >= 0 && y <= 1, `${scene} y out of bounds: ${y}`);
      }
    }
  }
});

test('motion frames are deterministic in time', () => {
  const a = particlePosition(createParticles('seed', 10)[3], 2.25, 'orbital');
  const b = particlePosition(createParticles('seed', 10)[3], 2.25, 'orbital');
  assert.deepEqual(a, b);
});

test('drawMotionFrame paints through a canvas context', () => {
  const calls = [];
  const gradient = { addColorStop: () => calls.push('colorStop') };
  const ctx = {
    createRadialGradient: () => gradient,
    createLinearGradient: () => gradient,
    clearRect: () => calls.push('clear'),
    fillRect: () => calls.push('fillRect'),
    beginPath: () => calls.push('begin'),
    arc: () => calls.push('arc'),
    ellipse: () => calls.push('ellipse'),
    moveTo: () => calls.push('moveTo'),
    lineTo: () => calls.push('lineTo'),
    closePath: () => {},
    fill: () => calls.push('fill'),
    stroke: () => calls.push('stroke'),
  };
  drawMotionFrame(ctx, { width: 320, height: 180, t: 1.2, scene: 'orbital', seed: 'nexora', palette: 'aurora' });
  assert.ok(calls.includes('clear'));
  assert.ok(calls.filter((call) => call === 'arc').length >= 10);
  assert.ok(calls.filter((call) => call === 'fill').length >= 10);
});
