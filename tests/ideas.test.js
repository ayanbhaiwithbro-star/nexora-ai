import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMAINS, generateIdeas, listDomains } from '../server/lib/ideas.js';

test('lists every idea domain with a label', () => {
  const domains = listDomains();
  assert.ok(domains.length >= 8, 'expected at least eight domains');
  assert.equal(domains.length, Object.keys(DOMAINS).length);
  for (const domain of domains) {
    assert.equal(typeof domain.id, 'string');
    assert.ok(domain.label.length > 2);
  }
});

test('the same seed reproduces identical ideas', () => {
  const a = generateIdeas({ domain: 'ai', focus: 'on-device video', count: 5, seed: 42 });
  const b = generateIdeas({ domain: 'ai', focus: 'on-device video', count: 5, seed: 42 });
  assert.deepEqual(a, b);
});

test('a different seed produces a different batch', () => {
  const a = generateIdeas({ domain: 'ai', count: 6, seed: 1 });
  const b = generateIdeas({ domain: 'ai', count: 6, seed: 2 });
  assert.notDeepEqual(
    a.map((idea) => idea.title),
    b.map((idea) => idea.title),
  );
});

test('ideas are complete, scored and ranked best first', () => {
  const ideas = generateIdeas({ domain: 'climate', count: 8, seed: 7 });
  assert.equal(ideas.length, 8);
  for (const idea of ideas) {
    assert.equal(idea.domain, 'climate');
    assert.ok(idea.title.length > 5);
    assert.ok(idea.pitch.length > 40);
    assert.ok(idea.whyNow.length > 0);
    assert.ok(idea.firstStep.length > 0);
    assert.ok(idea.metric.length > 0);
    assert.ok(idea.tags.length >= 3);
    assert.match(idea.id, /^NX-[A-Z0-9]+$/);
    for (const key of ['novelty', 'feasibility', 'impact']) {
      assert.ok(idea.scores[key] >= 1 && idea.scores[key] <= 100, `${key} out of range`);
    }
    assert.ok(idea.scores.score > 0 && idea.scores.score <= 100);
  }
  const scores = ideas.map((idea) => idea.scores.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  assert.equal(new Set(ideas.map((idea) => idea.id)).size, ideas.length);
});

test('the focus is carried into every brief', () => {
  const ideas = generateIdeas({ domain: 'health', focus: 'rural triage', count: 3, seed: 3 });
  assert.ok(ideas.every((idea) => idea.title.includes('rural triage')));
  assert.ok(ideas.every((idea) => idea.pitch.includes('rural triage')));
});

test('count is clamped and unknown domains fall back to ai', () => {
  assert.equal(generateIdeas({ domain: 'nope', count: 99, seed: 1 }).length, 12);
  assert.ok(generateIdeas({ domain: 'nope', count: 2, seed: 1 }).every((idea) => idea.domain === 'ai'));
  assert.equal(generateIdeas({ domain: 'ai', count: 0, seed: 1 }).length, 1);
});
