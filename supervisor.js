'use strict';

const { fork } = require('node:child_process');
const path = require('node:path');

const ENTRY = path.join(__dirname, 'index.js');
const MIN_RESTART_DELAY_MS = 2000;
const MAX_RESTART_DELAY_MS = 300000;

let child = null;
let stopping = false;
let restartTimer = null;
let restartAttempt = 0;

function start() {
  if (stopping || child) return;
  console.log('[supervisor] Starting Red Dragon bot process...');
  const current = fork(ENTRY, [], {
    cwd: __dirname,
    env: process.env,
    stdio: ['inherit', 'inherit', 'inherit', 'ipc']
  });
  child = current;

  current.once('error', error => {
    console.error('[supervisor] Child process error:', error.message);
  });

  current.once('exit', (code, signal) => {
    if (child === current) child = null;
    if (stopping) return;

    restartAttempt += 1;
    const delay = Math.min(
      MAX_RESTART_DELAY_MS,
      MIN_RESTART_DELAY_MS * (2 ** Math.min(restartAttempt - 1, 7))
    );
    console.error(
      `[supervisor] Bot exited (code=${code}, signal=${signal || 'none'}). Restart ${restartAttempt} in ${Math.round(delay / 1000)}s.`
    );

    restartTimer = setTimeout(() => {
      restartTimer = null;
      start();
    }, delay);
  });

  current.once('message', message => {
    if (message && message.type === 'bot-ready') restartAttempt = 0;
  });
}

function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`[supervisor] Received ${signal}; stopping bot cleanly.`);
  if (restartTimer) clearTimeout(restartTimer);
  if (child) {
    const childToStop = child;
    childToStop.once('exit', () => process.exit(0));
    childToStop.kill(signal);
    setTimeout(() => {
      if (childToStop.exitCode === null && childToStop.signalCode === null) {
        childToStop.kill('SIGKILL');
        process.exit(1);
      }
    }, 10000).unref();
  } else {
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start();
