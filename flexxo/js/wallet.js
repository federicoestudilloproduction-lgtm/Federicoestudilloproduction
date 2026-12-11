// Money: balances, bets, deposits, withdrawals, limits and rewards.
//
// PAYMENTS. This build runs in demo mode: deposits add play money and
// withdrawals go nowhere. Taking real money needs a licence, a server that owns
// the balances and seeds, and a gambling-approved payment provider. The
// `provider` object below is the one place a real integration would plug in.
import { state, update } from "./store.js";
import { cur, fromMinor, toMinor, usdOf, minorFromUsd, prices, fmtAmt } from "./currency.js";
import { takeNonce, floatsFor, NEEDS } from "./fair.js";
import { uid, fmtUsd } from "./util.js";

export const provider = {
  name: "demo",
  live: false,
  async deposit(code, minor) {
    return { ok: true, ref: "demo-" + uid() };
  },
  async withdraw(code, minor, address) {
    return { ok: true, ref: "demo-" + uid() };
  },
};

let askSignIn = () => {};
export const onNeedAccount = (fn) => (askSignIn = fn);

export const DAY = 86400000;
const today0 = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/* ---------- reading ---------- */
export const balance = (code = state.currency) => state.balances[code] || 0;
export const totalUsd = () => Object.keys(state.balances).reduce((a, k) => a + usdOf(k, state.balances[k]), 0);

/** How an amount is written on screen: in its own currency, or in dollars when the visitor asked for that. */
export function show(code, minor, opts = {}) {
  if (state.prefs.fiat && code !== "USD") return fmtUsd(usdOf(code, minor), opts);
  return fmtAmt(code, minor, opts);
}

export function totals() {
  let wagered = 0, profit = 0, wins = 0, best = 0;
  for (const b of state.bets) {
    wagered += b.usd;
    profit += b.pUsd;
    if (b.payout > b.amt) wins++;
    best = Math.max(best, b.mult);
  }
  return { wagered, profit, wins, count: state.bets.length, best };
}

export function todayNumbers() {
  const t0 = today0();
  let loss = 0, deposits = 0;
  for (const b of state.bets) if (b.at >= t0) loss -= b.pUsd;
  for (const t of state.txs) if (t.at >= t0 && t.type === "deposit") deposits += t.usd;
  return { loss: Math.max(0, loss), net: -loss, deposits };
}

/* ---------- club levels and rewards ---------- */
export const TIERS = [
  { name: "Bronze", min: 0, rake: 5, daily: 1, color: "#c98a54" },
  { name: "Silver", min: 1000, rake: 7.5, daily: 2, color: "#c9ced6" },
  { name: "Gold", min: 10000, rake: 10, daily: 5, color: "#f2c94c" },
  { name: "Platinum", min: 50000, rake: 12.5, daily: 10, color: "#8fe3f2" },
  { name: "Diamond", min: 250000, rake: 15, daily: 25, color: "#47ea5b" },
];
export function tierOf(wagered = totals().wagered) {
  let i = 0;
  TIERS.forEach((t, k) => wagered >= t.min && (i = k));
  const next = TIERS[i + 1];
  const p = next ? (wagered - TIERS[i].min) / (next.min - TIERS[i].min) : 1;
  return { tier: TIERS[i], index: i, next, progress: Math.max(0, Math.min(1, p)) };
}
/** Rakeback: a share of the 1% house edge on everything you've bet, paid back on request. */
export function rakebackDue() {
  const { tier } = tierOf();
  const earned = totals().wagered * 0.01 * (tier.rake / 100);
  return Math.max(0, earned - (state.rewards.rakebackPaidUsd || 0));
}
export const dailyReadyIn = () => Math.max(0, (state.rewards.lastDaily || 0) + DAY - Date.now());

