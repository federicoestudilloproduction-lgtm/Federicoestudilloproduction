// The site's saved state. It lives in this browser only (see README: a real
// deployment keeps accounts, balances and seeds on a server).
import { CURRENCIES } from "./currency.js";

export const KEY = "flexxo-casino-v1";

const fresh = () => ({
  v: 1,
  user: null,
  account: null, // kept after sign-out so the same person can sign back in
  currency: "USD",
  balances: Object.fromEntries(CURRENCIES.map((c) => [c.code, 0])),
  txs: [],
  bets: [],
  fair: null,
  favorites: [],
  recent: [],
  prefs: { motion: true, sound: true, fiat: false, hotkeys: false },
  limits: { depositDaily: 0, lossDaily: 0, reminderMin: 0, coolOffUntil: 0 },
  rewards: { lastDaily: 0, rakebackPaidUsd: 0, claimed: {} },
  open: null, // a round still in play: refunded if the page is closed mid-round
  sessionStart: Date.now(),
});

let mem = null;
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw);
    const base = fresh();
    // Keep what was saved, and fill in anything a newer version added.
    return {
      ...base,
      ...s,
      balances: { ...base.balances, ...(s.balances || {}) },
      prefs: { ...base.prefs, ...(s.prefs || {}) },
      limits: { ...base.limits, ...(s.limits || {}) },
      rewards: { ...base.rewards, ...(s.rewards || {}), claimed: { ...(s.rewards?.claimed || {}) } },
      sessionStart: Date.now(),
    };
  } catch {
    return fresh();
  }
}

export const state = load();
mem = state;

let saving = 0;
function save() {
  clearTimeout(saving);
  saving = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(mem));
    } catch {
      /* private mode or storage full: the session still works in memory */
    }
  }, 60);
}

const subs = new Set();
let queued = false;
export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}
/** Changes the state, saves it and tells every listener once per frame. */
export function update(fn) {
  fn(state);
  save();
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    subs.forEach((s) => s(state));
  });
}

export function resetAll() {
  const f = fresh();
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, f);
  try {
    localStorage.removeItem(KEY);
  } catch {}
  subs.forEach((s) => s(state));
}

/** Writes immediately, used before the page closes. */
export function flush() {
  clearTimeout(saving);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {}
}
