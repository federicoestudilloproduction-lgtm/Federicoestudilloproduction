// Creating an account and signing in. Accounts live in this browser only.
import { state, update, resetAll } from "./store.js";
import { esc } from "./util.js";
import { openModal, closeModal, toast } from "./ui.js";
import { openWallet } from "./walletui.js";

const NAME = /^[A-Za-z0-9_]{3,16}$/;

export function openAuth(mode = "create") {
  const known = state.account;
  if (mode === "signin" && !known) mode = "create";
  openModal({
    title: mode === "signin" ? "Sign in" : "Create your account",
    body: mode === "signin" ? signinBody(known) : createBody(),
    mount(b) {
      if (mode === "signin") {
        b.querySelector("#goIn").addEventListener("click", () => {
          update((s) => (s.user = { ...s.account }));
          closeModal();
          toast(`Welcome back, ${state.user.name}`, "Your balance and history are as you left them.");
        });
        b.querySelector("#goNew").addEventListener("click", () => openAuth("create"));
        return;
      }
      const f = b.querySelector("form");
      const name = f.querySelector("#uName");
      const err = f.querySelector("#uErr");
      const check = () => {
        const v = name.value.trim();
        const msg = !v ? "Choose a username." : NAME.test(v) ? "" : "Use 3 to 16 letters, numbers or underscores.";
        err.textContent = msg;
        name.setAttribute("aria-invalid", msg ? "true" : "false");
        return !msg;
      };
      name.addEventListener("blur", () => name.value && check());
      name.addEventListener("input", () => err.textContent && check());
      f.addEventListener("submit", (e) => {
        e.preventDefault();
        const age = f.querySelector("#uAge");
        const ageErr = f.querySelector("#ageErr");
        const ok = check();
        ageErr.textContent = age.checked ? "" : "You need to be 21 or older to play.";
        if (!ok || !age.checked) return (ok ? age : name).focus();
        const v = name.value.trim();
        if (known && known.name !== v) resetAll();
        const user = { name: v, since: known && known.name === v ? known.since : Date.now() };
        update((s) => {
          s.user = user;
          s.account = user;
        });
        closeModal(true);
        toast(`Welcome to Flexxo, ${v}`, "Add funds to start playing.");
        openWallet("deposit");
      });
      name.focus();
    },
  });
}

function createBody() {
  const known = state.account;
  return `<form class="m-swap" novalidate>
    <p class="muted">Flexxo runs on play money. Your account, balance and history are saved in this browser.</p>
    <div class="field"><label for="uName">Username</label>
      <input class="input" id="uName" name="username" autocomplete="username" maxlength="16" spellcheck="false" value="" aria-describedby="uErr uHint">
      <span class="hint" id="uHint">3 to 16 letters, numbers or underscores. Other players never see it.</span>
      <span class="err" id="uErr" role="alert"></span></div>
    <label class="check"><input type="checkbox" id="uAge"> <span>I'm 21 or older, and I understand Flexxo uses play money only.</span></label>
    <span class="err" id="ageErr" role="alert" style="font-size:13px;color:var(--down)"></span>
    ${known ? `<div class="note warn"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg><span>This browser already has an account, <b>${esc(known.name)}</b>. A new name starts over and clears its balance and history.</span></div>` : ""}
    <button class="btn go lg block" type="submit">Create account</button>
  </form>`;
}

function signinBody(known) {
  return `<div class="m-swap">
    <div class="who"><span class="avatar xl">${esc(known.name.slice(0, 1).toUpperCase())}</span><div><h2>${esc(known.name)}</h2><p class="muted">Saved in this browser</p></div></div>
    <button class="btn go lg block" type="button" id="goIn">Continue as ${esc(known.name)}</button>
    <button class="btn ghost block" type="button" id="goNew">Use a different name</button>
  </div>`;
}
