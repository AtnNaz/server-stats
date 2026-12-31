'use strict';

const $ = (id) => document.getElementById(id);
const { t, locale } = window.I18N;

// ---------- Biçimlendirme ----------

const pctFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
const num0 = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
const num1 = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const num2 = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const timeFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

const fmtPct = (v) => (v == null ? '—' : pctFormat.format(v / 100));
const pct0Format = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
const pctAxis = (v) => pct0Format.format(v / 100);

function fmtBytes(bytes) {
  if (bytes == null) return '—';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
  let i = 0;
  // 1000 eşiği, 1023,9 MiB'ın "1.024 MiB" yerine "1 GiB" yazılmasını sağlar.
  while (bytes >= 1000 && i < units.length - 1) {
    bytes /= 1024;
    i++;
  }
  return `${(i === 0 ? num0 : num1).format(bytes)} ${units[i]}`;
}

function fmtRate(bytesPerSec) {
  if (bytesPerSec == null) return '—';
  const units = ['B', 'KB', 'MB', 'GB'].map((unit) => t('unit.perSecond', { unit }));
  let i = 0;
  while (bytesPerSec >= 1000 && i < units.length - 1) {
    bytesPerSec /= 1000;
    i++;
  }
  return `${(i === 0 ? num0 : num1).format(bytesPerSec)} ${units[i]}`;
}

function fmtDuration(seconds) {
  if (seconds == null) return '—';
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return t('dur.dh', { d, h });
  if (h) return t('dur.hm', { h, m });
  if (m) return t('dur.m', { m });
  return t('dur.s', { s });
}

// Uyarı eşikleri; sunucu her yanıtta Ayarlar'daki güncel değerleri gönderir.
let TH = { disk: [85, 95], memory: [85, 95], cpu: [80, 95], temperature: [80, 90] };

const level = (p, warn = 85, crit = 95) => (p == null ? '' : p >= crit ? 'crit' : p >= warn ? 'warn' : '');

const WELL_KNOWN_PORTS = {
  21: 'ftp', 22: 'ssh', 25: 'smtp', 53: 'dns', 67: 'dhcp', 80: 'http', 110: 'pop3', 111: 'rpcbind',
  123: 'ntp', 143: 'imap', 161: 'snmp', 323: 'chrony', 389: 'ldap', 443: 'https', 445: 'smb', 465: 'smtps',
  587: 'submission', 631: 'ipp', 993: 'imaps', 995: 'pop3s', 1433: 'mssql', 1521: 'oracle',
  2049: 'nfs', 2375: 'docker', 2376: 'docker-tls', 3306: 'mysql', 3389: 'rdp', 5353: 'mdns',
  5432: 'postgresql', 5672: 'amqp', 6379: 'redis', 8080: 'http-alt', 8443: 'https-alt',
  9090: 'prometheus', 9100: 'node-exporter', 9200: 'elasticsearch', 11211: 'memcached',
  11434: 'ollama', 27017: 'mongodb', 41641: 'tailscale',
};

// ---------- DOM yardımcıları ----------

// Tüm metinler textContent ile eklenir; süreç komutları veya konteyner adları HTML olarak yorumlanmaz.
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

// Yerleşik replaceChildren null değerini "null" metni olarak ekler; bu yardımcı boş değerleri atlar.
function fill(el, ...children) {
  el.replaceChildren(...children.flat(Infinity).filter((c) => c != null && c !== false));
}

// Sabit simge şekilleri (kullanıcı verisi içermez).
const ICONS = {
  ok: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
  crit: '<circle cx="12" cy="12" r="9"/><path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6"/>',
  warn: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4M12 17v.1"/>',
  off: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12h7"/>',
  error: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.2v.1"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  monitor: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.5V20"/>',
  server: '<rect x="3.5" y="3.5" width="17" height="7" rx="2"/><rect x="3.5" y="13.5" width="17" height="7" rx="2"/><path d="M7.5 7h.01M7.5 17h.01"/>',
  kernel: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chip: '<rect x="5" y="5" width="14" height="14" rx="2.5"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/>',
  memory: '<rect x="2.5" y="7" width="19" height="10" rx="2"/><path d="M6.5 7v10M10.5 7v10M14.5 7v10"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  power: '<path d="M12 3.5v8M6.6 6.6a7.5 7.5 0 1 0 10.8 0"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5M16 7l2.5 2.5M14 9l2 2"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>',
  folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  file: '<path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7L11.5 6.8"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/>',
  upload: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13h9l1-13"/>',
  pencil: '<path d="m14.5 5.5 4 4L8 20H4v-4z"/>',
  up: '<path d="M12 19.5v-15M6.5 10 12 4.5 17.5 10"/>',
  home: '<path d="M4 11 12 4l8 7v9h-5.5v-5.5h-5V20H4z"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  play: '<path d="M8 5.5v13l11-6.5z"/>',
  music: '<path d="M9 18.5V6l10-2v12"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  chevronLeft: '<path d="m15 5-7 7 7 7"/>',
  chevronRight: '<path d="m9 5 7 7-7 7"/>',
  disk: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
};
const iconTemplate = document.createElement('template');
function icon(name) {
  iconTemplate.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  return iconTemplate.content.firstElementChild;
}

const errorBox = (message) => h('p', { class: 'card-error' }, icon('error'), h('span', null, message));
const placeholder = (text) => h('p', { class: 'placeholder' }, text);
const tag = (kind, iconName, label) => h('span', { class: `tag ${kind}` }, icon(iconName), label);

function meter(value, warn, crit) {
  const bar = h('span');
  bar.style.width = `${Math.min(100, Math.max(0, value ?? 0))}%`;
  return h('div', { class: `meter ${level(value, warn, crit)}`, role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': value ?? 0 }, bar);
}

function mini(value) {
  const bar = h('span');
  bar.style.width = `${Math.min(100, Math.max(0, value ?? 0))}%`;
  return h('span', { class: 'mini', 'aria-hidden': 'true' }, bar);
}

function table(headers, rows) {
  return h(
    'div',
    { class: 'table-wrap' },
    h(
      'table',
      null,
      h('thead', null, h('tr', null, headers.map(([label, cls]) => h('th', { class: cls, scope: 'col' }, label)))),
      h('tbody', null, rows),
    ),
  );
}

const THEME_KEY = 'serverhealth-theme';
const PALETTE_KEY = 'serverhealth-palette';
const ACCENT_KEY = 'serverhealth-accent';
const OVERVIEW_KEY = 'serverhealth-overview';
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const PALETTES = {
  default: ['#f4f4f1', '#0d0d0d'],
  navy: ['#eef2f7', '#0b1120'],
  oled: ['#ffffff', '#000000'],
  sand: ['#f3efe6', '#15120d'],
  forest: ['#eef3ee', '#0b120d'],
  contrast: ['#ffffff', '#000000'],
};
const ACCENTS = { blue: '#2a78d6', teal: '#0f8080', green: '#1d8137', purple: '#7448d6', pink: '#c2387a', orange: '#b35609' };
const OVERVIEW_CARDS = ['kpis', 'load-card', 'disk-card', 'svc-card', 'pressure-card', 'net-card', 'traffic-card', 'temp-card', 'fan-card', 'gpu-card', 'io-card', 'phys-card', 'proc-card', 'ports-card'];
const OVERVIEW_DEFAULT = ['kpis', 'load-card', 'disk-card', 'svc-card', 'pressure-card'];

function readPref(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writePref(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    return;
  }
}

function applyAppearance() {
  const root = document.documentElement;
  const theme = readPref(THEME_KEY);
  const palette = readPref(PALETTE_KEY);
  const accent = readPref(ACCENT_KEY);
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  else delete root.dataset.theme;
  root.dataset.mode = theme === 'light' || theme === 'dark' ? theme : darkQuery.matches ? 'dark' : 'light';
  if (palette && PALETTES[palette]) root.dataset.palette = palette;
  else delete root.dataset.palette;
  if (accent && ACCENTS[accent]) root.dataset.accent = accent;
  else delete root.dataset.accent;
  const page = getComputedStyle(root).getPropertyValue('--page').trim();
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute('content', page);
  redrawCharts();
}

function overviewLayout() {
  try {
    const saved = JSON.parse(readPref(OVERVIEW_KEY));
    if (Array.isArray(saved)) return saved.filter((id, i) => OVERVIEW_CARDS.includes(id) && saved.indexOf(id) === i);
  } catch {
    return [...OVERVIEW_DEFAULT];
  }
  return [...OVERVIEW_DEFAULT];
}

function saveOverview(layout) {
  writePref(OVERVIEW_KEY, layout ? JSON.stringify(layout) : null);
  applyOverview();
}

const overviewHas = (id) => overviewLayout().includes(id);

function overviewName(id) {
  if (id === 'kpis') return t('look.kpis');
  return $(id)?.querySelector('.card-title')?.textContent.trim() || id;
}

function applyOverview() {
  const layout = overviewLayout();
  for (const id of OVERVIEW_CARDS) {
    const el = $(id);
    if (!el) continue;
    el.dataset.homePages ??= el.dataset.pages ?? '';
    const pages = new Set(el.dataset.homePages.split(' ').filter((p) => p && p !== 'genel'));
    const i = layout.indexOf(id);
    if (i >= 0) pages.add('genel');
    el.dataset.pages = [...pages].join(' ');
    el.style.setProperty('--ov-order', String(i >= 0 ? i : 99));
  }
  if (currentRoute() === 'genel' && layout.includes('traffic-card')) loadTraffic();
}

// ---------- Grafikler ----------

const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function withAlpha(hex, alpha) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
}

function niceMax(value) {
  if (!(value > 0)) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const m of [1, 2, 2.5, 5, 10]) if (value * 1.1 <= m * magnitude) return m * magnitude;
  return 10 * magnitude;
}

const tooltip = $('tooltip');
const MARK_COLORS = { crit: '--critical', warn: '--warning', info: '--axis' };

// Zaman serisi çizgi grafiği: ince çizgiler, hafif alan dolgusu, artı imleci ve ipucu kutusu.
class LineChart {
  constructor(canvas, { max = null, format = String, axes = true, interactive = true, timeLabel = timeFormat } = {}) {
    Object.assign(this, { canvas, max, format, axes, interactive, timeLabel, data: null, hover: null });
    if (!interactive) return;
    canvas.addEventListener('pointermove', (e) => this.onPointer(e));
    canvas.addEventListener('pointerleave', () => this.clearHover());
    canvas.addEventListener('blur', () => this.clearHover());
    canvas.addEventListener('focus', () => this.moveHover(this.count() - 1));
    canvas.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      this.moveHover((this.hover ?? this.count() - 1) + (e.key === 'ArrowLeft' ? -1 : 1));
    });
  }

  count() {
    return this.data?.times.length ?? 0;
  }

  set(data) {
    this.data = data;
    if (this.hover != null) this.hover = Math.min(this.hover, this.count() - 1);
    this.draw();
    if (this.hover != null) this.showTooltip();
  }

  layout() {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const padTop = this.axes ? 16 : 3;
    const padRight = this.axes ? 6 : 2; // son noktadaki işaret kenarda kırpılmasın
    const capacity = Math.max(2, this.data.capacity);
    const step = (width - padRight) / (capacity - 1);
    const offset = capacity - this.count(); // en yeni nokta her zaman sağ kenarda
    const values = this.data.series.flatMap((s) => s.values).filter((v) => v != null);
    const top = this.max ?? niceMax(Math.max(0, ...values));
    const plot = height - padTop - 2;
    return { width, height, padTop, step, offset, top, plot, x: (i) => (offset + i) * step, y: (v) => padTop + plot - (Math.min(v, top) / top) * plot };
  }

  draw() {
    const { canvas } = this;
    if (!this.data) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const g = this.layout();
    const surface = cssVar('--surface');

    if (this.axes) {
      ctx.strokeStyle = cssVar('--grid');
      ctx.lineWidth = 1;
      ctx.fillStyle = cssVar('--axis');
      ctx.font = `11px ${cssVar('--sans')}`;
      ctx.textBaseline = 'bottom';
      for (const f of [0, 0.5, 1]) {
        const yy = Math.round(g.padTop + g.plot * f) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(width, yy);
        ctx.stroke();
        if (f < 1) ctx.fillText(this.format(g.top * (1 - f)), 2, yy - 2);
      }
    }

    for (const mark of this.data.marks ?? []) {
      const x = Math.round(g.x(mark.i)) + 0.5;
      ctx.strokeStyle = ctx.fillStyle = cssVar(MARK_COLORS[mark.level] ?? '--axis');
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, g.padTop);
      ctx.lineTo(x, height);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x - 4, g.padTop - 5);
      ctx.lineTo(x + 4, g.padTop - 5);
      ctx.lineTo(x, g.padTop + 1);
      ctx.closePath();
      ctx.fill();
    }

    for (const s of this.data.series) {
      const color = cssVar(s.color);
      const segments = [];
      let current = [];
      s.values.forEach((v, i) => {
        if (v == null) {
          if (current.length) segments.push(current);
          current = [];
        } else {
          current.push([g.x(i), g.y(v)]);
        }
      });
      if (current.length) segments.push(current);

      for (const pts of segments) {
        if (s.fill && pts.length > 1) {
          const gradient = ctx.createLinearGradient(0, g.padTop, 0, height);
          gradient.addColorStop(0, withAlpha(color, 0.18));
          gradient.addColorStop(1, withAlpha(color, 0));
          ctx.beginPath();
          pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.lineTo(pts[pts.length - 1][0], height);
          ctx.lineTo(pts[0][0], height);
          ctx.closePath();
          ctx.fillStyle = gradient;
          ctx.fill();
        }
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.strokeStyle = color;
        ctx.lineWidth = this.axes ? 2 : 1.5;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Son değerde nokta (yüzey renginde halkayla)
      const lastIndex = s.values.length - 1;
      if (this.axes && this.hover == null && s.values[lastIndex] != null) {
        this.dot(ctx, g.x(lastIndex), g.y(s.values[lastIndex]), color, surface);
      }
    }

    if (this.hover != null) {
      const x = g.x(this.hover);
      ctx.strokeStyle = cssVar('--axis');
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, g.padTop);
      ctx.lineTo(Math.round(x) + 0.5, height);
      ctx.stroke();
      for (const s of this.data.series) {
        const v = s.values[this.hover];
        if (v != null) this.dot(ctx, x, g.y(v), cssVar(s.color), surface);
      }
    }
  }

  dot(ctx, x, y, color, surface) {
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = surface;
    ctx.stroke();
  }

  onPointer(event) {
    if (!this.count()) return;
    const g = this.layout();
    const x = event.clientX - this.canvas.getBoundingClientRect().left;
    this.moveHover(Math.round(x / g.step) - g.offset, event.clientX, event.clientY);
  }

  moveHover(index, clientX, clientY) {
    const n = this.count();
    if (!n) return;
    this.hover = Math.max(0, Math.min(n - 1, index));
    this.draw();
    this.showTooltip(clientX, clientY);
  }

  clearHover() {
    if (this.hover == null) return;
    this.hover = null;
    tooltip.hidden = true;
    this.draw();
  }

  showTooltip(clientX, clientY) {
    const i = this.hover;
    const rect = this.canvas.getBoundingClientRect();
    const g = this.layout();
    // Klavyeyle gezinirken kutu, seçili noktanın yanına konur.
    const px = clientX ?? rect.left + g.x(i);
    const py = clientY ?? rect.top + g.padTop + 10;
    fill(
      tooltip,
      h('div', { class: 'tt-time' }, this.timeLabel.format(new Date(this.data.times[i]))),
      this.data.series.map((s) =>
        h('div', { class: 'tt-row' }, h('i', { class: `key ${s.key}` }), h('strong', null, s.values[i] == null ? '—' : this.format(s.values[i])), h('span', { class: 'tt-name' }, s.name)),
      ),
      (this.data.marks ?? []).filter((m) => m.i === i).flatMap((m) => [...m.items.slice(0, 4), ...(m.items.length > 4 ? [{ level: 'info', title: `+${m.items.length - 4}` }] : [])].map((e) => h('div', { class: `tt-event ${e.level}` }, e.title))),
    );
    tooltip.hidden = false;
    const tw = tooltip.offsetWidth;
    const left = px + 14 + tw > window.innerWidth - 8 ? px - 14 - tw : px + 14;
    tooltip.style.left = `${Math.max(8, left)}px`;
    tooltip.style.top = `${Math.max(8, py - 12)}px`;
  }
}

const loadChart = new LineChart($('load-chart'), { max: 100, format: pctAxis });
const netChart = new LineChart($('net-chart'), { format: fmtRate });
const netSpark = new LineChart(document.querySelector('#kpi-net [data-spark]'), { axes: false, interactive: false });
const gpuChart = new LineChart($('gpu-chart'), { max: 100, format: pctAxis });
const ioChart = new LineChart($('io-chart'), { format: fmtRate });
const tempChart = new LineChart($('temp-chart'), { format: (v) => `${num0.format(v)} °C` });
class BarChart {
  constructor(canvas, { format = String, onSelect = null } = {}) {
    Object.assign(this, { canvas, format, onSelect, data: null, hover: null, selected: null });
    canvas.addEventListener('pointermove', (e) => this.pointer(e));
    canvas.addEventListener('pointerleave', () => this.leave());
    canvas.addEventListener('blur', () => this.leave());
    canvas.addEventListener('click', (e) => {
      const i = this.indexAt(e);
      if (i != null) this.select(i);
    });
    canvas.addEventListener('keydown', (e) => {
      if (!this.count()) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        this.select(Math.max(0, Math.min(this.count() - 1, (this.selected ?? this.count() - 1) + (e.key === 'ArrowLeft' ? -1 : 1))));
        this.hover = this.selected;
        this.draw();
        this.tip();
      }
    });
  }

  count() {
    return this.data?.labels.length ?? 0;
  }

  set(data, selected = null) {
    this.data = data;
    this.selected = selected ?? (this.count() ? this.count() - 1 : null);
    this.draw();
  }

  select(i) {
    this.selected = i;
    this.draw();
    this.onSelect?.(i);
  }

  layout() {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const padTop = 16;
    const padBottom = 18;
    const n = Math.max(1, this.count());
    const slot = width / n;
    const sums = this.data ? this.data.labels.map((_, i) => Math.max(...this.data.series.map((s) => s.values[i] ?? 0))) : [0];
    const top = niceMax(Math.max(0, ...sums));
    const plot = height - padTop - padBottom;
    return { width, height, padTop, padBottom, slot, top, plot, y: (v) => padTop + plot - (Math.min(v, top) / top) * plot };
  }

  indexAt(event) {
    if (!this.count()) return null;
    const g = this.layout();
    const x = event.clientX - this.canvas.getBoundingClientRect().left;
    return Math.max(0, Math.min(this.count() - 1, Math.floor(x / g.slot)));
  }

  pointer(event) {
    const i = this.indexAt(event);
    if (i == null) return;
    this.hover = i;
    this.draw();
    this.tip(event.clientX, event.clientY);
  }

  leave() {
    if (this.hover == null) return;
    this.hover = null;
    tooltip.hidden = true;
    this.draw();
  }

  tip(clientX, clientY) {
    const i = this.hover;
    if (i == null) return;
    const rect = this.canvas.getBoundingClientRect();
    const g = this.layout();
    const px = clientX ?? rect.left + (i + 0.5) * g.slot;
    const py = clientY ?? rect.top + g.padTop + 10;
    fill(
      tooltip,
      h('div', { class: 'tt-time' }, this.data.titles[i]),
      this.data.series.map((s) => h('div', { class: 'tt-row' }, h('i', { class: `key ${s.key}` }), h('strong', null, this.format(s.values[i] ?? 0)), h('span', { class: 'tt-name' }, s.name))),
    );
    tooltip.hidden = false;
    const tw = tooltip.offsetWidth;
    const left = px + 14 + tw > window.innerWidth - 8 ? px - 14 - tw : px + 14;
    tooltip.style.left = `${Math.max(8, left)}px`;
    tooltip.style.top = `${Math.max(8, py - 12)}px`;
  }

  draw() {
    const { canvas } = this;
    if (!this.data) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const g = this.layout();
    ctx.strokeStyle = cssVar('--grid');
    ctx.lineWidth = 1;
    ctx.fillStyle = cssVar('--axis');
    ctx.font = `11px ${cssVar('--sans')}`;
    ctx.textBaseline = 'bottom';
    for (const f of [0, 0.5, 1]) {
      const yy = Math.round(g.padTop + g.plot * f) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(width, yy);
      ctx.stroke();
      if (f < 1) ctx.fillText(this.format(g.top * (1 - f)), 2, yy - 2);
    }
    const n = this.count();
    const groups = this.data.series.length;
    const inner = Math.max(2, g.slot * 0.72);
    const gap = 2;
    const barW = Math.max(1, (inner - gap * (groups - 1)) / groups);
    const base = g.padTop + g.plot;
    const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(width / 52))));
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    for (let i = 0; i < n; i++) {
      const x0 = i * g.slot + (g.slot - inner) / 2;
      if (i === this.selected || i === this.hover) {
        ctx.fillStyle = withAlpha(cssVar('--axis'), i === this.selected ? 0.16 : 0.08);
        ctx.fillRect(i * g.slot, g.padTop, g.slot, g.plot);
      }
      this.data.series.forEach((s, k) => {
        const v = s.values[i] ?? 0;
        if (!(v > 0)) return;
        const x = x0 + k * (barW + gap);
        const y = Math.min(base - 1, g.y(v));
        const r = Math.min(4, barW / 2, base - y);
        ctx.fillStyle = cssVar(s.color);
        ctx.beginPath();
        ctx.moveTo(x, base);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.lineTo(x + barW - r, y);
        ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
        ctx.lineTo(x + barW, base);
        ctx.closePath();
        ctx.fill();
      });
      if ((n - 1 - i) % every === 0) {
        ctx.fillStyle = cssVar('--axis');
        ctx.fillText(this.data.labels[i], i * g.slot + g.slot / 2, base + 4);
      }
    }
    ctx.textAlign = 'left';
  }
}

const allCharts = [loadChart, netChart, netSpark, gpuChart, ioChart, tempChart];
const redrawCharts = () => allCharts.forEach((c) => c.draw());

// ---------- Özet kutucukları ----------

function setKpi(id, { value, sub, detail, percent, warn = 85, crit = 95, label }) {
  const card = $(id);
  card.querySelector('[data-value]').textContent = value;
  const subEl = card.querySelector('[data-sub]');
  subEl.textContent = sub || '\u00a0';
  subEl.title = detail ?? sub ?? '';
  if (label) card.querySelector('[data-label]').textContent = label;
  const ring = card.querySelector('[data-ring]');
  const lvl = level(percent, warn, crit);
  const circumference = 2 * Math.PI * Number(ring.getAttribute('r'));
  const share = Math.min(100, Math.max(0, percent ?? 0)) / 100;
  ring.setAttribute('stroke-dasharray', `${(share * circumference).toFixed(2)} ${circumference.toFixed(2)}`);
  ring.setAttribute('class', `ring-fill ${lvl}`);
  const pill = card.querySelector('[data-status]');
  pill.hidden = !lvl;
  if (lvl) {
    pill.className = `status-pill ${lvl}`;
    fill(pill, icon(lvl === 'crit' ? 'crit' : 'warn'), t(lvl === 'crit' ? 'level.crit' : 'level.warn'));
  }
}

function renderHost(sys, cpuCount) {
  const host = sys?.host;
  if (!host) return;
  $('hostname').textContent = host.hostname;
  $('host-os').textContent = host.os;
  $('side-uptime').textContent = t('host.uptime', { d: fmtDuration(host.uptime) });
  hostName = host.hostname;
  updateTitle();
  fill(
    $('host-meta'),
    h('span', null, icon('server'), host.os),
    h('span', null, icon('kernel'), t('host.kernel', { kernel: host.kernel, arch: host.arch })),
    h('span', null, icon('clock'), t('host.uptime', { d: fmtDuration(host.uptime) })),
    cpuCount ? h('span', null, icon('chip'), t('host.cpuCores', { n: cpuCount })) : null,
    sys.memory ? h('span', null, icon('memory'), t('host.memory', { size: fmtBytes(sys.memory.total) })) : null,
  );
}

function renderSystemKpis(sys, sensors) {
  if (sys.error) {
    for (const id of ['kpi-cpu', 'kpi-mem', 'kpi-disk']) setKpi(id, { value: '—', sub: sys.error, percent: null });
    return;
  }
  const { cpu, memory: m, disks } = sys;
  setKpi('kpi-cpu', {
    value: fmtPct(cpu.usage),
    sub: `${t('kpi.load', { n: num2.format(cpu.load[0]) })}${sensors?.cpu?.package != null ? ` · ${num0.format(sensors.cpu.package)} °C` : ''}`,
    detail: t('kpi.loadDetail', { v: cpu.load.map((v) => num2.format(v)).join(' / ') }),
    percent: cpu.usage,
    warn: TH.cpu[0],
    crit: TH.cpu[1],
  });
  setKpi('kpi-mem', { value: fmtPct(m.percent), sub: `${fmtBytes(m.used)} / ${fmtBytes(m.total)}`, percent: m.percent, warn: TH.memory[0], crit: TH.memory[1] });

  const usable = disks.filter((d) => !d.error);
  const fullest = usable.reduce((a, d) => (a == null || d.percent > a.percent ? d : a), null);
  if (fullest) {
    setKpi('kpi-disk', {
      value: fmtPct(fullest.percent),
      sub: t('disk.free', { size: fmtBytes(fullest.available) }),
      detail: `${usable.length > 1 ? t('kpi.fullestDisk') : ''}${fullest.mount} · ${fmtBytes(fullest.used)} / ${fmtBytes(fullest.total)}`,
      percent: fullest.percent,
      warn: TH.disk[0],
      crit: TH.disk[1],
      label: t('kpi.disk', { name: fullest.mount === '/' ? '/' : fullest.mount.split('/').pop() }),
    });
  } else {
    setKpi('kpi-disk', { value: '—', sub: t('kpi.noDisk'), percent: null });
  }
}

function renderNetKpi(net, history, capacity) {
  const card = $('kpi-net');
  if (net.error) {
    card.querySelector('[data-rx]').textContent = '—';
    card.querySelector('[data-tx]').textContent = '—';
    card.querySelector('[data-sub]').textContent = net.error;
    return;
  }
  const sum = (key) => net.interfaces.reduce((s, i) => s + (i[key] ?? 0), 0);
  card.querySelector('[data-rx]').textContent = `↓ ${fmtRate(sum('rxRate'))}`;
  card.querySelector('[data-tx]').textContent = `↑ ${fmtRate(sum('txRate'))}`;
  card.querySelector('[data-sub]').textContent = t('kpi.ifaces', { n: net.interfaces.length });
  const total = (p, k) => (p.net ? Object.values(p.net).reduce((s, v) => s + (v[k] ?? 0), 0) : null);
  netSpark.set({
    times: history.map((p) => p.t),
    capacity,
    series: [
      { values: history.map((p) => total(p, 0)), color: '--series-1', fill: true },
      { values: history.map((p) => total(p, 1)), color: '--series-2' },
    ],
  });
}

// ---------- Kartlar ----------

function renderLoad(sys, history, capacity) {
  if (sys.error) return;
  const { cpu } = sys;
  $('load-meta').textContent = t('cpu.cores', { n: cpu.count });
  loadChart.set({
    times: history.map((p) => p.t),
    capacity,
    series: [
      { name: t('cpu.label'), key: 's1', color: '--series-1', fill: true, values: history.map((p) => p.cpu) },
      { name: t('mem.label'), key: 's2', color: '--series-2', values: history.map((p) => p.mem) },
    ],
  });

  fill(
    $('cores'),
    cpu.cores.map((v, i) => {
      const bar = h('span');
      bar.style.height = `${Math.max(2, v ?? 0)}%`;
      return h('div', { class: `core ${level(v, 80, 95)}`, title: t('cpu.coreTitle', { i, p: fmtPct(v) }) }, bar);
    }),
  );
  const busiest = cpu.cores.length ? Math.max(...cpu.cores.map((v) => v ?? 0)) : null;
  $('cores-label').textContent = cpu.cores.length ? t('cpu.coresLabel', { p: fmtPct(busiest) }) : t('cpu.coresWaiting');
  $('cpu-model').textContent = sys.host.cpuModel ?? '';
}

function renderDisks(sys) {
  const body = $('disk-body');
  if (sys.error) return fill(body, errorBox(sys.error));
  const disks = sys.disks;
  $('disk-meta').textContent = disks.length ? t('fs.count', { n: disks.length }) : '';
  if (!disks.length) return fill(body, placeholder(t('disk.none')));
  const counted = disks.filter((d) => !d.error && Number.isFinite(d.total));
  const sum = (key) => counted.reduce((n, d) => n + (d[key] ?? 0), 0);
  const totalUsed = sum('used');
  const totalFree = sum('available');
  const totalPercent = totalUsed + totalFree > 0 ? (totalUsed / (totalUsed + totalFree)) * 100 : null;
  const totalRow =
    counted.length > 1
      ? h(
          'li',
          { class: 'disk-total' },
          h(
            'div',
            { class: 'row-head' },
            h('span', { class: 'row-title' }, h('span', null, t('disk.total')), h('span', { class: 'tag' }, t('fs.count', { n: counted.length }))),
            h('span', { class: 'row-value' }, fmtPct(totalPercent)),
          ),
          meter(totalPercent, ...TH.disk),
          h('div', { class: 'row-foot' }, t('disk.usage', { used: fmtBytes(totalUsed), total: fmtBytes(sum('total')), free: fmtBytes(totalFree) })),
        )
      : null;
  fill(
    body,
    h(
      'ul',
      { class: 'list' },
      totalRow,
      disks.map((d) =>
        h(
          'li',
          null,
          h(
            'div',
            { class: 'row-head' },
            h('span', { class: 'row-title' }, h('span', { class: 'mono', title: d.source }, d.mount), h('span', { class: 'tag' }, d.fstype), d.readOnly ? h('span', { class: 'tag' }, t('disk.readOnly')) : null),
            d.error ? tag('crit', 'crit', d.error) : h('span', { class: 'row-value' }, fmtPct(d.percent)),
          ),
          d.error ? null : meter(d.percent, ...TH.disk),
          d.error
            ? null
            : h(
                'div',
                { class: 'row-foot' },
                t('disk.usage', { used: fmtBytes(d.used), total: fmtBytes(d.total), free: fmtBytes(d.available) }),
                d.inodesPercent >= 80 ? t('disk.inodes', { p: fmtPct(d.inodesPercent) }) : null,
                d.alsoMounted.length ? t('disk.alsoMounted', { list: d.alsoMounted.join(', ') }) : null,
              ),
        ),
      ),
    ),
  );
}

const IF_STATES = {
  up: ['ok', 'ok', 'iface.up'],
  down: ['crit', 'crit', 'iface.down'],
  dormant: ['warn', 'warn', 'iface.dormant'],
  lowerlayerdown: ['crit', 'crit', 'iface.noCable'],
};

// Sekme düğmelerini yalnızca liste değişince yeniden kurar; böylece her güncellemede
// odak ve tıklama kaybolmaz. items: [{ id, label, title }]
function renderTabs(container, items, selectedId, onSelect) {
  const signature = items.map((i) => `${i.id}\u0000${i.label}`).join('\u0001');
  if (container.dataset.signature !== signature) {
    container.dataset.signature = signature;
    fill(
      container,
      items.map((item) => {
        const button = h('button', { type: 'button', 'data-id': item.id, title: item.title }, item.label);
        button.addEventListener('click', () => onSelect(item.id));
        return button;
      }),
    );
  }
  for (const button of container.children) button.setAttribute('aria-pressed', String(button.dataset.id === selectedId));
  container.hidden = items.length < 2;
}

let selectedIface = null;

function renderNetwork(net, history, capacity) {
  const body = $('net-body');
  const tabs = $('iface-tabs');
  if (net.error) {
    renderTabs(tabs, [], null, () => {});
    return fill(body, errorBox(net.error));
  }
  const ifaces = net.interfaces;
  if (!ifaces.length) {
    renderTabs(tabs, [], null, () => {});
    return fill(body, placeholder(t('net.none')));
  }
  if (!ifaces.some((i) => i.name === selectedIface)) {
    // Varsayılan: en çok trafik gören arayüz
    selectedIface = [...ifaces].sort((a, b) => b.rxTotal + b.txTotal - (a.rxTotal + a.txTotal))[0].name;
  }

  renderTabs(
    tabs,
    ifaces.map((i) => ({ id: i.name, label: i.name })),
    selectedIface,
    (id) => {
      selectedIface = id;
      if (lastData) render(lastData);
    },
  );

  netChart.set({
    times: history.map((p) => p.t),
    capacity,
    series: [
      { name: t('net.rx'), key: 's1', color: '--series-1', fill: true, values: history.map((p) => p.net?.[selectedIface]?.[0] ?? null) },
      { name: t('net.tx'), key: 's2', color: '--series-2', values: history.map((p) => p.net?.[selectedIface]?.[1] ?? null) },
    ],
  });
  $('net-chart').setAttribute('aria-label', t('net.chartLabel', { name: selectedIface }));

  fill(
    body,
    ifaces.map((i) => {
      const idle = i.kind && i.kind !== 'virtual' && i.state === 'down' && !i.addresses.length;
      const [cls, iconName, labelKey] = idle ? ['', 'off', 'iface.notConnected'] : (IF_STATES[i.state] ?? ['', 'off', 'iface.unknown']);
      const kindLabel = i.kind === 'wifi' ? t('iface.wifi') : i.kind === 'ethernet' ? t('iface.ethernet') : null;
      return h(
        'div',
        { class: 'iface' },
        h('div', { class: 'iface-top' }, h('span', null, i.name, kindLabel ? h('span', { class: 'muted small' }, ` · ${kindLabel}`) : null), tag(cls, iconName, t(labelKey))),
        i.wifi?.signal != null ? h('div', { class: 'muted small' }, t('iface.signal', { dbm: i.wifi.signal, q: i.wifi.quality ?? '—' })) : null,
        h('div', { class: 'iface-rates' }, h('span', null, h('i', { class: 'key s1' }), `↓ ${fmtRate(i.rxRate)}`), h('span', null, h('i', { class: 'key s2' }), `↑ ${fmtRate(i.txRate)}`)),
        i.addresses.length ? h('div', { class: 'addr mono' }, i.addresses.map((a) => h('div', null, a))) : null,
        h(
          'div',
          { class: 'row-foot' },
          t('net.totals', { rx: fmtBytes(i.rxTotal), tx: fmtBytes(i.txTotal) }),
          i.errors ? t('net.errors', { n: num0.format(i.errors) }) : null,
          i.drops ? t('net.drops', { n: num0.format(i.drops) }) : null,
        ),
      );
    }),
  );
}

const EXPOSURE = {
  all: ['info', 'globe', 'ports.all'],
  specific: ['info', 'target', 'ports.specific'],
  local: ['', 'lock', 'ports.local'],
};

