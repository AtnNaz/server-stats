import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { evaluateAlerts, evaluatePressure } from '../src/alerts.js';
import { createEventLog } from '../src/events.js';
import { createPackageLog, parseAptHistory } from '../src/package-log.js';

const S = 1000;
const MIN = 60 * S;
const DAY = 24 * 60 * MIN;
const TH = { disk: [85, 95], memory: [85, 95], cpu: [80, 95], temperature: [80, 90] };
const section = { storage: { devices: [] }, services: { units: [] }, system: { disks: [] }, sensors: { groups: [] }, gpu: { disabled: true } };

function setup(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'events-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const clock = { t: Date.UTC(2026, 0, 10, 12) };
  return { dir, clock, create: () => createEventLog({ dir, now: () => clock.t }) };
}
const disk = (percent) => ({ key: 'disk:/srv', kind: 'disk', level: percent >= 95 ? 'crit' : 'warn', value: percent, params: { mount: '/srv', percent } });

test('uyarılar: eşikler, onaylanmış disk ve kapsam', () => {
  const snapshot = {
    ...section,
    storage: {
      devices: [
        { name: 'sda', model: 'Örnek', mounts: ['/'], smart: { serial: 'A1', status: 'crit', reasons: ['x'] } },
        { name: 'sdb', mounts: ['/mnt/veri'], smart: { serial: 'B2', status: 'warn', acknowledged: true, statusWithoutSectors: 'ok', reasons: ['s'], sectorReasons: ['s'] } },
      ],
    },
    services: { units: [{ name: 'web', active: 'failed' }, { name: 'db', active: 'active' }] },
    system: { disks: [{ mount: '/', percent: 86, available: 5 }, { mount: '/nfs', error: 'x' }] },
    sensors: { groups: [{ name: 'CPU', temps: [{ label: 'a', value: 85 }, { label: 'b', value: 91 }] }] },
    gpu: { gpus: [{ id: 'g0', name: 'GPU', temperature: 70 }] },
  };
  const { alerts, held } = evaluateAlerts({ snapshot, thresholds: TH, diskAlerts: [], uptimeDown: [{ id: 'm1', name: 'Site', since: 5 }], backup: { ok: false, error: 'rate_limited', lastOk: 0 } });
  assert.deepEqual(alerts.map((a) => [a.key, a.level]), [['smart:A1', 'crit'], ['service:web', 'crit'], ['temp:CPU', 'crit'], ['uptime:m1', 'crit'], ['disk:/', 'warn']]);
  assert.equal(alerts[0].params.disk, '/');
  assert.deepEqual([...held], ['disk:/nfs']);
});

test('uyarılar: okunamayan bölüm açık uyarıyı kapatmaz', () => {
  const { alerts, held } = evaluateAlerts({ snapshot: { ...section, services: { error: 'x' } }, thresholds: TH, backup: { running: true } });
  assert.deepEqual(alerts, []);
  assert.deepEqual([...held].sort(), ['backup', 'sectors', 'service']);
});

test('uzun süren darboğaz 5 dakikalık ortalamadan bulunur, yarısına inene kadar açık kalır', () => {
  const p = (v) => ({ resources: { cpu: null, memory: null, io: { some: [0, 0, v] } } });
  assert.equal(evaluatePressure(p(60)).alerts[0].key, 'pressure:io');
  assert.deepEqual([...evaluatePressure(p(30)).held], ['pressure:io']);
  assert.equal(evaluatePressure(p(10)).held.size, 0);
  assert.ok(evaluatePressure({ error: 'x' }).held.has('pressure'));
});

test('kısa dalgalanma olay olmaz; süren uyarı bir kez açılır ve kapanır', (t) => {
  const { clock, create } = setup(t);
  const log = create();
  const t0 = clock.t;
  log.track([disk(86)]);
  clock.t += 10 * S;
  log.track([]);
  clock.t += 60 * S;
  assert.equal(log.query(DAY).events.length, 0);

  const start = clock.t;
  log.track([disk(86)]);
  clock.t += 30 * S;
  log.track([disk(96)]);
  clock.t += 10 * S;
  log.track([disk(97)]);
  clock.t += 10 * S;
  log.track([]);
  clock.t += 60 * S;
  log.track([disk(86)]);
  assert.equal(log.query(DAY).events[0].end, null);
  clock.t += 10 * S;
  const gone = clock.t;
  log.track([]);
  clock.t += 5 * MIN;
  log.track([], new Set(['disk']));
  assert.equal(log.query(DAY).events[0].end, null);
  log.track([]);
  clock.t += 2 * MIN;
  log.track([]);
  const [e, ...rest] = log.query(DAY).events;
  assert.equal(rest.length, 0);
  assert.deepEqual([e.t, e.level, e.params.percent], [start, 'crit', 97]);
  assert.ok(e.end > gone && e.t > t0);
});

test('açık uyarı panel yeniden başlayınca ikinci kez yazılmaz', (t) => {
  const { clock, create } = setup(t);
  const a = create();
  a.track([disk(90)]);
  clock.t += MIN;
  a.track([disk(90)]);
  a.stop();
  clock.t += MIN;
  const b = create();
  b.track([disk(90)]);
  clock.t += MIN;
  b.track([disk(90)]);
  assert.equal(b.query(DAY).events.length, 1);
});

