// The deposit and withdraw dialog.
import { state, update } from "./store.js";
import { esc, icon, fmtUsd } from "./util.js";
import { CURRENCIES, cur, coinIcon, toMinor, fromMinor, fmtAmt, usdOf, minorFromUsd, prices, inputAmt } from "./currency.js";
import { balance, deposit, withdraw, withdrawFee, depositRoom, provider } from "./wallet.js";
import { openModal, closeModal, setModalTitle, toast, sound } from "./ui.js";

const QUICK = [10, 25, 50, 100, 250];

export function openWallet(tab = "deposit", code = state.currency) {
  if (!state.user) {
    import("./auth.js").then((m) => m.openAuth("create"));
    return;
  }
  let mode = tab;
  let c = code;
  openModal({
    title: "Wallet",
    wide: true,
    body: `<div class="tabs" role="group" aria-label="Wallet action">
        <button type="button" data-tab="deposit" aria-pressed="${mode === "deposit"}">${icon("arrow-down", "sm")}Deposit</button>
        <button type="button" data-tab="withdraw" aria-pressed="${mode === "withdraw"}">${icon("arrow-up", "sm")}Withdraw</button>
      </div><div id="wBody"></div>`,
    mount(b) {
      const box = b.querySelector("#wBody");
      const draw = () => {
        box.innerHTML = mode === "deposit" ? depositHtml(c) : withdrawHtml(c);
        box.firstElementChild?.classList.add("m-swap");
        (mode === "deposit" ? bindDeposit : bindWithdraw)(box, c, (next) => ((c = next), draw()));
      };
      b.querySelector(".tabs").addEventListener("click", (e) => {
        const t = e.target.closest("[data-tab]");
        if (!t) return;
        mode = t.dataset.tab;
        b.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-pressed", x === t));
        draw();
      });
      draw();
    },
  });
}

const picker = (c) => `<div class="field"><span class="lbl">Currency</span><div class="method" role="group" aria-label="Currency">${CURRENCIES.map(
  (x) => `<button type="button" data-cur="${x.code}" aria-pressed="${x.code === c}">${coinIcon(x.code, "lg")}${x.code}</button>`
).join("")}</div></div>`;

function rateLine(c) {
  if (c === "USD") return "";
  const live = prices.source === "live";
  return `<p class="prices-note"><span class="dot ${live ? "live" : "off"}"></span>1 ${c} = ${fmtUsd(prices.usd[c])} ${live ? "(live price)" : "(an estimate while live prices can't be reached)"}</p>`;
}

const demoNote = `<div class="note">${icon("info")}<span>Demo mode: Flexxo isn't connected to a payment provider yet, so deposits add play money instantly and nothing is charged.</span></div>`;

function depositHtml(c) {
  const room = depositRoom();
  return `<div>
    ${picker(c)}
    <div class="field"><label for="dAmt"><span>Amount</span><span id="dUsd" class="faint"></span></label>
      <div class="igroup"><input class="input" id="dAmt" inputmode="decimal" autocomplete="off" value="${inputAmt(c, c === "USD" || c === "USDT" ? toMinor(c, 25) : minorFromUsd(c, 25))}"><span class="unit">${c}</span></div>
      <span class="err" id="dErr" role="alert"></span></div>
    <div class="quick" role="group" aria-label="Quick amounts">${QUICK.map((u) => `<button type="button" data-usd="${u}">$${u}</button>`).join("")}</div>
    ${rateLine(c)}
    ${room !== Infinity ? `<p class="prices-note">${icon("buoy", "sm")}Your daily deposit limit leaves ${fmtUsd(room)} for today.</p>` : ""}
    ${provider.live ? "" : demoNote}
    <button class="btn go lg block" type="button" id="dGo">Deposit</button>
  </div>`;
}

function bindDeposit(box, c, setCur) {
  const amt = box.querySelector("#dAmt"), usd = box.querySelector("#dUsd"), err = box.querySelector("#dErr"), btn = box.querySelector("#dGo");
  box.querySelector(".method").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cur]");
    if (b) setCur(b.dataset.cur);
  });
  const read = () => {
    const v = Number(amt.value.replace(/,/g, ""));
    const m = Number.isFinite(v) && v > 0 ? toMinor(c, v) : 0;
    usd.textContent = c === "USD" ? "" : m ? "≈ " + fmtUsd(usdOf(c, m)) : "";
    btn.textContent = m ? `Deposit ${fmtAmt(c, m)}${c === "USD" ? "" : " " + c}` : "Deposit";
    return m;
  };
  amt.addEventListener("input", () => {
    err.textContent = "";
    amt.removeAttribute("aria-invalid");
    read();
  });
  box.querySelector(".quick").addEventListener("click", (e) => {
    const b = e.target.closest("[data-usd]");
    if (!b) return;
    const u = Number(b.dataset.usd);
    amt.value = inputAmt(c, c === "USD" || c === "USDT" ? toMinor(c, u) : minorFromUsd(c, u));
    read();
  });
  btn.addEventListener("click", async () => {
    const m = read();
    if (!m) {
      err.textContent = "Enter an amount to deposit.";
      amt.setAttribute("aria-invalid", "true");
      return amt.focus();
    }
    btn.disabled = true;
    btn.innerHTML = `<span class="spin"></span>Adding funds`;
    try {
      await deposit(c, m, c === "USD" ? "Card (demo)" : `${c} (demo)`);
      sound("win");
      done(box, "Funds added", `${fmtAmt(c, m)}${c === "USD" ? "" : " " + c} is in your balance.`, c);
    } catch (e) {
      btn.disabled = false;
      read();
      if (e.message !== "account") err.textContent = e.message;
    }
  });
  read();
}

