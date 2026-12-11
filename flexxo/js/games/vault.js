// Vault: 25 tiles, some hide traps. Open safe tiles to raise the multiplier, cash out any time.
import { $, $$, fmtMult, wait } from "../util.js";
import { makeTicket } from "./ticket.js";
import { startBet, settleBet, refundOpen, show } from "../wallet.js";
import { OUTCOME, vaultMult } from "../fair.js";
import { sound } from "../ui.js";

export const rules = `
  <p>Choose how many traps hide in the 25 tiles, place your bet, then open tiles one at a time. Every safe tile raises the multiplier. Press <b>Cash out</b> to take your bet times the multiplier shown.</p>
  <p>Open a trap and the round ends with the bet lost. More traps means a bigger jump per tile. The multiplier after n safe tiles is 0.99 × the odds of opening n safe tiles in a row.</p>
  <p class="muted">The trap positions are fixed by your seeds before the first tile opens. Leaving the page before you open a tile returns your bet.</p>`;

const GEM = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 8h20l9 11-19 22L5 19z" fill="#47ea5b"/><path d="M14 8l-9 11h38L34 8z" fill="#8af597"/><path d="M5 19h38L24 41z" fill="#2fc944"/><path d="M17 19l7 22 7-22zM14 8l3 11h14l3-11" fill="none" stroke="#04140a" stroke-opacity=".28" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
const TRAP = `<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="#f2474f"><circle cx="24" cy="26" r="13"/><path d="M22 6h4v8h-4zM22 38h4v6h-4zM4 24h6v4H4zM38 24h6v4h-6zM9.5 11.3l2.9-2.9 5.6 5.6-2.9 2.9zM30 37.4l2.9-2.9 5.6 5.6-2.9 2.9zM35.6 8.4l2.9 2.9-5.6 5.6-2.9-2.9zM12.4 34.5l2.9 2.9-5.6 5.6-2.9-2.9z"/></g><circle cx="19" cy="21" r="4" fill="#fff" fill-opacity=".55"/></svg>`;

