// The bet ticket every game shares: amount, ½ and 2×, profit on win, the bet
// button, and automatic betting for games that settle at once.
import { state, subscribe } from "../store.js";
import { $, icon, fmtUsd, wait } from "../util.js";
import { toMinor, fromMinor, inputAmt, usdOf, fmtAmt } from "../currency.js";
import { balance, defaultBet, show } from "../wallet.js";
import { game } from "./registry.js";

const remembered = {};

export function makeTicket(box, { id, controls = "", autoable = true, label = "Place bet", profitMult = () => null, onBet, selfLock = false }) {
  let code = state.currency;
  let mode = "manual";
  let auto = false;
  let busy = false;
  box.innerHTML = `
    <div class="ticket-head"><b>Bet ticket</b><span>${game(id).name}</span></div>
    ${autoable ? `<div class="seg" role="group" aria-label="Betting mode"><button type="button" data-mode="manual" aria-pressed="true">Manual</button><button type="button" data-mode="auto" aria-pressed="false">Auto</button></div>` : ""}
    <div class="field"><label for="tAmt"><span>Bet amount</span><span class="usd" id="tUsd"></span></label>
      <div class="igroup"><input class="input" id="tAmt" inputmode="decimal" autocomplete="off" aria-describedby="tErr"><span class="unit" id="tCoin"></span><button type="button" class="addon" data-x="0.5" aria-label="Halve the bet">½</button><button type="button" class="addon" data-x="2" aria-label="Double the bet">2×</button></div>
    </div>
    ${controls}
    <div id="autoBox" class="field" hidden>
      <div class="row2">
        <div class="field"><label for="aN">Number of bets</label><input class="input" id="aN" inputmode="numeric" value="10"></div>
        <div class="field"><label for="aDelay">Speed</label><div class="select"><select class="input" id="aDelay"><option value="500">Steady</option><option value="200" selected>Quick</option><option value="40">Fast</option></select></div></div>
      </div>
      <div class="row2">
        <div class="field"><label for="aWin">Stop at profit</label><input class="input" id="aWin" inputmode="decimal" placeholder="Off"></div>
        <div class="field"><label for="aLoss">Stop at loss</label><input class="input" id="aLoss" inputmode="decimal" placeholder="Off"></div>
      </div>
    </div>
    <div class="profit"><span>Profit on win</span><b class="num" id="tProfit"></b></div>
    <button type="button" class="btn go lg block betbtn" id="tBet">${label}</button>
    <span class="err" id="tErr" role="alert"></span>
    <p class="faint" style="font-size:13px" id="tBal"></p>`;

  const amt = $("#tAmt", box), usd = $("#tUsd", box), btn = $("#tBet", box), err = $("#tErr", box), profit = $("#tProfit", box);
  const setCoin = () => ($("#tCoin", box).textContent = code);
  const startAmt = () => remembered[code] ?? defaultBet(code);
  setCoin();
  amt.value = inputAmt(code, startAmt());

  const read = () => {
    const v = Number(String(amt.value).replace(/,/g, ""));
    return Number.isFinite(v) && v >= 0 ? toMinor(code, v) : NaN;
  };
  const paint = () => {
    const m = read();
    usd.textContent = Number.isFinite(m) && code !== "USD" ? "≈ " + fmtUsd(usdOf(code, m)) : "";
    const pm = profitMult();
    profit.textContent = Number.isFinite(m) && pm ? show(code, Math.floor(m * pm) - m, { sign: true }) : "—";
    $("#tBal", box).textContent = state.user ? `Balance ${fmtAmt(code, balance(code))}${code === "USD" ? "" : " " + code}` : "";
  };
  const fail = (msg) => {
    err.textContent = msg || "";
    if (msg) amt.setAttribute("aria-invalid", "true");
    else amt.removeAttribute("aria-invalid");
  };
  amt.addEventListener("input", () => {
    fail("");
    const m = read();
    if (Number.isFinite(m)) remembered[code] = m;
    paint();
  });
  amt.addEventListener("blur", () => {
    const m = read();
    if (Number.isFinite(m)) amt.value = inputAmt(code, m);
  });
  box.addEventListener("click", (e) => {
    const x = e.target.closest("[data-x]");
    if (x && !busy) {
      const m = read();
      const next = Math.max(0, Math.floor((Number.isFinite(m) ? m : 0) * Number(x.dataset.x)));
      amt.value = inputAmt(code, Math.min(next, state.user ? Math.max(balance(code), 0) || next : next));
      remembered[code] = read();
      fail("");
      paint();
    }
    const md = e.target.closest("[data-mode]");
    if (md && !auto) {
      mode = md.dataset.mode;
      box.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b === md));
      $("#autoBox", box).hidden = mode !== "auto";
      btn.textContent = mode === "auto" ? "Start autobet" : label;
    }
  });

  const once = async () => {
    const m = read();
    if (!Number.isFinite(m)) {
      fail("Enter a bet amount, such as 1.00.");
      amt.focus();
      return null;
    }
    fail("");
    if (!auto && !selfLock) lock(true);
    try {
      return await onBet(m, code);
    } catch (e) {
      if (e.message !== "account") fail(e.message);
      if (selfLock) lock(false);
      return null;
    } finally {
      if (!auto && !selfLock) lock(false);
    }
  };

  const runAuto = async () => {
    const n = Math.max(1, Math.min(1000, parseInt($("#aN", box).value, 10) || 10));
    const stopWin = toMinor(code, Number($("#aWin", box).value) || 0);
    const stopLoss = toMinor(code, Number($("#aLoss", box).value) || 0);
    const delay = Number($("#aDelay", box).value) || 200;
    auto = true;
    btn.textContent = "Stop autobet";
    btn.classList.remove("go");
    btn.classList.add("danger");
    let net = 0;
    for (let i = 0; i < n && auto; i++) {
      $("#aN", box).value = n - i;
      const r = await once();
      if (!r) break;
      net += r.profit;
      if (stopWin && net >= stopWin) break;
      if (stopLoss && -net >= stopLoss) break;
      await wait(delay);
    }
    $("#aN", box).value = n;
    auto = false;
    btn.classList.add("go");
    btn.classList.remove("danger");
    btn.textContent = "Start autobet";
    lock(false);
  };

  // A soft lock disables the fields but keeps the bet button live, for games
  // whose button changes job mid-round (cash out, hit).
  const lock = (on, { soft = false } = {}) => {
    busy = on && !soft;
    box.querySelectorAll("input, select, .addon, [data-mode], [data-lockable]").forEach((x) => (x.disabled = on));
  };

  btn.addEventListener("click", async () => {
    if (auto) {
      auto = false;
      return;
    }
    if (busy) return;
    if (mode === "auto") {
      lock(true);
      btn.disabled = false;
      return runAuto();
    }
    await once();
  });

  const keys = (e) => {
    if (!state.prefs.hotkeys || e.code !== "Space" || e.target.closest("input, select, textarea, button, a")) return;
    e.preventDefault();
    btn.click();
  };
  document.addEventListener("keydown", keys);

  const stop = subscribe(() => {
    if (state.currency !== code) {
      code = state.currency;
      setCoin();
      amt.value = inputAmt(code, startAmt());
      fail("");
    }
    paint();
  });
  paint();

  return {
    box,
    btn,
    amount: read,
    code: () => code,
    paint,
    fail,
    lock,
    get busy() {
      return busy;
    },
    setButton(text, { go = true, disabled = false } = {}) {
      btn.textContent = text;
      btn.classList.toggle("go", go);
      btn.disabled = disabled;
    },
    destroy() {
      auto = false;
      stop();
      document.removeEventListener("keydown", keys);
    },
  };
}