function renderPorts(net) {
  const body = $('ports-body');
  if (net.error) return fill(body, errorBox(net.error));
  const ports = net.ports;
  const open = ports.filter((p) => p.exposure !== 'local').length;
  $('ports-meta').textContent = ports.length ? t('ports.summary', { n: ports.length, open }) : '';
  if (!ports.length) return fill(body, placeholder(t('ports.none')));
  fill(
    body,
    table(
      [[t('ports.port')], [t('ports.address')], [t('ports.access'), 'r']],
      ports.map((p) => {
        const [cls, iconName, labelKey] = EXPOSURE[p.exposure];
        return h(
          'tr',
          null,
          h('td', { class: 'nowrap' }, h('strong', { class: 'num' }, p.port), ' ', h('span', { class: 'muted small' }, `${p.proto.toUpperCase()}${WELL_KNOWN_PORTS[p.port] ? ` · ${WELL_KNOWN_PORTS[p.port]}` : ''}`)),
          h('td', { class: 'mono break' }, p.addresses.join(', ')),
          h('td', { class: 'r' }, tag(cls, iconName, t(labelKey))),
        );
      }),
    ),
  );
}

let procSort = 'cpu';

function renderProcesses(p) {
  const body = $('proc-body');
  if (p.error) {
    $('proc-meta').textContent = '';
    return fill(body, errorBox(p.error));
  }
  $('proc-meta').textContent = [t('proc.count', { n: num0.format(p.total) }), t('proc.threads', { n: num0.format(p.threads) }), p.zombie ? t('proc.zombies', { n: p.zombie }) : null]
    .filter(Boolean)
    .join(' · ');
  const list = procSort === 'cpu' ? p.byCpu : p.byMem;
  if (!list) return fill(body, placeholder(t('proc.waiting')));
  const cpuScale = Math.max(100, ...list.map((r) => r.cpu ?? 0));
  fill(
    body,
    table(
      [['PID'], [t('proc.user')], ['CPU', 'r'], [t('proc.memory'), 'r'], [t('proc.command')]],
      list.map((r) =>
        h(
          'tr',
          null,
          h('td', { class: 'mono' }, r.pid),
          h('td', null, h('span', { class: 'user-cell' }, h('span', { class: 'user-dot', 'aria-hidden': 'true' }, String(r.user).slice(0, 1)), r.user)),
          h('td', { class: 'r' }, h('span', { class: 'bar-cell' }, mini(((r.cpu ?? 0) / cpuScale) * 100), r.cpu == null ? '—' : fmtPct(r.cpu))),
          h('td', { class: 'r' }, h('span', { class: 'bar-cell' }, mini(r.memoryPercent), fmtBytes(r.memory))),
          h('td', { class: 'cmd', title: r.command }, r.command),
        ),
      ),
    ),
    h('p', { class: 'row-foot' }, t('proc.cpuNote')),
  );
}

function serviceState(s) {
  if (s.load === 'not-found') return ['off', 'off', t('svc.notFound')];
  if (s.active === 'active') return ['ok', 'ok', s.sub === 'running' ? t('state.running') : s.sub === 'exited' ? t('svc.exited') : s.sub];
  if (s.active === 'failed') return ['crit', 'crit', t('svc.failed')];
  if (s.active === 'activating') return ['warn', 'warn', t('svc.activating')];
  if (s.active === 'deactivating') return ['warn', 'warn', t('svc.deactivating')];
  if (s.active === 'reloading') return ['warn', 'warn', t('svc.reloading')];
  if (s.active === 'inactive') return ['off', 'off', t('state.stopped')];
  return ['off', 'off', s.active];
}

function renderServices(svc) {
  const body = $('svc-body');
  if (svc.error) return fill(body, errorBox(svc.error));
  const units = svc.units;
  if (!units.length) {
    $('svc-meta').textContent = '';
    return fill(body, placeholder(t('svc.none')));
  }
  const healthy = units.filter((u) => u.active === 'active').length;
  $('svc-meta').textContent = t('svc.running', { a: healthy, b: units.length });
  fill(
    body,
    h(
      'ul',
      { class: 'list' },
      units.map((u) => {
        const [cls, iconName, label] = serviceState(u);
        const details = [u.activeFor != null ? fmtDuration(u.activeFor) : null, u.memory != null ? fmtBytes(u.memory) : null].filter(Boolean);
        return h(
          'li',
          { class: 'svc' },
          h('span', { class: `svc-icon ${cls}` }, icon(iconName)),
          h('div', { class: 'svc-main' }, h('div', { class: 'svc-name' }, u.name), h('div', { class: 'svc-desc', title: u.description }, u.description || u.unit)),
          h(
            'div',
            { class: 'svc-side' },
            h('div', { class: 'svc-state' }, label),
            details.length ? h('div', { class: 'muted' }, details.join(' · ')) : null,
            u.restarts ? h('div', { class: 'muted' }, t('svc.restarts', { n: u.restarts })) : null,
          ),
        );
      }),
    ),
  );
}

function containerState(c) {
  if (c.state === 'running') return /unhealthy/.test(c.status) ? ['warn', 'warn', t('docker.unhealthy')] : ['ok', 'ok', t('state.running')];
  if (c.state === 'exited') {
    const code = Number(/Exited \((\d+)\)/.exec(c.status)?.[1] ?? 0);
    return code ? ['crit', 'crit', t('docker.exitCode', { code })] : ['', 'off', t('state.stopped')];
  }
  if (c.state === 'restarting') return ['warn', 'warn', t('docker.restarting')];
  if (c.state === 'paused') return ['warn', 'warn', t('docker.paused')];
  if (c.state === 'dead') return ['crit', 'crit', t('docker.dead')];
  return ['', 'off', c.state];
}

function renderDocker(docker) {
  const card = $('docker-card');
  card.hidden = Boolean(docker.disabled);
  if (docker.disabled) return;
  const body = $('docker-body');
  if (docker.error) {
    $('docker-meta').textContent = '';
    return fill(body, errorBox(docker.error));
  }
  $('docker-meta').textContent = t('docker.running', { a: docker.running, b: docker.total });
  if (!docker.containers.length) return fill(body, placeholder(t('docker.none')));
  fill(
    body,
    table(
      [[t('docker.name')], [t('docker.image')], [t('docker.state')], [t('docker.ports'), 'r']],
      docker.containers.map((c) => {
        const [cls, iconName, label] = containerState(c);
        return h(
          'tr',
          null,
          h('td', null, h('strong', null, c.name), h('div', { class: 'mono muted' }, c.id)),
          h('td', { class: 'mono' }, c.image),
          h('td', null, tag(cls, iconName, label), h('div', { class: 'muted small' }, c.status)),
          h('td', { class: 'r mono' }, c.ports.join(', ') || '—'),
        );
      }),
    ),
  );
}

// ---------- Depolama: disk etkinliği ve sağlık ----------

let selectedDisk = null;

const SMART_STATES = {
  ok: ['ok', 'ok', 'smart.ok'],
  warn: ['warn', 'warn', 'smart.warn'],
  crit: ['crit', 'crit', 'smart.crit'],
  unknown: ['', 'off', 'smart.unknown'],
};

// Diski kullanıcının tanıdığı adla gösterir: sistem diski ya da bağlandığı klasörün adı.
function diskLabel(d) {
  if (d.mounts.includes('/')) return t('disk.system');
  const mount = d.mounts.find((m) => /^\/(mnt|media|srv|data)\//.test(m)) ?? d.mounts[0];
  return mount ? mount.split('/').filter(Boolean).pop() : d.name;
}

// Disk boyutları üreticiler gibi ondalık birimle yazılır (1 TB = 10^12 bayt).
const fmtDiskSize = (bytes) => (bytes >= 1e12 ? `${num1.format(bytes / 1e12)} TB` : `${num0.format(bytes / 1e9)} GB`);

function fmtHours(hours) {
  if (hours == null) return '—';
  if (hours < 48) return t('dur.hours', { n: num0.format(hours) });
  if (hours < 24 * 365) return t('dur.days', { n: num0.format(hours / 24) });
  return t('dur.years', { n: num1.format(hours / 8766) });
}

const fmtAgo = (ts) => t('time.ago', { d: fmtDuration(Math.max(0, (Date.now() - ts) / 1000)) });
const metric = (label, value, title) => h('div', null, h('dt', null, label), h('dd', { title: title ?? value }, value));

const smartLevel = (sm) => (sm?.acknowledged ? sm.statusWithoutSectors ?? sm.status : sm?.status);
const diskAckPending = new Map();

function ackCounters(sm) {
  return Object.fromEntries(Object.entries(sm.counters ?? {}).filter(([, v]) => Number.isInteger(v) && v >= 0));
}

async function setDiskAck(d, on) {
  const sm = d.smart;
  const rest = (lastData?.diskAcks ?? []).filter((a) => a.serial !== sm.serial);
  const diskAcks = on ? [...rest, { serial: sm.serial, model: String(d.model ?? '').slice(0, 128), counters: ackCounters(sm), at: Date.now() }] : rest;
  diskAckPending.set(sm.serial, { on, at: Date.now(), failed: false });
  if (lastData) render(lastData);
  const res = await api('/api/system', { diskAcks });
  if (!res.ok) diskAckPending.set(sm.serial, { on, at: Date.now(), failed: true });
  if (lastData) render(lastData);
}

function diskAckRow(d) {
  const sm = d.smart;
  if (!sm?.serial || !sm.sectorReasons?.length) return null;
  const known = (lastData?.diskAcks ?? []).some((a) => a.serial === sm.serial);
  const pending = diskAckPending.get(sm.serial);
  if (pending && (pending.on === known || Date.now() - pending.at > 120_000)) {
    if (pending.on === known || !pending.failed) diskAckPending.delete(sm.serial);
  }
  const p = diskAckPending.get(sm.serial);
  if (p) return h('div', { class: 'ack-row' }, h('span', { class: 'muted small' }, p.failed ? t('set.saveFailed') : t('set.applying')));
  if (sm.acknowledged) {
    return h('div', { class: 'ack-row' }, h('span', { class: 'muted small' }, t('disk.ack.on', { date: fmtWhen(sm.ackedAt) })), button(t('disk.ack.undo'), null, () => setDiskAck(d, false)));
  }
  return h('div', { class: 'ack-row' }, h('span', { class: 'muted small' }, known ? t('disk.ack.grew') : t('disk.ack.hint')), button(t('disk.ack.set'), null, () => setDiskAck(d, true)));
}

function physTile(d) {
  const sm = d.smart;
  const status = smartLevel(sm);
  const [cls, iconName, labelKey] = sm ? SMART_STATES[status] ?? SMART_STATES.unknown : ['', 'off', 'smart.none'];
  const problem = sm && (status === 'warn' || status === 'crit');
  return h(
    'div',
    { class: `phys ${problem ? status : ''}` },
    h(
      'div',
      { class: 'phys-head' },
      h('div', { class: 'phys-title' }, h('strong', null, diskLabel(d)), h('span', { title: d.model }, `${sm?.model && !sm.model.startsWith(d.model) ? `${d.model} (${sm.model})` : d.model} · ${fmtDiskSize(d.size)} · /dev/${d.name}`)),
      h('div', { class: 'phys-tags' }, h('span', { class: 'tag' }, d.type), sm?.standby ? tag('', 'off', t('disk.standby')) : null, sm?.acknowledged ? tag('', 'ok', t('disk.ack.tag')) : null, tag(cls, iconName, t(labelKey))),
    ),
    d.mounts.length ? h('div', { class: 'mono muted' }, d.mounts.join('  ')) : h('div', { class: 'muted small' }, t('disk.notMounted')),
    h(
      'dl',
      { class: 'metrics' },
      metric(t('io.read'), fmtRate(d.readRate)),
      metric(t('io.write'), fmtRate(d.writeRate)),
      metric(t('disk.busy'), fmtPct(d.busy)),
      metric(t('temp.label'), sm?.temperature != null ? `${num0.format(sm.temperature)} °C` : '—'),
      metric(t('disk.powerOn'), fmtHours(sm?.powerOnHours), sm?.powerOnHours != null ? t('dur.hoursLong', { n: num0.format(sm.powerOnHours) }) : undefined),
      metric(t('disk.wear'), sm?.wearPercent != null ? fmtPct(sm.wearPercent) : '—'),
    ),
    sm?.reasons?.length ? h('ul', { class: `reasons${sm.acknowledged ? ' acked' : ''}` }, sm.reasons.map((r) => h('li', null, r))) : null,
    diskAckRow(d),
    sm && (sm.writtenBytes != null || sm.powerCycles != null)
      ? h(
          'div',
          { class: 'row-foot' },
          [sm.writtenBytes != null ? t('disk.written', { size: fmtBytes(sm.writtenBytes) }) : null, sm.powerCycles != null ? t('disk.powerCycles', { n: num0.format(sm.powerCycles) }) : null]
            .filter(Boolean)
            .join(' · '),
        )
      : null,
  );
}

const ALL_DISKS = '__all__';

// Seçili diskin (ya da "Tümü" seçiliyse bütün disklerin toplam) okuma [0] veya yazma [1] hızı.
function diskIo(point, i) {
  if (selectedDisk !== ALL_DISKS) return point.io?.[selectedDisk]?.[i] ?? null;
  const values = Object.values(point.io ?? {}).map((v) => v[i]).filter((v) => v != null);
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}

function renderStorage(st, history, capacity) {
  const body = $('phys-body');
  if (st.error) {
    $('phys-meta').textContent = '';
    return fill(body, errorBox(st.error));
  }
  const devices = st.devices;
  // Varsayılan "Tümü": bütün disklerin toplam okuma/yazma hızı.
  if (selectedDisk !== ALL_DISKS && !devices.some((d) => d.name === selectedDisk)) selectedDisk = ALL_DISKS;
  renderTabs(
    $('io-tabs'),
    [{ id: ALL_DISKS, label: t('io.all'), title: t('io.allTitle') }, ...devices.map((d) => ({ id: d.name, label: diskLabel(d), title: `${d.model} (/dev/${d.name})` }))],
    selectedDisk,
    (id) => {
      selectedDisk = id;
      if (lastData) render(lastData);
    },
  );
  ioChart.set({
    times: history.map((p) => p.t),
    capacity,
    series: [
      { name: t('io.read'), key: 's1', color: '--series-1', fill: true, values: history.map((p) => diskIo(p, 0)) },
      { name: t('io.write'), key: 's2', color: '--series-2', values: history.map((p) => diskIo(p, 1)) },
    ],
  });
  const sum = (key) => devices.reduce((s, d) => s + (d[key] ?? 0), 0);
  $('io-meta').textContent = t('io.meta', { r: fmtRate(sum('readRate')), w: fmtRate(sum('writeRate')) });

  const smart = st.smart;
  $('phys-meta').textContent = [t('disk.count', { n: devices.length }), smart.available ? t('disk.smartRead', { ago: fmtAgo(smart.updated) }) : null].filter(Boolean).join(' · ');
  const notice = smart.available
    ? null
    : h(
        'p',
        { class: 'notice' },
        icon('error'),
        h('span', null, t('smart.missing.before'), h('code', null, 'smartmontools'), t('smart.missing.after')),
      );
  // Sorunlu diskler başa alınır.
  const rank = { crit: 0, warn: 1 };
  const sorted = [...devices].sort((a, b) => (rank[smartLevel(a.smart)] ?? 2) - (rank[smartLevel(b.smart)] ?? 2));
  fill(body, notice, h('div', { class: 'phys-grid' }, sorted.map(physTile)));
}

// ---------- Sıcaklık ve fanlar ----------

function tempLevel(sensor) {
  const crit = sensor.crit ?? TH.temperature[1];
  const high = sensor.high ?? Math.min(crit - 5, TH.temperature[0]);
  return sensor.value >= crit ? 'crit' : sensor.value >= high ? 'warn' : '';
}

function tempRow(sensor) {
  const crit = sensor.crit ?? TH.temperature[1];
  const high = sensor.high ?? Math.min(crit - 5, TH.temperature[0]);
  const lvl = tempLevel(sensor);
  return statRow(
    h('span', null, sensor.label, lvl ? ' ' : null, lvl ? tag(lvl, lvl === 'crit' ? 'crit' : 'warn', t(lvl === 'crit' ? 'level.crit' : 'level.warn')) : null),
    `${num1.format(sensor.value)} °C`,
    meter((sensor.value / crit) * 100, (high / crit) * 100, 100),
  );
}

const fanRow = (f) => statRow(f.label, t('fan.rpm', { n: num0.format(f.rpm) }), f.max ? meter((f.rpm / f.max) * 100, 101, 101) : null);

// SATA disklerin sıcaklığı hwmon'da değil SMART'ta olduğu için ayrı bir grup olarak eklenir.
function smartTempGroup(storage) {
  const temps = (storage?.devices ?? [])
    .filter((d) => d.type !== 'NVMe SSD' && d.smart?.temperature != null)
    .map((d) => ({ label: diskLabel(d), value: d.smart.temperature, high: d.type === 'HDD' ? 50 : 60, crit: d.type === 'HDD' ? 60 : 70 }));
  return temps.length ? { name: t('temp.sataGroup'), kind: 'disk', temps, fans: [] } : null;
}

function renderSensors(sensors, history, capacity, storage) {
  if (sensors.error) {
    fill($('sensor-body'), errorBox(sensors.error));
    fill($('fan-body'), errorBox(sensors.error));
    return;
  }
  const cpu = sensors.cpu;
  $('temp-meta').textContent = cpu ? t('temp.meta', { cpu: num0.format(cpu.package), high: num0.format(cpu.high) }) : '';
  tempChart.set({
    times: history.map((p) => p.t),
    capacity,
    series: [
      { name: t('temp.cpuPackage'), key: 's1', color: '--series-1', fill: true, values: history.map((p) => p.temp?.[0] ?? null) },
      { name: t('temp.hottestDisk'), key: 's2', color: '--series-2', values: history.map((p) => p.temp?.[1] ?? null) },
    ],
  });

  const fans = sensors.groups.flatMap((g) => g.fans);
  $('fan-meta').textContent = fans.length ? t('fan.count', { n: fans.length }) : '';
  fill($('fan-body'), fans.length ? h('ul', { class: 'list' }, fans.map(fanRow)) : placeholder(t('fan.none')));

  const groups = [...sensors.groups, smartTempGroup(storage)].filter((g) => g?.temps.length);
  $('sensor-meta').textContent = t('sensor.count', { n: groups.reduce((sum, g) => sum + g.temps.length, 0) });
  fill(
    $('sensor-body'),
    groups.length
      ? groups.map((g) => h('div', { class: 'sensor-group' }, h('h3', null, g.name), h('ul', { class: 'list' }, g.temps.map(tempRow))))
      : placeholder(t('temp.none')),
  );
}

// ---------- Genel bakış: dikkat gerektirenler ----------

const alertDisk = (name) => (name === '/' ? t('disk.system') : name);

function alertView(a) {
  const p = a.params ?? {};
  switch (a.kind) {
    case 'smart':
      return { title: t(a.level === 'crit' ? 'alert.diskCrit' : 'alert.diskWarn', { disk: alertDisk(p.disk) }), detail: [p.model, ...(p.reasons ?? [])].filter(Boolean).join(' · '), href: '#/depolama' };
    case 'service':
      return { title: t('alert.svcFailed', { name: p.name }), detail: p.detail ?? '', href: '#/servisler' };
    case 'disk':
      return { title: t('alert.diskFull', { mount: p.mount, p: fmtPct(p.percent) }), detail: p.available == null ? '' : t('alert.diskSpace', { size: fmtBytes(p.available) }), href: '#/depolama' };
    case 'temp':
      return { title: `${p.name}: ${num0.format(p.value)} °C`, detail: t('alert.tempHigh', { label: p.label }), href: '#/donanim' };
    case 'gputemp':
      return { title: `${p.name}: ${num0.format(p.value)} °C`, detail: t('alert.gpuTemp'), href: '#/ekran-karti' };
    case 'sectors':
      return { title: t('alert.diskSectors', { disk: p.disk }), detail: (p.increases ?? []).map((x) => `${t(`dh.c.${x.counter}`)} ${x.from} → ${x.to}`).join(', '), href: '#/depolama' };
    case 'uptime':
      return { title: t('alert.uptimeDown', { name: p.name }), detail: a.since ? t('alert.uptimeSince', { ago: fmtAgo(a.since) }) : '', href: '#/izleme' };
    case 'backupFailed':
      return { title: t('alert.backupFailed'), detail: backupErrorText(p.error), href: '#/yedekler' };
    case 'backupStale':
      return { title: t('alert.backupStale'), detail: t('alert.backupLast', { ago: fmtAgo(p.lastOk) }), href: '#/yedekler' };
    case 'pressure':
      return { title: t(`ev.psi.${p.resource}`), detail: t('ev.psiDetail', { p: fmtPct(p.value) }), href: '#/surecler' };
    default:
      return { title: a.kind, detail: '', href: '#/genel' };
  }
}

function renderAlerts() {
  const items = (lastData?.alerts ?? []).map((a) => ({ level: a.level, ...alertView(a) }));
  const box = $('alerts');
  box.hidden = !items.length;
  fill(
    box,
    items.map((it) =>
      h(
        'a',
        { class: `alert-row ${it.level}`, href: it.href },
        icon(it.level === 'crit' ? 'crit' : 'warn'),
        h('div', { class: 'alert-text' }, h('strong', null, it.title), h('span', { title: it.detail }, it.detail)),
        h('span', { class: 'alert-go' }, t('common.details')),
      ),
    ),
  );
}

const PRESSURE = [
  ['cpu', 'cpu.label'],
  ['memory', 'mem.label'],
  ['io', 'kpi.diskPlain'],
];

function renderPressure(p) {
  const body = $('pressure-body');
  if (p.error) return fill(body, errorBox(p.error));
  if (!p.supported) return fill(body, placeholder(t('psi.unsupported')));
  const v = p.verdict;
  fill(
    body,
    h(
      'div',
      { class: `psi-verdict ${v?.level ?? 'ok'}` },
      icon(v ? (v.level === 'crit' ? 'crit' : 'warn') : 'ok'),
      h('div', null, h('strong', null, t(v ? `psi.v.${v.resource}` : 'psi.v.none')), h('span', null, t(v ? `psi.d.${v.resource}` : 'psi.d.none'))),
    ),
    h(
      'ul',
      { class: 'list' },
      PRESSURE.filter(([key]) => p.resources[key]).map(([key, label]) => {
        const [m0, m1, m5] = p.resources[key].some;
        return h(
          'li',
          null,
          h('div', { class: 'row-head' }, h('span', { class: 'row-title' }, t(label)), h('span', { class: 'row-value' }, fmtPct(m0))),
          meter(m0, ...p.levels[key]),
          h('div', { class: 'row-foot' }, t('psi.avg', { m1: fmtPct(m1), m5: fmtPct(m5) })),
        );
      }),
    ),
    h('p', { class: 'muted small psi-note' }, t('psi.note')),
  );
}

let selectedGpu = null;

function statRow(label, value, meterEl) {
  return h('li', null, h('div', { class: 'row-head' }, h('span', { class: 'row-title' }, label), h('span', { class: 'row-value' }, value)), meterEl);
}

// Sekme etiketleri: tek kartta üretici adı, aynı üreticiden birden fazla kart varsa sıra numarası.
function gpuLabels(gpus) {
  const counts = {};
  for (const g of gpus) counts[g.vendor] = (counts[g.vendor] ?? 0) + 1;
  const seen = {};
  return gpus.map((g) => {
    seen[g.vendor] = (seen[g.vendor] ?? 0) + 1;
    return counts[g.vendor] > 1 ? `${g.vendor} ${seen[g.vendor]}` : g.vendor;
  });
}

function gpuStats(g) {
  if (g.state === 'suspended') {
    return h('p', { class: 'muted small' }, t('gpu.suspended'));
  }
  const tempLevel = level(g.temperature, ...TH.temperature);
  let memoryRow = null;
  if (g.memoryTotal != null) {
    memoryRow = statRow('VRAM', g.memoryUsed == null ? '—' : `${fmtBytes(g.memoryUsed)} / ${fmtBytes(g.memoryTotal)}`, meter(g.memoryPercent));
  } else if (g.sharedMemory) {
    memoryRow = statRow(t('gpu.memory'), t('gpu.shared'));
  }
  return [
    h(
      'ul',
      { class: 'list' },
      memoryRow,
      g.temperature != null
        ? statRow(
            h('span', null, t('gpu.temp'), tempLevel ? ' ' : null, tempLevel ? tag(tempLevel, tempLevel === 'crit' ? 'crit' : 'warn', t(tempLevel === 'crit' ? 'level.crit' : 'level.warn')) : null),
            `${num0.format(g.temperature)} °C`,
            meter(g.temperature, ...TH.temperature),
          )
        : null,
      g.powerDraw != null
        ? statRow(t('gpu.power'), g.powerLimit ? `${num1.format(g.powerDraw)} / ${num0.format(g.powerLimit)} W` : `${num1.format(g.powerDraw)} W`, g.powerLimit ? meter((g.powerDraw / g.powerLimit) * 100, 101, 101) : null)
        : null,
    ),
    h(
      'div',
      { class: 'gpu-facts' },
      g.fan != null ? h('span', null, t('gpu.fan', { v: fmtPct(g.fan) })) : g.fanRpm != null ? h('span', null, `Fan ${num0.format(g.fanRpm)} RPM`) : null,
      g.clock != null || g.clockMax != null ? h('span', null, t('gpu.clock', { cur: g.clock == null ? '—' : num0.format(g.clock), max: g.clockMax ? ` / ${num0.format(g.clockMax)}` : '' })) : null,
      g.memoryUtilization != null ? h('span', null, t('gpu.memBus', { p: fmtPct(g.memoryUtilization) })) : null,
    ),
  ];
}

function gpuProcesses(g) {
  if (g.processes == null) {
    return [h('h3', null, t('gpu.procs')), h('p', { class: 'muted small' }, t('gpu.procsNvidiaOnly'))];
  }
  return [
    h('h3', null, t('gpu.procs')),
    g.processes.length
      ? table(
          [['PID'], [t('gpu.process')], ['VRAM', 'r']],
          g.processes.map((p) =>
            h(
              'tr',
              null,
              h('td', { class: 'mono' }, p.pid),
              h('td', { class: 'cmd', title: p.command }, p.command),
              h('td', { class: 'r' }, h('span', { class: 'bar-cell' }, mini(g.memoryTotal ? (p.memory / g.memoryTotal) * 100 : 0), fmtBytes(p.memory))),
            ),
          ),
        )
      : h('p', { class: 'muted small' }, t('gpu.noProcs')),
  ];
}

function renderGpu(gpu, history, capacity) {
  const card = $('gpu-card');
  const gpus = gpu.gpus ?? [];
  // Kapalıysa ya da sistemde desteklenen kart yoksa kart hiç gösterilmez.
  card.hidden = Boolean(gpu.disabled) || (!gpu.error && !gpus.length);
  $('nav-gpu').hidden = card.hidden;
  if (card.hidden) {
    if (currentRoute() === 'ekran-karti') window.location.replace('#/genel');
    return;
  }
  const body = $('gpu-body');
  const tabs = $('gpu-tabs');
  if (gpu.error) {
    $('gpu-meta').textContent = '';
    renderTabs(tabs, [], null, () => {});
    fill($('gpu-procs'));
    return fill(body, errorBox(gpu.error));
  }
  if (!gpus.some((g) => g.id === selectedGpu)) selectedGpu = gpus[0].id;
  const g = gpus.find((x) => x.id === selectedGpu);
  const labels = gpuLabels(gpus);

  const driver = g.driverVersion ? t('gpu.driverVersion', { v: g.driverVersion }) : t('gpu.driverName', { name: g.driver });
  $('gpu-meta').textContent = gpus.length > 1 ? t('gpu.count', { n: gpus.length, driver }) : driver;
  renderTabs(
    tabs,
    gpus.map((x, i) => ({ id: x.id, label: labels[i], title: x.name })),
    selectedGpu,
    (id) => {
      selectedGpu = id;
      if (lastData) render(lastData);
    },
  );

  gpuChart.set({
    times: history.map((p) => p.t),
    capacity,
    series: [
      { name: t('gpu.util'), key: 's1', color: '--series-1', fill: true, values: history.map((p) => p.gpu?.[g.id]?.[0] ?? null) },
      { name: 'VRAM', key: 's2', color: '--series-2', values: history.map((p) => p.gpu?.[g.id]?.[1] ?? null) },
    ],
  });

  fill(
    body,
    h(
      'div',
      { class: 'gpu-top' },
      h(
        'div',
        null,
        h('div', { class: 'gpu-name' }, g.name),
        h('div', { class: 'muted small' }, [g.vendor, g.pstate ? t('gpu.pstate', { p: g.pstate }) : null, g.sharedMemory ? t('gpu.integrated') : null].filter(Boolean).join(' · ')),
      ),
      h('div', { class: 'gpu-big' }, fmtPct(g.utilization), h('small', null, t(g.utilizationApprox ? 'gpu.usageApprox' : 'gpu.usage'))),
    ),
    gpuStats(g),
    gpu.warning ? h('p', { class: 'card-error' }, icon('warn'), h('span', null, gpu.warning)) : null,
  );
  fill($('gpu-procs'), gpuProcesses(g));
}

// Genel bakıştaki ekran kartı kutucuğu: birden çok kart varsa ilk (genellikle harici) kart gösterilir.
function renderGpuKpi(gpu) {
  const tile = $('kpi-gpu');
  const g = gpu?.gpus?.find((x) => x.state !== 'suspended');
  tile.hidden = !g;
  if (!g) return;
  const sub = g.memoryTotal != null ? `VRAM ${fmtPct(g.memoryPercent)}` : g.temperature != null ? `${num0.format(g.temperature)} °C` : g.vendor;
  const detail = [g.name, g.memoryTotal != null ? `VRAM ${fmtBytes(g.memoryUsed)} / ${fmtBytes(g.memoryTotal)}` : null, g.temperature != null ? `${num0.format(g.temperature)} °C` : null]
    .filter(Boolean)
    .join(' · ');
  setKpi('kpi-gpu', { value: fmtPct(g.utilization), sub, detail, percent: g.utilization, warn: 90, crit: 98, label: t('kpi.gpu', { vendor: g.vendor }) });
}

function setBadge(route, kind, text) {
  const badge = document.querySelector(`[data-badge="${route}"]`);
  if (!badge) return;
  badge.hidden = !text;
  badge.className = `nav-badge ${kind ?? ''}`;
  badge.textContent = text ?? '';
}

// Menüdeki rozetler sorunlu bir şey olduğunda dikkat çeker.
function renderBadges(s) {
  const units = s.services?.units ?? [];
  const failed = units.filter((u) => u.active === 'failed').length;
  const stopped = units.filter((u) => u.active !== 'active').length;
  const exited = (s.docker?.containers ?? []).filter((c) => containerState(c)[0] === 'crit').length;
  if (failed + exited) setBadge('servisler', 'crit', String(failed + exited));
  else if (stopped) setBadge('servisler', 'warn', String(stopped));
  else setBadge('servisler', null, null);

  const disks = (s.system?.disks ?? []).filter((d) => !d.error);
  const fullest = Math.max(0, ...disks.map((d) => d.percent ?? 0));
  const diskLevel = level(fullest, ...TH.disk);
  const smartStates = (s.storage?.devices ?? []).map((d) => smartLevel(d.smart));
  const smartCrit = smartStates.filter((x) => x === 'crit').length;
  const smartWarn = smartStates.filter((x) => x === 'warn').length;
  // SMART sorunu, doluluktan daha önemlidir.
  if (smartCrit) setBadge('depolama', 'crit', String(smartCrit));
  else if (smartWarn) setBadge('depolama', 'warn', String(smartWarn));
  else setBadge('depolama', diskLevel || null, diskLevel ? fmtPct(fullest) : null);

  const hotSensor = (s.sensors?.groups ?? []).flatMap((g) => g.temps).filter((x) => tempLevel(x)).sort((a, b) => b.value - a.value)[0];
  setBadge('donanim', hotSensor ? tempLevel(hotSensor) : null, hotSensor ? `${num0.format(hotSensor.value)} °C` : null);

  const hottest = Math.max(0, ...(s.gpu?.gpus ?? []).map((g) => g.temperature ?? 0));
  const gpuLevel = level(hottest, ...TH.temperature);
  setBadge('ekran-karti', gpuLevel || null, gpuLevel ? `${num0.format(hottest)} °C` : null);

  const zombies = s.processes?.zombie ?? 0;
  setBadge('surecler', zombies ? 'warn' : null, zombies ? String(zombies) : null);
}

// Bir kart hata verirse diğerleri çizilmeye devam eder.
function safely(fn, ...args) {
  try {
    fn(...args);
  } catch (err) {
    console.error(err);
  }
}

let lastData = null;

function renderUser(user) {
  if (!user) return;
  $('avatar').textContent = user.slice(0, 1);
  $('username-label').textContent = user;
  $('menu-user').textContent = user;
}

function render(data) {
  lastData = data;
  if (data.settings?.thresholds) TH = { ...TH, ...data.settings.thresholds };
  const s = data.snapshot;
  if (!s) return;
  const { history, historySize: capacity } = data;

  safely(renderUser, data.user);
  setBadge('ayarlar', data.update ? 'info' : null, data.update ? '1' : null);
  safely(renderHost, s.system, s.system?.cpu?.count);
  if (s.system) {
    safely(renderSystemKpis, s.system, s.sensors);
    safely(renderLoad, s.system, history, capacity);
    safely(renderDisks, s.system);
  }
  if (s.network) {
    safely(renderNetKpi, s.network, history, capacity);
    safely(renderNetwork, s.network, history, capacity);
    safely(renderPorts, s.network);
  }
  if (s.gpu) safely(renderGpu, s.gpu, history, capacity);
  if (s.processes) safely(renderProcesses, s.processes);
  if (s.services) safely(renderServices, s.services);
  if (s.docker) safely(renderDocker, s.docker);
  safely(renderGpuKpi, s.gpu);
  if (s.storage) safely(renderStorage, s.storage, history, capacity);
  // Disk alanı kartı, disk listesi ilk kez gelince kurulur.
  if (!usageState.built && currentRoute() === 'depolama') safely(buildUsageCard);
  if (s.sensors) safely(renderSensors, s.sensors, history, capacity, s.storage);
  if (s.pressure) safely(renderPressure, s.pressure);
  safely(renderAlerts);
  safely(renderBadges, s);

  const minutes = Math.round((capacity * data.intervalSeconds) / 60);
  $('foot-text').textContent = t('foot.text', { s: data.intervalSeconds, m: minutes });
  for (const el of document.querySelectorAll('[data-x-start]')) el.textContent = t('chart.ago', { m: minutes });
}

// ---------- Ayarlar ----------

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const INTERVAL_CHOICES = [1, 2, 3, 5, 10, 15, 30, 60];
const HISTORY_CHOICES = [5, 10, 15, 30, 60, 120];
const dateTimeFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });

let settingsState = null; // { user, panel, system }
let settingsBuilt = false;
let settingsTimer = null;
// Root yardımcısına giden ve sonucu beklenen istekler
let pendingRequests = [];
const settingsCards = {};

async function api(pathname, body) {
  const init = body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const res = await fetch(new URL(pathname, window.location.origin), init);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code === 'no_session') window.location.replace(`/login${window.location.hash}`);
  return { ok: res.ok, status: res.status, data };
}

// --- Form yardımcıları ---

function formRow(label, control, hint) {
  return h('div', { class: 'form-row' }, h('div', { class: 'form-label' }, label, hint ? h('small', null, hint) : null), h('div', { class: 'form-control' }, control));
}

function selectEl(options, value) {
  const el = h('select', { class: 'select' }, options.map(([v, label]) => h('option', { value: String(v) }, label)));
  el.value = String(value);
  return el;
}

