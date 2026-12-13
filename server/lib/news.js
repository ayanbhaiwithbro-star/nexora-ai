/**
 * Live news feed.
 *
 * Uses keyless public endpoints (Hacker News Algolia search API and public RSS
 * feeds), caches per topic, and never pretends stale or bundled data is live:
 * every response reports `source` = live | cache | fallback per feed.
 */

const CACHE_TTL_MS = 90_000;
const REQUEST_TIMEOUT_MS = 6_000;

export const FEEDS = [
  {
    id: 'hacker-news',
    label: 'Hacker News',
    kind: 'hn',
    url: 'https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=30',
  },
  {
    id: 'bbc-tech',
    label: 'BBC Technology',
    kind: 'rss',
    url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
  },
  {
    id: 'verge',
    label: 'The Verge',
    kind: 'rss',
    url: 'https://www.theverge.com/rss/index.xml',
  },
];

export const FALLBACK_ITEMS = [
  {
    id: 'fallback-1',
    title: 'Open-weight models keep closing the gap on frontier benchmarks',
    summary: 'Smaller, cheaper models are now competitive on most everyday agent tasks, shifting the economics of AI products.',
    url: 'https://huggingface.co/models',
    source: 'Nexora sample feed',
    tags: ['ai', 'models'],
    publishedAt: null,
  },
  {
    id: 'fallback-2',
    title: 'Browser tooling pushes more inference onto the client',
    summary: 'WebGPU and quantised runtimes make on-device generation practical for image and audio workflows.',
    url: 'https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API',
    source: 'Nexora sample feed',
    tags: ['browser', 'ai'],
    publishedAt: null,
  },
  {
    id: 'fallback-3',
    title: 'Agent evaluation becomes the new release gate',
    summary: 'Teams are moving from ad-hoc prompt testing to trace-based evaluation suites before shipping agents.',
    url: 'https://arxiv.org/list/cs.AI/recent',
    source: 'Nexora sample feed',
    tags: ['agents', 'evaluation'],
    publishedAt: null,
  },
  {
    id: 'fallback-4',
    title: 'Energy-aware scheduling moves into mainstream data centres',
    summary: 'Workload shifting is being used to cut both cost and carbon intensity during peak grid hours.',
    url: 'https://www.iea.org/energy-system/electricity/data-centres',
    source: 'Nexora sample feed',
    tags: ['climate', 'infrastructure'],
    publishedAt: null,
  },
  {
    id: 'fallback-5',
    title: 'Generative video gets cheaper per second of output',
    summary: 'Distilled diffusion pipelines are cutting render time, which changes what a solo creator can produce.',
    url: 'https://arxiv.org/list/cs.CV/recent',
    source: 'Nexora sample feed',
    tags: ['video', 'ai'],
    publishedAt: null,
  },
  {
    id: 'fallback-6',
    title: 'Health systems pilot ambient documentation at scale',
    summary: 'Early deployments report more face-to-face time, with human review still required for every note.',
    url: 'https://www.who.int/health-topics/digital-health',
    source: 'Nexora sample feed',
    tags: ['health', 'ai'],
    publishedAt: null,
  },
];

const cache = new Map();

