// Your account: profile, wallet, bet history, preferences and safer play.
import { state, update, subscribe, resetAll } from "../store.js";
import { $, esc, icon, fmtUsd, fmtMult, timeAgo, clock } from "../util.js";
import { CURRENCIES, coinIcon, fmtAmt, usdOf, prices, onPrices } from "../currency.js";
import { balance, totalUsd, show, totals, tierOf, todayNumbers, DAY } from "../wallet.js";
import { GAMES, game, art } from "../games/registry.js";
import { setDraft } from "../fair.js";
import { betTable } from "./lobby.js";
import { badge } from "./club.js";
import { openWallet } from "../walletui.js";
import { toast, openModal, closeModal } from "../ui.js";

const SECTIONS = [
  ["profile", "Profile", "user"],
  ["wallet", "Wallet", "wallet"],
  ["bets", "Bet history", "list"],
  ["preferences", "Preferences", "sliders"],
  ["safer-play", "Safer play", "buoy"],
];

export function render(el, { tab }) {
  if (!state.user) {
    el.innerHTML = `<div class="page"><div class="empty" style="max-width:560px">
      <b>Create an account to see your ${esc(SECTIONS.find((s) => s[0] === tab)?.[1].toLowerCase() || "profile")}.</b>
      <span>Your wallet, bets, preferences and limits live here. It takes one step and needs no email.</span>
      <div class="hero-acts"><button class="btn go" type="button" data-action="signup">Create account</button><button class="btn" type="button" data-action="signin">Sign in</button></div></div></div>`;
    // Once you sign in, the router draws this page again with your data.
    return subscribe(() => state.user && dispatchEvent(new HashChangeEvent("hashchange")));
  }
  el.innerHTML = `<div class="page"><div class="prof">
      <nav class="prof-nav" aria-label="Account">${SECTIONS.map(([k, l, ic]) => `<a href="#${k}" ${k === tab ? 'aria-current="page"' : ""}>${icon(ic)}${l}</a>`).join("")}</nav>
      <div class="prof-body" id="body"></div>
    </div></div>`;
  const body = $("#body", el);
  return { profile, wallet, bets, preferences, "safer-play": safer }[tab](body);
}

/* ---------- profile ---------- */
function profile(body) {
  const draw = () => {
    const t = totals();
    const { tier } = tierOf();
    const days = Math.max(1, Math.round((Date.now() - (state.user.since || Date.now())) / DAY));
    body.innerHTML = `
      <div class="who"><span class="avatar lg">${esc(state.user.name[0].toUpperCase())}</span>
        <div><h1>${esc(state.user.name)}</h1><p class="muted">Member for ${days} day${days === 1 ? "" : "s"}</p></div>
        <a class="tier-chip" href="#club" style="--tier:${tier.color}">${badge(tier, 28)}<span>${tier.name}</span></a></div>
      <div class="stats">
        <div class="stat"><span>Total bet</span><b class="num">${fmtUsd(t.wagered)}</b></div>
        <div class="stat"><span>Profit</span><b class="num ${t.profit > 0 ? "up" : t.profit < 0 ? "dn" : ""}">${fmtUsd(t.profit, { sign: true })}</b></div>
        <div class="stat"><span>Bets</span><b class="num">${t.count.toLocaleString("en-US")}</b></div>
        <div class="stat"><span>Best multiplier</span><b class="num">${t.best ? fmtMult(t.best) : "—"}</b></div>
      </div>
      <section class="sec" aria-labelledby="gpH"><div class="sec-head"><div><h2 id="gpH">Your games</h2><p>How many bets you've placed on each game, with your result on it.</p></div></div>
        <div id="gbars"></div></section>`;
    // One series, so one colour: bar length is the number of bets; the result is written out.
    const rows = GAMES.map((g) => {
      const mine = state.bets.filter((b) => b.game === g.id);
      return { g, n: mine.length, p: mine.reduce((a, b) => a + b.pUsd, 0) };
    })
      .filter((r) => r.n)
      .sort((a, b) => b.n - a.n);
    const max = Math.max(1, ...rows.map((r) => r.n));
    $("#gbars", body).innerHTML = rows.length
      ? `<div class="gbars" role="table" aria-label="Bets by game"><div class="gbar head" role="row"><span role="columnheader">Game</span><span role="columnheader">Bets</span><span role="columnheader" class="r">Result</span></div>${rows
          .map((r) => `<a class="gbar" role="row" href="#${r.g.id}" title="${r.g.name}: ${r.n} bet${r.n === 1 ? "" : "s"}, ${fmtUsd(r.p, { sign: true })}">
            <span role="cell" class="gname"><i>${art(r.g.id)}</i>${r.g.name}</span>
            <span role="cell" class="gtrack"><span class="gfill" style="--p:${r.n / max}"></span><b class="num">${r.n}</b></span>
            <span role="cell" class="r num ${r.p > 0 ? "up" : r.p < 0 ? "dn" : ""}">${fmtUsd(r.p, { sign: true })}</span></a>`)
          .join("")}</div>`
      : `<div class="empty"><b>No bets yet.</b><span>Your games show up here once you've played.</span><a class="btn go" href="#lobby">Browse games</a></div>`;
  };
  draw();
  let n = state.bets.length;
  return subscribe(() => state.user && state.bets.length !== n && ((n = state.bets.length), draw()));
}