// Etiket verilmezse anahtarın yanında durumu (Açık / Kapalı) yazar.
function switchEl(checked, label, ariaLabel) {
  const input = h('input', { type: 'checkbox', role: 'switch', 'aria-label': ariaLabel ?? label });
  input.checked = Boolean(checked);
  const text = h('span', null, label ?? '');
  const listeners = [];
  const refresh = () => {
    if (label == null) text.textContent = t(input.checked ? 'set.on' : 'set.off');
    for (const fn of listeners) fn(input.checked);
  };
  input.addEventListener('change', refresh);
  refresh();
  return {
    input,
    el: h('label', { class: 'switch' }, input, h('span', { class: 'track', 'aria-hidden': 'true' }), text),
    set(value) {
      input.checked = Boolean(value);
      refresh();
    },
    onChange(fn) {
      listeners.push(fn);
      fn(input.checked);
    },
  };
}

// Anlık ve geri alınamaz işlemler kaydet düğmesinden ayrı, açıklamalı bir kutuda durur.
function actionBlock(title, desc, actionButton, status) {
  return h('div', { class: 'action-block' }, h('div', null, h('strong', null, title), h('p', null, desc), status.el), actionButton);
}

function inputEl(type, value, attrs = {}) {
  const el = h('input', { type, class: `input ${attrs.class ?? ''}`, ...attrs });
  if (value != null) el.value = String(value);
  return el;
}

function button(label, kind, onClick) {
  const el = h('button', { type: 'button', class: `btn${kind ? ` btn-${kind}` : ''}` }, label);
  el.addEventListener('click', onClick);
  return el;
}

function segEl(options, value, onChange) {
  let current = value;
  const buttons = options.map(([v, label]) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(v === value) }, label);
    b.addEventListener('click', () => {
      current = v;
      for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
      onChange?.(v);
    });
    return b;
  });
  const el = h('div', { class: 'seg', role: 'group' }, buttons);
  return {
    el,
    get value() {
      return current;
    },
    set(v) {
      current = v;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === v)));
    },
    disable(flag) {
      for (const b of buttons) b.disabled = flag;
    },
  };
}

function saveStatus() {
  const el = h('span', { class: 'save-status', role: 'status' });
  return {
    el,
    set(kind, text) {
      el.className = `save-status ${kind ?? ''}`;
      el.textContent = text ?? '';
    },
  };
}

function settingsCard(titleKey, iconName, desc, ...content) {
  return h('article', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon(iconName), t(titleKey))), desc ? h('p', { class: 'card-desc' }, desc) : null, content);
}

function confirmDialog(title, text, okLabel) {
  const dialog = $('confirm-dialog');
  $('confirm-title').textContent = title;
  $('confirm-text').textContent = text;
  $('confirm-ok').textContent = okLabel;
  $('confirm-cancel').textContent = t('set.cancel');
  dialog.returnValue = '';
  dialog.showModal();
  $('confirm-cancel').focus();
  return new Promise((resolve) => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true }));
}

// --- Root yardımcısına istek ve sonucunu bekleme ---

const systemBaseline = () => settingsState?.system?.updated ?? 0;

async function sendSystem(pathname, body, status, kind, pendingText) {
  status.set('', pendingText);
  const res = await api(pathname, body);
  if (!res.ok) return status.set('err', t('set.saveFailed'));
  pendingRequests.push({ baseline: systemBaseline(), sentAt: Date.now(), status, kind });
  scheduleSettingsPoll(1500);
}

const saveSystem = (body, status, card) => sendSystem('/api/system', body, status, { type: 'settings', card }, t('set.applying'));
const runAction = (action, status, text) => sendSystem('/api/actions', { action }, status, { type: 'action', action }, text);

function historyMatches(entry, kind) {
  return kind.type === 'settings' ? entry.type === 'settings' || entry.type === 'rejected' : entry.type === 'action' && entry.action === kind.action;
}

const errorText = (code) => (code ? (I18N.DICT[I18N.lang][`hist.err.${code}`] ? t(`hist.err.${code}`) : code) : '');

function resolvePending(sys) {
  pendingRequests = pendingRequests.filter((p) => {
    if (p.kind.action === 'update' && sys.running?.action === 'update') {
      p.status.set('', t('set.updRunning', { ago: fmtAgo(sys.running.startedAt) }));
      return true;
    }
    if (p.kind.action === 'reboot') {
      p.status.set('', t('set.rebooting'));
      return true;
    }
    if ((sys.updated ?? 0) > p.baseline) {
      const entry = (sys.history ?? []).find((e) => e.time > p.baseline && historyMatches(e, p.kind));
      if (entry?.ok === false) p.status.set('err', t('set.applyFailed', { reason: errorText(entry.message) }));
      else p.status.set('ok', p.kind.action === 'refresh' ? t('set.checked') : t('set.applied'));
      if (p.kind.card) settingsCards[p.kind.card]?.sync(sys);
      return false;
    }
    // Yardımcı iki dakika içinde işlemediyse (path birimi kurulu değil ya da durmuş) haber ver.
    if (Date.now() - p.sentAt > 120_000) {
      p.status.set('err', t('set.helperNoResponse'));
      return false;
    }
    return true;
  });
}

// --- Kartlar ---

function buildGeneralCard() {
  const status = saveStatus();
  const select = h('select', { class: 'select', 'aria-label': t('set.language') }, I18N.LANGUAGES.map((l) => h('option', { value: l }, I18N.NAMES[l])));
  select.value = settingsState.panel.language;
  select.addEventListener('change', async () => {
    status.set('', t('set.saving'));
    const res = await api('/api/settings', { language: select.value });
    if (res.ok) window.location.reload();
    else status.set('err', t('set.saveFailed'));
  });
  const lang = { el: select };
  return settingsCard('set.general', 'gear', null, h('div', { class: 'form-rows' }, formRow(t('set.language'), [lang.el, status.el], t('set.languageHint'))));
}

function swatchButtons(options, current, render, onPick) {
  const buttons = options.map((id) => {
    const b = h('button', { type: 'button', class: 'swatch', 'aria-pressed': String(id === current) }, render(id));
    b.addEventListener('click', () => {
      for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
      onPick(id);
    });
    return b;
  });
  return h('div', { class: 'swatches', role: 'group' }, buttons);
}

function chipOf(colors) {
  return h(
    'span',
    { class: 'swatch-chip', 'aria-hidden': 'true' },
    colors.map((c) => {
      const s = h('span');
      s.style.background = c;
      return s;
    }),
  );
}

function buildAppearanceCard() {
  const theme = segEl(
    [
      ['system', t('set.themeSystem')],
      ['light', t('set.themeLight')],
      ['dark', t('set.themeDark')],
    ],
    readPref(THEME_KEY) ?? 'system',
    (v) => {
      writePref(THEME_KEY, v === 'system' ? null : v);
      applyAppearance();
    },
  );
  const palettes = swatchButtons(
    Object.keys(PALETTES),
    readPref(PALETTE_KEY) ?? 'default',
    (id) => [chipOf(PALETTES[id]), t(`look.palette.${id}`)],
    (id) => {
      writePref(PALETTE_KEY, id === 'default' ? null : id);
      applyAppearance();
    },
  );
  const accents = swatchButtons(
    Object.keys(ACCENTS),
    readPref(ACCENT_KEY) ?? 'blue',
    (id) => {
      const dot = h('span', { class: 'swatch-dot', 'aria-hidden': 'true' });
      dot.style.background = ACCENTS[id];
      return [dot, t(`look.accent.${id}`)];
    },
    (id) => {
      writePref(ACCENT_KEY, id === 'blue' ? null : id);
      applyAppearance();
    },
  );
  const list = h('ul', { class: 'ov-list' });
  const draw = () => {
    const layout = overviewLayout();
    const cards = layout.filter((id) => id !== 'kpis');
    const order = ['kpis', ...cards, ...OVERVIEW_CARDS.filter((id) => id !== 'kpis' && !layout.includes(id))];
    fill(
      list,
      order.map((id) => {
        const on = layout.includes(id);
        const box = h('input', { type: 'checkbox' });
        box.checked = on;
        box.addEventListener('change', () => {
          saveOverview(box.checked ? [...layout, id] : layout.filter((x) => x !== id));
          draw();
        });
        const move = (dir) => {
          const i = cards.indexOf(id);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= cards.length) return;
          const next = [...cards];
          [next[i], next[j]] = [next[j], next[i]];
          saveOverview([...(layout.includes('kpis') ? ['kpis'] : []), ...next]);
          draw();
        };
        const up = h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('look.up'), title: t('look.up') }, '↑');
        const down = h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('look.down'), title: t('look.down') }, '↓');
        up.disabled = !on || cards.indexOf(id) <= 0;
        down.disabled = !on || cards.indexOf(id) === cards.length - 1;
        up.addEventListener('click', () => move(-1));
        down.addEventListener('click', () => move(1));
        return h('li', { class: on ? '' : 'off' }, h('label', null, box, h('span', { class: 'ellipsis' }, overviewName(id))), id === 'kpis' ? null : h('span', { class: 'ov-move' }, up, down));
      }),
    );
  };
  draw();
  const reset = button(t('look.reset'), null, () => {
    saveOverview(null);
    draw();
  });
  return settingsCard(
    'look.title',
    'sliders',
    t('look.desc'),
    h(
      'div',
      { class: 'form-rows' },
      formRow(t('set.theme'), theme.el, t('set.themeHint')),
      formRow(t('look.palette'), palettes),
      formRow(t('look.accent'), accents),
      formRow(t('look.overview'), [list, h('div', { class: 'form-actions' }, reset)], t('look.overviewHint')),
    ),
  );
}

function buildPanelCard() {
  const p = settingsState.panel;
  const interval = selectEl(INTERVAL_CHOICES.map((v) => [v, t('set.seconds', { n: v })]), p.intervalSeconds);
  const history = selectEl(HISTORY_CHOICES.map((v) => [v, t('set.minutes', { n: v })]), p.historyMinutes);
  const inputs = {};
  const thresholdRow = (key, label, unit, max) => {
    const [warn, crit] = p.thresholds[key];
    inputs[key] = [inputEl('number', warn, { class: 'num', min: 1, max }), inputEl('number', crit, { class: 'num', min: 1, max })];
    return formRow(label, [h('span', { class: 'pair' }, t('set.warnAt'), inputs[key][0], unit), h('span', { class: 'pair' }, t('set.critAt'), inputs[key][1], unit)]);
  };
  const textarea = (lines) => {
    const el = h('textarea', { class: 'textarea', rows: '3', spellcheck: 'false' });
    el.value = lines.join('\n');
    return el;
  };
  const hideDisks = textarea(p.hideDisks);
  const hideIfaces = textarea(p.hideInterfaces);
  const status = saveStatus();
  const lines = (el) => el.value.split('\n').map((x) => x.trim()).filter(Boolean);
  const save = button(t('set.save'), 'accent', async () => {
    const thresholds = Object.fromEntries(Object.entries(inputs).map(([k, [w, c]]) => [k, [Number(w.value), Number(c.value)]]));
    if (Object.values(thresholds).some(([w, c]) => !(Number.isInteger(w) && Number.isInteger(c) && w >= 1 && w < c))) return status.set('err', t('set.thresholdOrder'));
    status.set('', t('set.saving'));
    const res = await api('/api/settings', {
      intervalSeconds: Number(interval.value),
      historyMinutes: Number(history.value),
      thresholds,
      hideDisks: lines(hideDisks),
      hideInterfaces: lines(hideIfaces),
    });
    status.set(res.ok ? 'ok' : 'err', res.ok ? t('set.saved') : t('set.saveFailed'));
    if (res.ok) settingsState.panel = res.data.panel;
  });
  return settingsCard(
    'set.panel',
    'sliders',
    t('set.panelDesc'),
    h(
      'div',
      { class: 'form-rows' },
      formRow(t('set.interval'), interval),
      formRow(t('set.history'), history, t('set.historyHint')),
      thresholdRow('cpu', t('set.thCpu'), '%', 100),
      thresholdRow('memory', t('set.thMemory'), '%', 100),
      thresholdRow('disk', t('set.thDisk'), '%', 100),
      thresholdRow('temperature', t('set.thTemp'), '°C', 150),
      formRow(t('set.hideDisks'), hideDisks, t('set.patternHint')),
      formRow(t('set.hideIfaces'), hideIfaces, t('set.patternHint')),
    ),
    h('div', { class: 'form-actions' }, save, status.el),
  );
}

function buildServicesCard() {
  const selected = new Set(settingsState.panel.services);
  const search = inputEl('search', null, { class: 'wide', placeholder: t('set.svcSearch'), 'aria-label': t('set.svcSearch') });
  const list = h('div', { class: 'svc-options' }, placeholder(t('common.loading')));
  const count = h('span', { class: 'muted small' });
  const status = saveStatus();
  let units = [];
  const renderList = () => {
    const q = search.value.trim().toLowerCase();
    // Seçili servisler listenin başında durur.
    const shown = units
      .filter((u) => !q || u.name.toLowerCase().includes(q))
      .sort((a, b) => Number(selected.has(b.name)) - Number(selected.has(a.name)) || a.name.localeCompare(b.name));
    fill(
      list,
      shown.length
        ? shown.map((u) => {
            const box = h('input', { type: 'checkbox' });
            box.checked = selected.has(u.name);
            box.addEventListener('change', () => {
              if (box.checked) selected.add(u.name);
              else selected.delete(u.name);
              count.textContent = t('set.svcSelected', { n: selected.size });
            });
            return h('label', { class: 'svc-option' }, box, h('span', { title: u.name }, u.name), h('small', null, u.state));
          })
        : placeholder(t('set.svcNone')),
    );
    count.textContent = t('set.svcSelected', { n: selected.size });
  };
  search.addEventListener('input', renderList);
  api('/api/services/available').then((res) => {
    if (!res.ok) return fill(list, errorBox(t('set.svcLoadFailed')));
    units = res.data.units;
    for (const name of selected) if (!units.some((u) => u.name === name)) units.push({ name, state: '—' });
    renderList();
  });
  const save = button(t('set.save'), 'accent', async () => {
    status.set('', t('set.saving'));
    const res = await api('/api/settings', { services: [...selected] });
    status.set(res.ok ? 'ok' : 'err', res.ok ? t('set.saved') : t('set.saveFailed'));
  });
  const card = settingsCard('set.services', 'server', t('set.servicesDesc'), h('div', { class: 'svc-picker' }, search, list, count), h('div', { class: 'form-actions' }, save, status.el));
  return card;
}

function helperNotice(sys) {
  if (!sys.available) return h('p', { class: 'notice' }, icon('error'), h('span', null, t('set.helperMissing')));
  return null;
}

function buildUpdatesCard() {
  const box = h('div', { class: 'status-box' });
  const mode = segEl(
    [
      ['off', t('set.updOff')],
      ['security', t('set.updSecurity')],
      ['all', t('set.updAll')],
    ],
    'security',
  );
  const reboot = switchEl(false, t('set.rebootIfNeeded'));
  const rebootTime = inputEl('time', '04:00', { step: 60 });
  const status = saveStatus();
  const log = h('pre', { class: 'log', hidden: true });
  const save = button(t('set.save'), 'accent', () => saveSystem({ updates: mode.value, rebootAfterUpdate: reboot.input.checked, rebootTime: rebootTime.value }, status, 'updates'));
  const check = button(t('set.checkUpdates'), null, () => runAction('refresh', status, t('set.checking')));
  const actionStatus = saveStatus();
  const updateNow = button(t('set.updateNow'), 'danger', async () => {
    if (await confirmDialog(t('set.updateConfirmTitle'), t('set.updateConfirmText'), t('set.updateNow'))) runAction('update', actionStatus, t('set.updateStarted'));
  });
  let autoSupported = false;
  reboot.onChange((on) => {
    rebootTime.disabled = !autoSupported || !on;
  });
  // Bekleyen paketler ve yapay zekâ özeti: liste her yenilemede çizilir, özet bellekte kalır.
  const preview = h('div', { class: 'upd-preview' });
  const summaryBox = h('div', { class: 'upd-summary' });
  let pkgOpen = false;
  let summaryKey = null;
  const summarize = button(t('set.updSummarize'), null, async () => {
    summarize.disabled = true;
    fill(summaryBox, h('p', { class: 'muted small' }, t('set.updSummarizing')));
    const res = await api('/api/updates/summary', {});
    summarize.disabled = false;
    if (!res.ok) return fill(summaryBox, errorBox(t(res.data.code === 'no_model' ? 'set.updNoModel' : res.data.code === 'no_updates' ? 'set.updNone' : 'set.updSummaryFailed')));
    fill(summaryBox, h('div', { class: 'chat-text' }, res.data.summary), h('div', { class: 'muted small' }, t('set.updSummaryBy', { model: res.data.model })));
  });
  function renderPreview(u) {
    const pkgs = u?.packages ?? [];
    const key = pkgs.map((p) => `${p.name}=${p.to}`).join(',');
    if (key !== summaryKey) {
      summaryKey = key;
      fill(summaryBox);
    }
    if (!pkgs.length) return fill(preview);
    const list = h(
      'details',
      { class: 'upd-list', open: pkgOpen },
      h('summary', null, t('set.updList', { n: pkgs.length })),
      table(
        [[t('set.updPkg')], [t('set.updFrom')], [t('set.updTo')], ['']],
        [...pkgs]
          .sort((a, b) => b.security - a.security || a.name.localeCompare(b.name))
          .map((p) => h('tr', null, h('td', null, h('code', null, p.name)), h('td', { class: 'muted small' }, p.from ?? t('set.updNew')), h('td', { class: 'small' }, p.to), h('td', null, p.security ? tag('warn', 'lock', t('set.updSecurityTag')) : null))),
      ),
    );
    list.addEventListener('toggle', () => (pkgOpen = list.open));
    fill(preview, list, h('div', { class: 'form-actions' }, summarize), summaryBox);
  }
  settingsCards.updates = {
    sync(sys) {
      const s = sys.settings ?? {};
      if (s.updates) mode.set(s.updates);
      if (s.rebootTime) rebootTime.value = s.rebootTime;
      reboot.set(s.rebootAfterUpdate);
    },
    update(sys) {
      const pm = sys.platform?.packageManager;
      const auto = sys.available && sys.platform?.autoUpdates;
      autoSupported = Boolean(auto);
      mode.disable(!auto);
      reboot.input.disabled = save.disabled = !auto;
      rebootTime.disabled = !auto || !reboot.input.checked;
      const running = sys.running?.action === 'update';
      check.disabled = updateNow.disabled = !(sys.available && sys.platform?.updateNow) || running;
      const u = sys.updates;
      fill(
        box,
        helperNotice(sys),
        sys.available && !pm ? h('div', { class: 'row' }, t('set.pmUnsupported')) : null,
        sys.available && pm && !auto ? h('div', { class: 'row muted' }, t('set.autoUnsupported', { pm })) : null,
        sys.available && pm
          ? h(
              'div',
              { class: 'row' },
              u?.pending == null ? t('set.updUnknown') : u.pending === 0 ? [tag('ok', 'ok', t('set.updNone'))] : [tag('warn', 'warn', t('set.updPending', { n: u.pending })), u.security ? h('span', null, t('set.updSecurityCount', { n: u.security })) : null],
              u?.rebootRequired ? tag('warn', 'warn', t('set.rebootRequired')) : null,
            )
          : null,
        u?.rebootRequired && u.rebootPackages?.length ? h('div', { class: 'row muted small' }, t('set.rebootPackages', { list: u.rebootPackages.slice(0, 6).join(', ') })) : null,
        u?.lastAutoRun ? h('div', { class: 'row muted small' }, t('set.lastAutoRun', { ago: fmtAgo(u.lastAutoRun) })) : null,
        running ? h('div', { class: 'row' }, tag('info', 'clock', t('set.updRunning', { ago: fmtAgo(sys.running.startedAt) }))) : null,
      );
      renderPreview(sys.available ? u : null);
      const lastUpdate = (sys.history ?? []).find((e) => e.type === 'action' && e.action === 'update');
      log.hidden = !(running || (lastUpdate && Date.now() - lastUpdate.time < 3600_000)) || !sys.updateLog;
      log.textContent = sys.updateLog ?? '';
      if (running) log.scrollTop = log.scrollHeight;
    },
  };
  return settingsCard(
    'set.updates',
    'download',
    null,
    box,
    preview,
    h('div', { class: 'form-rows' }, formRow(t('set.autoUpdates'), mode.el, t('set.autoUpdatesHint')), formRow(t('set.rebootAfter'), [reboot.el, rebootTime], t('set.rebootAfterHint'))),
    h('div', { class: 'form-actions' }, save, check, status.el),
    actionBlock(t('set.updateNow'), t('set.updateNowDesc'), updateNow, actionStatus),
    log,
  );
}

function buildRebootCard() {
  const box = h('div', { class: 'status-box' });
  const enabled = switchEl(false, null, t('set.scheduledRebootLabel'));
  const day = selectEl([['daily', t('day.daily')], ...WEEKDAYS.map((d) => [d, t(`day.${d}`)])], 'sun');
  const time = inputEl('time', '04:00', { step: 60 });
  const status = saveStatus();
  const actionStatus = saveStatus();
  let available = false;
  enabled.onChange((on) => {
    day.disabled = time.disabled = !available || !on;
  });
  const save = button(t('set.save'), 'accent', () => saveSystem({ scheduledReboot: { enabled: enabled.input.checked, day: day.value, time: time.value } }, status, 'reboot'));
  const rebootNow = button(t('set.rebootNow'), 'danger', async () => {
    if (await confirmDialog(t('set.rebootConfirmTitle', { host: hostName ?? '' }), t('set.rebootConfirmText'), t('set.rebootNow'))) runAction('reboot', actionStatus, t('set.rebootRequested'));
  });
  settingsCards.reboot = {
    sync(sys) {
      const r = sys.settings?.scheduledReboot;
      if (!r) return;
      day.value = r.day;
      time.value = r.time;
      enabled.set(r.enabled);
    },
    update(sys) {
      available = Boolean(sys.available);
      enabled.input.disabled = save.disabled = rebootNow.disabled = !available;
      day.disabled = time.disabled = !available || !enabled.input.checked;
      const r = sys.settings?.scheduledReboot;
      fill(
        box,
        helperNotice(sys),
        sys.available && r ? h('div', { class: 'row' }, r.enabled ? tag('info', 'clock', t('set.rebootScheduled', { day: t(`day.${r.day}`), time: r.time })) : t('set.rebootOff')) : null,
        sys.updates?.rebootRequired ? h('div', { class: 'row' }, tag('warn', 'warn', t('set.rebootRequired'))) : null,
      );
    },
  };
  return settingsCard(
    'set.reboot',
    'power',
    null,
    box,
    h('div', { class: 'form-rows' }, formRow(t('set.scheduledRebootLabel'), enabled.el), formRow(t('set.when'), [day, time], t('set.rebootHint'))),
    h('div', { class: 'form-actions' }, save, status.el),
    actionBlock(t('set.rebootNow'), t('set.rebootNowDesc'), rebootNow, actionStatus),
  );
}

function buildSmartTestsCard() {
  const box = h('div', { class: 'status-box' });
  const enabled = switchEl(false, null, t('set.smartEnabled'));
  const shortDay = selectEl(WEEKDAYS.map((d) => [d, t(`day.${d}`)]), 'sun');
  const longDay = selectEl(Array.from({ length: 28 }, (_, i) => [i + 1, t('set.dayOfMonth', { n: i + 1 })]), 1);
  const time = inputEl('time', '03:00', { step: 60 });
  const status = saveStatus();
  const save = button(t('set.save'), 'accent', () =>
    saveSystem({ smartTests: { enabled: enabled.input.checked, shortDay: shortDay.value, longDay: Number(longDay.value), time: time.value } }, status, 'smart'),
  );
  let supported = false;
  enabled.onChange((on) => {
    shortDay.disabled = longDay.disabled = time.disabled = !supported || !on;
  });
  settingsCards.smart = {
    sync(sys) {
      const s = sys.settings?.smartTests;
      if (!s) return;
      shortDay.value = s.shortDay;
      longDay.value = String(s.longDay);
      time.value = s.time;
      enabled.set(s.enabled);
    },
    update(sys) {
      const ok = sys.available && sys.platform?.smartTests;
      supported = Boolean(ok);
      enabled.input.disabled = save.disabled = !ok;
      shortDay.disabled = longDay.disabled = time.disabled = !ok || !enabled.input.checked;
      fill(box, helperNotice(sys), sys.available && !sys.platform?.smartTests ? h('div', { class: 'row' }, t('set.smartctlMissing')) : null, h('div', { class: 'row muted small' }, t('set.smartHint')));
    },
  };
  return settingsCard(
    'set.smartTitle',
    'disk',
    null,
    box,
    h('div', { class: 'form-rows' }, formRow(t('set.smartEnabled'), enabled.el), formRow(t('set.shortTest'), shortDay, t('set.shortHint')), formRow(t('set.longTest'), longDay, t('set.longHint')), formRow(t('set.testTime'), time)),
    h('div', { class: 'form-actions' }, save, status.el),
  );
}

const CONSOLE_INTERVALS = [1, 2, 5];
const CONSOLE_BLANK = [0, 5, 15, 60];

function buildConsoleCard() {
  const box = h('div', { class: 'status-box' });
  const enabled = switchEl(false, null, t('con.enabled'));
  const interval = selectEl(CONSOLE_INTERVALS.map((n) => [n, t('con.everySeconds', { n })]), 2);
  const blank = selectEl(CONSOLE_BLANK.map((n) => [n, n ? t('con.afterMinutes', { n }) : t('con.never')]), 15);
  const hide = switchEl(false, null, t('con.hideAddresses'));
  const status = saveStatus();
  let supported = false;
  const refresh = () => {
    interval.disabled = blank.disabled = hide.input.disabled = !supported || !enabled.input.checked;
  };
  enabled.onChange(refresh);
  const save = button(t('set.save'), 'accent', () =>
    saveSystem({ console: { enabled: enabled.input.checked, interval: Number(interval.value), blank: Number(blank.value), hideAddresses: hide.input.checked } }, status, 'console'),
  );
  settingsCards.console = {
    sync(sys) {
      const c = sys.settings?.console;
      if (!c) return;
      interval.value = String(c.interval);
      blank.value = String(c.blank);
      hide.set(c.hideAddresses);
      enabled.set(c.enabled);
    },
    update(sys) {
      supported = Boolean(sys.available && sys.platform?.console);
      enabled.input.disabled = save.disabled = !supported;
      refresh();
      const c = sys.settings?.console;
      fill(
        box,
        helperNotice(sys),
        sys.available && !sys.platform?.console ? h('div', { class: 'row' }, t('con.unsupported')) : null,
        sys.available && c ? h('div', { class: 'row' }, c.enabled ? tag('ok', 'monitor', t('con.isOn')) : t('con.isOff')) : null,
        h('div', { class: 'row muted small' }, t('con.hint')),
      );
    },
  };
  return settingsCard(
    'con.title',
    'monitor',
    t('con.desc'),
    box,
    h(
      'div',
      { class: 'form-rows' },
      formRow(t('con.enabled'), enabled.el),
      formRow(t('con.interval'), interval),
      formRow(t('con.blank'), blank, t('con.blankHint')),
      formRow(t('con.hideAddresses'), hide.el, t('con.hideHint')),
    ),
    h('div', { class: 'form-actions' }, save, status.el),
  );
}

function buildReportCard() {
  const box = h('div', { class: 'status-box' });
  const enabled = switchEl(false, null, t('rep.enabled'));
  const time = inputEl('time', '07:00', { step: 60 });
  const model = h('select', { class: 'select' });
  const status = saveStatus();
  let current = '';
  let ollama = null;
  const save = button(t('set.save'), 'accent', () => {
    if (enabled.input.checked && !model.value) return status.set('err', t('rep.pickModel'));
    saveSystem({ report: { enabled: enabled.input.checked, time: time.value, model: model.value } }, status, 'report');
  });
  const fillModels = () => {
    const names = (ollama?.models ?? []).map((m) => m.name);
    if (current && !names.includes(current)) names.unshift(current);
    fill(
      model,
      names.length ? names.map((n) => h('option', { value: n }, n)) : h('option', { value: '' }, t('rep.noModels')),
    );
    model.value = current || names.find((n) => /(^|[:/-])\d?\.?\d*b\b/i.test(n) && /(\b|:)[1-8](\.\d)?b/i.test(n)) || names[0] || '';
  };
  const renderBox = () =>
    fill(
      box,
      ollama && !ollama.available ? h('div', { class: 'row' }, icon('warn'), h('span', null, t('rep.ollamaMissing'))) : null,
      h('div', { class: 'row muted small' }, t('rep.hint')),
    );
  enabled.onChange((on) => {
    time.disabled = model.disabled = !on;
  });
  api('/api/ollama/models').then((res) => {
    ollama = res.ok ? res.data : { available: false, models: [] };
    fillModels();
    renderBox();
  });
  settingsCards.report = {
    sync(sys) {
      const r = sys.settings?.report;
      if (!r) return;
      current = r.model ?? '';
      time.value = r.time;
      fillModels();
      enabled.set(r.enabled);
    },
    update(sys) {
      enabled.input.disabled = save.disabled = !sys.available;
      time.disabled = model.disabled = !sys.available || !enabled.input.checked;
      renderBox();
    },
  };
  // Ayarlardan da anlık rapor istenebilir; rapor hazır olunca Raporlar sayfasında görünür.
  const genStatus = saveStatus();
  const generate = button(t('rep.generate'), null, async () => {
    generate.disabled = true;
    const res = await api('/api/actions', { action: 'report' });
    generate.disabled = false;
    if (!res.ok) return genStatus.set('err', t('set.saveFailed'));
    reportsState.waitingSince = Date.now();
    genStatus.set('ok', t('rep.generateStarted'));
  });
  return settingsCard(
    'rep.title',
    'list',
    t('rep.desc'),
    box,
    h(
      'div',
      { class: 'form-rows' },
      formRow(t('rep.enabled'), enabled.el),
      formRow(t('rep.time'), time, t('rep.timeHint')),
      formRow(t('rep.model'), model, t('rep.modelHint')),
      formRow(t('rep.generateNow'), [generate, genStatus.el], t('rep.generateDesc')),
    ),
    h('div', { class: 'form-actions' }, save, status.el),
  );
}

function buildPasswordCard() {
  const current = inputEl('password', '', { class: 'wide', autocomplete: 'current-password' });
  const next = inputEl('password', '', { class: 'wide', autocomplete: 'new-password', minlength: 8 });
  const repeat = inputEl('password', '', { class: 'wide', autocomplete: 'new-password', minlength: 8 });
  const status = saveStatus();
  const change = button(t('set.pwChange'), 'accent', async () => {
    if (next.value.length < 8) return status.set('err', t('set.pwWeak'));
    if (next.value !== repeat.value) return status.set('err', t('set.pwMismatch'));
    status.set('', t('set.saving'));
    const res = await api('/api/password', { current: current.value, next: next.value });
    current.value = next.value = repeat.value = '';
    if (res.ok) return status.set('ok', t('set.pwChanged'));
    if (res.status === 429) return status.set('err', t('set.pwLocked'));
    if (res.data.code === 'bad_password') return status.set('err', t('set.pwWrong'));
    return status.set('err', res.data.code === 'weak_password' ? t('set.pwWeak') : t('set.saveFailed'));
  });
  return settingsCard(
    'set.security',
    'key',
    t('set.securityDesc'),
    h('div', { class: 'form-rows' }, formRow(t('set.pwCurrent'), current), formRow(t('set.pwNew'), next, t('set.pwHint')), formRow(t('set.pwRepeat'), repeat)),
    h('div', { class: 'form-actions' }, change, status.el),
  );
}

function historyText(e) {
  const reason = errorText(e.message);
  if (e.type === 'settings') {
    return e.ok ? t('hist.settingsOk', { what: (e.changes ?? []).map((c) => t(`hist.change.${c}`)).join(', ') }) : t('hist.settingsFail', { reason });
  }
  if (e.type === 'rejected') return t('hist.rejected');
  if (e.type === 'smart-test') return t('hist.smartTest', { kind: t(`hist.test.${e.action}`), n: e.devices?.length ?? 0 });
  if (e.action === 'update') return e.ok ? t('hist.updateOk') : t('hist.updateFail', { reason });
  if (e.action === 'refresh') return t('hist.refresh');
  if (e.action === 'reboot') return t('hist.reboot');
  if (e.action === 'report') return e.ok ? t('hist.report') : t('hist.reportFail', { reason });
  if (e.action === 'github-backup') return e.ok ? t('hist.githubBackup') : t('hist.githubBackupFail', { reason });
  if (e.action === 'self-update') {
    if (!e.ok) return t('hist.selfUpdateFail', { reason });
    return e.upToDate ? t('hist.selfUpdateCurrent', { version: e.version }) : t('hist.selfUpdate', { version: e.version });
  }
  return e.type;
}

function buildHistoryCard() {
  const list = h('ul', { class: 'history' });
  settingsCards.history = {
    sync() {},
    update(sys) {
      const items = sys.history ?? [];
      fill(
        list,
        items.length
          ? items.map((e) => h('li', { class: e.ok === false ? 'fail' : 'ok' }, icon(e.ok === false ? 'crit' : 'ok'), h('span', null, historyText(e)), h('time', null, dateTimeFormat.format(new Date(e.time)))))
          : h('li', { class: 'muted' }, t('set.historyEmpty')),
      );
    },
  };
  const card = settingsCard('set.historyTitle', 'list', t('set.historyDesc'), list);
  return card;
}

// Yalnızca https bağlantıları tıklanabilir yapılır; yeni sekme açılan sayfaya erişemez.
function externalLink(url, label) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return h('span', null, label ?? '—');
  return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label ?? url.replace(/^https:\/\//, ''));
}

// Hakkında bölümündeki sürüm denetimi satırı.
function updateStatus(u) {
  if (!u?.enabled) return h('span', { class: 'muted' }, t('set.aboutCheckOff'));
  const time = u.checkedAt ? dateTimeFormat.format(new Date(u.checkedAt)) : null;
  if (u.available) return externalLink(u.url, t('set.aboutNewVersion', { version: u.latest }));
  if (!time) return h('span', { class: 'muted' }, t('set.aboutNeverChecked'));
  if (u.error) return h('span', { class: 'muted' }, t('set.aboutCheckFailed', { time }));
  return h('span', null, t('set.aboutUpToDate', { time }));
}

// Kurulum paneli yeniden başlatır: /healthz önce yanıt vermez olur, sonra döner. Döndüğünde sayfa
// yenilenir (oturumlar bellekte tutulduğu için giriş ekranı açılır). Panel hiç kapanmazsa kurulum
// başlamamıştır; ayrıntı işlem geçmişindedir.
function waitForRestart(status, onGiveUp) {
  const started = Date.now();
  let wentDown = false;
  const tick = async () => {
    let up = false;
    try {
      up = (await fetch(new URL('/healthz', window.location.origin), { cache: 'no-store', signal: AbortSignal.timeout(3000) })).ok;
    } catch {
      up = false;
    }
    if (!up) wentDown = true;
    if (up && wentDown) return window.location.reload();
    if (!wentDown && Date.now() - started > 3 * 60_000) {
      status.set('err', t('set.aboutInstallStuck'));
      return onGiveUp();
    }
    if (Date.now() - started > 15 * 60_000) return window.location.reload();
    setTimeout(tick, 2000);
  };
  setTimeout(tick, 2000);
}

