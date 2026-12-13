const BASE = '/api';

async function request(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    headers: { 'content-type': 'application/json' },
    ...options,
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`Unexpected response from ${path}`);
  }
  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.error || payload?.detail || `Request failed (${response.status})`);
  }
  return payload;
}

export const api = {
  status: () => request('/status'),
  domains: () => request('/domains'),
  ideas: ({ domain = 'ai', focus = '', count = 6, seed = 1 } = {}) =>
    request('/ideas', { method: 'POST', body: JSON.stringify({ domain, focus, count, seed }) }),
  news: ({ topic = '', limit = 18, refresh = false } = {}) =>
    request(`/news?topic=${encodeURIComponent(topic)}&limit=${limit}${refresh ? '&refresh=1' : ''}`),
  ask: ({ message, history = [] }) =>
    request('/assistant', { method: 'POST', body: JSON.stringify({ message, history }) }),
};

export function timeAgo(value) {
  if (!value) return 'time unknown';
  const timestamp = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(timestamp)) return 'time unknown';
  const seconds = Math.round((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