/* ---------- wallet ---------- */
function wallet(body) {
  const draw = () => {
    const live = prices.source === "live";
    body.innerHTML = `
      <div class="wallet-top"><div class="wallet-total"><span class="muted">Total balance</span><span class="num">${fmtUsd(totalUsd())}</span></div>
        <div class="wallet-acts"><button class="btn go lg" type="button" data-action="deposit">${icon("arrow-down", "sm")}Deposit</button><button class="btn lg" type="button" data-action="withdraw">${icon("arrow-up", "sm")}Withdraw</button></div></div>
      <div class="coins" role="table" aria-label="Your currencies">
        <div class="coinrow head" role="row"><span role="columnheader">Currency</span><span role="columnheader" class="r">Balance</span><span role="columnheader" class="r hide-n">In dollars</span><span role="columnheader" class="r hide-n">Price</span><span role="columnheader"></span></div>
        ${CURRENCIES.map((c) => {
          const b = balance(c.code);
          return `<div class="coinrow" role="row" aria-current="${state.currency === c.code}">
            <span role="cell" class="nm">${coinIcon(c.code, "lg")}<span><b>${c.code}</b><small>${esc(c.name)}</small></span></span>
            <span role="cell" class="r num">${fmtAmt(c.code, b)}</span>
            <span role="cell" class="r muted hide-n">${fmtUsd(usdOf(c.code, b))}</span>
            <span role="cell" class="r muted hide-n">${c.code === "USD" ? "—" : fmtUsd(prices.usd[c.code])}</span>
            <span role="cell" class="acts">${state.currency === c.code ? `<span class="status done">Playing</span>` : `<button class="btn sm ghost" type="button" data-use="${c.code}">Play with</button>`}
              <button class="iconbtn sm" type="button" data-dep="${c.code}" aria-label="Deposit ${c.code}">${icon("arrow-down")}</button><button class="iconbtn sm" type="button" data-wd="${c.code}" aria-label="Withdraw ${c.code}">${icon("arrow-up")}</button></span>
          </div>`;
        }).join("")}
      </div>
      <p class="prices-note"><span class="dot ${live ? "live" : "off"}"></span>${live ? `Prices updated at ${clock(prices.updated)}` : "Prices are estimates while live prices can't be reached"}</p>
      <section class="sec" aria-labelledby="txH"><div class="sec-head"><div><h2 id="txH">Transactions</h2><p>Deposits, withdrawals, rewards and refunds.</p></div></div><div id="txs"></div></section>`;
    const txs = state.txs.slice(0, 30);
    const kind = { deposit: "Deposit", withdraw: "Withdrawal", reward: "Reward", refund: "Refund" };
    $("#txs", body).innerHTML = txs.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Type</th><th>Details</th><th>When</th><th>Status</th><th class="r">Amount</th></tr></thead><tbody>${txs
          .map((t) => `<tr><td>${kind[t.type] || esc(t.type)}</td><td class="muted">${esc(t.label || "")}</td><td class="muted">${timeAgo(t.at)}</td>
            <td><span class="status ${t.status}">${t.status === "pending" ? "Processing" : t.status === "done" ? "Complete" : "Failed"}</span></td>
            <td class="r"><span class="amt num ${t.type === "withdraw" ? "" : "up"}">${t.type === "withdraw" ? "−" : "+"}${fmtAmt(t.cur, t.amt)} ${coinIcon(t.cur)}</span></td></tr>`)
          .join("")}</tbody></table></div>`
      : `<div class="empty"><b>No transactions yet.</b><span>Add funds to start playing.</span><button class="btn go" type="button" data-action="deposit">Deposit</button></div>`;
  };
  body.addEventListener("click", (e) => {
    const u = e.target.closest("[data-use]"), d = e.target.closest("[data-dep]"), w = e.target.closest("[data-wd]");
    if (u) {
      update((s) => (s.currency = u.dataset.use));
      toast(`Playing with ${u.dataset.use}`, "Bets now use this balance.");
    }
    if (d) openWallet("deposit", d.dataset.dep);
    if (w) openWallet("withdraw", w.dataset.wd);
  });
  draw();
  let sig = "";
  const stopP = onPrices(draw);
  const stop = subscribe(() => {
    const now = JSON.stringify([state.balances, state.currency, state.txs.length, state.txs[0]?.status]);
    if (state.user && now !== sig) (sig = now), draw();
  });
  return () => (stop(), stopP());
}

/* ---------- bets ---------- */
function bets(body) {
  let filter = "all";
  const draw = () => {
    const rows = state.bets.filter((b) => filter === "all" || b.game === filter).slice(0, 100);
    body.innerHTML = `<div class="sec-head"><div><h1 style="font-size:30px">Bet history</h1><p>Your last ${Math.min(500, state.bets.length)} bets. Open any bet to see its seeds and check it.</p></div>
        <div class="select" style="min-width:200px"><select class="input" id="bf" aria-label="Show bets from">${[["all", "All games"], ...GAMES.map((g) => [g.id, g.name])].map(([v, l]) => `<option value="${v}"${v === filter ? " selected" : ""}>${l}</option>`).join("")}</select></div></div>
      <div id="bt">${rows.length ? betTable(rows, { fairLinks: true }) : `<div class="empty"><b>${filter === "all" ? "No bets yet." : `No ${esc(game(filter).name)} bets yet.`}</b><span>Bets show up here as soon as they settle.</span><a class="btn go" href="#lobby">Browse games</a></div>`}</div>`;
    $("#bf", body).addEventListener("change", (e) => ((filter = e.target.value), draw()));
  };
  body.addEventListener("click", (e) => {
    const b = e.target.closest("[data-bet]");
    if (b) details(state.bets.find((x) => x.id === b.dataset.bet));
  });
  draw();
  let n = state.bets.length;
  return subscribe(() => state.user && state.bets.length !== n && ((n = state.bets.length), draw()));
}

function details(b) {
  if (!b) return;
  const g = game(b.game);
  const prev = (state.fair?.previous || []).find((p) => p.hash === b.seat.hash);
  const params = Object.entries(b.params || {}).filter(([, v]) => v !== null && v !== undefined);
  openModal({
    title: `${g.name} bet`,
    body: `<div class="sum">
        <div><span>Placed</span><b>${new Date(b.at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</b></div>
        <div><span>Bet</span><b>${fmtAmt(b.cur, b.amt)} ${b.cur}</b></div>
        <div><span>Multiplier</span><b>${fmtMult(b.mult)}</b></div>
        <div><span>Payout</span><b class="${b.payout > b.amt ? "up" : ""}">${fmtAmt(b.cur, b.payout)} ${b.cur}</b></div>
        ${params.map(([k, v]) => `<div><span>${esc(k[0].toUpperCase() + k.slice(1))}</span><b>${esc(String(v))}</b></div>`).join("")}
      </div>
      <div class="field"><span class="lbl">Server seed hash</span><span class="mono">${esc(b.seat.hash)}</span></div>
      <div class="row2"><div class="field"><span class="lbl">Your seed</span><span class="mono">${esc(b.seat.client)}</span></div><div class="field"><span class="lbl">Nonce</span><span class="mono">${b.seat.nonce}</span></div></div>
      ${prev ? `<div class="note">${icon("check")}<span>The server seed for this bet has been revealed, so you can check it.</span></div>` : `<div class="note warn">${icon("info")}<span>This bet used your current server seed. Rotate seeds on the Fairness page to reveal it, then check this bet.</span></div>`}
      <div class="hero-acts"><button class="btn go" type="button" id="toFair">${icon("shield")}${prev ? "Check this bet" : "Go to Fairness"}</button></div>`,
    mount(m) {
      m.querySelector("#toFair").addEventListener("click", () => {
        setDraft({ game: b.game, server: prev?.server || "", client: b.seat.client, nonce: b.seat.nonce, params: Object.fromEntries(params.map(([k, v]) => [k, String(v)])) });
        closeModal();
        location.hash = "fairness";
      });
    },
  });
}

/* ---------- preferences ---------- */
function preferences(body) {
  const sw = (k, title, text) => `<div class="setrow"><div class="txt"><b id="pl-${k}">${title}</b><span>${text}</span></div>
    <label class="switch"><input type="checkbox" data-pref="${k}" ${state.prefs[k] ? "checked" : ""} aria-labelledby="pl-${k}"><span class="track"></span></label></div>`;
  body.innerHTML = `<h1 style="font-size:30px">Preferences</h1>
    <div class="rows">
      ${sw("motion", "Animations", "Dealing, spinning and other movement. Turned off automatically if your device asks for less motion.")}
      ${sw("sound", "Sound", "Short tones for bets, wins and losses.")}
      ${sw("fiat", "Show amounts in dollars", "Crypto amounts are shown as their dollar value. Bets still use your crypto balance.")}
      ${sw("hotkeys", "Keyboard shortcuts", "Space places a bet. In Twenty-One, H hits, S stands and D doubles. / opens search.")}
    </div>
    <section class="sec" aria-labelledby="dzH"><h2 id="dzH" style="font-size:22px">Demo data</h2>
      <div class="rows"><div class="setrow"><div class="txt"><b>Reset everything</b><span>Deletes your account, balances, bets and settings from this browser. This can't be undone.</span></div>
        <button class="btn danger" type="button" id="reset">Reset demo data</button></div></div></section>`;
  body.addEventListener("change", (e) => {
    const k = e.target.dataset.pref;
    if (!k) return;
    update((s) => (s.prefs[k] = e.target.checked));
    toast(`${e.target.closest(".setrow").querySelector("b").textContent} ${e.target.checked ? "on" : "off"}`);
  });
  $("#reset", body).addEventListener("click", () =>
    openModal({
      title: "Reset demo data?",
      body: `<p>This deletes <b>${esc(state.user.name)}</b>, every balance, ${state.bets.length} bet${state.bets.length === 1 ? "" : "s"} and your settings from this browser.</p>
        <div class="hero-acts"><button class="btn danger" type="button" id="yes">Delete ${esc(state.user.name)}'s data</button><button class="btn" type="button" id="no">Keep my data</button></div>`,
      mount(m) {
        m.querySelector("#no").addEventListener("click", () => closeModal());
        m.querySelector("#yes").addEventListener("click", () => {
          resetAll();
          closeModal();
          location.hash = "lobby";
          toast("Demo data reset", "Everything was deleted from this browser.");
        });
      },
    }),
  );
  return () => {};
}

