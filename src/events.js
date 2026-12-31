import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;
const MAX_EVENTS = 2000;
const MAX_RETURNED = 500;
const MAX_NAMES = 12;
const PACKAGE_WINDOW = 30 * MINUTE;
const OOM_WINDOW = 10 * MINUTE;
const CONFIRM = { default: 30 * SECOND, service: 10 * SECOND, temp: MINUTE, gputemp: MINUTE, uptime: 0 };
const CLEAR = { default: 2 * MINUTE, service: 30 * SECOND, temp: 5 * MINUTE, gputemp: 5 * MINUTE, uptime: 0 };

const sourceOf = (key) => key.split(':', 1)[0];
const waitOf = (table, key) => table[sourceOf(key)] ?? table.default;

export function createEventLog({ dir, retentionDays = 30, now = Date.now }) {
  const eventsFile = path.join(dir, 'events.json');
  const stateFile = path.join(dir, 'state.json');
  let events = readJson(eventsFile);
  if (!Array.isArray(events)) events = [];
  let state = readJson(stateFile) ?? {};
  const open = new Map(events.filter((e) => e.type === 'alert' && e.end === null).map((e) => [e.key, e]));
  const pending = new Map();
  const clearing = new Map();
  let dirty = false;
  let stopped = false;

  function readJson(file) {
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      return null;
    }
  }

  function writeJson(file, data) {
    try {
      mkdirSync(dir, { recursive: true, mode: 0o750 });
      writeFileSync(`${file}.tmp`, `${JSON.stringify(data)}\n`, { mode: 0o600 });
      renameSync(`${file}.tmp`, file);
      return true;
    } catch (err) {
      console.warn(`Olay geçmişi yazılamadı: ${err.message}`);
      return false;
    }
  }

  function saveEvents() {
    const cutoff = now() - retentionDays * DAY;
    events = events.filter((e) => e.end === null || (e.end ?? e.t) >= cutoff);
    if (events.length > MAX_EVENTS) {
      const closed = events.filter((e) => e.end !== null).sort((a, b) => a.t - b.t);
      const drop = new Set(closed.slice(0, events.length - MAX_EVENTS));
      events = events.filter((e) => !drop.has(e));
    }
    if (writeJson(eventsFile, events)) dirty = false;
  }

  function saveState(patch) {
    state = { ...state, ...patch };
    writeJson(stateFile, state);
  }

  function add(event) {
    const entry = { id: randomUUID(), ...event };
    events.push(entry);
    dirty = true;
    return entry;
  }

  const lastOf = (type, test) => events.reduce((best, e) => (e.type === type && test(e) && (!best || e.t > best.t) ? e : best), null);

  function start({ bootId = null, uptime = null, version = null, kernel = null }) {
    const t = now();
    const bootedAt = uptime == null ? t : Math.round(t - uptime * SECOND);
    if (bootId && bootId !== state.bootId) {
      const known = Boolean(state.bootId);
      const down = known && state.alive ? bootedAt - state.alive : null;
      add({
        type: 'boot',
        t: bootedAt,
        clean: known ? state.clean === true : null,
        downMs: down > 0 ? down : null,
        ...(known && kernel && state.kernel && kernel !== state.kernel && { kernel: [state.kernel, kernel] }),
      });
      state.oom = known ? 0 : null;
    }
    if (version && state.version && version !== state.version) add({ type: 'panel', t, version: [state.version, version] });
    if (dirty) saveEvents();
    saveState({ bootId: bootId ?? state.bootId ?? null, version: version ?? state.version ?? null, kernel: kernel ?? state.kernel ?? null, alive: t, clean: false });
  }

  function track(alerts, held = new Set()) {
    const t = now();
    const seen = new Set();
    let changed = false;
    for (const a of alerts) {
      if (seen.has(a.key)) continue;
      seen.add(a.key);
      const current = open.get(a.key);
      if (current) {
        clearing.delete(a.key);
        const worse = a.level === 'crit' && current.level !== 'crit';
        if (worse || (a.value != null && a.value > (current.value ?? -Infinity))) {
          Object.assign(current, { params: a.params, value: a.value, level: worse ? 'crit' : current.level });
          dirty = true;
          changed ||= worse;
        }
        continue;
      }
      if (!pending.has(a.key)) pending.set(a.key, t);
      const since = pending.get(a.key);
      if (t - since < waitOf(CONFIRM, a.key)) continue;
      pending.delete(a.key);
      open.set(a.key, add({ type: 'alert', key: a.key, kind: a.kind, level: a.level, value: a.value, params: a.params, t: a.since ?? since, end: null }));
      changed = true;
    }
    const isHeld = (key) => held.has(key) || held.has(sourceOf(key));
    for (const key of [...pending.keys()]) if (!seen.has(key) && !isHeld(key)) pending.delete(key);
    for (const [key, event] of [...open]) {
      if (seen.has(key)) continue;
      if (isHeld(key)) {
        clearing.delete(key);
        continue;
      }
      if (!clearing.has(key)) clearing.set(key, t);
      const since = clearing.get(key);
      if (t - since < waitOf(CLEAR, key)) continue;
      event.end = Math.max(since, event.t);
      open.delete(key);
      clearing.delete(key);
      dirty = true;
      changed = true;
    }
    if (changed) saveEvents();
  }

  function oom(count) {
    if (count == null || count === state.oom) return;
    const before = state.oom;
    if (before != null && count > before) {
      const t = now();
      const last = lastOf('oom', (e) => t - e.t < OOM_WINDOW);
      if (last) last.count += count - before;
      else add({ type: 'oom', t, count: count - before });
      saveEvents();
    }
    saveState({ oom: count });
  }

  function packages(entries) {
    const from = Math.max(state.packagesAt ?? 0, now() - retentionDays * DAY);
    const fresh = entries.filter((e) => e.t > from);
    if (!fresh.length) return;
    for (const e of fresh) {
      const counts = { upgraded: e.upgraded.length, installed: e.installed.length, removed: e.removed.length };
      const changedNames = [...e.upgraded, ...e.installed, ...e.removed];
      const last = lastOf('packages', (x) => x.auto === e.auto && e.t >= x.t && e.t - x.until < PACKAGE_WINDOW);
      if (last) {
        for (const k of Object.keys(counts)) last[k] += counts[k];
        last.names = [...new Set([...last.names, ...changedNames])].slice(0, MAX_NAMES);
        last.until = e.t;
      } else {
        add({ type: 'packages', t: e.t, until: e.t, auto: e.auto, ...counts, names: [...new Set(changedNames)].slice(0, MAX_NAMES) });
      }
    }
    saveEvents();
    saveState({ packagesAt: fresh.at(-1).t });
  }

  function actions(history, { packageLog = false } = {}) {
    const from = Math.max(state.actionsAt ?? 0, now() - retentionDays * DAY);
    const fresh = (history ?? []).filter((e) => e?.type === 'action' && typeof e.time === 'number' && e.time > from).sort((a, b) => a.time - b.time);
    if (!fresh.length) return;
    for (const e of fresh) {
      const wanted = e.action === 'reboot' || (e.action === 'update' && !(e.ok && packageLog)) || (e.action === 'self-update' && !e.ok);
      if (wanted) add({ type: 'action', t: e.time, action: e.action, ok: e.ok !== false, message: typeof e.message === 'string' ? e.message : null });
    }
    if (dirty) saveEvents();
    saveState({ actionsAt: fresh.at(-1).time });
  }

  function query(span) {
    const from = now() - span;
    const list = events.filter((e) => e.end === null || (e.end ?? e.t) >= from).sort((a, b) => b.t - a.t);
    return { from, total: list.length, events: list.slice(0, MAX_RETURNED).map(({ key, value, until, ...e }) => e) };
  }

  return {
    start,
    track,
    oom,
    packages,
    actions,
    query,
    heartbeat() {
      if (stopped) return;
      if (dirty) saveEvents();
      saveState({ alive: now() });
    },
    stop() {
      if (stopped) return;
      stopped = true;
      if (dirty) saveEvents();
      saveState({ alive: now(), clean: true });
    },
  };
}
