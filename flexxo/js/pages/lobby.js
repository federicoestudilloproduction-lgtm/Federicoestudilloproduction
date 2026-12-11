// The games lobby: a featured carousel, the game grid, your best hits and recent bets.
import { state, update, subscribe } from "../store.js";
import { $, $$, esc, icon, fmtUsd, fmtMult, timeAgo, still } from "../util.js";
import { coinIcon } from "../currency.js";
import { show, totalUsd, dailyReadyIn, tierOf, TIERS } from "../wallet.js";
import { GAMES, game, art } from "../games/registry.js";

const TABS = [
  ["all", "All games", "lobby"],
  ["instant", "Instant", "instant"],
  ["table", "Table", "table"],
  ["favorites", "Favorites", "favorites"],
  ["recent", "Recently played", "recent"],
];
const SLIDE_MS = 7000;

export function render(el, { tab }) {
  let q = "";
  el.innerHTML = `<div class="page">
    <section class="carousel" id="promo" aria-roledescription="carousel" aria-label="Featured"></section>
    <section class="sec" aria-labelledby="gH">
      <div class="sec-head"><div><h2 id="gH">Flexxo originals</h2><p>Built in-house. 99% return on every game.</p></div></div>
      <div class="lobby-bar">
        <nav class="tabs" aria-label="Game type">${TABS.map(([k, l, h]) => `<a href="#${h}" ${k === tab ? 'aria-current="page"' : ""}>${l}${k === "favorites" || k === "recent" ? ` <span class="count" data-count="${k}"></span>` : ""}</a>`).join("")}</nav>
        <div class="lobby-search">${icon("search")}<input class="input" type="search" id="lq" placeholder="Search games" aria-label="Search games"></div>
      </div>
      <div class="grid stagger" id="grid"></div>
    </section>
    <section class="sec" id="hitsSec" aria-labelledby="hH" hidden>
      <div class="sec-head"><div><h2 id="hH">Your best hits</h2><p>Your biggest multipliers so far.</p></div><a class="linkbtn" href="#bets">All bets</a></div>
      <div class="hits stagger" id="hits"></div>
    </section>
    <section class="sec" aria-labelledby="rbH">
      <div class="sec-head"><div><h2 id="rbH">Your recent bets</h2><p>Every result can be checked on the Fairness page.</p></div><a class="linkbtn" href="#bets">All bets</a></div>
      <div id="recentBets"></div>
    </section>
    <section class="trust" aria-label="How Flexxo works">
      <a href="#fairness"><i>${icon("shield")}</i><b>Provably fair</b><span>Check any result with your seeds.</span></a>
      <div><i>${icon("bolt")}</i><b>1% house edge</b><span>Every game returns 99% over time.</span></div>
      <a href="#safer-play"><i>${icon("buoy")}</i><b>Limits you set</b><span>Deposit and loss limits, breaks, reminders.</span></a>
      <a href="#wallet"><i>${icon("wallet")}</i><b>Seven currencies</b><span>Dollars, Bitcoin, Ether and more.</span></a>
    </section>
  </div>`;

  /* ---------- game grid ---------- */
  const grid = $("#grid", el);
  const drawGrid = () => {
    const ids = tab === "favorites" ? state.favorites : tab === "recent" ? state.recent : GAMES.filter((g) => tab === "all" || g.kind === tab).map((g) => g.id);
    const t = q.trim().toLowerCase();
    const list = ids.map(game).filter(Boolean).filter((g) => !t || g.name.toLowerCase().includes(t) || g.blurb.toLowerCase().includes(t));
    counts();
    if (!list.length) {
      grid.innerHTML = `<div class="empty" style="grid-column:1/-1">${
        t ? `<b>No game matches “${esc(q)}”.</b><span>Try another name, or clear the search.</span>`
          : tab === "favorites" ? `<b>No favorites yet.</b><span>Tap the heart on a game to keep it here.</span><a class="btn" href="#lobby">Browse games</a>`
          : `<b>You haven't played anything yet.</b><span>Games you play show up here, newest first.</span><a class="btn" href="#lobby">Browse games</a>`
      }</div>`;
      return;
    }
    grid.innerHTML = list.map((g) => tile(g)).join("");
  };
  const counts = () => $$("[data-count]", el).forEach((s) => (s.textContent = (s.dataset.count === "favorites" ? state.favorites : state.recent).length || ""));
  grid.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fav]");
    if (!b) return;
    e.preventDefault();
    const id = b.dataset.fav;
    const on = !state.favorites.includes(id);
    update((s) => (s.favorites = on ? [...s.favorites, id] : s.favorites.filter((x) => x !== id)));
    b.setAttribute("aria-pressed", on);
    b.setAttribute("aria-label", `${on ? "Remove" : "Add"} ${game(id).name} ${on ? "from" : "to"} favorites`);
    if (tab === "favorites") drawGrid();
  });
  $("#lq", el).addEventListener("input", (e) => ((q = e.target.value), drawGrid()));

  /* ---------- best hits and recent bets ---------- */
  const drawHits = () => {
    const best = state.bets.filter((b) => b.payout > b.amt).sort((a, b) => b.mult - a.mult).slice(0, 4);
    $("#hitsSec", el).hidden = !best.length;
    $("#hits", el).innerHTML = best
      .map((b) => `<a class="hit" href="#${b.game}" style="--tile-glow:${game(b.game).glow}"><i>${art(b.game)}</i><div><span class="muted">${game(b.game).name}, ${timeAgo(b.at)}</span><b class="num">${fmtMult(b.mult)}</b><span class="amt up">${show(b.cur, b.payout - b.amt, { sign: true })} ${coinIcon(b.cur)}</span></div></a>`)
      .join("");
  };
  const drawRecent = () => {
    const box = $("#recentBets", el);
    const rows = state.bets.slice(0, 8);
    box.innerHTML = rows.length ? betTable(rows) : `<div class="empty"><b>No bets yet.</b><span>Pick a game above. Your bets appear here as soon as they settle.</span></div>`;
  };

  /* ---------- carousel ---------- */
  const promo = $("#promo", el);
  let idx = 0, timer = 0, paused = false, hold = false;
  const slides = () => {
    const tier = tierOf().tier;
    const top = TIERS[TIERS.length - 1];
    const ready = state.user && dailyReadyIn() === 0;
    const first = state.user
      ? {
          key: "welcome",
          tone: "#0b3d1c",
          title: `Welcome back, ${esc(state.user.name)}.`,
          body: `<div class="hero-bal"><span class="num">${fmtUsd(totalUsd())}</span><span class="muted">in your wallet</span></div>`,
          acts: `<button class="btn go lg" type="button" data-action="deposit">Deposit</button><button class="btn lg" type="button" data-action="withdraw">Withdraw</button>${state.recent[0] ? `<a class="btn line lg" href="#${state.recent[0]}">${icon("play")}Continue ${esc(game(state.recent[0]).name)}</a>` : ""}`,
          scene: fan(),
        }
      : {
          key: "welcome",
          tone: "#0b3d1c",
          title: "Seven originals. Every result checkable.",
          body: `<p>Flexxo's games are made in-house. Each round comes from seeds you can verify, and the house keeps 1%.</p>`,
          acts: `<button class="btn go lg" type="button" data-action="signup">Create account</button><a class="btn lg" href="#instant">See the games</a>`,
          scene: fan(),
        };
    return [
      first,
      { key: "surge", tone: "#0a2a1b", title: "Launch the comet. Cash out before it bursts.", body: `<p>Surge climbs from 1.00× for as long as it flies. Set an auto cash out, or press the button yourself.</p>`, acts: `<a class="btn go lg" href="#surge">${icon("play")}Play Surge</a>`, scene: big("surge") },
      { key: "rewards", tone: "#3a2a06", title: ready ? "Your daily reward is ready." : "Free rewards every day.", body: `<p>Claim a daily reward, earn rakeback on every bet, and climb the Club to ${top.name} for up to ${top.rake}% back. You're ${tier.name} now.</p>`, acts: state.user ? `<a class="btn gold lg" href="#rewards">${icon("gift")}${ready ? "Claim reward" : "See rewards"}</a><a class="btn lg" href="#club">The Club</a>` : `<button class="btn gold lg" type="button" data-action="signup">${icon("gift")}Join and claim</button><a class="btn lg" href="#club">The Club</a>`, scene: gift() },
      { key: "twenty-one", tone: "#3a0d16", title: "Blackjack, dealt in a second.", body: `<p>Twenty-One pays 3:2 on blackjack. Hit, stand or double, and the dealer stands on 17.</p>`, acts: `<a class="btn go lg" href="#twenty-one">${icon("play")}Play Twenty-One</a>`, scene: big("twenty-one") },
      { key: "cascade", tone: "#1e1452", title: "Drop a ball. Watch it fall.", body: `<p>Cascade sends a ball through up to 16 rows of pegs. The edges pay up to ${fmtMult(1000)} on high risk.</p>`, acts: `<a class="btn go lg" href="#cascade">${icon("play")}Play Cascade</a>`, scene: big("cascade") },
    ];
  };
  const drawPromo = () => {
    const list = slides();
    idx = Math.min(idx, list.length - 1);
    promo.innerHTML = `<div class="carousel-track">${list
      .map(
        (s, i) => `<article class="slide${i === idx ? " on" : ""}" style="--tone:${s.tone}" aria-roledescription="slide" aria-label="${i + 1} of ${list.length}" ${i === idx ? "" : 'aria-hidden="true" inert'}>
          <div class="slide-copy"><h1>${s.title}</h1>${s.body}<div class="hero-acts">${s.acts}</div></div>
          <div class="slide-scene" aria-hidden="true">${s.scene}</div>
        </article>`,
      )
      .join("")}</div>
      <div class="carousel-nav">
        <button type="button" class="iconbtn sm" data-step="-1" aria-label="Previous slide">${icon("back")}</button>
        <div class="dots" role="group" aria-label="Choose a slide">${list.map((s, i) => `<button type="button" data-go="${i}" aria-label="Slide ${i + 1}" aria-current="${i === idx}"><i></i></button>`).join("")}</div>
        <button type="button" class="iconbtn sm fwd" data-step="1" aria-label="Next slide">${icon("back")}</button>
        <button type="button" class="iconbtn sm" id="pPause" aria-label="${paused ? "Play slides" : "Pause slides"}">${icon(paused ? "play" : "stop")}</button>
      </div>`;
    arm();
  };
  const goTo = (i) => {
    const s = $$(".slide", promo), d = $$(".dots button", promo);
    idx = (i + s.length) % s.length;
    s.forEach((x, k) => {
      const on = k === idx;
      x.classList.toggle("on", on);
      x.toggleAttribute("inert", !on);
      if (on) x.removeAttribute("aria-hidden");
      else x.setAttribute("aria-hidden", "true");
    });
    d.forEach((x, k) => x.setAttribute("aria-current", k === idx));
    arm();
  };
  const arm = () => {
    clearTimeout(timer);
    promo.classList.toggle("run", !paused && !hold && !still());
    const dot = $$(".dots button", promo)[idx];
    if (dot) {
      dot.classList.remove("fill");
      void dot.offsetWidth;
      dot.classList.add("fill");
    }
    if (!paused && !hold && !still()) timer = setTimeout(() => goTo(idx + 1), SLIDE_MS);
  };
  promo.addEventListener("click", (e) => {
    const s = e.target.closest("[data-step]"), d = e.target.closest("[data-go]");
    if (s) goTo(idx + Number(s.dataset.step));
    if (d) goTo(Number(d.dataset.go));
    if (e.target.closest("#pPause")) {
      paused = !paused;
      const b = $("#pPause", promo);
      b.setAttribute("aria-label", paused ? "Play slides" : "Pause slides");
      b.innerHTML = icon(paused ? "play" : "stop");
      arm();
    }
  });
  promo.addEventListener("pointerenter", () => ((hold = true), arm()));
  promo.addEventListener("pointerleave", () => ((hold = false), arm()));
  promo.addEventListener("focusin", () => ((hold = true), arm()));
  promo.addEventListener("focusout", (e) => !promo.contains(e.relatedTarget) && ((hold = false), arm()));
  // Swipe on touch screens
  let sx = null;
  promo.addEventListener("pointerdown", (e) => (sx = e.pointerType === "touch" ? e.clientX : null));
  promo.addEventListener("pointerup", (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx;
    if (Math.abs(dx) > 50) goTo(idx + (dx < 0 ? 1 : -1));
    sx = null;
  });

  drawPromo();
  drawGrid();
  drawHits();
  drawRecent();
  let lastBets = state.bets.length, lastUser = !!state.user, lastFav = state.favorites.join();
  const stop = subscribe(() => {
    if (state.bets.length !== lastBets) (lastBets = state.bets.length), drawRecent(), drawHits();
    if (!!state.user !== lastUser) (lastUser = !!state.user), drawPromo();
    if (state.favorites.join() !== lastFav) (lastFav = state.favorites.join()), counts();
  });
  return () => {
    clearTimeout(timer);
    stop();
  };
}

