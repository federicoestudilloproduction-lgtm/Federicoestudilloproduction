// Orbit: spin a ring of coloured segments. The one that stops under the pin pays.
import { $, fmtMult, still, wait } from "../util.js";
import { makeTicket } from "./ticket.js";
import { startBet, settleBet } from "../wallet.js";
import { OUTCOME, orbitTable, ORBIT_COLORS, orbitHighColor } from "../fair.js";
import { sound } from "../ui.js";

export const rules = `
  <p>Choose a risk level and how many segments the ring has, then spin. The segment that stops under the pin is your multiplier; dark segments pay nothing.</p>
  <p>Low risk pays small amounts often. Medium spreads 1.5× to 3× around the ring. High risk has one segment that pays big and nothing else. More segments make the high-risk prize larger and rarer. Every setup returns 99% over time.</p>
  <p class="muted">The legend under the ring shows each multiplier and its chance.</p>`;

const R = 100, r = 70;
const colorOf = (m, risk) => (risk === "high" && m > 0 ? orbitHighColor : ORBIT_COLORS[m] || "#2b2b2f");

export function mount({ stage, ticketBox, ctx }) {
  let risk = "medium";
  let segments = 20;
  let rot = 0;

  stage.innerHTML = `<div style="display:grid;justify-items:center;width:100%">
      <div class="wheel" id="oWheel">
        <svg class="pin" viewBox="0 0 26 30" aria-hidden="true"><path d="M13 30 2 6a11 11 0 1 1 22 0z" fill="#f5f5f3"/><circle cx="13" cy="10" r="4" fill="#090909"/></svg>
        <svg class="disc" id="oDisc" viewBox="-110 -110 220 220" aria-hidden="true"></svg>
        <div class="wheel-mid"><div><div class="num" id="oOut">—</div><div class="faint" id="oSub" style="font-size:13px">Spin to play</div></div></div>
      </div>
      <div class="wheel-legend" id="oLegend"></div>
    </div>`;
  const disc = $("#oDisc", stage), out = $("#oOut", stage), sub = $("#oSub", stage), legend = $("#oLegend", stage), wheel = $("#oWheel", stage);

  const t = makeTicket(ticketBox, {
    id: "orbit",
    label: "Spin",
    controls: `
      <div class="field"><span class="lbl">Risk</span><div class="seg" role="group" aria-label="Risk">${["low", "medium", "high"].map((k) => `<button type="button" data-risk="${k}" aria-pressed="${k === risk}" data-lockable>${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div></div>
      <div class="field"><label for="oSeg">Segments</label><div class="select"><select class="input" id="oSeg">${[10, 20, 30, 40, 50].map((n) => `<option${n === segments ? " selected" : ""}>${n}</option>`).join("")}</select></div></div>`,
    profitMult: () => Math.max(...orbitTable(risk, segments)),
    onBet: async (minor, code) => {
      const tk = await startBet("orbit", code, minor, { risk, segments });
      const { index, mult } = OUTCOME.orbit(tk.floats, { risk, segments });
      await spin(index);
      const bet = settleBet(tk, mult, { index });
      show(mult, index);
      ctx.settled(bet);
      return { profit: bet.payout - bet.amt };
    },
  });
  // "Profit on win" shows the most a spin can pay.
  ticketBox.querySelector(".profit span").textContent = "Top prize profit";

  function build() {
    const table = orbitTable(risk, segments);
    const step = (Math.PI * 2) / segments;
    const pt = (rad, a) => `${(rad * Math.sin(a)).toFixed(2)} ${(-rad * Math.cos(a)).toFixed(2)}`;
    disc.innerHTML = `<defs><radialGradient id="oShade" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>
        <linearGradient id="oLight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      <circle r="108" fill="#121418"/><circle r="108" fill="url(#oLight)"/>
      <g id="oSegs">${table
        .map((m, i) => {
          const a0 = i * step, a1 = (i + 1) * step;
          return `<path data-i="${i}" d="M${pt(R, a0)}A${R} ${R} 0 0 1 ${pt(R, a1)}L${pt(r, a1)}A${r} ${r} 0 0 0 ${pt(r, a0)}Z" fill="${colorOf(m, risk)}" stroke="#0e1013" stroke-width="${segments > 30 ? 0.8 : 1.4}"/>`;
        })
        .join("")}</g>
      <circle r="${R}" fill="url(#oShade)"/><circle r="${R + 4}" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1.5"/>`;
    // Legend: each multiplier and how many segments carry it.
    const counts = {};
    table.forEach((m) => (counts[m] = (counts[m] || 0) + 1));
    legend.innerHTML = Object.keys(counts)
      .map(Number)
      .sort((a, b) => a - b)
      .map((m) => `<span data-m="${m}"><i style="background:${colorOf(m, risk)}"></i>${fmtMult(m)}<small class="faint">${((counts[m] / segments) * 100).toFixed(counts[m] / segments < 0.1 ? 1 : 0)}%</small></span>`)
      .join("");
    t.paint();
  }

  // Turns the disc so segment `index` comes to rest under the pin at the top.
  async function spin(index) {
    out.classList.remove("result-pop", "up", "dn");
    sub.textContent = "Spinning…";
    legend.querySelectorAll(".hit").forEach((x) => x.classList.remove("hit"));
    disc.querySelectorAll(".lit").forEach((x) => x.classList.remove("lit"));
    const step = 360 / segments;
    const jitter = (Math.random() - 0.5) * step * 0.6; // where in the segment it stops is only for show
    const want = -((index + 0.5) * step + jitter);
    const now = ((rot % 360) + 360) % 360;
    let delta = (((want - now) % 360) + 360) % 360;
    rot += delta + 360 * 4;
    sound("bet");
    if (still()) {
      disc.style.transition = "none";
      disc.style.transform = `rotate(${rot}deg)`;
      return;
    }
    disc.style.transition = "transform 2.6s cubic-bezier(0.12, 0.62, 0.08, 1)";
    wheel.classList.add("spinning");
    disc.style.transform = `rotate(${rot}deg)`;
    await new Promise((res) => {
      const done = () => (disc.removeEventListener("transitionend", done), res());
      disc.addEventListener("transitionend", done);
      setTimeout(done, 2800);
    });
    wheel.classList.remove("spinning");
    await wait(60);
  }

  function show(mult, index) {
    out.textContent = fmtMult(mult);
    out.classList.add("result-pop");
    if (mult > 1) out.classList.add("up");
    if (mult === 0) out.classList.add("dn");
    sub.textContent = mult === 0 ? "No prize this spin" : mult > 1 ? "Winner" : "Part of your bet back";
    legend.querySelector(`[data-m="${mult}"]`)?.classList.add("hit");
    disc.querySelector(`[data-i="${index}"]`)?.classList.add("lit");
  }

  ticketBox.querySelector('[aria-label="Risk"]').addEventListener("click", (e) => {
    const b = e.target.closest("[data-risk]");
    if (!b || b.disabled) return;
    risk = b.dataset.risk;
    b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    build();
  });
  $("#oSeg", ticketBox).addEventListener("change", (e) => {
    segments = Number(e.target.value);
    build();
  });

  build();
  return () => t.destroy();
}
