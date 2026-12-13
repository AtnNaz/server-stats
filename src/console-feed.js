import net from 'node:net';
import { rm, chmod } from 'node:fs/promises';

const MAX_BACKLOG = 1 << 20;

export function createConsoleFeed({ socketPath, payload }) {
  const clients = new Set();
  let server = null;

  async function send(targets) {
    if (!targets.size) return;
    let line;
    try {
      line = `${JSON.stringify(await payload())}\n`;
    } catch (err) {
      console.warn(`Sunucu ekranı verisi hazırlanamadı: ${err.message}`);
      return;
    }
    for (const client of targets) {
      if (client.destroyed) continue;
      if (client.writableLength > MAX_BACKLOG) client.destroy();
      else client.write(line);
    }
  }

  return {
    async start() {
      if (!socketPath) return false;
      await rm(socketPath, { force: true }).catch(() => {});
      server = net.createServer((client) => {
        clients.add(client);
        client.on('error', () => client.destroy());
        client.on('close', () => clients.delete(client));
        client.on('data', () => {});
        send(new Set([client]));
      });
      server.on('error', (err) => console.warn(`Sunucu ekranı soketi açılamadı: ${err.message}`));
      await new Promise((resolve) => server.listen(socketPath, resolve));
      await chmod(socketPath, 0o600).catch(() => {});
      return true;
    },
    push() {
      return send(clients);
    },
    get clients() {
      return clients.size;
    },
    stop() {
      for (const client of clients) client.destroy();
      server?.close();
    },
  };
}
