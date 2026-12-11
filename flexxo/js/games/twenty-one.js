// Twenty-One: blackjack against the dealer. Blackjack pays 3 to 2, the dealer stands on 17.
import { $, esc, still, wait } from "../util.js";
import { makeTicket } from "./ticket.js";
import { startBet, settleBet, balance, show } from "../wallet.js";
import { state, update } from "../store.js";
import { OUTCOME } from "../fair.js";
import { sound } from "../ui.js";

export const rules = `
  <p>You and the dealer each get two cards; one of the dealer's is face down. Get closer to 21 than the dealer without going over. Number cards count their number, J, Q and K count 10, and an ace counts 11 or 1.</p>
  <p><b>Hit</b> takes a card, <b>Stand</b> keeps your hand, and <b>Double</b> doubles your bet for exactly one more card (first two cards only). The dealer then draws to 17 and stands on every 17.</p>
  <p>A win pays 1 to 1, a blackjack (an ace and a ten-card as your first two) pays 3 to 2, and a tie returns your bet. There is no splitting or insurance.</p>
  <p class="muted">Shortcuts when keyboard shortcuts are on: H to hit, S to stand, D to double.</p>`;

const total = (cards) => {
  let t = 0, aces = 0;
  for (const c of cards) (t += c.value), c.rank === "A" && aces++;
  while (t > 21 && aces) (t -= 10), aces--;
  return { t, soft: aces > 0 && t <= 21 };
};
const isBJ = (cards) => cards.length === 2 && total(cards).t === 21;

