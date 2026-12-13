import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FALLBACK_ITEMS,
  FEEDS,
  clearNewsCache,
  fetchNews,
  filterByTopic,
  parseRss,
} from '../server/lib/news.js';

const HN_PAYLOAD = {
  hits: [
    {
      objectID: '1',
      title: 'New AI agent framework ships',
      url: 'https://example.com/agent',
      created_at: '2026-01-02T10:00:00.000Z',
      points: 120,
      num_comments: 40,
    },
    {
      objectID: '2',
      title: 'Climate battery breakthrough',
      url: 'https://example.com/battery',
      created_at: '2026-01-02T09:00:00.000Z',
      points: 30,
      num_comments: 5,
    },
  ],
};

const RSS_XML = `<?xml version="1.0"?><rss version="2.0"><channel>
  <item>
    <title>Verge AI story</title>
    <link>https://example.com/verge</link>
    <description>Something &amp; something else</description>
    <pubDate>Tue, 02 Jan 2026 11:00:00 GMT</pubDate>
  </item>
</channel></rss>`;

function liveFetcher() {
  return async (url) => {
    const body = url.includes('hn.algolia') ? JSON.stringify(HN_PAYLOAD) : RSS_XML;
    return { ok: true, status: 200, text: async () => body };
  };
}

const failingFetcher = async () => {
  throw new Error('network down');
};

test('parses RSS items into normalised articles', () => {
  const items = parseRss(RSS_XML, FEEDS[1]);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Verge AI story');
  assert.equal(items[0].url, 'https://example.com/verge');
  assert.equal(items[0].source, FEEDS[1].label);
  assert.match(items[0].summary, /Something & something else/);
  assert.equal(items[0].publishedAt, '2026-01-02T11:00:00.000Z');
});

test('aggregates live feeds, newest first, with per-source status', async () => {
  clearNewsCache();
  const result = await fetchNews({ limit: 6, fetcher: liveFetcher(), now: 1_700_000_000_000 });
  assert.equal(result.source, 'live');
  assert.equal(result.cached, false);
  assert.equal(result.sources.length, FEEDS.length);
  assert.ok(result.sources.every((source) => source.status === 'live'));
  assert.ok(result.liveCount >= 3);
  assert.ok(result.items.length >= 3);
  for (const item of result.items) {
    assert.ok(item.title.length > 0);
    assert.match(item.url, /^https?:\/\//);
    assert.ok(item.source.length > 0);
    assert.ok(Array.isArray(item.tags));
  }
  const times = result.items.map((item) => Date.parse(item.publishedAt));
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
});

test('a warm cache answers without refetching', async () => {
  clearNewsCache();
  const fetcher = liveFetcher();
  let calls = 0;
  const countingFetcher = async (url) => {
    calls += 1;
    return fetcher(url);
  };
  const now = 1_700_000_100_000;
  const first = await fetchNews({ limit: 5, fetcher: countingFetcher, now });
  assert.equal(first.source, 'live');
  const callsAfterFirst = calls;
  const second = await fetchNews({ limit: 5, fetcher: countingFetcher, now: now + 1_000 });
  assert.equal(second.source, 'cache');
  assert.equal(second.cached, true);
  assert.equal(calls, callsAfterFirst, 'cache hit must not hit the network');
  assert.equal(second.items.length, first.items.length);
});

test('force bypasses the cache', async () => {
  clearNewsCache();
  const fetcher = liveFetcher();
  const now = 1_700_000_200_000;
  await fetchNews({ limit: 4, fetcher, now });
  const forced = await fetchNews({ limit: 4, fetcher, now: now + 500, force: true });
  assert.equal(forced.source, 'live');
  assert.equal(forced.cached, false);
});

test('topic filtering narrows the feed', async () => {
  clearNewsCache();
  const result = await fetchNews({ topic: 'climate', limit: 8, fetcher: liveFetcher(), now: 1_700_000_300_000 });
  assert.equal(result.source, 'live');
  assert.ok(result.items.length >= 1);
  assert.ok(result.items.some((item) => /battery/i.test(item.title)));
});

test('filterByTopic matches titles, summaries and tags', () => {
  const items = [
    { title: 'Model release', summary: 'agents everywhere', tags: ['ai'] },
    { title: 'Battery news', summary: 'grid storage', tags: ['climate', 'energy'] },
  ];
  assert.equal(filterByTopic(items, 'climate').length, 1);
  assert.equal(filterByTopic(items, 'agents').length, 1);
  assert.equal(filterByTopic(items, '').length, 2);
});

test('a total network failure is labelled as a fallback, never as live', async () => {
  clearNewsCache();
  const result = await fetchNews({ limit: 5, fetcher: failingFetcher, now: 1_700_000_400_000 });
  assert.equal(result.source, 'fallback');
  assert.ok(result.sources.every((source) => source.status === 'unavailable'));
  assert.ok(result.sources.every((source) => typeof source.error === 'string'));
  assert.match(result.note, /sample/i);
  assert.ok(result.items.length > 0);
  assert.ok(result.items.length <= Math.min(5, FALLBACK_ITEMS.length));
});
