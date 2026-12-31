const HOUR = 3600_000;
const BACKUP_STALE = 48 * HOUR;
const SUSTAINED = { cpu: 50, memory: 10, io: 50 };
const DEFAULT_TEMP = [80, 90];

export function tempLevel(value, sensor = {}, thresholds = DEFAULT_TEMP) {
  if (value == null) return null;
  const crit = sensor.crit ?? thresholds[1];
  const high = sensor.high ?? Math.min(crit - 5, thresholds[0]);
  return value >= crit ? 'crit' : value >= high ? 'warn' : null;
}

function diskName(d) {
  const mounts = d.mounts ?? [];
  if (mounts.includes('/')) return '/';
  const mount = mounts.find((m) => /^\/(mnt|media|srv|data)\//.test(m)) ?? mounts[0];
  return mount ? mount.split('/').filter(Boolean).pop() : d.name;
}

function smartAlert(d) {
  const smart = d.smart;
  if (!smart) return null;
  const level = smart.acknowledged ? smart.statusWithoutSectors ?? smart.status : smart.status;
  if (level !== 'crit' && level !== 'warn') return null;
  const known = new Set(smart.acknowledged ? smart.sectorReasons ?? [] : []);
  const reasons = (smart.reasons ?? []).filter((r) => !known.has(r));
  return { key: `smart:${smart.serial ?? d.name}`, kind: 'smart', level, params: { disk: diskName(d), model: d.model ?? null, reasons } };
}

function hottest(group, thresholds) {
  let worst = null;
  for (const x of group.temps ?? []) {
    const level = tempLevel(x.value, x, thresholds);
    if (level && (!worst || x.value > worst.value)) worst = { level, value: x.value, label: x.label };
  }
  return worst;
}

export function evaluateAlerts({ snapshot, thresholds, diskAlerts = null, uptimeDown = [], backup = null, now = Date.now() }) {
  const s = snapshot ?? {};
  const alerts = [];
  const held = new Set();
  const missing = (section, ...sources) => {
    if (!s[section] || s[section].error) for (const source of sources) held.add(source);
  };
  missing('storage', 'smart');
  missing('services', 'service');
  missing('system', 'disk');
  missing('sensors', 'temp');
  missing('gpu', 'gputemp');

  for (const d of s.storage?.devices ?? []) {
    const alert = smartAlert(d);
    if (alert) alerts.push(alert);
  }
  for (const u of s.services?.units ?? []) {
    if (u.active === 'failed') alerts.push({ key: `service:${u.name}`, kind: 'service', level: 'crit', params: { name: u.name, detail: u.description || u.unit || null } });
  }
  for (const d of s.system?.disks ?? []) {
    if (d.error) held.add(`disk:${d.mount}`);
    else if (d.percent != null && d.percent >= thresholds.disk[0]) {
      alerts.push({ key: `disk:${d.mount}`, kind: 'disk', level: d.percent >= thresholds.disk[1] ? 'crit' : 'warn', value: d.percent, params: { mount: d.mount, percent: d.percent, available: d.available ?? null } });
    }
  }
  for (const g of s.sensors?.groups ?? []) {
    const hot = hottest(g, thresholds.temperature);
    if (hot) alerts.push({ key: `temp:${g.name}`, kind: 'temp', level: hot.level, value: hot.value, params: { name: g.name, value: hot.value, label: hot.label } });
  }
  for (const g of s.gpu?.gpus ?? []) {
    const [warn, crit] = thresholds.temperature;
    if (g.temperature == null || g.temperature < warn) continue;
    alerts.push({ key: `gputemp:${g.id}`, kind: 'gputemp', level: g.temperature >= crit ? 'crit' : 'warn', value: g.temperature, params: { name: g.name, value: g.temperature } });
  }
  if (!diskAlerts) held.add('sectors');
  for (const d of diskAlerts ?? []) {
    alerts.push({ key: `sectors:${d.name}`, kind: 'sectors', level: 'crit', params: { disk: d.model ?? d.name, increases: d.increases } });
  }
  for (const m of uptimeDown) {
    alerts.push({ key: `uptime:${m.id}`, kind: 'uptime', level: 'crit', since: m.since ?? undefined, params: { name: m.name } });
  }
  if (backup?.running) held.add('backup');
  else if (backup?.ok === false && backup.error !== 'rate_limited') {
    alerts.push({ key: 'backup:failed', kind: 'backupFailed', level: 'warn', params: { error: backup.error } });
  } else if (backup?.lastOk && now - backup.lastOk > BACKUP_STALE) {
    alerts.push({ key: 'backup:stale', kind: 'backupStale', level: 'warn', params: { lastOk: backup.lastOk } });
  }
  alerts.sort((a, b) => (a.level === 'crit' ? 0 : 1) - (b.level === 'crit' ? 0 : 1));
  return { alerts, held };
}

export function evaluatePressure(pressure) {
  const alerts = [];
  const held = new Set();
  if (!pressure || pressure.error) held.add('pressure');
  for (const [resource, limit] of Object.entries(SUSTAINED)) {
    const value = pressure?.resources?.[resource]?.some?.[2];
    if (value == null) continue;
    const key = `pressure:${resource}`;
    if (value >= limit) alerts.push({ key, kind: 'pressure', level: 'warn', value, params: { resource, value } });
    else if (value >= limit / 2) held.add(key);
  }
  return { alerts, held };
}
