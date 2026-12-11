// Currencies, amounts in minor units, and live prices.
import { esc } from "./util.js";

export const CURRENCIES = [
  { code: "USD", name: "US dollar", dec: 2, glyph: "$", color: "#2fb344", min: 1, fee: 0 },
  { code: "BTC", name: "Bitcoin", dec: 8, glyph: "₿", color: "#f7931a", id: "bitcoin", min: 0.0001, fee: 0.00002, addr: /^(bc1[a-z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/ },
  { code: "ETH", name: "Ethereum", dec: 8, glyph: "Ξ", color: "#627eea", id: "ethereum", min: 0.001, fee: 0.0004, addr: /^0x[a-fA-F0-9]{40}$/ },
  { code: "SOL", name: "Solana", dec: 8, glyph: "◎", color: "#8a4cf0", id: "solana", min: 0.01, fee: 0.0005, addr: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/ },
  { code: "LTC", name: "Litecoin", dec: 8, glyph: "Ł", color: "#345d9d", id: "litecoin", min: 0.01, fee: 0.001, addr: /^(ltc1[a-z0-9]{25,62}|[LM3][a-km-zA-HJ-NP-Z1-9]{26,33})$/ },
  { code: "DOGE", name: "Dogecoin", dec: 8, glyph: "Ð", color: "#c2a633", id: "dogecoin", min: 5, fee: 2, addr: /^D[5-9A-HJ-NP-U][1-9A-HJ-NP-Za-km-z]{32}$/ },
  { code: "USDT", name: "Tether (ERC-20)", dec: 2, glyph: "₮", color: "#26a17b", id: "tether", min: 5, fee: 1, addr: /^0x[a-fA-F0-9]{40}$/ },
];
export const cur = (code) => CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];

/** Amounts are kept as whole minor units (cents, satoshi-sized steps) so sums never drift. */
export const toMinor = (code, v) => Math.round(Number(v) * 10 ** cur(code).dec);
export const fromMinor = (code, m) => m / 10 ** cur(code).dec;

/** How many decimals to show for an amount of this currency. */
export function shownDec(code, v) {
  const c = cur(code);
  if (c.dec <= 2) return 2;
  const a = Math.abs(v);
  if (a === 0) return 2;
  if (a >= 1000) return 2;
  if (a >= 1) return 4;
  return c.dec;
}
export function fmtAmt(code, minor, { sign = false } = {}) {
  const v = fromMinor(code, minor);
  const d = shownDec(code, v);
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const pre = v < 0 ? "−" : sign && v > 0 ? "+" : "";
  return code === "USD" ? `${pre}$${s}` : `${pre}${s}`;
}
/** The plain number to put in an input. */
export const inputAmt = (code, minor) => {
  const v = fromMinor(code, minor);
  return v.toFixed(shownDec(code, v)).replace(/(\.\d*?[1-9])0+$|\.0+$/, "$1");
};

export const coinIcon = (code, cls = "") => {
  const c = cur(code);
  return `<span class="coin ${cls}" style="background:${c.color}" title="${esc(c.name)}" aria-hidden="true">${c.glyph}</span>`;
};

/* ---------- prices ---------- */

// Used only while live prices can't be reached. Shown as an estimate, never as live.
const ESTIMATE = { USD: 1, BTC: 95000, ETH: 3400, SOL: 180, LTC: 95, DOGE: 0.18, USDT: 1 };

export const prices = {
  usd: { ...ESTIMATE },
  source: "estimate",
  updated: 0,
};
const listeners = new Set();
export const onPrices = (fn) => (listeners.add(fn), () => listeners.delete(fn));

export const usdOf = (code, minor) => fromMinor(code, minor) * (prices.usd[code] ?? 0);
export const minorFromUsd = (code, usd) => toMinor(code, usd / (prices.usd[code] || 1));

async function getJson(url, ms = 7000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

/** CoinGecko first, then Coinbase, then the estimate. Only today's price is used: to convert amounts. */
export async function refreshPrices() {
  const ids = CURRENCIES.filter((c) => c.id).map((c) => c.id).join(",");
  try {
    const rows = await getJson(`https://api.coingecko.com/api/v3/simple/price?vs_currencies=usd&ids=${ids}`);
    let got = 0;
    for (const c of CURRENCIES) {
      const v = rows?.[c.id]?.usd;
      if (c.id && v > 0) (prices.usd[c.code] = v), got++;
    }
    if (!got) throw new Error("empty");
    prices.source = "live";
  } catch {
    try {
      const j = await getJson("https://api.coinbase.com/v2/exchange-rates?currency=USD");
      const rates = j?.data?.rates || {};
      for (const c of CURRENCIES) {
        const r = Number(rates[c.code]);
        if (c.id && r > 0) prices.usd[c.code] = 1 / r;
      }
      prices.source = "live";
    } catch {
      prices.source = prices.updated ? prices.source : "estimate";
    }
  }
  prices.usd.USD = 1;
  prices.updated = Date.now();
  listeners.forEach((fn) => fn(prices));
}

let timer = 0;
export function startPrices() {
  refreshPrices();
  clearInterval(timer);
  timer = setInterval(() => {
    if (document.visibilityState === "visible") refreshPrices();
  }, 60000);
}
