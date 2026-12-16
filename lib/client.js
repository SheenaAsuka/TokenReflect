// dsh-token-reflect client half: browser bundle in DSH's __ModuleLoader__ format.
// Registers a sidebar footer action (beside Settings) that opens a modal
// usage panel (shell.overlay) showing multi-source usage, calendar and model pricing.
// Data comes from the same-origin routes served by the server half.
window.__ModuleLoader__.load({
  id: "dsh-token-reflect",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const react = require("react");
    const primitives = require("@deepseek-ai/dsh-client-ui-primitives/client");

    // ---------- icon resolution ----------
    // DSH renames icon exports between releases: 16/20px suffixes became stroke
    // weight suffixes (IconDataOutline16 -> IconDataOutlineRegular) in 0.1.7. A
    // renamed export is not a harmless `undefined` — createElement(undefined)
    // throws while the slot renders, and the host drops the whole subtree, so
    // the sidebar entry silently disappears. Resolve through a name list and
    // fall back to a built-in glyph, so the next rename degrades gracefully
    // instead of blanking the icon again.
    const warnOnce = (() => {
      const seen = new Set();
      return (msg) => {
        if (seen.has(msg)) return;
        seen.add(msg);
        if (typeof console !== "undefined" && console.warn) console.warn("[dsh-token-reflect] " + msg);
      };
    })();

    function resolveIcon(names, fallback) {
      for (const name of names) {
        const candidate = primitives[name];
        if (candidate !== undefined && candidate !== null) return candidate;
      }
      warnOnce("host primitives export none of [" + names.join(", ") + "] — falling back to a built-in glyph");
      return fallback;
    }

    /** Last-resort glyph, drawn with the host's own icon conventions. */
    function fallbackGlyph(path, props) {
      const { size = 16, className, strokeWidth = 1 } = props || {};
      return react.createElement(
        "svg",
        {
          width: size, height: size, viewBox: "0 0 16 16", fill: "none",
          stroke: "currentColor", strokeWidth, strokeLinecap: "round", strokeLinejoin: "round",
          className, "aria-hidden": "true",
          // Visible in devtools, so "the icon looks odd" is diagnosable at a glance.
          "data-dsh-token-reflect-fallback": "icon",
        },
        react.createElement("path", { d: path })
      );
    }

    const IconUsage = resolveIcon(
      ["IconDataOutlineRegular", "IconDataOutlineMedium", "IconDataOutline16"],
      (props) => fallbackGlyph("M2.5 12.5V9.5m3.6 3V5.5m3.6 7V7.5m3.6 5V3.5", props)
    );
    const IconRefresh = resolveIcon(
      ["IconRefreshOutlineRegular", "IconRefreshOutlineMedium", "IconRefreshOutline16"],
      (props) => fallbackGlyph("M13 8A5 5 0 1 1 11.2 4.1M13 2.5V5.5H10", props)
    );
    const IconTopUp = resolveIcon(
      ["IconRightUpOutlineRegular", "IconRightUpOutlineMedium"],
      (props) => fallbackGlyph("M5.5 10.5 12.5 3.5M6.5 3.5h6v6", props)
    );

    /** Official DeepSeek billing page, opened by the panel's top-up button. */
    const TOP_UP_URL = "https://platform.deepseek.com/top_up";

    // ---------- css ----------
    const cssId = "dsh-token-reflect/v0.1.0-beta.2.dev.1/style";
    if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"" + cssId + "\"]") === null) {
      const tag = document.createElement("style");
      tag.dataset.plugin = "dsh-token-reflect";
      tag.dataset.pluginCss = cssId;
      tag.textContent = [
        ".dsh-token-reflect-trigger{width:28px;height:28px;color:var(--dsw-alias-label-tertiary);cursor:pointer;background:0 0;border:none;border-radius:999px;justify-content:center;align-items:center;padding:0;display:inline-flex}",
        ".dsh-token-reflect-trigger:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}",
        ".dsh-token-reflect-trigger.dsh-token-reflect-active{color:var(--dsw-alias-state-business-primary)}",
        ".dsh-token-reflect-trigger-wide{width:100%;height:34px;border-radius:8px;justify-content:flex-start;gap:8px;padding:0 10px;font-size:13px;color:var(--dsw-alias-label-primary);flex:1}",
        ".dsh-token-reflect-trigger-wide .dsh-token-reflect-trigger-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
        `
.dsh-token-reflect-modal[role="dialog"]{width:min(914px,100%);max-height:calc(100dvh - 56px);gap:14px;padding-bottom:16px}
.dsh-token-reflect-modal .dsh-token-reflect-content{min-height:0;overflow:auto;overscroll-behavior:contain}
.dsh-token-reflect-modal .dsh-token-reflect-foot{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.dsh-token-reflect-foot-actions{display:flex;gap:8px}
.dsh-token-reflect-btn{display:inline-flex;align-items:center;gap:5px;border-radius:8px;padding:6px 12px;cursor:pointer;font:inherit;font-size:12px;text-decoration:none;background:#3461cf;border:1px solid transparent;color:white}
.dsh-token-reflect-btn-ghost{background:transparent;border-color:var(--dsw-alias-border-l1,#ccd2db);color:var(--dsw-alias-label-primary)}
.dsh-token-reflect-meta,.dsh-token-reflect-sub,.dsh-token-reflect-ui-note{font-size:12px;line-height:1.65;color:var(--dsw-alias-label-tertiary,#68778a)}
.dsh-token-reflect-error{color:var(--dsw-alias-state-error-primary,#c34735)}
.dsh-token-reflect-wallets,.dsh-token-reflect-wallets>div{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.dsh-token-reflect-wallets{padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1,#d7dce8)}
.dsh-token-reflect-balance{font-size:15px;font-weight:600}.dsh-token-reflect-balance small{margin-left:4px}
.dsh-token-reflect-ui-root{--line:var(--dsw-alias-border-l1,#dbe1ed);--soft:var(--dsw-alias-bg-soft,#f5f7fb);--ink:var(--dsw-alias-label-primary,#1b2944);--accent:var(--dsw-alias-state-business-primary,#3764d7);color:var(--ink);font-size:13px;line-height:1.5;font-variant-numeric:tabular-nums;min-width:0}
.dsh-token-reflect-ui-root *{box-sizing:border-box}
.dsh-token-reflect-ui-root :is(button,input,select){min-width:0;font:inherit;color:inherit;background:transparent;padding:6px 10px;line-height:1.4;border-radius:7px;border:1px solid var(--line);max-width:100%}
.dsh-token-reflect-ui-root button,.dsh-token-reflect-ui-root select{cursor:pointer}
.dsh-token-reflect-ui-root button:disabled{opacity:.36;cursor:default}
.dsh-token-reflect-ui-root button:hover:not(:disabled){box-shadow:inset 0 0 0 1px var(--accent)}
.dsh-token-reflect-ui-root :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.dsh-token-reflect-ui-root option{color:var(--ink);background:var(--dsw-alias-bg-layer-2,#fff)}
.dsh-token-reflect-ui-root select{max-width:min(240px,100%)}
.dsh-token-reflect-ui-root a,.dsh-token-reflect-ui-root [role=status]{color:var(--accent)}
.dsh-token-reflect-ui-board,.dsh-token-reflect-ui-calendar,.dsh-token-reflect-ui-content,.dsh-token-reflect-ui-overview,.dsh-token-reflect-ui-editor,.dsh-token-reflect-ui-settings,.dsh-token-reflect-ui-reference,.dsh-token-reflect-ui-trend{display:flex;flex-direction:column;gap:14px;min-width:0}
.dsh-token-reflect-ui-flex,.dsh-token-reflect-ui-pills,.dsh-token-reflect-ui-actions,.dsh-token-reflect-ui-tabs,.dsh-token-reflect-ui-legend,.dsh-token-reflect-ui-legend span,.dsh-token-reflect-ui-label{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}
.dsh-token-reflect-ui-flex{justify-content:space-between;gap:10px}
.dsh-token-reflect-ui-pills{gap:2px;padding:3px;border-radius:9px;background:var(--soft);font-size:12px}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-pills button,.dsh-token-reflect-ui-root .dsh-token-reflect-ui-tabs button{border:0;white-space:nowrap;padding:5px 9px}
.dsh-token-reflect-ui-pills button.dsh-token-reflect-ui-selected,.dsh-token-reflect-ui-root button.dsh-token-reflect-ui-selected{background:var(--accent);color:white}
.dsh-token-reflect-ui-tabs{border-bottom:1px solid var(--line);gap:18px}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-tabs button{border-bottom:2px solid transparent;border-radius:0;padding:3px 1px 10px;font-weight:550}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-tabs button.dsh-token-reflect-ui-selected{color:var(--accent);background:transparent;border-color:currentColor}
.dsh-token-reflect-ui-stats,.dsh-token-reflect-ui-grid4,.dsh-token-reflect-ui-grid2{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.dsh-token-reflect-ui-grid2{grid-template-columns:repeat(2,minmax(0,1fr))}
.dsh-token-reflect-ui-stat,.dsh-token-reflect-ui-trend,.dsh-token-reflect-ui-editor,.dsh-token-reflect-ui-reference{border-radius:12px;border:1px solid var(--line);padding:13px 16px}
.dsh-token-reflect-ui-stat{background:var(--soft);overflow-wrap:anywhere}
.dsh-token-reflect-ui-stat>span,.dsh-token-reflect-ui-legend,.dsh-token-reflect-ui-bars small,.dsh-token-reflect-ui-month small{color:var(--dsw-alias-label-secondary,#56657c);font-size:12px}
.dsh-token-reflect-ui-stat strong{display:block;font-weight:650;font-size:clamp(17px,2.3vw,24px);margin:4px 0 1px;letter-spacing:-.03em}
.dsh-token-reflect-ui-stat:first-child strong{color:var(--accent)}
.dsh-token-reflect-ui-breakdown{border:1px solid var(--line);border-radius:12px;padding:11px 16px;display:grid;gap:6px}
.dsh-token-reflect-ui-formula{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:12px}
.dsh-token-reflect-ui-formula.dsh-token-reflect-ui-single{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)}
.dsh-token-reflect-ui-part{display:grid;gap:2px;text-align:center;overflow-wrap:anywhere}
.dsh-token-reflect-ui-part>span{font-size:12px}.dsh-token-reflect-ui-part strong{font-size:clamp(17px,2vw,21px);font-weight:650;line-height:1.25;letter-spacing:-.02em}
.dsh-token-reflect-ui-result strong{color:var(--accent)}.dsh-token-reflect-ui-sign{font-size:20px;color:var(--dsw-alias-label-tertiary,#68778a)}
@media(max-width:600px){
  .dsh-token-reflect-ui-breakdown{padding:9px 11px}.dsh-token-reflect-ui-formula,.dsh-token-reflect-ui-formula.dsh-token-reflect-ui-single{display:flex;flex-direction:column;align-items:stretch;gap:6px}
  .dsh-token-reflect-ui-part{display:grid;grid-template-columns:1fr 1fr;text-align:left;align-items:center}
  .dsh-token-reflect-ui-part strong{text-align:right;font-size:16px}.dsh-token-reflect-ui-part .dsh-token-reflect-ui-note{grid-column:1/-1}
  .dsh-token-reflect-ui-sign{display:none}.dsh-token-reflect-ui-result{border-top:1px solid var(--line);padding-top:6px}
}
.dsh-token-reflect-ui-trend{gap:8px}.dsh-token-reflect-ui-dot,.dsh-token-reflect-ui-swatch{display:inline-block;width:10px;height:10px;border-radius:3px;flex:none}
.dsh-token-reflect-ui-legend{gap:9px}.dsh-token-reflect-ui-legend span{gap:5px}
.dsh-token-reflect-ui-bars{height:142px;display:flex;position:relative;gap:2px}
.dsh-token-reflect-ui-bars:before{content:"";position:absolute;inset:0 0 24px;background:linear-gradient(var(--line) 1px,transparent 1px) 0 0/100% 33.33%;border-bottom:1px solid var(--line);opacity:.75;pointer-events:none}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-column{display:flex;flex-direction:column;align-items:center;padding:0 0 24px;border:0;flex:1;position:relative;overflow:visible}
.dsh-token-reflect-ui-bar{position:relative;display:flex;flex-direction:column-reverse;width:72%;max-width:46px;height:100%}
.dsh-token-reflect-ui-bar span:last-of-type{border-radius:4px 4px 0 0}
.dsh-token-reflect-ui-bars small{font-size:11px;position:absolute;bottom:0;white-space:nowrap}
.dsh-token-reflect-ui-column:first-child small{left:0}.dsh-token-reflect-ui-column:last-child small{right:0}
.dsh-token-reflect-ui-hourly .dsh-token-reflect-ui-bars{height:165px}
.dsh-token-reflect-ui-hourly .dsh-token-reflect-ui-now small{color:var(--accent);font-weight:700}
.dsh-token-reflect-ui-hourly .dsh-token-reflect-ui-column.dsh-token-reflect-ui-picked{box-shadow:inset 0 0 0 1px var(--accent);background:var(--soft)}
.dsh-token-reflect-ui-hourly .dsh-token-reflect-ui-hour-summary{padding:8px 10px;background:var(--soft);font-size:12px;line-height:1.65;border-radius:7px;overflow-wrap:anywhere}
.dsh-token-reflect-ui-day-chart>summary{font-weight:550}.dsh-token-reflect-ui-day-chart[open]>summary{margin-bottom:8px}
@media(max-width:670px){.dsh-token-reflect-ui-hourly .dsh-token-reflect-ui-column:nth-child(even) small{display:none}}
@media(max-width:420px){.dsh-token-reflect-ui-hourly .dsh-token-reflect-ui-column:not(:nth-child(4n+1)) small{display:none}}
.dsh-token-reflect-ui-detected{max-height:320px;overflow-y:auto}
.dsh-token-reflect-ui-detected th{position:sticky;top:0}
.dsh-token-reflect-ui-scroll{overflow-x:auto;max-width:100%;border:1px solid var(--line);border-radius:10px}
.dsh-token-reflect-ui-root table{width:100%;border-spacing:0;font-size:12px;color:inherit}
.dsh-token-reflect-ui-root td,.dsh-token-reflect-ui-root th{padding:9px 10px;white-space:nowrap;text-align:right;border:0;border-bottom:1px solid var(--line)}
.dsh-token-reflect-ui-root th{font-weight:550;background:var(--soft)}
.dsh-token-reflect-ui-root tr:last-child td{border-bottom:0}.dsh-token-reflect-ui-root :is(td,th):first-child{text-align:left}
.dsh-token-reflect-ui-root td:first-child{max-width:210px;white-space:normal;overflow-wrap:anywhere}.dsh-token-reflect-ui-label{font-weight:600;flex-wrap:nowrap}
.dsh-token-reflect-ui-root td:nth-last-child(3),.dsh-token-reflect-ui-root td:last-child{font-weight:650}
.dsh-token-reflect-ui-root summary{cursor:pointer;font-size:12px}
.dsh-token-reflect-ui-month{display:grid;gap:5px;grid-template-columns:repeat(7,minmax(0,1fr))}
.dsh-token-reflect-ui-month small{text-align:center}
.dsh-token-reflect-ui-root button.dsh-token-reflect-ui-day{display:flex;flex-direction:column;align-items:flex-start;gap:3px;border:1px solid transparent;padding:6px 9px;min-height:54px;font-size:12px;overflow-wrap:anywhere;text-align:left}
.dsh-token-reflect-ui-day b{width:100%;text-align:right;font-size:12px;font-weight:600}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-day.is-today{border-color:var(--accent)}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-day.is-selected{outline:2px solid var(--accent);outline-offset:1px}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-level-1{background:var(--soft)}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-level0{background:#eef5ff;color:#314a69}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-level1{background:#dae8ff;color:#1a407a}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-level2{background:#aecdfb;color:#173d70}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-level3{background:#78aaf7;color:#0a2349}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-level4{background:#3766c5;color:#fff}
.dsh-token-reflect-ui-root .dsh-token-reflect-ui-level5{background:#1f438f;color:#fff}
.dsh-token-reflect-ui-editor label{display:flex;flex-direction:column;gap:5px;min-width:0}
.dsh-token-reflect-ui-editor label>span{font-size:12px}
.dsh-token-reflect-ui-editor :is(select,input){width:100%;max-width:100%}
.dsh-token-reflect-ui-root hr{border:0;border-top:1px solid var(--line);margin:0}
@media(max-width:780px){.dsh-token-reflect-ui-stats,.dsh-token-reflect-ui-grid4{grid-template-columns:repeat(2,minmax(0,1fr))}.dsh-token-reflect-ui-stat{padding:9px}.dsh-token-reflect-ui-root .dsh-token-reflect-ui-day b{font-size:10px}.dsh-token-reflect-ui-root button.dsh-token-reflect-ui-day{padding:4px}.dsh-token-reflect-ui-month{gap:3px}.dsh-token-reflect-ui-tabs{gap:10px}.dsh-token-reflect-ui-bars small{font-size:10px}}
@media(max-width:515px){.dsh-token-reflect-ui-root .dsh-token-reflect-ui-grid2{grid-template-columns:1fr}.dsh-token-reflect-ui-root button.dsh-token-reflect-ui-day{padding:3px 1px;min-height:42px;align-items:center}.dsh-token-reflect-ui-day b{font-size:9px;text-align:center}.dsh-token-reflect-ui-root .dsh-token-reflect-ui-legend{gap:5px}.dsh-token-reflect-ui-trend,.dsh-token-reflect-ui-editor,.dsh-token-reflect-ui-reference{padding:9px}.dsh-token-reflect-ui-root .dsh-token-reflect-ui-tabs button{font-size:12px}.dsh-token-reflect-ui-stat strong{font-size:16px}}
`
      ].join("");
      document.head.appendChild(tag);
    }

    // ---------- shared open state (module-level; trigger + panel in one bundle) ----------
    const listeners = new Set();
    let open = false;
    const emit = () => { for (const fn of listeners) fn(); };
    const useOpen = () => react.useSyncExternalStore(
      (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
      () => open
    );
    const toggleOpen = () => { open = !open; emit(); };
    const closePanel = () => { if (open) { open = false; emit(); } };

    // ---------- data ----------
    // `fresh` bypasses the server-side result cache; the refresh button uses it
    // so an explicit refresh always rescans instead of replaying a cached scan.
    async function fetchStats(fresh, signal, since) {
      const query = new URLSearchParams({ history:"all", live:"1" });
      if (fresh) query.set("fresh","1");
      if (since) query.set("since",since);
      const res = await fetch("/api/dsh-token-reflect/stats?" + query, { cache:"no-store", signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const j = await res.json();
      if (!j.ok || (!j.unchanged && !j.usage)) throw new Error("stats failed");
      return j;
    }

    async function fetchWallet(signal) {
      const query = new URLSearchParams({
        locale:document.documentElement.lang || navigator.language || "zh-CN",
        offset:String(-new Date().getTimezoneOffset()*60),
      });
      const res = await fetch("/api/dsh-token-reflect/balance?" + query, { cache:"no-store", signal });
      return res.json();
    }

    // One small revision check per visible panel. Nothing overlaps a slow
    // first scan. On resume, check immediately and ignore abandoned replies.
    function followUsage({fresh,accept,fail,ready}) {
      const request = new AbortController();
      const {signal} = request;
      let timer, revision, running = false;
      async function pull() {
        clearTimeout(timer);
        if (running || signal.aborted || document.hidden) return;
        running = true;
        let delay = 500;
        try {
          const next = await fetchStats(fresh,signal,revision);
          if (signal.aborted) return;
          fresh = false;
          revision = next.revision;
          if (!next.unchanged) accept(next);
          ready();
        } catch (error) {
          delay = 3000;
          if (!signal.aborted) fail(error);
        } finally {
          running = false;
          if (!signal.aborted && !document.hidden) timer = setTimeout(pull,delay);
        }
      }
      document.addEventListener('visibilitychange',pull);
      pull();
      return () => {
        request.abort();
        clearTimeout(timer);
        document.removeEventListener('visibilitychange',pull);
      };
    }

    function fmtMoney(v, cur) {
      if (v == null || Number.isNaN(v)) return "--";
      return (cur === "USD" ? "$" : "¥") + Number(v).toFixed(2);
    }

    function fmtTime(ts) {
      if (!ts) return "--";
      return new Date(ts).toLocaleString(undefined, { hour12: false });
    }

    // ---------- trigger: sidebar footer action ----------
    function UsageTrigger({ t, wide }) {
      const isOpen = useOpen();
      const label = t("trigger.label");
      return react.createElement(primitives.Tooltip, {
        label,
        side: "right",
        delayMs: 300,
        disabled: wide,
        children: react.createElement("button", {
          type: "button",
          "aria-label": label,
          title: wide ? undefined : label,
          className: "dsh-token-reflect-trigger" + (isOpen ? " dsh-token-reflect-active" : "") + (wide ? " dsh-token-reflect-trigger-wide" : ""),
          onClick: toggleOpen,
          children: wide
            ? [
                react.createElement(IconUsage, { key: "i", size: 16 }),
                react.createElement("span", { key: "s", className: "dsh-token-reflect-trigger-label", children: label }),
              ]
            : react.createElement(IconUsage, { size: 16 }),
        }),
      });
    }

    function Wallets({ balance, t }) {
      if (!balance) return null;
      if (!balance.ok) {
        return react.createElement("div", { role: "status", className: "dsh-token-reflect-sub" },
          t(balance.reason === "not-configured" ? "signedOut" : "balanceUnavailable"));
      }
      return react.createElement("div", { className: "dsh-token-reflect-wallets" },
        balance.wallets.map((wallet) => react.createElement("div", { key: wallet.currency },
          react.createElement("div", { className: "dsh-token-reflect-sub" },
            t(balance.source === "account" ? "accountBalance" : "keyBalance")),
          react.createElement("div", { className: "dsh-token-reflect-balance" },
            fmtMoney(wallet.total, wallet.currency), react.createElement("small", null, wallet.currency)),
          react.createElement("div", { className: "dsh-token-reflect-sub" },
            (balance.is_available === false ? t("unavailable") + " · " : "") +
            t("paid") + " " + fmtMoney(wallet.topped_up, wallet.currency) +
            " · " + t("bonus") + " " + fmtMoney(wallet.granted, wallet.currency))
        )));
    }

    // Daily rows stay unpriced on the host. Store only user-entered settings locally.
    const h = react.createElement;
    const PERSONAL = 'deepseek-account';
    const CONFIG_KEY = 'dsh-token-reflect:pricing:v1';
    const palette = ['#416bec', '#119681', '#d68729', '#9463ce', '#da627f', '#628da7'];
    const metrics = ['input','cacheRead','cacheWrite','output'];
    const fields = ['未命中输入','缓存读取','缓存写入','输出'];
    const iso = date => date.toISOString().slice(0,10);
    const shift = (day, n) => iso(new Date(Date.parse(day) + n * 86400000));
    const todayKey = () => iso(new Date(Date.now() + 28800000));
    const plusMonth = (month, n) => {
      const d = new Date(month + '-01T00:00:00Z');
      d.setUTCMonth(d.getUTCMonth() + n);
      return iso(d).slice(0,7);
    };
    const endOf = month => shift(plusMonth(month, 1) + '-01', -1);
    const countStr = n => Number(n).toLocaleString('en-US');
    const percent = n => (n * 100).toFixed(1) + '%';
    function abbreviated(n) {
      for (const [power, suffix] of [[1e9,'B'],[1e6,'M'],[1e3,'K']]) {
        if (n >= power) return (n / power).toFixed(n >= power*100 ? 1 : 2) + suffix;
      }
      return String(n);
    }
    function readConfig() {
      try {
        const config = JSON.parse(globalThis.localStorage?.getItem(CONFIG_KEY) || '{}');
        if (Array.isArray(config.sources) && Array.isArray(config.rates)) {
          const validPrices = p => Array.isArray(p) && p.length === 4 &&
            p.every(v => Number.isFinite(v) && v >= 0 && v <= 1000000);
          return {
            sources:config.sources.filter(s => typeof s?.id === 'string' && typeof s.label === 'string' &&
              ['个人','公用','其他'].includes(s.group)),
            rates:config.rates.filter(r => typeof r?.provider === 'string' && typeof r.model === 'string' &&
              typeof r.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.from) &&
              ['CNY','USD'].includes(r.currency) && (['auto','free','official'].includes(r.mode) ||
                (r.mode === 'custom' && validPrices(r.prices)))),
          };
        }
      } catch {}
      return { sources: [], rates: [] };
    }
    function groupFor(id) {
      return id === PERSONAL || id === 'deepseek-official' ? '个人' : '其他';
    }
    function sourcesOf(rows, config, directory=[]) {
      const ids = new Set([PERSONAL, ...rows.map(r => r.provider), ...directory.map(r => r.provider)]);
      return [...ids].map((id, i) => {
        const stored = config.sources.find(s => s.id === id);
        const base = id === PERSONAL ? '个人账户' :
          id === 'deepseek-official' ? 'DeepSeek API' : id || '未知来源';
        return { id, label: stored?.label || base, group: stored?.group || groupFor(id),
          color: id ? palette[i % palette.length] : '#939ba8' };
      });
    }
    // Model names are compared exactly after a small set of documented aliases.
    // The original ID stays in usage data and in provider-specific overrides.
    const PRICE_KEY = CONFIG_KEY + ':catalog-v1';
    const SYNC_KEY = CONFIG_KEY + ':sync';
    const priceVendors = ['kimi','deepseek','minimax'];
    const vendorLabels = {kimi:'Kimi',deepseek:'DeepSeek',minimax:'MiniMax'};
    const catalogEndpoint = '/api/dsh-token-reflect/catalog';
    const baseRates = [
      {id:'deepseek-flash',prices:[1,0.02,1,4],peakPrices:[2,0.04,2,8]},
      {id:'deepseek-v4-pro',prices:[4.5,0.15,4.5,13.5],peakPrices:[9,0.30,9,27]},
      {id:'kimi-k3.1-pro-highspeed',prices:[26,1.30,26,136],hourWrite:52},
      {id:'kimi-k3.1-pro',prices:[13,1.30,13,68],hourWrite:26},
      {id:'kimi-k3',prices:[20,2,20,100],hourWrite:40},
      {id:'kimi-k2.7-code',prices:[6.5,1.30,null,27]},
      {id:'kimi-k2.7-code-highspeed',prices:[13,2.60,null,54]},
      {id:'kimi-k2.6',prices:[6.5,1.10,null,27]},
      {id:'minimax-m4',prices:[5,0.30,null,20]},
      {id:'minimax-m4-highspeed',prices:[10,0.60,null,40]},
      {id:'minimax-m3.1-flash',prices:[1,0.10,null,4]},
    ];
    function catalogId(value) {
      let id = String(value || '').trim().toLowerCase()
        .replace(/^(?:moonshotai|moonshot|kimi|deepseek|minimax)\//,'');
      if (/^kimi[ _-]/.test(id)) {
        id=id.replace(/[ _]+/g,'-').replace(/^kimi-(?=\d)/,'kimi-k').replace(/-high-speed$/,'-highspeed');
      }
      if (['deepseek-v4-flash','deepseek-v4-flash-vision-exp',
        'deepseek-v4.1-flash-1214','deepseek-v4.1-flash-1017'].includes(id)) return 'deepseek-flash';
      return id==='deepseek-v4-pro-0813' ? 'deepseek-v4-pro' : id;
    }
    const validNumber = n => typeof n==='number' && Number.isFinite(n) && n>0 && n<=1000000;
    const validPrices = a => Array.isArray(a) && a.length===4 &&
      a.every((n,i)=>validNumber(n) || (i===2 && n===null));
    function validEntry(r) {
      return r && typeof r.id==='string' && /^(?:kimi|deepseek|minimax)-[a-z0-9.-]{1,90}$/.test(r.id) &&
        validPrices(r.prices) && (r.id.startsWith('deepseek-') ? validPrices(r.peakPrices) : !r.peakPrices) &&
        (r.hourWrite==null || validNumber(r.hourWrite));
    }
    function readBook() {
      try {
        const book=JSON.parse(localStorage.getItem(PRICE_KEY));
        if(Array.isArray(book?.entries) && book.entries.every(r=>validEntry(r) && /^\d{4}-\d\d-\d\d$/.test(r.from)) &&
          Number.isFinite(book.checkedAt) && Array.isArray(book.failed)) {
          book.entries.sort((a,b)=>a.from.localeCompare(b.from));
          return book;
        }
      } catch {}
      return {entries:[],checkedAt:0,failed:[]};
    }
    function mergeBook(book, incoming) {
      if(!Number.isSafeInteger(incoming?.checkedAt) || incoming.checkedAt<=0 ||
        incoming.checkedAt<book.checkedAt || !incoming.vendors) return book;
      const from=iso(new Date(incoming.checkedAt + 28800000));
      const entries=book.entries.slice().sort((a,b)=>a.from.localeCompare(b.from));
      const failed=[];
      for (const vendor of priceVendors) {
        const rows=incoming.vendors[vendor];
        if (!Array.isArray(rows) || !rows.length || rows.length>128 ||
          !rows.every(r=>validEntry(r) && r.id.startsWith(vendor+'-')) ||
          new Set(rows.map(r=>r.id)).size!==rows.length) {
          failed.push(vendor);continue;
        }
        for(const r of rows) {
          const previous=entries.findLast(v=>v.id===r.id);
          const same=previous && ['prices','peakPrices','hourWrite'].every(k=>
            JSON.stringify(previous[k])===JSON.stringify(r[k]));
          if(same)continue;
          if(previous?.from===from)entries.splice(entries.indexOf(previous),1);
          entries.push({id:r.id,prices:r.prices,peakPrices:r.peakPrices,hourWrite:r.hourWrite,from});
        }
      }
      return {entries,checkedAt:incoming.checkedAt,failed};
    }
    function referenceEntry(model,date,config) {
      const id=catalogId(model);
      if(id.startsWith('deepseek-') && date<'2026-10-17')return null;
      const row=config?.book?.entries.findLast(r=>r.id===id && r.from<=date);
      return row || baseRates.find(r=>r.id===id);
    }
    function officialRate({model,date,peak},config) {
      const r=referenceEntry(model,date||todayKey(),config);
      if(!r)return null;
      const source=r.peakPrices ? (peak?'官方高峰':'官方空闲') : r.id.startsWith('kimi-')?'Kimi 中国区':'MiniMax 中国区';
      const prices=peak && r.peakPrices ? r.peakPrices : r.prices;
      return {currency:'CNY',prices,source};
    }
    function newCatalogModels(models,book) {
      const ids = new Set();
      for (const m of models) {
        const id = catalogId(m.model);
        if (/^(?:kimi-k\d|deepseek-|minimax-m\d)/.test(id) && !referenceEntry(id,todayKey(),{book})) ids.add(id);
      }
      return [...ids].sort();
    }
    function detectedModels(rows,directory,provider) {
      const map=new Map();
      for (const r of rows) {
        if(r.provider!==provider || !r.model)continue;
        const found=map.get(r.model);
        if(!found || r.date>found.last)map.set(r.model,{model:r.model,last:r.date,configured:false});
      }
      for (const r of directory) {
        if(r.provider!==provider || !r.model)continue;
        map.set(r.model,{model:r.model,last:map.get(r.model)?.last||'',configured:true});
      }
      return [...map.values()].sort((a,b)=>b.last.localeCompare(a.last) || Number(b.configured)-Number(a.configured)
        || a.model.localeCompare(b.model));
    }
    function priceTable(row, config) {
      const {provider,model,date} = row;
      if (!provider) return null;
      const possible = config.rates.filter(r => r.provider === provider && r.from <= date);
      const latest = name => possible.filter(r => r.model === name).sort((a,b) => b.from.localeCompare(a.from))[0];
      const override = latest(model) || latest('*');
      if (override?.mode === 'official') return officialRate(row,config);
      if (override && override.mode !== 'auto') {
        return override.mode === 'free' ? { currency: override.currency, prices: [0,0,0,0], source:'免费' }
          : { ...override, source:'自定义' };
      }
      return [PERSONAL,'deepseek-official'].includes(provider) && catalogId(model).startsWith('deepseek-') ? officialRate(row,config) : null;
    }
    // Prices have six decimals per million. Keep trillionths of a currency unit until display.
    function atRate(row, rate) {
      if (!rate) return null;
      let amount = 0n;
      const rest = row.tokens - metrics.reduce((n,k) => n+row[k],0);
      if (rest && !rate.prices.every(p => p === 0)) return null;
      for (const [i,key] of metrics.entries()) {
        if (row[key] === 0) continue;
        const price = rate.prices[i];
        if (!Number.isFinite(price) || price < 0 || price > 1000000) return null;
        amount += BigInt(row[key]) * BigInt(Math.round(price * 1e6));
      }
      return { currency:rate.currency, amount };
    }
    const charge = (row, cfg) => atRate(row,priceTable(row,cfg));
    const ledger = () => ({samples:0,costs:{},unpriced:0});
    function record(bucket, item, samples) {
      bucket.samples += samples;
      if (!item) bucket.unpriced += samples;
      else bucket.costs[item.currency] = (bucket.costs[item.currency] ?? 0n) + item.amount;
    }
    function total(rows, config) {
      // Root totals still represent configured spend across every source.
      const result = { ...ledger(), tokens:0, input:0, output:0, cacheRead:0, cacheWrite:0,
        inferred:0, personal:ledger(), shared:ledger(), other:ledger(), official:ledger(), reference:ledger() };
      const groups = new Map((config.sources||[]).map(s => [s.id,s.group]));
      for (const row of rows) {
        for (const k of ['tokens',...metrics]) result[k] += row[k];
        if (row.attribution !== 'message') result.inferred += row.samples;
        const spend = charge(row,config);
        record(result,spend,row.samples);
        const group = row.provider && (groups.get(row.provider) || groupFor(row.provider));
        if (group === '个人') {
          record(result.personal,spend,row.samples);
          record(result.reference,spend,row.samples);
        } else if (group === '公用') {
          const list = atRate(row,officialRate(row,config));
          record(result.shared,spend,row.samples);
          record(result.official,list,row.samples);
          record(result.reference,list,row.samples);
        } else {
          record(result.other,spend,row.samples);
        }
      }
      result.hit = result.tokens > result.output ? result.cacheRead / (result.tokens-result.output) : 0;
      return result;
    }
    const money = (n,cur) => {
      const value = Number(n) / 1e12;
      const sign = cur === 'USD' ? '$' : '¥';
      if (n > 0n && value < 0.000001) return '<' + sign + '0.000001';
      return sign + value.toLocaleString('en-US',{minimumFractionDigits:2, maximumFractionDigits:value < 0.01 ? 6 : 2});
    };
    function costStr(stats) {
      const amounts = Object.keys(stats.costs).sort().map(k => money(stats.costs[k],k));
      if (!amounts.length) return stats.unpriced ? '待定价' : '—';
      return amounts.join(' / ') + (stats.unpriced ? ' + 待定价' : '');
    }
    function daysOf(month) {
      const first = month + '-01';
      const days = Number(endOf(month).slice(-2));
      const lead = (new Date(first).getUTCDay() + 6) % 7;
      return [...Array(lead).fill(null),...Array.from({length:days},(_,i)=>shift(first,i))];
    }
    function summarizeBy(rows, key, config) {
      const groups = new Map();
      for (const row of rows) {
        const id = key(row);
        if (!groups.has(id)) groups.set(id,[]);
        groups.get(id).push(row);
      }
      return [...groups.entries()].map(([id,items]) => ({id,items,stats:total(items,config)}))
        .sort((a,b) => b.stats.tokens - a.stats.tokens);
    }
    function displayRange(period, from, to, today, first) {
      if (period === 'custom') return [from,to];
      if (period === 'month') return [today.slice(0,7)+'-01',today];
      if (period === 'all') return [first||today,today];
      return [shift(today, 1-Number(period)),today];
    }
    function metricLedger(stats,metric) {
      return metric.startsWith('ref-') ? stats.reference : stats;
    }
    function heatMetric(stats, metric) {
      if (!stats?.samples) return null;
      if (metric === 'tokens') return stats.tokens;
      const value = metricLedger(stats,metric).costs[metric.slice(-3)];
      return value === undefined ? null : Number(value)/1e12;
    }
    function peakScale(values) {
      const a=values.filter(n=>n>0).sort((x,y)=>x-y);
      return a[Math.max(0, Math.ceil(a.length*0.95)-1)] || 1;
    }
    function heatLevel(n,max) {
      if (n == null) return -1;
      return n === 0 ? 0 : Math.max(1,Math.ceil(Math.sqrt(Math.min(1,n/max))*5));
    }
    const option = (value,label) => h('option',{key:value,value},label);
    function select(label,value,change,items) {
      return h('select',{'aria-label':label,value,onChange:e=>change(e.target.value)},
        items.map(([id,title])=>option(id,title)));
    }
    const button = (title,click,active=false,extra={}) =>
      h('button',{type:'button',className:active?'dsh-token-reflect-ui-selected':'',onClick:click,...extra},title);
    const dot = color => h('i',{className:'dsh-token-reflect-ui-dot',style:{background:color}});
    const note = text => h('div',{className:'dsh-token-reflect-ui-note'},text);
    const stack = (className,...children)=>h('div',{className},...children);
    const fmtDate = d => d.slice(5).replace('-', '/');
    // Show the two terms in the current filter. Never add the gateway charge twice.
    function FeeBreakdown({stats}) {
      if (!stats.samples) return null;
      const {personal,shared,official,other,reference} = stats;
      if (!reference.samples) return note('当前筛选只包含其他来源。预计支出 '+costStr(stats)+'，不计入个人与公用的参考总费用。');
      const pair = personal.samples > 0 && official.samples > 0;
      const mixed = Object.keys(reference.costs).length > 1;
      const part = (label,summary,detail,extra='') => stack('dsh-token-reflect-ui-part '+extra,
        h('span',null,label),h('strong',null,costStr(summary)),note(detail));
      const sign = token => h('span',{className:'dsh-token-reflect-ui-sign'},token);
      const single = !pair;
      return stack('dsh-token-reflect-ui-breakdown',
        stack('dsh-token-reflect-ui-formula'+(single?' dsh-token-reflect-ui-single':''),
          personal.samples>0 && part('个人账户费用',personal,'按设定费率估算'),
          pair && sign(mixed?'·':'+'),
          shared.samples>0 && part('公用账户官方参考',official,'公用预计支出 '+costStr(shared)),
          sign(single || mixed || reference.unpriced ? '→' : '≈'),
          part('参考总费用',reference,'预计支出 '+costStr(stats)+(other.samples?'（含其他）':''),'dsh-token-reflect-ui-result')),
        other.samples>0 && note('其他来源的预计支出为 '+costStr(other)+'，不计入参考总费用。'),
        reference.unpriced>0 && note(countStr(reference.unpriced)+' 次调用缺少适用的参考单价或用量明细，金额只包含已定价部分。'),
        mixed && note('不同币种分别合计，不做汇率换算。'));
    }
    function Summary({stats}) {
      const card = (name,value,detail,tip) => stack('dsh-token-reflect-ui-stat',h('span',null,name),
        h('strong',{title:tip},value),note(detail));
      return stack('dsh-token-reflect-ui-stats',
        card('总用量 · Token',abbreviated(stats.tokens),countStr(stats.samples)+' 次有效调用',countStr(stats.tokens)),
        card('总输入',abbreviated(stats.tokens-stats.output),'缓存命中 '+percent(stats.hit),countStr(stats.tokens-stats.output)),
        card('输出',abbreviated(stats.output),'含推理 Token',countStr(stats.output)),
        card('预计支出',costStr(stats),stats.unpriced ? stats.unpriced+' 次待定价' : '按设定费率估算'));
    }
    function Table({rows, sources, config, mode}) {
      if (!rows.length) return note('当前范围内没有用量记录');
      const groups = summarizeBy(rows,r=>mode==='model'?JSON.stringify([r.provider,r.model]):r.provider,config);
      const sum = rows.reduce((n,r)=>n+r.tokens,0);
      const titles = [mode==='model'?'模型 / 来源':'来源','调用','未命中输入','缓存读取','缓存写入','输出','总 Token','预计支出','参考费用'];
      return stack('dsh-token-reflect-ui-scroll',
        h('table',null,
          h('thead',null,h('tr',null,titles.map(s=>h('th',{key:s},s)))),
          h('tbody',null,groups.map(({id,items,stats:s})=>{
            const source = sources.find(it=>it.id===items[0].provider);
            const share = s.tokens / (sum || 1);
            return h('tr',{key:id},h('td',null,
              stack('dsh-token-reflect-ui-label',dot(source.color),mode==='model' ? items[0].model||'未知模型' : source.label),
              note((mode==='model'?source.label:source.id||'未记录')+' · '+percent(share))),
              ['samples',...metrics,'tokens'].map(k=>h('td',{key:k},countStr(s[k]))),
              h('td',null,costStr(s)),
              h('td',{title:s.shared.samples?'公用账户按模型官方价估算':s.personal.samples?'个人账户按设定费率估算':'其他来源不计入参考总费用'},costStr(s.reference)));
          }))));
    }
    const hourLabel = n => String(n).padStart(2,'0');
    const hourRange = n => hourLabel(n)+':00–'+hourLabel(n+1)+':00';
    function hourlyBins(rows) {
      const bins=Array.from({length:24},(_,hour)=>({hour,values:new Map(),tokens:0,samples:0}));
      for(const row of rows) {
        const bin=bins[row.hour];
        if (!Number.isInteger(row.hour) || !bin) continue;
        bin.tokens+=row.tokens;
        bin.samples+=row.samples;
        bin.values.set(row.provider,(bin.values.get(row.provider)||0)+row.tokens);
      }
      return bins;
    }
    function HourlyTrend({rows,sources,expected,current}) {
      const [picked,setPicked]=react.useState(null);
      if (!rows || rows.reduce((n,r)=>n+r.tokens,0)!==expected)
        return note('小时数据与今天的用量尚未同步，请点击刷新。');
      const bins=hourlyBins(rows);
      const visible=sources.filter(s=>bins.some(b=>b.values.has(s.id)));
      const busiest=bins.reduce((best,b)=>b.tokens>best.tokens?b:best);
      const max=busiest.tokens||1;
      const active=picked==null ? busiest : bins[picked];
      const details = b => [hourRange(b.hour),countStr(b.tokens)+' Token',countStr(b.samples)+' 次',
        ...visible.map(s=>s.label+' '+countStr(b.values.get(s.id)||0))].join(' · ');
      return stack('dsh-token-reflect-ui-trend dsh-token-reflect-ui-hourly',
        stack('dsh-token-reflect-ui-flex',stack('dsh-token-reflect-ui-actions',h('b',null,'今日每小时用量'),note('北京时间 · Token')),
          stack('dsh-token-reflect-ui-legend',visible.map(s=>h('span',{key:s.id},dot(s.color),s.label)))),
        stack('dsh-token-reflect-ui-bars',bins.map(b=>{
          const future=b.hour>current && !b.samples;
          const title=future ? hourRange(b.hour)+' · 未到时段' : details(b);
          return h('button',{key:b.hour,type:'button',className:'dsh-token-reflect-ui-column'+(picked===b.hour?' dsh-token-reflect-ui-picked':'')+
              (b.hour===current?' dsh-token-reflect-ui-now':''),title,'aria-label':title,'aria-pressed':picked===b.hour,
              disabled:future,onClick:()=>setPicked(picked===b.hour?null:b.hour)},
            stack('dsh-token-reflect-ui-bar',visible.map(s=>{
              const value=b.values.get(s.id)||0;
              return h('span',{key:s.id,style:{height:(value/max*100)+'%',background:s.color,minHeight:value?'2px':0}});
            })),
            h('small',null,hourLabel(b.hour)));
        })),
        h('div',{className:'dsh-token-reflect-ui-hour-summary','aria-live':'polite'},
          picked!=null ? '选中时段 · '+details(active) :
          expected ? '用量最高 · '+details(active) : '今天暂无用量记录'));
    }
    function Trend({rows, sources, start, end, choose}) {
      if (!rows.length || !start || !end || start>end) return note('此范围暂无用量，请调整筛选条件。');
      const length = Math.round((Date.parse(end)-Date.parse(start))/86400000)+1;
      const width = Math.max(1, Math.ceil(length/31));
      const parts = Array.from({length:Math.ceil(length/width)},(_,i)=>({
        first:shift(start,i*width),last:shift(start,Math.min(length-1,(i+1)*width-1)), values:new Map(), sum:0,
      }));
      for(const row of rows) {
        const p=parts[Math.floor((Date.parse(row.date)-Date.parse(start))/86400000/width)];
        if (!p) continue;
        p.values.set(row.provider,(p.values.get(row.provider)||0)+row.tokens);
        p.sum+=row.tokens;
      }
      const visible = sources.filter(s=>parts.some(p=>p.values.has(s.id)));
      const max = Math.max(1,...parts.map(x=>x.sum));
      const tick = Math.ceil(parts.length/6);
      return stack('dsh-token-reflect-ui-trend',
        stack('dsh-token-reflect-ui-flex',h('b',null,width===1?'每日用量':'每 '+width+' 天用量'),
          stack('dsh-token-reflect-ui-legend',visible.map(s=>h('span',{key:s.id},dot(s.color),s.label)))),
        stack('dsh-token-reflect-ui-bars',parts.map((p,i)=>{
          const title=[p.first+(p.first===p.last?'':' 至 '+p.last),...visible.map(s=>s.label+' '+countStr(p.values.get(s.id)||0))].join('\n');
          return h('button',{key:p.first,className:'dsh-token-reflect-ui-column',title,'aria-label':title,type:'button',
            onClick:()=>choose(p.first,p.last)},
            stack('dsh-token-reflect-ui-bar',visible.map(s=>h('span',{key:s.id,style:{
              height: ((p.values.get(s.id)||0)/max*100)+'%', background:s.color,
              minHeight:p.values.get(s.id)?'2px':0,
            }}))),
            h('small',null, i===parts.length-1 || (i%tick===0 && i+tick/2<parts.length-1)?fmtDate(p.first):''));
        })));
    }
    function Calendar({rows,config,sources,today,first,month,setMonth,metric,setMetric,day,setDay}) {
      const grouped = summarizeBy(rows.filter(r=>r.date.startsWith(month)),r=>r.date,config);
      const byDay = new Map(grouped.map(g=>[g.id,g]));
      const maximum = peakScale(grouped.map(g=>heatMetric(g.stats,metric)));
      const focus = byDay.get(day);
      const selected = day && day.startsWith(month) ? day : null;
      const summary = total(selected ? focus?.items||[] : grouped.flatMap(g=>g.items),config);
      function change(m) { setMonth(m); setDay(''); }
      return stack('dsh-token-reflect-ui-calendar',
        stack('dsh-token-reflect-ui-flex',
          stack('dsh-token-reflect-ui-actions',
            button('‹',()=>change(plusMonth(month,-1)),false,{disabled:month<=first.slice(0,7),'aria-label':'上个月'}),
            h('input',{type:'month','aria-label':'选择月份',value:month,min:first.slice(0,7),max:today.slice(0,7),
              onChange:e=>{ const m=e.target.value;if (/^\d{4}-\d{2}$/.test(m)&&m<=today.slice(0,7)&&m>=first.slice(0,7)) change(m); }}),
            button('›',()=>change(plusMonth(month,1)),false,{disabled:month>=today.slice(0,7),'aria-label':'下个月'}),
            button('本月',()=>change(today.slice(0,7)))),
          select('日历指标',metric,setMetric,[['tokens','Token 用量'],['ref-CNY','参考费用 · ¥'],['CNY','预计支出 · ¥'],
            ['ref-USD','参考费用 · $'],['USD','预计支出 · $']])),
        stack('dsh-token-reflect-ui-month',
          [...'一二三四五六日'].map(w=>h('small',{key:w},w)),
          daysOf(month).map((date,i)=>{
            if (!date) return h('span',{key:i});
            const s=byDay.get(date)?.stats;
            const n=heatMetric(s,metric),level=heatLevel(n,maximum);
            const book=s && metricLedger(s,metric);
            const currency=metric.slice(-3);
            const text = !s?'':n==null ? (book.unpriced?'待定价':'—') :
              metric==='tokens'?abbreviated(n):money(book.costs[currency],currency)+(book.unpriced?'*':'');
            const title = date+(s?' · '+countStr(s.tokens)+' Token · 参考费用 '+costStr(s.reference)+' · 预计支出 '+costStr(s):' · 无记录');
            return h('button',{key:date,type:'button',title,'aria-label':title,disabled:date>today,
              className:'dsh-token-reflect-ui-day dsh-token-reflect-ui-level'+level+(date===today?' is-today':'')+(selected===date?' is-selected':''),
              onClick:()=>setDay(selected===date?'':date)},
              h('span',null,Number(date.slice(8))),h('b',null,text));
          })),
        stack('dsh-token-reflect-ui-flex',note('点击日期看明细，再点返回整月。空白为无记录，* 表示部分待定价。'),
          stack('dsh-token-reflect-ui-legend','低',[0,1,2,3,4,5].map(i=>h('i',{key:i,className:'dsh-token-reflect-ui-swatch dsh-token-reflect-ui-level'+i})),'高')),
        stack('dsh-token-reflect-ui-flex',h('b',null,selected||month+' 全月'),note(countStr(summary.tokens)+' Token · '+countStr(summary.samples)+' 次 · 预计支出 '+costStr(summary))),
        h(FeeBreakdown,{stats:summary}),
        h(Table,{rows:selected ? focus?.items||[] : grouped.flatMap(g=>g.items),sources,config,mode:'model'}));
    }
    const docUrl = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/';
    // Only offer a shortcut for a new, unpriced third-party source.
    function freeSharedConfig(config,source,from) {
      if (!source?.id || groupFor(source.id)!=='其他' || !from ||
          config.rates.some(r=>r.provider===source.id)) return null;
      return {
        sources:[...config.sources.filter(s=>s.id!==source.id),
          {id:source.id,label:source.label,group:'公用'}],
        rates:[...config.rates,{provider:source.id,model:'*',from,mode:'free',currency:'CNY',prices:null}],
      };
    }
    function useCatalog(active,stamp) {
      const [directory,setDirectory] = react.useState({models:[],partial:false});
      const [book,setBook] = react.useState(readBook);
      const [auto,setAuto] = react.useState(()=>{
        try {return (localStorage.getItem(SYNC_KEY) ?? '0')==='1';}catch{return false;}
      });
      const [refresh,setRefresh] = react.useState(0);
      const [status,setStatus] = react.useState('');
      const [syncing,setSyncing] = react.useState(false);
      react.useEffect(()=>{
        if(!active)return;
        const controller=new AbortController();
        const {signal}=controller;
        // Only a new unpriced, supported model can prompt an early price check.
        // The IDs stay in this effect. The request contains only the refresh flag.
        const seen=new Set();
        let reading=false;
        async function scan() {
          if(document.hidden || reading)return;
          reading=true;
          try {
            const res=await fetch(catalogEndpoint,{cache:'no-store',signal});
            if(!res.ok)throw Error('Directory unavailable');
            const d=await res.json();
            if(!Array.isArray(d.models))throw Error('No model directory');
            if(signal.aborted)return;
            setDirectory(d);
            if(auto) {
              const saved=readBook();
              const unknown=newCatalogModels(d.models,saved).filter(id=>!seen.has(id));
              for(const id of unknown)seen.add(id);
              if(unknown.length && Date.now()-saved.checkedAt>60000)setRefresh(v=>v+1);
            }
          }catch{if(!signal.aborted)setDirectory(d=>({...d,partial:true}));}
          finally{reading=false;}
        }
        scan();
        const id=setInterval(scan,30000);
        document.addEventListener('visibilitychange',scan);
        return ()=>{controller.abort(); clearInterval(id);document.removeEventListener('visibilitychange',scan);};
      },[active,stamp,auto]);

      // Keep price synchronization off the critical path for opening the panel.
      react.useEffect(()=>{
        const controller=new AbortController();
        const {signal}=controller;
        let running=false;
        async function update(manual) {
          if(running || (!manual && (!auto || document.hidden)))return;
          const saved=readBook();
          if(!manual && Date.now()-saved.checkedAt < (saved.failed.length?300000:43200000))return;
          running=true;setSyncing(true);setStatus('');
          try {
            const res=await fetch(catalogEndpoint+'?prices='+(manual?'refresh':'auto'),{cache:'no-store',signal});
            if(!res.ok)throw Error('Price sync failed');
            const incoming=await res.json();
            if(signal.aborted)return;
            const next=mergeBook(saved,incoming);
            if(next===saved)throw Error('Unexpected response');
            setBook(next);
            try { localStorage.setItem(PRICE_KEY,JSON.stringify(next)); }
            catch { setStatus('价目仅在本次打开期间有效，本地保存失败。'); }
          }catch{if(!signal.aborted)setStatus('价格同步失败，继续使用上次成功价目或内置价。');}
          finally{running=false;if(!signal.aborted)setSyncing(false);}
        }
        if(auto || refresh)update(refresh>0);
        const check=()=>update(false);
        const timer=auto?setInterval(check,300000):null;
        if(auto)document.addEventListener('visibilitychange',check);
        return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',check);};
      },[auto,refresh]);
      function toggle() {
        try {localStorage.setItem(SYNC_KEY,auto?'0':'1');}
        catch {setStatus('无法保存自动同步偏好。');return;}
        setStatus('');setSyncing(false);setAuto(!auto);setRefresh(0);
      }
      return {directory,book,auto,toggle,syncing,status,sync:()=>setRefresh(v=>v+1)};
    }
    function CatalogPanel({source,rows,config,feed,show,today}) {
      const {book,directory,auto,syncing}=feed;
      const models=detectedModels(rows,directory.models,source.id);
      const rowsToShow=models.map(({model,configured,last})=>{
        const sample={provider:source.id,model,date:today,peak:false};
        const rate=referenceEntry(model,today,config);
        const spend=priceTable(sample,config);
        const fee=!spend?'待定价':spend.prices.every(n=>n===0)?'免费':
          spend.source==='自定义'?'自定义':'官方价';
        return h('tr',{key:model},
          h('td',null,h('b',null,model),note([configured?'已接入':'',last?'最近 '+last:'暂无用量'].filter(Boolean).join(' · '))),
          h('td',null,fee),
          ...(rate ? rate.prices.map((n,i)=>h('td',{key:i},n==null?'未列价':rate.peakPrices?n+' / '+rate.peakPrices[i]:String(n)))
              : [h('td',{key:'unpriced',colSpan:4},'未匹配官方价')]),
          h('td',null,button('设置',()=>show(model,today),false,{'aria-label':'设置 '+model})));
      });
      return stack('dsh-token-reflect-ui-reference',
        stack('dsh-token-reflect-ui-flex',h('b',null,'已识别模型 · '+models.length),stack('dsh-token-reflect-ui-actions',
          h('label',{className:'dsh-token-reflect-ui-actions'},h('input',{type:'checkbox',checked:auto,onChange:feed.toggle}),'自动同步官方价'),
          button(syncing?'同步中…':'同步官方价',feed.sync,false,{disabled:syncing}))),
        note('参考价按人民币 / 百万 Token 显示。双价按北京时间区分空闲 / 高峰。同步只访问三家官方价目页，不上传模型列表或密钥。'),
        directory.partial && note('部分 DSH 模型目录不可用，仍可查看已记录的模型。'),
        rowsToShow.length ? stack('dsh-token-reflect-ui-scroll dsh-token-reflect-ui-detected',h('table',null,
          h('thead',null,h('tr',null,['模型','支出规则','未命中输入','缓存读取','缓存写入','输出','操作'].map(k=>h('th',{key:k},k)))),
          h('tbody',null,rowsToShow))) : note('该来源暂无模型。请在 DSH 配置模型或完成一次调用。'),
        models.some(m=>referenceEntry(m.model,today,config)?.hourWrite) &&
          note('Kimi 分时长的缓存写入按官方默认的 5 分钟估算。日志未区分 1 小时缓存，长缓存的参考费用可能偏低。'),
        stack('dsh-token-reflect-ui-flex',
          note(book.checkedAt?'上次检查 '+fmtTime(book.checkedAt):'内置快照 · 2026-12-17'),
          stack('dsh-token-reflect-ui-actions',...priceVendors.map(v=>h('a',{key:v,href:vendorDocs[v],target:'_blank',rel:'noopener noreferrer'},vendorLabels[v]+' ↗')))),
        book.failed.length>0 && note(book.failed.map(k=>vendorLabels[k]).join('、')+' 暂未同步，沿用上次成功价目或内置价。'),
        feed.status && h('div',{role:'status'},feed.status));
    }
    const vendorDocs={deepseek:docUrl,minimax:'https://platform.minimax.cn/docs/pricing/overview',kimi:'https://platform.kimi.com/docs/pricing/chat'};
    function RateEditor({source, rows, config, save, today, feed}) {
      const [label,setLabel]=react.useState(source.label);
      const [group,setGroup]=react.useState(source.group);
      const [model,setModel]=react.useState('*');
      const [from,setFrom]=react.useState(today);
      const current=config.rates.find(r=>r.provider===source.id && r.model==='*' && r.from===today);
      const [mode,setMode]=react.useState(current?.mode||'auto');
      const [currency,setCurrency]=react.useState(current?.currency||'CNY');
      const [prices,setPrices]=react.useState(()=>current?.prices?.map(String)||['','','','']);
      const [message,setMessage]=react.useState('');
      const existing=config.rates.filter(r=>r.provider===source.id).sort((a,b)=>b.from.localeCompare(a.from));
      const models=[...new Set([...detectedModels(rows,feed.directory.models,source.id).map(x=>x.model),
        ...existing.map(r=>r.model).filter(id=>id!=='*'),...(model==='*'?[]:[model])])];
      const field=(name,control)=>h('label',null,h('span',null,name),control);
      function show(modelId,start) {
        const r=existing.find(it=>it.from===start && it.model===modelId);
        setModel(modelId);setFrom(start);setMode(r?.mode||'auto');setCurrency(r?.currency||'CNY');
        setPrices(r?.prices?.map(String)||['','','','']);setMessage('');
      }
      function commit(next) {
        const error=save(next);
        setMessage(error||'已保存，统计将按新设置显示。');
      }
      function storeRate() {
        if (!from || !/^\d{4}-\d{2}-\d{2}$/.test(from)) return setMessage('请选择生效日期。');
        if (mode==='custom' && !prices.every(s=>/^\d+(?:\.\d{1,6})?$/.test(s.trim()) && Number(s)<=1000000))
          return setMessage('请填写四项非负单价，最多 6 位小数。没有单独缓存写入价格时填未命中单价。');
        const rest=config.rates.filter(r=>!(r.provider===source.id && r.model===model && r.from===from));
        const rate={provider:source.id,model,from,mode,currency,prices:mode==='custom'?prices.map(Number):null};
        commit({...config,rates:[...rest,rate]});
      }
      const replacement=existing.some(r=>r.from===from && r.model===model);
      const firstDay=rows.find(r=>r.provider===source.id)?.date;
      const quick=freeSharedConfig(config,{...source,label:label.trim() || source.label},firstDay);
      function chooseFree() {
        const error=save(quick);
        if (error) return setMessage(error);
        setGroup('公用');setFrom(firstDay);setMode('free');setModel('*');setCurrency('CNY');
        setPrices(['','','','']);
        setMessage('已设为公用免费来源，官方参考费用单独展示。');
      }
      return stack('dsh-token-reflect-ui-settings',
        h(CatalogPanel,{source,rows,config,feed,show,today}),
        stack('dsh-token-reflect-ui-editor',
        quick && stack('dsh-token-reflect-ui-flex',note('若此来源免费，可从首条记录 '+firstDay+' 起将全部模型设为零价。'),
          button('设为公用免费来源',chooseFree)),
        stack('dsh-token-reflect-ui-grid2',
          field('显示名称',h('input',{value:label,maxLength:32,onChange:e=>setLabel(e.target.value)})),
          field('来源分组',select('来源分组',group,setGroup,['个人','公用','其他'].map(x=>[x,x])))),
        stack('dsh-token-reflect-ui-flex',note('分组决定参考费用的计算方式。预计支出仍按来源和模型的设定费率计算。'),
          button('保存名称与分组',()=>commit({...config,sources:[...config.sources.filter(s=>s.id!==source.id),
            {id:source.id,label:label.trim(),group}]}))),
        h('hr'),h('b',null,'按模型设置单价'),
        stack('dsh-token-reflect-ui-grid2',
          field('应用范围',select('应用范围',model,m=>show(m,from),[['*','来源下的全部模型'],...models.map(x=>[x,x])])),
          field('生效日期（北京时间）',h('input',{type:'date',value:from,onChange:e=>show(model,e.target.value)})),
          field('计费方式',select('计费方式',mode,setMode,[['auto','使用内置规则'],['official','跟随官方参考价'],['free','免费 · 零价'],['custom','自定义固定费率']])),
          field('自定义币种',mode==='auto'||mode==='official'?h('span',null,'人民币 CNY'):select('币种',currency,setCurrency,[['CNY','人民币 CNY'],['USD','美元 USD']]))),
        mode==='custom' && stack('dsh-token-reflect-ui-grid4',...fields.map((s,i)=>field(s+' / 百万',h('input',{inputMode:'decimal',value:prices[i],placeholder:'0.00',
          onChange:e=>setPrices(prices.map((v,j)=>j===i?e.target.value:v))})))),
        stack('dsh-token-reflect-ui-flex',note('同模型优先，再匹配来源默认价。生效日之前沿用旧规则。'),
          button(replacement?'更新同日费率':'保存费率',storeRate,true)),
        message && h('div',{role:'status'},message),
        existing.length>0 && stack('dsh-token-reflect-ui-pills',existing.map(r=>button(r.from+' · '+(r.model==='*'?'全部模型':r.model)+' · '+
          (r.mode==='free'?'免费':r.mode==='auto'?'内置':r.mode==='official'?'官方价':r.currency+' '+r.prices.join(' / ')),()=>show(r.model,r.from),r.model===model && r.from===from,{key:r.from+r.model})))
      ));
    }
    function Settings({rows,sources,config,save,today,feed}) {
      const [id,setId]=react.useState(()=>rows.findLast(r=>r.provider)?.provider || '');
      const source=sources.find(s=>s.id===id) || sources.find(s=>s.id===feed.directory.models[0]?.provider) || sources[0];
      return stack('dsh-token-reflect-ui-settings',
        stack('dsh-token-reflect-ui-flex',h('b',null,'选择 API 来源'),
          select('设置来源',source.id,setId,sources.filter(s=>s.id).map(s=>[s.id,s.label+' · '+s.id]))),
        h(RateEditor,{key:source.id,source,rows,config,save,today,feed}),
        stack('dsh-token-reflect-ui-reference',h('b',null,'官方价目 · 人民币 / 百万 Token'),
          note('参考总费用 = 个人账户费用 + 公用账户官方参考费用。同步不会改写免费或自定义费率。'),
          note('实际按官方价计费的网关可选「跟随官方参考价」。未匹配的模型仍可单独设置支出单价。'),
          stack('dsh-token-reflect-ui-scroll',h('table',null,
            h('thead',null,h('tr',null,['模型 · 空闲 / 高峰',...fields].map(s=>h('th',{key:s},s)))),
            h('tbody',null,[...new Set([...baseRates,...feed.book.entries].map(r=>r.id))].map(id=>{
              const r=referenceEntry(id,today,config);
              if(!r)return null;
              const name=id.replace(/^minimax-m/,'MiniMax M').replace(/^kimi-k/,'Kimi K').replace(/^deepseek-/,'DeepSeek ');
              return h('tr',{key:id},h('td',null,name),
                ...r.prices.map((n,i)=>h('td',{key:i},n==null?'未列价':r.peakPrices?n+' / '+r.peakPrices[i]:n)));
            })))),
          note('Kimi K3 系列按默认 5 分钟写入价估算。MiniMax 与 Kimi K2 系列未列单独写价，有写入的调用标为待定价。'),
          note('DeepSeek 采用北京时间峰谷价。同步的价格变动从本机发现当日起生效，之前的记录沿用当时价目。'),
          note('自动同步每 12 小时检查一次。仅提取公开价目，网页格式变化或网络异常时保留已知单价。')));
    }
    function Dashboard({data,t,askBalance}) {
      const today=todayKey();
      const [preferences,setConfig]=react.useState(readConfig);
      const [page,setPage]=react.useState('overview');
      const feed=useCatalog(page==='settings',data.refreshId);
      const config={...preferences,book:feed.book};
      const [provider,setProvider]=react.useState('all');
      const [model,setModel]=react.useState('*');
      const [period,setPeriod]=react.useState('7');
      const [from,setFrom]=react.useState(shift(today,-6));
      const [to,setTo]=react.useState(today);
      const [mode,setMode]=react.useState('source');
      const [month,setMonth]=react.useState(today.slice(0,7));
      const [metric,setMetric]=react.useState('tokens');
      const [day,setDay]=react.useState('');
      const rows=data.usage.activity;
      if (!Array.isArray(rows)) return note('当前服务仍是旧版，请重启 DSH 后再试。');
      const sources=sourcesOf(rows,config,feed.directory.models);
      const first=rows[0]?.date||today;
      const [start,end]=displayRange(period,from,to,today,first);
      const valid=start && end && start<=end && end<=today;
      const sourceMatches=r=>provider==='all'||provider==='p:'+r.provider||
        provider==='g:'+sources.find(s=>s.id===r.provider)?.group;
      const modelMatches=r=>model==='*'||model===r.model;
      const bySource=rows.filter(sourceMatches);
      const models=[...new Set(bySource.map(r=>r.model))].sort();
      const available=bySource.filter(modelMatches);
      const hourly=data.usage.hourly;
      const hours=period==='1' && hourly?.date===today && Array.isArray(hourly.rows) ?
        hourly.rows.filter(r=>sourceMatches(r)&&modelMatches(r)) : null;
      const selected=valid?available.filter(r=>r.date>=start && r.date<=end):[];
      const stats=total(selected,config);
      function save({sources,rates}) {
        const next={sources,rates};
        try { globalThis.localStorage.setItem(CONFIG_KEY,JSON.stringify(next)); }
        catch {return '无法写入本地存储。原设置未改变。';}
        setConfig(next);setProvider('all');setModel('*');
      }
      function choose(a,b) {
        if (a===b) { setMonth(a.slice(0,7)); setDay(a); setPage('calendar'); }
        else {setFrom(a);setTo(b);setPeriod('custom');}
      }
      const filters=stack('dsh-token-reflect-ui-flex',
        stack('dsh-token-reflect-ui-actions',
          select('来源或分组',provider,id=>{setProvider(id);setModel('*');},[
            ['all','全部来源'],...sources.map(s=>['p:'+s.id,s.label+' · '+(s.id||'未知')]),
            ...[...new Set(sources.map(s=>s.group))].map(g=>['g:'+g,'分组 · '+g])]),
          select('模型筛选',model,setModel,[['*','全部模型'],...models.map(m=>[m,m||'未知模型'])])),
        page==='overview'&&stack('dsh-token-reflect-ui-pills',...[
          ['1','今天'],['7','7 天'],['30','30 天'],['month','本月'],['all','全部'],['custom','自选']
        ].map(([v,label])=>button(label,()=>setPeriod(v),period===v))));
      return stack('dsh-token-reflect-ui-board',
        stack('dsh-token-reflect-ui-tabs',...[
          ['overview','用量总览'],['calendar','消耗日历'],['settings','来源与费率']
        ].map(([id,name])=>button(name,()=>setPage(id),page===id,{'aria-pressed':page===id}))),
        page!=='settings' && filters,
        page==='settings' ? h(Settings,{rows,sources,config,save,today,feed}) :
        page==='calendar' ? h(Calendar,{rows:available,config,sources,today,first,month,setMonth,metric,setMetric,day,setDay}) :
        stack('dsh-token-reflect-ui-overview',
          period==='custom' && stack('dsh-token-reflect-ui-actions',
            h('input',{type:'date',value:from,max:today,'aria-label':'开始日期',onChange:e=>setFrom(e.target.value)}),
            '至',h('input',{type:'date',value:to,max:today,'aria-label':'结束日期',onChange:e=>setTo(e.target.value)})),
          !valid ? note('请选择有效日期范围，结束日期不能晚于今天。') :
          stack('dsh-token-reflect-ui-content',
            h(Summary,{stats}),
            h(FeeBreakdown,{stats}),
            period==='1' && h(HourlyTrend,{key:[today,provider,model].join('|'),rows:hours,sources,
              expected:stats.tokens,current:new Date(Date.now()+28800000).getUTCHours()}),
            period==='1' ? h('details',{className:'dsh-token-reflect-ui-day-chart'},
              h('summary',null,'查看今日合计柱状图'),h(Trend,{rows:selected,sources,start,end,choose})) :
              h(Trend,{rows:selected,sources,start,end,choose}),
            stack('dsh-token-reflect-ui-flex',
              stack('dsh-token-reflect-ui-pills',button('来源明细',()=>setMode('source'),mode==='source'),
                button('模型明细',()=>setMode('model'),mode==='model')),
              note(start+' 至 '+end+' · 北京时间')),
            h(Table,{rows:selected,sources,config,mode}),
            note(countStr(stats.tokens)+' tokens · 只统计本机日志。费用按模型单价估算，实际扣款以平台账单为准。'),
            h('details',null,h('summary',null,'统计口径与去重'),
              note('全部历史已排除 '+countStr(data.usage.repeated||0)+' 条重复用量和 '+countStr(data.usage.zero||0)+' 条零用量记录。'),
              note('当前范围 '+countStr(stats.inferred)+' 次调用缺少响应中的来源，使用请求标识或列为未知。总输入含缓存读取和写入，推理已计入输出。')),
            data.balance ? h(Wallets,{balance:data.balance,t}) :
              stack('dsh-token-reflect-ui-flex',note('余额查询会联系 DeepSeek。未登录时仅在已配置官方 API Key 的情况下使用该密钥。'),
                button('查询 DeepSeek 余额',askBalance)))));
    }

    function UsagePanel({ t }) {
      const isOpen = useOpen();
      const [data, setData] = react.useState(null);
      const [error, setError] = react.useState(null);
      const [loading, setLoading] = react.useState(false);
      const [tick, setTick] = react.useState(0);
      const [includeBalance,setIncludeBalance]=react.useState(false);
      const [wallet,setWallet]=react.useState(null);
      react.useEffect(() => {
        if (!isOpen) {
          setTick(0);
          setIncludeBalance(false);setData(null);
          return;
        }
        setLoading(true);
        setError(null);
        return followUsage({
          fresh:tick>0,
          accept:setData,
          ready:()=>{setError(null);setLoading(false);},
          fail:e=>{setError(String(e.message || e));setLoading(false);},
        });
      }, [isOpen,tick]);

      // Wallets have their own lifetime. Polling usage never queries an account.
      react.useEffect(() => {
        setWallet(null);
        if (!isOpen || !includeBalance) return;
        const request = new AbortController();
        const {signal} = request;
        fetchWallet(signal)
          .then(result=>{if(!signal.aborted)setWallet(result);})
          .catch(()=>{if(!signal.aborted)setWallet({ok:false,reason:'unavailable'});});
        return ()=>request.abort();
      }, [isOpen,tick,includeBalance]);
      const view = data && {...data,refreshId:tick,balance:wallet || data.balance};
      const body = stack('dsh-token-reflect-ui-root',
        error && h('div',{className:'dsh-token-reflect-error',role:'alert'},t("error")+' · '+error),
        view ? h(Dashboard,{data:view,t,askBalance:()=>setIncludeBalance(true)}) : stack('dsh-token-reflect-ui-content',wallet && h(Wallets,{balance:wallet,t}),!error && note('正在建立本机用量索引…')));
      const footer = stack('dsh-token-reflect-foot',
        h('span',{className:'dsh-token-reflect-meta'},data ? (error?'更新暂停 · ':loading?'核对中 · ':'自动更新 · ') + fmtTime(data.generatedAt) : loading?t('loading'):''),
        stack('dsh-token-reflect-foot-actions',
          h('a',{className:'dsh-token-reflect-btn dsh-token-reflect-btn-ghost',href:TOP_UP_URL,target:'_blank',rel:'noopener noreferrer'},
            h(IconTopUp,{size:13}),t('topup')),
          h('button',{type:'button',className:'dsh-token-reflect-btn',disabled:loading,onClick:()=>setTick(x=>x+1)},
            h(IconRefresh,{size:13}),t('refresh'))));
      return h(primitives.Modal, {
        open: isOpen, onClose: closePanel, title: t('panel.title'),
        closeLabel: t('panel.close'), className: 'dsh-token-reflect-modal', contentClassName: 'dsh-token-reflect-content',
        children: body, footer,
      });
    }

    // ---------- locale ----------
    const NS = "dshTokenReflect";
    const zh = {
      "todayShort": "今天",
      "accountBalance": "DeepSeek 账号余额",
      "keyBalance": "API 余额",
      "paid": "充值",
      "bonus": "赠送",
      "signedOut": "登录 DeepSeek 账号或配置 API Key 后可查看余额。",
      "balanceUnavailable": "余额暂时无法获取，本地统计仍可用。",
      "unavailable": "不可用",
      "input": "总输入",
      "output": "输出",
      "cacheRead": "缓存读取",
      "cacheWrite": "缓存写入",
      "hit": "命中率",
      "avg": "日均",
      "updated": "更新于",
      "trigger.label": "TokenReflect",
      "panel.title": "TokenReflect · 用量与费用",
      "panel.close": "关闭",
      "today": "今日用量",
      "days7": "近 7 天",
      "topup": "充值",
      "refresh": "刷新",
      "loading": "加载中…",
      "error": "加载失败",
      "noData": "暂无数据",
    };
    const en = {
      "todayShort": "Today",
      "accountBalance": "DeepSeek account balance",
      "keyBalance": "API balance",
      "paid": "Paid",
      "bonus": "Bonus",
      "signedOut": "Sign in or configure an API key to see your balance.",
      "balanceUnavailable": "Balance unavailable. Local usage is shown below.",
      "unavailable": "Unavailable",
      "input": "Input",
      "output": "Output",
      "cacheRead": "Cache read",
      "cacheWrite": "Cache write",
      "hit": "Hit rate",
      "avg": "Daily average",
      "updated": "Updated",
      "trigger.label": "TokenReflect",
      "panel.title": "TokenReflect",
      "panel.close": "Close",
      "today": "Today",
      "days7": "Last 7 days",
      "topup": "Top up",
      "refresh": "Refresh",
      "loading": "Loading…",
      "error": "Load failed",
      "noData": "No data",
    };

    // ---------- plugin body ----------
    const inject = ["slots", "locale"];

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), "dsh-token-reflect: dictionaries");
      ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({
        name: "sidebar.footer.action",
        id: "dsh-token-reflect",
        order: 95,
        locale: NS,
      }, UsageTrigger));
      ctx.slots.inject("shell.overlay", () => ctx.slots.register({
        name: "shell.overlay",
        id: "dsh-token-reflect-panel",
        locale: NS,
      }, UsagePanel));
    }

    exports.UsageTrigger = UsageTrigger;
    exports.UsagePanel = UsagePanel;
    exports.usage = {catalogId,detectedModels,mergeBook,referenceEntry,freeSharedConfig,hourlyBins,officialRate,priceTable,charge,total,heatMetric,heatLevel,daysOf,displayRange,costStr,sourcesOf,summarizeBy};
    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});
