import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { renderScreen, collectAlerts, diffFrames, monitorConnected, fit, fmtBytes, fmtUptime, mainInterface, graphRows, tempLevel, cpuShare } from '../src/console-view.js';
import { createConsoleFeed } from '../src/console-feed.js';
import { createHelper } from '../bin/serverhealth-helper.js';
import { validateRequest } from '../src/system-settings.js';
import { MESSAGES } from '../src/messages.js';
import { setLanguage, t } from '../src/i18n.js';

const strip = (s) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
const width = (s) => [...strip(s)].length;
const GB = 1024 ** 3;

function sample(overrides = {}) {
  return {
    lang: 'tr',
    interval: 2,
    blank: 15,
    hideAddresses: false,
    panel: { scheme: 'http', port: 8080 },
    updates: { pending: 3, rebootRequired: false },
    diskAlerts: [],
    uptimeDown: [],
    snapshot: {
      time: 0,
      system: {
        host: { hostname: 'ornek-sunucu', os: 'Ubuntu 24.04 LTS', uptime: 93784 },
        cpu: { usage: 34, count: 8, load: [1.2, 0.9, 0.8] },
        memory: { total: 32 * GB, used: 16 * GB, percent: 50, swapTotal: 8 * GB, swapUsed: 0 },
        disks: [
          { mount: '/', total: 500 * GB, used: 60 * GB, percent: 12 },
          { mount: '/mnt/veri', total: 2000 * GB, used: 1840 * GB, percent: 92 },
        ],
      },
      network: { interfaces: [{ name: 'eth0', state: 'up', addresses: ['192.0.2.10/24'], rxRate: 1048576, txRate: 2048 }] },
      storage: {
        devices: [
          { name: 'sda', mounts: ['/'], smart: { status: 'ok', temperature: 30, reasons: [] } },
          { name: 'sdb', mounts: ['/mnt/veri'], smart: { status: 'warn', temperature: 41, reasons: ['8 yeniden atanmış sektör'] } },
        ],
      },
      sensors: { cpu: { package: 55, high: 80 } },
      gpu: { disabled: true },
      services: {
        units: [
          { name: 'ssh', load: 'loaded', active: 'active' },
          { name: 'nginx', load: 'loaded', active: 'failed' },
          { name: 'yok', load: 'not-found', active: 'inactive' },
        ],
      },
      docker: { total: 3, running: 2, containers: [{ name: 'app', status: 'Up 2 hours (unhealthy)' }, { name: 'db', status: 'Up 2 hours' }] },
      processes: { byCpu: [{ name: 'node', cpu: 12.5, memory: 200 * 1024 * 1024, user: 'serverhealth' }] },
    },
    ...overrides,
  };
}

test('sunucu ekranı: her satır ekran genişliğinde, satır sayısı ekran yüksekliğinde', () => {
  setLanguage('tr');
  for (const [cols, rows] of [[80, 25], [120, 40], [240, 67], [40, 10]]) {
    const lines = renderScreen(sample(), { cols, rows, now: Date.UTC(2026, 0, 2, 3, 4, 5), t });
    assert.equal(lines.length, rows);
    for (const line of lines) assert.equal(width(line), cols);
  }
});

test('sunucu ekranı: eksik değerler (ilk örnek) ekranı bozmaz', () => {
  setLanguage('tr');
  const data = sample();
  data.snapshot.processes.byCpu = [{ name: 'yeni', cpu: null, memory: null, user: null }];
  data.snapshot.system.cpu = { usage: null, count: null, load: [null, 1, 2] };
  data.snapshot.system.memory = {};
  data.snapshot.network.interfaces[0].rxRate = null;
  const lines = renderScreen(data, { cols: 120, rows: 40, now: 0, t });
  assert.equal(lines.length, 40);
  assert.match(lines.map(strip).join('\n'), /yeni\s+—/);
});

test('sunucu ekranı: bilgiler, uyarılar ve adresler', () => {
  setLanguage('tr');
  const text = renderScreen(sample(), { cols: 120, rows: 40, now: 0, t }).map(strip).join('\n');
  assert.match(text, /NODE STATS/);
  assert.match(text, /ornek-sunucu/);
  assert.match(text, /İŞLEMCİ/);
  assert.match(text, /\/mnt\/veri/);
  assert.match(text, /192\.0\.2\.10/);
  assert.match(text, /http:\/\/192\.0\.2\.10:8080/);
  assert.match(text, /nginx servisi çöktü/);
  assert.match(text, /\[ HATA \] nginx/);
  assert.doesNotMatch(text, /\byok\b/);
  assert.match(text, /app konteyneri sağlıksız/);

  const hidden = renderScreen(sample({ hideAddresses: true }), { cols: 120, rows: 40, now: 0, t }).map(strip).join('\n');
  assert.doesNotMatch(hidden, /192\.0\.2\.10|ornek-sunucu/);
});

