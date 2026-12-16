// Only registered routes from the in-process DSH directory. Do not query
// provider endpoints or expose adapter configuration, display text or errors.
import { identifier, modelIdentifier } from './usage-history.js';

async function bound(task) {
  let timer;
  try {
    return await Promise.race([Promise.resolve().then(task), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('DSH catalog timeout')), 2000);
    })]);
  } finally { clearTimeout(timer); }
}

export async function configuredModels(ctx) {
  const result = { models: [], partial: false };
  try {
    const llm = ctx.get('llm');
    if (!llm?.listProviders || !llm?.listModels) return { models: [], partial: true };
    const routes = await bound(() => llm.listProviders());
    const ids = [...new Set(routes.map(item => identifier(item?.id)).filter(Boolean))];
    if (ids.length > 64) result.partial = true;
    const rows = await Promise.all(ids.slice(0,64).map(async provider => {
      try {
        const catalog = await bound(() => llm.listModels(provider));
        if (!Array.isArray(catalog)) throw Error('Invalid model directory');
        if (catalog.length > 512) result.partial = true;
        const safe = catalog.slice(0,512).filter(m => m?.provider === provider)
          .map(m => modelIdentifier(m.id)).filter(Boolean);
        return [...new Set(safe)].map(model => ({ provider, model }));
      } catch { result.partial = true; return []; }
    }));
    result.models = rows.flat();
  } catch { result.partial = true; }
  return result;
}
