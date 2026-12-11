// Rewards: the daily reward, rakeback and this week's challenges.
import { state, subscribe } from "../store.js";
import { $, $$, esc, icon, fmtUsd, timeAgo } from "../util.js";
import { coinIcon } from "../currency.js";
import { DAY, show, tierOf, rakebackDue, dailyReadyIn, challenges, claimDaily, claimRakeback, claimChallenge } from "../wallet.js";
import { toast, burst, sound } from "../ui.js";

const hms = (ms) => {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
};
const nextMonday = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (7 - ((d.getDay() + 6) % 7))).getTime();
};

export function render(el) {
  const signedIn = () => !!state.user;
  el.innerHTML = `<div class="page">
    <header class="page-head"><h1>Rewards</h1><p>Three ways to get something back for playing. Rewards are paid in the currency you have selected.</p></header>
    <div class="rw-top">
      <section class="rw-card rw-daily" aria-labelledby="dH">
        <div class="rw-art" aria-hidden="true">${giftArt()}</div>
        <div class="rw-body">
          <h2 id="dH">Daily reward</h2>
          <p class="muted" id="dTxt"></p>
          <div class="rw-amt num" id="dAmt"></div>
          <div class="rw-act" id="dAct"></div>
        </div>
      </section>
      <section class="rw-card" aria-labelledby="rkH">
        <div class="rw-body">
          <h2 id="rkH">Rakeback</h2>
          <p class="muted" id="rkTxt"></p>
          <div class="rw-amt num" id="rkAmt"></div>
          <div class="rw-act" id="rkAct"></div>
        </div>
      </section>
    </div>
    <section class="sec" aria-labelledby="chH">
      <div class="sec-head"><div><h2 id="chH">This week's challenges</h2><p id="chReset"></p></div></div>
      <div class="rows" id="chList"></div>
    </section>
    <section class="sec" aria-labelledby="rhH">
      <div class="sec-head"><div><h2 id="rhH">Rewards you've claimed</h2></div></div>
      <div id="hist"></div>
    </section>
  </div>`;

  const join = `<button class="btn gold lg" type="button" data-action="signup">${icon("gift")}Create account to claim</button>`;

  const drawDaily = () => {
    const { tier } = tierOf();
    const wait = dailyReadyIn();
    $("#dTxt", el).textContent = `Free every 24 hours. ${tier.name} members get ${fmtUsd(tier.daily)}; it grows as you move up the Club.`;
    $("#dAmt", el).textContent = fmtUsd(tier.daily);
    const act = $("#dAct", el);
    act.closest(".rw-daily").classList.toggle("ready", signedIn() && wait === 0);
    if (!signedIn()) return (act.innerHTML = join);
    act.innerHTML = wait > 0
      ? `<button class="btn lg" type="button" disabled>${icon("clock")}Ready in <span class="num" id="dClock">${hms(wait)}</span></button>`
      : `<button class="btn gold lg" type="button" id="dClaim">${icon("gift")}Claim ${fmtUsd(tier.daily)}</button>`;
    $("#dClaim", el)?.addEventListener("click", (e) => {
      const r = claimDaily();
      if (!r) return;
      burst(e.currentTarget);
      sound("win");
      toast("Daily reward claimed", `${show(r.code, r.minor)}${r.code === "USD" || state.prefs.fiat ? "" : " " + r.code} added to your balance.`);
    });
  };
  const drawRake = () => {
    const { tier } = tierOf();
    const due = rakebackDue();
    $("#rkTxt", el).textContent = `${tier.rake}% of the house edge on every bet you place comes back to you. Claim it whenever you like.`;
    $("#rkAmt", el).textContent = fmtUsd(due, { cents: true });
    const act = $("#rkAct", el);
    if (!signedIn()) return (act.innerHTML = join);
    act.innerHTML = due >= 0.01
      ? `<button class="btn gold lg" type="button" id="rkClaim">Claim ${fmtUsd(due)}</button>`
      : `<button class="btn lg" type="button" disabled>Nothing to claim yet</button><span class="faint" style="font-size:13px">It builds up with every bet.</span>`;
    $("#rkClaim", el)?.addEventListener("click", (e) => {
      const r = claimRakeback();
      if (!r) return;
      burst(e.currentTarget);
      sound("win");
      toast("Rakeback claimed", `${show(r.code, r.minor)}${r.code === "USD" || state.prefs.fiat ? "" : " " + r.code} added to your balance.`);
    });
  };
  const drawChallenges = () => {
    $("#chReset", el).textContent = `New challenges in ${duration2(nextMonday() - Date.now())}. Bets of $0.10 or more count.`;
    $("#chList", el).innerHTML = challenges()
      .map((c) => {
        const p = Math.min(1, c.have / c.goal);
        return `<div class="setrow ch${c.done ? " done" : ""}">
          <div class="txt"><b>${esc(c.title)}</b><span>${esc(c.text)}</span>
            <div class="ch-meter"><div class="meter" role="progressbar" aria-label="${esc(c.title)} progress" aria-valuemin="0" aria-valuemax="${c.goal}" aria-valuenow="${Math.min(c.have, c.goal)}"><i style="--p:${p}"></i></div><span class="num">${Math.min(c.have, c.goal)} / ${c.goal}</span></div>
          </div>
          <div class="ctl"><span class="ch-prize num">${fmtUsd(c.prize, { cents: false })}</span>${
            !signedIn() ? "" : c.claimed ? `<span class="status done">Claimed</span>` : c.done ? `<button class="btn gold" type="button" data-claim="${c.id}">Claim</button>` : `<button class="btn" type="button" disabled>In progress</button>`
          }</div>
        </div>`;
      })
      .join("");
  };
  $("#chList", el).addEventListener("click", (e) => {
    const b = e.target.closest("[data-claim]");
    if (!b) return;
    const c = challenges().find((x) => x.id === b.dataset.claim);
    const r = c && claimChallenge(c);
    if (!r) return;
    burst(b);
    sound("win");
    toast(`${c.title}: done`, `${fmtUsd(c.prize)} added to your balance.`);
  });
  const drawHist = () => {
    const rows = state.txs.filter((t) => t.type === "reward").slice(0, 12);
    $("#hist", el).innerHTML = rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Reward</th><th>When</th><th class="r">Amount</th></tr></thead><tbody>${rows
          .map((t) => `<tr><td>${esc(t.label)}</td><td class="muted">${timeAgo(t.at)}</td><td class="r"><span class="amt up">${show(t.cur, t.amt, { sign: true })} ${coinIcon(t.cur)}</span></td></tr>`)
          .join("")}</tbody></table></div>`
      : `<div class="empty"><b>No rewards claimed yet.</b><span>${signedIn() ? "Your daily reward is the quickest start." : "Create an account to start collecting."}</span></div>`;
  };
  const all = () => (drawDaily(), drawRake(), drawChallenges(), drawHist());
  all();

  // The countdown ticks every second; everything else redraws when your data changes.
  const tick = setInterval(() => {
    const c = $("#dClock", el);
    const w = dailyReadyIn();
    if (c && w > 0) c.textContent = hms(w);
    else if (c) drawDaily();
  }, 1000);
  let sig = "";
  const stop = subscribe(() => {
    const now = `${!!state.user}|${state.bets.length}|${state.txs.length}|${state.rewards.lastDaily}|${state.currency}`;
    if (now !== sig) (sig = now), all();
  });
  return () => {
    clearInterval(tick);
    stop();
  };
}

function duration2(ms) {
  const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / 3600000);
  return d ? `${d} day${d === 1 ? "" : "s"} ${h} hr` : `${h} hr ${Math.floor((ms % 3600000) / 60000)} min`;
}

function giftArt() {
  return `<svg viewBox="0 0 160 160"><defs>
    <linearGradient id="rgB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ef070"/><stop offset="1" stop-color="#2cb53f"/></linearGradient>
    <linearGradient id="rgL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ff48d"/><stop offset="1" stop-color="#3fdc53"/></linearGradient>
    <filter id="rgF"><feGaussianBlur stdDeviation="8"/></filter></defs>
    <circle cx="80" cy="84" r="50" fill="#f2c94c" opacity=".22" filter="url(#rgF)"/>
    <rect x="34" y="78" width="92" height="62" rx="9" fill="url(#rgB)"/><rect x="34" y="78" width="92" height="8" fill="#000" opacity=".14"/>
    <rect x="72" y="78" width="16" height="62" fill="#f2c94c"/>
    <g class="rw-lid"><rect x="28" y="60" width="104" height="24" rx="7" fill="url(#rgL)"/><rect x="71" y="60" width="18" height="24" fill="#f2c94c"/>
    <path d="M80 60c-12-18-34-16-29-3 3 8 18 5 29 3zM80 60c12-18 34-16 29-3-3 8-18 5-29 3z" fill="#f2c94c"/></g></svg>`;
}
