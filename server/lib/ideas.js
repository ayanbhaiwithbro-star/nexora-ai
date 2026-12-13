import { clamp, hashString, mulberry32, pick, pickMany, round } from './random.js';

/**
 * Nexora idea engine.
 *
 * Ideas are composed from a domain lexicon (problem, mechanism, audience,
 * outcome, metric) and scored on novelty / feasibility / impact. The whole
 * pipeline is deterministic for a given (domain, focus, seed) triple, so the
 * UI can offer a "re-roll" that is reproducible and testable.
 */

export const DOMAINS = {
  ai: {
    label: 'AI & agents',
    impact: 0.86,
    problems: [
      'agents that drift off task after the third tool call',
      'teams shipping prompts nobody can audit',
      'model costs that only show up at the end of the month',
      'evaluation sets that rot within two sprints',
    ],
    mechanisms: [
      'a policy layer that replays every agent step',
      'a cost-aware router that picks the cheapest capable model',
      'a self-healing eval harness that grows from production traces',
      'a memory graph that prunes itself by usefulness',
    ],
    audiences: ['platform teams', 'AI product squads', 'solo builders', 'compliance leads'],
    outcomes: ['predictable agent behaviour', 'auditable decisions', 'half the inference spend', 'faster releases'],
    objects: ['Agent Ledger', 'Prompt Foundry', 'Model Router', 'Trace Garden'],
    metrics: ['cost per resolved task', 'task success rate', 'time to first eval', 'human override rate'],
  },
  climate: {
    label: 'Climate & energy',
    impact: 0.92,
    problems: [
      'grid demand spikes nobody forecasts in time',
      'buildings that waste heat because sensors disagree',
      'recycling streams contaminated by one wrong bin',
      'home retrofits priced without real measurements',
    ],
    mechanisms: [
      'a forecasting mesh over utility telemetry',
      'a thermal twin that simulates a building before changes',
      'a vision sorter trained on local waste streams',
      'an audit copilot that reads bills and meter data',
    ],
    audiences: ['municipal utilities', 'facility managers', 'homeowners', 'circular-economy startups'],
    outcomes: ['lower peak load', 'measurable retrofit savings', 'cleaner material streams', 'audit-ready reports'],
    objects: ['Grid Whisper', 'Thermal Twin', 'Loop Sorter', 'Retrofit Compass'],
    metrics: ['kWh avoided', 'kg CO2e saved', 'contamination rate', 'payback months'],
  },
  health: {
    label: 'Health & care',
    impact: 0.94,
    problems: [
      'patients waiting weeks for routine triage',
      'clinicians retyping the same note three times',
      'care plans that ignore what happens between visits',
      'trial recruitment that misses whole communities',
    ],
    mechanisms: [
      'a triage assistant constrained by clinical guidelines',
      'an ambient scribe that drafts and cites the record',
      'a between-visit companion with escalation rules',
      'a cohort matcher over de-identified records',
    ],
    audiences: ['care networks', 'clinical researchers', 'patients with chronic conditions', 'nursing teams'],
    outcomes: ['shorter triage time', 'more face-to-face minutes', 'fewer missed follow-ups', 'faster cohort assembly'],
    objects: ['Triage Lens', 'Scribe Loop', 'Care Thread', 'Cohort Beacon'],
    metrics: ['minutes saved per visit', 'no-show reduction', 'escalation accuracy', 'time to cohort'],
  },
  education: {
    label: 'Learning',
    impact: 0.81,
    problems: [
      'one lesson plan for thirty different learners',
      'feedback that arrives after the topic is over',
      'skills that never get mapped to real job tasks',
      'study tools that reward repetition instead of recall',
    ],
    mechanisms: [
      'an adaptive path builder over a skill graph',
      'instant rubric feedback with a teacher in the loop',
      'a portfolio mapper between tasks and competencies',
      'spaced-recall scheduling driven by confidence signals',
    ],
    audiences: ['vocational schools', 'bootcamps', 'tutors', 'self-taught developers'],
    outcomes: ['personalised practice', 'feedback within seconds', 'evidence of real skills', 'retention that sticks'],
    objects: ['Skill Atlas', 'Rubric Echo', 'Portfolio Bridge', 'Recall Pulse'],
    metrics: ['mastery per hour', 'feedback latency', 'completion rate', 'retention after 30 days'],
  },
  finance: {
    label: 'Finance & ops',
    impact: 0.84,
    problems: [
      'invoices reconciled by hand every month-end',
      'spend that spikes before anyone notices',
      'forecasts rebuilt from scratch each quarter',
      'approvals that stall in someone inbox',
    ],
    mechanisms: [
      'a reconciliation agent with a full audit trail',
      'anomaly detection on the live ledger',
      'a rolling forecast driven by pipeline signals',
      'a routing engine with policy-as-code approvals',
    ],
    audiences: ['finance teams', 'founders', 'procurement', 'accounting firms'],
    outcomes: ['a two-day close', 'early spend warnings', 'forecasts refreshed weekly', 'approvals in hours'],
    objects: ['Ledger Pilot', 'Spend Radar', 'Rolling Close', 'Approval Mesh'],
    metrics: ['days to close', 'forecast error', 'approval latency', 'exception rate'],
  },
  creator: {
    label: 'Creator tools',
    impact: 0.78,
    problems: [
      'raw footage that takes a weekend to cut',
      'brand voice that drifts across channels',
      'ideas that die in a notes app',
      'shorts that need a new edit for every platform',
    ],
    mechanisms: [
      'a rough-cut agent that marks the best moments',
      'a style memory that scores every draft',
      'an idea graph that clusters loose notes',
      'a reframing pipeline that keeps the subject centred',
    ],
    audiences: ['video teams', 'solo creators', 'brand studios', 'podcasters'],
    outcomes: ['rough cuts in minutes', 'a consistent voice', 'a searchable idea bank', 'one shoot, every format'],
    objects: ['Cut Room', 'Voice Print', 'Idea Loom', 'Frame Forge'],
    metrics: ['hours per edit', 'first-draft approval', 'ideas shipped per month', 'assets per shoot'],
  },
  urban: {
    label: 'Cities & mobility',
    impact: 0.87,
    problems: [
      'bike lanes planned on anecdotes instead of data',
      'buses that bunch up during peak hours',
      'permit queues that block small builders',
      'noise complaints nobody can localise',
    ],
    mechanisms: [
      'a street-level simulator over open civic data',
      'a headway controller for transit dispatchers',
      'a permit copilot that pre-checks submissions',
      'a sensor fusion layer that maps complaints',
    ],
    audiences: ['city planners', 'transit operators', 'small developers', 'community boards'],
    outcomes: ['evidence-backed plans', 'steadier headways', 'permits in days', 'targeted enforcement'],
    objects: ['Street Sim', 'Headway Keeper', 'Permit Compass', 'Noise Atlas'],
    metrics: ['planning cycle time', 'wait-time variance', 'permit turnaround', 'complaint resolution'],
  },
  space: {
    label: 'Space & geospatial',
    impact: 0.83,
    problems: [
      'satellite passes that deliver more data than analysts can read',
      'ground-station slots booked manually',
      'change detection that floods operators with false alarms',
      'imagery that never reaches the people deciding on the ground',
    ],
    mechanisms: [
      'a tasking planner that prioritises by decision value',
      'an automated scheduling layer across stations',
      'a confidence-ranked change detector',
      'an alert pipeline tuned to field teams',
    ],
    audiences: ['Earth-observation startups', 'ground-station operators', 'agronomists', 'disaster response teams'],
    outcomes: ['more useful captures per pass', 'fewer missed slots', 'trusted alerts', 'imagery in the field'],
    objects: ['Pass Weaver', 'Ground Loom', 'Delta Signal', 'Field Lens'],
    metrics: ['useful captures per orbit', 'slot utilisation', 'false-positive rate', 'alert-to-action time'],
  },
};

