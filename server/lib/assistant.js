import { DOMAINS, generateIdeas } from './ideas.js';

/**
 * JARVIS-style assistant core.
 *
 * The default engine is local and deterministic: it classifies intent, pulls
 * real data from the Nexora services (ideas, news, system status) and answers
 * with structured actions the UI can execute. When OPENAI_API_KEY is present the
 * server can optionally answer through a hosted model instead — the response
 * always reports which engine produced it.
 */

const CAPABILITIES = [
  'brief the room on the system state',
  'generate product ideas with scores and a first step',
  'pull live headlines from public feeds',
  'route you to the image or motion studio with a prompt preset',
  'explain how every Nexora engine works',
];

const INTENT_RULES = [
  { intent: 'greeting', patterns: [/^(hi|hey|hello|yo|good (morning|evening|afternoon))\b/i] },
  { intent: 'thanks', patterns: [/\b(thanks|thank you|cheers|appreciate)\b/i] },
  { intent: 'capabilities', patterns: [/\b(what can you do|capabilities|help me|how do you work|who are you)\b/i] },
  { intent: 'status', patterns: [/\b(status|briefing|report|system|diagnostics|health|uptime)\b/i] },
  {
    intent: 'news',
    patterns: [/\b(news|headlines|feed|latest|trending)\b/i, /what(?:'?s| is| are)? (?:happening|going on|new)\b/i, /\bright now\b/i],
  },
  { intent: 'ideas', patterns: [/\b(idea|ideas|brainstorm|invent|concept|opportunit)/i] },
  { intent: 'image', patterns: [/\b(image|picture|art|artwork|visual|render|poster)\b/i] },
  { intent: 'motion', patterns: [/\b(video|motion|animation|clip|reel|trailer)\b/i] },
];

function detectIntent(message) {
  const text = String(message || '').trim();
  if (!text) return 'fallback';
  for (const rule of INTENT_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(text))) return rule.intent;
  }
  if (/\?$/.test(text)) return 'question';
  return 'fallback';
}

function detectDomain(message) {
  const text = String(message || '').toLowerCase();
  for (const [id, domain] of Object.entries(DOMAINS)) {
    if (text.includes(id) || text.includes(domain.label.split(' ')[0].toLowerCase())) return id;
  }
  if (/video|creator|content|youtube/.test(text)) return 'creator';
  if (/climate|energy|carbon|green/.test(text)) return 'climate';
  if (/health|care|medical/.test(text)) return 'health';
  if (/learn|school|teach|student/.test(text)) return 'education';
  if (/money|invoice|finance|spend/.test(text)) return 'finance';
  if (/city|transit|urban|mobility/.test(text)) return 'urban';
  if (/satellite|space|orbit|geo/.test(text)) return 'space';
  return 'ai';
}

function extractFocus(message) {
  const text = String(message || '')
    .replace(/\b(give me|i want|i need|generate|brainstorm|ideas?|for|about|some|please|nexora|can you)\b/gi, ' ')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.split(' ').slice(0, 8).join(' ');
}

function firstSentences(text, count = 3) {
  return String(text).split(/(?<=[.!?])\s+/).slice(0, count).join(' ');
}

function defaultStatus() {
  return {
    uptimeSeconds: Math.round(process.uptime()),
    engines: ['assistant', 'ideas', 'news', 'image', 'motion'],
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
  };
}

