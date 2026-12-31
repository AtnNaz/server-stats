import { readFile, stat } from 'node:fs/promises';

const names = (text) => {
  const out = [];
  for (const m of text.matchAll(/([^\s,:()]+)(?::[\w-]+)? \([^)]*\)/g)) out.push(m[1]);
  return out;
};

const localTime = (text) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/.exec(text.trim());
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])).getTime() : null;
};

export function parseAptHistory(text) {
  const out = [];
  for (const block of text.split(/\n\s*\n/)) {
    const fields = {};
    for (const line of block.split('\n')) {
      const m = /^([A-Z][A-Za-z-]*): (.*)$/.exec(line);
      if (m) fields[m[1]] = m[2];
    }
    const t = fields['Start-Date'] ? localTime(fields['Start-Date']) : null;
    if (t == null || !fields['End-Date']) continue;
    const entry = {
      t,
      auto: /unattended-upgrade/.test(fields.Commandline ?? ''),
      upgraded: names(fields.Upgrade ?? ''),
      installed: names(fields.Install ?? ''),
      removed: [...names(fields.Remove ?? ''), ...names(fields.Purge ?? '')],
    };
    if (entry.upgraded.length + entry.installed.length + entry.removed.length) out.push(entry);
  }
  return out.sort((a, b) => a.t - b.t);
}

export function createPackageLog({ file = '/var/log/apt/history.log' } = {}) {
  let seen = null;
  return {
    async read() {
      try {
        const { mtimeMs, size } = await stat(file);
        const stamp = `${mtimeMs}:${size}`;
        if (stamp === seen) return { available: true, entries: [] };
        const entries = parseAptHistory(await readFile(file, 'utf8'));
        seen = stamp;
        return { available: true, entries };
      } catch {
        return { available: false, entries: [] };
      }
    },
  };
}
