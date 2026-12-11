// Strike: pick a target multiplier. If the result lands at or above it, you win the target.
import { $, clamp, fmtMult, still, wait } from "../util.js";
import { makeTicket } from "./ticket.js";
import { startBet, settleBet } from "../wallet.js";
import { OUTCOME, floor2 } from "../fair.js";

export const rules = `
  <p>Choose a target multiplier, then strike. A result is drawn from 1.00× upward. If it reaches your target, you win your bet times the target.</p>
  <p>The chance of reaching a target x is 99% ÷ x. A 2.00× target wins 49.5% of the time; a 100× target wins 0.99% of the time.</p>
  <p class="muted">Strike settles at once, so it works with Auto betting.</p>`;

export function mount({ stage, ticketBox, ctx }) {
  let target = 2;
  const chance = () => 99 / target;

  stage.innerHTML = `<div class="limbo">
      <div class="strike-ring" id="skRing" aria-hidden="true"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="88" class="rail"/><circle cx="100" cy="100" r="88" class="arc" id="skArc"/></svg></div>
      <div class="limbo-out num" id="skOut" aria-live="polite">1.00×</div>
      <div class="limbo-target" id="skTarget"></div>
    </div>`;
  const out = $("#skOut", stage), tgt = $("#skTarget", stage), arc = $("#skArc", stage);
  const CIRC = 2 * Math.PI * 88;
  arc.style.strokeDasharray = CIRC;
  arc.style.strokeDashoffset = CIRC;

  const t = makeTicket(ticketBox, {
    id: "strike",
    label: "Strike",
    controls: `
      <div class="row2">
        <div class="field"><label for="skT">Target</label><div class="igroup"><input class="input" id="skT" inputmode="decimal" value="2.00"><span class="unit">×</span></div></div>
        <div class="field"><label for="skC">Win chance</label><div class="igroup"><input class="input" id="skC" inputmode="decimal" value="49.50"><span class="unit">%</span></div></div>
      </div>
      <div class="quick" role="group" aria-label="Quick targets">${[1.5, 2, 5, 10, 100].map((v) => `<button type="button" class="chip" data-t="${v}" data-lockable>${fmtMult(v)}</button>`).join("")}</div>`,
    profitMult: () => target,
    onBet: async (minor, code) => {
      const tk = await startBet("strike", code, minor, { target });
      const { result } = OUTCOME.strike(tk.floats);
      const win = result >= target;
      await animate(result, win);
      const bet = settleBet(tk, win ? target : 0, { result, target });
      ctx.settled({ ...bet, mult: win ? target : result });
      return { profit: bet.payout - bet.amt };
    },
  });
  const fT = $("#skT", ticketBox), fC = $("#skC", ticketBox);

  const paint = (skip) => {
    if (skip !== fT) fT.value = target.toFixed(2);
    if (skip !== fC) fC.value = chance().toFixed(chance() < 1 ? 4 : 2);
    tgt.innerHTML = `Target <b class="num">${fmtMult(target)}</b>, ${chance().toFixed(chance() < 1 ? 4 : 2)}% to win`;
    ticketBox.querySelectorAll("[data-t]").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.t) === target));
    t.paint();
  };
  fT.addEventListener("input", () => {
    const v = Number(fT.value);
    if (Number.isFinite(v) && v >= 1.01) (target = floor2(clamp(v, 1.01, 1e6))), paint(fT);
  });
  fC.addEventListener("input", () => {
    const v = Number(fC.value);
    if (Number.isFinite(v) && v > 0) (target = floor2(clamp(99 / clamp(v, 0.0001, 98.02), 1.01, 1e6))), paint(fC);
  });
  [fT, fC].forEach((f) => f.addEventListener("blur", () => paint()));
  ticketBox.querySelector(".quick").addEventListener("click", (e) => {
    const b = e.target.closest("[data-t]");
    if (!b || b.disabled) return;
    target = Number(b.dataset.t);
    paint();
  });

  async function animate(result, win) {
    out.classList.remove("w", "l", "result-pop");
    arc.classList.remove("w", "l");
    // The ring fills toward the target; past it, it's full.
    const fill = (m) => (arc.style.strokeDashoffset = CIRC * (1 - clamp(Math.log(m) / Math.log(target), 0, 1)));
    if (!still()) {
      const ms = clamp(260 + Math.log10(result) * 260, 260, 900);
      const t0 = performance.now();
      await new Promise((res) => {
        const step = (now) => {
          const p = Math.min(1, (now - t0) / ms);
          const e = 1 - Math.pow(1 - p, 3);
          const m = Math.exp(Math.log(result) * e);
          out.textContent = fmtMult(m);
          fill(m);
          if (p < 1) requestAnimationFrame(step);
          else res();
        };
        requestAnimationFrame(step);
      });
    }
    out.textContent = fmtMult(result);
    fill(result);
    out.classList.add(win ? "w" : "l", "result-pop");
    arc.classList.add(win ? "w" : "l");
    await wait(90);
  }

  paint();
  return () => t.destroy();
}