function buildAboutCard() {
  const about = settingsState.about ?? {};
  const author = about.author ?? {};
  const updateLine = h('span');
  const updateHint = h('small');
  const checkStatus = saveStatus();
  const render = () => {
    const u = settingsState.about?.update;
    fill(updateLine, updateStatus(u));
    updateHint.textContent = u?.available ? t('set.aboutInstallHint') : t('set.aboutUpdatesHint');
    checkBtn.hidden = !u?.enabled || u?.available;
    installBtn.hidden = !u?.available || !settingsState.system?.available;
    setSettingsBadge('hakkinda', 'info', u?.available ? '1' : null);
  };
  const checkBtn = button(t('set.aboutCheckNow'), null, async () => {
    checkBtn.disabled = true;
    checkStatus.set('', t('set.aboutChecking'));
    const res = await api('/api/update-check', {});
    checkBtn.disabled = false;
    if (!res.ok) return checkStatus.set('err', t('set.saveFailed'));
    settingsState.about.update = res.data;
    checkStatus.set('', '');
    render();
  });
  // Panelden güncelleme: root yardımcısı yeni sürümü GitHub'dan indirip kurar, panel yeniden başlar.
  const installBtn = button(t('set.aboutInstall'), 'accent', async () => {
    const version = settingsState.about.update.latest;
    if (!(await confirmDialog(t('set.aboutInstallTitle', { version }), t('set.aboutInstallText'), t('set.aboutInstall')))) return;
    installBtn.disabled = true;
    checkStatus.set('', t('set.aboutInstalling'));
    const res = await api('/api/actions', { action: 'self-update' });
    if (!res.ok) {
      installBtn.disabled = false;
      return checkStatus.set('err', t('set.saveFailed'));
    }
    waitForRestart(checkStatus, () => (installBtn.disabled = false));
  });
  settingsCards.about = { sync() {}, update: render };
  const updatesRow = h('div', { class: 'form-row' }, h('div', { class: 'form-label' }, t('set.aboutUpdates'), updateHint), h('div', { class: 'form-control' }, updateLine, checkBtn, installBtn, checkStatus.el));
  render();
  return settingsCard(
    'set.about',
    'info',
    t('set.aboutDesc'),
    h(
      'div',
      { class: 'form-rows' },
      formRow(t('set.aboutVersion'), h('span', null, about.version ? `v${about.version}` : '—')),
      updatesRow,
      formRow(t('set.aboutDeveloper'), h('span', null, author.name ?? '—')),
      formRow('GitHub', externalLink(author.url)),
      formRow(t('set.aboutSource'), externalLink(about.homepage)),
      formRow(t('set.aboutLicense'), h('span', null, about.license ? about.license.replaceAll('-', ' ') : '—'), t('set.aboutLicenseHint')),
    ),
  );
}

// Ayarlar bölümleri: [adres, başlık, simge, kartı kuran fonksiyon]
const SETTINGS_SECTIONS = [
  ['genel', 'set.general', 'gear', buildGeneralCard],
  ['gorunum', 'look.title', 'sliders', buildAppearanceCard],
  ['panel', 'set.panel', 'sliders', buildPanelCard],
  ['servisler', 'set.services', 'server', buildServicesCard],
  ['guncellemeler', 'set.updates', 'download', buildUpdatesCard],
  ['yeniden-baslatma', 'set.reboot', 'power', buildRebootCard],
  ['disk-testleri', 'set.smartTitle', 'disk', buildSmartTestsCard],
  ['sunucu-ekrani', 'con.title', 'monitor', buildConsoleCard],
  ['rapor', 'rep.title', 'list', buildReportCard],
  ['github', 'gh.title', 'download', buildGithubCard],
  ['guvenlik', 'set.security', 'key', buildPasswordCard],
  ['gecmis', 'set.historyTitle', 'list', buildHistoryCard],
  ['hakkinda', 'set.about', 'info', buildAboutCard],
];

function currentSettingsSection() {
  const sub = window.location.hash.replace(/^#\/?/, '').split('/')[1];
  return SETTINGS_SECTIONS.some(([id]) => id === sub) ? sub : 'genel';
}

function showSettingsSection() {
  if (!settingsBuilt) return;
  const active = currentSettingsSection();
  for (const el of $('settings-root').querySelectorAll('[data-section]')) {
    if (el.tagName === 'BUTTON') el.setAttribute('aria-current', String(el.dataset.section === active));
    else el.hidden = el.dataset.section !== active;
  }
  // Telefonda menü yatay kayar; seçili bölüm görünür kalsın.
  const nav = $('settings-root').querySelector('.settings-nav');
  const button = nav?.querySelector('[aria-current="true"]');
  if (button && nav.scrollWidth > nav.clientWidth) {
    const offset = button.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    nav.scrollTo({ left: nav.scrollLeft + offset - (nav.clientWidth - button.offsetWidth) / 2 });
  }
}

function setSettingsBadge(section, kind, text) {
  const badge = document.querySelector(`[data-settings-badge="${section}"]`);
  if (!badge) return;
  badge.hidden = !text;
  badge.className = `nav-badge ${kind ?? ''}`;
  badge.textContent = text ?? '';
}

function buildSettings() {
  const nav = h('nav', { class: 'settings-nav', 'aria-label': t('nav.settings') });
  const content = h('div', { class: 'settings-content' });
  for (const [id, titleKey, iconName, build] of SETTINGS_SECTIONS) {
    const card = build();
    card.dataset.section = id;
    content.append(card);
    const link = h('button', { type: 'button', 'data-section': id }, icon(iconName), h('span', null, t(titleKey)), h('span', { class: 'nav-badge', 'data-settings-badge': id, hidden: true }));
    link.addEventListener('click', () => {
      window.location.hash = `#/ayarlar/${id}`;
    });
    nav.append(link);
  }
  fill($('settings-root'), nav, content);
  for (const card of Object.values(settingsCards)) card.sync(settingsState.system);
  settingsBuilt = true;
  showSettingsSection();
}

async function loadSettings() {
  try {
    const res = await api('/api/settings');
    if (!res.ok) return;
    settingsState = res.data;
    if (!settingsBuilt) buildSettings();
    resolvePending(settingsState.system);
    for (const card of Object.values(settingsCards)) card.update(settingsState.system);
    const sys = settingsState.system;
    const pending = sys.updates?.pending;
    setSettingsBadge('guncellemeler', sys.available ? 'warn' : 'crit', !sys.available ? '!' : pending ? String(pending) : null);
    setSettingsBadge('yeniden-baslatma', 'warn', sys.updates?.rebootRequired ? '!' : null);
  } catch {
    /* bağlantı sorunu; ana durum göstergesi zaten bildiriyor */
  } finally {
    scheduleSettingsPoll(pendingRequests.length || settingsState?.system?.running ? 2000 : 10_000);
  }
}

function scheduleSettingsPoll(delay) {
  clearTimeout(settingsTimer);
  if (currentRoute() === 'ayarlar' && !document.hidden) settingsTimer = setTimeout(loadSettings, delay);
}

function enterSettings() {
  showSettingsSection();
  loadSettings();
}

function leaveSettings() {
  clearTimeout(settingsTimer);
}

// ---------- Güncelleme döngüsü ----------

// Sayfa http://kullanici:sifre@sunucu/ biçiminde açıldıysa göreli adresler kimlik bilgisini taşır
// ve fetch bunları reddeder; origin kimlik bilgisi içermez.
const STATS_URL = new URL('/api/stats', window.location.origin);

let intervalMs = 3000;
let lastOk = 0;
let pollTimer = null;
let polling = false;

function setStatus(state, text) {
  $('status').className = `live ${state}`;
  $('status-text').textContent = text;
  $('side-pulse').className = `pulse ${state}`;
}

async function poll() {
  if (polling) return;
  polling = true;
  clearTimeout(pollTimer);
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 10_000);
  try {
    const res = await fetch(STATS_URL, { cache: 'no-store', signal: abort.signal });
    if (res.status === 401) {
      window.location.replace(`/login${window.location.hash}`); // oturum süresi doldu ya da servis yeniden başladı
      return;
    }
    if (!res.ok) throw new Error(res.status === 429 ? t('status.tooMany') : `HTTP ${res.status}`);
    const data = await res.json();
    intervalMs = Math.max(1, data.intervalSeconds || 3) * 1000;
    lastOk = Date.now();
    render(data);
    setStatus('ok', t('status.live', { time: timeFormat.format(new Date(data.snapshot?.time ?? Date.now())) }));
  } catch (err) {
    const message = err.name === 'AbortError' ? t('status.noResponse') : t('status.connError');
    setStatus(Date.now() - lastOk > intervalMs * 3 ? 'error' : 'warn', message);
  } finally {
    clearTimeout(timeout);
    polling = false;
  }
  if (!document.hidden) pollTimer = setTimeout(poll, intervalMs);
}

// Sekme arka plandayken sunucuya istek atılmaz.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearTimeout(pollTimer);
    leaveSettings();
  } else {
    poll();
    if (currentRoute() === 'ayarlar') enterSettings();
  }
});

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(redrawCharts, 100);
});

for (const button of document.querySelectorAll('#proc-sort button')) {
  button.addEventListener('click', () => {
    procSort = button.dataset.sort;
    for (const b of document.querySelectorAll('#proc-sort button')) b.setAttribute('aria-pressed', String(b === button));
    if (lastData?.snapshot?.processes) safely(renderProcesses, lastData.snapshot.processes);
  });
}

// ---------- Ollama (Ekran kartı sayfası) ----------

let ollamaTimer = null;

async function loadOllama() {
  clearTimeout(ollamaTimer);
  const res = await api('/api/ollama');
  renderOllama(res.ok ? res.data : null);
  if (currentRoute() === 'ekran-karti') ollamaTimer = setTimeout(loadOllama, 5000);
}

function renderOllama(d) {
  const card = $('ollama-card');
  card.hidden = !d?.available;
  if (!d?.available) return;
  $('ollama-meta').textContent = d.version ? `v${d.version}` : '';
  const loadedNames = new Set(d.loaded.map((m) => m.name));
  const loaded = d.loaded.length
    ? h(
        'ul',
        { class: 'oll-loaded' },
        d.loaded.map((m) => {
          const pct = m.size ? Math.round((m.vram / m.size) * 100) : 0;
          const where = pct >= 99 ? t('oll.onGpu') : pct <= 0 ? t('oll.onCpu') : t('oll.split', { pct });
          const left = m.expiresAt ? Math.round((Date.parse(m.expiresAt) - Date.now()) / 1000) : null;
          const unload = button(t('oll.unload'), null, async () => {
            unload.disabled = true;
            await api('/api/ollama/unload', { model: m.name });
            loadOllama();
          });
          const details = [fmtBytes(m.size), where, m.context ? t('oll.context', { n: num0.format(m.context) }) : null, left > 0 && left < 30 * 86400 ? t('oll.expires', { time: fmtDuration(left) }) : null];
          return h('li', null, h('div', null, h('strong', null, m.name), h('span', { class: 'muted small' }, details.filter(Boolean).join(' · '))), unload);
        }),
      )
    : h('p', { class: 'muted' }, t('oll.noneLoaded'));
  const head = [t('oll.cModel'), t('oll.cParams'), t('oll.cQuant'), t('oll.cSize'), t('oll.cModified')];
  const installed = d.installed.length
    ? h(
        'table',
        { class: 'report-table' },
        h('thead', null, h('tr', null, head.map((x) => h('th', null, x)))),
        h(
          'tbody',
          null,
          d.installed.map((m) =>
            h(
              'tr',
              null,
              h('td', null, m.name, loadedNames.has(m.name) ? [' ', tag('ok', 'ok', t('oll.inMemory'))] : null),
              h('td', null, m.parameters ?? '—'),
              h('td', null, m.quantization ?? '—'),
              h('td', { class: 'num' }, m.size ? fmtBytes(m.size) : '—'),
              h('td', null, m.modified ? dateTimeFormat.format(new Date(m.modified)) : '—'),
            ),
          ),
        ),
      )
    : h('p', { class: 'muted' }, t('oll.noneInstalled'));
  fill($('ollama-body'), h('h3', { class: 'oll-sub' }, t('oll.loaded')), loaded, h('h3', { class: 'oll-sub' }, t('oll.installed', { n: d.installed.length })), installed);
}

// ---------- Günlük raporlar ----------

const REPORT_STATUS = { good: ['ok', 'rep.good'], attention: ['warn', 'rep.attention'], critical: ['crit', 'rep.critical'] };
const SEVERITY = { info: ['info', 'ok', 'rep.sevInfo'], warning: ['warn', 'warn', 'rep.sevWarning'], critical: ['crit', 'crit', 'rep.sevCritical'] };
const dayFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
const shortDayFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', weekday: 'short' });
const reportsState = { list: null, selected: null, waitingSince: null };
let reportsTimer = null;
let reportsBuilt = false;

const reportDate = (date) => new Date(`${date}T12:00:00`);

function factTable(title, head, rows) {
  if (!rows?.length) return null;
  return h(
    'div',
    { class: 'report-section' },
    h('h3', null, title),
    h('table', { class: 'report-table' }, h('thead', null, h('tr', null, head.map(([label, , cls]) => h('th', cls ? { class: cls } : null, label)))), h('tbody', null, rows.map((r) => h('tr', null, head.map(([, key, cls]) => h('td', cls ? { class: cls } : null, r[key] ?? '—')))))),
  );
}

function renderReport(r) {
  const detail = $('report-detail');
  const generate = button(t('rep.generate'), r ? null : 'accent', generateReport);
  generate.disabled = Boolean(reportsState.waitingSince);
  const genStatus = h('span', { class: 'save-status', id: 'report-gen-status' }, reportsState.waitingSince ? t('rep.generating') : '');
  // Henüz rapor yokken de "Şimdi oluştur" görünür.
  if (!r) return fill(detail, h('article', { class: 'card' }, h('div', { class: 'report-head' }, h('h2', null, t('nav.reports')), h('div', { class: 'actions' }, genStatus, generate)), placeholder(t('rep.empty'))));
  const f = r.facts ?? {};
  const st = REPORT_STATUS[r.ai?.status];
  const ai = r.ai
    ? [
        h('p', { class: 'report-summary' }, r.ai.summary),
        r.ai.findings.length
          ? h(
              'ul',
              { class: 'findings' },
              r.ai.findings.map((x) => {
                const [kind, ic, label] = SEVERITY[x.severity] ?? SEVERITY.info;
                return h('li', null, tag(kind, ic, t(label)), h('strong', null, x.title), x.evidence ? h('p', null, x.evidence) : null, x.recommendation ? h('p', null, `${t('rep.recommendation')}: ${x.recommendation}`) : null);
              }),
            )
          : null,
      ]
    : h('div', { class: 'status-box' }, h('div', { class: 'row' }, icon('warn'), h('span', null, Object.hasOwn(window.I18N.DICT[window.I18N.lang] ?? {}, `rep.aiError.${r.aiError}`) ? t(`rep.aiError.${r.aiError}`) : t('rep.aiError.other'))));
  const tiles = [
    [f.totals?.lines, 'rep.fLines'],
    [f.totals?.warnings, 'rep.fWarnings'],
    [f.totals?.errors, 'rep.fErrors'],
    [f.ssh?.failures, 'rep.fSsh'],
    [f.sudoFailures, 'rep.fSudo'],
    [f.boots, 'rep.fBoots'],
    [f.updates?.pending, 'rep.fUpdates'],
  ].filter(([v]) => v != null);
  fill(
    detail,
    h(
      'article',
      { class: 'card' },
      h('div', { class: 'report-head' }, h('h2', null, dayFormat.format(reportDate(r.date))), st ? tag(st[0], st[0], t(st[1])) : null, h('div', { class: 'actions' }, genStatus, pdfButton(r), generate)),
      h('p', { class: 'muted small' }, t('rep.meta', { model: r.model ?? '—', time: dateTimeFormat.format(new Date(r.createdAt)), seconds: Math.max(1, Math.round((r.durationMs ?? 0) / 1000)) }), r.reassessedAt ? ` · ${t('rep.reassessed', { time: dateTimeFormat.format(new Date(r.reassessedAt)) })}` : null),
      ai,
      h('div', { class: 'report-section' }, h('h3', null, t('rep.facts')), h('div', { class: 'fact-tiles' }, tiles.map(([v, k]) => h('div', null, h('b', null, num0.format(v)), h('span', null, t(k)))))),
      factTable(t('rep.tFailedUnits'), [[t('rep.cUnit'), 'unit']], (f.failedUnits ?? []).map((unit) => ({ unit }))),
      factTable(t('rep.tServiceFailures'), [[t('rep.cUnit'), 'unit'], [t('rep.cCount'), 'count', 'num']], f.serviceFailures),
      factTable(t('rep.tSshSources'), [[t('rep.cAddress'), 'address'], [t('rep.cCount'), 'count', 'num']], f.ssh?.topSources),
      factTable(t('rep.tSshUsers'), [[t('rep.cUser'), 'user'], [t('rep.cCount'), 'count', 'num']], f.ssh?.topUsers),
      factTable(t('rep.tSshAccepted'), [[t('rep.cLogin'), 'login'], [t('rep.cCount'), 'count', 'num']], f.ssh?.accepted),
      factTable(t('rep.tOom'), [[t('rep.cProcess'), 'process'], [t('rep.cCount'), 'count', 'num']], f.oomKills),
      factTable(t('rep.tDisk'), [[t('rep.cMessage'), 'message', 'sample'], [t('rep.cCount'), 'count', 'num']], f.diskErrors),
      factTable(t('rep.tSmart'), [[t('rep.cDisk'), 'disk']], (f.smartFailing ?? []).map((disk) => ({ disk }))),
      factTable(
        t('rep.tDisks'),
        [[t('rep.cDisk'), 'disk'], [t('rep.cRole'), 'role'], [t('rep.cCounters'), 'counters'], [t('rep.cTrend'), 'trend']],
        (f.disks ?? []).map((d) => ({
          disk: `${d.device}${d.model ? ` · ${d.model}` : ''}`,
          role: t(`rep.role.${d.role}`),
          counters: Object.entries(d.counters ?? {})
            .filter(([, v]) => v > 0)
            .map(([k, v]) => `${t(`rep.counter.${k}`)} ${num0.format(v)}`)
            .join(' · ') || t('rep.noBadSectors'),
          trend: d.trend ? t(`rep.trend.${d.trend}`, { since: d.stableSince ?? '' }) : '—',
        })),
      ),
      factTable(
        t('rep.tGroups', { n: f.groupCount ?? 0 }),
        [[t('rep.cUnit'), 'unit'], [t('rep.cCount'), 'count', 'num'], [t('rep.cMessage'), 'sample', 'sample']],
        f.groups,
      ),
    ),
  );
}

// PDF: tarayıcının yazdırma penceresi yalnızca raporu, A4'e uygun açık renkli bir düzende basar
// ("PDF olarak kaydet"). Önerilen dosya adı sayfa başlığından gelir.
function pdfButton(r) {
  const b = button(t('rep.pdf'), null, () => printReport(r));
  b.prepend(icon('download'));
  b.title = t('rep.pdfHint');
  return b;
}

function printReport(r) {
  const article = $('report-detail').querySelector('article');
  if (!article) return;
  const root = h(
    'div',
    { id: 'print-root' },
    h('div', { class: 'print-head' }, h('strong', null, t('rep.printTitle')), h('span', null, [hostName, dayFormat.format(reportDate(r.date))].filter(Boolean).join(' · '))),
    article.cloneNode(true),
  );
  for (const el of root.querySelectorAll('.actions')) el.remove();
  document.body.append(root);
  document.body.classList.add('print-report');
  const title = document.title;
  document.title = `node-stats-${t('rep.fileWord')}-${hostName ?? 'sunucu'}-${r.date}`;
  const done = () => {
    document.title = title;
    document.body.classList.remove('print-report');
    root.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}

function renderReportDays() {
  const list = reportsState.list ?? [];
  fill(
    $('report-days'),
    list.length
      ? list.map((x) => {
          const b = h('button', { type: 'button', 'aria-current': String(x.date === reportsState.selected) }, h('span', { class: `dot ${REPORT_STATUS[x.status]?.[0] ?? ''}` }), shortDayFormat.format(reportDate(x.date)));
          b.addEventListener('click', () => showReport(x.date));
          return b;
        })
      : h('p', { class: 'muted small' }, t('rep.noReports')),
  );
}

async function showReport(date) {
  reportsState.selected = date;
  renderReportDays();
  const res = await api(`/api/reports/${date}`);
  renderReport(res.ok ? res.data : null);
}

async function loadReports(prefer) {
  if (!reportsBuilt) {
    fill($('reports-root'), h('nav', { class: 'report-days', id: 'report-days', 'aria-label': t('nav.reports') }), h('div', { id: 'report-detail' }));
    reportsBuilt = true;
  }
  const res = await api('/api/reports');
  if (!res.ok) return;
  reportsState.list = res.data.reports;
  const date = prefer ?? (reportsState.list.some((x) => x.date === reportsState.selected) ? reportsState.selected : reportsState.list[0]?.date);
  if (date) await showReport(date);
  else {
    renderReportDays();
    renderReport(null);
  }
}

// "Şimdi oluştur": root yardımcısı rapor servisini başlatır; yeni rapor gelene kadar liste yoklanır.
async function generateReport() {
  reportsState.waitingSince = Date.now();
  const res = await api('/api/actions', { action: 'report' });
  if (!res.ok) {
    reportsState.waitingSince = null;
    const s = $('report-gen-status');
    if (s) s.textContent = t('set.saveFailed');
    return;
  }
  if (reportsState.list?.length) await showReport(reportsState.selected);
  else renderReport(null);
  pollReports();
}

function pollReports() {
  clearTimeout(reportsTimer);
  if (!reportsState.waitingSince || currentRoute() !== 'raporlar') return;
  reportsTimer = setTimeout(async () => {
    const res = await api('/api/reports');
    const fresh = res.ok && res.data.reports.find((x) => x.createdAt > reportsState.waitingSince);
    if (fresh || Date.now() - reportsState.waitingSince > 15 * 60_000) {
      reportsState.waitingSince = null;
      return loadReports(fresh?.date);
    }
    pollReports();
  }, 5000);
}

function enterReports() {
  loadReports();
  pollReports();
}

function leaveReports() {
  clearTimeout(reportsTimer);
}

// ---------- Uzun süreli geçmiş ----------

const HISTORY_RANGES = [
  ['1d', 'histr.range1d'],
  ['7d', 'histr.range7d'],
  ['30d', 'histr.range30d'],
];
const historyTimeLabel = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const historyState = { range: '1d', data: null, iface: null, gpu: null, events: null, eventsFailed: false, filter: 'all', shown: 40 };
const historyCharts = {};
let historyTimer = null;
let historyBuilt = false;

const avg = (values) => {
  const v = values.filter((x) => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const peak = (values) => {
  const v = values.filter((x) => x != null);
  return v.length ? Math.max(...v) : null;
};

function historyCard(id, titleKey, iconName, legend, options) {
  const canvas = h('canvas', { class: 'chart', tabindex: '0', 'aria-label': t(titleKey) });
  const chart = new LineChart(canvas, { ...options, timeLabel: historyTimeLabel });
  historyCharts[id] = chart;
  allCharts.push(chart);
  const meta = h('span', { class: 'card-meta' });
  const tools = h('div', { class: 'card-tools' });
  let start;
  const card = h(
    'article',
    { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon(iconName), h('span', null, t(titleKey))), meta),
    h('div', { class: 'hist-legend' }, h('div', { class: 'legend' }, legend.map(([key, label]) => h('span', null, h('i', { class: `key ${key}` }), label))), tools),
    h('div', { class: 'chart-wrap' }, canvas),
    h('div', { class: 'chart-x' }, (start = h('span', null, '—')), h('span', null, t('common.now'))),
  );
  return { card, chart, meta, tools, start };
}

function buildHistory() {
  const seg = segEl(
    HISTORY_RANGES.map(([v, k]) => [v, t(k)]),
    historyState.range,
    (v) => {
      historyState.range = v;
      historyState.shown = 40;
      loadHistory();
    },
  );
  const cards = [
    historyCard('load', 'histr.load', 'chip', [['s1', t('histr.cpu')], ['s2', t('histr.mem')]], { max: 100, format: pctAxis }),
    historyCard('temp', 'histr.temp', 'target', [['s1', t('histr.cpuTemp')], ['s2', t('histr.diskTemp')]], { format: (v) => `${num0.format(v)} °C` }),
    historyCard('net', 'histr.net', 'globe', [['s1', t('histr.rx')], ['s2', t('histr.tx')]], { format: fmtRate }),
    historyCard('io', 'histr.io', 'disk', [['s1', t('histr.read')], ['s2', t('histr.write')]], { format: fmtRate }),
    historyCard('psi', 'histr.psi', 'clock', [['s1', t('cpu.label')], ['s2', t('mem.label')], ['s3', t('kpi.diskPlain')]], { max: 100, format: pctAxis }),
    historyCard('gpu', 'histr.gpu', 'chip', [['s1', t('histr.gpuUtil')], ['s2', t('histr.gpuMem')]], { max: 100, format: pctAxis }),
  ];
  historyState.cards = Object.fromEntries(cards.map((c, i) => [['load', 'temp', 'net', 'io', 'psi', 'gpu'][i], c]));
  const filter = segEl([['all', t('ev.all')], ['alerts', t('ev.alerts')], ['server', t('ev.server')]], historyState.filter, (v) => {
    historyState.filter = v;
    historyState.shown = 40;
    renderEvents();
  });
  fill(
    $('history-root'),
    h('div', { class: 'hist-toolbar' }, seg.el, h('span', { class: 'muted small', id: 'hist-note' })),
    h('div', { class: 'hist-grid' }, cards.map((c) => c.card)),
    h(
      'article',
      { class: 'card ev-card' },
      h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('list'), h('span', null, t('ev.title'))), h('span', { class: 'card-meta', id: 'ev-meta' }), h('div', { class: 'card-tools' }, filter.el)),
      h('div', { id: 'ev-body' }, placeholder(t('common.loading'))),
    ),
  );
  historyBuilt = true;
}

async function loadHistory() {
  clearTimeout(historyTimer);
  const range = historyState.range;
  const [res, events] = await Promise.all([api(`/api/history?range=${range}`), api(`/api/events?range=${range}`)]);
  if (range !== historyState.range) return;
  historyState.events = events.ok ? events.data.events : null;
  if (res.ok) {
    historyState.data = res.data;
    renderHistory();
  } else {
    $('hist-note').textContent = t('histr.error');
  }
  renderEvents();
  if (currentRoute() === 'gecmis') historyTimer = setTimeout(loadHistory, 60_000);
}

// Ağ ve ekran kartı için seçim kutusu: en çok verisi olan seçenek varsayılandır.
function pickSelect(tools, options, current, onChange) {
  if (options.length < 2) return fill(tools);
  const sel = selectEl(options, current);
  sel.addEventListener('change', () => onChange(sel.value));
  fill(tools, sel);
}

function eventView(e) {
  if (e.type === 'alert') {
    const v = alertView(e);
    return { ...v, detail: e.kind === 'backupStale' ? '' : v.detail, group: 'alerts', level: e.level, icon: e.level === 'crit' ? 'crit' : 'warn' };
  }
  const server = { group: 'server', level: 'info', detail: '' };
  if (e.type === 'boot') {
    const detail = [e.downMs >= 1000 ? t('ev.bootDown', { d: fmtDuration(e.downMs / 1000) }) : null, e.kernel ? t('ev.kernel', { from: e.kernel[0], to: e.kernel[1] }) : null].filter(Boolean).join(' · ');
    if (e.clean === false) return { ...server, level: 'crit', icon: 'power', title: t('ev.bootUnclean'), detail };
    return { ...server, icon: 'power', title: t(e.clean ? 'ev.boot' : 'ev.bootFirst'), detail };
  }
  if (e.type === 'panel') return { ...server, icon: 'refresh', title: t('ev.panel'), detail: `v${e.version[0]} → v${e.version[1]}` };
  if (e.type === 'oom') return { ...server, group: 'alerts', level: 'crit', icon: 'memory', title: t('ev.oom'), detail: t('ev.oomDetail', { n: num0.format(e.count) }), href: '#/gunlukler' };
  if (e.type === 'packages') {
    const counts = [['ev.upgraded', e.upgraded], ['ev.installed', e.installed], ['ev.removed', e.removed]].filter(([, n]) => n).map(([key, n]) => t(key, { n: num0.format(n) }));
    const total = e.upgraded + e.installed + e.removed;
    const names = e.names.slice(0, 5).join(', ');
    return { ...server, icon: 'download', title: t(e.auto ? 'ev.packagesAuto' : 'ev.packages'), detail: `${counts.join(', ')}: ${names}${total > 5 ? '…' : ''}` };
  }
  if (e.type === 'action') return { ...server, level: e.ok ? 'info' : 'warn', icon: e.action === 'reboot' ? 'power' : 'download', title: historyText(e) };
  return { ...server, icon: 'info', title: e.type };
}

const eventDay = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
const eventTime = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });

function eventRow(e) {
  const v = eventView(e);
  const lasted = e.type !== 'alert' ? null : e.end === null ? h('span', { class: 'tag warn' }, t('ev.ongoing')) : h('span', { class: 'muted' }, t('ev.lasted', { d: fmtDuration((e.end - e.t) / 1000) }));
  return h(
    'li',
    { class: v.level },
    h('time', { datetime: new Date(e.t).toISOString() }, eventTime.format(new Date(e.t))),
    icon(v.icon),
    h('div', { class: 'ev-text' }, v.href ? h('a', { href: v.href }, v.title) : h('strong', null, v.title), v.detail ? h('span', { title: v.detail }, v.detail) : null),
    lasted ? h('div', { class: 'ev-side' }, lasted) : null,
  );
}

function renderEvents() {
  const body = $('ev-body');
  if (!body) return;
  const events = historyState.events;
  if (!events) {
    $('ev-meta').textContent = '';
    return fill(body, errorBox(t('ev.error')));
  }
  const list = events.filter((e) => historyState.filter === 'all' || eventView(e).group === historyState.filter);
  $('ev-meta').textContent = list.length ? t('ev.count', { n: num0.format(list.length) }) : '';
  if (!list.length) return fill(body, placeholder(t('ev.empty')));
  const days = new Map();
  for (const e of list.slice(0, historyState.shown)) {
    const day = eventDay.format(new Date(e.t));
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(e);
  }
  const rest = list.length - historyState.shown;
  fill(
    body,
    [...days].map(([day, rows]) => h('section', { class: 'ev-day' }, h('h3', null, day), h('ul', { class: 'ev-list' }, rows.map(eventRow)))),
    rest > 0
      ? button(t('ev.more', { n: num0.format(rest) }), '', () => {
          historyState.shown += 100;
          renderEvents();
        })
      : null,
  );
}

function eventMarks(times, step) {
  if (!times.length) return [];
  const rank = { info: 0, warn: 1, crit: 2 };
  const marks = new Map();
  for (const e of historyState.events ?? []) {
    const i = Math.floor((e.t - times[0]) / step);
    if (i < 0 || i >= times.length) continue;
    const v = eventView(e);
    const mark = marks.get(i) ?? { i, level: 'info', items: [] };
    if (rank[v.level] > rank[mark.level]) mark.level = v.level;
    mark.items.push({ level: v.level, title: v.title });
    marks.set(i, mark);
  }
  return [...marks.values()];
}

function renderHistory() {
  const { points, step } = historyState.data;
  const times = points.map((p) => p.t);
  const capacity = points.length;
  const cards = historyState.cards;
  const has = points.some((p) => p.cpu != null);
  $('hist-note').textContent = has ? `${t('histr.note')} ${t('ev.chartNote')}` : t('histr.empty');
  const marks = eventMarks(times, step);
  const set = (id, series) => cards[id].chart.set({ times, capacity, series, marks });
  const startLabel = times.length ? historyTimeLabel.format(new Date(times[0])) : '—';
  for (const c of Object.values(cards)) c.start.textContent = startLabel;
  const summary = (values, format) => (peak(values) == null ? '' : t('histr.summary', { avg: format(avg(values)), max: format(peak(values)) }));

  const cpu = points.map((p) => p.cpu ?? null);
  set('load', [
    { name: t('histr.cpu'), key: 's1', color: '--series-1', fill: true, values: cpu },
    { name: t('histr.mem'), key: 's2', color: '--series-2', values: points.map((p) => p.mem ?? null) },
  ]);
  cards.load.meta.textContent = summary(cpu, fmtPct);

  const cpuTemp = points.map((p) => p.cpuTemp ?? null);
  set('temp', [
    { name: t('histr.cpuTemp'), key: 's1', color: '--series-1', values: cpuTemp },
    { name: t('histr.diskTemp'), key: 's2', color: '--series-2', values: points.map((p) => p.diskTemp ?? null) },
  ]);
  cards.temp.meta.textContent = summary(cpuTemp, (v) => `${num0.format(v)} °C`);

  const traffic = (name) => points.reduce((s, p) => s + (p.net?.[name]?.[0] ?? 0) + (p.net?.[name]?.[1] ?? 0), 0);
  const ifaces = [...new Set(points.flatMap((p) => Object.keys(p.net ?? {})))].sort((a, b) => traffic(b) - traffic(a));
  if (!ifaces.includes(historyState.iface)) historyState.iface = ifaces[0] ?? null;
  pickSelect(cards.net.tools, ifaces.map((n) => [n, n]), historyState.iface, (v) => {
    historyState.iface = v;
    renderHistory();
  });
  const rx = points.map((p) => p.net?.[historyState.iface]?.[0] ?? null);
  set('net', [
    { name: t('histr.rx'), key: 's1', color: '--series-1', fill: true, values: rx },
    { name: t('histr.tx'), key: 's2', color: '--series-2', values: points.map((p) => p.net?.[historyState.iface]?.[1] ?? null) },
  ]);
  cards.net.meta.textContent = summary(rx, fmtRate);

  const total = (p, i) => {
    const values = Object.values(p.io ?? {}).map((v) => v[i]).filter((v) => v != null);
    return values.length ? values.reduce((a, b) => a + b, 0) : null;
  };
  const read = points.map((p) => total(p, 0));
  set('io', [
    { name: t('histr.read'), key: 's1', color: '--series-1', fill: true, values: read },
    { name: t('histr.write'), key: 's2', color: '--series-2', values: points.map((p) => total(p, 1)) },
  ]);
  cards.io.meta.textContent = t('histr.allDisks');

  const psi = (key) => points.map((p) => p[key] ?? null);
  const psiValues = ['psiCpu', 'psiMem', 'psiIo'].map(psi);
  cards.psi.card.hidden = psiValues.every((v) => peak(v) == null);
  set('psi', [
    { name: t('cpu.label'), key: 's1', color: '--series-1', values: psiValues[0] },
    { name: t('mem.label'), key: 's2', color: '--series-2', values: psiValues[1] },
    { name: t('kpi.diskPlain'), key: 's3', color: '--series-3', values: psiValues[2] },
  ]);

  const gpuNames = Object.fromEntries((lastData?.snapshot?.gpu?.gpus ?? []).map((g) => [g.id, g.name]));
  const gpus = [...new Set(points.flatMap((p) => Object.keys(p.gpu ?? {})))];
  const util = (id) => points.filter((p) => p.gpu?.[id]?.[0] != null).length;
  gpus.sort((a, b) => util(b) - util(a));
  cards.gpu.card.hidden = !gpus.length;
  if (!gpus.includes(historyState.gpu)) historyState.gpu = gpus[0] ?? null;
  pickSelect(cards.gpu.tools, gpus.map((id) => [id, gpuNames[id] ?? id]), historyState.gpu, (v) => {
    historyState.gpu = v;
    renderHistory();
  });
  const gpuUtil = points.map((p) => p.gpu?.[historyState.gpu]?.[0] ?? null);
  set('gpu', [
    { name: t('histr.gpuUtil'), key: 's1', color: '--series-1', fill: true, values: gpuUtil },
    { name: t('histr.gpuMem'), key: 's2', color: '--series-2', values: points.map((p) => p.gpu?.[historyState.gpu]?.[1] ?? null) },
  ]);
  const gpuTemp = points.map((p) => p.gpu?.[historyState.gpu]?.[2] ?? null);
  cards.gpu.meta.textContent = peak(gpuTemp) == null ? summary(gpuUtil, fmtPct) : t('histr.gpuTempMax', { max: num0.format(peak(gpuTemp)) });
}

