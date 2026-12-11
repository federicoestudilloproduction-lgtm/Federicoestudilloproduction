// The frame around every game: title, stage, bet ticket, fairness line, your
// bets on this game, and how it plays.
import { state, update, subscribe } from "../store.js";
import { $, esc, icon, fmtMult, replay } from "../util.js";
import { game } from "../games/registry.js";
import { betTable } from "./lobby.js";
import { toast, sound, openModal } from "../ui.js";
import { show } from "../wallet.js";

export function render(el, { id }) {
  const g = game(id);
  const faved = () => state.favorites.includes(id);
  el.innerHTML = `<div class="page" style="gap:22px">
    <div class="game-head">
      <a class="iconbtn back" href="#lobby" aria-label="Back to games">${icon("back")}</a>
      <h1>${g.name}</h1>
      <div class="acts">
        <button type="button" class="iconbtn" id="gFav" aria-pressed="${faved()}" aria-label="Favorite">${icon("heart")}</button>
        <button type="button" class="iconbtn" id="gHow" aria-label="How ${g.name} works">${icon("info")}</button>
        <a class="iconbtn" href="#fairness" aria-label="Check results on the Fairness page">${icon("shield")}</a>
      </div>
    </div>
    <div class="game">
      <div class="stage" id="gStage"><div class="hist" id="gHist" aria-label="Recent results"></div><div class="stage-main" id="gMain"></div><div class="stage-foot" id="gFoot"></div></div>
      <aside class="gpanel" id="gTicket" aria-label="Bet ticket"></aside>
    </div>
    <section class="sec" style="margin-top:34px"><div class="sec-head"><div><h2>Your ${g.name} bets</h2></div><a class="linkbtn" href="#bets">All bets</a></div><div id="gBets"></div></section>
    <section class="sec"><h2 style="font-size:22px">How ${g.name} works</h2><div class="panel" id="gRules" style="max-width:820px"></div></section>
  </div>`;

  const favBtn = $("#gFav", el);
  const paintFav = () => {
    favBtn.setAttribute("aria-pressed", faved());
    favBtn.setAttribute("aria-label", faved() ? `Remove ${g.name} from favorites` : `Add ${g.name} to favorites`);
    favBtn.querySelector(".ico").classList.toggle("fill", faved());
    favBtn.style.color = faved() ? "var(--down)" : "";
  };
  favBtn.addEventListener("click", () => {
    const on = !faved();
    update((s) => (s.favorites = on ? [...s.favorites, id] : s.favorites.filter((x) => x !== id)));
    paintFav();
    replay(favBtn, "result-pop");
    toast(on ? `${g.name} added to favorites` : `${g.name} removed from favorites`);
  });
  paintFav();

  const foot = () => {
    const f = state.fair;
    $("#gFoot", el).innerHTML = f
      ? `${icon("shield", "sm")}<span>Seed hash <code>${esc(f.hash.slice(0, 10))}…</code></span><span>Your seed <code>${esc(f.client)}</code></span><span>Next nonce <code>${f.nonce}</code></span><a class="linkbtn" href="#fairness">Change seeds</a>`
      : `${icon("shield", "sm")}<span>Seeds load when the page has a secure connection.</span>`;
  };
  const hist = $("#gHist", el);
  const pushHist = (mult, win) => {
    const s = document.createElement("span");
    s.className = win ? "w" : "";
    s.textContent = fmtMult(mult);
    hist.prepend(s);
    while (hist.children.length > 8) hist.lastElementChild.remove();
  };
  const stage = $("#gStage", el);
  const bets = () => {
    const rows = state.bets.filter((b) => b.game === id).slice(0, 10);
    $("#gBets", el).innerHTML = rows.length ? betTable(rows) : `<div class="empty"><b>No ${g.name} bets yet.</b><span>Place a bet with the ticket above. It shows up here when it settles.</span></div>`;
  };

  // Shared by every game once a bet settles.
  const ctx = {
    game: g,
    settled(bet) {
      const win = bet.payout > bet.amt;
      pushHist(bet.mult, win);
      stage.classList.remove("win-glow", "lose-glow");
      void stage.offsetWidth;
      stage.classList.add(win ? "win-glow" : "lose-glow");
      sound(win ? "win" : "lose");
      if (win && bet.mult >= 10) toast(`${fmtMult(bet.mult)} on ${g.name}`, `You won ${show(bet.cur, bet.payout - bet.amt)}${bet.cur === "USD" || state.prefs.fiat ? "" : " " + bet.cur}.`);
    },
    shake(node) {
      replay(node, "shake");
    },
  };

  let gone = false;
  let teardown = null;
  $("#gMain", el).innerHTML = `<p class="faint">Loading ${g.name}…</p>`;
  import(`../games/${id}.js`).then((mod) => {
    if (gone) return;
    $("#gRules", el).innerHTML = mod.rules;
    $("#gHow", el).addEventListener("click", () => openModal({ title: `How ${g.name} works`, body: `<div style="display:grid;gap:12px">${mod.rules}</div>` }));
    teardown = mod.mount({ stage: $("#gMain", el), ticketBox: $("#gTicket", el), ctx });
  });

  foot();
  bets();
  let lastBets = state.bets.length, lastNonce = state.fair?.nonce;
  const stop = subscribe(() => {
    if (state.fair?.nonce !== lastNonce) (lastNonce = state.fair?.nonce), foot();
    if (state.bets.length !== lastBets) (lastBets = state.bets.length), bets();
  });
  return () => {
    gone = true;
    stop();
    teardown?.();
  };
}
