// The Flexxo Club: five levels earned by the total you've bet, each with better rewards.
import { state, subscribe } from "../store.js";
import { $, esc, icon, fmtUsd } from "../util.js";
import { TIERS, tierOf, totals, tierBonus, tierBonusClaimed, claimTierBonus, show } from "../wallet.js";
import { toast, burst, sound } from "../ui.js";

/** A level's badge: a faceted gem in the level's colour, lit from above. */
export function badge(t, size = 56) {
  const id = "bd" + t.name;
  return `<svg class="badge" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <path d="M32 4 56 18v28L32 60 8 46V18z" fill="${t.color}"/><path d="M32 4 56 18v28L32 60 8 46V18z" fill="url(#${id})"/>
    <path d="M32 14 46 22v20L32 50 18 42V22z" fill="#000" opacity=".22"/><path d="M32 14 46 22 32 30 18 22z" fill="#fff" opacity=".28"/>
    <path d="M32 4 56 18v28L32 60 8 46V18z" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.5"/></svg>`;
}

export function render(el) {
  el.innerHTML = `<div class="page">
    <section class="club-hero" id="hero" aria-label="Your level"></section>
    <section class="sec" aria-labelledby="lvH">
      <div class="sec-head"><div><h2 id="lvH">Levels</h2><p>Every dollar you bet counts toward the next level, win or lose. Levels never go down.</p></div></div>
      <div class="tiers stagger" id="tiers"></div>
    </section>
    <section class="sec" aria-labelledby="qH">
      <h2 id="qH" style="font-size:22px">How the Club works</h2>
      <div class="rows">
        <div class="setrow"><div class="txt"><b>What counts</b><span>The dollar value of every bet when you place it, on every game.</span></div></div>
        <div class="setrow"><div class="txt"><b>Rakeback</b><span>A share of the 1% house edge on your bets, paid back on the Rewards page. The share grows with your level.</span></div></div>
        <div class="setrow"><div class="txt"><b>Daily reward</b><span>A free reward every 24 hours, sized by your level.</span></div></div>
        <div class="setrow"><div class="txt"><b>Level-up bonus</b><span>A one-time bonus when you reach each new level, worth five days of that level's daily reward.</span></div></div>
      </div>
    </section>
  </div>`;

  const draw = () => {
    const { tier, index, next, progress } = tierOf();
    const w = totals().wagered;
    $("#hero", el).innerHTML = `
      <div class="club-badge">${badge(tier, 96)}</div>
      <div class="club-copy">
        <span class="muted">${state.user ? `${esc(state.user.name)}, you're` : "Everyone starts at"}</span>
        <h1 style="color:${tier.color}">${tier.name}</h1>
        <p class="muted">${tier.rake}% rakeback and a ${fmtUsd(tier.daily)} daily reward.</p>
        ${next
          ? `<div class="club-meter"><div class="meter" role="progressbar" aria-label="Progress to ${next.name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress * 100)}"><i style="--p:${progress};background:${next.color}"></i></div>
             <div class="club-meter-txt"><span><b class="num">${fmtUsd(w, { cents: false })}</b> bet so far</span><span>${fmtUsd(Math.max(0, next.min - w), { cents: false })} more to reach <b style="color:${next.color}">${next.name}</b></span></div></div>`
          : `<p><b>You've reached the top level.</b></p>`}
        ${state.user ? "" : `<div class="hero-acts"><button class="btn go lg" type="button" data-action="signup">Create account</button></div>`}
      </div>`;
    $("#tiers", el).innerHTML = TIERS.map((t, i) => {
      const reached = state.user && i <= index;
      const bonus = i > 0;
      const claimed = bonus && tierBonusClaimed(i);
      return `<article class="tier${i === index ? " on" : ""}${reached ? "" : " locked"}" style="--tier:${t.color}">
        <div class="tier-top">${badge(t, 44)}<span class="faint">${i === 0 ? "From the start" : `From ${fmtUsd(t.min, { cents: false })} bet`}</span></div>
        <h3>${t.name}</h3>
        <ul><li>${t.rake}% rakeback</li><li>${fmtUsd(t.daily)} daily reward</li>${bonus ? `<li>${fmtUsd(tierBonus(i))} level-up bonus</li>` : ""}</ul>
        <div class="tier-foot">${
          !bonus ? (i === index ? `<span class="status done">Your level</span>` : "")
          : claimed ? `<span class="status done">Bonus claimed</span>`
          : reached ? `<button class="btn gold sm block" type="button" data-bonus="${i}">Claim ${fmtUsd(tierBonus(i))}</button>`
          : `<span class="faint">${icon("lock", "sm")} Locked</span>`
        }</div>
      </article>`;
    }).join("");
  };
  $("#tiers", el).addEventListener("click", (e) => {
    const b = e.target.closest("[data-bonus]");
    if (!b) return;
    const i = Number(b.dataset.bonus);
    const r = claimTierBonus(i);
    if (!r) return;
    burst(b);
    sound("win");
    toast(`${TIERS[i].name} bonus claimed`, `${show(r.code, r.minor)}${r.code === "USD" || state.prefs.fiat ? "" : " " + r.code} added to your balance.`);
  });
  draw();
  let sig = "";
  const stop = subscribe(() => {
    const now = `${!!state.user}|${state.bets.length}|${JSON.stringify(state.rewards.claimed)}`;
    if (now !== sig) (sig = now), draw();
  });
  return stop;
}
