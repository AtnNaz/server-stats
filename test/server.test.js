import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from '../src/auth.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function startServer(t, { auth = null } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'serverhealth-'));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const file = path.join(dir, 'config.json');
  writeFileSync(
    file,
    JSON.stringify({ host: '127.0.0.1', port, updateCheck: false, auth: auth ?? { username: 'admin', passwordHash: await hashPassword('dogru-sifre') }, system: { statusFile: path.join(dir, 'system.json') }, query: { socket: path.join(dir, 'query.sock') } }),
  );
  const env = { ...process.env, STATE_DIRECTORY: path.join(dir, 'state') };
  const child = spawn(process.execPath, ['src/server.js', '--config', file], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => {
    // Sunucu kapanırken oturum dosyasını yazar; klasör ancak süreç bitince silinir.
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill();
      await exited;
    }
    rmSync(dir, { recursive: true, force: true });
  });
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk) => String(chunk).includes('adresinde çalışıyor') && resolve());
    child.on('exit', (code) => reject(new Error(`sunucu kapandı (${code})`)));
  });
  return { base: `http://127.0.0.1:${port}`, dir };
}

const login = (base, body, headers = { Origin: base }) =>
  fetch(`${base}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('giriş akışı: yönlendirme, giriş, çerez, çıkış ve Basic Auth', async (t) => {
  const { base } = await startServer(t);

  const root = await fetch(`${base}/`, { redirect: 'manual' });
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('location'), '/login');

  const page = await fetch(`${base}/login`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Oturum açın/);

  const anonymous = await fetch(`${base}/api/stats`);
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.headers.get('www-authenticate'), null); // tarayıcı kendi penceresini açmasın

  assert.equal((await login(base, { username: 'admin', password: 'dogru-sifre' }, {})).status, 403); // Origin yok
  assert.equal((await login(base, { username: 'admin', password: 'dogru-sifre' }, { Origin: 'http://kotu.example' })).status, 403);

  const wrong = await login(base, { username: 'admin', password: 'yanlis' });
  assert.equal(wrong.status, 401);
  assert.equal((await wrong.json()).attemptsLeft, 4);

  const ok = await login(base, { username: 'admin', password: 'dogru-sifre', remember: true });
  assert.equal(ok.status, 200);
  const setCookie = ok.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly; SameSite=Strict; Max-Age=2592000/);
  const cookie = setCookie.split(';')[0];

  const stats = await fetch(`${base}/api/stats`, { headers: { Cookie: cookie } });
  assert.equal(stats.status, 200);
  const data = await stats.json();
  assert.equal(data.user, 'admin');
  assert.ok('snapshot' in data && 'history' in data);
  assert.ok(Array.isArray(data.alerts));

  const events = await fetch(`${base}/api/events?range=7d`, { headers: { Cookie: cookie } });
  assert.equal(events.status, 200);
  assert.ok(Array.isArray((await events.json()).events));
  assert.equal((await fetch(`${base}/api/events?range=99y`, { headers: { Cookie: cookie } })).status, 400);
  assert.equal((await fetch(`${base}/api/events`)).status, 401);

  const again = await fetch(`${base}/login`, { headers: { Cookie: cookie }, redirect: 'manual' });
  assert.equal(again.status, 302);
  assert.equal(again.headers.get('location'), '/');

  const basic = await fetch(`${base}/`, { headers: { Authorization: `Basic ${Buffer.from('admin:dogru-sifre').toString('base64')}` } });
  assert.equal(basic.status, 200);

  const logout = await fetch(`${base}/logout`, { method: 'POST', headers: { Cookie: cookie, Origin: base } });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await fetch(`${base}/api/stats`, { headers: { Cookie: cookie } })).status, 401);
});

const post = (base, pathname, body, cookie) =>
  fetch(`${base}${pathname}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, ...(cookie && { Cookie: cookie }) }, body: JSON.stringify(body) });

async function signIn(base, password = 'dogru-sifre') {
  const res = await login(base, { username: 'admin', password });
  return res.ok ? res.headers.get('set-cookie').split(';')[0] : null;
}

