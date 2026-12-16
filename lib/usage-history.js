// Session-log usage history reader.
//
// DSH persists each session as a *concatenation of independent Zstandard
// frames* (one frame per durable event batch), stored at
// $DSH_HOME/sessions/<workspace>/<session-id>/<generation>.jsonl.zstd.
//
// Artifacts are *versioned format generations*: `session.jsonl.zstd` is the
// released v0 root, `session.vN.jsonl.zstd` the later generation N, and the
// persistence backend always writes and selects the numerically highest
// canonical generation in a session directory (v4 on DSH 0.3.0-rc.2 and rc.3). Reading a lower
// generation therefore misses every event appended after that session was
// migrated — so each session directory contributes exactly ONE artifact: its
// highest generation. Reading more than one would double-count, because the
// per-(turn, step) dedupe below is scoped to a single file.
//
// Scan independent compressed frames and raw JSONL in the worker. Only
// provider usage counters leave the worker, never messages or file names.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { zstdDecompressSync } from 'node:zlib';

const ZSTD_MAGIC = 4247762216; // 0xFD2FB528, little-endian

// Canonical DSH session-log basenames, mirroring
// dsh-session-format's CANONICAL_LOG_FILENAME: `session.jsonl[.zstd]` is
// generation 0, `session.vN.jsonl[.zstd]` generation N (N >= 1, no leading
// zero). Temporary, `v0`-tagged and uppercase spellings are not canonical.
const CANONICAL_LOG_FILENAME = /^session(?:\.v([1-9][0-9]*))?\.jsonl(\.zstd)?$/;

/** Locate complete zstd frames in a session artifact; torn tail is ignored. */
export function scanZstdFrames(buffer) {
  const frames = [];
  let offset = 0;
  outer: while (offset < buffer.length) {
    const start = offset;
    if (buffer.length - offset < 4) break;
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) throw new Error(`invalid frame magic at byte ${offset}`);
    offset += 4;
    if (offset === buffer.length) break;
    const descriptor = buffer.readUInt8(offset);
    offset += 1;
    if ((descriptor & 24) !== 0) throw new Error(`reserved frame-header bit at byte ${offset - 1}`);
    const contentSizeFlag = descriptor >>> 6;
    const singleSegment = (descriptor & 32) !== 0;
    const checksum = (descriptor & 4) !== 0;
    const dictionaryFlag = descriptor & 3;
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag;
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag;
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes;
    if (buffer.length - offset < remainingHeaderBytes) break;
    offset += remainingHeaderBytes;
    for (;;) {
      if (buffer.length - offset < 3) break outer;
      const blockHeader = buffer.readUIntLE(offset, 3);
      offset += 3;
      const lastBlock = (blockHeader & 1) !== 0;
      const blockType = (blockHeader >>> 1) & 3;
      const blockSize = blockHeader >>> 3;
      if (blockType === 3) throw new Error(`reserved block type at byte ${offset - 3}`);
      const payloadBytes = blockType === 1 ? 1 : blockSize;
      if (buffer.length - offset < payloadBytes) break outer;
      offset += payloadBytes;
      if (lastBlock) break;
    }
    if (checksum) {
      if (buffer.length - offset < 4) break;
      offset += 4;
    }
    frames.push({ start, end: offset });
  }
  return frames;
}

/**
 * Parse a canonical session-log basename into its format generation, or null
 * when the name is not a committed generation (temp, `v0`-tagged, uppercase, etc.).
 */
export function generationOf(name) {
  const m = CANONICAL_LOG_FILENAME.exec(name);
  if (m === null) return null;
  return m[1] === undefined ? 0 : Number(m[1]);
}

/**
 * Select the artifact a session directory logically holds: its numerically
 * highest canonical generation, preferring the compressed spelling on a tie.
 * Returns null when the directory owns no session log.
 */
export function selectSessionArtifact(entries, dir) {
  let best = null;
  for (const e of entries) {
    if (!e.isFile()) continue;
    const version = generationOf(e.name);
    if (version === null) continue;
    const compressed = e.name.endsWith('.zstd');
    if (best === null || version > best.version || (version === best.version && compressed && !best.compressed)) {
      best = { file: path.join(dir, e.name), version, compressed };
    }
  }
  return best;
}