/* ---------- carousel scenes ---------- */
// All seven games fanned out like a hand of cards.
function fan() {
  const n = GAMES.length;
  return `<div class="fan">${GAMES.map((g, i) => {
    const k = i - (n - 1) / 2;
    return `<span style="--r:${k * 9}deg;--x:${k * 15}%;--y:${Math.abs(k) * 4}%;--d:${i * 70}ms;--tile-glow:${g.glow}">${art(g.id)}</span>`;
  }).join("")}</div>`;
}
const big = (id) => `<div class="feature anim" style="--tile-glow:${game(id).glow}">${art(id)}</div>`;
function gift() {
  return `<div class="gift"><svg viewBox="0 0 240 240">
    <defs><linearGradient id="gfBox" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ef070"/><stop offset="1" stop-color="#2cb53f"/></linearGradient>
      <linearGradient id="gfLid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ff48d"/><stop offset="1" stop-color="#3fdc53"/></linearGradient>
      <radialGradient id="gfCoin" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff3c4"/><stop offset=".5" stop-color="#f2c94c"/><stop offset="1" stop-color="#b88a12"/></radialGradient>
      <filter id="gfBlur"><feGaussianBlur stdDeviation="10"/></filter></defs>
    <ellipse cx="120" cy="206" rx="78" ry="12" fill="#000" opacity=".45" filter="url(#gfBlur)"/>
    <circle cx="120" cy="120" r="70" fill="#f2c94c" opacity=".28" filter="url(#gfBlur)" class="g-glow"/>
    ${[[86, 0], [120, 300], [154, 600]].map(([x, d]) => `<g class="g-coin" style="animation-delay:${d}ms"><circle cx="${x}" cy="112" r="15" fill="url(#gfCoin)"/><circle cx="${x}" cy="112" r="9.5" fill="none" stroke="#9c7208" stroke-width="2" opacity=".55"/></g>`).join("")}
    <rect x="62" y="122" width="116" height="80" rx="10" fill="url(#gfBox)"/><rect x="62" y="122" width="116" height="10" fill="#000" opacity=".14"/>
    <rect x="111" y="122" width="18" height="80" fill="#f2c94c"/><rect x="111" y="122" width="18" height="80" fill="#fff" opacity=".14"/>
    <g class="g-lid"><rect x="54" y="100" width="132" height="28" rx="8" fill="url(#gfLid)"/><rect x="109" y="100" width="22" height="28" fill="#f2c94c"/>
      <path d="M120 100c-14-22-40-20-34-4 4 9 22 6 34 4zM120 100c14-22 40-20 34-4-4 9-22 6-34 4z" fill="#f2c94c"/></g>
    ${[[40, 70], [196, 58], [206, 150], [30, 160]].map(([x, y], i) => `<path class="g-spark" style="animation-delay:${i * 280}ms;transform-origin:${x}px ${y}px" d="M${x} ${y - 9}l2.5 6.5 6.5 2.5-6.5 2.5-2.5 6.5-2.5-6.5-6.5-2.5 6.5-2.5z" fill="#fff3c4"/>`).join("")}
  </svg></div>`;
}

