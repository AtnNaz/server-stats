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
  const cpu = s.sensors?.cpu;
  if (cpu?.package != null && cpu.high != null && cpu.package >= cpu.high) alerts.push(['warn', t('con.alert.cpuHot', { c: Math.round(cpu.package) })]);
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
  const right = [[up, STYLE.dim], [`${fmtClock(now)} `, STYLE.bold]];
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
      temp != null ? [`${Math.round(temp)}°C`, temp >= (s.sensors?.cpu?.high ?? 90) ? STYLE.red : null] : '',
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
        g.temperature != null ? `${g.temperature}°C   ` : '',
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
      temp != null ? [`${temp}°C`, temp >= 55 ? STYLE.red : temp >= 45 ? STYLE.yellow : null] : ['—', STYLE.dim],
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

function processLines(data, cols, t, max) {
  const list = (data.snapshot?.processes?.byCpu ?? []).slice(0, max);
  if (!list.length) return [];
  const head = fit([[` ${cell(t('con.procs'), 28)} ${cell('CPU', 8)} ${cell(t('con.memShort'), 10)} ${t('con.user')}`, STYLE.bold]], cols);
  return [
    head,
    ...list.map((p) => fit([` ${cell(p.name, 28)} `, [cell(Number.isFinite(p.cpu) ? `${p.cpu.toFixed(1)}%` : '—', 8), levelStyle(Number.isFinite(p.cpu) ? p.cpu / Math.max(1, data.snapshot?.system?.cpu?.count ?? 1) : null)], ` ${cell(fmtBytes(p.memory), 10)} `, [p.user ?? '', STYLE.dim]], cols)),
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

export function renderScreen(data, { cols, rows, now, t }) {
  const width = Math.max(40, cols);
  const height = Math.max(10, rows);
  if (!data?.snapshot) {
    const out = Array.from({ length: height }, () => ' '.repeat(width));
    out[0] = headerLine(data ?? {}, width, t, now);
    out[Math.floor(height / 2)] = fit([['  ', null], [t(data?.error ? 'con.disconnected' : 'con.waiting'), STYLE.yellow]], width);
    return out;
  }
  const top = [headerLine(data, width, t, now), rule(width), ...topLines(data, width, t), rule(width)];
  const svc = serviceLines(data, width, t);
  const alerts = collectAlerts(data, t);
  const footer = footerLine(data, width, t);
  const { head, rows: disks } = diskRows(data, width, t);

  const fixed = top.length + (svc.length ? svc.length + 1 : 0) + 2;
  let free = height - fixed;
  const alertRoom = Math.max(1, Math.min(alerts.length || 1, 4, free - 2));
  free -= alertRoom;
  const diskCount = Math.max(0, Math.min(disks.length, free - 1));
  free -= diskCount + 1;
  const procMax = free >= 6 ? Math.min(10, free - 2) : 0;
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
  const bottom = [rule(width), ...alertLines, footer];
  const gapLines = Math.max(0, height - body.length - bottom.length);
  const screen = [...body, ...Array.from({ length: gapLines }, () => ' '.repeat(width)), ...bottom];
  return screen.slice(0, height);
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