/** Iterate rows without retaining all decompressed text for an entire session. */
function* rowsOf(file) {
  const buf = fs.readFileSync(file);
  const compressed = file.endsWith('.zstd');
  yield* rowsFromBytes(buf, compressed);
}

export function* rowsFromBytes(buf, compressed, frames = compressed ? scanZstdFrames(buf) : [{ start: 0, end: buf.length }]) {
  for (const { start, end } of frames) {
    let text;
    try {
      const block = buf.subarray(start, end);
      text = (compressed ? zstdDecompressSync(block) : block).toString('utf8');
    } catch {
      continue; // An unreadable independent batch should not hide later ones.
    }
    for (const line of text.split('\n')) if (line.trim()) yield line;
  }
}

export function decodeSessionLog(file) {
  return [...rowsOf(file)];
}

/** Current settlements store the last usage sample in data.stream or data.usage. */
export function usageOf(event) {
  const data = event?.data;
  if (!data || !Number.isFinite(event.time) || !Number.isFinite(new Date(event.time).getTime())) return null;
  let usage;
  if (event.type === 'assistant/message' || event.type === 'assistant/attempt') {
    if (event.type === 'assistant/message') usage = data.usage;
    if (usage == null && Array.isArray(data.stream)) {
      const last = data.stream.findLast(item => item?.type === 'chunk' && item.chunk?.type === 'usage');
      usage = last?.chunk.usage;
    }
  } else if (event.type === 'assistant/chunk' && data.chunk?.type === 'usage') {
    usage = data.chunk.usage; // v0/v1
  }
  if (!usage || !count(usage.inputTokens) || !count(usage.outputTokens)) return null;
  return { time: event.time, usage };
}

function count(n) {
  return Number.isSafeInteger(n) && n >= 0;
}

/** Match DSH token-meter. Reasoning is already in output. Cache writes are input. */
export function tokensOf(usage) {
  const input = usage.inputTokens;
  const output = usage.outputTokens;
  const cacheRead = usage.cacheReadTokens ?? 0;
  const cacheWrite = usage.cacheWriteTokens ?? 0;
  if (![input, output, cacheRead, cacheWrite].every(count)) return null;
  const known = input + output + cacheRead + cacheWrite;
  if (!count(known)) return null;
  // A provider total can include prompt tokens whose cache split is not reported.
  const total = count(usage.totalTokens) && usage.totalTokens >= known &&
    (usage.cacheReadTokens == null || usage.cacheWriteTokens == null) ? usage.totalTokens : known;
  return { input, output, cacheRead, cacheWrite, total };
}

// Metering and calendar labels use the same fixed UTC+8 clock on every host.
function beijing(ts) { return new Date(ts + 28_800_000); }
export function localDayKey(ts) { return beijing(ts).toISOString().slice(0, 10); }

// Published holidays. Weekend make-up workdays remain off-peak (Mon–Fri rule).
const holidays = [
  ['2026-01-01','2026-01-03'], ['2026-02-15','2026-02-23'], ['2026-04-04','2026-04-06'],
  ['2026-05-01','2026-05-05'], ['2026-06-19','2026-06-21'], ['2026-09-25','2026-09-27'],
  ['2026-10-01','2026-10-07'], ['2027-01-01','2027-01-03'], ['2027-02-05','2027-02-13'],
  ['2027-04-03','2027-04-05'], ['2027-05-01','2027-05-05'], ['2027-06-09','2027-06-09'],
  ['2027-09-15','2027-09-15'], ['2027-10-01','2027-10-07'],
];
export function peakAt(ts) {
  const t = beijing(ts);
  const h = t.getUTCHours(), w = t.getUTCDay();
  if (!w || w === 6 || !((h >= 9 && h < 12) || (h >= 14 && h < 18))) return false;
  const day = localDayKey(ts);
  return !holidays.some(([from, to]) => day >= from && day <= to);
}

