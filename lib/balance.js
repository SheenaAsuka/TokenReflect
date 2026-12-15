// Keep authentication on the host. The UI receives only amounts and fixed status codes.
import manifest from '../package.json' with { type: 'json' };

const BALANCE_URL = 'https://api.deepseek.com/user/balance';
const missing = (reason) => ({ ok: false, reason, wallets: [] });

function number(value) {
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') {
    throw new Error('missing amount');
  }
  const amount = Number(value);
  if (!Number.isFinite(amount)) throw new Error('invalid amount');
  return amount;
}

function result(source, wallets, available = true) {
  if (!wallets.length) return missing('unavailable');
  const main = wallets.find((item) => item.currency === 'CNY') ?? wallets[0];
  // Preserve the original single-wallet keys for older consumers.
  return { ok: true, source, is_available: available, ...main, wallets };
}

function accountBalance(details) {
  if (details.status !== 'ready') return missing('unavailable');
  const wallets = new Map();
  for (const [rows, field] of [[details.value, 'topped_up'], [details.bonusWallets, 'granted']]) {
    for (const { currency, balance } of rows) {
      if (currency !== 'CNY' && currency !== 'USD') continue;
      const wallet = wallets.get(currency) ?? { currency, topped_up: 0, granted: 0 };
      wallet[field] += number(balance);
      wallets.set(currency, wallet);
    }
  }
  return result('account', Array.from(wallets.values(), (w) => ({
    ...w, total: Number((w.topped_up + w.granted).toFixed(10)),
  })));
}

// Client metadata matches the desktop Account settings panel. This fork pins
// engines.dsh to a single version. Update the metadata when widening the range.
export function clientMetadata(url) {
  const offset = Number(url.searchParams.get('offset'));
  const locale = url.searchParams.get('locale') ?? 'zh-CN';
  return {
    version: manifest.engines.dsh,
    locale: /^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,2}$/i.test(locale) ? locale : 'zh-CN',
    timezoneOffsetSeconds: url.searchParams.has('offset') && Number.isInteger(offset) && Math.abs(offset) <= 50400
      ? offset : -new Date().getTimezoneOffset() * 60,
  };
}

/** Prefer the signed-in desktop account. Only signed-out profiles use the API key. */
export async function readBalance(ctx, url, send = globalThis.fetch) {
  try {
    const account = ctx.get('deepseekAccount');
    if (account) {
      const details = await account.getBalance(clientMetadata(url));
      if (details != null) return accountBalance(details);
    }
    const credentials = ctx.get('credentials');
    const key = (await credentials?.resolve('DEEPSEEK_API_KEY'))?.value;
    if (typeof key !== 'string' || !key.trim()) return missing('not-configured');
    const response = await send(BALANCE_URL, {
      headers: { Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (!response.ok) return missing('unavailable');
    const data = await response.json();
    const wallets = data.balance_infos
      .filter(w => w.currency === 'CNY' || w.currency === 'USD')
      .map(w => ({
        currency: w.currency, total: number(w.total_balance),
        topped_up: number(w.topped_up_balance), granted: number(w.granted_balance),
      }));
    return result('api-key', wallets, data.is_available !== false);
  } catch {
    // Never serialize a credential provider error or response body into a client error.
    return missing('unavailable');
  }
}