test('ayarlar: kaydetme, dil, şifre değiştirme ve sistem isteği kuyruğu', async (t) => {
  const { base, dir } = await startServer(t);
  const cookie = await signIn(base);
  const basic = { Authorization: `Basic ${Buffer.from('admin:dogru-sifre').toString('base64')}` };

  const initial = await (await fetch(`${base}/api/settings`, { headers: { Cookie: cookie } })).json();
  assert.equal(initial.panel.language, 'tr');
  assert.equal(initial.system.available, false); // root yardımcısı bu testte yok
  assert.equal('passwordHash' in initial.panel, false);
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(initial.about.version, pkg.version); // Hakkında bölümü sürümü package.json'dan alır
  assert.equal(initial.about.author.name, pkg.author.name);
  assert.equal(initial.about.update.enabled, false); // testte GitHub'a istek gitmez

  // Geçersiz alan ve değerler reddedilir; Basic Auth ile ayar değiştirilemez.
  assert.equal((await post(base, '/api/settings', { intervalSeconds: 7 }, cookie)).status, 400);
  assert.equal((await post(base, '/api/settings', { shell: 'id' }, cookie)).status, 400);
  const viaBasic = await fetch(`${base}/api/settings`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, ...basic }, body: '{}' });
  assert.equal(viaBasic.status, 401);

  const saved = await post(base, '/api/settings', { language: 'en', intervalSeconds: 5, thresholds: { disk: [70, 90] }, services: ['ssh', 'nginx'] }, cookie);
  assert.equal(saved.status, 200);
  const panel = (await saved.json()).panel;
  assert.equal(panel.intervalSeconds, 5);
  assert.deepEqual(panel.thresholds.disk, [70, 90]);
  assert.deepEqual(panel.thresholds.cpu, [80, 95]); // verilmeyen eşikler varsayılan kalır
  assert.equal((await (await fetch(`${base}/api/lang`)).json()).language, 'en');
  assert.match(await (await fetch(`${base}/login`)).text(), /<html lang="en">/);
  const stats = await (await fetch(`${base}/api/stats`, { headers: { Cookie: cookie } })).json();
  assert.equal(stats.intervalSeconds, 5); // örnekleyici yeni ayarla yeniden kuruldu

  // Sistem isteği doğrulanıp kuyruğa yazılır; geçersiz olan yazılmaz.
  assert.equal((await post(base, '/api/system', { rebootTime: '25:00' }, cookie)).status, 400);
  assert.equal((await post(base, '/api/actions', { action: 'rm -rf /' }, cookie)).status, 400);
  assert.equal((await post(base, '/api/system', { scheduledReboot: { enabled: true, day: 'sun', time: '04:00' } }, cookie)).status, 202);
  assert.equal((await post(base, '/api/actions', { action: 'refresh' }, cookie)).status, 202);
  const queue = path.join(dir, 'state', 'queue');
  const files = readdirSync(queue).sort();
  assert.equal(files.length, 2);
  assert.deepEqual(JSON.parse(readFileSync(path.join(queue, files[0]), 'utf8')).settings.scheduledReboot, { enabled: true, day: 'sun', time: '04:00' });

  // Şifre değiştirme: mevcut şifre doğrulanır, eski şifre artık çalışmaz, diğer oturumlar kapanır.
  const other = await signIn(base);
  assert.equal((await post(base, '/api/password', { current: 'yanlis', next: 'yeni-sifre-123' }, cookie)).status, 401);
  assert.equal((await post(base, '/api/password', { current: 'dogru-sifre', next: 'kisa' }, cookie)).status, 400);
  assert.equal((await post(base, '/api/password', { current: 'dogru-sifre', next: 'yeni-sifre-123' }, cookie)).status, 200);
  assert.equal(await signIn(base, 'dogru-sifre'), null);
  assert.ok(await signIn(base, 'yeni-sifre-123'));
  assert.equal((await fetch(`${base}/api/stats`, { headers: { Cookie: other } })).status, 401);
  assert.equal((await fetch(`${base}/api/stats`, { headers: { Cookie: cookie } })).status, 200);
});

test('istek gövdesi nesne değilse ve Host tanınmıyorsa istek reddedilir', async (t) => {
  const { base } = await startServer(t);
  for (const body of ['0', 'false', '""', '[]', 'null']) {
    const res = await fetch(`${base}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base }, body, signal: AbortSignal.timeout(5000) });
    assert.equal(res.status, 400, body);
  }
  // DNS rebinding: Origin ve Host aynı ama sunucunun tanımadığı bir ad
  const port = new URL(base).port;
  const http = await import('node:http');
  const status = await new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/login', method: 'POST', headers: { Host: `rebind.example:${port}`, Origin: `http://rebind.example:${port}`, 'Content-Type': 'application/json' } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', reject);
    req.end('{}');
  });
  assert.equal(status, 403);
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
});

// Ham HTTP isteğiyle WebSocket yükseltmesi dener; yanıtın durum kodunu döner.
function upgradeStatus(base, headers) {
  const { hostname, port } = new URL(base);
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname, port, path: '/api/terminal', headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers } });
    req.on('response', (res) => resolve(res.statusCode));
    req.on('upgrade', (res, socket) => {
      socket.destroy();
      resolve(res.statusCode);
    });
    req.on('error', reject);
    req.end();
  });
}

