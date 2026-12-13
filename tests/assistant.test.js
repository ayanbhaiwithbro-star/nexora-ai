import test from 'node:test';
import assert from 'node:assert/strict';
import { detectDomain, detectIntent, respond } from '../server/lib/assistant.js';
import { generateIdeas } from '../server/lib/ideas.js';

const noProviders = {};

test('empty input is handled without inventing work', async () => {
  const result = await respond({ message: '   ', allowCloud: false });
  assert.equal(result.intent, 'empty');
  assert.equal(result.engine, 'local');
  assert.ok(result.reply.length > 10);
});

test('greetings return an actionable briefing', async () => {
  const result = await respond({ message: 'hey jarvis', allowCloud: false, providers: noProviders });
  assert.equal(result.engine, 'local');
  assert.ok(result.reply.length > 20);
  assert.ok(Array.isArray(result.suggestions));
  assert.ok(result.suggestions.length >= 2);
});

test('a status request reports real process metrics', async () => {
  const result = await respond({
    message: 'give me a system briefing',
    allowCloud: false,
    providers: { status: async () => ({ uptimeSeconds: 125, engines: ['assistant', 'ideas', 'news'], memoryMb: 88 }) },
  });
  assert.equal(result.intent, 'status');
  assert.match(result.reply, /88 MB/);
  assert.match(result.reply, /2m 5s/);
});

test('an ideas request answers with the top scored concept', async () => {
  const ideas = generateIdeas({ domain: 'ai', count: 3, seed: 9 });
  const result = await respond({
    message: 'generate ideas for ai agents',
    allowCloud: false,
    providers: { ideas: async () => ideas },
  });
  assert.equal(result.intent, 'ideas');
  assert.ok(result.reply.includes(ideas[0].title));
  assert.ok(result.reply.includes(String(ideas[0].scores.score)));
  assert.ok(result.actions.some((action) => action.type === 'navigate' && action.view === 'ideas'));
});

test('a news request cites live items and their sources', async () => {
  const result = await respond({
    message: 'what is happening in ai right now?',
    allowCloud: false,
    providers: {
      news: async () => ({
        source: 'live',
        liveCount: 2,
        items: [
          { title: 'Agent framework ships', source: 'Hacker News' },
          { title: 'Chip startup raises', source: 'BBC Technology' },
        ],
      }),
    },
  });
  assert.equal(result.intent, 'news');
  assert.match(result.reply, /live/);
  assert.ok(result.reply.includes('Agent framework ships'));
  assert.ok(result.reply.includes('Hacker News'));
});

test('a failing news provider degrades to guidance, not an error', async () => {
  const result = await respond({
    message: 'latest headlines please',
    allowCloud: false,
    providers: { news: async () => { throw new Error('boom'); } },
  });
  assert.equal(result.intent, 'news');
  assert.ok(result.reply.length > 20);
  assert.ok(result.actions.some((action) => action.view === 'news'));
});

test('intents and domains are classified consistently', () => {
  assert.equal(detectIntent('generate ideas for climate'), 'ideas');
  assert.equal(detectIntent('system status'), 'status');
  assert.equal(detectDomain('ideas for climate and energy'), 'climate');
  assert.equal(detectDomain('healthcare triage assistant'), 'health');
});

test('the cloud link is skipped when no key is configured', async () => {
  const previous = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const result = await respond({ message: 'hello', providers: noProviders });
    assert.equal(result.engine, 'local');
    assert.equal(result.model, undefined);
  } finally {
    if (previous !== undefined) process.env.OPENAI_API_KEY = previous;
  }
});
