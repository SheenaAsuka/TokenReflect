// Off-event-loop usage history service.
//
// `GET /api/dsh-token-reflect/stats` must never run the session scan on the server's
// thread: the scan is synchronous, takes seconds on a large history, and while
// it runs the whole harness web server is unresponsive. That is not just a
// latency problem — anything that health-checks the server over HTTP treats it
// as down (dsh-remote's bridge watchdog probes http://127.0.0.1:3080/ with a 2s
// timeout and kills the tunnel when it fails).
//
// So: scan in a worker thread, cache the result briefly, and de-duplicate
// concurrent requests onto one scan.
import { Worker } from 'node:worker_threads';
import { summarizeUsage } from './usage-history.js';

/** How long a completed scan may be reused. */
const CACHE_TTL_MS = 15_000;
/** Hard ceiling on one scan, so a wedged worker cannot leak forever. */
const SCAN_TIMEOUT_MS = 120_000;

// A process can host more than one profile. Never share scans between roots.
const scans = new Map();

/** Test seam: forget cache and in-flight references for subsequent requests. */
export function resetUsageCache() {
  scans.clear();
}

/** Test seam: override the cache TTL (0 disables reuse). */
export let cacheTtlMs = CACHE_TTL_MS;
export function setCacheTtlMs(ms) {
  cacheTtlMs = Number(ms) || 0;
}

/**
 * Run one scan inside a fresh worker thread and resolve its day entries.
 * The worker is terminated on completion, on error and on timeout — it exists
 * for exactly one scan, so a crash or a hang cannot poison later requests.
 */
export function scanInWorker(sessionRoot, timeoutMs = SCAN_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = new Worker(new URL('./usage-scan-worker.js', import.meta.url), {
        workerData: { sessionRoot },
      });
    } catch (e) {
      reject(e);
      return;
    }
    let settled = false;
    const finish = (fn, arg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate().catch(() => {});
      fn(arg);
    };
    const timer = setTimeout(
      () => finish(reject, new Error(`usage scan timed out after ${timeoutMs}ms`)),
      timeoutMs
    );
    timer.unref?.();
    worker.on('message', (msg) => {
      if (msg && msg.ok) finish(resolve, msg.entries);
      else finish(reject, new Error((msg && msg.error) || 'usage scan failed'));
    });
    worker.on('error', (e) => finish(reject, e));
    worker.on('exit', (code) => finish(reject, new Error(`usage scan worker exited with code ${code}`)));
  });
}

/**
 * Usage history for the stats route.
 *
 * `fresh` bypasses the cache (the panel's refresh button asks for it). Even a
 * fresh call may join a scan that is already running — the result of that scan
 * is by definition newer than its own start.
 */
export async function computeUsageHistoryAsync(sessionRoot, windowDays = 7, opts = {}) {
  const fresh = opts.fresh === true;
  const ttl = opts.cacheTtlMs === undefined ? cacheTtlMs : opts.cacheTtlMs;
  let state = scans.get(sessionRoot);
  if (!state) {
    state = {};
    scans.set(sessionRoot, state);
  }
  if (!fresh && state.cache && Date.now() - state.cache.at < ttl) {
    return summarizeUsage(new Map(state.cache.entries), windowDays, opts.history === true);
  }
  state.inflight ??= scanInWorker(sessionRoot)
    .then(entries => {
      state.cache = { at: Date.now(), entries };
      return entries;
    })
    .finally(() => { state.inflight = null; });
  return summarizeUsage(new Map(await state.inflight), windowDays, opts.history === true);
}
