import { createApp } from './app.js';

const port = Number(process.env.PORT) || 3000;
const dev = process.env.NODE_ENV === 'development';

let vite;
if (dev) {
  const { createServer } = await import('vite');
  vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
  });
}

const app = createApp({ dev, vite });

const server = app.listen(port, '0.0.0.0', () => {
  const mode = dev ? 'development (vite middleware)' : 'production';
  console.log(`Nexora AI online on http://0.0.0.0:${port} — ${mode}`);
});

function shutdown(signal) {
  console.log(`\n${signal} received, shutting down.`);
  server.close(() => {
    if (vite) vite.close().catch(() => {});
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
