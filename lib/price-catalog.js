const HOUR = 60 * 60 * 1000;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_PRICE = 100_000;

export const sites = Object.freeze({
  kimi: 'https://platform.kimi.com/docs/pricing/chat',
  deepseek: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/',
  minimax: 'https://platform.minimax.cn/docs/pricing/overview',
});

function compact(value) {
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function price(value) {
  if (typeof value!=='string' || !/^\d{1,6}(?:\.\d{1,6})?$/.test(value) || Number(value)<=0 || Number(value)>MAX_PRICE) {
    throw Error('Invalid CNY price');
  }
  return Number(value);
}

function parseKimi(html) {
  // Kimi's HTML embeds a table definition. Extract plain fields only. Never run page code.
  const results=[];
  const groups=/columns:\[([\s\S]{1,1800}?)\],rows:\[\[([\s\S]{1,34000}?)\]\]/g;
  for (const [,columns,body] of html.matchAll(groups)) {
    if (!body.includes('kimi-k')) continue;
    const titles=[...columns.matchAll(/(?:title|children):\x60([^\x60]+)\x60/g)].map(m=>m[1]);
    const names=['模型','输入','输出','缓存命中'];
    const writes=titles.length===6;
    if (writes) names.push('缓存写入（5min）','缓存写入（1h）');
    if (titles.join('|')!==names.join('|')) throw Error('Unexpected Kimi column order');
    for (const line of body.split('],[')) {
      const id=line.match(/^(?:_jsx\(_components\.a,\{href:\x60[^\x60]+\x60,children:)?\x60(kimi-k[0-9][a-z0-9.-]{0,78})\x60(?:\}\))?,/i);
      if (!id || (id[1].startsWith('kimi-k3') && !writes) || (id[1].startsWith('kimi-k2') && writes)) throw Error('Unexpected Kimi model');
      const values=line.slice(id[0].length).split(',').map(field=>{
        const value=field.match(/^\x60¥([0-9.]+)\s*\/\s*MTok\x60$/);
        if(!value) throw Error('Expected CNY per million tokens');
        return price(value[1]);
      });
      if (values.length!==names.length-1)throw Error('Incomplete Kimi rate');
      const [input,output,read,write=null,hourWrite=null]=values;
      results.push({id:id[1].toLowerCase(),prices:[input,read,write,output],hourWrite});
    }
  }
  if(!results.some(r=>r.id==='kimi-k3.1-pro-highspeed'))throw Error('Kimi price table not found');
  return results;
}

function tableRows(html,label) {
  const tables=html.match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) || [];
  const table=tables.find(t=>t.includes(label));
  if (!table)throw Error('Price table not found');
  return [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row=>
    [...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m=>compact(m[1]).replace(/\s+/g,'')));
}
function parseDeepSeek(html) {
  const rows=tableRows(html,'缓存未命中');
  const [heading,...ids]=rows[0].map(v=>v.replace(/\(\d+\)/g,''));
  if(heading!=='模型' || !ids.includes('deepseek-flash') || !ids.includes('deepseek-v4-pro') ||
    ids.some(id=>!/^deepseek-[a-z0-9.-]{1,76}$/.test(id)))throw Error('DeepSeek model headers changed');
  const section=title=>{
    const index=rows.findIndex(row=>row.includes(title));
    const low=rows[index]?.slice(-ids.length-2),peak=rows[index+1];
    if(index<0 || low[0]!==title || low[1]!=='空闲时段' || peak?.[0]!=='高峰时段' || peak.length!==ids.length+1)throw Error('Unexpected DeepSeek price row');
    return [low.slice(2),peak.slice(1)].map(pair=>pair.map(v=>price(v.match(/^([0-9.]+)元$/)?.[1])));
  };
  const hit=section('百万tokens输入（缓存命中）'),miss=section('百万tokens输入（缓存未命中）'),out=section('百万tokens输出');
  const rates=(m,t)=>[miss[t][m],hit[t][m],miss[t][m],out[t][m]];
  return ids.map((id,m)=>({id,prices:rates(m,0),peakPrices:rates(m,1)}));
}

function parseMiniMax(html) {
  const [titles,...rows]=tableRows(html,'MiniMax-M4');
  if(titles.join('|')!=='模型|输入价格元/百万tokens|输出价格元/百万tokens|缓存读取元/百万tokens')throw Error('Unexpected MiniMax table');
  const results=[];
  for (const [id,...fields] of rows) {
    if(!/^MiniMax-M\d[a-z0-9.-]{0,78}$/i.test(id))continue;
    if(fields.length!==3) throw Error('Incomplete MiniMax row');
    const [input,output,read]=fields.map(price);
    results.push({id:id.toLowerCase(),prices:[input,read,null,output],hourWrite:null});
  }
  if(!results.some(r=>r.id==='minimax-m4'))throw Error('Missing M4');
  return results;
}

export function parsePrices(vendor, html) {
  if(typeof html!=='string'|| !html || html.length>MAX_BYTES)throw Error('Bad price page');
  const parse={kimi:parseKimi,deepseek:parseDeepSeek,minimax:parseMiniMax};
  if(!Object.hasOwn(parse,vendor))throw Error('Unsupported vendor');
  const rows=parse[vendor](html);
  if(rows.length>128 || new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Ambiguous model list');
  return rows.sort((a,b)=>a.id.localeCompare(b.id));
}

async function fetchText(send, vendor) {
  const response = await send(sites[vendor], {
    credentials: 'omit',
    redirect: 'error',
    headers: { Accept: 'text/html', 'Accept-Language': 'zh-CN' },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response?.ok) throw Error('Price page unavailable');
  const size = response.headers.get('content-length');
  if (size!==null && (!Number.isFinite(Number(size)) || Number(size)>MAX_BYTES)) throw Error('Price page size');
  const text=new TextDecoder('utf-8',{fatal:true});
  let bytes=0, html='';
  for await (const chunk of response.body) {
    bytes+=chunk.byteLength;
    if(bytes>MAX_BYTES)throw Error('Price page size');
    html+=text.decode(chunk,{stream:true});
  }
  return html+text.decode();
}

export function createCatalogReader(send = globalThis.fetch) {
  if (typeof send !== 'function') throw TypeError('send must be a function');
  const cache = new Map();
  let pending;
  return async function read(force = false) {
    if (pending) return pending;
    pending = (async () => {
      const now = Date.now();
      const vendors = {};
      const failed = [];
      await Promise.all(Object.keys(sites).map(async vendor => {
        const saved = cache.get(vendor);
        const canUseSuccess = saved?.rows && saved.until > now && (!force || now - saved.forcedAt < 60_000);
        const canUseFailure = !saved?.rows && saved?.until > now;
        if (canUseSuccess || canUseFailure) {
          if (saved.rows) vendors[vendor] = saved.rows;
          else failed.push(vendor);
          return;
        }
        try {
          const rows = parsePrices(vendor, await fetchText(send, vendor));
          cache.set(vendor, { rows, until: now + 12 * HOUR, forcedAt: now });
          vendors[vendor] = rows;
        } catch {
          cache.set(vendor, { until: now + 5 * 60 * 1000 });
          failed.push(vendor);
        }
      }));
      return { checkedAt: now, vendors, failed: failed.sort() };
    })();
    try { return await pending; } finally { pending = undefined; }
  };
}
