import { readFileSync, readdirSync } from 'node:fs';

export const STYLE = {
  reset: '\x1b[0m',
  bold: '\x1b[1;37m',
  dim: '\x1b[1;30m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
};

export function fmtBytes(n) {
  if (n == null || !Number.isFinite(n)) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

export const fmtRate = (n) => `${fmtBytes(n ?? 0)}/s`;

export function fmtUptime(seconds, t) {
  const s = Math.max(0, Math.floor(seconds ?? 0));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const parts = [];
  if (d) parts.push(t('con.days', { n: d }));
  if (d || h) parts.push(t('con.hours', { n: h }));
  parts.push(t('con.minutes', { n: m }));
  return parts.join(' ');
}

const pad2 = (n) => String(n).padStart(2, '0');

export function fmtClock(ms) {
  const d = new Date(ms);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

export function zoneName(ms) {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}

const DEFAULT_TEMP = [80, 90];

export function tempLevel(value, sensor = {}, thresholds = DEFAULT_TEMP) {
  if (value == null) return null;
  const crit = sensor.crit ?? thresholds[1];
  const high = sensor.high ?? Math.min(crit - 5, thresholds[0]);
  return value >= crit ? 'crit' : value >= high ? 'warn' : null;
}

const tempStyleOf = (level) => (level === 'crit' ? STYLE.red : level === 'warn' ? STYLE.yellow : null);

export const levelStyle = (p) => (p == null ? STYLE.dim : p >= 90 ? STYLE.red : p >= 70 ? STYLE.yellow : STYLE.green);

const textOf = (part) => (typeof part === 'string' ? part : part[0]);

export function visibleLength(parts) {
  return parts.reduce((n, p) => n + [...textOf(p)].length, 0);
}

export function fit(parts, width) {
  let out = '';
  let used = 0;
  for (const part of parts) {
    const [text, style] = typeof part === 'string' ? [part, null] : part;
    if (used >= width) break;
    const chars = [...text];
    const take = chars.slice(0, width - used).join('');
    used += Math.min(chars.length, width - used);
    out += style ? `${style}${take}${STYLE.reset}` : take;
  }
  return out + ' '.repeat(Math.max(0, width - used));
}

export function bar(percent, width) {
  const w = Math.max(4, width);
  const filled = percent == null ? 0 : Math.round((Math.min(100, Math.max(0, percent)) / 100) * w);
  return [
    ['[', STYLE.dim],
    ['█'.repeat(filled), levelStyle(percent)],
    ['░'.repeat(w - filled), STYLE.dim],
    [']', STYLE.dim],
  ];
}

const pct = (p) => (p == null ? '  —' : `${String(Math.round(p)).padStart(3)}%`);

const cell = (text, width) => {
  const chars = [...String(text ?? '')];
  if (chars.length > width) return `${chars.slice(0, Math.max(0, width - 1)).join('')}…`;
  return chars.join('') + ' '.repeat(width - chars.length);
};

export function tag(kind, t) {
  const label = [...t(`con.tag.${kind}`)].slice(0, 6).join('');
  const left = Math.floor((6 - [...label].length) / 2);
  const text = `${' '.repeat(left)}${label}`.padEnd(6);
  const style = kind === 'ok' ? STYLE.green : kind === 'warn' ? STYLE.yellow : kind === 'fail' ? STYLE.red : STYLE.dim;
  return [
    ['[', STYLE.dim],
    [text, style],
    [']', STYLE.dim],
  ];
}

const IGNORED_INTERFACES = /^(lo|tailscale|wg|tun|tap|docker|br-|veth|virbr|zt)/;

export function mainInterface(interfaces = []) {
  const up = interfaces.filter((i) => i.state === 'up' && !IGNORED_INTERFACES.test(i.name));
  return up.find((i) => i.addresses?.some((a) => a.includes('.'))) ?? up[0] ?? null;
}

export const ipv4 = (iface) => iface?.addresses?.find((a) => a.includes('.'))?.split('/')[0] ?? null;

function containerHealth(c) {
  return /\(unhealthy\)/.test(c.status ?? '') ? 'unhealthy' : null;
}

export function collectAlerts(data, t) {
  const s = data.snapshot ?? {};
  const alerts = [];
  for (const a of data.diskAlerts ?? []) alerts.push(['warn', t('con.alert.sectors', { name: a.name })]);
  for (const d of s.storage?.devices ?? []) {
    const smart = d.smart;
    if (!smart || smart.acknowledged || smart.status === 'ok' || !smart.status || smart.status === 'unknown') continue;
    const reason = smart.reasons?.[0] ?? (smart.status === 'crit' ? t('con.smart.crit') : t('con.smart.warn'));
    alerts.push([smart.status === 'crit' ? 'fail' : 'warn', t('con.alert.smart', { name: d.mounts?.[0] ?? d.name, reason })]);
  }
  for (const d of s.system?.disks ?? []) {
    if (d.percent >= 90) alerts.push([d.percent >= 95 ? 'fail' : 'warn', t('con.alert.disk', { mount: d.mount, p: Math.round(d.percent) })]);
  }
  for (const u of s.services?.units ?? []) {
    if (u.load !== 'not-found' && u.active === 'failed') alerts.push(['fail', t('con.alert.service', { name: u.name })]);
  }
  for (const c of s.docker?.containers ?? []) {
    if (containerHealth(c) === 'unhealthy') alerts.push(['warn', t('con.alert.container', { name: c.name })]);
  }
  const th = data.thresholds?.temperature ?? DEFAULT_TEMP;
  for (const g of s.sensors?.groups ?? []) {
    let worst = null;
    for (const x of g.temps ?? []) {
      const level = tempLevel(x.value, x, th);
      if (level && (!worst || (level === 'crit' && worst.level !== 'crit') || (level === worst.level && x.value > worst.value))) worst = { level, value: x.value };
    }
    if (worst) alerts.push([worst.level === 'crit' ? 'fail' : 'warn', t('con.alert.hot', { name: g.name, c: Math.round(worst.value) })]);
  }
  for (const g of s.gpu?.gpus ?? []) {
    const level = tempLevel(g.temperature, {}, th);
    if (level) alerts.push([level === 'crit' ? 'fail' : 'warn', t('con.alert.hot', { name: g.name, c: Math.round(g.temperature) })]);
  }
  if (data.updates?.rebootRequired) alerts.push(['warn', t('con.alert.reboot')]);
  if (data.updates?.pending) alerts.push(['info', t('con.alert.updates', { n: data.updates.pending })]);
  for (const m of data.uptimeDown ?? []) alerts.push(['fail', t('con.alert.down', { name: m.name ?? m.id })]);
  const order = { fail: 0, warn: 1, info: 2 };
  return alerts.sort((a, b) => order[a[0]] - order[b[0]]);
}

function headerLine(data, cols, t, now) {
  const host = data.snapshot?.system?.host ?? {};
  const left = [[' NODE STATS ', STYLE.bold]];
  if (!data.hideAddresses && host.hostname) left.push([` ${host.hostname} `, STYLE.cyan]);
  if (host.os) left.push([` ${host.os}`, null]);
  const up = host.uptime != null ? `${t('con.up', { time: fmtUptime(host.uptime, t) })}   ` : '';
  const right = [[up, STYLE.dim], [`${fmtClock(now)} `, STYLE.bold], [`${zoneName(now)} `, STYLE.dim]];
  const gap = cols - visibleLength(left) - visibleLength(right);
  return fit([...left, ' '.repeat(Math.max(1, gap)), ...right], cols);
}

const rule = (cols) => fit([[` ${'─'.repeat(Math.max(0, cols - 2))} `, STYLE.dim]], cols);

function meterLine(label, percent, rest, cols) {
  const barWidth = Math.max(10, Math.min(40, cols - 70));
  return fit([[` ${cell(label, 9)}`, STYLE.bold], ...bar(percent, barWidth), [` ${pct(percent)}   `, levelStyle(percent)], ...rest], cols);
}

function topLines(data, cols, t) {
  const s = data.snapshot ?? {};
  const lines = [];
  const cpu = s.system?.cpu;
  const temp = s.sensors?.cpu?.package;
  lines.push(
    meterLine(t('con.cpu'), cpu?.usage, [
      `${t('con.load')} ${(cpu?.load ?? []).map((l) => (Number.isFinite(l) ? l.toFixed(2) : '—')).join(' ')}   `,
      cpu?.count ? `${t('con.cores', { n: cpu.count })}   ` : '',
      temp != null ? [`${Math.round(temp)}°C`, tempStyleOf(tempLevel(temp, s.sensors?.cpu ?? {}, data.thresholds?.temperature))] : '',
    ], cols),
  );
  const mem = s.system?.memory;
  lines.push(
    meterLine(t('con.mem'), mem?.percent, [
      `${fmtBytes(mem?.used)} / ${fmtBytes(mem?.total)}   `,
      mem?.swapTotal ? `${t('con.swap')} ${fmtBytes(mem.swapUsed)} / ${fmtBytes(mem.swapTotal)}` : '',
    ], cols),
  );
  for (const g of (s.gpu?.gpus ?? []).filter((x) => x.utilization != null && !x.sharedMemory).slice(0, 2)) {
    lines.push(
      meterLine(t('con.gpu'), g.utilization, [
        g.memoryTotal ? `${t('con.vram')} ${fmtBytes(g.memoryUsed)} / ${fmtBytes(g.memoryTotal)}   ` : '',
        g.temperature != null ? [`${g.temperature}°C`, tempStyleOf(tempLevel(g.temperature, {}, data.thresholds?.temperature))] : '',
        g.temperature != null ? '   ' : '',
        g.powerDraw != null ? `${Math.round(g.powerDraw)} W` : '',
      ], cols),
    );
  }
  const iface = mainInterface(s.network?.interfaces);
  if (iface) {
    const ip = data.hideAddresses ? null : ipv4(iface);
    lines.push(
      fit([
        [` ${cell(t('con.net'), 9)}`, STYLE.bold],
        `${iface.name}${ip ? `  ${ip}` : ''}   `,
        [`${t('con.rx')} ${fmtRate(iface.rxRate)}`, STYLE.green],
        '   ',
        [`${t('con.tx')} ${fmtRate(iface.txRate)}`, STYLE.cyan],
      ], cols),
    );
  }
  return lines;
}

function diskRows(data, cols, t) {
  const s = data.snapshot ?? {};
  const devices = s.storage?.devices ?? [];
  const nameWidth = Math.max(12, Math.min(28, cols - 52));
  const barWidth = Math.max(8, Math.min(24, cols - 74));
  const head = fit([[` ${cell(t('con.disk'), nameWidth)} ${cell(t('con.usage'), barWidth + 2 + 14)} ${cell(t('con.smart'), 10)} ${t('con.temp')}`, STYLE.bold]], cols);
  const rows = (s.system?.disks ?? []).map((d) => {
    const dev = devices.find((x) => x.mounts?.includes(d.mount));
    const smart = dev?.smart;
    const status = !smart ? 'none' : smart.acknowledged ? 'ok' : smart.status ?? 'unknown';
    const statusStyle = status === 'ok' ? STYLE.green : status === 'crit' ? STYLE.red : status === 'warn' ? STYLE.yellow : STYLE.dim;
    const label = status === 'none' ? '—' : t(`con.smart.${['ok', 'warn', 'crit'].includes(status) ? status : 'unknown'}`);
    const temp = smart?.temperature;
    return fit([
      ` ${cell(d.mount, nameWidth)} `,
      ...bar(d.percent, barWidth),
      [` ${pct(d.percent)} `, levelStyle(d.percent)],
      `${cell(fmtBytes(d.used), 8)} `,
      [cell(label, 10), statusStyle],
      ' ',
      temp != null ? [`${temp}°C`, null] : ['—', STYLE.dim],
    ], cols);
  });
  return { head, rows };
}

function wrapItems(items, cols) {
  const lines = [];
  let current = [];
  let width = 1;
  for (const item of items) {
    const w = visibleLength(item) + 2;
    if (current.length && width + w > cols) {
      lines.push(fit([' ', ...current.flat()], cols));
      current = [];
      width = 1;
    }
    current.push([...item, '  ']);
    width += w;
  }
  if (current.length) lines.push(fit([' ', ...current.flat()], cols));
  return lines;
}

function serviceLines(data, cols, t) {
  const s = data.snapshot ?? {};
  const items = (s.services?.units ?? [])
    .filter((u) => u.load !== 'not-found')
    .map((u) => [...tag(u.active === 'active' ? 'ok' : u.active === 'failed' ? 'fail' : 'off', t), ` ${u.name}`]);
  const lines = wrapItems(items, cols);
  const docker = s.docker;
  if (docker && !docker.disabled && !docker.error && docker.total != null) {
    const unhealthy = (docker.containers ?? []).filter((c) => containerHealth(c) === 'unhealthy').map((c) => c.name);
    const stopped = docker.total - docker.running;
    const parts = [' ', ...tag(unhealthy.length ? 'warn' : 'ok', t), ` ${t('con.containers', { running: docker.running, total: docker.total })}`];
    if (stopped) parts.push([`   ${t('con.stopped', { n: stopped })}`, STYLE.dim]);
    if (unhealthy.length) parts.push([`   ${t('con.unhealthy', { n: unhealthy.length, names: unhealthy.slice(0, 3).join(', ') })}`, STYLE.yellow]);
    lines.push(fit(parts, cols));
  }
  return lines;
}

export function cpuShare(cpu, count) {
  return Number.isFinite(cpu) ? cpu / Math.max(1, count ?? 1) : null;
}

const pct1 = (p) => (p == null ? '—' : `${p.toFixed(1)}%`);

function processLines(data, cols, t, max, key = 'byCpu', title = t('con.procs')) {
  const list = (data.snapshot?.processes?.[key] ?? []).slice(0, max);
  if (!list.length) return [];
  const count = data.snapshot?.system?.cpu?.count;
  if (key === 'byMem') {
    const head = fit([[` ${cell(title, 28)} ${cell(t('con.memShort'), 10)} ${cell('%', 7)} ${cell('CPU', 8)} ${t('con.user')}`, STYLE.bold]], cols);
    return [
      head,
      ...list.map((p) => {
        const share = cpuShare(p.cpu, count);
        return fit([` ${cell(p.name, 28)} ${cell(fmtBytes(p.memory), 10)} `, [cell(pct1(p.memoryPercent ?? null), 7), levelStyle(p.memoryPercent ?? null)], ' ', [cell(pct1(share), 8), STYLE.dim], ' ', [p.user ?? '', STYLE.dim]], cols);
      }),
    ];
  }
  const head = fit([[` ${cell(title, 28)} ${cell('CPU', 8)} ${cell(t('con.coresCol'), 10)} ${cell(t('con.memShort'), 10)} ${t('con.user')}`, STYLE.bold]], cols);
  return [
    head,
    ...list.map((p) => {
      const share = cpuShare(p.cpu, count);
      const cores = Number.isFinite(p.cpu) ? (p.cpu / 100).toFixed(1) : '—';
      return fit([` ${cell(p.name, 28)} `, [cell(pct1(share), 8), levelStyle(share)], ' ', [cell(cores, 10), STYLE.dim], ` ${cell(fmtBytes(p.memory), 10)} `, [p.user ?? '', STYLE.dim]], cols);
    }),
  ];
}

function footerLine(data, cols, t) {
  const left = [];
  if (!data.hideAddresses && data.panel?.port) {
    const ip = ipv4(mainInterface(data.snapshot?.network?.interfaces));
    if (ip) left.push([` ${t('con.panel', { url: `${data.panel.scheme}://${ip}:${data.panel.port}` })}`, STYLE.cyan]);
  }
  const right = [[`${t('con.login')}   ${t('con.refresh', { n: data.interval ?? 2 })} `, STYLE.dim]];
  const gap = cols - visibleLength(left) - visibleLength(right);
  return fit([...left, ' '.repeat(Math.max(1, gap)), ...right], cols);
}

function columnLines(data, width, height, t, { now, header, footer }) {
  const top = [...(header ? [headerLine(data, width, t, now), rule(width)] : []), ...topLines(data, width, t), rule(width)];
  const svc = serviceLines(data, width, t);
  const alerts = collectAlerts(data, t);
  const { head, rows: disks } = diskRows(data, width, t);

  const fixed = top.length + (svc.length ? svc.length + 1 : 0) + 1 + (footer ? 1 : 0);
  let free = height - fixed;
  const alertRoom = Math.max(1, Math.min(alerts.length || 1, 4, free - 2));
  free -= alertRoom;
  const diskCount = Math.max(0, Math.min(disks.length, free - 1));
  free -= diskCount + 1;
  const procMax = free >= 6 ? Math.min(20, free - 2) : 0;
  const procs = procMax ? processLines(data, width, t, procMax) : [];

  const alertLines = alerts.length
    ? alerts.slice(0, alertRoom).map(([kind, text], i) =>
        i === alertRoom - 1 && alerts.length > alertRoom
          ? fit([' ', ...tag(kind, t), ` ${text}`, [`   ${t('con.more', { n: alerts.length - alertRoom })}`, STYLE.dim]], width)
          : fit([' ', ...tag(kind, t), ` ${text}`], width),
      )
    : [fit([' ', ...tag('ok', t), ` ${t('con.noProblems')}`], width)];

  const body = [...top, head, ...disks.slice(0, diskCount)];
  if (disks.length > diskCount) body[body.length - 1] = fit([[` ${t('con.moreDisks', { n: disks.length - diskCount + 1 })}`, STYLE.dim]], width);
  if (svc.length) body.push(rule(width), ...svc);
  if (procs.length) body.push(rule(width), ...procs);
  const bottom = [rule(width), ...alertLines, ...(footer ? [footerLine(data, width, t)] : [])];
  const gapLines = Math.max(0, height - body.length - bottom.length);
  return [...body, ...Array.from({ length: gapLines }, () => ' '.repeat(width)), ...bottom].slice(0, height);
}

function buckets(values, width) {
  const list = values ?? [];
  if (list.length <= width) return [...Array(width - list.length).fill(undefined), ...list];
  const out = [];
  for (let i = 0; i < width; i++) {
    const slice = list.slice(Math.floor((i * list.length) / width), Math.floor(((i + 1) * list.length) / width)).filter((v) => v != null);
    out.push(slice.length ? Math.max(...slice) : null);
  }
  return out;
}

function runs(cells) {
  const parts = [];
  for (const [ch, style] of cells) {
    const last = parts.at(-1);
    if (last && last[1] === style) last[0] += ch;
    else parts.push([ch, style]);
  }
  return parts;
}

export function graphRows(values, width, height, max, styleOf) {
  const cols = buckets(values, width);
  const top = max > 0 ? max : 1;
  const levels = cols.map((v) => (v == null ? null : Math.round((Math.min(top, Math.max(0, v)) / top) * height * 2)));
  const rows = [];
  for (let r = height - 1; r >= 0; r--) {
    rows.push(
      runs(
        levels.map((lv, i) => {
          if (lv == null) return [' ', null];
          if (lv >= (r + 1) * 2) return ['█', styleOf(cols[i])];
          if (lv === r * 2 + 1) return ['▒', styleOf(cols[i])];
          return r === 0 ? ['─', STYLE.dim] : [' ', null];
        }),
      ),
    );
  }
  return rows;
}

const maxOf = (values) => Math.max(0, ...(values ?? []).filter((v) => v != null));
const lastOf = (values) => (values ?? []).filter((v) => v != null).at(-1) ?? null;
const sectionTitle = (text, width, right = []) => {
  const left = [[` ${text}`, STYLE.bold]];
  const gap = width - visibleLength(left) - visibleLength(right);
  return fit([...left, ' '.repeat(Math.max(1, gap)), ...right], width);
};

function percentGraph(label, values, width, minutes, rows, t) {
  const now = lastOf(values);
  const right = [[`${t('con.now')} `, STYLE.dim], [pct(now).trim(), levelStyle(now)], [`   ${t('con.peak')} `, STYLE.dim], [`${Math.round(maxOf(values))}% `, null]];
  return [sectionTitle(`${label} · ${t('con.lastMinutes', { n: minutes })}`, width, right), ...graphRows(values, width - 2, rows, 100, levelStyle).map((r) => fit([' ', ...r], width))];
}

function rateGraph(label, values, width, style, rows, t) {
  const right = [[`${fmtRate(lastOf(values))}`, style], [`   ${t('con.peak')} `, STYLE.dim], [`${fmtRate(maxOf(values))} `, null]];
  return [sectionTitle(label, width, right), ...graphRows(values, width - 2, rows, maxOf(values), () => style).map((r) => fit([' ', ...r], width))];
}

function sideBySide(a, b, width) {
  const half = Math.floor((width - 2) / 2);
  const left = a(half);
  const right = b(width - half - 2);
  return left.map((line, i) => `${line}  ${right[i] ?? ' '.repeat(width - half - 2)}`);
}

export function graphCount(data) {
  const h = data.history;
  if (!h) return 0;
  const iface = mainInterface(data.snapshot?.network?.interfaces);
  return 2 + (h.gpu?.some((v) => v != null) ? 1 : 0) + (iface && h.net?.[iface.name] ? 1 : 0);
}

function historySection(data, width, rows, t) {
  const h = data.history;
  if (!h) return [];
  const minutes = h.minutes ?? 10;
  const lines = [...percentGraph(t('con.cpu'), h.cpu, width, minutes, rows, t), ' '.repeat(width), ...percentGraph(t('con.mem'), h.mem, width, minutes, rows, t)];
  if (h.gpu?.some((v) => v != null)) lines.push(' '.repeat(width), ...percentGraph(t('con.gpu'), h.gpu, width, minutes, rows, t));
  const iface = mainInterface(data.snapshot?.network?.interfaces);
  const net = iface ? h.net?.[iface.name] : null;
  if (net) {
    lines.push(' '.repeat(width), ...sideBySide((w) => rateGraph(`↓ ${t('con.rx')}`, net[0], w, STYLE.green, rows, t), (w) => rateGraph(`↑ ${t('con.tx')}`, net[1], w, STYLE.cyan, rows, t), width));
  }
  return lines;
}

function coreSection(data, width, t) {
  const cores = data.snapshot?.system?.cpu?.cores ?? [];
  if (!cores.length) return [];
  const label = String(cores.length).length;
  const cellWidth = label + 1 + 6 + 2;
  const perRow = Math.max(1, Math.floor((width - 1) / cellWidth));
  const lines = [sectionTitle(t('con.coresTitle', { n: cores.length }), width)];
  for (let i = 0; i < cores.length; i += perRow) {
    const parts = [' '];
    cores.slice(i, i + perRow).forEach((u, j) => {
      const filled = u == null ? 0 : Math.round((Math.min(100, Math.max(0, u)) / 100) * 6);
      parts.push([`${String(i + j + 1).padStart(label, '0')} `, STYLE.dim], ['█'.repeat(filled), levelStyle(u)], ['░'.repeat(6 - filled), STYLE.dim], '  ');
    });
    lines.push(fit(parts, width));
  }
  return lines;
}

function ioSection(data, width, t) {
  const devices = data.snapshot?.storage?.devices ?? [];
  if (!devices.length) return [];
  const model = Math.max(10, Math.min(30, width - 62));
  const lines = [fit([[` ${cell(t('con.device'), 9)} ${cell(t('con.model'), model)} ${cell(t('con.read'), 13)} ${cell(t('con.write'), 13)} ${t('con.busy')}`, STYLE.bold]], width)];
  for (const d of devices) {
    const busy = d.busy ?? null;
    lines.push(
      fit([
        ` ${cell(d.name, 9)} `,
        [cell(d.model ?? '', model), STYLE.dim],
        ' ',
        [cell(`↓ ${fmtRate(d.readRate)}`, 13), d.readRate > 0 ? STYLE.green : STYLE.dim],
        ' ',
        [cell(`↑ ${fmtRate(d.writeRate)}`, 13), d.writeRate > 0 ? STYLE.cyan : STYLE.dim],
        ' ',
        ...(d.smart?.standby ? [[t('con.standby'), STYLE.dim]] : [...bar(busy, 8), [` ${pct(busy)}`, levelStyle(busy)]]),
      ], width),
    );
  }
  return [sectionTitle(t('con.ioTitle'), width), ...lines];
}

function sensorSection(data, width, t) {
  const groups = data.snapshot?.sensors?.groups ?? [];
  const th = data.thresholds?.temperature ?? DEFAULT_TEMP;
  if (!groups.length) return [];
  const name = Math.max(14, Math.min(34, Math.floor(width * 0.3)));
  const lines = [sectionTitle(t('con.sensorsTitle'), width)];
  for (const g of groups) {
    const parts = [` ${cell(g.name, name)} `];
    for (const x of g.temps ?? []) {
      if (x.value == null) continue;
      parts.push([`${x.label ? `${x.label} ` : ''}`, STYLE.dim], [`${Math.round(x.value)}°C`, tempStyleOf(tempLevel(x.value, x, th))], '   ');
    }
    for (const f of g.fans ?? []) parts.push([`${f.label} `, STYLE.dim], [`${f.rpm} rpm`, STYLE.cyan], '   ');
    lines.push(fit(parts, width));
  }
  return lines;
}

function trafficSection(data, width, t) {
  const today = data.trafficToday;
  const entries = Object.entries(today ?? {}).filter(([, [rx, tx]]) => rx + tx > 0).sort((a, b) => b[1][0] + b[1][1] - (a[1][0] + a[1][1]));
  if (!entries.length) return [];
  return [
    sectionTitle(t('con.trafficTitle'), width),
    ...entries.slice(0, 5).map(([iface, [rx, tx]]) => fit([` ${cell(iface, 16)} `, [cell(`↓ ${fmtBytes(rx)}`, 14), STYLE.green], ' ', [`↑ ${fmtBytes(tx)}`, STYLE.cyan]], width)),
  ];
}

function rightColumn(data, width, height, t) {
  const blank = ' '.repeat(width);
  const others = [coreSection(data, width, t), ioSection(data, width, t), trafficSection(data, width, t), sensorSection(data, width, t)].filter((x) => x.length);
  const graphs = graphCount(data);
  const otherLines = others.reduce((n, x) => n + x.length + 1, 0);
  const graphRowsEach = graphs ? Math.max(3, Math.min(10, Math.floor((height - otherLines - graphs * 2 + 1) / graphs))) : 0;
  const sections = [historySection(data, width, graphRowsEach, t), ...others].filter((x) => x.length);
  const out = [];
  for (const section of sections) {
    const room = height - out.length - (out.length ? 1 : 0);
    if (room < 2) break;
    if (out.length) out.push(blank);
    out.push(...section.slice(0, room));
  }
  while (out.length < height) out.push(blank);
  return out.slice(0, height);
}

export function fmtAgo(ms, now, t) {
  if (!ms) return null;
  const m = Math.max(0, Math.round((now - ms) / 60_000));
  if (m < 1) return t('con.ago.now');
  if (m < 60) return t('con.ago.min', { n: m });
  const h = Math.round(m / 60);
  if (h < 48) return t('con.ago.hour', { n: h });
  return t('con.ago.day', { n: Math.round(h / 24) });
}

function fmtDate(ms) {
  const d = new Date(ms);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function wrapText(text, width, maxLines) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (current && [...current].length + 1 + [...word].length > width) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) lines[maxLines - 1] = `${[...lines[maxLines - 1]].slice(0, Math.max(0, width - 1)).join('')}…`;
  return lines;
}

const LABEL = 17;
const infoRow = (label, parts, width) => fit([[`  ${cell(label, LABEL)} `, STYLE.dim], ...parts], width);
const statusRow = (kind, label, parts, width, t) => fit([' ', ...tag(kind, t), [` ${cell(label, LABEL)} `, STYLE.dim], ...parts], width);

function systemSection(data, width, t, now) {
  const s = data.snapshot ?? {};
  const host = s.system?.host ?? {};
  const cpu = s.system?.cpu ?? {};
  const mem = s.system?.memory ?? {};
  const procs = s.processes ?? {};
  const right = data.version ? [[`Node Stats v${data.version} `, STYLE.dim]] : [];
  const lines = [sectionTitle(t('con.systemTitle'), width, right)];
  const machine = [data.hideAddresses ? null : host.hostname, host.os, host.kernel ? t('con.kernel', { v: host.kernel }) : null].filter(Boolean).join(' · ');
  lines.push(infoRow(t('con.machine'), [machine], width));
  const load = (cpu.load ?? []).map((l) => (Number.isFinite(l) ? l.toFixed(2) : '—')).join(' ');
  lines.push(infoRow(t('con.processor'), [[host.cpuModel ?? '—', null], cpu.count ? ` · ${t('con.cores', { n: cpu.count })}` : '', load ? ` · ${t('con.load')} ${load}` : ''], width));
  if (mem.total) lines.push(infoRow(t('con.memory'), [`${fmtBytes(mem.total)}${mem.swapTotal ? ` · ${t('con.swap')} ${fmtBytes(mem.swapTotal)}` : ''}`], width));
  if (host.uptime != null) lines.push(infoRow(t('con.boot'), [fmtDate(now - host.uptime * 1000), [`  (${t('con.up', { time: fmtUptime(host.uptime, t) })})`, STYLE.dim]], width));
  if (procs.total != null) lines.push(infoRow(t('con.processes'), [[t('con.procCount', { total: procs.total, running: procs.running ?? 0 }), null], procs.zombie ? [`  ${t('con.zombie', { n: procs.zombie })}`, STYLE.yellow] : ''], width));
  return lines;
}

function maintenanceSection(data, width, t, now) {
  const lines = [sectionTitle(t('con.maintTitle'), width)];
  const u = data.updates;
  if (u) {
    if (u.pending == null) lines.push(statusRow('off', t('con.updatesLabel'), [t('con.smart.unknown')], width, t));
    else if (u.pending === 0) lines.push(statusRow('ok', t('con.updatesLabel'), [t('con.updatesNone')], width, t));
    else {
      const extra = [u.security ? t('con.updatesSecurity', { n: u.security }) : null, u.lastAutoRun ? t('con.lastAuto', { ago: fmtAgo(u.lastAutoRun, now, t) }) : null].filter(Boolean);
      lines.push(statusRow(u.security ? 'warn' : 'info', t('con.updatesLabel'), [t('con.updatesPending', { n: u.pending }), [extra.length ? ` · ${extra.join(' · ')}` : '', STYLE.dim]], width, t));
    }
    lines.push(statusRow(u.rebootRequired ? 'warn' : 'ok', t('con.rebootLabel'), [t(u.rebootRequired ? 'con.rebootNeeded' : 'con.rebootNo')], width, t));
  }
  const b = data.backup;
  if (!b) lines.push(statusRow('off', t('con.backupLabel'), [t('con.backupOff')], width, t));
  else if (b.running) lines.push(statusRow('info', t('con.backupLabel'), [t('con.backupRunning')], width, t));
  else if (b.ok === false) lines.push(statusRow('fail', t('con.backupLabel'), [t('con.backupFailed'), b.error ? [` · ${b.error}`, STYLE.dim] : ''], width, t));
  else if (b.lastOk) lines.push(statusRow('ok', t('con.backupLabel'), [t('con.backupOk', { ago: fmtAgo(b.lastOk, now, t) })], width, t));
  else lines.push(statusRow('off', t('con.backupLabel'), [t('con.backupNever')], width, t));
  const r = data.report;
  if (!r) lines.push(statusRow('off', t('con.reportLabel'), [t('con.reportNone')], width, t));
  else {
    const kind = r.failed ? 'warn' : r.status === 'good' ? 'ok' : r.status === 'attention' ? 'warn' : r.status === 'critical' ? 'fail' : 'off';
    const status = r.failed ? t('con.reportFailed') : r.status ? t(`con.report.${r.status}`) : t('con.smart.unknown');
    lines.push(statusRow(kind, t('con.reportLabel'), [`${r.date} · ${status}`], width, t));
    for (const line of wrapText(r.summary, width - LABEL - 12, 2)) lines.push(fit([' '.repeat(LABEL + 11), [line, STYLE.dim]], width));
  }
  return lines;
}

function monitorSection(data, width, t) {
  const list = data.monitors ?? [];
  if (!list.length) return [];
  const name = Math.max(14, Math.min(32, width - 50));
  return [
    sectionTitle(t('con.monitorsTitle'), width),
    ...list.map((m) => {
      const kind = m.status === 'up' ? 'ok' : m.status === 'down' ? 'fail' : m.status === 'flaky' ? 'warn' : 'off';
      return fit([' ', ...tag(kind, t), ` ${cell(m.name, name)} `, [cell(m.ms != null ? `${m.ms} ms` : '—', 9), STYLE.dim], m.uptime24h != null ? [t('con.uptime24', { p: m.uptime24h }), levelStyle(100 - m.uptime24h)] : ''], width);
    }),
  ];
}

function portsSection(data, width, t) {
  const seen = new Set();
  const ports = (data.ports ?? []).filter((p) => !seen.has(`${p.proto}/${p.port}`) && seen.add(`${p.proto}/${p.port}`)).sort((a, b) => a.port - b.port || a.proto.localeCompare(b.proto));
  if (!data.ports) return [];
  const items = ports.map((p) => [[`${p.proto} `, STYLE.dim], [String(p.port), null]]);
  return [sectionTitle(t('con.portsTitle', { n: ports.length }), width), ...(items.length ? wrapItems(items, width) : [fit([[`  ${t('con.portsNone')}`, STYLE.dim]], width)])];
}

function wideLeft(data, width, height, t, now) {
  const alerts = collectAlerts(data, t);
  const alertRoom = Math.min(Math.max(1, alerts.length), 4);
  const { head, rows: disks } = diskRows(data, width, t);
  const svc = serviceLines(data, width, t);
  let blocks = [
    ['system', systemSection(data, width, t, now)],
    ['maintenance', maintenanceSection(data, width, t, now)],
    ['disks', [head, ...disks]],
    ['services', svc.length ? [sectionTitle(t('con.servicesTitle'), width), ...svc] : []],
    ['monitors', monitorSection(data, width, t)],
    ['ports', portsSection(data, width, t)],
  ].filter(([, b]) => b.length);
  const room = height - alertRoom - 1;
  const total = () => blocks.reduce((n, [, b]) => n + b.length + 1, 0);
  for (const name of ['ports', 'monitors', 'services', 'maintenance']) {
    if (total() <= room) break;
    blocks = blocks.filter(([key]) => key !== name);
  }
  if (total() > room) blocks = blocks.map(([key, b]) => [key, key === 'disks' ? b.slice(0, Math.max(2, b.length - (total() - room))) : b]);
  blocks = blocks.map(([, b]) => b);
  const body = [];
  blocks.forEach((b, i) => {
    if (i) body.push(rule(width));
    body.push(...b);
  });
  let free = room - body.length;
  if (free >= 4) {
    const cpu = processLines(data, width, t, Math.min(25, free - 2), 'byCpu', t('con.topCpu'));
    if (cpu.length) body.push(rule(width), ...cpu);
    free = room - body.length;
    const mem = free >= 4 ? processLines(data, width, t, Math.min(25, free - 2), 'byMem', t('con.topMem')) : [];
    if (mem.length) body.push(rule(width), ...mem);
  }
  const alertLines = alerts.length
    ? alerts.slice(0, alertRoom).map(([kind, text], i) =>
        i === alertRoom - 1 && alerts.length > alertRoom
          ? fit([' ', ...tag(kind, t), ` ${text}`, [`   ${t('con.more', { n: alerts.length - alertRoom })}`, STYLE.dim]], width)
          : fit([' ', ...tag(kind, t), ` ${text}`], width),
      )
    : [fit([' ', ...tag('ok', t), ` ${t('con.noProblems')}`], width)];
  const gap = Math.max(0, height - body.length - alertLines.length - 1);
  return [...body, ...Array.from({ length: gap }, () => ' '.repeat(width)), rule(width), ...alertLines].slice(0, height);
}

export const TWO_COLUMNS = 150;

export function renderScreen(data, { cols, rows, now, t }) {
  const width = Math.max(40, cols);
  const height = Math.max(10, rows);
  if (!data?.snapshot) {
    const out = Array.from({ length: height }, () => ' '.repeat(width));
    out[0] = headerLine(data ?? {}, width, t, now);
    out[Math.floor(height / 2)] = fit([['  ', null], [t(data?.error ? 'con.disconnected' : 'con.waiting'), STYLE.yellow]], width);
    return out;
  }
  if (width < TWO_COLUMNS) return columnLines(data, width, height, t, { now, header: true, footer: true });
  const leftWidth = Math.min(112, Math.floor((width - 3) / 2));
  const rightWidth = width - leftWidth - 3;
  const bodyHeight = height - 3;
  const left = wideLeft(data, leftWidth, bodyHeight, t, now);
  const right = rightColumn(data, rightWidth, bodyHeight, t);
  const sep = `${STYLE.dim} │ ${STYLE.reset}`;
  return [headerLine(data, width, t, now), rule(width), ...left.map((line, i) => `${line}${sep}${right[i]}`), footerLine(data, width, t)];
}

export function diffFrames(previous, next) {
  let out = '';
  for (let i = 0; i < next.length; i++) {
    if (previous?.[i] !== next[i]) out += `\x1b[${i + 1};1H${next[i]}`;
  }
  return out;
}

export function monitorConnected(dir = '/sys/class/drm') {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return true;
  }
  let seen = false;
  for (const name of names) {
    if (!/^card\d+-/.test(name)) continue;
    let status;
    try {
      status = readFileSync(`${dir}/${name}/status`, 'utf8').trim();
    } catch {
      continue;
    }
    seen = true;
    if (status === 'connected') return true;
  }
  return !seen;
}