function enterHistory() {
  if (!historyBuilt) buildHistory();
  loadHistory();
}

function leaveHistory() {
  clearTimeout(historyTimer);
}

// ---------- Yapay zekâ: Ollama sohbeti ve modeller ----------

const CHAT_KEY = 'nodestats-chat';
// Bir mesaj için en fazla bu kadar komut turu yapılır; model döngüye girerse durur.
const MAX_TOOL_ROUNDS = 6;
// Modele geri verilen komut çıktısı bu uzunlukta kesilir (bağlam penceresi dolmasın).
const MAX_TOOL_OUTPUT = 6000;
const FINISHED = ['done', 'rejected', 'error'];
const aiState = { info: null, model: null, think: false, exec: false, execAvailable: false, execUser: null, chatId: null, chats: [], migrate: false, messages: [], streaming: null, bench: {} };
let aiTimer = null;
let aiBuilt = false;
const ai = {};

// Sohbetler sunucuda saklanır; tarayıcıda yalnızca seçimler (model, anahtarlar, açık sohbet) durur.
function loadChat() {
  try {
    const saved = JSON.parse(localStorage.getItem(CHAT_KEY) ?? 'null');
    if (!saved) return;
    aiState.model = typeof saved.model === 'string' ? saved.model : null;
    aiState.think = saved.think === true;
    aiState.exec = saved.exec === true;
    aiState.chatId = typeof saved.chatId === 'string' ? saved.chatId : null;
    // Önceki sürümde tarayıcıda tutulan sohbet bir kez sunucuya taşınır.
    if (!aiState.chatId && Array.isArray(saved.messages) && saved.messages.length) {
      aiState.messages = saved.messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string');
      aiState.migrate = true;
    }
  } catch {
    /* kayıt yoksa boş sohbetle başlanır */
  }
}

function saveChat() {
  try {
    localStorage.setItem(CHAT_KEY, JSON.stringify({ model: aiState.model, think: aiState.think, exec: aiState.exec, chatId: aiState.chatId }));
  } catch {
    /* depolama kapalıysa seçimler bu sekmeyle sınırlı kalır */
  }
}

// Açık sohbeti sunucuya yazar; ilk kayıtta sunucu yeni bir kimlik verir.
async function persistChat() {
  if (!aiState.messages.length) return;
  const messages = aiState.messages.map(({ resolve, passEl, ...m }) => ({ ...m, calls: m.calls?.map(({ resolve: _r, passEl: _p, ...c }) => c) }));
  const res = await api('/api/chats/save', { id: aiState.chatId, model: aiState.model, messages });
  if (res.ok) {
    aiState.chatId = res.data.id;
    saveChat();
    loadChats();
  }
}

async function loadChats() {
  const res = await api('/api/chats');
  if (!res.ok) return;
  aiState.chats = res.data.chats;
  renderChatList();
}

async function openChat(id) {
  if (aiState.streaming) return;
  const res = await api(`/api/chats/${id}`);
  if (!res.ok) {
    if (aiState.chatId === id) newChat();
    return;
  }
  aiState.chatId = id;
  aiState.messages = res.data.messages ?? [];
  // Sayfa kapanırken onay bekleyen ya da çalışan komutlar yarım kalmıştır.
  for (const m of aiState.messages) for (const c of m.calls ?? []) if (!FINISHED.includes(c.state)) c.state = 'rejected';
  saveChat();
  renderChat();
  renderChatList();
}

function newChat() {
  if (aiState.streaming) return;
  aiState.chatId = null;
  aiState.messages = [];
  saveChat();
  renderChat();
  renderChatList();
  ai.input?.focus();
}

const chatTimeFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function renderChatList() {
  if (!ai.list) return;
  fill(
    ai.list,
    aiState.chats.length
      ? aiState.chats.map((c) => {
          const open = h('button', { type: 'button', class: 'chat-item-open', 'aria-current': c.id === aiState.chatId ? 'true' : null }, h('span', { class: 'chat-item-title' }, c.title || t('ai.untitled')), h('span', { class: 'muted small' }, chatTimeFormat.format(new Date(c.updatedAt))));
          open.addEventListener('click', () => openChat(c.id));
          const del = h('button', { type: 'button', class: 'chat-item-del', title: t('ai.deleteChat'), 'aria-label': t('ai.deleteChat') }, '×');
          del.addEventListener('click', async () => {
            if (!(await confirmDialog(t('ai.deleteChatTitle'), c.title || t('ai.untitled'), t('ai.delete')))) return;
            await api('/api/chats/delete', { id: c.id });
            if (c.id === aiState.chatId) newChat();
            loadChats();
          });
          return h('div', { class: 'chat-item' }, open, del);
        })
      : h('p', { class: 'muted small' }, t('ai.noChats')),
  );
}

function chatStats(stats) {
  if (!stats?.generateRate) return null;
  return t('ai.stats', { n: num0.format(stats.generated ?? 0), rate: num1.format(stats.generateRate) });
}

// Modelin gördüğü komut sonucu.
function toolText(c) {
  if (c.state === 'rejected') return t('ai.toolRejected');
  if (c.state === 'error' || !c.result) return t('ai.toolFailed');
  const { code, output, truncated, timedOut } = c.result;
  const notes = [timedOut ? t('ai.timedOut') : null, truncated || output.length > MAX_TOOL_OUTPUT ? t('ai.truncated') : null].filter(Boolean);
  return `exit code ${code}${notes.length ? ` (${notes.join(', ')})` : ''}\n${output.slice(0, MAX_TOOL_OUTPUT)}`;
}

// Ekrandaki sohbetten Ollama'ya giden geçmiş: komut çağrıları ve sonuçları dahil, hatalı yanıtlar hariç.
function apiMessages() {
  const out = [];
  for (const m of aiState.messages) {
    if (m.role === 'user') {
      out.push({ role: 'user', content: m.content });
      continue;
    }
    const done = (m.calls ?? []).filter((c) => FINISHED.includes(c.state));
    if (!m.content && !done.length) continue;
    out.push({ role: 'assistant', content: m.content, ...(done.length && { tool_calls: done.map((c) => ({ function: { name: 'run_command', arguments: { command: c.command } } })) }) });
    for (const c of done) out.push({ role: 'tool', content: toolText(c) });
  }
  return out;
}

const CALL_STATE = {
  auto: ['info', 'list', 'ai.autoRun'],
  approval: ['warn', 'warn', 'ai.needsApproval'],
  running: ['info', 'clock', 'ai.running'],
  rejected: ['', 'off', 'ai.rejected'],
  error: ['crit', 'crit', 'ai.execFailed'],
};

// Root olarak çalıştırılabilecek komut: "&&" ile bağlı en fazla 4 basit adım (panel aynı kuralı uygular).
const canRunAsRoot = (command) => {
  const steps = command.split('&&').map((s) => s.trim());
  return steps.length <= 4 && steps.every((s) => s && !/[;&><`$(){}\\!*?[\]~|\n\r]/.test(s) && /^(sudo\s+)?[^-\s=]/.test(s) && !/^sudo\s*$/.test(s));
};
// Genelde root isteyen komutlar: "sudo ile çalıştır" bunlarda kendiliğinden işaretli gelir.
const ROOT_HINT = /(^|&&)\s*(sudo\s|apt(-get)?\s+(install|remove|purge|update|upgrade|full-upgrade|autoremove|dist-upgrade)\b|dpkg\s+-(i|r|P)\b|snap\s+(install|remove|refresh)\b|systemctl\s+(start|stop|restart|reload|enable|disable|mask|unmask|daemon-reload)\b|service\s|(u?mount|reboot|shutdown|poweroff|useradd|usermod|userdel|ufw|modprobe|update-grub|update-initramfs)\b)/;

function approvalEl(c) {
  const run = button(t('ai.run'), 'accent', () => c.resolve?.({ approved: true, password: c.asRoot ? (c.passEl?.value ?? null) : null }));
  const reject = button(t('ai.reject'), null, () => c.resolve?.({ approved: false }));
  const rootable = canRunAsRoot(c.command);
  c.asRoot ??= rootable && ROOT_HINT.test(c.command);
  const root = switchEl(c.asRoot, t('ai.asRoot'));
  root.input.disabled = !rootable;
  root.input.addEventListener('change', () => {
    c.asRoot = root.input.checked;
    renderChat();
  });
  // Yeniden çizimde yazılan şifre kaybolmasın diye alan komutla birlikte bellekte tutulur (kaydedilmez);
  // düğmesi her çizimde yenilendiği için olaylar o anki "Çalıştır" düğmesine bağlanır.
  let pass = null;
  if (c.asRoot) {
    c.passEl ??= h('input', { type: 'password', class: 'input', autocomplete: 'off', placeholder: t('ai.sudoPassword'), 'aria-label': t('ai.sudoPassword') });
    pass = c.passEl;
    pass.oninput = () => (run.disabled = !pass.value);
    pass.onkeydown = (e) => {
      if (e.key === 'Enter' && pass.value) run.click();
    };
    run.disabled = !pass.value;
  }
  const needsRootButCant = !rootable && ROOT_HINT.test(c.command);
  return h(
    'div',
    { class: 'chat-cmd-approve' },
    rootable ? root.el : null,
    pass ? h('div', { class: 'muted small' }, t('ai.sudoHint')) : null,
    pass && plainConnection() ? h('p', { class: 'card-error' }, icon('warn'), h('span', null, t('ai.sudoPlain'))) : null,
    needsRootButCant ? errorBox(t('ai.sudoForm')) : null,
    h('div', { class: 'chat-cmd-actions' }, pass, run, reject),
  );
}

function callEl(c) {
  let state = CALL_STATE[c.state === 'pending' ? 'auto' : c.state];
  if (c.state === 'done') state = c.result.code === 0 ? ['ok', 'ok', 'ai.done'] : ['crit', 'crit', 'ai.failedCode'];
  const out = c.result
    ? h('details', { class: 'chat-cmd-out', open: c.open === true }, h('summary', null, t('ai.output', { code: c.result.code })), h('pre', null, c.result.output || t('ai.noOutput')))
    : null;
  out?.addEventListener('toggle', () => (c.open = out.open));
  return h(
    'div',
    { class: 'chat-cmd' },
    h('div', { class: 'chat-cmd-head' }, h('code', null, c.command), state ? tag(state[0], state[1], t(state[2], { code: c.result?.code })) : null),
    c.reason ? h('div', { class: 'muted small' }, c.reason) : null,
    c.state === 'approval' ? approvalEl(c) : null,
    c.state === 'error' && c.error ? errorBox(t(EXEC_ERRORS[c.error] ?? 'ai.execFailed')) : null,
    out,
  );
}

function messageEl(m) {
  const body = m.content ? h('div', { class: 'chat-text' }, m.content) : null;
  const thinking = m.thinking ? h('details', { class: 'chat-think' }, h('summary', null, t('ai.thinking')), h('div', { class: 'chat-text' }, m.thinking)) : null;
  const calls = m.calls?.length ? h('div', { class: 'chat-cmds' }, m.calls.map(callEl)) : null;
  const stats = m.stats ? h('div', { class: 'muted small' }, chatStats(m.stats)) : null;
  const error = m.error ? errorBox(t(m.error)) : null;
  return h('div', { class: `chat-msg ${m.role}` }, h('div', { class: 'chat-role' }, m.role === 'user' ? t('ai.you') : m.model ?? t('ai.assistant')), thinking, body, calls, stats, error);
}

function renderChat() {
  const log = ai.log;
  const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  fill(log, aiState.messages.length ? aiState.messages.map(messageEl) : h('p', { class: 'placeholder' }, t('ai.empty')));
  if (nearBottom || aiState.streaming) log.scrollTop = log.scrollHeight;
  ai.send.textContent = t(aiState.streaming ? 'ai.stop' : 'ai.send');
  ai.send.className = `btn ${aiState.streaming ? 'btn-danger' : 'btn-accent'}`;
  ai.input.disabled = Boolean(aiState.streaming);
  ai.clear.disabled = Boolean(aiState.streaming) || !aiState.messages.length;
}

const EXEC_ERRORS = { sudo_form: 'ai.sudoForm', exec_unavailable: 'ai.errExecUnavailable' };
const CHAT_ERRORS = { not_found: 'ai.errNotFound', no_tools: 'ai.errNoTools', exec_unavailable: 'ai.errExecUnavailable' };

// Bir model yanıtını akış olarak okur. Hata ya da durdurma olursa false döner.
async function streamReply(reply, signal) {
  try {
    const res = await fetch(new URL('/api/ollama/chat', window.location.origin), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: reply.model, messages: apiMessages(), think: aiState.think, tools: aiState.exec && aiState.execAvailable }),
      signal,
    });
    if (res.status === 401) return window.location.replace(`/login${window.location.hash}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      reply.error = CHAT_ERRORS[data.code] ?? 'ai.errFailed';
      return false;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.t) reply.content += msg.t;
        if (msg.th) reply.thinking += msg.th;
        if (msg.calls) reply.calls = msg.calls.map((c) => ({ command: c.command, reason: c.reason, auto: c.auto === true, state: 'pending' }));
        if (msg.done) reply.stats = msg.stats;
        if (msg.error) reply.error = 'ai.errFailed';
      }
      renderChat();
    }
  } catch {
    if (signal.aborted) reply.stopped = true;
    else reply.error = 'ai.errFailed';
  }
  if (reply.stopped && reply.content) reply.content += ` ${t('ai.stoppedMark')}`;
  if (!reply.content && !reply.calls && !reply.error) reply.error = reply.stopped ? 'ai.stopped' : 'ai.errFailed';
  return !reply.error && !reply.stopped;
}

// Okuma komutları hemen çalışır; diğerleri "Çalıştır" ya da "Reddet" düğmesini bekler.
async function runCall(c, signal) {
  let password = null;
  if (!c.auto) {
    c.state = 'approval';
    renderChat();
    const decision = await new Promise((resolve) => {
      c.resolve = resolve;
      signal.addEventListener('abort', () => resolve({ approved: false }), { once: true });
    });
    delete c.resolve;
    delete c.passEl;
    if (!decision.approved) {
      c.state = 'rejected';
      return;
    }
    password = decision.password || null;
  }
  c.state = 'running';
  renderChat();
  // Şifre yalnızca bu isteğe eklenir; sohbet kaydına, modele ya da tarayıcı depolamasına girmez.
  const res = await api('/api/ai/exec', { command: c.command, approved: !c.auto, ...(password && { sudoPassword: password }) });
  password = null;
  if (res.ok) {
    c.state = 'done';
    c.result = res.data;
  } else {
    c.state = 'error';
    c.error = res.data.code;
  }
}

async function sendChat() {
  if (aiState.streaming) return aiState.streaming.abort();
  const text = ai.input.value.trim();
  if (!text || !aiState.model) return;
  ai.input.value = '';
  aiState.messages.push({ role: 'user', content: text });
  const controller = new AbortController();
  aiState.streaming = controller;
  renderChat();
  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const reply = { role: 'assistant', content: '', thinking: '', model: aiState.model };
      aiState.messages.push(reply);
      if (!(await streamReply(reply, controller.signal)) || !reply.calls?.length) break;
      for (const c of reply.calls) {
        if (controller.signal.aborted) c.state = 'rejected';
        else await runCall(c, controller.signal);
        renderChat();
      }
      if (controller.signal.aborted) break;
    }
  } finally {
    aiState.streaming = null;
    renderChat();
    ai.input.focus();
    await persistChat();
  }
}

function updateExecSwitch() {
  if (!ai.exec) return;
  ai.exec.input.disabled = !aiState.execAvailable;
  ai.exec.set(aiState.exec && aiState.execAvailable);
  ai.exec.el.title = aiState.execAvailable ? t('ai.execHint', { user: aiState.execUser ?? '?' }) : t('ai.execUnavailable');
}

function buildAi() {
  loadChat();
  ai.model = h('select', { class: 'select', 'aria-label': t('ai.model') });
  ai.model.addEventListener('change', () => {
    aiState.model = ai.model.value;
    saveChat();
  });
  const think = switchEl(aiState.think, t('ai.think'));
  think.input.addEventListener('change', () => {
    aiState.think = think.input.checked;
    saveChat();
  });
  ai.exec = switchEl(aiState.exec, t('ai.exec'));
  ai.exec.input.addEventListener('change', () => {
    aiState.exec = ai.exec.input.checked;
    saveChat();
  });
  updateExecSwitch();
  ai.clear = button(t('ai.newChat'), null, newChat);
  ai.list = h('nav', { class: 'chat-list', 'aria-label': t('ai.chats') });
  ai.log = h('div', { class: 'chat-log', 'aria-live': 'polite' });
  ai.input = h('textarea', { class: 'input chat-input', rows: '3', placeholder: t('ai.placeholder'), 'aria-label': t('ai.placeholder') });
  ai.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendChat();
    }
  });
  ai.send = button(t('ai.send'), 'accent', sendChat);
  const chatCard = h(
    'article',
    { class: 'card chat-card' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('chip'), h('span', null, t('ai.chat'))), h('div', { class: 'chat-tools' }, ai.model, ai.exec.el, think.el, ai.clear)),
    h('div', { class: 'chat-body' }, ai.list, h('div', { class: 'chat-main' }, ai.log, h('div', { class: 'chat-compose' }, ai.input, ai.send))),
  );

  ai.pullInput = inputEl('text', '', { placeholder: t('ai.pullPlaceholder'), 'aria-label': t('ai.pullPlaceholder'), spellcheck: 'false', autocomplete: 'off' });
  ai.pullButton = button(t('ai.pull'), 'accent', startPull);
  ai.pullInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') startPull();
  });
  ai.pullStatus = h('div', { class: 'pull-status' });
  ai.models = h('div');
  const modelsCard = h(
    'article',
    { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('download'), h('span', null, t('ai.models'))), (ai.meta = h('span', { class: 'card-meta' }))),
    h('div', { class: 'pull-row' }, ai.pullInput, ai.pullButton),
    h('p', { class: 'muted small' }, t('ai.pullHint')),
    ai.pullStatus,
    ai.models,
  );
  fill($('ai-root'), h('div', { class: 'ai-grid' }, chatCard, modelsCard));
  aiBuilt = true;
  renderChat();
  if (aiState.migrate) {
    aiState.migrate = false;
    persistChat();
  } else if (aiState.chatId) {
    openChat(aiState.chatId);
  }
  loadChats();
}

async function startPull() {
  const model = ai.pullInput.value.trim();
  if (!model) return;
  ai.pullButton.disabled = true;
  const res = await api('/api/ollama/pull', { model });
  ai.pullButton.disabled = false;
  if (res.ok) ai.pullInput.value = '';
  else fill(ai.pullStatus, errorBox(t(res.data.code === 'busy' ? 'ai.pullBusy' : 'ai.pullInvalid')));
  loadAi();
}

// Biten indirme kısa süre "İndirildi" olarak görünür, sonra kaybolur (model zaten listede).
// Hata kutusu kapatılana ya da 10 dakika geçene kadar kalır.
const PULL_DONE_MS = 8000;
function renderPull(p) {
  if (!p || p.startedAt === aiState.pullDismissed) return fill(ai.pullStatus);
  // Süre tarayıcının saatiyle, bitişin ilk görüldüğü andan ölçülür (sunucu saati farklı olabilir).
  // Sayfa açıldığında zaten bitmiş bir indirme (çalışırken görülmemiş) gösterilmez; hata gösterilir.
  if (!p.done) aiState.pullSeen = p.startedAt;
  if (p.done && aiState.pullDoneKey !== p.startedAt) {
    aiState.pullDoneKey = p.startedAt;
    aiState.pullDoneAt = aiState.pullSeen === p.startedAt || p.error ? Date.now() : 0;
  }
  const doneFor = p.done ? Date.now() - aiState.pullDoneAt : 0;
  if (p.done && doneFor > (p.error ? 10 * 60_000 : PULL_DONE_MS)) return fill(ai.pullStatus);
  const pct = p.total ? Math.round((p.completed / p.total) * 100) : null;
  const head = h('div', { class: 'pull-head' }, h('strong', null, p.model), h('span', { class: 'muted small' }, p.done ? '' : pct != null ? `${pct}% · ${fmtBytes(p.completed)} / ${fmtBytes(p.total)}` : p.status));
  if (p.done) {
    if (!p.error) {
      clearTimeout(aiState.pullHide);
      aiState.pullHide = setTimeout(() => renderPull(aiState.info?.pull), PULL_DONE_MS - doneFor + 50);
      return fill(ai.pullStatus, h('div', { class: 'pull-head' }, h('strong', null, p.model), tag('ok', 'ok', t('ai.pullDone'))));
    }
    const close = h('button', { type: 'button', class: 'chat-item-del pull-close', title: t('ai.close'), 'aria-label': t('ai.close') }, '×');
    close.addEventListener('click', () => {
      aiState.pullDismissed = p.startedAt;
      fill(ai.pullStatus);
    });
    return fill(ai.pullStatus, h('div', { class: 'pull-head' }, h('strong', null, p.model), close), errorBox(t(`ai.pullErr.${['not_found', 'cancelled', 'stalled'].includes(p.error) ? p.error : 'other'}`)));
  }
  const cancel = button(t('ai.cancel'), null, async () => {
    cancel.disabled = true;
    await api('/api/ollama/pull/cancel', {});
    loadAi();
  });
  fill(ai.pullStatus, head, meter(pct ?? 0, 101, 101), h('div', { class: 'pull-actions' }, cancel));
}

// Ollama kitaplığındaki bazı yaygın modeller ve yaklaşık indirme boyutları (GB, Q4 sürümleri).
const SUGGESTED_MODELS = [
  ['qwen3:4b', 2.5, 'ai.sugFast'],
  ['gemma3:4b', 3.3, 'ai.sugFast'],
  ['llama3.1:8b', 4.9, 'ai.sugGeneral'],
  ['qwen3:8b', 5.2, 'ai.sugGeneral'],
  ['deepseek-r1:8b', 5.2, 'ai.sugReason'],
  ['gemma3:12b', 8.1, 'ai.sugGeneral'],
  ['phi4:14b', 9.1, 'ai.sugReason'],
  ['qwen3:14b', 9.3, 'ai.sugGeneral'],
  ['qwen2.5-coder:14b', 9.0, 'ai.sugCode'],
  ['mistral-small3.2:24b', 15, 'ai.sugGeneral'],
  ['gemma3:27b', 17, 'ai.sugGeneral'],
  ['qwen3:32b', 20, 'ai.sugGeneral'],
];
const GB = 1e9;
// Model ve bağlam belleği için yaklaşık pay: model dosyası + 1,5 GB ekran kartına sığmalı.
const VRAM_HEADROOM = 1.5 * GB;

// En büyük ayrık ekran kartının belleği (bayt); paylaşımlı bellekli tümleşik kartlar sayılmaz.
function gpuVram() {
  const sizes = (lastData?.snapshot?.gpu?.gpus ?? []).filter((g) => !g.sharedMemory && g.memoryTotal).map((g) => g.memoryTotal);
  return sizes.length ? Math.max(...sizes) : null;
}

function fitTag(size, vram) {
  if (!vram || !size) return null;
  return size + VRAM_HEADROOM <= vram ? tag('ok', 'ok', t('ai.fitsGpu')) : tag('warn', 'warn', t('ai.partlyCpu'));
}

function suggestionsEl(installed, vram) {
  if (!vram) return null;
  const have = new Set(installed.map((m) => m.name));
  const list = SUGGESTED_MODELS.filter(([name, gb]) => !have.has(name) && gb * GB + VRAM_HEADROOM <= vram).reverse().slice(0, 6);
  if (!list.length) return null;
  return h(
    'div',
    { class: 'model-suggest' },
    h('h3', { class: 'oll-sub' }, t('ai.suggested', { gb: num0.format(vram / 1024 ** 3) })),
    h(
      'ul',
      { class: 'model-list' },
      list.map(([name, gb, kind]) => {
        const get = button(t('ai.pull'), null, () => {
          ai.pullInput.value = name;
          startPull();
        });
        get.disabled = Boolean(aiState.info?.pull && !aiState.info.pull.done);
        return h('li', null, h('div', { class: 'model-main' }, h('div', null, h('strong', null, name), h('div', { class: 'muted small' }, `${t(kind)} · ~${num1.format(gb)} GB`)), h('div', { class: 'model-actions' }, get)));
      }),
    ),
    h('p', { class: 'muted small' }, t('ai.suggestedHint')),
  );
}

function renderModels(d) {
  ai.meta.textContent = d.version ? `Ollama v${d.version}` : 'Ollama';
  const names = d.installed.map((m) => m.name);
  const current = aiState.model && names.includes(aiState.model) ? aiState.model : (d.loaded[0]?.name ?? names[0] ?? null);
  if (current !== aiState.model || ai.model.options.length !== names.length) {
    aiState.model = current;
    fill(ai.model, names.length ? names.map((n) => h('option', { value: n }, n)) : h('option', { value: '' }, t('ai.noModels')));
    ai.model.value = current ?? '';
  }
  ai.send.disabled = !current && !aiState.streaming;
  const loaded = new Set(d.loaded.map((m) => m.name));
  const vram = gpuVram();
  const suggestions = suggestionsEl(d.installed, vram);
  if (!d.installed.length) return fill(ai.models, h('p', { class: 'muted' }, t('oll.noneInstalled')), suggestions);
  fill(
    ai.models,
    h(
      'ul',
      { class: 'model-list' },
      d.installed.map((m) => {
        const bench = aiState.bench[m.name];
        const benchBtn = button(t('ai.bench'), null, async () => {
          aiState.bench[m.name] = { running: true };
          renderModels(d);
          const res = await api('/api/ollama/bench', { model: m.name });
          aiState.bench[m.name] = res.ok ? res.data : { error: true };
          renderModels(aiState.info);
        });
        benchBtn.disabled = Boolean(bench?.running);
        const del = button(t('ai.delete'), 'danger', async () => {
          if (!(await confirmDialog(t('ai.deleteTitle', { model: m.name }), t('ai.deleteText'), t('ai.delete')))) return;
          del.disabled = true;
          await api('/api/ollama/delete', { model: m.name });
          loadAi();
        });
        const info = [m.parameters, m.quantization, m.size ? fmtBytes(m.size) : null].filter(Boolean).join(' · ');
        let benchText = null;
        if (bench?.running) benchText = h('div', { class: 'muted small' }, t('ai.benchRunning'));
        else if (bench?.error) benchText = errorBox(t('ai.benchFailed'));
        else if (bench) {
          benchText = h(
            'div',
            { class: 'bench' },
            h('span', null, h('strong', null, num1.format(bench.generateRate ?? 0)), ` ${t('ai.tokPerSec')}`),
            h('span', { class: 'muted small' }, t('ai.benchDetail', { prompt: num0.format(bench.promptRate ?? 0), load: num1.format((bench.loadMs ?? 0) / 1000) })),
          );
        }
        return h(
          'li',
          null,
          h('div', { class: 'model-main' }, h('div', null, h('strong', null, m.name), loaded.has(m.name) ? [' ', tag('ok', 'ok', t('oll.inMemory'))] : null, h('div', { class: 'muted small' }, info), h('div', { class: 'model-tags' }, fitTag(m.size, vram))), h('div', { class: 'model-actions' }, benchBtn, del)),
          benchText,
        );
      }),
    ),
    suggestions,
  );
}

async function loadAi() {
  clearTimeout(aiTimer);
  const [res, term] = await Promise.all([api('/api/ollama'), api('/api/terminal')]);
  const d = res.ok ? res.data : null;
  aiState.execAvailable = term.ok && term.data.execAvailable === true;
  aiState.execUser = term.ok ? term.data.user : null;
  updateExecSwitch();
  if (!d?.available) {
    fill($('ai-root'), h('article', { class: 'card' }, errorBox(t('ai.unavailable'))));
    aiBuilt = false;
  } else {
    if (!aiBuilt) buildAi();
    aiState.info = d;
    renderModels(d);
    renderPull(d.pull);
  }
  const pulling = d?.pull && !d.pull.done;
  if (currentRoute() === 'yapay-zeka') aiTimer = setTimeout(loadAi, pulling ? 1500 : 10_000);
}

function enterAi() {
  loadAi();
}

function leaveAi() {
  clearTimeout(aiTimer);
}

// ---------- Terminal ----------

let terminalTimer = null;
let terminalFrame = null;

// Şifrelenmemiş bağlantı uyarısı: Tailscale (100.64.0.0/10) ve bu makine kendi içinde güvenli sayılır.
function plainConnection() {
  if (window.location.protocol === 'https:') return false;
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return false;
  const m = /^100\.(\d+)\./.exec(host);
  return !(m && Number(m[1]) >= 64 && Number(m[1]) <= 127);
}

async function loadTerminal() {
  clearTimeout(terminalTimer);
  const [term, settings] = await Promise.all([api('/api/terminal'), api('/api/settings')]);
  const system = settings.ok ? settings.data.system : null;
  const configured = system?.settings?.terminal ?? { enabled: false, user: '' };
  const root = $('terminal-root');
  if (term.data.available) {
    if (!terminalFrame) {
      terminalFrame = h('iframe', { class: 'term-frame', src: '/terminal', title: t('term.title') });
    }
    const disable = button(t('term.disable'), 'danger', async () => {
      if (!(await confirmDialog(t('term.disableTitle'), t('term.disableText'), t('term.disable')))) return;
      disable.disabled = true;
      await api('/api/system', { terminal: { enabled: false, user: configured.user } });
      terminalFrame?.remove();
      terminalFrame = null;
      terminalTimer = setTimeout(loadTerminal, 3000);
    });
    if (!root.contains(terminalFrame)) {
      fill(
        root,
        h(
          'article',
          { class: 'card term-card' },
          h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('kernel'), h('span', null, t('term.title'))), h('span', { class: 'card-meta' }, configured.user ? t('term.user', { user: configured.user }) : '')),
          plainConnection() ? h('p', { class: 'card-error' }, icon('warn'), h('span', null, t('term.plainWarning'))) : null,
          terminalFrame,
          h('div', { class: 'term-foot' }, h('span', { class: 'muted small' }, t('term.idleHint', { m: term.data.idleMinutes })), disable),
        ),
      );
    }
    return;
  }
  terminalFrame = null;
  const users = system?.platform?.terminalUsers ?? [];
  const supported = system?.platform?.terminal === true;
  const waiting = configured.enabled;
  const userSel = selectEl(users.map((u) => [u, u]), users.includes(configured.user) ? configured.user : users[0] ?? '');
  const status = h('p', { class: 'muted small' });
  const enable = button(t('term.enable'), 'accent', async () => {
    enable.disabled = true;
    status.textContent = t('term.enabling');
    const res = await api('/api/system', { terminal: { enabled: true, user: userSel.value } });
    if (!res.ok) {
      enable.disabled = false;
      status.textContent = t('term.enableFailed');
      return;
    }
    terminalTimer = setTimeout(loadTerminal, 2000);
  });
  enable.disabled = !supported || !users.length;
  fill(
    root,
    h(
      'article',
      { class: 'card term-setup' },
      h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('kernel'), h('span', null, t('term.title')))),
      h('p', null, t('term.intro')),
      !system ? errorBox(t('term.noHelper')) : !supported ? errorBox(t('term.unsupported')) : null,
      h('div', { class: 'form-rows' }, formRow(t('term.userLabel'), userSel, t('term.userHint'))),
      h('div', { class: 'form-actions' }, enable),
      waiting ? h('p', { class: 'muted small' }, t('term.enabling')) : status,
    ),
  );
  if (waiting && currentRoute() === 'terminal') terminalTimer = setTimeout(loadTerminal, 2000);
}

function enterTerminal() {
  loadTerminal();
}

function leaveTerminal() {
  clearTimeout(terminalTimer);
}

// ---------- İnternet hız testi (Ağ sayfası) ----------

const speed = { timer: null, built: false, data: null };

function buildSpeed() {
  speed.run = button(t('speed.run'), 'accent', async () => {
    speed.run.disabled = true;
    const res = await api('/api/speedtest', {});
    if (!res.ok && res.data.code !== 'busy') speed.run.disabled = false;
    loadSpeed();
  });
  speed.schedule = selectEl(
    [0, 1, 3, 6, 12, 24].map((hrs) => [hrs, hrs ? t('speed.every', { h: hrs }) : t('speed.off')]),
    0,
  );
  speed.schedule.addEventListener('change', async () => {
    await api('/api/settings', { speedtestHours: Number(speed.schedule.value) });
    loadSpeed();
  });
  speed.live = h('div', { class: 'speed-live' });
  speed.tiles = h('div', { class: 'fact-tiles' });
  const canvas = h('canvas', { class: 'chart short', tabindex: '0', 'aria-label': t('speed.chart') });
  speed.chart = new LineChart(canvas, { format: (v) => `${num0.format(v)} Mbps`, timeLabel: historyTimeLabel });
  allCharts.push(speed.chart);
  speed.chartWrap = h('div', null, h('div', { class: 'legend' }, h('span', null, h('i', { class: 'key s1' }), t('speed.download')), h('span', null, h('i', { class: 'key s2' }), t('speed.upload'))), h('div', { class: 'chart-wrap' }, canvas));
  speed.table = h('div');
  fill(
    $('speed-body'),
    h('div', { class: 'speed-head' }, speed.run, h('label', { class: 'speed-sched' }, h('span', { class: 'muted small' }, t('speed.schedule')), speed.schedule)),
    speed.live,
    speed.tiles,
    speed.chartWrap,
    speed.table,
    h('p', { class: 'muted small' }, t('speed.note')),
  );
  speed.built = true;
}

const PHASES = { ping: 'speed.phasePing', download: 'speed.phaseDown', upload: 'speed.phaseUp' };