function withdrawHtml(c) {
  const k = cur(c);
  const have = balance(c);
  return `<div>
    ${picker(c)}
    <div class="field"><label for="wAmt"><span>Amount</span><span class="faint">Available ${fmtAmt(c, have)}${c === "USD" ? "" : " " + c}</span></label>
      <div class="igroup"><input class="input" id="wAmt" inputmode="decimal" autocomplete="off" placeholder="0.00"><span class="unit">${c}</span><button type="button" class="addon" id="wMax">Max</button></div>
      <span class="err" id="wErr" role="alert"></span></div>
    ${c === "USD"
      ? `<p class="prices-note">${icon("info", "sm")}Dollar withdrawals go back to the card or bank you deposited from.</p>`
      : `<div class="field"><label for="wAddr">Your ${esc(k.name)} address</label>
          <input class="input" id="wAddr" autocomplete="off" spellcheck="false" placeholder="${c === "BTC" ? "bc1…" : c === "ETH" || c === "USDT" ? "0x…" : c === "LTC" ? "ltc1…" : c === "DOGE" ? "D…" : ""}">
          <span class="err" id="aErr" role="alert"></span></div>`}
    <div class="sum" id="wSum"></div>
    ${rateLine(c)}
    ${provider.live ? "" : `<div class="note">${icon("info")}<span>Demo mode: withdrawals are recorded and marked complete, but nothing is sent.</span></div>`}
    <button class="btn go lg block" type="button" id="wGo">Withdraw</button>
  </div>`;
}

function bindWithdraw(box, c, setCur) {
  const amt = box.querySelector("#wAmt"), err = box.querySelector("#wErr"), btn = box.querySelector("#wGo"), sum = box.querySelector("#wSum");
  const addr = box.querySelector("#wAddr"), aErr = box.querySelector("#aErr");
  const fee = withdrawFee(c);
  box.querySelector(".method").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cur]");
    if (b) setCur(b.dataset.cur);
  });
  const read = () => {
    const v = Number(amt.value.replace(/,/g, ""));
    const m = Number.isFinite(v) && v > 0 ? toMinor(c, v) : 0;
    const get = Math.max(0, m - fee);
    sum.innerHTML = m
      ? `<div><span>Network fee</span><b>${fee ? fmtAmt(c, fee) + (c === "USD" ? "" : " " + c) : "None"}</b></div><div><span>You receive</span><b>${fmtAmt(c, get)}${c === "USD" ? "" : " " + c}${c === "USD" ? "" : ` <span class="faint">(${fmtUsd(usdOf(c, get))})</span>`}</b></div>`
      : "";
    btn.textContent = m ? `Withdraw ${fmtAmt(c, m)}${c === "USD" ? "" : " " + c}` : "Withdraw";
    return m;
  };
  amt.addEventListener("input", () => ((err.textContent = ""), amt.removeAttribute("aria-invalid"), read()));
  addr?.addEventListener("input", () => {
    aErr.textContent = "";
    addr.removeAttribute("aria-invalid");
  });
  addr?.addEventListener("blur", () => {
    if (addr.value.trim() && !cur(c).addr.test(addr.value.trim())) {
      aErr.textContent = `That doesn't look like a ${cur(c).name} address.`;
      addr.setAttribute("aria-invalid", "true");
    }
  });
  box.querySelector("#wMax").addEventListener("click", () => {
    amt.value = inputAmt(c, balance(c));
    read();
  });
  btn.addEventListener("click", async () => {
    const m = read();
    if (!m) {
      err.textContent = balance(c) ? "Enter an amount to withdraw." : `You have no ${c} to withdraw.`;
      amt.setAttribute("aria-invalid", "true");
      return amt.focus();
    }
    btn.disabled = true;
    btn.innerHTML = `<span class="spin"></span>Sending`;
    try {
      await withdraw(c, m, addr ? addr.value : "");
      sound("click");
      done(box, "Withdrawal sent", `${fmtAmt(c, m)}${c === "USD" ? "" : " " + c} is on its way. You'll see it marked complete in your wallet in a few seconds.`, c);
    } catch (e) {
      btn.disabled = false;
      read();
      if (e.message === "account") return;
      if (/address/.test(e.message) && aErr) {
        aErr.textContent = e.message;
        addr.setAttribute("aria-invalid", "true");
        addr.focus();
      } else err.textContent = e.message;
    }
  });
  read();
}

function done(box, title, text, c) {
  setModalTitle(title);
  box.innerHTML = `<div class="m-swap" style="justify-items:center;text-align:center;padding:12px 0">
    <span class="done-mark">${icon("check")}</span>
    <h2>${esc(title)}</h2><p class="muted" style="max-width:40ch">${esc(text)}</p>
    <p class="num" style="font-size:28px">${fmtAmt(c, balance(c))}${c === "USD" ? "" : " " + c}</p><p class="faint" style="margin-top:-12px">New ${c} balance</p>
    <div class="hero-acts" style="justify-content:center"><a class="btn go" href="#lobby" id="doneGo">Play a game</a><a class="btn" href="#wallet" id="doneW">View wallet</a></div>
  </div>`;
  box.querySelectorAll("#doneGo, #doneW").forEach((a) => a.addEventListener("click", () => closeModal()));
  update((s) => (s.currency = c));
}
