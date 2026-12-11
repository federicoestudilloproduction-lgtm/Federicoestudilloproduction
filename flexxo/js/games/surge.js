// Surge: a comet climbs and the multiplier with it, until it bursts. Cash out before it does.
import { $, fmtMult, still } from "../util.js";
import { makeTicket } from "./ticket.js";
import { startBet, settleBet, show } from "../wallet.js";
import { OUTCOME, floor2 } from "../fair.js";
import { sound } from "../ui.js";

export const rules = `
  <p>Place a bet and the comet launches. The multiplier climbs from 1.00× as it flies. Press <b>Cash out</b> any time to win your bet times the current multiplier. If the comet bursts before you cash out, the bet is lost.</p>
  <p>Set <b>Auto cash out</b> to leave by itself at a multiplier you choose. The burst point is fixed by your seeds before launch: the chance of reaching a multiplier x is 99% ÷ x.</p>
  <p class="muted">Leaving the page mid-flight cashes you out at the multiplier shown.</p>`;

const RATE = 0.11; // growth per second: 2× at about 6.3 s, 10× at about 21 s
const multAt = (ms) => Math.exp((RATE * ms) / 1000);
const MARKS = [1.2, 1.5, 2, 3, 5, 10, 20, 50, 100, 250, 500, 1000];
const GO = [71, 234, 91], DOWN = [242, 71, 79], GOLD = [242, 201, 76];