function renderSpeed(d) {
  if (!speed.built) buildSpeed();
  speed.run.disabled = d.running;
  if (document.activeElement !== speed.schedule) speed.schedule.value = String(d.scheduleHours ?? 0);
  fill(
    speed.live,
    d.running ? h('div', { class: 'speed-running' }, tag('info', 'clock', t(PHASES[d.phase] ?? 'speed.phasePing')), d.progress != null ? h('strong', null, `${num1.format(d.progress)} Mbps`) : null) : null,
    !d.running && d.error ? errorBox(t(d.error === 'rate_limited' ? 'speed.rateLimited' : 'speed.failed')) : null,
  );
  const list = d.history ?? [];
  const last = list.at(-1);
  $('speed-meta').textContent = last ? t('speed.lastAt', { time: dateTimeFormat.format(new Date(last.time)), server: last.colo ? `Cloudflare · ${last.colo}` : 'Cloudflare' }) : '';
  fill(
    speed.tiles,
    last
      ? [
          [`${num1.format(last.download)} Mbps`, 'speed.download'],
          [`${num1.format(last.upload)} Mbps`, 'speed.upload'],
          [`${num1.format(last.ping)} ms`, 'speed.ping'],
          [last.jitter == null ? '—' : `${num1.format(last.jitter)} ms`, 'speed.jitter'],
        ].map(([v, k]) => h('div', null, h('b', null, v), h('span', null, t(k))))
      : h('p', { class: 'muted' }, t('speed.none')),
  );
  speed.chartWrap.hidden = list.length < 2;
  if (list.length >= 2) {
    speed.chart.set({
      times: list.map((r) => r.time),
      capacity: list.length,
      series: [
        { name: t('speed.download'), key: 's1', color: '--series-1', fill: true, values: list.map((r) => r.download) },
        { name: t('speed.upload'), key: 's2', color: '--series-2', values: list.map((r) => r.upload) },
      ],
    });
  }
  const recent = list.slice(-8).reverse();
  fill(
    speed.table,
    recent.length
      ? table(
          [[t('speed.when')], [t('speed.download'), 'num'], [t('speed.upload'), 'num'], [t('speed.ping'), 'num'], [t('speed.how')]],
          recent.map((r) =>
            h(
              'tr',
              null,
              h('td', null, dateTimeFormat.format(new Date(r.time))),
              h('td', { class: 'num' }, `${num1.format(r.download)} Mbps`),
              h('td', { class: 'num' }, `${num1.format(r.upload)} Mbps`),
              h('td', { class: 'num' }, `${num1.format(r.ping)} ms`),
              h('td', { class: 'muted small' }, t(r.trigger === 'scheduled' ? 'speed.scheduled' : 'speed.manual')),
            ),
          ),
        )
      : null,
  );
}

const traffic = { data: null, range: 'daily', iface: '*', selected: null, timer: null, built: false, chart: null, seg: null, select: null };
const trafficHour = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
const trafficHourLong = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const trafficDay = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
const trafficDayLong = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
const trafficMonth = new Intl.DateTimeFormat(locale, { month: 'short' });
const trafficMonthLong = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });

function trafficLabels(item, range) {
  if (range === 'hourly') {
    const d = new Date(item.t);
    return [trafficHour.format(d), `${trafficHourLong.format(d)} – ${trafficHour.format(new Date(item.t + 3_600_000))}`];
  }
  if (range === 'daily') {
    const d = new Date(`${item.key}T12:00:00`);
    return [trafficDay.format(d), trafficDayLong.format(d)];
  }
  const d = new Date(`${item.key}-15T12:00:00`);
  return [trafficMonth.format(d), trafficMonthLong.format(d)];
}

function trafficPair(item, iface, physical) {
  if (iface !== '*') return item.ifaces[iface] ?? [0, 0];
  return Object.entries(item.ifaces).reduce((acc, [name, [rx, tx]]) => (physical.has(name) ? [acc[0] + rx, acc[1] + tx] : acc), [0, 0]);
}

function sumItems(items, iface, physical) {
  return items.reduce((acc, it) => {
    const [rx, tx] = trafficPair(it, iface, physical);
    return [acc[0] + rx, acc[1] + tx];
  }, [0, 0]);
}

function buildTraffic() {
  if (traffic.built) return;
  traffic.built = true;
  const canvas = h('canvas', { class: 'chart', tabindex: '0', 'aria-label': t('traffic.chart') });
  traffic.chart = new BarChart(canvas, { format: fmtBytes, onSelect: (i) => ((traffic.selected = i), renderTrafficDetail()) });
  allCharts.push(traffic.chart);
  traffic.seg = segEl(
    [
      ['hourly', t('traffic.hourly')],
      ['daily', t('traffic.daily')],
      ['monthly', t('traffic.monthly')],
    ],
    traffic.range,
    (v) => {
      traffic.range = v;
      traffic.selected = null;
      renderTraffic();
    },
  );
  traffic.seg.el.setAttribute('aria-label', t('traffic.range'));
  traffic.select = h('select', { class: 'select', 'aria-label': t('traffic.iface') });
  traffic.select.addEventListener('change', () => {
    traffic.iface = traffic.select.value;
    renderTraffic();
  });
  fill(
    $('traffic-body'),
    h('div', { class: 'card-tools traffic-tools' }, traffic.seg.el, traffic.select, h('span', { class: 'legend' }, h('span', null, h('i', { class: 'key s1' }), t('traffic.rx')), h('span', null, h('i', { class: 'key s2' }), t('traffic.tx')))),
    h('div', { class: 'traffic-tiles fact-tiles', id: 'traffic-tiles' }),
    h('div', { class: 'chart-wrap' }, canvas),
    h('div', { id: 'traffic-detail' }),
  );
}

function renderTraffic() {
  const d = traffic.data;
  if (!d) return;
  buildTraffic();
  const physical = new Set(d.interfaces.filter((i) => i.physical).map((i) => i.name));
  const names = d.interfaces.map((i) => i.name).sort((a, b) => Number(physical.has(b)) - Number(physical.has(a)) || a.localeCompare(b));
  if (traffic.iface !== '*' && !names.includes(traffic.iface)) traffic.iface = '*';
  fill(traffic.select, h('option', { value: '*' }, t('traffic.allPhysical')), names.map((n) => h('option', { value: n }, physical.has(n) ? n : `${n} · ${t('traffic.virtual')}`)));
  traffic.select.value = traffic.iface;

  const today = d.daily.at(-1);
  const month = d.monthly.at(-1);
  const tiles = [
    [t('traffic.today'), sumItems([today], traffic.iface, physical)],
    [t('traffic.thisMonth'), sumItems([month], traffic.iface, physical)],
    [t('traffic.last30'), sumItems(d.daily, traffic.iface, physical)],
    [t('traffic.last12'), sumItems(d.monthly, traffic.iface, physical)],
  ];
  fill($('traffic-tiles'), tiles.map(([label, [rx, tx]]) => h('div', null, h('b', null, fmtBytes(rx + tx)), h('span', null, label), h('small', { class: 'muted' }, `↓ ${fmtBytes(rx)} · ↑ ${fmtBytes(tx)}`))));

  const items = d[traffic.range];
  const pairs = items.map((it) => trafficPair(it, traffic.iface, physical));
  const labels = items.map((it) => trafficLabels(it, traffic.range));
  if (traffic.selected == null || traffic.selected >= items.length) traffic.selected = items.length - 1;
  traffic.chart.set(
    {
      labels: labels.map((l) => l[0]),
      titles: labels.map((l) => l[1]),
      series: [
        { name: t('traffic.rx'), key: 's1', color: '--series-1', values: pairs.map((p) => p[0]) },
        { name: t('traffic.tx'), key: 's2', color: '--series-2', values: pairs.map((p) => p[1]) },
      ],
    },
    traffic.selected,
  );
  $('traffic-meta').textContent = t('traffic.meta');
  renderTrafficDetail();
}

function renderTrafficDetail() {
  const d = traffic.data;
  const item = d?.[traffic.range]?.[traffic.selected];
  if (!item) return fill($('traffic-detail'));
  const physical = new Set(d.interfaces.filter((i) => i.physical).map((i) => i.name));
  const title = trafficLabels(item, traffic.range)[1];
  const rows = (map, filterPhysical) =>
    Object.entries(map)
      .filter(([name]) => !filterPhysical || traffic.iface === '*' || name === traffic.iface)
      .map(([name, [rx, tx]]) => ({ name, rx, tx, total: rx + tx }))
      .sort((a, b) => b.total - a.total);
  const ifaceRows = rows(item.ifaces, true);
  const containerRows = rows(item.containers, false);
  const tbl = (head, list, nameOf) =>
    list.length
      ? table(
          [[head, ''], [t('traffic.rx'), 'num'], [t('traffic.tx'), 'num'], [t('traffic.total'), 'num']],
          list.map((r) => h('tr', null, h('td', null, nameOf(r)), h('td', { class: 'num' }, fmtBytes(r.rx)), h('td', { class: 'num' }, fmtBytes(r.tx)), h('td', { class: 'num' }, fmtBytes(r.total)))),
        )
      : h('p', { class: 'muted small' }, t('traffic.none'));
  fill(
    $('traffic-detail'),
    h('h3', { class: 'traffic-sub' }, title),
    h('div', { class: 'traffic-split' },
      h('div', null, h('h4', null, t('traffic.byIface')), tbl(t('traffic.iface'), ifaceRows, (r) => (physical.has(r.name) ? r.name : `${r.name} · ${t('traffic.virtual')}`))),
      h('div', null, h('h4', null, t('traffic.byContainer')), tbl(t('traffic.container'), containerRows, (r) => r.name)),
    ),
  );
}

const trafficVisible = () => currentRoute() === 'ag' || (currentRoute() === 'genel' && overviewHas('traffic-card'));

async function loadTraffic() {
  clearTimeout(traffic.timer);
  const res = await api(`/api/traffic?tz=${new Date().getTimezoneOffset()}`);
  if (res.ok) {
    traffic.data = res.data;
    renderTraffic();
  } else if (!traffic.data) fill($('traffic-body'), errorBox(t('traffic.failed')));
  if (trafficVisible()) traffic.timer = setTimeout(loadTraffic, 60_000);
}

const filesState = { path: null, data: null, sort: 'name', desc: false, hidden: false, built: false, el: {}, uploads: [], error: null, media: [], view: readPref('serverhealth-files-view') === 'grid' ? 'grid' : 'list' };
const MEDIA_EXT = {
  image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'bmp', 'heic', 'heif'],
  video: ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'ogv'],
  audio: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac'],
};
const mediaKind = (name) => {
  const ext = String(name).toLowerCase().split('.').pop();
  return Object.keys(MEDIA_EXT).find((k) => MEDIA_EXT[k].includes(ext)) ?? null;
};
const viewUrl = (p) => `/api/files/view?path=${encodeURIComponent(p)}`;
const downloadUrl = (p) => `/api/files/download?path=${encodeURIComponent(p)}`;
const viewer = { el: null, items: [], index: 0, opener: null };
const fileDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
const filePath = (dir, name) => (dir === '/' ? `/${name}` : `${dir}/${name}`);
const parentOf = (p) => (p === '/' ? '/' : p.slice(0, p.lastIndexOf('/')) || '/');
const filesHash = (p) => `#/dosyalar${p ? `/${encodeURIComponent(p)}` : ''}`;

function filesErrorText(code) {
  const key = `files.err.${code}`;
  return I18N.DICT[I18N.lang][key] ? t(key) : t('files.err.failed');
}

function buildFiles() {
  if (filesState.built) return;
  filesState.built = true;
  const el = filesState.el;
  el.crumbs = h('nav', { class: 'files-crumbs', 'aria-label': t('files.path') });
  el.meta = h('span', { class: 'card-meta' });
  el.input = h('input', { type: 'text', class: 'input files-path', spellcheck: 'false', 'aria-label': t('files.path') });
  el.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') openPath(el.input.value.trim() || '/');
  });
  const tool = (name, label, fn) => {
    const b = h('button', { type: 'button', class: 'btn files-btn', title: label }, icon(name), h('span', null, label));
    b.addEventListener('click', fn);
    return b;
  };
  el.picker = h('input', { type: 'file', multiple: true, hidden: true });
  el.picker.addEventListener('change', () => {
    uploadFiles([...el.picker.files]);
    el.picker.value = '';
  });
  el.hidden = h('input', { type: 'checkbox' });
  el.hidden.addEventListener('change', () => {
    filesState.hidden = el.hidden.checked;
    renderFiles();
  });
  el.up = tool('up', t('files.up'), () => filesState.data && openPath(parentOf(filesState.data.path)));
  el.mkdir = tool('plus', t('files.mkdir'), () => startMkdir());
  el.upload = tool('upload', t('files.upload'), () => el.picker.click());
  el.body = h('div', { class: 'files-body' });
  el.uploads = h('div', { class: 'files-uploads' });
  el.drop = h('div', { class: 'files-drop', hidden: true }, icon('upload'), h('span', null, t('files.drop')));
  const card = h(
    'article',
    { class: 'card files-card' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('folder'), h('span', null, t('nav.files'))), el.meta),
    h(
      'div',
      { class: 'files-toolbar' },
      tool('home', t('files.home'), () => openPath(filesState.data?.home ?? '')),
      el.up,
      tool('refresh', t('files.refresh'), () => loadFiles()),
      el.mkdir,
      el.upload,
      h('label', { class: 'check files-hidden' }, el.hidden, h('span', null, t('files.showHidden'))),
      (() => {
        const seg = segEl(
          [
            ['list', t('files.viewList')],
            ['grid', t('files.viewGrid')],
          ],
          filesState.view,
          (v) => {
            filesState.view = v;
            writePref('serverhealth-files-view', v === 'grid' ? 'grid' : null);
            renderFiles();
          },
        );
        seg.el.setAttribute('aria-label', t('files.viewMode'));
        return seg.el;
      })(),
      el.picker,
    ),
    el.crumbs,
    el.input,
    el.uploads,
    el.body,
    el.drop,
  );
  let depth = 0;
  card.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    depth++;
    el.drop.hidden = false;
  });
  card.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
  });
  card.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (!depth) el.drop.hidden = true;
  });
  card.addEventListener('drop', (e) => {
    e.preventDefault();
    depth = 0;
    el.drop.hidden = true;
    const files = [...(e.dataTransfer?.files ?? [])].filter((f) => f.size > 0 || f.type);
    if (files.length) uploadFiles(files);
  });
  fill($('files-root'), card);
}

function openPath(p) {
  window.location.hash = filesHash(p);
}

async function enterFiles() {
  buildFiles();
  const raw = window.location.hash.replace(/^#\/?dosyalar\/?/, '');
  let wanted = '';
  try {
    wanted = raw ? decodeURIComponent(raw) : '';
  } catch {
    wanted = '';
  }
  filesState.path = wanted;
  await loadFiles();
}

async function loadFiles() {
  const res = await api(`/api/files?path=${encodeURIComponent(filesState.path ?? '')}`);
  if (!res.ok) {
    filesState.error = res.data?.code ?? 'failed';
    filesState.data = null;
  } else {
    filesState.error = null;
    filesState.data = res.data;
  }
  renderFiles();
}

function sortedEntries() {
  const d = filesState.data;
  const list = d.entries.filter((e) => filesState.hidden || !e.name.startsWith('.'));
  const isDir = (e) => e.type === 'dir' || (e.type === 'link' && e.targetType === 'dir');
  const key = { name: (e) => e.name.toLocaleLowerCase(locale), size: (e) => e.size ?? -1, mtime: (e) => e.mtime ?? 0 }[filesState.sort];
  return list.sort((a, b) => {
    if (isDir(a) !== isDir(b)) return isDir(a) ? -1 : 1;
    const x = key(a);
    const y = key(b);
    const c = typeof x === 'string' ? x.localeCompare(y, locale, { numeric: true }) : x - y;
    return filesState.desc ? -c : c;
  });
}

function renderFiles() {
  const el = filesState.el;
  const d = filesState.data;
  if (!d) {
    fill(el.crumbs);
    el.meta.textContent = '';
    const msg = filesState.error === 'files_unavailable' ? t('files.unavailable') : filesErrorText(filesState.error);
    const link = filesState.error === 'files_unavailable' ? h('a', { href: '#/terminal' }, t('nav.terminal')) : filesState.path ? h('a', { href: filesHash('') }, t('files.goHome')) : null;
    return fill(el.body, errorBox(msg), link ? h('p', null, link) : null);
  }
  el.input.value = d.path;
  el.up.disabled = d.path === '/';
  el.mkdir.disabled = !d.writable;
  el.upload.disabled = !d.writable;
  const parts = d.path.split('/').filter(Boolean);
  fill(
    el.crumbs,
    h('a', { href: filesHash('/') }, '/'),
    parts.map((p, i) => [h('span', { class: 'sep' }, '›'), h('a', { href: filesHash(`/${parts.slice(0, i + 1).join('/')}`) }, p)]),
  );
  const entries = sortedEntries();
  const hiddenCount = d.entries.length - entries.length;
  el.meta.textContent = [t('files.as', { user: d.user ?? '?' }), t('files.count', { n: num0.format(entries.length) }), hiddenCount ? t('files.hiddenCount', { n: hiddenCount }) : null, d.writable ? null : t('files.readOnly')].filter(Boolean).join(' · ');
  const head = (key, label, cls) => {
    const b = h('button', { type: 'button', class: 'files-sort' }, label, filesState.sort === key ? (filesState.desc ? ' ↓' : ' ↑') : '');
    b.addEventListener('click', () => {
      filesState.desc = filesState.sort === key ? !filesState.desc : key !== 'name';
      filesState.sort = key;
      renderFiles();
    });
    return h('th', { class: cls, scope: 'col' }, b);
  };
  filesState.media = entries.filter((e) => (e.type === 'file' || (e.type === 'link' && e.targetType === 'file')) && mediaKind(e.name)).map((e) => ({ path: filePath(d.path, e.name), name: e.name, kind: mediaKind(e.name), size: e.size }));
  if (filesState.view === 'grid') {
    return fill(el.body, d.truncated ? h('p', { class: 'muted small' }, t('files.truncated')) : null, entries.length ? h('div', { class: 'files-grid' }, entries.map((e) => fileTile(d, e))) : placeholder(t('files.empty')));
  }
  const rows = entries.map((e) => fileRow(d, e));
  fill(
    el.body,
    d.truncated ? h('p', { class: 'muted small' }, t('files.truncated')) : null,
    entries.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'files-table' }, h('thead', null, h('tr', null, head('name', t('files.name'), ''), head('size', t('files.size'), 'num'), head('mtime', t('files.modified'), 'files-col-date'), h('th', { class: 'files-col-mode', scope: 'col' }, t('files.mode')), h('th', { class: 'num', scope: 'col' }, h('span', { class: 'visually-hidden' }, t('files.actions'))))), h('tbody', { id: 'files-tbody' }, rows)))
      : placeholder(t('files.empty')),
  );
}

function fileRow(d, e) {
  const full = filePath(d.path, e.name);
  const dir = e.type === 'dir' || (e.type === 'link' && e.targetType === 'dir');
  const fileLike = e.type === 'file' || (e.type === 'link' && e.targetType === 'file');
  const kind = fileLike ? mediaKind(e.name) : null;
  const nameEl = dir ? h('a', { href: filesHash(full), class: 'files-name' }, e.name) : kind ? previewLink(full, e.name, 'files-name') : fileLike ? h('a', { href: downloadUrl(full), class: 'files-name', download: e.name }, e.name) : h('span', { class: 'files-name' }, e.name);
  const kindIcon = icon(e.type === 'link' ? 'link' : dir ? 'folder' : kind === 'image' ? 'file' : kind === 'video' ? 'play' : kind === 'audio' ? 'music' : 'file');
  kindIcon.classList.add(dir ? 'files-ic-dir' : 'files-ic-file');
  const nameCell = h('div', { class: 'files-name-cell' }, kindIcon, nameEl, e.type === 'link' && e.target ? h('span', { class: 'muted small files-target' }, `→ ${e.target}`) : null);
  const act = (name, label, fn) => {
    const b = h('button', { type: 'button', class: 'icon-btn', title: label, 'aria-label': `${label}: ${e.name}` }, icon(name));
    b.addEventListener('click', fn);
    return b;
  };
  const actions = h(
    'td',
    { class: 'num files-actions' },
    fileLike ? h('a', { class: 'icon-btn', href: `/api/files/download?path=${encodeURIComponent(full)}`, download: e.name, title: t('files.download'), 'aria-label': `${t('files.download')}: ${e.name}` }, icon('download')) : null,
    d.writable ? act('pencil', t('files.rename'), () => startRename(nameCell, d, e)) : null,
    d.writable ? act('trash', t('files.delete'), () => deleteEntry(d, e, dir)) : null,
  );
  return h('tr', null, h('td', { class: 'files-name-td' }, nameCell), h('td', { class: 'num' }, e.size == null || dir ? '—' : fmtBytes(e.size)), h('td', { class: 'files-col-date' }, e.mtime ? fileDate.format(new Date(e.mtime)) : '—'), h('td', { class: 'files-col-mode mono' }, e.mode ?? '—'), actions);
}

function previewLink(full, name, cls, ...children) {
  const a = h('a', { href: viewUrl(full), class: cls }, ...(children.length ? children : [name]));
  a.addEventListener('click', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
    ev.preventDefault();
    openViewer(full, a);
  });
  return a;
}

function fileTile(d, e) {
  const full = filePath(d.path, e.name);
  const dir = e.type === 'dir' || (e.type === 'link' && e.targetType === 'dir');
  const fileLike = e.type === 'file' || (e.type === 'link' && e.targetType === 'file');
  const kind = fileLike ? mediaKind(e.name) : null;
  const thumb =
    kind === 'image'
      ? h('img', { src: viewUrl(full), loading: 'lazy', decoding: 'async', alt: '' })
      : h('span', { class: `files-thumb-icon${dir ? ' dir' : ''}` }, icon(dir ? 'folder' : kind === 'video' ? 'play' : kind === 'audio' ? 'music' : e.type === 'link' ? 'link' : 'file'));
  if (kind === 'image') thumb.addEventListener('error', () => thumb.replaceWith(h('span', { class: 'files-thumb-icon' }, icon('file'))));
  const body = [h('span', { class: 'files-thumb' }, thumb), h('span', { class: 'files-tile-name', title: e.name }, e.name), h('span', { class: 'files-tile-meta' }, dir ? '' : e.size == null ? '—' : fmtBytes(e.size))];
  if (dir) return h('a', { class: 'files-tile', href: filesHash(full) }, body);
  if (kind) return previewLink(full, e.name, 'files-tile', ...body);
  if (fileLike) return h('a', { class: 'files-tile', href: downloadUrl(full), download: e.name }, body);
  return h('span', { class: 'files-tile' }, body);
}

function buildViewer() {
  if (viewer.el) return;
  const close = h('button', { type: 'button', class: 'viewer-btn', 'aria-label': t('files.close'), title: t('files.close') }, '×');
  const prev = h('button', { type: 'button', class: 'viewer-nav prev', 'aria-label': t('files.prev'), title: t('files.prev') }, icon('chevronLeft'));
  const next = h('button', { type: 'button', class: 'viewer-nav next', 'aria-label': t('files.next'), title: t('files.next') }, icon('chevronRight'));
  const title = h('span', { class: 'viewer-title ellipsis' });
  const counter = h('span', { class: 'viewer-count' });
  const download = h('a', { class: 'viewer-btn viewer-download', title: t('files.download'), 'aria-label': t('files.download') }, icon('download'), h('span', null, t('files.download')));
  const stage = h('div', { class: 'viewer-stage' });
  const el = h('div', { class: 'viewer', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('files.preview'), hidden: true, tabindex: '-1' }, h('div', { class: 'viewer-bar' }, title, counter, download, close), stage, prev, next);
  close.addEventListener('click', closeViewer);
  prev.addEventListener('click', () => stepViewer(-1));
  next.addEventListener('click', () => stepViewer(1));
  stage.addEventListener('click', (ev) => {
    if (ev.target === stage) closeViewer();
  });
  let startX = null;
  stage.addEventListener('pointerdown', (ev) => (startX = ev.clientX));
  stage.addEventListener('pointerup', (ev) => {
    if (startX === null || ev.pointerType === 'mouse') return;
    const dx = ev.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 60) stepViewer(dx < 0 ? 1 : -1);
  });
  document.addEventListener('keydown', (ev) => {
    if (el.hidden) return;
    if (ev.key === 'Escape') closeViewer();
    else if (ev.key === 'ArrowLeft' && !(ev.target instanceof HTMLMediaElement)) stepViewer(-1);
    else if (ev.key === 'ArrowRight' && !(ev.target instanceof HTMLMediaElement)) stepViewer(1);
  });
  Object.assign(viewer, { el, stage, title, counter, download, prev, next });
  document.body.append(el);
}

function openViewer(full, opener) {
  buildViewer();
  viewer.items = filesState.media;
  viewer.index = Math.max(0, viewer.items.findIndex((m) => m.path === full));
  viewer.opener = opener ?? null;
  viewer.el.hidden = false;
  document.body.classList.add('viewer-open');
  showViewerItem();
  viewer.el.focus();
}

function stepViewer(dir) {
  const n = viewer.items.length;
  if (n < 2) return;
  viewer.index = (viewer.index + dir + n) % n;
  showViewerItem();
}

function stopViewerMedia() {
  for (const m of viewer.stage.querySelectorAll('video, audio')) {
    m.pause();
    m.removeAttribute('src');
    m.load();
  }
}

function showViewerItem() {
  const item = viewer.items[viewer.index];
  if (!item) return closeViewer();
  stopViewerMedia();
  viewer.title.textContent = item.name;
  viewer.counter.textContent = viewer.items.length > 1 ? t('files.of', { n: viewer.index + 1, total: viewer.items.length }) : '';
  viewer.download.href = downloadUrl(item.path);
  viewer.download.setAttribute('download', item.name);
  viewer.prev.hidden = viewer.next.hidden = viewer.items.length < 2;
  const failed = () =>
    fill(viewer.stage, h('div', { class: 'viewer-failed' }, icon(item.kind === 'image' ? 'file' : item.kind === 'video' ? 'play' : 'music'), h('p', null, t('files.previewFailed')), h('a', { class: 'btn btn-accent', href: downloadUrl(item.path), download: item.name }, t('files.download'))));
  let media;
  if (item.kind === 'image') media = h('img', { src: viewUrl(item.path), alt: item.name, class: 'viewer-media' });
  else if (item.kind === 'video') media = h('video', { src: viewUrl(item.path), class: 'viewer-media', controls: true, autoplay: true, playsinline: true, preload: 'metadata' });
  else media = h('div', { class: 'viewer-audio' }, icon('music'), h('audio', { src: viewUrl(item.path), controls: true, autoplay: true, preload: 'metadata' }));
  (media.tagName === 'DIV' ? media.querySelector('audio') : media).addEventListener('error', failed);
  fill(viewer.stage, media);
  const nextItem = viewer.items[(viewer.index + 1) % viewer.items.length];
  if (nextItem?.kind === 'image' && viewer.items.length > 1) new Image().src = viewUrl(nextItem.path);
}

function closeViewer() {
  if (!viewer.el || viewer.el.hidden) return;
  stopViewerMedia();
  fill(viewer.stage);
  viewer.el.hidden = true;
  document.body.classList.remove('viewer-open');
  viewer.opener?.focus?.();
}

function inlineName(value, onSubmit) {
  const input = h('input', { type: 'text', class: 'input files-inline', value, spellcheck: 'false' });
  const status = h('span', { class: 'save-status' });
  let busy = false;
  input.addEventListener('keydown', async (ev) => {
    if (ev.key === 'Escape') return renderFiles();
    if (ev.key !== 'Enter' || busy) return;
    const name = input.value.trim();
    if (!name || name.includes('/') || name === '.' || name === '..') return (status.className = 'save-status err'), (status.textContent = t('files.err.invalid'));
    busy = true;
    const err = await onSubmit(name);
    busy = false;
    if (err) {
      status.className = 'save-status err';
      status.textContent = filesErrorText(err);
    }
  });
  setTimeout(() => {
    input.focus();
    const dot = value.lastIndexOf('.');
    input.setSelectionRange(0, dot > 0 ? dot : value.length);
  });
  return [input, status];
}

function startRename(cell, d, e) {
  fill(cell, ...inlineName(e.name, async (name) => {
    if (name === e.name) return renderFiles();
    const res = await api('/api/files/op', { op: 'rename', from: filePath(d.path, e.name), to: filePath(d.path, name) });
    if (!res.ok) return res.data?.code ?? 'failed';
    await loadFiles();
    return null;
  }));
}

function startMkdir() {
  const d = filesState.data;
  if (!d) return;
  const tbody = $('files-tbody');
  const cell = h('div', { class: 'files-name-cell' });
  fill(cell, icon('folder'), ...inlineName(t('files.newFolder'), async (name) => {
    const res = await api('/api/files/op', { op: 'mkdir', path: filePath(d.path, name) });
    if (!res.ok) return res.data?.code ?? 'failed';
    await loadFiles();
    return null;
  }));
  const row = h('tr', { class: 'files-new' }, h('td', { colspan: '5' }, cell));
  if (tbody) tbody.prepend(row);
  else fill(filesState.el.body, h('div', { class: 'table-wrap' }, h('table', { class: 'files-table' }, h('tbody', { id: 'files-tbody' }, row))));
}

async function deleteEntry(d, e, dir) {
  const full = filePath(d.path, e.name);
  const ok = await confirmDialog(t(dir ? 'files.deleteDirTitle' : 'files.deleteTitle', { name: e.name }), t(dir ? 'files.deleteDirText' : 'files.deleteText', { path: full }), t('files.delete'));
  if (!ok) return;
  const res = await api('/api/files/op', { op: 'delete', path: full, recursive: dir && e.type === 'dir' });
  if (!res.ok) {
    filesState.el.meta.textContent = filesErrorText(res.data?.code);
    return;
  }
  await loadFiles();
}

const uploadId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
const UPLOAD_CHUNK = 4 * 1024 * 1024;

async function uploadFiles(files) {
  const d = filesState.data;
  if (!d?.writable) return;
  for (const file of files) {
    const job = { file, dir: d.path, sent: 0, cancel: false, error: null, done: false, id: uploadId() };
    const bar = h('span');
    const label = h('span', { class: 'files-up-state' });
    const stop = h('button', { type: 'button', class: 'icon-btn', title: t('files.cancel'), 'aria-label': `${t('files.cancel')}: ${file.name}` }, '×');
    stop.addEventListener('click', () => (job.cancel = true));
    job.row = h('div', { class: 'files-up' }, icon('upload'), h('span', { class: 'ellipsis files-up-name' }, file.name), h('span', { class: 'mini files-up-bar' }, bar), label, stop);
    job.update = () => {
      const pct = file.size ? (job.sent / file.size) * 100 : 100;
      bar.style.width = `${Math.min(100, pct)}%`;
      label.textContent = job.error ? filesErrorText(job.error) : job.done ? t('files.uploaded') : `${fmtBytes(job.sent)} / ${fmtBytes(file.size)}`;
      job.row.classList.toggle('err', Boolean(job.error));
    };
    job.update();
    filesState.el.uploads.append(job.row);
    await runUpload(job, false);
  }
  if (filesState.data?.path === d.path) loadFiles();
}