const PREFIXES = [
  'Adaptive',
  'Ambient',
  'Autonomous',
  'Composable',
  'Federated',
  'Latent',
  'Recursive',
  'Sovereign',
  'Self-healing',
  'Zero-friction',
];

const TITLE_PATTERNS = [
  (p, o) => `${p} ${o}`,
  (p, o, a) => `${o} for ${a}`,
  (p, o) => `The ${o} Protocol`,
  (p, o, a) => `${p} ${o} — built for ${a}`,
];

const TIMEFRAMES = ['a single sprint', 'one afternoon', 'under a minute', 'the first week', 'a normal workday'];
const SIGNALS = [
  'cheap inference just made the expensive part free',
  'open datasets finally cover the long tail',
  'teams are already collecting the data, just not using it',
  'browser tooling can now run this on-device',
  'regulation turned this from nice-to-have into paperwork',
  'the tooling got boring enough to build on',
];

const FIRST_STEPS = [
  'Interview five people who feel this pain weekly and record the exact words they use.',
  'Build the thinnest slice: one input, one decision, one visible result.',
  'Collect 200 real examples before writing a single prompt.',
  'Ship a read-only version first so nobody has to trust it yet.',
  'Instrument the baseline manually for a week, then automate the measurement.',
];

export function listDomains() {
  return Object.entries(DOMAINS).map(([id, domain]) => ({ id, label: domain.label, impact: domain.impact }));
}

