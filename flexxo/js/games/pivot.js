// Pivot: a roll from 0.00 to 100.00. Win by landing above (or below) your pivot.
import { $, clamp, wait, fmtMult, still } from "../util.js";
import { makeTicket } from "./ticket.js";
import { startBet, settleBet } from "../wallet.js";
import { OUTCOME, floor2 } from "../fair.js";

export const rules = `
  <p>Set a pivot number, then choose whether the roll has to land over or under it. The roll is a number from 0.00 to 100.00.</p>
  <p>The smaller your winning range, the bigger the payout: payout = 99 ÷ win chance. A 50% chance pays 1.98×, a 10% chance pays 9.90×.</p>
  <p class="muted">Drag the slider or type a pivot, a win chance or a payout. The other two follow.</p>`;

export function mount({ stage, ticketBox, ctx }) {
  let over = true;
  let pivot = 50.5;
  const chance = () => (over ? 100 - pivot : pivot);
  const mult = () => floor2(99 / chance());

  stage.innerHTML = `<div class="dice">
    <div class="dice-out num" id="pOut" aria-live="polite">50.50</div>
    <div>
      <div class="dice-track" id="pTrack">
        <div class="win" id="pWin"></div>
        <span class="dice-marker" id="pMark" hidden></span>
        <input type="range" id="pRange" min="0" max="100" step="0.5" aria-label="Pivot number">
      </div>
      <div class="dice-scale" style="margin-top:16px"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
    </div>
  </div>`;

  const t = makeTicket(ticketBox, {
    id: "pivot",
    label: "Roll",
    controls: `
      <div class="seg" role="group" aria-label="Win when the roll is"><button type="button" data-dir="over" aria-pressed="true" data-lockable>Roll over</button><button type="button" data-dir="under" aria-pressed="false" data-lockable>Roll under</button></div>
      <div class="row2">
        <div class="field"><label for="pPiv">Pivot</label><input class="input" id="pPiv" inputmode="decimal"></div>
        <div class="field"><label for="pCh">Win chance</label><div class="igroup"><input class="input" id="pCh" inputmode="decimal"><span class="unit">%</span></div></div>
      </div>
      <div class="field"><label for="pMul">Payout</label><div class="igroup"><input class="input" id="pMul" inputmode="decimal"><span class="unit">×</span></div></div>`,
    profitMult: mult,
    onBet: async (minor, code) => {
      const tk = await startBet("pivot", code, minor, { over, pivot });
      const { roll } = OUTCOME.pivot(tk.floats);
      const win = over ? roll > pivot : roll < pivot;
      await animate(roll, win);
      const bet = settleBet(tk, win ? mult() : 0, { roll, over, pivot });
      ctx.settled(bet);
      return { profit: bet.payout - bet.amt };
    },
  });

  const out = $("#pOut", stage), win = $("#pWin", stage), mark = $("#pMark", stage), range = $("#pRange", stage);
  const fPiv = $("#pPiv", ticketBox), fCh = $("#pCh", ticketBox), fMul = $("#pMul", ticketBox);

  const paint = (skip) => {
    win.style.left = over ? pivot + "%" : "0";
    win.style.right = over ? "0" : 100 - pivot + "%";
    range.value = pivot;
    if (skip !== fPiv) fPiv.value = pivot.toFixed(2);
    if (skip !== fCh) fCh.value = chance().toFixed(2);
    if (skip !== fMul) fMul.value = mult().toFixed(2);
    t.paint();
  };
  const setPivot = (v) => (pivot = floor2(clamp(v, over ? 2 : 2, 98)));

  range.addEventListener("input", () => {
    setPivot(Number(range.value));
    paint();
  });
  fPiv.addEventListener("input", () => {
    const v = Number(fPiv.value);
    if (Number.isFinite(v)) setPivot(v), paint(fPiv);
  });
  fCh.addEventListener("input", () => {
    const v = Number(fCh.value);
    if (!Number.isFinite(v)) return;
    const c = clamp(v, 2, 98);
    setPivot(over ? 100 - c : c);
    paint(fCh);
  });
  fMul.addEventListener("input", () => {
    const v = Number(fMul.value);
    if (!Number.isFinite(v) || v < 1.0102) return;
    const c = clamp(99 / v, 2, 98);
    setPivot(over ? 100 - c : c);
    paint(fMul);
  });
  [fPiv, fCh, fMul].forEach((f) => f.addEventListener("blur", () => paint()));
  ticketBox.querySelector('[aria-label="Win when the roll is"]').addEventListener("click", (e) => {
    const b = e.target.closest("[data-dir]");
    if (!b || b.disabled) return;
    const next = b.dataset.dir === "over";
    if (next === over) return;
    over = next;
    pivot = floor2(100 - pivot); // keep the same win chance
    b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    paint();
  });

  let shown = 50.5;
  async function animate(roll, isWin) {
    out.classList.remove("up", "dn", "result-pop");
    mark.hidden = false;
    mark.classList.remove("w", "l");
    mark.style.left = roll + "%";
    mark.textContent = roll.toFixed(2);
    if (!still()) {
      const t0 = performance.now(), from = shown;
      await new Promise((res) => {
        const step = (now) => {
          const p = Math.min(1, (now - t0) / 420);
          const e = 1 - Math.pow(1 - p, 3);
          out.textContent = (from + (roll - from) * e).toFixed(2);
          if (p < 1) requestAnimationFrame(step);
          else res();
        };
        requestAnimationFrame(step);
      });
    }
    shown = roll;
    out.textContent = roll.toFixed(2);
    out.classList.add(isWin ? "up" : "dn", "result-pop");
    mark.classList.add(isWin ? "w" : "l");
    mark.textContent = roll.toFixed(2);
    await wait(120);
  }

  paint();
  return () => t.destroy();
}