test('yeniden başlatma: düzgün, beklenmedik ve yalnızca panelin yeniden başlaması', (t) => {
  const { clock, create } = setup(t);
  const boot = (bootId, uptime, extra = {}) => {
    const log = create();
    log.start({ bootId, uptime, version: '1.0.0', kernel: '6.1', ...extra });
    return log;
  };
  let log = boot('a', 3600);
  assert.equal(log.query(DAY).events[0].clean, null);
  log.stop();
  clock.t += MIN;
  log = boot('a', 3660, { version: '1.0.1' });
  assert.deepEqual(log.query(DAY).events.map((e) => e.type), ['panel', 'boot']);
  log.stop();
  clock.t += 3 * MIN;
  log = boot('b', 60, { version: '1.0.1', kernel: '6.2' });
  let e = log.query(DAY).events[0];
  assert.deepEqual([e.clean, e.downMs, e.kernel], [true, 2 * MIN, ['6.1', '6.2']]);
  clock.t += MIN;
  log.heartbeat();
  clock.t += 10 * MIN;
  log = boot('c', 60, { version: '1.0.1', kernel: '6.2' });
  e = log.query(DAY).events[0];
  assert.deepEqual([e.clean, e.downMs], [false, 9 * MIN]);
  assert.equal(e.kernel, undefined);
});

test('bellek yetersizliği: ilk çalışmada eski sayı olay olmaz, artış birleştirilir', (t) => {
  const { clock, create } = setup(t);
  const log = create();
  log.start({ bootId: 'a', uptime: 10 });
  log.oom(4);
  log.oom(null);
  assert.equal(log.query(DAY).events.filter((e) => e.type === 'oom').length, 0);
  log.oom(5);
  clock.t += MIN;
  log.oom(7);
  assert.deepEqual(log.query(DAY).events.filter((e) => e.type === 'oom').map((e) => e.count), [3]);
});

const APT = `
Start-Date: 2026-01-09  06:10:00
Commandline: /usr/bin/unattended-upgrade
Upgrade: libfoo1:amd64 (1.0-1, 1.0-2), foo-common:amd64 (1.0-1, 1.0-2)
End-Date: 2026-01-09  06:10:05

Start-Date: 2026-01-09  06:10:20
Commandline: /usr/bin/unattended-upgrade
Upgrade: bar:amd64 (2:2.0, 2:2.1)
End-Date: 2026-01-09  06:10:25

Start-Date: 2026-01-09  15:00:00
Commandline: apt install htop
Requested-By: ornek (1000)
Install: htop:amd64 (3.0), libnl-3-200:amd64 (3.5, automatic)
End-Date: 2026-01-09  15:00:03

Start-Date: 2026-01-09  16:00:00
Commandline: apt upgrade
Upgrade: yarim:amd64 (1, 2)
`;

test('apt kayıtları: biten işlemler alınır, art arda gelen otomatik güncellemeler birleşir', (t) => {
  const entries = parseAptHistory(APT);
  assert.deepEqual(entries.map((e) => [e.auto, e.upgraded, e.installed]), [
    [true, ['libfoo1', 'foo-common'], []],
    [true, ['bar'], []],
    [false, [], ['htop', 'libnl-3-200']],
  ]);
  const { clock, create } = setup(t);
  clock.t = new Date(2026, 0, 10, 12).getTime();
  const log = create();
  log.packages(entries);
  log.packages(entries);
  const events = log.query(7 * DAY).events;
  assert.equal(events.length, 2);
  assert.deepEqual([events[1].auto, events[1].upgraded, events[1].names], [true, 3, ['libfoo1', 'foo-common', 'bar']]);
  assert.ok(!JSON.stringify(events).includes('ornek'));
});

test('apt kayıt dosyası yoksa olay geçmişi bozulmaz', async (t) => {
  const { dir } = setup(t);
  const file = path.join(dir, 'history.log');
  const log = createPackageLog({ file });
  assert.deepEqual(await log.read(), { available: false, entries: [] });
  writeFileSync(file, APT);
  assert.equal((await log.read()).entries.length, 3);
  assert.deepEqual(await log.read(), { available: true, entries: [] });
});

test('yardımcı işlemleri: yeniden başlatma ve başarısız güncelleme alınır, tekrar yazılmaz', (t) => {
  const { clock, create } = setup(t);
  const log = create();
  const list = [
    { time: clock.t - 1, type: 'action', action: 'reboot', ok: true },
    { time: clock.t - 2, type: 'action', action: 'update', ok: false, message: 'apt_update_failed' },
    { time: clock.t - 3, type: 'action', action: 'update', ok: true },
    { time: clock.t - 4, type: 'action', action: 'refresh', ok: true },
    { time: clock.t - 5, type: 'settings', ok: true },
  ];
  log.actions(list, { packageLog: true });
  log.actions(list, { packageLog: true });
  assert.deepEqual(log.query(DAY).events.map((e) => [e.action, e.ok]), [['reboot', true], ['update', false]]);
});

test('eski olaylar silinir, bozuk dosya paneli durdurmaz', (t) => {
  const { dir, clock, create } = setup(t);
  let log = create();
  log.start({ bootId: 'a', uptime: 0, version: '1' });
  log.stop();
  clock.t += 31 * DAY;
  log = create();
  log.start({ bootId: 'a', uptime: 0, version: '2' });
  assert.deepEqual(log.query(60 * DAY).events.map((e) => e.type), ['panel']);
  writeFileSync(path.join(dir, 'events.json'), '{yarım');
  assert.deepEqual(create().query(DAY).events, []);
});