function buildTitle(rng, domain, focus) {
  const prefix = pick(rng, PREFIXES);
  const object = pick(rng, domain.objects);
  const audience = pick(rng, domain.audiences);
  const pattern = pick(rng, TITLE_PATTERNS);
  const base = pattern(prefix, object, audience);
  return focus ? `${base} · ${focus}` : base;
}

function scoreIdea(rng, domain, focus) {
  const novelty = clamp(round(48 + rng() * 44 + (focus ? 6 : 0)), 1, 100);
  const feasibility = clamp(round(42 + rng() * 46), 1, 100);
  const impact = clamp(round(domain.impact * 100 * (0.72 + rng() * 0.4)), 1, 100);
  const score = round(novelty * 0.32 + feasibility * 0.3 + impact * 0.38, 1);
  return { novelty, feasibility, impact, score };
}

function composeIdea(rng, domain, domainId, focus) {
  const problem = pick(rng, domain.problems);
  const mechanism = pick(rng, domain.mechanisms);
  const audience = pick(rng, domain.audiences);
  const outcome = pick(rng, domain.outcomes);
  const metric = pick(rng, domain.metrics);
  const timeframe = pick(rng, TIMEFRAMES);
  const scores = scoreIdea(rng, domain, focus);

  const pitch =
    `Today ${audience} lose time to ${problem}. Nexora pairs ${mechanism} with a single visible ` +
    `${metric}, so ${outcome} lands in ${timeframe}${focus ? ` — scoped around ${focus}` : ''}.`;

  return {
    title: buildTitle(rng, domain, focus),
    pitch,
    domain: domainId,
    tags: pickMany(rng, [domainId, ...domain.objects.map((o) => o.toLowerCase()), metric, audience, 'agentic', 'workflow', 'data'], 3),
    whyNow: pick(rng, SIGNALS),
    firstStep: pick(rng, FIRST_STEPS),
    metric,
    scores,
  };
}

export function generateIdeas({ domain = 'ai', focus = '', count = 6, seed = 0 } = {}) {
  const domainId = DOMAINS[domain] ? domain : 'ai';
  const domainData = DOMAINS[domainId];
  const cleanFocus = String(focus || '').trim().slice(0, 120);
  const wanted = clamp(Number.isFinite(Number(count)) ? Number(count) : 6, 1, 12);
  const rng = mulberry32(hashString(`${domainId}|${cleanFocus.toLowerCase()}|${seed}`));

  const ideas = [];
  const seen = new Set();
  for (let attempt = 0; attempt < wanted * 6 && ideas.length < wanted; attempt += 1) {
    const idea = composeIdea(rng, domainData, domainId, cleanFocus);
    if (seen.has(idea.title)) continue;
    seen.add(idea.title);
    ideas.push({
      id: `NX-${hashString(`${idea.title}|${seed}|${ideas.length}`).toString(36).slice(0, 6).toUpperCase()}`,
      ...idea,
    });
  }

  return ideas.sort((a, b) => b.scores.score - a.scores.score);
}