async function runUpload(job, overwrite) {
  const target = filePath(job.dir, job.file.name);
  let offset = 0;
  try {
    do {
      if (job.cancel) throw Object.assign(new Error('cancelled'), { code: 'cancelled' });
      const end = Math.min(job.file.size, offset + UPLOAD_CHUNK);
      const blob = job.file.slice(offset, end);
      const qs = new URLSearchParams({ path: target, upload: job.id, offset: String(offset), final: end >= job.file.size ? '1' : '0', overwrite: overwrite ? '1' : '0' });
      const res = await fetch(`/api/files/upload?${qs}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'exists' && offset === 0 && !overwrite) {
          if (await confirmDialog(t('files.existsTitle', { name: job.file.name }), t('files.existsText'), t('files.overwrite'))) {
            job.id = uploadId();
            return runUpload(job, true);
          }
          throw Object.assign(new Error('skipped'), { code: 'skipped' });
        }
        throw Object.assign(new Error(data.code ?? 'failed'), { code: data.code ?? 'failed' });
      }
      offset = end;
      job.sent = offset;
      job.update();
    } while (offset < job.file.size);
    job.done = true;
    job.update();
    setTimeout(() => job.row.remove(), 4000);
  } catch (err) {
    job.error = err.code ?? 'failed';
    job.update();
    if (offset > 0) api('/api/files/op', { op: 'abort', path: target, upload: job.id });
    setTimeout(() => job.row.remove(), 10_000);
  }
}

async function loadSpeed() {
  clearTimeout(speed.timer);
  const res = await api('/api/speedtest');
  if (res.ok) renderSpeed(res.data);
  if (currentRoute() === 'ag') speed.timer = setTimeout(loadSpeed, res.data?.running ? 1000 : 30_000);
}

// ---------- Root sorgu yardımcısı gerektiren sayfalar ----------

// Yardımcı kurulu değilse (eski kurulum) ne yapılacağını söyleyen kutu.
const queryMissing = () => errorBox(t('query.missing'));

function queryError(res) {
  if (res.data?.code === 'query_unavailable') return queryMissing();
  const key = `query.err.${res.data?.code}`;
  return errorBox(I18N.DICT[I18N.lang][key] ? t(key) : t('query.err.failed'));
}

// ---------- Disk alanı analizi ----------

const usageState = { root: null, data: null, focus: null, timer: null, pending: null, error: null, built: false, startedAt: null };

// Kutu haritası (squarified treemap): her dikdörtgenin alanı boyutla orantılı, kenar oranları kareye yakın.
function squarify(items, x, y, w, h) {
  const out = [];
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total || w <= 0 || h <= 0) return out;
  const scale = (w * h) / total;
  const rest = items.map((i) => ({ ...i, area: i.value * scale }));
  const worst = (row, side) => {
    const sum = row.reduce((s, r) => s + r.area, 0);
    const max = Math.max(...row.map((r) => r.area));
    const min = Math.min(...row.map((r) => r.area));
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
  };
  let row = [];
  while (rest.length) {
    const side = Math.min(w, h);
    const next = rest[0];
    if (!row.length || worst([...row, next], side) <= worst(row, side)) {
      row.push(rest.shift());
      continue;
    }
    ({ x, y, w, h } = layoutRow(row, x, y, w, h, out));
    row = [];
  }
  if (row.length) layoutRow(row, x, y, w, h, out);
  return out;
}

function layoutRow(row, x, y, w, h, out) {
  const sum = row.reduce((s, r) => s + r.area, 0);
  if (w >= h) {
    const rw = sum / h;
    let cy = y;
    for (const r of row) {
      const rh = r.area / rw;
      out.push({ ...r, x, y: cy, w: rw, h: rh });
      cy += rh;
    }
    return { x: x + rw, y, w: w - rw, h };
  }
  const rh = sum / w;
  let cx = x;
  for (const r of row) {
    const rw = r.area / rh;
    out.push({ ...r, x: cx, y, w: rw, h: rh });
    cx += rw;
  }
  return { x, y: y + rh, w, h: h - rh };
}

const USAGE_ALL = '*';
const joinPath = (base, name) => (base === USAGE_ALL ? name : base === '/' ? `/${name}` : `${base}/${name}`);

// Taranan ağaçta bir yolun düğümü (yol tarama kökünün altında değilse null).
function descendUsage(node, base, p) {
  if (p === base) return node;
  const prefix = base === '/' ? '/' : `${base}/`;
  if (!p.startsWith(prefix)) return null;
  for (const part of p.slice(prefix.length).split('/')) {
    node = node.d?.find((c) => c.n === part);
    if (!node) return null;
  }
  return node;
}

function usageOwner(d, p) {
  return (d.tree.d ?? []).filter((c) => p === c.n || p.startsWith(c.n === '/' ? '/' : `${c.n}/`)).sort((a, b) => b.n.length - a.n.length)[0] ?? null;
}

function usageNode(p) {
  const d = usageState.data;
  if (!d) return null;
  if (d.path !== USAGE_ALL) return descendUsage(d.tree, d.path, p);
  if (p === USAGE_ALL) return d.tree;
  const owner = usageOwner(d, p);
  return owner ? descendUsage(owner, owner.n, p) : null;
}

function syncUsageSelect() {
  const sel = usageState.select;
  const root = usageState.data?.path;
  if (!sel || !root) return;
  if (![...sel.options].some((o) => o.value === root)) {
    sel.selectedIndex = -1;
    return;
  }
  sel.value = root;
  usageState.root = root;
}

function usageRoots() {
  const disks = (lastData?.snapshot?.system?.disks ?? []).filter((d) => !d.error);
  // Disk listesi okunamadıysa en azından kök dizin taranabilsin.
  if (!disks.length) return [['/', '/']];
  const roots = disks.map((d) => [d.mount, `${d.mount} · ${fmtBytes(d.used)}`]);
  return disks.length > 1 ? [[USAGE_ALL, `${t('usage.allDisks')} · ${fmtBytes(disks.reduce((n, d) => n + (d.used ?? 0), 0))}`], ...roots] : roots;
}

function buildUsageCard() {
  if (!lastData?.snapshot) return;
  const roots = usageRoots();
  usageState.root ??= roots.find(([m]) => m === '/')?.[0] ?? roots[0][0];
  const sel = selectEl(roots, usageState.root);
  usageState.select = sel;
  sel.setAttribute('aria-label', t('usage.root'));
  sel.addEventListener('change', () => {
    usageState.root = sel.value;
    openUsage(sel.value, false);
  });
  const scanBtn = button(t('usage.scan'), 'accent', () => openUsage(usageState.focus ?? usageState.root, true));
  scanBtn.id = 'usage-scan';
  fill($('usage-tools'), sel, scanBtn);
  usageState.built = true;
  renderUsage();
}

async function openUsage(p, refresh) {
  clearTimeout(usageState.timer);
  usageState.error = null;
  const node = !refresh && usageNode(p);
  if (node && (node.d || !node.x)) {
    usageState.focus = p;
    return renderUsage();
  }
  usageState.pending = p;
  usageState.startedAt = Date.now();
  renderUsage();
  const res = await api('/api/disk-usage', { path: p, refresh });
  handleUsage(p, res);
}

function handleUsage(p, res) {
  if (usageState.pending !== p) return;
  if (!res.ok && res.status !== 202) {
    usageState.pending = null;
    usageState.error = res.data?.code === 'busy' ? errorBox(t('usage.busy')) : queryError(res);
    return renderUsage();
  }
  const d = res.data;
  if (d.running === p) {
    usageState.startedAt = d.startedAt ?? usageState.startedAt;
    usageState.progress = d.steps ? { current: d.current, step: d.step, steps: d.steps } : null;
    renderUsage();
    usageState.timer = setTimeout(async () => handleUsage(p, await api(`/api/disk-usage?path=${encodeURIComponent(p)}`)), 1500);
    return;
  }
  usageState.pending = null;
  if (d.error) {
    usageState.error = queryError({ data: { code: d.error } });
  } else if (d.result) {
    usageState.data = { ...d.result, at: d.at };
    usageState.focus = p;
    syncUsageSelect();
  }
  renderUsage();
}

function allCrumb(focus) {
  if (focus === USAGE_ALL) return h('strong', null, t('usage.allDisks'));
  const b = h('button', { type: 'button', class: 'link-btn' }, t('usage.allDisks'));
  b.addEventListener('click', () => openUsage(USAGE_ALL, false));
  return b;
}

function renderUsage() {
  const body = $('usage-body');
  const meta = $('usage-meta');
  const scanBtn = $('usage-scan');
  if (scanBtn) scanBtn.disabled = Boolean(usageState.pending);
  if (usageState.pending) {
    meta.textContent = '';
    const secs = Math.round((Date.now() - (usageState.startedAt ?? Date.now())) / 1000);
    const prog = usageState.pending === USAGE_ALL ? usageState.progress : null;
    const text = usageState.pending === USAGE_ALL ? (prog ? t('usage.scanningAll', { path: prog.current, step: prog.step, steps: prog.steps, s: secs }) : t('usage.scanning', { path: t('usage.allDisks'), s: secs })) : t('usage.scanning', { path: usageState.pending, s: secs });
    fill(body, h('p', { class: 'placeholder usage-wait' }, h('span', { class: 'spin' }), text));
    clearTimeout(usageState.tick);
    usageState.tick = setTimeout(() => usageState.pending && renderUsage(), 1000);
    return;
  }
  if (usageState.error) {
    meta.textContent = '';
    return fill(body, usageState.error);
  }
  const d = usageState.data;
  if (!d) {
    meta.textContent = '';
    return fill(body, placeholder(t('usage.intro')));
  }
  const focus = usageState.focus ?? d.path;
  const node = usageNode(focus) ?? d.tree;
  meta.textContent = [t('usage.scanned', { ago: fmtAgo(d.at) }), t('usage.stats', { files: num0.format(d.files), s: num1.format(d.seconds) })].join(' · ');

  // Yol çubuğu: tarama kökünün üstündeki klasörler yeniden tarama ister.
  const combined = d.path === USAGE_ALL;
  const crumbItem = (p, label) => {
    if (p === focus) return h('strong', { class: 'mono' }, label);
    const b = h('button', { type: 'button', class: 'link-btn mono' }, label);
    b.addEventListener('click', () => openUsage(p, false));
    return b;
  };
  let crumbs;
  if (combined) {
    const owner = focus === USAGE_ALL ? null : usageOwner(d, focus);
    const rest = owner && focus !== owner.n ? focus.slice(owner.n === '/' ? 1 : owner.n.length + 1).split('/') : [];
    crumbs = owner ? [crumbItem(owner.n, owner.n), ...rest.map((part, i) => crumbItem(joinPath(owner.n, rest.slice(0, i + 1).join('/')), part))] : [];
  } else {
    const parts = focus === '/' ? [''] : focus.split('/');
    crumbs = parts.map((part, i) => crumbItem(i === 0 ? '/' : parts.slice(0, i + 1).join('/'), i === 0 ? '/' : part));
  }

  const kids = node.d ?? [];
  const childSum = kids.reduce((s, c) => s + c.s, 0);
  const rest = node.s - childSum;
  const items = [...kids.map((c) => ({ value: c.s, node: c, path: joinPath(focus, c.n) })), ...(rest > node.s * 0.002 ? [{ value: rest, rest: true }] : [])];
  const box = h('div', { class: 'treemap', role: 'list', 'aria-label': t('usage.map', { path: focus }) });
  const W = 1000;
  const H = 420;
  for (const r of squarify(items.filter((i) => i.value > 0), 0, 0, W, H)) {
    const pct = (r.value / node.s) * 100;
    const label = r.rest ? t('usage.rest') : r.node.n;
    const title = `${r.rest ? label : r.path}\n${fmtBytes(r.value)} · ${fmtPct(pct)}${r.node?.f ? ` · ${t('usage.files', { n: num0.format(r.node.f) })}` : ''}`;
    const cell = h(
      r.rest || (!r.node.d && !r.node.x) ? 'div' : 'button',
      { class: `tm-cell${r.rest ? ' rest' : ''}`, title, role: 'listitem', ...(r.rest || (!r.node.d && !r.node.x) ? {} : { type: 'button' }) },
      r.w / W > 0.06 && r.h / H > 0.06 ? h('span', { class: 'tm-name' }, label) : null,
      r.w / W > 0.06 && r.h / H > 0.11 ? h('span', { class: 'tm-size' }, fmtBytes(r.value)) : null,
    );
    Object.assign(cell.style, { left: `${(r.x / W) * 100}%`, top: `${(r.y / H) * 100}%`, width: `${(r.w / W) * 100}%`, height: `${(r.h / H) * 100}%` });
    if (cell.tagName === 'BUTTON') cell.addEventListener('click', () => openUsage(r.path, false));
    box.append(cell);
  }

  const rows = kids.map((c) => {
    const p = joinPath(focus, c.n);
    const nameEl = c.d || c.x ? h('button', { type: 'button', class: 'link-btn' }, c.n) : h('span', null, c.n);
    if (c.d || c.x) nameEl.addEventListener('click', () => openUsage(p, false));
    return h(
      'tr',
      null,
      h('td', { class: 'break' }, nameEl),
      h('td', { class: 'r' }, fmtBytes(c.s)),
      h('td', { class: 'usage-bar' }, mini((c.s / node.s) * 100), h('span', { class: 'muted small' }, fmtPct((c.s / node.s) * 100))),
      h('td', { class: 'r muted' }, num0.format(c.f)),
    );
  });
  if (rest > 0) rows.push(h('tr', null, h('td', { class: 'muted' }, t('usage.rest')), h('td', { class: 'r' }, fmtBytes(rest)), h('td', { class: 'usage-bar' }, mini((rest / node.s) * 100), h('span', { class: 'muted small' }, fmtPct((rest / node.s) * 100))), h('td')));

  const prefix = focus === USAGE_ALL ? '' : focus === '/' ? '/' : `${focus}/`;
  const largest = d.largest.filter((f) => f.path.startsWith(prefix)).slice(0, 15);
  const mounts = d.mounts.filter((m) => m.startsWith(prefix));
  const notes = [
    d.partial ? tag('warn', 'warn', t('usage.partial')) : null,
    d.errors ? h('span', { class: 'muted small' }, t('usage.errors', { n: num0.format(d.errors) })) : null,
    d.failed?.length ? tag('warn', 'warn', t('usage.failedDisks', { list: d.failed.map((f) => f.path).join(', ') })) : null,
  ];

  fill(
    body,
    h('div', { class: 'usage-head' }, h('nav', { class: 'crumbs', 'aria-label': t('usage.path') }, combined ? allCrumb(focus) : null, combined && crumbs.length ? h('span', { class: 'muted' }, ' › ') : null, crumbs[0], crumbs.slice(1).flatMap((c, i) => (i || crumbs[0].textContent !== '/' ? [h('span', { class: 'muted' }, '/'), c] : [c]))), h('span', { class: 'usage-total' }, fmtBytes(node.s), d.capacity && focus === d.path ? h('span', { class: 'muted small' }, ` / ${fmtBytes(d.capacity.size)}`) : null), notes),
    items.length ? box : placeholder(t('usage.empty')),
    h(
      'div',
      { class: 'usage-cols' },
      kids.length || rest > 0 ? h('div', null, h('h3', { class: 'sub-title' }, t('usage.folders')), table([[t('usage.name')], [t('usage.size'), 'r'], [t('usage.share')], [t('usage.fileCount'), 'r']], rows)) : null,
      largest.length
        ? h(
            'div',
            null,
            h('h3', { class: 'sub-title' }, t('usage.largest')),
            table(
              [[t('usage.file')], [t('usage.size'), 'r']],
              largest.map((f) => h('tr', null, h('td', { class: 'mono break', title: f.path }, f.path.slice(prefix.length)), h('td', { class: 'r' }, fmtBytes(f.size)))),
            ),
          )
        : null,
    ),
    mounts.length
      ? h(
          'p',
          { class: 'muted small usage-mounts' },
          t('usage.mounts'),
          ' ',
          mounts.map((m, i) => {
            const b = h('button', { type: 'button', class: 'link-btn mono' }, m);
            b.addEventListener('click', () => {
              usageState.root = m;
              openUsage(m, false);
            });
            return [i ? ', ' : '', b];
          }),
        )
      : null,
  );
}

function enterStorage() {
  if (!usageState.built) buildUsageCard();
  loadDiskHealth();
}

// ---------- Günlükler ----------

const LOG_PRIORITIES = [
  [3, 'logs.p.error'],
  [4, 'logs.p.warning'],
  [6, 'logs.p.info'],
  [7, 'logs.p.all'],
];
const LOG_SINCE = [
  ['15m', 'logs.since.15m'],
  ['1h', 'logs.since.1h'],
  ['6h', 'logs.since.6h'],
  ['24h', 'logs.since.24h'],
  ['7d', 'logs.since.7d'],
  ['boot', 'logs.since.boot'],
  ['prevboot', 'logs.since.prevboot'],
];
const LOG_LIMIT = 300;
const MAX_LOG_ROWS = 3000;
const logState = { built: false, sources: null, source: 'all', priority: 4, since: '1h', search: '', live: false, entries: [], cursor: null, more: false, loading: false, timer: null, seq: 0, el: {} };
const logTime = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const logDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });

function logSourceParams() {
  const [kind, ...rest] = logState.source.split(':');
  const name = rest.join(':');
  return kind === 'unit' || kind === 'container' ? { source: kind, name } : { source: kind };
}

function logUrl(extra = {}) {
  const params = new URLSearchParams({ ...logSourceParams(), priority: String(logState.priority), since: logState.since, limit: String(LOG_LIMIT), ...(logState.search && { q: logState.search }), ...extra });
  return `/api/logs?${params}`;
}

function sourceOptions() {
  const sel = h('select', { class: 'select', 'aria-label': t('logs.source') });
  sel.append(h('option', { value: 'all' }, t('logs.src.all')), h('option', { value: 'kernel' }, t('logs.src.kernel')));
  const s = logState.sources;
  if (s?.containers?.length) sel.append(h('optgroup', { label: t('logs.src.containers') }, s.containers.map((c) => h('option', { value: `container:${c.name}` }, `${c.name}${c.running ? '' : ` (${t('logs.stopped')})`}`))));
  if (s?.units?.length) sel.append(h('optgroup', { label: t('logs.src.units') }, s.units.map((u) => h('option', { value: `unit:${u}` }, u.replace(/\.service$/, '')))));
  // Bağlantıyla gelinen kaynak listede yoksa da seçilebilsin.
  if (![...sel.options].some((o) => o.value === logState.source)) sel.append(h('option', { value: logState.source }, logState.source.split(':').slice(1).join(':') || logState.source));
  sel.value = logState.source;
  sel.addEventListener('change', () => {
    logState.source = sel.value;
    setLogHash();
    reloadLogs();
  });
  return sel;
}

function setLogHash() {
  const [kind, ...rest] = logState.source.split(':');
  const target = kind === 'unit' || kind === 'container' ? `#/gunlukler/${kind}/${encodeURIComponent(rest.join(':'))}` : '#/gunlukler';
  if (window.location.hash !== target) history.replaceState(null, '', target);
}

function buildLogs() {
  const el = logState.el;
  el.source = h('span', null, sourceOptions());
  const prio = segEl(LOG_PRIORITIES.map(([v, k]) => [v, t(k)]), logState.priority, (v) => {
    logState.priority = v;
    reloadLogs();
  });
  const since = selectEl(LOG_SINCE.map(([v, k]) => [v, t(k)]), logState.since);
  since.setAttribute('aria-label', t('logs.range'));
  since.addEventListener('change', () => {
    logState.since = since.value;
    reloadLogs();
  });
  const search = inputEl('search', logState.search, { placeholder: t('logs.search'), 'aria-label': t('logs.search'), class: 'logs-search', maxlength: '200' });
  let debounce = null;
  search.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      logState.search = search.value.trim();
      reloadLogs();
    }, 450);
  });
  const live = switchEl(logState.live, t('logs.live'));
  live.input.addEventListener('change', () => {
    logState.live = live.input.checked;
    scheduleLive();
  });
  el.status = h('span', { class: 'muted small', role: 'status' });
  el.list = h('div', { class: 'log-list', role: 'log', 'aria-live': 'off' });
  el.more = button(t('logs.older'), null, loadOlder);
  el.foot = h('div', { class: 'log-foot' }, el.more);
  fill(
    $('logs-root'),
    h('article', { class: 'card span-3' }, h('div', { class: 'logs-toolbar' }, el.source, prio.el, since, search, live.el, el.status), el.list, el.foot),
  );
  logState.built = true;
}

const PRIORITY_CLASS = (p) => (p <= 3 ? 'crit' : p === 4 ? 'warn' : p === 5 ? 'notice' : p >= 7 ? 'debug' : '');

function logRow(e) {
  const d = new Date(e.t);
  const today = d.toDateString() === new Date().toDateString();
  const src = e.src === 'kernel' ? t('logs.src.kernelShort') : e.src.replace(/\.service$/, '');
  return h(
    'div',
    { class: `log-row ${PRIORITY_CLASS(e.p)}` },
    h('time', { datetime: d.toISOString(), title: d.toLocaleString(locale) }, today ? logTime.format(d) : `${logDate.format(d)} ${logTime.format(d)}`),
    h('span', { class: 'log-src', title: e.src }, src),
    h('span', { class: 'log-msg' }, e.msg),
  );
}

function renderLogs() {
  const { list, status, more } = logState.el;
  if (logState.error) {
    fill(list, logState.error);
    status.textContent = '';
    more.hidden = true;
    return;
  }
  if (!logState.entries.length) {
    fill(list, placeholder(logState.loading ? t('common.loading') : logState.note === 'no_boot' ? t('logs.noBoot') : t('logs.none')));
  } else {
    // En yeni kayıt en üstte.
    fill(list, logState.entries.slice().reverse().map(logRow));
  }
  more.hidden = !logState.more;
  more.disabled = logState.loading;
  status.textContent = logState.entries.length ? t('logs.count', { n: num0.format(logState.entries.length) }) : '';
}

async function reloadLogs() {
  clearTimeout(logState.timer);
  const seq = ++logState.seq;
  Object.assign(logState, { loading: true, error: null, note: null });
  renderLogs();
  const res = await api(logUrl());
  if (seq !== logState.seq) return;
  logState.loading = false;
  if (!res.ok) {
    logState.entries = [];
    logState.error = queryError(res);
  } else {
    Object.assign(logState, { entries: res.data.entries, cursor: res.data.cursor, more: Boolean(res.data.more), note: res.data.note ?? null });
  }
  renderLogs();
  scheduleLive();
}

async function loadOlder() {
  const first = logState.entries[0];
  if (!first?.b) return;
  const seq = logState.seq;
  logState.loading = true;
  renderLogs();
  const res = await api(logUrl({ before: first.b }));
  if (seq !== logState.seq) return;
  logState.loading = false;
  if (res.ok) {
    const seen = new Set(logState.entries.map((e) => e.c ?? e.b));
    const older = res.data.entries.filter((e) => !seen.has(e.c ?? e.b));
    logState.entries = [...older, ...logState.entries].slice(-MAX_LOG_ROWS);
    logState.more = Boolean(res.data.more) && older.length > 0;
  }
  renderLogs();
}

function scheduleLive() {
  clearTimeout(logState.timer);
  if (!logState.live || currentRoute() !== 'gunlukler' || !logState.cursor) return;
  logState.timer = setTimeout(pollLive, 3000);
}

async function pollLive() {
  const seq = logState.seq;
  const res = await api(logUrl({ after: logState.cursor }));
  if (seq !== logState.seq) return;
  if (res.ok) {
    if (res.data.entries.length) {
      logState.entries = [...logState.entries, ...res.data.entries].slice(-MAX_LOG_ROWS);
      renderLogs();
    }
    logState.cursor = res.data.cursor ?? logState.cursor;
  } else if (res.data?.code === 'bad_cursor') {
    return reloadLogs();
  }
  scheduleLive();
}

async function enterLogs() {
  // #/gunlukler/unit/ssh.service ya da #/gunlukler/container/web-app
  const [, kind, name] = window.location.hash.replace(/^#\/?/, '').split('/');
  const wanted = (kind === 'unit' || kind === 'container') && name ? `${kind}:${decodeURIComponent(name)}` : null;
  if (wanted) logState.source = wanted;
  if (!logState.built) buildLogs();
  if (!logState.sources) {
    api('/api/logs/sources').then((res) => {
      if (!res.ok) return;
      logState.sources = res.data;
      fill(logState.el.source, sourceOptions());
    });
  } else if (wanted) fill(logState.el.source, sourceOptions());
  reloadLogs();
}

function leaveLogs() {
  clearTimeout(logState.timer);
}

// ---------- Güvenlik ----------

const secState = { built: false, data: null, loading: false, error: null };
const SCOPE = {
  all: ['warn', 'globe', 'sec.scope.all'],
  specific: ['info', 'target', 'sec.scope.specific'],
  tailscale: ['ok', 'lock', 'sec.scope.tailscale'],
  local: ['ok', 'lock', 'sec.scope.local'],
};
// Herkese açık olmaması gereken servisler (veritabanları, yönetim arayüzleri).
const SENSITIVE_PORTS = new Set([2375, 3306, 5432, 5984, 6379, 9200, 11211, 11434, 27017]);

function securityFindings(d) {
  const out = [];
  const exposed = d.ports.filter((p) => p.scope === 'all');
  const firewallOff = d.firewall.ufw !== 'enabled' && !d.firewall.firewalld;
  const ssh = d.ssh;
  const sshExposed = ssh && d.ports.some((p) => p.proto === 'tcp' && ssh.ports.includes(String(p.port)) && p.scope === 'all');
  if (ssh?.permitEmptyPasswords) out.push(['crit', t('sec.f.emptyPw'), t('sec.f.emptyPwHint')]);
  for (const u of d.users.filter((x) => x.password === 'empty')) out.push(['crit', t('sec.f.userEmpty', { user: u.name }), t('sec.f.userEmptyHint')]);
  if (ssh && ssh.permitRootLogin === 'yes') out.push(['crit', t('sec.f.rootLogin'), t('sec.f.rootLoginHint')]);
  for (const p of exposed.filter((x) => SENSITIVE_PORTS.has(x.port))) {
    const who = p.containers[0] ?? p.processes[0]?.name ?? WELL_KNOWN_PORTS[p.port] ?? '';
    out.push(['warn', t('sec.f.sensitive', { port: p.port, name: who }), t('sec.f.sensitiveHint')]);
  }
  if (ssh?.passwordAuthentication && sshExposed) out.push(['warn', t('sec.f.sshPassword'), t('sec.f.sshPasswordHint')]);
  if (firewallOff && exposed.length) out.push(['info', t('sec.f.firewall', { n: exposed.length }), t('sec.f.firewallHint')]);
  if (d.sshLog.last24h >= 20 && d.fail2ban !== 'active') out.push(['warn', t('sec.f.bruteforce', { n: num0.format(d.sshLog.last24h) }), t('sec.f.bruteforceHint')]);
  if (d.sudoFailures) out.push(['info', t('sec.f.sudo', { n: d.sudoFailures }), t('sec.f.sudoHint')]);
  if (!out.length) out.push(['ok', t('sec.f.none'), t('sec.f.noneHint')]);
  return out;
}

function secCard(titleKey, iconName, ...content) {
  return h('article', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon(iconName), h('span', null, t(titleKey)))), ...content);
}

const fmtWhen = (ts) => `${dateTimeFormat.format(new Date(ts))}`;

function renderSecurity() {
  const root = $('security-root');
  const refresh = button(t('sec.refresh'), null, () => loadSecurity(true));
  refresh.disabled = secState.loading;
  const toolbar = h('div', { class: 'hist-toolbar' }, refresh, h('span', { class: 'muted small' }, secState.loading ? t('common.loading') : secState.data ? t('sec.updated', { ago: fmtAgo(secState.data.at) }) : ''));
  if (secState.error) return fill(root, toolbar, h('article', { class: 'card' }, secState.error));
  const d = secState.data;
  if (!d) return fill(root, toolbar, h('article', { class: 'card' }, placeholder(t('common.loading'))));

  const findings = securityFindings(d);
  const findingsCard = h(
    'article',
    { class: 'card span-3' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('info'), h('span', null, t('sec.findings')))),
    h(
      'ul',
      { class: 'sec-findings' },
      findings.map(([lvl, title, hint]) => h('li', { class: `alert-row ${lvl}` }, h('span', { class: 'alert-icon' }, icon(lvl === 'info' ? 'info' : lvl)), h('div', { class: 'alert-text' }, h('strong', null, title), h('span', null, hint)))),
    ),
  );

  const portsCard = h(
    'article',
    { class: 'card span-3' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('globe'), h('span', null, t('sec.ports'))), h('span', { class: 'card-meta' }, t('sec.portsMeta', { n: d.ports.length, open: d.ports.filter((p) => p.scope === 'all').length }))),
    d.ports.length
      ? table(
          [[t('ports.port')], [t('sec.program')], [t('ports.address')], [t('ports.access'), 'r']],
          d.ports.map((p) => {
            const [cls, iconName, key] = SCOPE[p.scope];
            const procs = p.processes.map((x) => `${x.name} (${x.user})`).join(', ');
            return h(
              'tr',
              null,
              h('td', { class: 'nowrap' }, h('strong', { class: 'num' }, p.port), ' ', h('span', { class: 'muted small' }, `${p.proto.toUpperCase()}${WELL_KNOWN_PORTS[p.port] ? ` · ${WELL_KNOWN_PORTS[p.port]}` : ''}`)),
              h('td', { class: 'break' }, p.containers.length ? [h('span', { class: 'tag info' }, icon('server'), p.containers.join(', ')), ' '] : null, procs ? h('span', { class: p.containers.length ? 'muted small' : '' }, procs) : p.containers.length ? null : h('span', { class: 'muted' }, '—')),
              h('td', { class: 'mono break' }, p.addresses.join(', ')),
              h('td', { class: 'r' }, tag(cls, iconName, t(key))),
            );
          }),
        )
      : placeholder(t('ports.none')),
  );

  const ssh = d.ssh;
  const yesNo = (v, goodWhen) => tag(v === goodWhen ? 'ok' : 'warn', v === goodWhen ? 'ok' : 'warn', t(v ? 'sec.on' : 'sec.off'));
  const rootTag = (v) => tag(v === 'yes' ? 'crit' : v === 'no' ? 'ok' : 'info', v === 'yes' ? 'crit' : v === 'no' ? 'ok' : 'info', t(`sec.root.${['yes', 'no'].includes(v) ? v : 'key'}`));
  const sshCard = secCard(
    'sec.ssh',
    'key',
    ssh
      ? h(
          'ul',
          { class: 'list stat-list' },
          statRow(t('sec.sshPort'), ssh.ports.join(', ')),
          statRow(t('sec.sshRoot'), rootTag(ssh.permitRootLogin)),
          statRow(t('sec.sshPassword'), yesNo(ssh.passwordAuthentication, false)),
          statRow(t('sec.sshKeys'), yesNo(ssh.pubkeyAuthentication, true)),
          ssh.permitEmptyPasswords ? statRow(t('sec.sshEmpty'), tag('crit', 'crit', t('sec.on'))) : null,
        )
      : placeholder(t('sec.noSsh')),
    d.sshLog.accepted.length
      ? [
          h('h3', { class: 'sub-title' }, t('sec.accepted')),
          table(
            [[t('sec.when')], [t('sec.user')], [t('sec.from')]],
            d.sshLog.accepted.slice(0, 8).map((a) => h('tr', null, h('td', { class: 'nowrap muted' }, fmtWhen(a.t)), h('td', null, a.user, ' ', h('span', { class: 'muted small' }, a.count > 1 ? t('sec.times', { n: a.count, method: a.method }) : a.method)), h('td', { class: 'mono' }, a.ip))),
          ),
        ]
      : null,
  );

  const log = d.sshLog;
  const maxDay = Math.max(1, ...log.perDay.map((x) => x.count));
  const attemptsCard = secCard(
    'sec.attempts',
    'lock',
    h('ul', { class: 'list stat-list' }, statRow(t('sec.attempts7d'), num0.format(log.failures)), statRow(t('sec.attempts24h'), num0.format(log.last24h)), log.lastFailure ? statRow(t('sec.lastAttempt'), `${fmtAgo(log.lastFailure.t)} · ${log.lastFailure.user} @ ${log.lastFailure.ip}`) : null),
    log.perDay.length ? h('div', { class: 'day-bars', 'aria-label': t('sec.perDay') }, log.perDay.map((x) => h('div', { class: 'day-bar', title: `${x.day}: ${num0.format(x.count)}` }, mini((x.count / maxDay) * 100), h('span', { class: 'muted small' }, x.day.slice(5)), h('span', { class: 'small num' }, num0.format(x.count))))) : null,
    log.topIps.length ? [h('h3', { class: 'sub-title' }, t('sec.topIps')), table([[t('sec.from')], [t('sec.count'), 'r']], log.topIps.map((x) => h('tr', null, h('td', { class: 'mono' }, x.ip), h('td', { class: 'r' }, num0.format(x.count)))))] : null,
    log.topUsers.length ? [h('h3', { class: 'sub-title' }, t('sec.topUsers')), h('p', { class: 'muted small' }, log.topUsers.map((x) => `${x.user} (${x.count})`).join(', '))] : null,
    !log.failures ? placeholder(t('sec.noAttempts')) : null,
  );

  const pw = { set: ['ok', 'sec.pw.set'], locked: ['info', 'sec.pw.locked'], empty: ['crit', 'sec.pw.empty'], unknown: ['', 'sec.pw.unknown'] };
  const usersCard = secCard(
    'sec.users',
    'key',
    table(
      [[t('sec.user')], [t('sec.password')], [t('sec.keyCount'), 'r']],
      d.users.map((u) => h('tr', null, h('td', null, h('strong', null, u.name), ' ', u.admin ? h('span', { class: 'tag' }, t('sec.admin')) : null), h('td', null, tag(pw[u.password][0], pw[u.password][0] || 'info', t(pw[u.password][1]))), h('td', { class: 'r' }, num0.format(u.keys)))),
    ),
    h(
      'ul',
      { class: 'list stat-list sec-protect' },
      statRow(t('sec.firewall'), d.firewall.ufw === 'enabled' || d.firewall.firewalld ? tag('ok', 'ok', d.firewall.firewalld ? 'firewalld' : 'ufw') : tag('info', 'info', t(d.firewall.ufw === 'missing' ? 'sec.fw.missing' : 'sec.fw.off'))),
      statRow('fail2ban', tag(d.fail2ban === 'active' ? 'ok' : 'info', d.fail2ban === 'active' ? 'ok' : 'info', t(`sec.f2b.${d.fail2ban}`))),
    ),
  );

  fill(root, toolbar, h('div', { class: 'grid' }, findingsCard, portsCard, sshCard, attemptsCard, usersCard));
}

async function loadSecurity(refresh = false) {
  secState.loading = true;
  renderSecurity();
  const res = await api(`/api/security${refresh ? '?refresh=1' : ''}`);
  secState.loading = false;
  if (res.ok) {
    secState.data = res.data;
    secState.error = null;
  } else secState.error = queryError(res);
  renderSecurity();
}

function enterSecurity() {
  if (!secState.data || Date.now() - secState.data.at > 60_000) loadSecurity();
  else renderSecurity();
}

// ---------- GitHub yedeği ----------

const GH_USER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const GH_TOKEN_RE = /^(?:gh[pousr]_[A-Za-z0-9_]{20,251}|github_pat_[A-Za-z0-9_]{20,251})$/;
const GH_DIR_RE = /^(\/[A-Za-z0-9._-]+){2,}$/;
const backupState = { data: null, timer: null, busy: false };

const backupErrorText = (code, reset) => {
  const key = `bk.err.${code}`;
  const text = I18N.DICT[I18N.lang][key] ? t(key) : t('bk.err.failed');
  return code === 'rate_limited' && reset ? `${text} ${t('bk.rateReset', { time: dateTimeFormat.format(new Date(reset)) })}` : text;
};

function buildGithubCard() {
  const enabled = switchEl(false, null, t('gh.enabled'));
  const user = inputEl('text', '', { class: 'wide', placeholder: t('gh.userPh'), autocomplete: 'off', spellcheck: 'false', maxlength: '39', 'aria-label': t('gh.user') });
  const token = inputEl('password', '', { class: 'wide mono', autocomplete: 'off', spellcheck: 'false', 'aria-label': t('gh.token') });
  const dir = inputEl('text', '', { class: 'wide mono', placeholder: '/srv/github-yedek', spellcheck: 'false', 'aria-label': t('gh.dir') });
  const time = inputEl('time', '04:30', { step: 60 });
  const forks = switchEl(true, t('gh.forks'));
  const issues = switchEl(true, t('gh.issues'));
  const wiki = switchEl(true, t('gh.wiki'));
  const tokenState = h('span', { class: 'muted small' });
  const box = h('div', { class: 'status-box' });
  const status = saveStatus();
  let tokenSet = false;

  const removeToken = button(t('gh.removeToken'), null, () => saveSystem({ githubBackup: { token: '' } }, status, 'github'));
  const save = button(t('set.save'), 'accent', () => {
    const body = { enabled: enabled.input.checked, username: user.value.trim(), dir: dir.value.trim(), time: time.value, forks: forks.input.checked, issues: issues.input.checked, wiki: wiki.input.checked };
    const tok = token.value.trim();
    if (body.username && !GH_USER_RE.test(body.username)) return status.set('err', t('gh.badUser'));
    if (body.dir && !GH_DIR_RE.test(body.dir)) return status.set('err', t('gh.badDir'));
    if (body.enabled && (!body.username || !body.dir)) return status.set('err', t(body.username ? 'gh.needDir' : 'gh.needUser'));
    if (tok && !GH_TOKEN_RE.test(tok)) return status.set('err', t('gh.badToken'));
    if (tok) body.token = tok;
    if (!body.dir) delete body.dir;
    token.value = '';
    saveSystem({ githubBackup: body }, status, 'github');
  });
  const now = button(t('gh.runNow'), null, async () => {
    now.disabled = true;
    const res = await api('/api/actions', { action: 'github-backup' });
    now.disabled = false;
    if (!res.ok) return status.set('err', t('set.saveFailed'));
    status.set('ok', t('gh.runStarted'));
  });

  const renderBox = (sys) => {
    const notes = [];
    if (sys && !sys.platform?.githubBackup) notes.push(h('div', { class: 'row' }, icon('warn'), h('span', null, t('gh.notInstalled'))));
    else if (sys && !sys.platform?.git) notes.push(h('div', { class: 'row' }, icon('warn'), h('span', null, t('gh.noGit'))));
    fill(
      box,
      notes,
      h('div', { class: 'row muted small' }, t('gh.hint')),
      h(
        'details',
        { class: 'gh-help' },
        h('summary', null, t('gh.tokenHelpTitle')),
        h('ol', null, h('li', null, t('gh.tokenStep1'), ' ', externalLink('https://github.com/settings/personal-access-tokens/new', t('gh.tokenLink'))), h('li', null, t('gh.tokenStep2')), h('li', null, t('gh.tokenStep3')), h('li', null, t('gh.tokenStep4'))),
      ),
    );
  };

  enabled.onChange((on) => {
    for (const el of [time, forks.input, issues.input, wiki.input]) el.disabled = !on;
  });

  settingsCards.github = {
    sync(sys) {
      const g = sys?.settings?.githubBackup;
      if (!g) return;
      user.value = g.username ?? '';
      dir.value = g.dir ?? '';
      time.value = g.time ?? '04:30';
      forks.set(g.forks !== false);
      issues.set(g.issues !== false);
      wiki.set(g.wiki !== false);
      enabled.set(g.enabled);
      tokenSet = Boolean(g.tokenSet);
      token.placeholder = tokenSet ? t('gh.tokenKeep') : t('gh.tokenPh');
      tokenState.textContent = tokenSet ? t('gh.tokenSet') : t('gh.tokenNone');
      removeToken.hidden = !tokenSet;
    },
    update(sys) {
      const ok = sys.available && sys.platform?.githubBackup;
      for (const el of [enabled.input, user, token, dir, save]) el.disabled = !ok;
      now.disabled = !ok || !sys.settings?.githubBackup?.enabled;
      renderBox(sys);
    },
  };
  renderBox(null);
  return settingsCard(
    'gh.title',
    'download',
    t('gh.desc'),
    box,
    h(
      'div',
      { class: 'form-rows' },
      formRow(t('gh.enabled'), enabled.el),
      formRow(t('gh.user'), user, t('gh.userHint')),
      formRow(t('gh.token'), [token, h('div', { class: 'gh-token-row' }, tokenState, removeToken)], t('gh.tokenHint')),
      formRow(t('gh.dir'), dir, t('gh.dirHint')),
      formRow(t('gh.time'), time, t('gh.timeHint')),
      formRow(t('gh.include'), h('div', { class: 'gh-switches' }, forks.el, issues.el, wiki.el)),
      formRow(t('gh.runNowLabel'), now, t('gh.runNowHint')),
    ),
    h('div', { class: 'form-actions' }, save, status.el),
  );
}