test('sunucu ekranı: panel bağlantısı yokken bekleme iletisi', () => {
  setLanguage('tr');
  const text = renderScreen(null, { cols: 80, rows: 25, now: 0, t }).map(strip).join('\n');
  assert.match(text, /bağlanılıyor/);
  const lost = renderScreen({ error: true }, { cols: 80, rows: 25, now: 0, t }).map(strip).join('\n');
  assert.match(lost, /bağlantı kesildi/);
});

test('geniş ekran: iki sütun, grafikler, çekirdekler, disk G/Ç, trafik ve sensörler', () => {
  setLanguage('tr');
  const data = sample();
  data.history = { minutes: 10, cpu: [10, 50, 90, null, 30], mem: [50, 50, 50, 50, 50], gpu: [], net: { eth0: [[0, 1e6, 2e6], [0, 1e3, 2e3]] } };
  data.snapshot.system.cpu.cores = Array.from({ length: 12 }, (_, i) => i * 8);
  data.snapshot.storage.devices[0] = { ...data.snapshot.storage.devices[0], model: 'Ornek SSD', readRate: 5e6, writeRate: 0, busy: 12 };
  data.snapshot.sensors.groups = [{ name: 'İşlemci', temps: [{ label: 'Paket', value: 55, high: 80 }], fans: [{ label: 'CPU fanı', rpm: 1200 }] }];
  data.trafficToday = { eth0: [41e9, 3e9], lo: [0, 0] };
  const lines = renderScreen(data, { cols: 240, rows: 67, now: 0, t });
  assert.equal(lines.length, 67);
  for (const line of lines) assert.equal(width(line), 240);
  const text = lines.map(strip).join('\n');
  data.version = '9.9.9';
  data.updates = { pending: 4, security: 1, rebootRequired: true, lastAutoRun: null };
  data.backup = null;
  data.report = { date: '2026-01-01', status: 'attention', summary: 'Kısa bir özet.' };
  data.monitors = [{ name: 'Web', status: 'down', ms: null, uptime24h: 90 }];
  data.ports = [{ proto: 'tcp', port: 22 }, { proto: 'tcp', port: 22 }, { proto: 'udp', port: 53 }];
  data.snapshot.processes.byMem = [{ name: 'bellekci', cpu: 1, memory: 4 * GB, user: 'root' }];
  for (const s of ['SİSTEM', 'Node Stats v9.9.9', 'BAKIM', '4 bekliyor · 1 güvenlik', 'Yeniden başlatma  gerekiyor', 'GitHub yedeği     kapalı', '2026-01-01 · dikkat', 'Kısa bir özet.', 'SERVİS İZLEME', '[ HATA ] Web', 'DIŞARIYA AÇIK PORTLAR (2)', 'EN ÇOK BELLEK', 'bellekci']) assert.ok(renderScreen(data, { cols: 240, rows: 67, now: 0, t }).map(strip).join('\n').includes(s), s);
  assert.doesNotMatch(renderScreen(data, { cols: 240, rows: 67, now: 0, t }).map(strip).join('\n'), /İŞLEMCİ  \[/);
  for (const s of ['İŞLEMCİ · son 10 dk', 'BELLEK · son 10 dk', '↓ indirme', 'ÇEKİRDEKLER (12)', 'DİSK OKUMA / YAZMA', 'Ornek SSD', 'BUGÜNKÜ TRAFİK', '38.2 GB', 'SICAKLIK VE FANLAR', '1200 rpm', '│']) assert.ok(text.includes(s), s);
  assert.doesNotMatch(text, /GPU · son/);
  const narrow = renderScreen(data, { cols: 120, rows: 40, now: 0, t }).map(strip).join('\n');
  assert.doesNotMatch(narrow, /ÇEKİRDEKLER|│/);
});

test('grafik: yükseklik ve boş geçmiş', () => {
  const rows = graphRows([0, 50, 100], 3, 2, 100, () => null).map((r) => r.map((p) => p[0]).join(''));
  assert.deepEqual(rows, ['  █', '─██']);
  const half = graphRows([25], 1, 2, 100, () => null).map((r) => r.map((p) => p[0]).join(''));
  assert.deepEqual(half, [' ', '▒']);
  const empty = graphRows([], 4, 2, 0, () => null).map((r) => r.map((p) => p[0]).join(''));
  assert.deepEqual(empty, ['    ', '    ']);
  const wide = graphRows(Array.from({ length: 100 }, (_, i) => i), 10, 3, 100, () => null);
  assert.equal(wide.length, 3);
  assert.equal(wide[0].map((p) => p[0]).join('').length, 10);
});

test('uyarılar: önem sırasına göre, bilinen disk sorunu uyarı vermez', () => {
  setLanguage('tr');
  const alerts = collectAlerts(sample(), t);
  assert.equal(alerts[0][0], 'fail');
  assert.ok(alerts.some(([, text]) => /\/mnt\/veri %92 dolu/.test(text)));
  assert.ok(alerts.some(([, text]) => /yeniden atanmış/.test(text)));
  assert.equal(alerts.at(-1)[0], 'info');

  const acked = sample();
  acked.snapshot.storage.devices[1].smart.acknowledged = true;
  assert.ok(!collectAlerts(acked, t).some(([, text]) => /yeniden atanmış/.test(text)));
});

test('sıcaklık: sarı/kırmızı görünen her değer uyarı da verir, panel eşikleri kullanılır', () => {
  setLanguage('tr');
  const data = sample();
  data.snapshot.sensors = {
    cpu: { package: 76, high: 80, crit: 100 },
    groups: [
      { name: 'İşlemci', temps: [{ label: 'Paket', value: 76, high: 80, crit: 100 }, { label: 'Çekirdek 20', value: 80, high: 80, crit: 100 }] },
      { name: 'Anakart', temps: [{ label: 'Sistem', value: 40 }] },
    ],
  };
  data.snapshot.gpu = { gpus: [{ name: 'Ornek GPU', temperature: 83, utilization: 98 }] };
  const texts = collectAlerts(data, t).map(([, text]) => text);
  assert.ok(texts.includes('İşlemci sıcak: 80°C'));
  assert.ok(texts.includes('Ornek GPU sıcak: 83°C'));
  assert.ok(!texts.some((x) => x.startsWith('Anakart')));
  data.thresholds = { temperature: [85, 95] };
  assert.ok(!collectAlerts(data, t).some(([, text]) => text.startsWith('Ornek GPU')));
  data.snapshot.gpu.gpus[0].temperature = 96;
  assert.equal(collectAlerts(data, t).find(([, text]) => text.startsWith('Ornek GPU'))[0], 'fail');
  assert.equal(tempLevel(80, { high: 80, crit: 100 }), 'warn');
  assert.equal(tempLevel(79, {}, [80, 90]), null);
  assert.equal(tempLevel(90, {}, [80, 90]), 'crit');
});

test('süreçler: işlemci bütün işlemciye oranlanır, bellek listesinde önce bellek gelir', () => {
  setLanguage('tr');
  const data = sample();
  data.snapshot.system.cpu.count = 28;
  data.snapshot.processes.byCpu = [{ name: 'llama-server', cpu: 431, memory: 8.4 * GB, memoryPercent: 27.4, user: 'ollama' }];
  data.snapshot.processes.byMem = data.snapshot.processes.byCpu;
  const text = renderScreen(data, { cols: 240, rows: 67, now: 0, t }).map(strip).join('\n');
  assert.match(text, /llama-server\s+15\.4%\s+4\.3\s+8\.4 GB/);
  assert.match(text, /llama-server\s+8\.4 GB\s+27\.4%\s+15\.4%/);
  assert.doesNotMatch(text, /431/);
  assert.equal(cpuShare(431, 28).toFixed(1), '15.4');
});

test('yardımcı biçimler', () => {
  setLanguage('tr');
  assert.equal(fmtBytes(1536), '1.5 KB');
  assert.equal(fmtBytes(500 * GB), '500 GB');
  assert.equal(fmtUptime(93784, t), '1g 2s 3dk');
  assert.equal(width(fit(['çok uzun bir metin'], 5)), 5);
  assert.equal(mainInterface([{ name: 'tailscale0', state: 'up', addresses: ['100.64.0.1/32'] }, { name: 'eth0', state: 'up', addresses: ['192.0.2.1/24'] }]).name, 'eth0');
});

test('ekran farkı: yalnızca değişen satırlar yazılır', () => {
  assert.equal(diffFrames(['a', 'b', 'c'], ['a', 'x', 'c']), '\x1b[2;1Hx');
  assert.equal(diffFrames(null, ['a']), '\x1b[1;1Ha');
});

test('monitör algılama: bağlı çıkış yoksa çizim durur, DRM yoksa çizilir', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'serverhealth-drm-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(monitorConnected(path.join(dir, 'yok')), true);
  mkdirSync(path.join(dir, 'card0-HDMI-A-1'));
  writeFileSync(path.join(dir, 'card0-HDMI-A-1/status'), 'disconnected\n');
  assert.equal(monitorConnected(dir), false);
  mkdirSync(path.join(dir, 'card1-DP-1'));
  writeFileSync(path.join(dir, 'card1-DP-1/status'), 'connected\n');
  assert.equal(monitorConnected(dir), true);
});