/** This week's challenges, worked out from your own bets. */
export function challenges() {
  const d = new Date();
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
  const week = state.bets.filter((b) => b.at >= monday);
  const key = (id) => `${id}-${monday}`;
  const list = [
    { id: "ten-wins", title: "Win 10 bets", text: "Any game counts. Bets of $0.10 or more.", goal: 10, have: week.filter((b) => b.payout > b.amt && b.usd >= 0.1).length, prize: 5 },
    { id: "big-hit", title: "Land a 10× win", text: "Win at 10× or more on any game, with a bet of $0.10 or more.", goal: 1, have: week.some((b) => b.mult >= 10 && b.payout > b.amt && b.usd >= 0.1) ? 1 : 0, prize: 10 },
    { id: "explorer", title: "Play four different games", text: "One bet of $0.10 or more on each.", goal: 4, have: new Set(week.filter((b) => b.usd >= 0.1).map((b) => b.game)).size, prize: 3 },
  ];
  return list.map((c) => ({ ...c, key: key(c.id), done: c.have >= c.goal, claimed: !!state.rewards.claimed[key(c.id)] }));
}

/** Pays a reward in dollars, into the currency you have selected. */
function payReward(usd, label) {
  const code = state.currency;
  const minor = minorFromUsd(code, usd);
  update((s) => {
    s.balances[code] += minor;
    s.txs.unshift({ id: uid(), type: "reward", label, cur: code, amt: minor, usd, status: "done", at: Date.now() });
  });
  return { code, minor };
}
export function claimDaily() {
  if (dailyReadyIn() > 0) return null;
  const { tier } = tierOf();
  update((s) => (s.rewards.lastDaily = Date.now()));
  return payReward(tier.daily, "Daily reward");
}
export function claimRakeback() {
  const due = rakebackDue();
  if (due < 0.01) return null;
  update((s) => (s.rewards.rakebackPaidUsd = (s.rewards.rakebackPaidUsd || 0) + due));
  return payReward(due, "Rakeback");
}
/** A one-time bonus for reaching each Club level above Bronze: five days of that level's daily reward. */
export const tierBonus = (i) => TIERS[i].daily * 5;
export const tierBonusClaimed = (i) => !!state.rewards.claimed[`tier-${TIERS[i].name}`];
export function claimTierBonus(i) {
  if (i < 1 || i > tierOf().index || tierBonusClaimed(i)) return null;
  update((s) => (s.rewards.claimed[`tier-${TIERS[i].name}`] = Date.now()));
  return payReward(tierBonus(i), `${TIERS[i].name} level-up bonus`);
}
export function claimChallenge(c) {
  if (!c.done || c.claimed) return null;
  update((s) => (s.rewards.claimed[c.key] = Date.now()));
  return payReward(c.prize, c.title);
}

/* ---------- betting ---------- */

/** Says why a bet can't be placed, or null if it can. */
export function betBlock(code, minor) {
  if (!state.user) return "account";
  if (state.limits.coolOffUntil > Date.now()) return "You're on a break from playing. You can play again when it ends.";
  const lim = state.limits.lossDaily;
  if (lim > 0 && todayNumbers().loss >= lim) return `You've reached today's loss limit of ${fmtUsd(lim)}. It resets at midnight.`;
  if (!(minor >= 0) || !Number.isFinite(minor)) return "Enter a bet amount.";
  if (minor > balance(code)) return "That's more than your balance. Lower the bet or add funds.";
  if (state.open) return "Finish the round in play first.";
  return null;
}

/** Takes the stake, the next nonce and the numbers for one bet. */
export async function startBet(game, code, minor, params = {}) {
  const block = betBlock(code, minor);
  if (block === "account") {
    askSignIn();
    throw new Error("account");
  }
  if (block) throw new Error(block);
  const seat = takeNonce();
  const id = uid();
  const usd = usdOf(code, minor);
  update((s) => {
    s.balances[code] -= minor;
    s.open = { id, game, cur: code, amt: minor, at: Date.now() };
  });
  try {
    const floats = await floatsFor(seat.server, seat.client, seat.nonce, NEEDS[game]);
    return { id, game, cur: code, amt: minor, usd, params, floats, seat: { hash: seat.hash, client: seat.client, nonce: seat.nonce } };
  } catch (e) {
    refundOpen();
    throw new Error("This browser can't compute results here. Open the site over https.");
  }
}

