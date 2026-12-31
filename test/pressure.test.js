import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPressureCollector, parseOomKills, parsePressure, pressureVerdict } from '../src/collectors/pressure.js';
import { sampleOf } from '../src/history-store.js';

const line = (kind, a, b, c) => `${kind} avg10=${a} avg60=${b} avg300=${c} total=12345\n`;
const only = (values) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { some: [v, 0, 0] }]));

test('PSI satırları okunur; eksik ya da bozuk içerik null olur', () => {
  assert.deepEqual(parsePressure(line('some', '12.50', '3.00', '0.75') + line('full', '1.00', '0.50', '0.00')), { some: [12.5, 3, 0.75], full: [1, 0.5, 0] });
  assert.deepEqual(parsePressure(line('some', '0.00', '0.00', '0.00')), { some: [0, 0, 0] });
  assert.equal(parsePressure(''), null);
});

test('darboğaz: en ağır basan kaynak seçilir, bellek diskten önce gelir', () => {
  assert.equal(pressureVerdict(only({ cpu: 19, memory: 4, io: 19 })), null);
  assert.deepEqual(pressureVerdict(only({ cpu: 25, memory: 0, io: 45 })), { resource: 'io', level: 'warn' });
  assert.deepEqual(pressureVerdict(only({ cpu: 70, memory: 0, io: 30 })), { resource: 'cpu', level: 'crit' });
  assert.deepEqual(pressureVerdict(only({ cpu: 0, memory: 8, io: 80 })), { resource: 'memory', level: 'warn' });
  assert.equal(pressureVerdict({ cpu: null, memory: null, io: null }), null);
});

test('PSI kapalıysa toplayıcı hata vermez', async () => {
  const fail = (code) => async (file) => {
    if (file === '/proc/vmstat') return 'pgfault 1\noom_kill 3\n';
    throw Object.assign(new Error(code), { code });
  };
  for (const code of ['ENOENT', 'EOPNOTSUPP']) {
    const r = await createPressureCollector({ read: fail(code) }).collect();
    assert.equal(r.supported, false);
    assert.equal(r.verdict, null);
    assert.equal(r.oomKills, 3);
  }
  await assert.rejects(createPressureCollector({ read: fail('EIO') }).collect());
  assert.equal(parseOomKills('pgfault 1\n'), null);
});

test('PSI değerleri uzun süreli geçmişe girer', () => {
  const s = sampleOf({ pressure: { resources: only({ cpu: 1, memory: 2, io: 3 }) } });
  assert.deepEqual([s.psiCpu, s.psiMem, s.psiIo], [1, 2, 3]);
  assert.equal(sampleOf({}).psiIo, null);
});