export function mount({ stage, ticketBox, ctx }) {
  stage.innerHTML = `<div class="crash-stage">
      <canvas id="sgCv" aria-hidden="true"></canvas>
      <div class="crash-mult num" id="sgMult">1.00×</div>
      <div class="crash-note" id="sgNote" aria-live="polite">Place a bet to launch.</div>
    </div>`;
  const cv = $("#sgCv", stage), g = cv.getContext("2d"), multEl = $("#sgMult", stage), note = $("#sgNote", stage);
  let W = 0, H = 0, dpr = 1;
  const fit = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = cv.clientWidth;
    H = cv.clientHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  };
  const ro = new ResizeObserver(fit);
  ro.observe(cv);
  fit();

  // Scene state
  const stars = [...Array(140)].map(() => ({ x: Math.random(), y: Math.random(), z: 0.25 + Math.random() * 0.75 }));
  let sparks = [];
  let phase = "idle"; // idle | fly | bust | cash
  let m = 1;
  let speed = 0.02;
  let cometY = 0.76;
  let phaseAt = performance.now();
  let last = performance.now();
  let flash = 0;

  let round = null; // { tk, point, t0 }
  let starting = false;
  let auto = 2;
  let raf = 0;

  const t = makeTicket(ticketBox, {
    id: "surge",
    autoable: false,
    selfLock: true,
    label: "Launch",
    controls: `<div class="field"><label for="sgAuto"><span>Auto cash out</span><span class="faint">Optional</span></label>
      <div class="igroup"><input class="input" id="sgAuto" inputmode="decimal" value="2.00" aria-describedby="sgAutoHint"><span class="unit">×</span></div>
      <span class="hint" id="sgAutoHint">Leave empty to cash out yourself.</span></div>
      <div class="quick" role="group" aria-label="Quick auto cash out">${[1.5, 2, 3, 10].map((v) => `<button type="button" data-auto="${v}" data-lockable>${fmtMult(v)}</button>`).join("")}</div>`,
    profitMult: () => auto || null,
    onBet: async (minor, code) => {
      if (round) return cashOut(), null;
      if (starting) return null;
      starting = true;
      try {
        const tk = await startBet("surge", code, minor, { auto: auto || null });
        begin(tk, OUTCOME.surge(tk.floats).point);
      } finally {
        starting = false;
      }
      return null;
    },
  });
  const autoIn = $("#sgAuto", ticketBox);
  const paintAuto = () => ticketBox.querySelectorAll("[data-auto]").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.auto) === auto));
  autoIn.addEventListener("input", () => {
    const raw = autoIn.value.trim();
    const v = Number(raw);
    auto = raw === "" ? 0 : Number.isFinite(v) && v >= 1.01 ? floor2(v) : auto;
    paintAuto();
    t.paint();
  });
  autoIn.addEventListener("blur", () => (autoIn.value = auto ? auto.toFixed(2) : ""));
  ticketBox.querySelector("[aria-label='Quick auto cash out']").addEventListener("click", (e) => {
    const b = e.target.closest("[data-auto]");
    if (!b || b.disabled) return;
    auto = Number(b.dataset.auto);
    autoIn.value = auto.toFixed(2);
    paintAuto();
    t.paint();
  });
  paintAuto();

  function setPhase(p) {
    phase = p;
    phaseAt = performance.now();
  }

  function burst(color, n, power) {
    const cx = 0.5, cy = cometY;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.15 + Math.random() * 0.6) * power;
      sparks.push({ x: cx, y: cy, vx: Math.cos(a) * v * (H / Math.max(W, 1)), vy: Math.sin(a) * v, life: 0.7 + Math.random() * 0.7, age: 0, c: color, r: 1.5 + Math.random() * 2.5 });
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const calm = still();

    // Game clock
    if (round) {
      m = floor2(multAt(now - round.t0));
      if (auto && m >= auto && auto <= round.point) finish("cash", auto);
      else if (m >= round.point) finish("bust", round.point);
      else {
        multEl.textContent = fmtMult(m);
        t.setButton(`Cash out ${show(round.tk.cur, Math.floor(round.tk.amt * m))}`);
      }
    }

    // Motion targets for each phase
    const since = (now - phaseAt) / 1000;
    const want = phase === "fly" ? 0.06 + Math.log(m) * 0.32 : phase === "bust" ? 0.03 : phase === "cash" ? Math.max(0.03, speed * 0.97) : 0.02;
    speed += (want - speed) * Math.min(1, dt * 3);
    const yWant = phase === "fly" ? 0.44 + 0.32 * Math.exp(-since / 1.4) : phase === "idle" ? 0.74 + Math.sin(now / 700) * 0.008 : cometY;
    cometY += (yWant - cometY) * Math.min(1, dt * 4);
    flash = Math.max(0, flash - dt * 2.2);

    // Draw
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    // Stars stream past; faster flight stretches them into streaks.
    for (const s of stars) {
      if (!calm) s.y += speed * s.z * dt * 3;
      if (s.y > 1.02) (s.y -= 1.04), (s.x = Math.random());
      const len = Math.max(1, speed * s.z * 90);
      g.strokeStyle = `rgba(255,255,255,${0.12 + s.z * 0.45})`;
      g.lineWidth = s.z * 1.6;
      g.beginPath();
      g.moveTo(s.x * W, s.y * H);
      g.lineTo(s.x * W, s.y * H - len);
      g.stroke();
    }

    // Altitude marks pass by on the right as the multiplier climbs.
    const K = H * 0.42; // pixels per unit of log(multiplier)
    const cy = cometY * H;
    g.font = "italic 700 12px Archivo, sans-serif";
    g.textAlign = "right";
    for (const mk of MARKS) {
      const y = cy - (Math.log(mk) - Math.log(Math.max(1, m))) * K;
      if (y < -20 || y > H + 20) continue;
      const passed = mk <= m;
      g.fillStyle = passed ? "rgba(71,234,91,.75)" : "rgba(255,255,255,.4)";
      g.fillText(fmtMult(mk), W - 16, y + 4);
      g.fillRect(W - 64, y, 12, 1.5);
    }
    if (auto && phase !== "bust") {
      const y = cy - (Math.log(auto) - Math.log(Math.max(1, m))) * K;
      if (y > -10 && y < H + 10) {
        g.setLineDash([6, 8]);
        g.strokeStyle = "rgba(242,201,76,.55)";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(24, y);
        g.lineTo(W - 72, y);
        g.stroke();
        g.setLineDash([]);
        g.textAlign = "left";
        g.fillStyle = "rgba(242,201,76,.85)";
        g.fillText(`Auto ${fmtMult(auto)}`, 24, y - 8);
        g.textAlign = "right";
      }
    }

    // The comet and its trail
    const cx = W / 2 + (phase === "fly" && !calm ? Math.sin(now / 420) * 6 : 0);
    if (phase !== "bust") {
      if (!calm && (phase === "fly" || phase === "cash")) {
        for (let i = 0; i < 3; i++) sparks.push({ x: cx / W + (Math.random() - 0.5) * 0.012, y: cometY + 0.02, vx: (Math.random() - 0.5) * 0.04, vy: 0.25 + speed * 2 + Math.random() * 0.2, life: 0.45 + Math.random() * 0.4, age: 0, c: phase === "cash" ? GOLD : GO, r: 1.5 + Math.random() * 3 });
      }
      const col = phase === "cash" ? GOLD : GO;
      const rr = 15 + (phase === "fly" ? Math.min(8, Math.log(m) * 4) : 0);
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, rr * 4);
      glow.addColorStop(0, `rgba(${col},.55)`);
      glow.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = glow;
      g.beginPath();
      g.arc(cx, cy, rr * 4, 0, Math.PI * 2);
      g.fill();
      const core = g.createRadialGradient(cx - rr * 0.3, cy - rr * 0.35, 1, cx, cy, rr);
      core.addColorStop(0, "#ffffff");
      core.addColorStop(0.45, `rgb(${col.map((v) => Math.min(255, v + 90))})`);
      core.addColorStop(1, `rgb(${col})`);
      g.fillStyle = core;
      g.beginPath();
      g.arc(cx, cy, rr, 0, Math.PI * 2);
      g.fill();
    }
    if (phase === "idle") {
      const pad = g.createLinearGradient(0, cy + 22, 0, cy + 40);
      pad.addColorStop(0, "rgba(255,255,255,.16)");
      pad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = pad;
      g.beginPath();
      g.ellipse(cx, cy + 26, 46, 8, 0, 0, Math.PI * 2);
      g.fill();
    }

    // Sparks
    g.globalCompositeOperation = "lighter";
    sparks = sparks.filter((p) => (p.age += dt) < p.life);
    for (const p of sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += dt * 0.05;
      const a = 1 - p.age / p.life;
      g.fillStyle = `rgba(${p.c},${(a * 0.85).toFixed(3)})`;
      g.beginPath();
      g.arc(p.x * W, p.y * H, p.r * (0.4 + a * 0.6), 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";
    if (flash > 0) {
      g.fillStyle = `rgba(242,71,79,${(flash * 0.18).toFixed(3)})`;
      g.fillRect(0, 0, W, H);
    }
    if (phase !== "idle" && !round && since > 1.6) setPhase("idle");

    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function begin(tk, point) {
    round = { tk, point, t0: performance.now() };
    m = 1;
    setPhase("fly");
    t.lock(true, { soft: true });
    multEl.classList.remove("crashed", "cashed", "result-pop");
    note.className = "crash-note";
    note.textContent = auto ? `Auto cash out at ${fmtMult(auto)}` : "Cash out before it bursts.";
    sound("bet");
    if (!still()) burst(GO, 26, 0.35);
  }

  function cashOut() {
    if (!round) return;
    const now = floor2(multAt(performance.now() - round.t0));
    if (now >= round.point) finish("bust", round.point);
    else finish("cash", Math.max(1, now));
  }

  function finish(kind, at) {
    const r = round;
    round = null;
    const bust = kind === "bust";
    m = bust ? r.point : at;
    setPhase(bust ? "bust" : "cash");
    if (!still()) {
      if (bust) burst(DOWN, 90, 1), burst([255, 255, 255], 20, 0.6), (flash = 1);
      else burst(GOLD, 40, 0.55);
    }
    multEl.textContent = fmtMult(m);
    multEl.classList.add(bust ? "crashed" : "cashed", "result-pop");
    const bet = settleBet(r.tk, bust ? 0 : at, { point: r.point, cashedAt: bust ? null : at });
    note.className = `crash-note${bust ? " l" : " w"}`;
    note.textContent = bust ? `Burst at ${fmtMult(r.point)}.` : `Cashed out at ${fmtMult(at)}. It burst at ${fmtMult(r.point)}.`;
    if (bust) ctx.shake(stage);
    ctx.settled({ ...bet, mult: m });
    t.lock(false);
    t.setButton("Launch");
    t.paint();
  }

  return () => {
    if (round) cashOut();
    cancelAnimationFrame(raf);
    ro.disconnect();
    t.destroy();
  };
}
