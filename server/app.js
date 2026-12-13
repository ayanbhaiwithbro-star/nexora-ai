import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { respond } from './lib/assistant.js';
import { DOMAINS, generateIdeas, listDomains } from './lib/ideas.js';
import { FEEDS, fetchNews } from './lib/news.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const startedAt = Date.now();

const requestLog = [];
let requestCount = 0;

function noteRequest(route) {
  requestCount += 1;
  requestLog.push({ route, at: Date.now() });
  if (requestLog.length > 200) requestLog.shift();
}

function statusSnapshot() {
  return {
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    processUptimeSeconds: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    requests: requestCount,
    engines: [
      { id: 'assistant', label: 'Assistant core', status: 'online' },
      { id: 'ideas', label: 'Idea engine', status: 'online' },
      { id: 'news', label: 'Live news', status: 'online' },
      { id: 'image', label: 'Image synthesis', status: 'online' },
      { id: 'motion', label: 'Motion render', status: 'online' },
    ],
    capabilities: {
      cloudAssistant: Boolean(process.env.OPENAI_API_KEY),
      newsFeeds: FEEDS.length,
      domains: Object.keys(DOMAINS).length,
    },
    node: process.version,
    startedAt: new Date(startedAt).toISOString(),
  };
}

export function createApp({ dev = false, vite } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  const api = express.Router();

  api.use((req, _res, next) => {
    noteRequest(`${req.method} ${req.path}`);
    next();
  });

  api.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'nexora-ai', ...statusSnapshot() });
  });

  api.get('/status', (_req, res) => {
    res.json(statusSnapshot());
  });

  api.get('/domains', (_req, res) => {
    res.json({ domains: listDomains() });
  });

  api.post('/ideas', (req, res) => {
    const { domain, focus, count, seed } = req.body ?? {};
    const ideas = generateIdeas({
      domain: typeof domain === 'string' ? domain : 'ai',
      focus: typeof focus === 'string' ? focus : '',
      count: Number(count) || 6,
      seed: Number.isFinite(Number(seed)) ? Number(seed) : 1,
    });
    res.json({
      ideas,
      domain: DOMAINS[domain] ? domain : 'ai',
      focus: typeof focus === 'string' ? focus : '',
      generatedAt: new Date().toISOString(),
      engine: 'nexora-idea-forge-v1',
    });
  });

  api.get('/news', async (req, res) => {
    const topic = typeof req.query.topic === 'string' ? req.query.topic.slice(0, 80) : '';
    const limit = Math.min(40, Math.max(4, Number(req.query.limit) || 18));
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    try {
      const result = await fetchNews({ topic, limit, force });
      res.json({ ok: true, ...result });
    } catch (error) {
      res.status(502).json({
        ok: false,
        error: 'news aggregation failed',
        detail: String(error.message || error).slice(0, 200),
      });
    }
  });

  api.post('/assistant', async (req, res) => {
    const { message, history } = req.body ?? {};
    if (typeof message !== 'string' || message.trim().length === 0) {
      res.status(400).json({ ok: false, error: 'message is required' });
      return;
    }
    const turns = Array.isArray(history)
      ? history
          .filter((turn) => turn && typeof turn.content === 'string')
          .slice(-8)
          .map((turn) => ({ role: turn.role === 'user' ? 'user' : 'assistant', content: turn.content.slice(0, 2000) }))
      : [];

    const answer = await respond({
      message,
      history: turns,
      providers: {
        status: async () => statusSnapshot(),
        ideas: async ({ domain, focus, count }) => generateIdeas({ domain, focus, count, seed: Date.now() % 99991 }),
        news: async (topic) => fetchNews({ topic, limit: 8 }),
      },
    });

    res.json({ ok: true, ...answer, answeredAt: new Date().toISOString() });
  });

  app.use('/api', api);

  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'unknown endpoint' });
  });

  if (dev && vite) {
    app.use(vite.middlewares);
    app.use(async (req, res, next) => {
      if (req.method !== 'GET') return next();
      try {
        const template = await vite.transformIndexHtml(
          req.originalUrl,
          await vite.transformIndexHtml ? await readIndexHtml(vite) : '',
        );
        res.status(200).set({ 'content-type': 'text/html' }).end(template);
      } catch (error) {
        next(error);
      }
    });
  } else {
    const distDir = path.join(rootDir, 'dist');
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.sendFile(path.join(distDir, 'index.html'), (error) => {
        if (error) next(error);
      });
    });
  }

  app.use((error, _req, res, _next) => {
    const status = error.status || 500;
    res.status(status).json({ ok: false, error: error.message || 'server error' });
  });

  return app;
}

async function readIndexHtml(vite) {
  const fs = await import('node:fs/promises');
  return fs.readFile(path.join(rootDir, 'client', 'index.html'), 'utf8');
}