/** Pays out a finished bet and records it. */
export function settleBet(t, mult, detail = {}) {
  const payout = Math.floor(t.amt * Math.max(0, mult));
  const rate = t.amt ? t.usd / t.amt : prices.usd[t.cur] / 10 ** cur(t.cur).dec;
  const bet = {
    id: t.id,
    game: t.game,
    cur: t.cur,
    amt: t.amt,
    mult: payout > 0 ? mult : 0,
    payout,
    usd: t.usd,
    pUsd: (payout - t.amt) * rate,
    at: Date.now(),
    seat: t.seat,
    params: t.params,
    detail,
  };
  update((s) => {
    s.balances[t.cur] += payout;
    s.bets.unshift(bet);
    if (s.bets.length > 500) s.bets.length = 500;
    s.recent = [t.game, ...s.recent.filter((g) => g !== t.game)].slice(0, 12);
    s.open = null;
  });
  return bet;
}

/** Gives back a stake whose round never finished, such as when the page was closed mid-round. */
export function refundOpen() {
  const o = state.open;
  if (!o) return null;
  update((s) => {
    s.balances[o.cur] += o.amt;
    s.txs.unshift({ id: uid(), type: "refund", label: "Round not finished", cur: o.cur, amt: o.amt, usd: usdOf(o.cur, o.amt), status: "done", at: Date.now() });
    s.open = null;
  });
  return o;
}

/* ---------- deposits and withdrawals ---------- */
export function depositRoom() {
  const lim = state.limits.depositDaily;
  return lim > 0 ? Math.max(0, lim - todayNumbers().deposits) : Infinity;
}

export async function deposit(code, minor, method) {
  if (!state.user) {
    askSignIn();
    throw new Error("account");
  }
  if (!(minor > 0)) throw new Error("Enter an amount.");
  const usd = usdOf(code, minor);
  if (usd > depositRoom()) throw new Error(`That's over your daily deposit limit. You can add ${fmtUsd(depositRoom())} more today.`);
  const r = await provider.deposit(code, minor, method);
  if (!r.ok) throw new Error("The deposit didn't go through. Nothing was charged.");
  update((s) => {
    s.balances[code] += minor;
    s.txs.unshift({ id: uid(), type: "deposit", label: method, cur: code, amt: minor, usd, status: "done", at: Date.now(), ref: r.ref });
  });
}

export const withdrawFee = (code) => toMinor(code, cur(code).fee);

export async function withdraw(code, minor, address) {
  const c = cur(code);
  if (!state.user) {
    askSignIn();
    throw new Error("account");
  }
  if (!(minor > 0)) throw new Error("Enter an amount.");
  if (minor < toMinor(code, c.min)) throw new Error(`The smallest withdrawal is ${c.min} ${code}.`);
  if (minor > balance(code)) throw new Error("That's more than your balance.");
  if (minor <= withdrawFee(code)) throw new Error("The amount has to be more than the network fee.");
  if (code !== "USD" && !c.addr.test(address.trim())) throw new Error(`That doesn't look like a ${c.name} address. Check it and try again.`);
  const r = await provider.withdraw(code, minor, address);
  if (!r.ok) throw new Error("The withdrawal didn't go through. Your balance wasn't changed.");
  const id = uid();
  update((s) => {
    s.balances[code] -= minor;
    s.txs.unshift({ id, type: "withdraw", label: code === "USD" ? "To your bank" : "To " + address.trim().slice(0, 6) + "…" + address.trim().slice(-4), cur: code, amt: minor, fee: withdrawFee(code), usd: usdOf(code, minor), status: "pending", at: Date.now(), ref: r.ref });
  });
  setTimeout(() => settlePending(), 4200);
  return id;
}

/** Demo withdrawals complete a few seconds after they're sent. */
export function settlePending() {
  const due = state.txs.some((t) => t.status === "pending" && Date.now() - t.at > 4000);
  if (!due) return;
  update((s) => {
    for (const t of s.txs) if (t.status === "pending" && Date.now() - t.at > 4000) t.status = "done";
  });
}

/** The amount the bet input should start from: about a dollar, in the selected currency. */
export const defaultBet = (code) => (code === "USD" || code === "USDT" ? toMinor(code, 1) : minorFromUsd(code, 1));
export { fromMinor, toMinor };
