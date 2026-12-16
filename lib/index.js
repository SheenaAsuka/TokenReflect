// DSH Desktop 0.3.0-rc.2 and rc.3. Connection owns authentication, desktop transport
// and the lifecycle of exact routes. No separate HTTP listener is needed.
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { computeUsageHistoryAsync, readLiveUsage, warmUsageIndex } from './usage-service.js';
import { configuredModels } from './model-directory.js';
import { createCatalogReader } from './price-catalog.js';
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
  ctx.effect?.(() => warmUsageIndex(root), name + ': background usage index');
  function register(path, fetch) {
    ctx.connection.fetch.register({ path, methods: ['GET'], requestBody: 'buffered', fetch });
  }
  const readPrices = createCatalogReader();
  register('/api/dsh-token-reflect/catalog', async (req) => {
    const mode = new URL(req.url).searchParams.get('prices');
    if (mode === null) return reply(await configuredModels(ctx));
    if (mode !== 'auto' && mode !== 'refresh') return reply({ok:false}, 400);
    try { return reply(await readPrices(mode === 'refresh')); }
    catch { return reply({ok:false}, 503); }
  });
  register('/api/dsh-token-reflect/balance', async (req) => {
    const balance = await readBalance(ctx, new URL(req.url));
    return reply(balance, balance.ok ? 200 : 502);
  });
  register('/api/dsh-token-reflect/stats', async (req) => {
    try {
      const url = new URL(req.url);
      const query = new URL(req.url).searchParams;
      if (query.get('live') === '1') {
        const result = await readLiveUsage(root,daysFromQuery(req),query.get('history') === 'all',
          query.get('since'),freshFromQuery(req));
        return reply({ok:true,...result});
      }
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