function backupTag(s) {
  if (s?.running) return tag('info', 'clock', t('bk.running'));
  if (!s || s.ok === null) return tag('', 'off', t('bk.never'));
  return s.ok ? tag('ok', 'ok', t('bk.ok')) : tag(s.error === 'repo_errors' || s.error === 'rate_limited' ? 'warn' : 'crit', s.error === 'repo_errors' || s.error === 'rate_limited' ? 'warn' : 'crit', t('bk.failed'));
}

function renderBackups() {
  const root = $('backups-root');
  const d = backupState.data;
  if (!d) return fill(root, h('article', { class: 'card' }, placeholder(t('common.loading'))));
  const g = d.settings;
  const settingsLink = h('a', { class: 'btn', href: '#/ayarlar/github' }, icon('gear'), t('bk.toSettings'));
  if (!d.available) return fill(root, h('article', { class: 'card' }, errorBox(t('gh.notInstalled'))));
  if (!g?.enabled) return fill(root, h('article', { class: 'card bk-empty' }, h('h2', { class: 'card-title' }, icon('download'), h('span', null, t('bk.title'))), h('p', { class: 'muted' }, t('bk.disabled')), settingsLink));

  const s = d.status;
  const runBtn = button(t('gh.runNow'), 'accent', async () => {
    backupState.busy = true;
    runBtn.disabled = true;
    const res = await api('/api/actions', { action: 'github-backup' });
    if (!res.ok) {
      backupState.busy = false;
      runBtn.disabled = false;
      return;
    }
    // Yardımcı isteği birkaç saniye içinde işler; durum dosyası değişince sayfa yenilenir.
    setTimeout(() => {
      backupState.busy = false;
      loadBackups();
    }, 4000);
  });
  runBtn.disabled = backupState.busy || Boolean(s?.running);
  const tot = s?.totals;
  const progress = s?.running ? h('div', { class: 'bk-progress' }, meter(s.total ? (s.done / s.total) * 100 : 0, 101, 101), h('span', { class: 'muted small' }, t('bk.progress', { done: s.done ?? 0, total: s.total ?? '?', repo: s.current ?? '…' }))) : null;
  const duration = s?.finishedAt && s.startedAt ? fmtDuration(Math.max(1, (s.finishedAt - s.startedAt) / 1000)) : null;

  const summary = h(
    'article',
    { class: 'card span-3' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('download'), h('span', null, t('bk.title'))), h('span', { class: 'card-meta' }, `github.com/${g.username}`), h('div', { class: 'card-tools' }, settingsLink, runBtn)),
    progress,
    s?.error && !s.running ? errorBox(backupErrorText(s.error, s.rateReset)) : null,
    h(
      'div',
      { class: 'kpis bk-kpis' },
      [
        [t('bk.state'), backupTag(s), s?.finishedAt ? `${fmtAgo(s.finishedAt)}${duration ? ` · ${duration}` : ''}` : ''],
        [t('bk.lastOk'), s?.lastOk ? fmtAgo(s.lastOk) : '—', t('bk.daily', { time: g.time })],
        [t('bk.repos'), tot ? num0.format(tot.repos) : '—', tot?.failed ? t('bk.failedCount', { n: tot.failed }) : g.tokenSet ? t('bk.withPrivate') : t('bk.publicOnly')],
        [t('bk.size'), tot ? fmtBytes(tot.size) : '—', g.dir],
        [t('bk.releases'), tot ? num0.format(tot.releases) : '—', tot ? t('bk.assets', { n: num0.format(tot.assets) }) : ''],
        [t('bk.issues'), tot ? num0.format(tot.issues) : '—', g.issues ? '' : t('bk.off')],
      ].map(([label, value, sub]) => h('div', { class: 'kpi' }, h('div', { class: 'kpi-label' }, label), h('div', { class: 'kpi-value' }, value), h('div', { class: 'kpi-sub muted small', title: sub }, sub))),
    ),
  );

  const repos = s?.repos ?? [];
  const reposCard = h(
    'article',
    { class: 'card span-3' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('list'), h('span', null, t('bk.repoList'))), h('span', { class: 'card-meta' }, repos.length ? t('bk.repoMeta', { n: repos.length }) : '')),
    repos.length
      ? table(
          [[t('bk.repo')], [t('bk.lastCommit')], [t('bk.refs'), 'r'], [t('bk.releases'), 'r'], [t('bk.issues'), 'r'], [t('bk.size'), 'r'], [t('bk.state'), 'r']],
          repos.map((r) =>
            h(
              'tr',
              null,
              h(
                'td',
                { class: 'break' },
                h('strong', null, r.name),
                ' ',
                r.private ? h('span', { class: 'tag' }, t('bk.private')) : null,
                r.fork ? h('span', { class: 'tag' }, 'fork') : null,
                r.archived ? h('span', { class: 'tag' }, t('bk.archived')) : null,
                r.deletedOnGithub ? h('span', { class: 'tag warn', title: t('bk.deletedHint') }, icon('warn'), t('bk.deleted')) : null,
                r.forcedSaved ? h('span', { class: 'tag info', title: t('bk.forcedHint') }, t('bk.forced', { n: r.forcedSaved })) : null,
              ),
              h('td', { class: 'nowrap muted' }, r.lastCommit ? fmtAgo(r.lastCommit) : '—'),
              h('td', { class: 'r' }, r.branches != null ? t('bk.refsValue', { b: r.branches, t: r.tags }) : '—'),
              h('td', { class: 'r' }, r.releases != null ? num0.format(r.releases) : '—'),
              h('td', { class: 'r' }, r.issues != null ? num0.format(r.issues) : '—'),
              h('td', { class: 'r' }, r.size != null ? fmtBytes(r.size) : '—'),
              h('td', { class: 'r' }, r.ok && r.pending?.length ? h('span', { title: t('bk.pendingHint') }, tag('warn', 'clock', t('bk.pending'))) : r.ok ? h('span', { title: r.skipped ? t('bk.unchangedHint') : '' }, tag('ok', 'ok', t(r.skipped ? 'bk.unchanged' : 'bk.ok'))) : h('span', { title: (r.errors ?? []).join('\n') }, tag('crit', 'crit', t('bk.failed')))),
            ),
          ),
        )
      : placeholder(s?.running ? t('bk.firstRun') : t('bk.noRepos')),
  );

  const runs = d.runs ?? [];
  const runsCard = runs.length
    ? h(
        'article',
        { class: 'card span-3' },
        h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('clock'), h('span', null, t('bk.runs')))),
        table(
          [[t('bk.started')], [t('bk.duration'), 'r'], [t('bk.repos'), 'r'], [t('bk.state'), 'r']],
          runs.map((r) =>
            h(
              'tr',
              null,
              h('td', { class: 'nowrap' }, dateTimeFormat.format(new Date(r.startedAt)), r.trigger === 'manual' ? h('span', { class: 'muted small' }, ` · ${t('bk.manual')}`) : null),
              h('td', { class: 'r muted' }, r.finishedAt ? fmtDuration(Math.max(1, (r.finishedAt - r.startedAt) / 1000)) : '—'),
              h('td', { class: 'r' }, num0.format(r.repos ?? 0)),
              h('td', { class: 'r' }, r.ok ? tag('ok', 'ok', t('bk.ok')) : h('span', { title: backupErrorText(r.error) }, tag('crit', 'crit', t('bk.failed')))),
            ),
          ),
        ),
      )
    : null;

  fill(root, h('div', { class: 'grid' }, summary, reposCard, runsCard));
}

async function loadBackups() {
  clearTimeout(backupState.timer);
  const res = await api('/api/backup');
  if (res.ok) backupState.data = res.data;
  renderBackups();
  if (currentRoute() === 'yedekler') backupState.timer = setTimeout(loadBackups, backupState.data?.status?.running || backupState.busy ? 2000 : 30_000);
}

function enterBackups() {
  renderBackups();
  loadBackups();
}

function leaveBackups() {
  clearTimeout(backupState.timer);
}

// ---------- Servis izleme ----------

const UPTIME_INTERVALS = [30, 60, 120, 300];
const upState = { data: null, timer: null, editing: null, busy: false };

const UP_STATUS = {
  up: ['ok', 'ok', 'up.s.up'],
  flaky: ['warn', 'warn', 'up.s.flaky'],
  down: ['crit', 'crit', 'up.s.down'],
  pending: ['', 'clock', 'up.s.pending'],
};

const pct2Format = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 });
const fmtPctUp = (v) => (v == null ? '—' : pct2Format.format(v / 100));

function upReason(last) {
  if (!last) return '';
  if (last.ok) return last.code ? `HTTP ${last.code}` : t('up.tcpOk');
  const key = `up.err.${last.err}`;
  return last.err ? (I18N.DICT[I18N.lang][key] ? t(key) : last.err) : `HTTP ${last.code}`;
}

// Son 24 saat, 48 dilim: yeşil ayakta, kırmızı kesinti, gri veri yok.
function upBar(buckets) {
  return h(
    'div',
    { class: 'up-bar', role: 'img', 'aria-label': t('up.bar') },
    buckets.map((b) =>
      h('span', {
        class: b.n === 0 ? 'none' : b.down ? 'down' : 'up',
        title: `${historyTimeLabel.format(new Date(b.t))} · ${b.n === 0 ? t('up.noData') : b.down ? t('up.s.down') : t('up.s.up')}${b.ms != null ? ` · ${num0.format(b.ms)} ms` : ''}`,
      }),
    ),
  );
}

function monitorForm(m, onDone) {
  const name = inputEl('text', m?.name ?? '', { class: 'wide', maxlength: '40', placeholder: t('up.namePh'), 'aria-label': t('up.name') });
  const type = selectEl([['http', 'HTTP / HTTPS'], ['tcp', t('up.tcp')]], m?.type ?? 'http');
  type.setAttribute('aria-label', t('up.type'));
  const target = inputEl('text', m?.target ?? '', { class: 'wide mono', maxlength: '300', spellcheck: 'false', 'aria-label': t('up.target') });
  const interval = selectEl(UPTIME_INTERVALS.map((s) => [s, s < 60 ? t('up.everySec', { n: s }) : t('up.everyMin', { n: s / 60 })]), m?.interval ?? 60);
  interval.setAttribute('aria-label', t('up.interval'));
  const status = saveStatus();
  const hint = () => (target.placeholder = type.value === 'http' ? 'http://127.0.0.1:3000' : '127.0.0.1:5432');
  type.addEventListener('change', hint);
  hint();
  const save = button(t('set.save'), 'accent', async () => {
    const item = { ...(m?.id && { id: m.id }), name: name.value.trim(), type: type.value, target: target.value.trim(), interval: Number(interval.value) };
    if (!item.name) return status.set('err', t('up.needName'));
    if (!item.target) return status.set('err', t('up.needTarget'));
    const list = (upState.data?.monitors ?? []).map(({ id, name: n, type: ty, target: tg, interval: iv }) => ({ id, name: n, type: ty, target: tg, interval: iv }));
    const i = list.findIndex((x) => x.id === m?.id);
    if (i >= 0) list[i] = item;
    else list.push(item);
    save.disabled = true;
    const res = await api('/api/uptime/save', { monitors: list });
    save.disabled = false;
    if (!res.ok) return status.set('err', t('up.invalid'));
    upState.data = res.data;
    onDone();
  });
  const cancel = button(t('up.cancel'), null, onDone);
  return h(
    'div',
    { class: 'up-form' },
    h('div', { class: 'up-form-grid' }, h('label', null, h('span', null, t('up.name')), name), h('label', null, h('span', null, t('up.type')), type), h('label', { class: 'wide-col' }, h('span', null, t('up.target')), target), h('label', null, h('span', null, t('up.interval')), interval)),
    h('p', { class: 'muted small' }, t('up.formHint')),
    h('div', { class: 'form-actions' }, save, cancel, status.el),
  );
}

async function removeMonitor(m) {
  if (!(await confirmDialog(t('up.deleteTitle'), t('up.deleteText', { name: m.name }), t('up.delete')))) return;
  const list = upState.data.monitors.filter((x) => x.id !== m.id).map(({ id, name, type, target, interval }) => ({ id, name, type, target, interval }));
  const res = await api('/api/uptime/save', { monitors: list });
  if (res.ok) upState.data = res.data;
  renderUptime();
}

function renderUptime() {
  const root = $('uptime-root');
  const d = upState.data;
  if (!d) return fill(root, h('article', { class: 'card' }, placeholder(t('common.loading'))));
  const add = button(t('up.add'), 'accent', () => {
    upState.editing = 'new';
    renderUptime();
  });
  add.prepend(icon('target'));
  const down = d.monitors.filter((m) => m.status === 'down').length;
  const head = h(
    'article',
    { class: 'card span-3' },
    h(
      'div',
      { class: 'card-head' },
      h('h2', { class: 'card-title' }, icon('globe'), h('span', null, t('up.title'))),
      h('span', { class: 'card-meta' }, d.monitors.length ? (down ? t('up.metaDown', { n: d.monitors.length, down }) : t('up.metaOk', { n: d.monitors.length })) : ''),
      h('div', { class: 'card-tools' }, add),
    ),
    upState.editing === 'new' ? monitorForm(null, () => ((upState.editing = null), renderUptime())) : null,
    d.monitors.length
      ? h(
          'ul',
          { class: 'up-list' },
          d.monitors.map((m) => {
            if (upState.editing === m.id) return h('li', null, monitorForm(m, () => ((upState.editing = null), renderUptime())));
            const [cls, ic, label] = UP_STATUS[m.status] ?? UP_STATUS.pending;
            const check = button(t('up.checkNow'), null, async () => {
              check.disabled = true;
              const res = await api('/api/uptime/check', { id: m.id });
              if (res.ok) upState.data = res.data;
              renderUptime();
            });
            const edit = button(t('up.edit'), null, () => {
              upState.editing = m.id;
              renderUptime();
            });
            const del = button(t('up.delete'), null, () => removeMonitor(m));
            return h(
              'li',
              { class: `up-item ${m.status}` },
              h(
                'div',
                { class: 'up-main' },
                h('div', { class: 'up-title' }, tag(cls, ic, t(label)), h('strong', null, m.name), h('span', { class: 'mono muted small break' }, m.target)),
                h(
                  'div',
                  { class: 'up-stats' },
                  h('span', null, h('b', null, m.last?.ms != null ? `${num0.format(m.last.ms)} ms` : '—'), h('small', null, upReason(m.last))),
                  h('span', null, h('b', null, fmtPctUp(m.uptime24h)), h('small', null, t('up.u24'))),
                  h('span', null, h('b', null, fmtPctUp(m.uptime7d)), h('small', null, t('up.u7'))),
                  h('span', null, h('b', null, fmtPctUp(m.uptime30d)), h('small', null, t('up.u30'))),
                ),
              ),
              upBar(m.buckets),
              h('div', { class: 'up-foot' }, h('span', { class: 'muted small' }, m.last ? t('up.lastCheck', { ago: fmtAgo(m.last.t), every: m.interval < 60 ? t('up.everySec', { n: m.interval }) : t('up.everyMin', { n: m.interval / 60 }) }) : t('up.waiting')), h('span', { class: 'up-actions' }, check, edit, del)),
            );
          }),
        )
      : upState.editing === 'new'
        ? null
        : placeholder(t('up.empty')),
  );

  const incidents = d.incidents ?? [];
  const incCard = h(
    'article',
    { class: 'card span-3' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('warn'), h('span', null, t('up.incidents')))),
    incidents.length
      ? table(
          [[t('up.service')], [t('up.start')], [t('up.duration'), 'r'], [t('up.reason')]],
          incidents.map((x) =>
            h(
              'tr',
              null,
              h('td', null, h('strong', null, x.name)),
              h('td', { class: 'nowrap' }, dateTimeFormat.format(new Date(x.start))),
              h('td', { class: 'r' }, x.end ? fmtDuration(Math.max(1, (x.end - x.start) / 1000)) : tag('crit', 'crit', t('up.ongoing'))),
              h('td', { class: 'muted' }, I18N.DICT[I18N.lang][`up.err.${x.reason}`] ? t(`up.err.${x.reason}`) : x.reason),
            ),
          ),
        )
      : placeholder(t('up.noIncidents')),
  );
  fill(root, h('div', { class: 'grid' }, head, incCard));
}

async function loadUptime() {
  clearTimeout(upState.timer);
  const res = await api('/api/uptime');
  if (res.ok) upState.data = res.data;
  // Düzenleme formu açıkken yazılanlar kaybolmasın diye sayfa yeniden çizilmez.
  if (!upState.editing) renderUptime();
  if (currentRoute() === 'izleme') upState.timer = setTimeout(loadUptime, 15_000);
}

function enterUptime() {
  renderUptime();
  loadUptime();
}

function leaveUptime() {
  clearTimeout(upState.timer);
  upState.editing = null;
}

// ---------- Disk sağlığı geçmişi ----------

const dhState = { range: '30d', disk: null, data: null, built: false, timer: null, charts: {} };
const DH_RANGES = [
  ['7d', 'dh.r7'],
  ['30d', 'dh.r30'],
  ['365d', 'dh.r365'],
];
const dhDay = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });

function buildDiskHealthCard() {
  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': t('dh.disk'), id: 'dh-tabs' });
  const range = segEl(
    DH_RANGES.map(([v, k]) => [v, t(k)]),
    dhState.range,
    (v) => {
      dhState.range = v;
      loadDiskHealth();
    },
  );
  const mk = (id, titleKey, legend, options) => {
    const canvas = h('canvas', { class: 'chart', tabindex: '0', 'aria-label': t(titleKey) });
    const chart = new LineChart(canvas, { ...options, timeLabel: historyTimeLabel });
    allCharts.push(chart);
    const meta = h('span', { class: 'muted small' });
    dhState.charts[id] = { chart, meta };
    return h(
      'div',
      { class: 'dh-chart' },
      h('div', { class: 'dh-chart-head' }, h('strong', null, t(titleKey)), meta),
      h('div', { class: 'legend' }, legend.map(([key, label]) => h('span', null, h('i', { class: `key ${key}` }), label))),
      h('div', { class: 'chart-wrap' }, canvas),
    );
  };
  fill(
    $('dh-body'),
    h('div', { class: 'dh-toolbar' }, tabs, range.el),
    h('div', { id: 'dh-summary' }),
    h(
      'div',
      { class: 'dh-charts' },
      mk('temp', 'dh.temp', [['s1', t('dh.temp')]], { format: (v) => `${num0.format(v)} °C` }),
      mk('sectors', 'dh.sectors', [['s1', t('dh.realloc')], ['s2', t('dh.badNow')]], { format: (v) => num0.format(v) }),
      mk('wear', 'dh.wearTitle', [['s1', t('dh.wear')]], { max: 100, format: pctAxis }),
    ),
  );
  dhState.built = true;
}

const dhCounterText = (k, v) => `${t(`dh.c.${k}`)} ${num0.format(v)}`;

function renderDiskHealth() {
  const d = dhState.data;
  const body = $('dh-body');
  if (!d) return;
  if (!d.disks.length) {
    dhState.built = false;
    return fill(body, placeholder(t('dh.empty')));
  }
  if (!dhState.built) buildDiskHealthCard();
  if (!d.disks.some((x) => x.key === dhState.disk)) dhState.disk = d.disks[0].key;
  renderTabs(
    $('dh-tabs'),
    d.disks.map((x) => ({ id: x.key, label: x.name, title: x.model ?? x.name })),
    dhState.disk,
    (id) => {
      dhState.disk = id;
      renderDiskHealth();
    },
  );
  const disk = d.disks.find((x) => x.key === dhState.disk);
  const L = disk.latest;
  const bad = ['realloc', 'pending', 'offline', 'reported', 'media'].filter((k) => L[k] > 0);
  const notes = [
    disk.increases.length
      ? tag('crit', 'crit', t('dh.increased', { list: disk.increases.map((x) => `${t(`dh.c.${x.counter}`)} ${x.from} → ${x.to}`).join(', ') }))
      : bad.length
        ? tag('warn', 'warn', t('dh.stable', { list: bad.map((k) => dhCounterText(k, L[k])).join(', ') }))
        : tag('ok', 'ok', t('dh.clean')),
    disk.yearsLeft != null ? h('span', { class: 'muted small' }, t('dh.yearsLeft', { y: num1.format(disk.yearsLeft) })) : null,
    h('span', { class: 'muted small' }, t('dh.since', { date: dhDay.format(new Date(disk.since)) })),
  ];
  fill(
    $('dh-summary'),
    h(
      'div',
      { class: 'dh-summary' },
      h('div', { class: 'dh-title' }, h('strong', null, disk.model ?? disk.name), disk.type ? h('span', { class: 'tag' }, disk.type) : null, notes),
      h(
        'dl',
        { class: 'dh-facts' },
        metric(t('dh.temp'), L.temp != null ? `${num0.format(L.temp)} °C` : '—'),
        metric(t('dh.poh'), L.poh != null ? fmtHours(L.poh) : '—'),
        metric(t('dh.wear'), L.wear != null ? fmtPct(L.wear) : '—'),
        metric(t('dh.written'), L.written != null ? fmtBytes(L.written) : '—'),
      ),
    ),
  );
  const pts = disk.points;
  const times = pts.map((p) => p.t);
  const capacity = Math.max(2, pts.length);
  const series = (values, key, color, extra = {}) => ({ key, color, values, ...extra });
  const c = dhState.charts;
  c.temp.chart.set({ times, capacity, series: [series(pts.map((p) => p.temp), 's1', '--series-1', { name: t('dh.temp'), fill: true })] });
  const temps = pts.map((p) => p.temp).filter((v) => v != null);
  c.temp.meta.textContent = temps.length ? t('dh.tempRange', { min: num0.format(Math.min(...temps)), max: num0.format(Math.max(...temps)) }) : '';
  c.sectors.chart.set({
    times,
    capacity,
    series: [
      series(pts.map((p) => p.realloc ?? p.media ?? null), 's1', '--series-1', { name: t('dh.realloc') }),
      series(pts.map((p) => (p.pending == null && p.offline == null ? null : (p.pending ?? 0) + (p.offline ?? 0))), 's2', '--series-2', { name: t('dh.badNow') }),
    ],
  });
  c.sectors.meta.textContent = bad.length ? bad.map((k) => dhCounterText(k, L[k])).join(' · ') : t('dh.clean');
  const hasWear = pts.some((p) => p.wear != null);
  c.wear.chart.canvas.closest('.dh-chart').hidden = !hasWear;
  if (hasWear) {
    c.wear.chart.set({ times, capacity, series: [series(pts.map((p) => p.wear), 's1', '--series-1', { name: t('dh.wear'), fill: true })] });
    c.wear.meta.textContent = L.written != null ? t('dh.writtenTotal', { v: fmtBytes(L.written) }) : '';
  }
}

async function loadDiskHealth() {
  clearTimeout(dhState.timer);
  const res = await api(`/api/disk-health?range=${dhState.range}`);
  if (res.ok) {
    dhState.data = res.data;
    renderDiskHealth();
  }
  if (currentRoute() === 'depolama') dhState.timer = setTimeout(loadDiskHealth, 10 * 60_000);
}

// ---------- Konteynerler (Docker yönetimi) ----------

const ctState = { data: null, error: null, timer: null, busy: new Set(), checking: false };
const CT_STATE = {
  running: ['ok', 'ok', 'ct.s.running'],
  restarting: ['warn', 'warn', 'ct.s.restarting'],
  paused: ['warn', 'off', 'ct.s.paused'],
  exited: ['', 'off', 'ct.s.exited'],
  created: ['', 'off', 'ct.s.created'],
  dead: ['crit', 'crit', 'ct.s.dead'],
};

function ctUpdateTag(u) {
  if (!u) return null;
  if (u.state === 'available') return h('span', { class: 'tag info', title: t('ct.updateHint') }, icon('download'), t('ct.update.available'));
  if (u.state === 'current') return h('span', { class: 'tag', title: t('ct.checked', { ago: fmtAgo(u.checkedAt) }) }, icon('ok'), t('ct.update.current'));
  if (u.state === 'pinned') return h('span', { class: 'tag', title: t('ct.pinnedHint') }, t('ct.update.pinned'));
  if (u.state === 'local') return h('span', { class: 'tag', title: t('ct.localHint') }, t('ct.update.local'));
  return h('span', { class: 'tag', title: t('ct.unreachableHint') }, t('ct.update.unknown'));
}

async function ctAction(c, action) {
  if (action !== 'start' && !(await confirmDialog(t(`ct.confirm.${action}`, { name: c.name }), t(`ct.confirmText.${action}`), t(`ct.a.${action}`)))) return;
  ctState.busy.add(c.id);
  renderContainers();
  const res = await api('/api/docker/action', { id: c.id, action });
  ctState.busy.delete(c.id);
  if (!res.ok) ctState.error = errorBox(t('ct.actionFailed', { name: c.name }));
  await loadContainers();
}

function ctRow(c) {
  const [cls, ic, label] = CT_STATE[c.state] ?? ['', 'off', c.state];
  const s = c.stats;
  const busy = ctState.busy.has(c.id);
  const actions = (c.state === 'running' || c.state === 'restarting' ? ['restart', 'stop'] : ['start']).map((a) => {
    const b = button(t(`ct.a.${a}`), null, () => ctAction(c, a));
    b.disabled = busy;
    return b;
  });
  const logs = h('a', { class: 'btn', href: `#/gunlukler/container/${encodeURIComponent(c.name)}` }, t('ct.logs'));
  const memPct = s?.mem != null && s.memLimit ? (s.mem / s.memLimit) * 100 : null;
  return h(
    'li',
    { class: `ct-item ${c.state}` },
    h(
      'div',
      { class: 'ct-main' },
      h(
        'div',
        { class: 'ct-title' },
        tag(cls, ic, busy ? t('ct.working') : t(label)),
        h('strong', null, c.name),
        c.health ? h('span', { class: `tag ${c.health === 'healthy' ? 'ok' : c.health === 'unhealthy' ? 'crit' : ''}` }, t(`ct.health.${c.health}`)) : null,
        ctUpdateTag(c.update),
      ),
      // Özetle sabitlenmiş imajın uzun sha256 kısmı yalnızca ipucunda gösterilir.
      h('div', { class: 'mono muted small ct-image', title: c.image }, c.image.replace(/@sha256:[0-9a-f]{12,}$/, '@sha256:…')),
    ),
    h(
      'div',
      { class: 'ct-stats' },
      h('span', null, h('small', null, 'CPU'), h('b', null, s ? fmtPct(s.cpu) : '—')),
      h('span', { title: s?.memLimit ? t('ct.memOf', { limit: fmtBytes(s.memLimit) }) : '' }, h('small', null, t('ct.mem')), h('b', null, s?.mem != null ? fmtBytes(s.mem) : '—'), memPct != null && memPct >= 1 ? mini(memPct) : null),
      h('span', null, h('small', null, t('ct.net')), h('b', null, s ? `↓${fmtBytes(s.netRx)} ↑${fmtBytes(s.netTx)}` : '—')),
      h('span', null, h('small', null, t('ct.up')), h('b', null, c.state === 'running' && c.startedAt ? fmtDuration(Math.max(1, (Date.now() - c.startedAt) / 1000)) : '—')),
    ),
    h(
      'div',
      { class: 'ct-foot' },
      h(
        'span',
        { class: 'muted small' },
        c.ports.length ? t('ct.ports', { list: c.ports.join(', ') }) : t('ct.noPorts'),
        c.restartCount ? h('span', { class: 'ct-restarts' }, ` · ${t('ct.restarts', { n: c.restartCount })}`) : null,
      ),
      h('span', { class: 'up-actions' }, logs, actions),
    ),
  );
}

function renderContainers() {
  const root = $('containers-root');
  if (ctState.unavailable) return fill(root, h('article', { class: 'card' }, errorBox(t(`ct.err.${ctState.unavailable}`)), h('p', { class: 'muted small' }, t('ct.unavailableHint'))));
  const d = ctState.data;
  if (!d) return fill(root, h('article', { class: 'card' }, placeholder(t('common.loading'))));
  const running = d.containers.filter((c) => c.state === 'running').length;
  const updates = d.containers.filter((c) => c.update?.state === 'available').length;
  const check = button(t('ct.checkUpdates'), null, async () => {
    ctState.checking = true;
    renderContainers();
    const res = await api('/api/docker/check-updates', {});
    ctState.checking = false;
    if (res.ok) ctState.data = res.data;
    renderContainers();
  });
  check.disabled = ctState.checking || d.checkingUpdates;
  if (ctState.checking) check.textContent = t('ct.checking');
  // Compose projesine (CasaOS uygulaması) göre gruplanır.
  const groups = new Map();
  for (const c of d.containers) {
    const key = c.project ?? '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }
  const ordered = [...groups.entries()].sort((a, b) => (a[0] === '') - (b[0] === '') || a[0].localeCompare(b[0]));
  fill(
    root,
    h(
      'article',
      { class: 'card' },
      h(
        'div',
        { class: 'card-head' },
        h('h2', { class: 'card-title' }, icon('server'), h('span', null, t('ct.title'))),
        h('span', { class: 'card-meta' }, [t('ct.meta', { running, total: d.containers.length }), updates ? t('ct.updatesMeta', { n: updates }) : null].filter(Boolean).join(' · ')),
        h('div', { class: 'card-tools' }, check),
      ),
      ctState.error,
      d.containers.length
        ? ordered.map(([project, list]) => h('section', { class: 'ct-group' }, ordered.length > 1 ? h('h3', { class: 'sub-title' }, project || t('ct.noProject')) : null, h('ul', { class: 'ct-list' }, list.map(ctRow))))
        : placeholder(t('ct.empty')),
    ),
  );
}

async function loadContainers() {
  clearTimeout(ctState.timer);
  const res = await api('/api/docker');
  if (res.ok) {
    ctState.data = res.data;
    ctState.unavailable = null;
    ctState.error = null;
  } else {
    ctState.unavailable = ['docker_unavailable', 'docker_down'].includes(res.data?.code) ? res.data.code : 'failed';
  }
  renderContainers();
  if (currentRoute() === 'konteynerler') ctState.timer = setTimeout(loadContainers, ctState.data?.checkingUpdates ? 4000 : 10_000);
}

function enterContainers() {
  renderContainers();
  loadContainers();
}

function leaveContainers() {
  clearTimeout(ctState.timer);
}

// ---------- Bölümler ve sol menü ----------

const ROUTES = {
  genel: t('nav.overview'),
  gecmis: t('nav.history'),
  'ekran-karti': t('nav.gpu'),
  depolama: t('nav.storage'),
  ag: t('nav.network'),
  donanim: t('nav.hardware'),
  surecler: t('nav.processes'),
  servisler: t('nav.services'),
  terminal: t('nav.terminal'),
  'yapay-zeka': t('nav.ai'),
  raporlar: t('nav.reports'),
  izleme: t('nav.uptime'),
  konteynerler: t('nav.containers'),
  gunlukler: t('nav.logs'),
  guvenlik: t('nav.security'),
  yedekler: t('nav.backups'),
  dosyalar: t('nav.files'),
  ayarlar: t('nav.settings'),
};
let hostName = null;

function currentRoute() {
  const route = window.location.hash.replace(/^#\/?/, '').split('/')[0];
  return Object.hasOwn(ROUTES, route) ? route : 'genel';
}

function updateTitle() {
  const page = ROUTES[currentRoute()];
  document.title = hostName ? `${page} · ${hostName}` : `${page} · ${t('app.name')}`;
}

const sidebar = $('sidebar');
const backdrop = $('sidebar-backdrop');
const menuToggle = $('menu-toggle');

function setSidebar(open) {
  sidebar.classList.toggle('open', open);
  backdrop.hidden = !open;
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', t(open ? 'menu.close' : 'menu.open'));
}

function applyRoute() {
  const route = currentRoute();
  document.body.dataset.route = route;
  $('page-title').textContent = ROUTES[route];
  for (const link of document.querySelectorAll('.nav-item')) {
    if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  updateTitle();
  setSidebar(false);
  if (route === 'ayarlar') enterSettings();
  else leaveSettings();
  if (route === 'raporlar') enterReports();
  else leaveReports();
  if (route === 'ekran-karti') loadOllama();
  else clearTimeout(ollamaTimer);
  if (route === 'ag') loadSpeed();
  else clearTimeout(speed.timer);
  if (trafficVisible()) loadTraffic();
  else clearTimeout(traffic.timer);
  if (route === 'gecmis') enterHistory();
  else leaveHistory();
  if (route === 'yapay-zeka') enterAi();
  else leaveAi();
  if (route === 'terminal') enterTerminal();
  else leaveTerminal();
  if (route === 'depolama') enterStorage();
  if (route === 'gunlukler') enterLogs();
  else leaveLogs();
  if (route === 'guvenlik') enterSecurity();
  if (route === 'dosyalar') enterFiles();
  else closeViewer();
  if (route === 'yedekler') enterBackups();
  else leaveBackups();
  if (route === 'izleme') enterUptime();
  else leaveUptime();
  if (route === 'konteynerler') enterContainers();
  else leaveContainers();
  window.scrollTo(0, 0);
  // Gizliyken genişliği sıfır olan grafikler görünür olunca yeniden çizilir.
  requestAnimationFrame(redrawCharts);
}

window.addEventListener('hashchange', applyRoute);
menuToggle.addEventListener('click', () => setSidebar(!sidebar.classList.contains('open')));
backdrop.addEventListener('click', () => setSidebar(false));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && sidebar.classList.contains('open')) {
    setSidebar(false);
    menuToggle.focus();
  }
});
applyRoute();

// ---------- Kullanıcı menüsü ----------

const userButton = $('user-button');
const dropdown = $('user-dropdown');

function toggleMenu(open) {
  dropdown.hidden = !open;
  userButton.setAttribute('aria-expanded', String(open));
  if (open) $('logout').focus();
}

userButton.addEventListener('click', () => toggleMenu(dropdown.hidden));
document.addEventListener('click', (event) => {
  if (!dropdown.hidden && !event.target.closest('.user-menu')) toggleMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !dropdown.hidden) {
    toggleMenu(false);
    userButton.focus();
  }
});

$('logout').addEventListener('click', async () => {
  try {
    await fetch(new URL('/logout', window.location.origin), { method: 'POST' });
  } catch {
    /* sunucuya ulaşılamasa da giriş ekranına dönülür */
  }
  window.location.replace('/login');
});

// ---------- Tema ----------

$('theme-toggle').addEventListener('click', () => {
  const next = document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark';
  writePref(THEME_KEY, next);
  applyAppearance();
});
darkQuery.addEventListener('change', () => applyAppearance());
applyAppearance();
applyOverview();

poll();
