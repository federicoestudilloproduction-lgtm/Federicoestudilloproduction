// Cascade: a ball drops through rows of pegs into a bucket. The edges pay most.
import { $, fmtMult, still, wait } from "../util.js";
import { makeTicket } from "./ticket.js";
import { startBet, settleBet } from "../wallet.js";
import { OUTCOME } from "../fair.js";
import { CASCADE } from "./cascade-tables.js";
import { sound } from "../ui.js";

export const rules = `
  <p>Pick how many rows of pegs (8 to 16) and a risk level, then drop. At each row the ball goes left or right, each with an even chance, and lands in a bucket at the bottom. The bucket's multiplier is your payout.</p>
  <p>The middle buckets are the most likely and pay the least. Higher risk empties the middle and raises the edges; more rows make the edges rarer and bigger. Every table returns about 98.8% over time.</p>
  <p class="muted">Each left or right comes from your seeds, one number per row.</p>`;

const W = 640;
const mix = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
};
// Bucket colours run from a deep green in the middle to gold at the edges.
const shade = (t) => (t < 0.5 ? mix("#1f4a29", "#47ea5b", t * 2) : mix("#47ea5b", "#f2c94c", (t - 0.5) * 2));

export function mount({ stage, ticketBox, ctx }) {
  let rows = 12;
  let risk = "medium";
  let pegs = [];
  let geo = null;

  stage.innerHTML = `<div class="plinko">
      <svg id="cBoard" aria-hidden="true"></svg>
      <div class="buckets" id="cBuckets"></div>
      <p class="plinko-last faint" id="cLast" aria-live="polite"></p>
    </div>`;
  const svg = $("#cBoard", stage), buckets = $("#cBuckets", stage), last = $("#cLast", stage);

  const t = makeTicket(ticketBox, {
    id: "cascade",
    label: "Drop ball",
    controls: `
      <div class="field"><span class="lbl">Risk</span><div class="seg" role="group" aria-label="Risk">${["low", "medium", "high"].map((r) => `<button type="button" data-risk="${r}" aria-pressed="${r === risk}" data-lockable>${r[0].toUpperCase() + r.slice(1)}</button>`).join("")}</div></div>
      <div class="field"><label for="cRows"><span>Rows</span><span class="faint" id="cTop"></span></label><div class="select"><select class="input" id="cRows">${[8, 9, 10, 11, 12, 13, 14, 15, 16].map((n) => `<option${n === rows ? " selected" : ""}>${n}</option>`).join("")}</select></div></div>`,
    profitMult: () => null,
    onBet: async (minor, code) => {
      const tk = await startBet("cascade", code, minor, { rows, risk });
      const res = OUTCOME.cascade(tk.floats, { rows, risk });
      await drop(res.path);
      const bet = settleBet(tk, res.mult, { path: res.path, slot: res.slot });
      hit(res.slot);
      ctx.settled(bet);
      last.innerHTML = `Landed in bucket ${res.slot + 1} of ${rows + 1}: <b class="num">${fmtMult(res.mult)}</b>`;
      return { profit: bet.payout - bet.amt };
    },
  });

  function build() {
    const s = W / (rows + 2);
    const top = s * 0.9;
    const H = top + (rows - 1) * s + s * 0.9;
    geo = { s, top, H };
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    pegs = [];
    let html = "";
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let j = 0; j < r + 3; j++) {
        const x = W / 2 + (j - (r + 2) / 2) * s;
        const y = top + r * s;
        html += `<circle class="peg" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(s * 0.1).toFixed(1)}"/>`;
        row.push([x, y]);
      }
      pegs.push(row);
    }
    svg.innerHTML = `<defs><radialGradient id="cBall" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d9ffe0"/><stop offset=".35" stop-color="#47ea5b"/><stop offset="1" stop-color="#1f9c31"/></radialGradient></defs><g id="cPegs">${html}</g><g id="cBalls"></g>`;
    const table = CASCADE[risk][rows];
    buckets.style.gridTemplateColumns = `repeat(${rows + 1}, minmax(0, 1fr))`;
    buckets.style.paddingInline = `${100 / (2 * (rows + 2))}%`;
    buckets.innerHTML = table
      .map((m, i) => {
        const k = Math.abs(i - rows / 2) / (rows / 2);
        return `<span class="bucket${k < 0.5 ? " lo" : ""}" style="background:${shade(k)}">${m >= 100 ? Math.round(m) : m}×</span>`;
      })
      .join("");
    $("#cTop", ticketBox).textContent = `Edges pay ${fmtMult(table[0])}`;
  }

  function hit(slot) {
    const b = buckets.children[slot];
    if (!b) return;
    b.classList.remove("hit");
    void b.offsetWidth;
    b.classList.add("hit");
  }

  // Moves one ball peg to peg; resolves when it lands.
  function drop(path) {
    if (still()) return wait(0);
    const { s, top, H } = geo;
    const layer = svg.querySelector("#cBalls");
    const ball = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    ball.setAttribute("r", (s * 0.24).toFixed(1));
    ball.setAttribute("fill", "url(#cBall)");
    ball.setAttribute("class", "ball");
    layer.appendChild(ball);
    // Waypoints: above the board, then each peg the ball touches, then the bucket.
    const pts = [[W / 2, top - s * 1.1]];
    let right = 0;
    for (let k = 0; k < rows; k++) {
      pts.push([W / 2 + (right - k / 2) * s, top + k * s - s * 0.32]);
      right += path[k];
    }
    pts.push([W / 2 + (right - rows / 2) * s, H - s * 0.1]);
    const seg = rows > 12 ? 66 : 78;
    const t0 = performance.now();
    return new Promise((res) => {
      let lastK = -1;
      const step = (now) => {
        const e = (now - t0) / seg;
        const k = Math.min(pts.length - 2, Math.floor(e));
        const p = Math.min(1, e - k);
        const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
        const hop = k === 0 ? 0 : s * 0.38;
        ball.setAttribute("cx", (x0 + (x1 - x0) * p).toFixed(1));
        ball.setAttribute("cy", (y0 + (y1 - y0) * p * p - hop * Math.sin(Math.PI * p) * (1 - p)).toFixed(1));
        if (k !== lastK && k > 0 && k <= rows) {
          lastK = k;
          const row = pegs[k - 1];
          const peg = svg.querySelectorAll("#cPegs circle")[pegIndex(k - 1, pts[k][0])];
          if (peg) {
            peg.classList.remove("lit");
            void peg.getBBox();
            peg.classList.add("lit");
          }
          if (row) sound("tick");
        }
        if (e < pts.length - 1) requestAnimationFrame(step);
        else {
          ball.classList.add("land");
          setTimeout(() => ball.remove(), 260);
          res();
        }
      };
      requestAnimationFrame(step);
    });
  }
  const pegIndex = (r, x) => {
    let n = 0;
    for (let i = 0; i < r; i++) n += i + 3;
    return n + Math.round((x - W / 2) / geo.s + (r + 2) / 2);
  };

  ticketBox.querySelector('[aria-label="Risk"]').addEventListener("click", (e) => {
    const b = e.target.closest("[data-risk]");
    if (!b || b.disabled) return;
    risk = b.dataset.risk;
    b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    build();
  });
  $("#cRows", ticketBox).addEventListener("change", (e) => {
    rows = Number(e.target.value);
    build();
  });

  build();
  return () => t.destroy();
}