test('ekranda kullanılan her metin bütün dillerde var', () => {
  const source = readFileSync(new URL('../src/console-view.js', import.meta.url), 'utf8');
  const used = new Set([...source.matchAll(/\bt\(\s*'([\w.]+)'/g)].map((m) => m[1]));
  for (const k of ['ok', 'warn', 'fail', 'off', 'info']) used.add(`con.tag.${k}`);
  for (const k of ['ok', 'warn', 'crit', 'unknown']) used.add(`con.smart.${k}`);
  for (const k of ['good', 'attention', 'critical']) used.add(`con.report.${k}`);
  for (const lang of Object.keys(MESSAGES)) assert.deepEqual([...used].filter((k) => !(k in MESSAGES[lang])), [], lang);
});

test('panel soketi: bağlanan ekrana son veri satır olarak gönderilir', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'serverhealth-feed-'));
  const socketPath = path.join(dir, 'console.sock');
  let n = 0;
  const feed = createConsoleFeed({ socketPath, payload: async () => ({ n: ++n }) });
  t.after(() => {
    feed.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  assert.equal(await feed.start(), true);
  const lines = await new Promise((resolve, reject) => {
    const got = [];
    const client = net.createConnection(socketPath);
    client.setEncoding('utf8');
    let buf = '';
    client.on('data', (chunk) => {
      buf += chunk;
      const parts = buf.split('\n');
      buf = parts.pop();
      got.push(...parts.map((l) => JSON.parse(l)));
      if (got.length === 1) feed.push();
      if (got.length === 2) {
        client.end();
        resolve(got);
      }
    });
    client.on('error', reject);
  });
  assert.deepEqual(lines, [{ n: 1 }, { n: 2 }]);
  assert.equal(await createConsoleFeed({ socketPath: undefined, payload: async () => ({}) }).start(), false);
});