function localReply(intent, message, context, providers) {
  const domain = detectDomain(message);
  const domainLabel = DOMAINS[domain].label;
  const focus = extractFocus(message);

  switch (intent) {
    case 'greeting':
      return {
        text: `Online. All five Nexora engines are warm. Ask me for a briefing, a batch of scored ideas, live headlines, or a studio preset.`,
        suggestions: ['Give me a system briefing', 'Generate ideas for climate', 'What is happening in AI right now?'],
        actions: [{ type: 'navigate', view: 'overview', label: 'Open command center' }],
      };

    case 'thanks':
      return {
        text: 'Always. Say the word when you want the next batch.',
        suggestions: ['Generate more ideas', 'Pull fresh headlines'],
        actions: [],
      };

    case 'capabilities':
      return {
        text: `I run five engines locally: assistant reasoning, scored idea generation, live news aggregation, procedural image synthesis and motion rendering. I can ${CAPABILITIES.slice(0, 4).join(', ')}.`,
        suggestions: ['Brief me on system status', 'Show me the image studio', 'Generate ideas for creator tools'],
        actions: [{ type: 'navigate', view: 'assistant', label: 'Stay in assistant' }],
      };

    case 'status': {
      const status = context.status || defaultStatus();
      const uptime = Math.round(status.uptimeSeconds || 0);
      return {
        text:
          `Briefing: ${status.engines?.length ?? 5} engines nominal. Node process has been up ${Math.floor(uptime / 60)}m ${uptime % 60}s, ` +
          `resident memory ${status.memoryMb ?? '—'} MB. Idea engine is seeded and deterministic, news runs against public feeds with a 90s cache, ` +
          `and both studios render entirely in the browser. No credentials are required for anything you see here.`,
        suggestions: ['Generate ideas for health', 'Latest AI headlines', 'How does the image engine work?'],
        actions: [{ type: 'navigate', view: 'overview', label: 'See system panel' }],
      };
    }

    case 'news': {
      const news = context.news;
      if (!news || !Array.isArray(news.items) || news.items.length === 0) {
        return {
          text: 'The news engine returned no items just now. Try the Live Feed view — it retries each public source independently and labels anything bundled.',
          suggestions: ['Retry the feed', 'Generate ideas instead'],
          actions: [{ type: 'navigate', view: 'news', label: 'Open live feed' }],
        };
      }
      const top = news.items.slice(0, 3);
      const mode = news.source === 'live' ? 'live' : news.source === 'cache' ? 'cached' : 'sample';
      return {
        text:
          `Feed is ${mode} (${news.items.length} items, ${news.liveCount ?? 0} pulled from public sources). ` +
          top.map((item, index) => `${index + 1}. ${item.title} — ${item.source}`).join(' ') +
          ' Open the feed for the full list.',
        suggestions: ['Refresh headlines', 'Generate ideas from these headlines'],
        actions: [{ type: 'navigate', view: 'news', label: 'Open live feed' }],
      };
    }

    case 'ideas': {
      const ideas = context.ideas || generateIdeas({ domain, focus, count: 3, seed: Date.now() % 100000 });
      const lead = ideas[0];
      return {
        text:
          `Working in ${domainLabel}. Top concept (${lead.scores.score}/100): ${lead.title}. ${firstSentences(lead.pitch, 2)} ` +
          `First move: ${lead.firstStep} I generated ${ideas.length} options — the idea forge has the full ranked set.`,
        suggestions: ['More ideas in this domain', 'Raise feasibility above novelty', 'Turn the top idea into a studio preset'],
        actions: [
          { type: 'navigate', view: 'ideas', label: 'Open idea forge', payload: { domain, focus } },
        ],
      };
    }

    case 'image':
      return {
        text:
          `Image engine standing by. It synthesises real pixels from a seeded field model — four styles, eight palettes, ` +
          `deterministic for a given seed, exported as PNG at up to 1536px. I can preload a prompt${focus ? ` around "${focus}"` : ''}.`,
        suggestions: ['Open image studio', 'Use the nebula style', 'Generate a poster for the top idea'],
        actions: [{ type: 'navigate', view: 'image', label: 'Open image studio', payload: { prompt: focus || 'nexora command center' } }],
      };

    case 'motion':
      return {
        text:
          `Motion engine ready. It animates the same seeded field model in real time and records the canvas to a downloadable ` +
          `WebM clip — 16:9 or square, 24 or 30 fps, three to eight seconds.`,
        suggestions: ['Open motion studio', 'Render a 5 second loop'],
        actions: [{ type: 'navigate', view: 'motion', label: 'Open motion studio', payload: { prompt: focus || 'orbital core' } }],
      };

    case 'question':
      return {
        text:
          `I answer best with the engines attached. On "${String(message).slice(0, 90)}": Nexora keeps reasoning local and ` +
          `deterministic, so I can score ideas, aggregate feeds and render visuals without sending your data anywhere. ` +
          `Ask for a briefing, a domain-specific idea batch, or a studio preset and I will execute it.`,
        suggestions: ['System briefing', 'Ideas for AI agents', 'Show live headlines'],
        actions: [{ type: 'navigate', view: 'overview', label: 'Open command center' }],
      };

    default:
      return {
        text:
          `Logged: "${String(message).slice(0, 120)}". I can turn that into a scored idea batch, a live headline sweep, ` +
          `or a visual preset. Which engine should take it?`,
        suggestions: ['Turn it into ideas', 'Pull related headlines', 'Render it as an image'],
        actions: [
          { type: 'navigate', view: 'ideas', label: 'Idea forge', payload: { focus: focus || String(message).slice(0, 60) } },
        ],
      };
  }
}

