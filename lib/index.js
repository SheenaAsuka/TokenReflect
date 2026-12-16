// DSH Desktop 0.3.0-rc.2 and rc.3. Connection owns authentication, desktop transport
// and the lifecycle of exact routes. No separate HTTP listener is needed.
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { computeUsageHistoryAsync } from './usage-service.js';
import { readBalance } from './balance.js';

export const name = 'dsh-token-reflect';
export const inject = ['connection'];

export function sessionRoot() {
  return resolve(process.env.DSH_HOME || resolve(homedir(), '.dsh'), 'sessions');
}

export function daysFromQuery(req, fallback = 7) {
  const raw = new URL(req.url, 'http://localhost').searchParams.get('days');
  if (!raw?.trim() || !Number.isFinite(Number(raw))) return fallback;
  return Math.max(1, Math.min(90, Math.round(Number(raw))));
}

export function freshFromQuery(req) {
  return ['1', 'true'].includes(new URL(req.url, 'http://localhost').searchParams.get('fresh'));
}

const reply = (data, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store' },
});

export function apply(ctx) {
  const root = sessionRoot();
  function register(path, fetch) {
    ctx.connection.fetch.register({ path, methods: ['GET'], requestBody: 'buffered', fetch });
  }
  register('/api/dsh-token-reflect/balance', async (req) => {
    const balance = await readBalance(ctx, new URL(req.url));
    return reply(balance, balance.ok ? 200 : 502);
  });
  register('/api/dsh-token-reflect/stats', async (req) => {
    try {
      const url = new URL(req.url);
      const [balance, usage] = await Promise.all([
        url.searchParams.get('balance') === '1' ? readBalance(ctx, url) : null,
        computeUsageHistoryAsync(root, daysFromQuery(req), { fresh: freshFromQuery(req), history: url.searchParams.get('history') === 'all' }),
      ]);
      return reply({ ok: true, balance, usage, generatedAt: Date.now() });
    } catch {
      return reply({ ok: false, error: 'usage-scan-failed' }, 500);
    }
  });
}