export function mount({ stage, ticketBox, ctx }) {
  let traps = 3;
  let round = null; // { tk, traps: Set, opened: Set }
  let starting = false;

  stage.innerHTML = `<div style="display:grid;gap:16px;justify-items:center;width:100%">
      <div class="mines" id="vGrid" role="grid" aria-label="Vault tiles">${[...Array(25)].map((_, i) => `<button type="button" class="mtile" data-i="${i}" disabled aria-label="Tile ${i + 1}"></button>`).join("")}</div>
      <div class="mines-bar" style="width:min(100%,470px)"><span id="vNow">Place a bet to unlock the board.</span><span id="vNext"></span></div>
    </div>`;
  const grid = $("#vGrid", stage), now = $("#vNow", stage), next = $("#vNext", stage);
  const tiles = $$(".mtile", grid);

  const t = makeTicket(ticketBox, {
    id: "vault",
    autoable: false,
    selfLock: true,
    label: "Start round",
    controls: `
      <div class="field"><label for="vTraps"><span>Traps</span><span class="faint" id="vGems">22 safe tiles</span></label>
        <div class="select"><select class="input" id="vTraps">${[...Array(24)].map((_, i) => `<option value="${i + 1}"${i + 1 === 3 ? " selected" : ""}>${i + 1}</option>`).join("")}</select></div></div>
      <button type="button" class="btn block" id="vPick" disabled>Open a random tile</button>`,
    profitMult: () => (round ? vaultMult(traps, round.opened.size + 1) : vaultMult(traps, 1)),
    onBet: async (minor, code) => {
      if (round) return cashOut(), null;
      if (starting) return null;
      starting = true;
      try {
        const tk = await startBet("vault", code, minor, { traps });
        begin(tk);
      } finally {
        starting = false;
      }
      return null;
    },
  });
  const sel = $("#vTraps", ticketBox), pick = $("#vPick", ticketBox);
  sel.addEventListener("change", () => {
    traps = Number(sel.value);
    $("#vGems", ticketBox).textContent = `${25 - traps} safe tiles`;
    bar();
    t.paint();
  });

  function bar() {
    if (!round) {
      now.textContent = "Place a bet to unlock the board.";
      next.innerHTML = `First tile pays <b class="num">${fmtMult(vaultMult(traps, 1))}</b>`;
      return;
    }
    const n = round.opened.size;
    now.innerHTML = n ? `Now <b class="num">${fmtMult(vaultMult(traps, n))}</b>` : "Open a tile.";
    next.innerHTML = n < 25 - traps ? `Next tile <b class="num">${fmtMult(vaultMult(traps, n + 1))}</b>` : "";
  }

  function begin(tk) {
    const set = new Set(OUTCOME.vault(tk.floats, { traps }).traps);
    round = { tk, traps: set, opened: new Set() };
    t.lock(true, { soft: true });
    tiles.forEach((b) => {
      b.className = "mtile";
      b.innerHTML = "";
      b.disabled = false;
      b.setAttribute("aria-label", `Tile ${Number(b.dataset.i) + 1}, closed`);
    });
    grid.classList.add("live");
    pick.disabled = false;
    sound("bet");
    paintBtn();
    bar();
    t.paint();
  }

  function paintBtn() {
    const n = round.opened.size;
    t.setButton(n ? `Cash out ${show(round.tk.cur, Math.floor(round.tk.amt * vaultMult(traps, n)))}` : "Open a tile to cash out", { go: n > 0, disabled: n === 0 });
  }

  async function open(i) {
    if (!round || round.opened.has(i)) return;
    const b = tiles[i];
    if (round.traps.has(i)) {
      b.className = "mtile mine boom";
      b.innerHTML = TRAP;
      return end(false, i);
    }
    round.opened.add(i);
    b.className = "mtile gem";
    b.innerHTML = GEM;
    b.disabled = true;
    b.setAttribute("aria-label", `Tile ${i + 1}, safe`);
    sound("tick");
    bar();
    t.paint();
    if (round.opened.size === 25 - traps) return end(true);
    paintBtn();
  }

  function cashOut() {
    if (round && round.opened.size) end(true);
  }

  async function end(won, hit) {
    const r = round;
    round = null;
    pick.disabled = true;
    grid.classList.remove("live");
    const m = won ? vaultMult(traps, r.opened.size) : 0;
    const bet = settleBet(r.tk, m, { traps: [...r.traps].sort((a, b) => a - b), opened: [...r.opened], hit: hit ?? null });
    // Show the rest of the board, dimmed.
    tiles.forEach((b, i) => {
      b.disabled = true;
      if (r.opened.has(i) || i === hit) return;
      b.className = `mtile dim ${r.traps.has(i) ? "mine" : "gem"}`;
      b.innerHTML = r.traps.has(i) ? TRAP : GEM;
    });
    if (!won) ctx.shake(grid);
    now.innerHTML = won ? `Cashed out at <b class="num">${fmtMult(m)}</b>` : "A trap. The round is over.";
    next.textContent = "";
    ctx.settled({ ...bet, mult: won ? m : 0 });
    await wait(60);
    t.lock(false);
    t.setButton("Start round");
    t.paint();
  }

  grid.addEventListener("click", (e) => {
    const b = e.target.closest(".mtile");
    if (b && !b.disabled) open(Number(b.dataset.i));
  });
  pick.addEventListener("click", () => {
    if (!round) return;
    const left = tiles.map((_, i) => i).filter((i) => !round.opened.has(i));
    open(left[Math.floor(Math.random() * left.length)]);
  });

  bar();
  return () => {
    if (round) {
      if (round.opened.size) cashOut();
      else refundOpen();
    }
    t.destroy();
  };
}