async function cloudReply(message, history) {
  const apiKey = process.env.OPENAI_API_KEY;
  const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.7,
        max_tokens: 400,
        messages: [
          {
            role: 'system',
            content:
              'You are JARVIS inside Nexora AI, a command center for AI idea generation, image and motion synthesis and live news. ' +
              'Answer in at most four sentences, concrete and calm, no markdown.',
          },
          ...history.slice(-6).map((turn) => ({ role: turn.role === 'user' ? 'user' : 'assistant', content: String(turn.content).slice(0, 1500) })),
          { role: 'user', content: String(message).slice(0, 1500) },
        ],
      }),
    });
    if (!response.ok) throw new Error(`provider HTTP ${response.status}`);
    const payload = await response.json();
    const text = payload?.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('provider returned an empty completion');
    return { text, model };
  } finally {
    clearTimeout(timer);
  }
}

export async function respond({ message, history = [], providers = {}, allowCloud = true } = {}) {
  const text = String(message || '').trim().slice(0, 2000);
  if (!text) {
    return {
      reply: 'Say something and I will route it to the right engine.',
      intent: 'empty',
      engine: 'local',
      suggestions: ['System briefing', 'Generate ideas for AI'],
      actions: [],
    };
  }

  const intent = detectIntent(text);
  const context = {};

  if (intent === 'news' && typeof providers.news === 'function') {
    try {
      context.news = await providers.news(extractFocus(text));
    } catch (error) {
      context.news = { items: [], source: 'fallback', error: String(error.message || error) };
    }
  }

  if (intent === 'status' && typeof providers.status === 'function') {
    try {
      context.status = await providers.status();
    } catch {
      context.status = defaultStatus();
    }
  }

  if (intent === 'ideas' && typeof providers.ideas === 'function') {
    try {
      context.ideas = await providers.ideas({ domain: detectDomain(text), focus: extractFocus(text), count: 3 });
    } catch {
      context.ideas = generateIdeas({ domain: detectDomain(text), focus: extractFocus(text), count: 3 });
    }
  }

  const local = localReply(intent, text, context, providers);

  if (allowCloud && process.env.OPENAI_API_KEY) {
    try {
      const cloud = await cloudReply(text, history);
      return {
        reply: cloud.text,
        intent,
        engine: 'cloud',
        model: cloud.model,
        suggestions: local.suggestions,
        actions: local.actions,
      };
    } catch (error) {
      return {
        reply: local.text,
        intent,
        engine: 'local',
        providerError: String(error.message || error).slice(0, 160),
        suggestions: local.suggestions,
        actions: local.actions,
      };
    }
  }

  return {
    reply: local.text,
    intent,
    engine: 'local',
    suggestions: local.suggestions || [],
    actions: local.actions || [],
  };
}

export { detectIntent, detectDomain, extractFocus, CAPABILITIES };
