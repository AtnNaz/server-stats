#!/usr/bin/env node
import net from 'node:net';
import { readFileSync, readlinkSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { renderScreen, diffFrames, monitorConnected } from '../src/console-view.js';
import { setLanguage, t } from '../src/i18n.js';

const SOCKET = process.env.SERVERHEALTH_CONSOLE_SOCKET ?? '/run/serverhealth-panel/console.sock';
const out = process.stdout;
const ttyPath = (() => {
  try {
    return readlinkSync('/proc/self/fd/1');
  } catch {
    return '';
  }
})();
const vt = /^\/dev\/tty([1-9]\d?)$/.exec(ttyPath)?.[1] ?? null;

let data = null;
let frame = null;
let size = '';
let lastInput = Date.now();
let blanked = false;
let blankSent = null;
let timer = null;
let stopping = false;

function readText(file) {
  try {
    return readFileSync(file, 'utf8').trim();
  } catch {
    return null;
  }
}

function visible() {
  if (!vt) return true;
  return readText('/sys/class/tty/tty0/active') === `tty${vt}` && monitorConnected();
}

function setKernelBlank(minutes) {
  if (!vt || blankSent === minutes) return;
  blankSent = minutes;
  out.write(`\x1b[9;${minutes}]\x1b[14;${minutes}]`);
}

function draw() {
  if (stopping) return;
  if (!visible()) {
    frame = null;
    return;
  }
  const blankMinutes = data?.blank ?? 0;
  setKernelBlank(blankMinutes);
  if (blankMinutes > 0 && Date.now() - lastInput > blankMinutes * 60_000) {
    if (!blanked) {
      blanked = true;
      out.write('\x1b[0m\x1b[2J');
    }
    frame = null;
    return;
  }
  blanked = false;
  const cols = out.columns || 80;
  const rows = out.rows || 25;
  let next;
  try {
    next = renderScreen(data, { cols, rows, now: Date.now(), t });
  } catch (err) {
    console.error(`Ekran çizilemedi: ${err.stack ?? err.message}`);
    return;
  }
  let text = '';
  if (!frame || size !== `${cols}x${rows}`) {
    text += '\x1b[0m\x1b[2J';
    frame = null;
    size = `${cols}x${rows}`;
  }
  text += diffFrames(frame, next);
  if (text) out.write(`\x1b[?25l${text}\x1b[H`);
  frame = next;
}

function schedule() {
  clearTimeout(timer);
  if (stopping) return;
  const seconds = [1, 2, 5].includes(data?.interval) ? data.interval : 2;
  timer = setTimeout(() => {
    draw();
    schedule();
  }, seconds * 1000);
}

function connect() {
  if (stopping) return;
  const socket = net.createConnection(SOCKET);
  let buffer = '';
  socket.setEncoding('utf8');
  socket.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    const last = lines.filter(Boolean).at(-1);
    if (!last) return;
    try {
      data = JSON.parse(last);
      setLanguage(data.lang);
    } catch {
      return;
    }
  });
  socket.on('error', () => {});
  socket.on('close', () => {
    data = data ? { ...data, snapshot: null, error: true } : { error: true };
    if (!stopping) setTimeout(connect, 3000);
  });
}

function stop() {
  if (stopping) return;
  stopping = true;
  clearTimeout(timer);
  out.write(`${vt ? '\x1b[9;0]\x1b[14;0]' : ''}\x1b[0m\x1b[2J\x1b[H\x1b[?25h`);
  const done = () => process.exit(0);
  setTimeout(done, 1500).unref();
  if (vt && readText('/sys/class/tty/tty0/active') === `tty${vt}`) execFile('chvt', ['1'], done);
  else done();
}

function start() {
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdin.on('data', () => {
      lastInput = Date.now();
      if (blanked) {
        blanked = false;
        frame = null;
        draw();
      }
    });
    process.stdin.resume();
  }
  out.on('resize', () => {
    frame = null;
    draw();
  });
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  process.once('SIGHUP', stop);
  out.write('\x1b[0m\x1b[2J\x1b[?25l');
  if (vt) execFile('chvt', [vt], () => {});
  connect();
  draw();
  schedule();
}

start();