export function identifier(value) {
  if (typeof value !== 'string' || value.length > 160 || /(?:sk-|bearer |https?:|@|[?#&=])/i.test(value)) return '';
  return /^[\p{L}\p{N}][\p{L}\p{N}._:/+-]*$/u.test(value) ? value : '';
}
// Some adapters store display-style model names with spaces. Limit the
// exception to numeric Kimi labels, never arbitrary message text.
export function modelIdentifier(value) {
  const plain = identifier(value);
  if (plain) return plain;
  return typeof value === 'string' && value.length < 100 &&
    /^kimi[ -]k?\d+(?:\.\d+)?(?:[ -](?:pro|code))?(?:[ -]high[ -]?speed)?$/i.test(value) ? value : '';
}


function routeOf(source) {
  return { provider: identifier(source?.provider), model: modelIdentifier(source?.model) };
}

function emptyCounts() {
  return { tokens: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, samples: 0 };
}
function addUsage(row, t) {
  row.tokens += t.total;
  row.input += t.input;
  row.output += t.output;
  row.cacheRead += t.cacheRead;
  row.cacheWrite += t.cacheWrite;
  row.samples++;
}

// Only the digest lives in worker memory, for cross-session deduplication.
// A missing ID never justifies suppressing another request of the same size.
function fingerprint(sample) {
  const { id, time, provider, model, tokens, reasoning } = sample;
  if (!id || !provider || !model) return null;
  return createHash('sha256').update(JSON.stringify([id, time, provider, model, tokens, reasoning])).digest('hex');
}

// Keep enough metering state to reconcile a later message with a chunk or
// retry. No message, text, credential or raw message ID survives this pass.
export function consumeUsage(lines, state = { pending: new Map(), settled: [], context: routeOf(null) }) {
  const { pending, settled } = state;
  let { context } = state;
  const settle = sample => settled.push(sample);
  for (const line of lines) {
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    const data = event?.data ?? {};
    if (event?.type === 'request/header') { context = routeOf(data.header?.config); continue; }
    if (event?.type === 'request/context') { context = routeOf(data); continue; }
    const { turn, step } = data;
    const key = count(turn) && count(step) ? turn + ':' + step : null;
    if (event?.type === 'llm/retry-started' && key !== null) {
      if (pending.has(key)) settle(pending.get(key));
      pending.delete(key);
      continue;
    }
    const hit = usageOf(event);
    if (!hit) continue;
    const tokens = tokensOf(hit.usage);
    if (!tokens) continue;
    const response = routeOf(data.message?.source);
    const provider = response.provider || context.provider;
    const model = response.model || (provider === context.provider ? context.model : '');
    const attribution = response.provider ? 'message' : provider ? 'request' : 'unknown';
    const id = typeof data.message?.id === 'string' ? data.message.id : '';
    const digest = fingerprint({ id, time: hit.time, provider, model, tokens, reasoning: hit.usage.reasoningTokens ?? 0 });
    const sample = { time: hit.time, tokens, digest, provider, model, attribution, chunk: event.type === 'assistant/chunk' };
    if (key === null) settle(sample);
    else if (!sample.chunk || pending.get(key)?.chunk !== false) pending.set(key, sample);
  }
  state.context = context;
  return state;
}

// Fold every session in traversal order, sharing the deduplication set across
// files. Replaying the small numeric records also handles a new Beijing day.
export function foldUsage(state, byDay, seen, today) {
  function settle(sample) {
    const { time, provider, model, tokens: t, attribution } = sample;
    const day = localDayKey(time);
    const bucket = byDay.get(day) ?? { ...emptyCounts(), rows: new Map(), repeated: 0, zero: 0 };
    byDay.set(day, bucket);
    if (!t.total) { bucket.zero++; return; }
    const digest = sample.digest;
    if (digest && seen.has(digest)) { bucket.repeated++; return; }
    if (digest) seen.add(digest);
    const peak = peakAt(time);
    // Isolate incomplete cache splits. An unpriced call must never hide the
    // known cost of other calls with the same date, model and provider.
    const complete = t.total === t.input + t.output + t.cacheRead + t.cacheWrite;
    // A provider may publish no cache-write price. Keep priced calls isolated.
    const key = JSON.stringify([provider, model, peak, attribution, complete, t.cacheWrite > 0]);
    const row = bucket.rows.get(key) ?? { date: day, provider, model, peak, attribution, ...emptyCounts() };
    addUsage(row, t);
    addUsage(bucket, t);
    bucket.rows.set(key, row);
    // The hourly series uses exactly the settlements already included above.
    // Keep only today's counters and the dimensions needed for UI filters.
    if (day === today) {
      const hour = beijing(time).getUTCHours();
      const slot = JSON.stringify([hour, provider, model]);
      bucket.hourly ??= new Map();
      const entry = bucket.hourly.get(slot) ?? { hour, provider, model, tokens: 0, samples: 0 };
      entry.tokens += t.total;
      entry.samples++;
      bucket.hourly.set(slot, entry);
    }
  }
  for (const sample of state.settled) settle(sample);
  for (const sample of state.pending.values()) settle(sample);
  return byDay;
}

export function aggregateSessionLog(file, byDay = new Map(), seen = new Set(), today = localDayKey(Date.now())) {
  return foldUsage(consumeUsage(rowsOf(file)), byDay, seen, today);
}

/**
 * Scan every session artifact under the session root (all time, then the
 * caller windows). Each session directory contributes only its highest
 * canonical generation, so a migrated session is neither missed (its v0 file
 * stops at the migration point) nor double-counted. Corrupt/partial files are
 * skipped.
 */
export function scanAllSessions(root, byDay = new Map()) {
  if (!fs.existsSync(root)) return byDay;
  const seen = new Set();
  const today = localDayKey(Date.now());
  const walk = (dir, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // unreadable directory contributes nothing
    }
    const artifact = selectSessionArtifact(entries, dir);
    if (artifact !== null) {
      try {
        aggregateSessionLog(artifact.file, byDay, seen, today);
      } catch {
        /* skip corrupt artifact */
      }
    }
    if (depth >= 3) return;
    for (const e of entries) {
      if (e.isDirectory()) walk(path.join(dir, e.name), depth + 1);
    }
  };
  walk(root, 0);
  return byDay;
}

/** Last `days` calendar-day keys ending today (Beijing time), oldest first. */
export function buildDays(days = 30) {
  const now = Date.now();
  return Array.from({ length: days }, (_, i) => localDayKey(now - (days - 1 - i) * 86400000));
}

/**
 * Fold an already-aggregated per-day Map into the API payload (7-day series +
 * today totals). Pure and cheap, so it can run on either side of the
 * worker-thread boundary: the scan is the expensive part, this is not.
 */
export function summarizeUsage(byDay, windowDays = 7, history = false) {
  const keys = buildDays(windowDays);
  const series = keys.map((key) => {
    const e = byDay.get(key);
    return {
      date: key,
      tokens: e ? e.tokens : 0,
      input: e ? e.input : 0,
      output: e ? e.output : 0,
      cacheRead: e ? e.cacheRead : 0,
      cacheWrite: e?.cacheWrite ?? 0,
      hasData: (e?.samples ?? 0) > 0,
    };
  });
  const today = series[series.length - 1];
  const cacheHitRate = (e) =>
    e && e.tokens > e.output ? Math.round((e.cacheRead / (e.tokens - e.output)) * 10000) / 10000 : 0;
  const todayE = byDay.get(today.date);
  const totalsE = series.reduce(
    (s, d) => ({
      tokens: s.tokens + d.tokens,
      input: s.input + d.input,
      output: s.output + d.output,
      cacheRead: s.cacheRead + d.cacheRead,
    }),
    { tokens: 0, input: 0, output: 0, cacheRead: 0 }
  );
  return {
    days: series,
    ...(history ? {
      activity: [...byDay.values()].flatMap(d => [...d.rows.values()]).sort((a, b) => a.date.localeCompare(b.date)),
      hourly: { date: today.date, rows: [...(todayE?.hourly?.values() ?? [])].sort((a,b) => a.hour-b.hour) },
      repeated: [...byDay.values()].reduce((n, d) => n + d.repeated, 0),
      zero: [...byDay.values()].reduce((n, d) => n + d.zero, 0),
      timeZone: 'Asia/Shanghai',
    } : {}),
    today: {
      tokens: today.tokens,
      input: today.input,
      output: today.output,
      cacheRead: today.cacheRead,
      cacheWrite: today.cacheWrite,
      cacheHitRate: cacheHitRate(todayE),
    },
    totals: totalsE.tokens,
    totalsCacheHitRate: cacheHitRate(totalsE),
    avgDaily: Math.round((totalsE.tokens / windowDays) * 100) / 100,
  };
}

/**
 * Aggregate session history into a 7-day series (default) + today totals.
 *
 * SYNCHRONOUS: it scans the whole session tree (~8s on a large history) on the
 * caller's thread. Server code must call the worker-backed
 * `computeUsageHistoryAsync` instead — blocking the harness event loop for
 * seconds makes it look dead to every other subsystem.
 */
export function computeUsageHistory(sessionRoot, windowDays = 7) {
  return summarizeUsage(scanAllSessions(sessionRoot), windowDays);
}