export function mount({ stage, ticketBox, ctx }) {
  let hand = null; // { tk, deck, k, player, dealer, doubled }
  let busy = false;

  stage.innerHTML = `<div class="bj">
      <div class="bj-side"><h3>Dealer <span class="bj-total" id="bjD" hidden></span></h3><div class="hand" id="bjDealer"></div></div>
      <div class="bj-msg" id="bjMsg" aria-live="polite">Place a bet to deal.</div>
      <div class="bj-side"><div class="hand" id="bjPlayer"></div><h3>You <span class="bj-total" id="bjP" hidden></span></h3></div>
    </div>`;
  const dEl = $("#bjDealer", stage), pEl = $("#bjPlayer", stage), msg = $("#bjMsg", stage), dTot = $("#bjD", stage), pTot = $("#bjP", stage);

  const t = makeTicket(ticketBox, {
    id: "twenty-one",
    autoable: false,
    selfLock: true,
    label: "Deal",
    controls: `<div class="bj-acts" role="group" aria-label="Your move">
        <button type="button" class="btn" id="bjHit" disabled>Hit</button>
        <button type="button" class="btn" id="bjStand" disabled>Stand</button>
        <button type="button" class="btn" id="bjDouble" disabled>Double</button>
      </div>`,
    profitMult: () => 2,
    onBet: async (minor, code) => {
      if (hand || busy) return null;
      busy = true;
      try {
        const tk = await startBet("twenty-one", code, minor, {});
        await deal(tk);
      } finally {
        busy = false;
      }
      return null;
    },
  });
  ticketBox.querySelector(".profit span").textContent = "Profit on a win";
  const bHit = $("#bjHit", ticketBox), bStand = $("#bjStand", ticketBox), bDouble = $("#bjDouble", ticketBox);

  const cardHtml = (c, { back = false, flip = false } = {}) =>
    back ? `<div class="card back" aria-label="Face-down card"></div>` : `<div class="card${c.red ? " red" : ""}${flip ? " flip" : ""}" aria-label="${c.rank} of ${{ "♠": "spades", "♥": "hearts", "♦": "diamonds", "♣": "clubs" }[c.suit]}"><span class="c-rank">${esc(c.rank)}<br><small>${c.suit}</small></span><span class="c-suit">${c.suit}</span></div>`;
  const put = (el, html) => {
    el.insertAdjacentHTML("beforeend", html);
    sound("tick");
  };
  const paintTotals = (reveal) => {
    const p = total(hand.player);
    pTot.hidden = false;
    pTot.textContent = p.soft && p.t < 21 ? `${p.t - 10} / ${p.t}` : p.t;
    dTot.hidden = false;
    dTot.textContent = reveal ? total(hand.dealer).t : total([hand.dealer[0]]).t;
  };
  const moves = (on) => {
    bHit.disabled = bStand.disabled = !on;
    bDouble.disabled = !on || hand.player.length !== 2 || balance(hand.tk.cur) < hand.tk.amt;
  };
  const next = () => hand.deck[hand.k++];

  async function deal(tk) {
    const deck = OUTCOME["twenty-one"](tk.floats).cards;
    hand = { tk, deck, k: 0, player: [], dealer: [], doubled: false };
    dEl.innerHTML = pEl.innerHTML = "";
    dTot.hidden = pTot.hidden = true;
    dTot.className = pTot.className = "bj-total";
    msg.className = "bj-msg";
    msg.textContent = "";
    t.lock(true, { soft: true });
    t.setButton("Hand in play", { go: false, disabled: true });
    sound("bet");
    const gone = () => !hand || hand.tk.id !== tk.id; // the page was left mid-deal
    // Player, dealer up, player, dealer down: the usual order.
    hand.player.push(next());
    put(pEl, cardHtml(hand.player[0]));
    await wait(220);
    if (gone()) return;
    hand.dealer.push(next());
    put(dEl, cardHtml(hand.dealer[0]));
    await wait(220);
    if (gone()) return;
    hand.player.push(next());
    put(pEl, cardHtml(hand.player[1]));
    await wait(220);
    if (gone()) return;
    hand.dealer.push(next());
    put(dEl, cardHtml(null, { back: true }));
    await wait(200);
    if (gone()) return;
    paintTotals(false);
    if (isBJ(hand.player) || isBJ(hand.dealer)) return finish();
    msg.textContent = "Hit, stand or double?";
    moves(true);
  }

  async function hit() {
    if (!hand || busy) return;
    busy = true;
    moves(false);
    hand.player.push(next());
    put(pEl, cardHtml(hand.player[hand.player.length - 1]));
    await wait(240);
    paintTotals(false);
    busy = false;
    const p = total(hand.player).t;
    if (p > 21) return finish();
    if (p === 21) return stand();
    moves(true);
  }

  async function double() {
    if (!hand || busy || hand.player.length !== 2) return;
    const extra = hand.tk.amt;
    if (balance(hand.tk.cur) < extra) return;
    // The second stake comes off the balance now; the bet becomes twice the size.
    update((s) => {
      s.balances[hand.tk.cur] -= extra;
      if (s.open) s.open.amt += extra;
    });
    hand.tk = { ...hand.tk, amt: hand.tk.amt * 2, usd: hand.tk.usd * 2 };
    hand.doubled = true;
    busy = true;
    moves(false);
    hand.player.push(next());
    put(pEl, cardHtml(hand.player[2]));
    await wait(260);
    paintTotals(false);
    busy = false;
    if (total(hand.player).t > 21) return finish();
    return stand();
  }

  async function stand() {
    if (!hand || busy) return;
    busy = true;
    moves(false);
    await finish();
    busy = false;
  }

  // Reveals the dealer's card, plays the dealer's hand and pays out.
  async function finish(quick = false) {
    const h = hand;
    moves(false);
    const pt = total(h.player).t;
    const flipHole = () => {
      const back = dEl.querySelector(".back");
      if (back) back.outerHTML = cardHtml(h.dealer[1], { flip: true });
    };
    flipHole();
    paintTotals(true);
    if (!quick) await wait(320);
    // The dealer only draws if the player is still in with a hand that isn't a blackjack.
    if (pt <= 21 && !isBJ(h.player)) {
      while (total(h.dealer).t < 17) {
        h.dealer.push(next());
        if (!quick) put(dEl, cardHtml(h.dealer[h.dealer.length - 1]));
        paintTotals(true);
        if (!quick) await wait(380);
      }
    }
    const dt = total(h.dealer).t;
    let mult, text;
    if (isBJ(h.player) && isBJ(h.dealer)) (mult = 1), (text = "Both blackjack. Push.");
    else if (isBJ(h.player)) (mult = 2.5), (text = "Blackjack! Paid 3 to 2.");
    else if (isBJ(h.dealer)) (mult = 0), (text = "Dealer blackjack.");
    else if (pt > 21) (mult = 0), (text = "Bust.");
    else if (dt > 21) (mult = 2), (text = "Dealer busts. You win.");
    else if (pt > dt) (mult = 2), (text = "You win.");
    else if (pt === dt) (mult = 1), (text = "Push. Your bet comes back.");
    else (mult = 0), (text = "Dealer wins.");
    hand = null;
    const bet = settleBet(h.tk, mult, { player: h.player.map((c) => c.rank + c.suit), dealer: h.dealer.map((c) => c.rank + c.suit), doubled: h.doubled });
    if (quick) return;
    msg.textContent = text + (mult > 1 ? ` +${show(bet.cur, bet.payout - bet.amt)}` : "");
    msg.className = `bj-msg result-pop ${mult > 1 ? "up" : mult === 0 ? "dn" : ""}`;
    pTot.classList.add(mult > 1 ? "w" : mult === 0 ? "l" : "push");
    ctx.settled(bet);
    t.lock(false);
    t.setButton("Deal again");
    t.paint();
  }

  bHit.addEventListener("click", hit);
  bStand.addEventListener("click", stand);
  bDouble.addEventListener("click", double);
  const keys = (e) => {
    if (!state.prefs.hotkeys || !hand || busy || e.target.closest("input, select, textarea")) return;
    const k = e.key.toLowerCase();
    if (k === "h" && !bHit.disabled) hit();
    if (k === "s" && !bStand.disabled) stand();
    if (k === "d" && !bDouble.disabled) double();
  };
  document.addEventListener("keydown", keys);

  return () => {
    document.removeEventListener("keydown", keys);
    // Leaving mid-hand stands on the cards you hold.
    if (hand) finish(true);
    t.destroy();
  };
}