const PLATFORM = { packageManager: 'apt', systemctl: '/usr/bin/systemctl', autoUpdates: true, updateNow: true, smartTests: true, unattendedInstalled: true, console: true };

test('sunucu ekranı ayarı: doğrulanır, servis açılıp kapanır, varsayılan kapalı', async (t) => {
  assert.ok(validateRequest({ type: 'settings', settings: { console: { enabled: true, interval: 5, blank: 0, hideAddresses: true } } }).request);
  assert.deepEqual(validateRequest({ type: 'settings', settings: { console: { interval: 3, blank: 10, tty: 1 } } }).errors, ['console.interval', 'console.blank', 'console.tty']);

  const root = mkdtempSync(path.join(tmpdir(), 'serverhealth-helper-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const queue = path.join(root, 'var/lib/serverhealth-queue');
  mkdirSync(queue, { recursive: true });
  const put = (name, obj) => writeFileSync(path.join(queue, name), JSON.stringify(obj));
  const status = () => JSON.parse(readFileSync(path.join(root, 'var/lib/serverhealth/system.json'), 'utf8'));
  const helper = createHelper({ root, dryRun: true, now: () => 1700000000000, platformOverride: PLATFORM });

  await helper.processQueue();
  assert.deepEqual(status().settings.console, { enabled: false, interval: 2, blank: 15, hideAddresses: false });

  put('1.json', { type: 'settings', settings: { console: { enabled: true, interval: 1 } } });
  await helper.processQueue();
  assert.ok(helper.commands.includes('/usr/bin/systemctl enable --now serverhealth-console.service'));
  assert.deepEqual(status().settings.console, { enabled: true, interval: 1, blank: 15, hideAddresses: false });

  put('2.json', { type: 'settings', settings: { console: { enabled: false } } });
  await helper.processQueue();
  assert.ok(helper.commands.includes('/usr/bin/systemctl disable --now serverhealth-console.service'));
  assert.equal(status().settings.console.enabled, false);

  const unsupported = createHelper({ root, dryRun: true, now: () => 1700000000001, platformOverride: { ...PLATFORM, console: false } });
  put('3.json', { type: 'settings', settings: { console: { enabled: true } } });
  await unsupported.processQueue();
  assert.match(readFileSync(path.join(root, 'var/lib/serverhealth/actions.jsonl'), 'utf8'), /console_unsupported/);
  assert.equal(existsSync(path.join(root, 'etc/systemd/system/serverhealth-console.service')), false);
});