function stripHtml(value = '') {
  return String(value)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(value, max = 220) {
  const text = stripHtml(value);
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function tagFor(feedId, title) {
  const text = String(title).toLowerCase();
  const known = ['ai', 'agent', 'model', 'climate', 'energy', 'health', 'space', 'chip', 'robot', 'security', 'startup'];
  const found = known.filter((word) => text.includes(word));
  return found.length > 0 ? found.slice(0, 3) : [feedId];
}

export function normalizeHn(payload, feed) {
  const hits = Array.isArray(payload?.hits) ? payload.hits : [];
  return hits
    .filter((hit) => hit && (hit.title || hit.story_title))
    .map((hit, index) => {
      const title = stripHtml(hit.title || hit.story_title);
      return {
        id: `${feed.id}-${hit.objectID || index}`,
        title,
        summary: truncate(hit.story_text || hit.comment_text || `${hit.points ?? 0} points · ${hit.num_comments ?? 0} comments on Hacker News`),
        url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
        source: feed.label,
        tags: tagFor(feed.id, title),
        publishedAt: hit.created_at || null,
        points: Number.isFinite(hit.points) ? hit.points : null,
      };
    });
}

export function parseRss(xml, feed) {
  const text = String(xml || '');
  const blocks = [...text.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map((m) => m[0]);
  const entries = blocks.length > 0
    ? blocks
    : [...text.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)].map((m) => m[0]);

  return entries
    .map((block, index) => {
      const title = stripHtml((block.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
      const linkMatch = block.match(/<link[^>]*href="([^"]+)"/i) || block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
      const summaryRaw =
        (block.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1] ||
        (block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i) || [])[1] ||
        (block.match(/<content[^>]*>([\s\S]*?)<\/content>/i) || [])[1] ||
        '';
      const published =
        (block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] ||
        (block.match(/<published[^>]*>([\s\S]*?)<\/published>/i) || [])[1] ||
        (block.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i) || [])[1] ||
        null;
      if (!title) return null;
      return {
        id: `${feed.id}-${index}-${title.slice(0, 24).replace(/\W+/g, '-').toLowerCase()}`,
        title,
        summary: truncate(summaryRaw),
        url: stripHtml(linkMatch?.[1] || '') || feed.url,
        source: feed.label,
        tags: tagFor(feed.id, title),
        publishedAt: published ? new Date(stripHtml(published)).toISOString() : null,
      };
    })
    .filter(Boolean);
}

export function filterByTopic(items, topic = '') {
  const needle = String(topic || '').trim().toLowerCase();
  if (!needle) return items;
  const words = needle.split(/\s+/).filter((word) => word.length > 2);
  return items.filter((item) => {
    const haystack = `${item.title} ${item.summary} ${(item.tags || []).join(' ')}`.toLowerCase();
    return needle.split(/\s+/).every((word) => haystack.includes(word)) || words.some((word) => haystack.includes(word));
  });
}

async function fetchWithTimeout(url, fetcher, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(url, {
      signal: controller.signal,
      headers: {
        'user-agent': 'NexoraAI/1.0 (+command-center)',
        accept: 'application/json, application/rss+xml, application/xml, text/xml, */*',
      },
    });
    if (!response || !response.ok) {
      throw new Error(`HTTP ${response?.status ?? 'unknown'}`);
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch the live feed. `fetcher` and `feeds` are injectable so the behaviour can
 * be tested without network access.
 */
export async function fetchNews({ topic = '', limit = 18, force = false, fetcher = globalThis.fetch, feeds = FEEDS, now = Date.now() } = {}) {
  const cacheKey = `news:${topic.toLowerCase()}:${limit}`;
  const cached = cache.get(cacheKey);
  if (!force && cached && now - cached.storedAt < CACHE_TTL_MS) {
    return { ...cached.value, source: 'cache', cached: true, ageMs: now - cached.storedAt };
  }

  const perFeed = Math.max(6, Math.ceil(limit / Math.max(1, feeds.length)) + 4);
  const settled = await Promise.allSettled(
    feeds.map(async (feed) => {
      const body = await fetchWithTimeout(feed.url, fetcher);
      const items = feed.kind === 'hn' ? normalizeHn(JSON.parse(body), feed) : parseRss(body, feed);
      if (items.length === 0) throw new Error('empty feed');
      return { feed, items: items.slice(0, perFeed) };
    }),
  );

  const sources = [];
  const collected = [];
  settled.forEach((result, index) => {
    const feed = feeds[index];
    if (result.status === 'fulfilled') {
      sources.push({ id: feed.id, label: feed.label, status: 'live', count: result.value.items.length });
      collected.push(...result.value.items);
    } else {
      sources.push({
        id: feed.id,
        label: feed.label,
        status: 'unavailable',
        count: 0,
        error: String(result.reason?.message || result.reason || 'request failed').slice(0, 120),
      });
    }
  });

  const liveCount = collected.length;
  const filtered = filterByTopic(collected, topic);
  const ranked = filtered
    .sort((a, b) => {
      const aTime = a.publishedAt ? Date.parse(a.publishedAt) : 0;
      const bTime = b.publishedAt ? Date.parse(b.publishedAt) : 0;
      return bTime - aTime;
    })
    .slice(0, limit);

  const usingFallback = ranked.length === 0;
  const items = usingFallback ? filterByTopic(FALLBACK_ITEMS, topic).slice(0, limit) : ranked;
  const finalItems = items.length > 0 ? items : FALLBACK_ITEMS.slice(0, limit);

  const value = {
    topic,
    items: finalItems,
    sources,
    source: usingFallback ? 'fallback' : 'live',
    liveCount,
    fetchedAt: new Date(now).toISOString(),
    cached: false,
    ageMs: 0,
    note: usingFallback
      ? 'Live feeds returned nothing usable right now — showing bundled sample items, clearly labelled.'
      : `${liveCount} live items aggregated from ${sources.filter((s) => s.status === 'live').length} public feeds.`,
  };

  cache.set(cacheKey, { storedAt: now, value });
  return value;
}

export function clearNewsCache() {
  cache.clear();
}