test('geçmiş ve terminal: oturum ve aynı kaynak şartı, terminal sayfasının ayrı güvenlik politikası', async (t) => {
  const { base } = await startServer(t);
  assert.equal((await fetch(`${base}/api/history?range=1d`)).status, 401);
  assert.equal(await upgradeStatus(base, { Origin: base }), 401);
  const cookie = await signIn(base);
  assert.equal(await upgradeStatus(base, { Cookie: cookie, Origin: 'http://evil.example' }), 403);
  assert.equal(await upgradeStatus(base, { Cookie: cookie }), 403);
  // Soket yoksa (terminal kapalı) bağlantı kurulmaz.
  assert.equal(await upgradeStatus(base, { Cookie: cookie, Origin: base }), 503);

  const history = await fetch(`${base}/api/history?range=7d`, { headers: { Cookie: cookie } });
  assert.equal(history.status, 200);
  assert.equal((await history.json()).step, 30 * 60_000);
  assert.equal((await fetch(`${base}/api/history?range=__proto__`, { headers: { Cookie: cookie } })).status, 400);
  assert.equal((await (await fetch(`${base}/api/terminal`, { headers: { Cookie: cookie } })).json()).available, false);

  const page = await fetch(`${base}/terminal`, { headers: { Cookie: cookie } });
  assert.match(page.headers.get('content-security-policy'), /style-src 'self' 'unsafe-inline'.*frame-ancestors 'self'/);
  assert.equal(page.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match((await fetch(`${base}/`, { headers: { Cookie: cookie } })).headers.get('content-security-policy'), /frame-ancestors 'none'/);

  const chat = await post(base, '/api/ollama/chat', { model: 'a', messages: [{ role: 'user', content: 'x'.repeat(600_000) }] }, cookie);
  assert.equal(chat.status, 413);
});

test('yapay zekâ komutu: oturum, onay ve hizmet denetimi', async (t) => {
  const { base } = await startServer(t);
  assert.equal((await post(base, '/api/ai/exec', { command: 'lsblk' })).status, 401);
  const cookie = await signIn(base);
  assert.equal((await post(base, '/api/ai/exec', { command: '' }, cookie)).status, 400);
  // Değiştiren komut onaysız reddedilir; okuma komutu onaysız geçer ama hizmet kapalı.
  assert.equal((await (await post(base, '/api/ai/exec', { command: 'rm -rf /tmp/x' }, cookie)).json()).code, 'approval');
  assert.equal((await (await post(base, '/api/ai/exec', { command: 'lsblk' }, cookie)).json()).code, 'exec_unavailable');
  // Şifre yalnızca onaylı, tek parça bir sudo komutuyla kabul edilir.
  assert.equal((await (await post(base, '/api/ai/exec', { command: 'sudo apt update | tee x', approved: true, sudoPassword: 'x' }, cookie)).json()).code, 'sudo_form');
  assert.equal((await (await post(base, '/api/ai/exec', { command: 'sudo apt install -y x', sudoPassword: 'x' }, cookie)).json()).code, 'approval');
  assert.equal((await (await post(base, '/api/ai/exec', { command: 'sudo apt install -y x', approved: true, sudoPassword: 'a\nb' }, cookie)).json()).code, 'invalid');
  assert.equal((await (await post(base, '/api/ollama/chat', { model: 'a', tools: true, messages: [{ role: 'user', content: 'x' }] }, cookie)).json()).code, 'exec_unavailable');
  const term = await (await fetch(`${base}/api/terminal`, { headers: { Cookie: cookie } })).json();
  assert.deepEqual([term.available, term.execAvailable], [false, false]);
});

test('hız testi ve güncelleme özeti: oturum, ayar doğrulaması ve boş durum', async (t) => {
  const { base } = await startServer(t);
  assert.equal((await fetch(`${base}/api/speedtest`)).status, 401);
  const cookie = await signIn(base);
  const st = await (await fetch(`${base}/api/speedtest`, { headers: { Cookie: cookie } })).json();
  assert.deepEqual([st.running, st.history, st.scheduleHours], [false, [], 0]);
  assert.equal((await post(base, '/api/settings', { speedtestHours: 5 }, cookie)).status, 400);
  assert.equal((await (await post(base, '/api/settings', { speedtestHours: 6 }, cookie)).json()).panel.speedtestHours, 6);
  assert.equal((await (await post(base, '/api/updates/summary', {}, cookie)).json()).code, 'no_updates');
});

test('sohbetler: oturumla kaydedilir, listelenir, açılır ve silinir', async (t) => {
  const { base } = await startServer(t);
  assert.equal((await fetch(`${base}/api/chats`)).status, 401);
  const cookie = await signIn(base);
  const saved = await (await post(base, '/api/chats/save', { model: 'm', messages: [{ role: 'user', content: 'merhaba' }] }, cookie)).json();
  assert.match(saved.id, /^[0-9a-f-]{36}$/);
  const list = await (await fetch(`${base}/api/chats`, { headers: { Cookie: cookie } })).json();
  assert.equal(list.chats[0].title, 'merhaba');
  assert.equal((await (await fetch(`${base}/api/chats/${saved.id}`, { headers: { Cookie: cookie } })).json()).messages[0].content, 'merhaba');
  assert.equal((await post(base, '/api/chats/save', { messages: 'x' }, cookie)).status, 400);
  assert.equal((await post(base, '/api/chats/delete', { id: saved.id }, cookie)).status, 200);
  assert.equal((await fetch(`${base}/api/chats/${saved.id}`, { headers: { Cookie: cookie } })).status, 404);
});

test('disk alanı, günlükler ve güvenlik: oturum, doğrulama ve yardımcı yokken açıklayıcı hata', async (t) => {
  const { base } = await startServer(t);
  assert.equal((await fetch(`${base}/api/logs`)).status, 401);
  assert.equal((await fetch(`${base}/api/security`)).status, 401);
  assert.equal((await post(base, '/api/disk-usage', { path: '/' })).status, 401);
  const cookie = await signIn(base);
  const get = (p) => fetch(`${base}${p}`, { headers: { Cookie: cookie } });
  assert.equal((await get('/api/logs?source=unit&name=a;b')).status, 400);
  assert.equal((await get('/api/logs?source=all&limit=99999')).status, 400);
  assert.equal((await get('/api/disk-usage?path=/proc')).status, 400);
  assert.equal((await post(base, '/api/disk-usage', { path: '../etc' }, cookie)).status, 400);
  for (const res of [await get('/api/logs?source=all&priority=4&since=1h'), await get('/api/logs/sources'), await get('/api/security'), await post(base, '/api/disk-usage', { path: '/' }, cookie)]) {
    assert.equal(res.status, 409);
    assert.equal((await res.json()).code, 'query_unavailable');
  }
  const status = await (await get('/api/disk-usage?path=/')).json();
  assert.deepEqual([status.available, status.running, status.result], [false, null, null]);
});

test('ilk kurulum: tek kullanımlık kodla yönetici hesabı oluşturulur', async (t) => {
  const { base, dir } = await startServer(t, { auth: { username: '', passwordHash: '' } });
  const token = readFileSync(path.join(dir, 'state', 'setup-token'), 'utf8').trim();
  assert.match(token, /^[a-f0-9]{32}$/);

  const root = await fetch(`${base}/`, { redirect: 'manual' });
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('location'), '/setup');
  assert.equal((await fetch(`${base}/login`, { redirect: 'manual' })).headers.get('location'), '/setup');
  assert.equal((await fetch(`${base}/api/stats`)).status, 503);

  const page = await fetch(`${base}/setup?lang=en`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<html lang="en">/);
  assert.match(await (await fetch(`${base}/i18n.js?lang=tr`)).text(), /I18N_DICT \?\?= \{\}\)\.tr/);

  assert.equal((await fetch(`${base}/api/setup?code=${'0'.repeat(32)}`)).status, 403);
  const info = await fetch(`${base}/api/setup?code=${token}`);
  assert.equal(info.status, 200);
  assert.ok((await info.json()).languages.includes('de'));

  const post = (body, headers = { Origin: base }) => fetch(`${base}/api/setup`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const good = { code: token, language: 'en', username: 'yonetici', password: 'uzun-bir-sifre', services: ['ssh'] };
  assert.equal((await post(good, {})).status, 403);
  assert.equal((await post({ ...good, code: 'f'.repeat(32) })).status, 403);
  assert.equal((await post({ ...good, password: 'kisa' })).status, 400);
  const done = await post(good);
  assert.equal(done.status, 200);
  const cookie = done.headers.get('set-cookie').split(';')[0];

  const stats = await fetch(`${base}/api/settings`, { headers: { Cookie: cookie } });
  assert.equal(stats.status, 200);
  const settings = await stats.json();
  assert.equal(settings.panel.language, 'en');
  assert.deepEqual(settings.panel.services, ['ssh']);
  assert.equal(readdirSync(path.join(dir, 'state')).includes('setup-token'), false);
  assert.equal((await fetch(`${base}/setup`, { headers: { Cookie: cookie }, redirect: 'manual' })).headers.get('location'), '/');
  assert.equal((await post(good)).status, 401);
  assert.equal((await login(base, { username: 'yonetici', password: 'uzun-bir-sifre' })).status, 200);
});
