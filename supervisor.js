'use strict';

const { fork } = require('node:child_process');
const path = require('node:path');

const ENTRY = path.join(__dirname, 'index.js');
const MIN_RESTART_DELAY_MS = 2000;
const MAX_RESTART_DELAY_MS = 300000;
const HEARTBEAT_INTERVAL_MS = 20000;
const HEARTBEAT_TIMEOUT_MS = 90000;
const STABLE_RUNTIME_MS = 60000;
const SCHEDULED_RESTART_MS = 10 * 60 * 60 * 1000;

let child = null;
let stopping = false;
let restartTimer = null;
let restartAttempt = 0;
let watchdogTimer = null;
let stableTimer = null;
let scheduledRestartTimer = null;
let lastHeartbeatAt = 0;

function clearChildTimers() {
  if (watchdogTimer) clearInterval(watchdogTimer);
  if (stableTimer) clearTimeout(stableTimer);
  if (scheduledRestartTimer) clearTimeout(scheduledRestartTimer);
  watchdogTimer = null;
  stableTimer = null;
  scheduledRestartTimer = null;
}

function start() {
  if (stopping || child) return;
  console.log('[supervisor] Starting Red Dragon bot process...');

  const current = fork(ENTRY, [], {
    cwd: __dirname,
    env: process.env,
    stdio: ['inherit', 'inherit', 'inherit', 'ipc']
  });
  child = current;
  lastHeartbeatAt = Date.now();

  current.on('error', error => {
    console.error('[supervisor] Child process error:', error.message);
  });

  current.on('message', message => {
    if (!message || child !== current) return;
    if (message.type === 'bot-heartbeat') lastHeartbeatAt = Date.now();
  });

  // Only reset the crash counter after the process has stayed healthy,
  // rather than immediately when its HTTP port first opens.
  stableTimer = setTimeout(() => {
    if (child === current) {
      restartAttempt = 0;
      console.log('[supervisor] Bot process has remained stable.');
    }
  }, STABLE_RUNTIME_MS);
  stableTimer.unref?.();

  // Gracefully recycle the process every 10 hours; saved auth is restored on boot.
  scheduledRestartTimer = setTimeout(() => {
    if (child !== current || stopping) return;
    console.log('[supervisor] 10-hour maintenance restart: closing WhatsApp cleanly for saved-session restore.');
    current.kill('SIGTERM');
  }, SCHEDULED_RESTART_MS);
  scheduledRestartTimer.unref?.();

  watchdogTimer = setInterval(() => {
    if (child !== current || stopping) return;
    const silentFor = Date.now() - lastHeartbeatAt;
    if (silentFor > HEARTBEAT_TIMEOUT_MS) {
      console.error(`[supervisor] No heartbeat for ${Math.round(silentFor / 1000)}s; restarting unresponsive bot process.`);
      current.kill('SIGKILL');
    }
  }, HEARTBEAT_INTERVAL_MS);
  watchdogTimer.unref?.();

  current.once('exit', (code, signal) => {
    clearChildTimers();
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
}

function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`[supervisor] Received ${signal}; stopping bot cleanly.`);
  if (restartTimer) clearTimeout(restartTimer);
  clearChildTimers();

  if (child) {
    const childToStop = child;
    const forceKill = setTimeout(() => {
      if (childToStop.exitCode === null && childToStop.signalCode === null) {
        console.error('[supervisor] Graceful stop timed out; force stopping child.');
        childToStop.kill('SIGKILL');
      }
    }, 20000);
    forceKill.unref?.();
    childToStop.once('exit', () => {
      clearTimeout(forceKill);
      process.exit(0);
    });
    childToStop.kill(signal);
  } else {
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start();