function tile(g) {
  const on = state.favorites.includes(g.id);
  return `<div class="tile" style="--tile-glow:${g.glow}">
    <a href="#${g.id}" aria-label="Play ${g.name}"><div class="tile-art">${art(g.id)}${g.kind === "table" ? '<span class="tag">Table</span>' : ""}<span class="tile-play" aria-hidden="true">${icon("play")}</span></div></a>
    <button type="button" class="fav" data-fav="${g.id}" aria-pressed="${on}" aria-label="${on ? "Remove" : "Add"} ${g.name} ${on ? "from" : "to"} favorites">${icon("heart")}</button>
    <div class="tile-name"><b>${g.name}</b><span>99% RTP</span></div>
    <p class="tile-blurb">${g.blurb}</p>
  </div>`;
}

export function betTable(rows, { fairLinks = false } = {}) {
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Game</th><th>Time</th><th class="r">Bet</th><th class="r">Multiplier</th><th class="r">Payout</th>${fairLinks ? "<th></th>" : ""}</tr></thead><tbody>${rows
    .map((b, i) => {
      const g = game(b.game);
      const win = b.payout > b.amt;
      return `<tr class="${i === 0 && Date.now() - b.at < 4000 ? "new" : ""}"><td><a class="gamecell" href="#${b.game}"><i>${art(b.game)}</i>${g.name}</a></td><td class="muted">${timeAgo(b.at)}</td>
        <td class="r"><span class="amt">${show(b.cur, b.amt)} ${coinIcon(b.cur)}</span></td>
        <td class="r num ${win ? "up" : "faint"}">${fmtMult(b.mult)}</td>
        <td class="r"><span class="amt num ${win ? "up" : b.payout === b.amt ? "" : "dn"}">${show(b.cur, b.payout - b.amt, { sign: true })} ${coinIcon(b.cur)}</span></td>
        ${fairLinks ? `<td class="r"><button type="button" class="rowbtn" data-bet="${b.id}">Details</button></td>` : ""}</tr>`;
    })
    .join("")}</tbody></table></div>`;
}