/* ---------- safer play ---------- */
function safer(body) {
  const draw = () => {
    const L = state.limits;
    const today = todayNumbers();
    const off = L.coolOffUntil > Date.now();
    body.innerHTML = `<div><h1 style="font-size:30px">Safer play</h1><p class="muted" style="margin-top:6px;max-width:60ch">Set limits before you play. Lowering a limit works at once; raising or removing one takes 24 hours in a real-money casino, and is immediate here in demo mode.</p></div>
      ${off ? `<div class="note warn">${icon("clock")}<span>You're on a break until <b>${new Date(L.coolOffUntil).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</b>. Betting is paused until then.</span></div>` : ""}
      <div class="rows">
        <form class="setrow" data-limit="depositDaily" novalidate><div class="txt"><b>Daily deposit limit</b><span>${L.depositDaily ? `${fmtUsd(L.depositDaily)} a day. ${fmtUsd(today.deposits)} used today.` : "No limit set."}</span></div>
          <div class="ctl"><div class="igroup" style="width:150px"><input class="input" inputmode="decimal" aria-label="Daily deposit limit in dollars" placeholder="Dollars" value="${L.depositDaily || ""}"><span class="unit">USD</span></div><button class="btn" type="submit">Save</button>${L.depositDaily ? `<button class="btn ghost" type="button" data-clear>Remove</button>` : ""}</div></form>
        <form class="setrow" data-limit="lossDaily" novalidate><div class="txt"><b>Daily loss limit</b><span>${L.lossDaily ? `${fmtUsd(L.lossDaily)} a day. ${fmtUsd(today.loss)} lost today.` : "No limit set. Betting stops for the day once you reach it."}</span></div>
          <div class="ctl"><div class="igroup" style="width:150px"><input class="input" inputmode="decimal" aria-label="Daily loss limit in dollars" placeholder="Dollars" value="${L.lossDaily || ""}"><span class="unit">USD</span></div><button class="btn" type="submit">Save</button>${L.lossDaily ? `<button class="btn ghost" type="button" data-clear>Remove</button>` : ""}</div></form>
        <div class="setrow"><div class="txt"><b id="remL">Time reminder</b><span>A check-in showing how long you've played and your result.</span></div>
          <div class="ctl"><div class="select"><select class="input" id="rem" aria-labelledby="remL">${[[0, "Off"], [15, "Every 15 minutes"], [30, "Every 30 minutes"], [60, "Every hour"]].map(([v, l]) => `<option value="${v}"${L.reminderMin === v ? " selected" : ""}>${l}</option>`).join("")}</select></div></div></div>
        <div class="setrow"><div class="txt"><b>Take a break</b><span>Pause all betting for a while. It can't be ended early.</span></div>
          <div class="ctl">${off ? `<span class="status pending">Break in progress</span>` : [["24 hours", DAY], ["7 days", 7 * DAY], ["30 days", 30 * DAY]].map(([l, ms]) => `<button class="btn" type="button" data-break="${ms}" data-label="${l}">${l}</button>`).join("")}</div></div>
      </div>
      <div class="panel"><h2 style="font-size:19px;margin-bottom:8px">Need to talk to someone?</h2><p class="muted">If gambling stops being fun, help is free and confidential. Call or text <b style="color:var(--text)">1-800-GAMBLER</b> any time in the US.</p></div>`;
  };
  body.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target.closest("[data-limit]");
    const v = Number(f.querySelector("input").value);
    if (!Number.isFinite(v) || v <= 0) {
      toast("Enter an amount above $0", "Or press Remove to clear the limit.", { bad: true });
      return;
    }
    update((s) => (s.limits[f.dataset.limit] = Math.round(v * 100) / 100));
    toast("Limit saved", `${f.querySelector(".txt b").textContent}: ${fmtUsd(v)}.`);
  });
  body.addEventListener("change", (e) => {
    if (e.target.id === "rem") {
      update((s) => (s.limits.reminderMin = Number(e.target.value)));
      toast(Number(e.target.value) ? "Reminder set" : "Reminder off");
    }
  });
  body.addEventListener("click", (e) => {
    const c = e.target.closest("[data-clear]");
    if (c) {
      const k = c.closest("[data-limit]").dataset.limit;
      update((s) => (s.limits[k] = 0));
      toast("Limit removed");
    }
    const b = e.target.closest("[data-break]");
    if (b)
      openModal({
        title: `Take a ${b.dataset.label} break?`,
        body: `<p>Betting will be paused until <b>${new Date(Date.now() + Number(b.dataset.break)).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</b>. You can still withdraw. The break can't be ended early.</p>
          <div class="hero-acts"><button class="btn danger" type="button" id="yes">Start ${b.dataset.label} break</button><button class="btn" type="button" id="no">Not now</button></div>`,
        mount(m) {
          m.querySelector("#no").addEventListener("click", () => closeModal());
          m.querySelector("#yes").addEventListener("click", () => {
            update((s) => (s.limits.coolOffUntil = Date.now() + Number(b.dataset.break)));
            closeModal();
            toast("Break started", "Betting is paused. Take care.");
          });
        },
      });
  });
  draw();
  let sig = "";
  return subscribe(() => {
    const now = JSON.stringify(state.limits) + state.bets.length + state.txs.length;
    if (state.user && now !== sig) (sig = now), draw();
  });
}
