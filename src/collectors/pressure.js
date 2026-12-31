import { readText } from '../util.js';

export const RESOURCES = ['cpu', 'memory', 'io'];
export const LIVE_LEVELS = { cpu: [20, 60], memory: [5, 20], io: [20, 60] };

const UNSUPPORTED = new Set(['ENOENT', 'EOPNOTSUPP', 'ENOTSUP']);

export function parsePressure(text) {
  const out = {};
  for (const line of text.split('\n')) {
    const m = /^(some|full) avg10=([\d.]+) avg60=([\d.]+) avg300=([\d.]+)/.exec(line);
    if (m) out[m[1]] = [Number(m[2]), Number(m[3]), Number(m[4])];
  }
  return out.some ? out : null;
}

export function pressureVerdict(resources) {
  const rated = RESOURCES.map((resource) => {
    const value = resources[resource]?.some?.[0];
    const [warn, crit] = LIVE_LEVELS[resource];
    return value >= warn ? { resource, level: value >= crit ? 'crit' : 'warn', weight: value / warn } : null;
  }).filter(Boolean);
  if (!rated.length) return null;
  const worst = rated.find((r) => r.resource === 'memory') ?? rated.sort((a, b) => b.weight - a.weight)[0];
  return { resource: worst.resource, level: worst.level };
}

export function parseOomKills(text) {
  const m = /^oom_kill (\d+)$/m.exec(text);
  return m ? Number(m[1]) : null;
}

export function createPressureCollector({ read = readText } = {}) {
  async function resource(name) {
    try {
      return parsePressure(await read(`/proc/pressure/${name}`));
    } catch (err) {
      if (UNSUPPORTED.has(err.code)) return null;
      throw err;
    }
  }

  async function collect() {
    const [cpu, memory, io, oomKills] = await Promise.all([
      ...RESOURCES.map(resource),
      read('/proc/vmstat').then(parseOomKills, () => null),
    ]);
    const resources = { cpu, memory, io };
    const supported = RESOURCES.some((r) => resources[r]);
    return { supported, resources, levels: LIVE_LEVELS, verdict: supported ? pressureVerdict(resources) : null, oomKills };
  }

  return { collect };
}
