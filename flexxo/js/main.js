// Boots the site: router, header, search, background and session checks.
import { state, update, subscribe, flush } from "./store.js";
import { $, $$, esc, icon, tween, replay, wait, fmtUsd, duration } from "./util.js";
import { CURRENCIES, cur, coinIcon, startPrices, onPrices, usdOf } from "./currency.js";
import { initFair, hasCrypto } from "./fair.js";
import { balance, show, refundOpen, settlePending, onNeedAccount, tierOf } from "./wallet.js";
import { toast, openModal, closeModal, initModal, initMenus, toggleMenu, closeMenu } from "./ui.js";
import { GAMES, game, art } from "./games/registry.js";
import { openAuth } from "./auth.js";
import { openWallet } from "./walletui.js";

/* ---------- routes ---------- */
const PAGES = {
  lobby: () => import("./pages/lobby.js"),
  rewards: () => import("./pages/rewards.js"),
  club: () => import("./pages/club.js"),
  fairness: () => import("./pages/fairness.js"),
  profile: () => import("./pages/account.js"),
  wallet: () => import("./pages/account.js"),
  bets: () => import("./pages/account.js"),
  preferences: () => import("./pages/account.js"),
  "safer-play": () => import("./pages/account.js"),
};
const LOBBY_TABS = ["lobby", "instant", "table", "favorites", "recent"];
const TITLES = { lobby: "Games", rewards: "Rewards", club: "Club", fairness: "Fairness", profile: "Profile", wallet: "Wallet", bets: "Bet history", preferences: "Preferences", "safer-play": "Safer play" };
const NAV_OF = { instant: "lobby", table: "lobby", favorites: "lobby", recent: "lobby", bets: "profile", preferences: "profile", "safer-play": "profile" };

const view = $("#view");
let cleanup = null;
let token = 0;
let first = true;

function resolve(hash) {
  const h = hash || "lobby";
  if (LOBBY_TABS.includes(h)) return { page: "lobby", load: PAGES.lobby, params: { tab: h === "lobby" ? "all" : h } };
  if (game(h)) return { page: "game", load: () => import("./pages/game.js"), params: { id: h } };
  if (PAGES[h]) return { page: h, load: PAGES[h], params: { tab: h } };
  return { page: "lobby", load: PAGES.lobby, params: { tab: "all" }, unknown: true };
}

async function route() {
  const my = ++token;
  const hash = decodeURIComponent(location.hash.slice(1));
  const r = resolve(hash);
  closeMenu();
  if (!first) {
    view.classList.remove("enter");
    view.classList.add("leave");
    await wait(130);
  }
  const mod = await r.load().catch(() => null);
  if (my !== token) return;
  try {
    cleanup?.();
  } catch {}
  cleanup = null;
  view.classList.remove("leave");
  view.innerHTML = "";
  if (!mod) {
    view.innerHTML = `<div class="page"><div class="empty"><b>This page didn't load.</b><span>Check your connection, then try again.</span><button class="btn go" type="button" onclick="location.reload()">Reload</button></div></div>`;
    return;
  }
  cleanup = mod.render(view, r.params) || null;
  replay(view, "enter");
  const key = r.page === "game" ? r.params.id : hash || "lobby";
  const current = r.page === "game" ? "lobby" : NAV_OF[key] || (r.page === "lobby" ? "lobby" : key);
  $$("[data-nav]").forEach((a) => (a.dataset.nav === current ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  document.title = r.page === "game" ? `${game(r.params.id).name} · Flexxo Casino` : r.page === "lobby" ? "Flexxo Casino" : `${TITLES[key] || "Flexxo"} · Flexxo Casino`;
  if (!first) {
    scrollTo({ top: 0, behavior: "instant" });
    view.focus({ preventScroll: true });
  }
  first = false;
}
export const go = (h) => (location.hash === "#" + h ? route() : (location.hash = h));

/* ---------- header ---------- */
const top = $("#topRight");
let shownMinor = null;
let shownCode = null;
let stopTween = () => {};
let signed = null;

function renderTop() {
  signed = !!state.user;
  shownMinor = null;
  if (!state.user) {
    top.innerHTML = `
      <button type="button" class="iconbtn" data-action="search" aria-label="Search games (press /)">${icon("search")}</button>
      <button type="button" class="btn ghost hide-s" data-action="signin">Sign in</button>
      <button type="button" class="btn go" data-action="signup">Create account</button>`;
    return;
  }
  const initial = esc(state.user.name.slice(0, 1).toUpperCase());
  top.innerHTML = `
    <button type="button" class="iconbtn hide-s" data-action="search" aria-label="Search games (press /)">${icon("search")}</button>
    <div class="bal">
      <button type="button" class="bal-pick" id="curBtn" aria-haspopup="menu" aria-expanded="false" aria-label="Balance and currency">
        <span id="curCoin"></span><span class="bal-amt num" id="balAmt"></span>${icon("down", "sm")}
      </button>
      <button type="button" class="btn go sm" data-action="deposit">Deposit</button>
    </div>
    <div style="position:relative">
      <button type="button" class="userbtn" id="userBtn" aria-haspopup="menu" aria-expanded="false" aria-label="Account menu"><span class="avatar">${initial}</span></button>
    </div>`;
  paintBalance();
}

/** Updates the header balance, counting to the new value. */
function paintBalance() {
  if (!state.user) return;
  const code = state.currency;
  const minor = balance(code);
  const amt = $("#balAmt");
  if (!amt) return;
  if (shownCode !== code || shownMinor === null) {
    $("#curCoin").innerHTML = coinIcon(code);
    stopTween();
    amt.textContent = show(code, minor);
    shownMinor = minor;
    shownCode = code;
    return;
  }
  if (minor === shownMinor) {
    amt.textContent = show(code, minor);
    return;
  }
  const from = shownMinor;
  replay(amt, minor > from ? "flash-up" : "flash-dn");
  shownMinor = minor;
  stopTween();
  stopTween = tween(from, minor, 520, (v) => (amt.textContent = show(code, Math.round(v))));
}

function currencyMenu(anchor) {
  const rows = CURRENCIES.map((c) => {
    const m = balance(c.code);
    return `<button type="button" class="menu-item" role="menuitemradio" aria-checked="${c.code === state.currency}" data-cur="${c.code}">
      ${coinIcon(c.code)}<span>${c.code}<small>${esc(c.name)}</small></span>
      <span class="r"><span class="num">${show(c.code, m)}</span>${c.code !== "USD" && !state.prefs.fiat ? `<small>${fmtUsd(usdOf(c.code, m))}</small>` : ""}</span></button>`;
  }).join("");
  toggleMenu(anchor, `<div class="menu-head">Play with</div>${rows}<hr>
    <label class="menu-item switch" style="justify-content:space-between"><span>Show amounts in dollars</span><input type="checkbox" id="fiatToggle" ${state.prefs.fiat ? "checked" : ""}><span class="track"></span></label>
    <a class="menu-item" href="#wallet">${icon("wallet")}Open wallet</a>`, (m) => {
    m.style.minWidth = "300px";
    m.addEventListener("click", (e) => {
      const b = e.target.closest("[data-cur]");
      if (!b) return;
      update((s) => (s.currency = b.dataset.cur));
      closeMenu();
      toast(`Playing with ${cur(b.dataset.cur).name}`, `Bets now use your ${b.dataset.cur} balance.`);
    });
    m.querySelector("#fiatToggle").addEventListener("change", (e) => {
      update((s) => (s.prefs.fiat = e.target.checked));
      shownMinor = null;
    });
  });
}

function userMenu(anchor) {
  const { tier } = tierOf();
  toggleMenu(anchor, `<div class="menu-head"><b style="color:var(--text);font-size:15px">${esc(state.user.name)}</b><br>${tier.name} member</div>
    <a class="menu-item" href="#profile">${icon("user")}Profile</a>
    <a class="menu-item" href="#wallet">${icon("wallet")}Wallet</a>
    <a class="menu-item" href="#bets">${icon("list")}Bet history</a>
    <a class="menu-item" href="#rewards">${icon("gift")}Rewards</a>
    <a class="menu-item" href="#fairness">${icon("shield")}Fairness</a>
    <a class="menu-item" href="#preferences">${icon("sliders")}Preferences</a>
    <a class="menu-item" href="#safer-play">${icon("buoy")}Safer play</a>
    <hr><button type="button" class="menu-item" data-action="signout">${icon("logout")}Sign out</button>`, (m) => {
    m.addEventListener("click", (e) => {
      if (e.target.closest("a")) closeMenu();
    });
  });
}

/* ---------- search ---------- */
export function openSearch() {
  openModal({
    title: "Find a game",
    body: `<div class="lobby-search" style="flex:none">${icon("search")}<input class="input" id="q" type="search" placeholder="Game name or how it plays" aria-label="Search games" autocomplete="off"></div>
      <div class="search-list" id="qList" role="listbox" aria-label="Results"></div>`,
    mount(body) {
      const q = body.querySelector("#q");
      const list = body.querySelector("#qList");
      let sel = 0;
      const draw = () => {
        const t = q.value.trim().toLowerCase();
        const hits = GAMES.filter((g) => !t || g.name.toLowerCase().includes(t) || g.blurb.toLowerCase().includes(t) || g.kind.includes(t));
        sel = Math.min(sel, Math.max(0, hits.length - 1));
        list.innerHTML = hits.length
          ? hits.map((g, i) => `<a class="search-item" role="option" aria-selected="${i === sel}" href="#${g.id}"><i>${art(g.id)}</i><span><b>${g.name}</b><small>${esc(g.blurb)}</small></span></a>`).join("")
          : `<div class="empty"><b>No game matches “${esc(q.value)}”.</b><span>Try a game name, such as Surge or Vault.</span></div>`;
      };
      q.addEventListener("input", () => ((sel = 0), draw()));
      q.addEventListener("keydown", (e) => {
        const items = $$(".search-item", list);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % Math.max(1, items.length);
          items.forEach((it, i) => it.setAttribute("aria-selected", i === sel));
          items[sel]?.scrollIntoView({ block: "nearest" });
        } else if (e.key === "Enter" && items[sel]) {
          e.preventDefault();
          closeModal();
          go(items[sel].getAttribute("href").slice(1));
        }
      });
      list.addEventListener("click", (e) => e.target.closest("a") && closeModal());
      draw();
      q.focus();
    },
  });
}

/* ---------- the moving line field behind the page ---------- */
function drawBackdrop() {
  // A still pattern of the mark's slanted bars, fading out away from the top right.
  $("#backdrop").innerHTML = `<svg aria-hidden="true"><defs>
    <pattern id="bdP" width="46" height="46" patternUnits="userSpaceOnUse"><path d="M12 8h6.5l-5 22.5H7z" fill="#fff"/></pattern>
    <radialGradient id="bdG" cx="78%" cy="0%" r="85%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <mask id="bdM"><rect width="100%" height="100%" fill="url(#bdG)"/></mask></defs>
    <rect width="100%" height="100%" fill="url(#bdP)" mask="url(#bdM)" opacity=".045"/></svg>`;
}

/* ---------- reality check ---------- */
let lastCheck = Date.now();
function realityCheck() {
  const min = state.limits.reminderMin;
  if (!min || !state.user || Date.now() - lastCheck < min * 60000 || $("#modal").open) return;
  lastCheck = Date.now();
  const mine = state.bets.filter((b) => b.at >= state.sessionStart);
  const net = mine.reduce((a, b) => a + b.pUsd, 0);
  openModal({
    title: "Time check",
    body: `<p>You've been playing for <b>${duration(Date.now() - state.sessionStart)}</b> and placed <b>${mine.length}</b> bets.</p>
      <p>Result this session: <b class="${net >= 0 ? "up" : "dn"}">${fmtUsd(net, { sign: true })}</b></p>
      <div class="hero-acts"><button class="btn go" type="button" data-close-x>Keep playing</button><a class="btn" href="#safer-play" data-close-x>Take a break</a></div>`,
    mount(b) {
      b.querySelectorAll("[data-close-x]").forEach((x) => x.addEventListener("click", () => closeModal()));
    },
  });
}

/* ---------- boot ---------- */
function bindGlobal() {
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-action]");
    if (!a) return;
    const act = a.dataset.action;
    if (act === "search") openSearch();
    else if (act === "signin") openAuth("signin");
    else if (act === "signup") openAuth("create");
    else if (act === "deposit") openWallet("deposit");
    else if (act === "withdraw") openWallet("withdraw");
    else if (act === "signout") {
      closeMenu();
      update((s) => (s.user = null));
      toast("Signed out", "Your balance and history stay saved in this browser.");
      go("lobby");
    }
  });
  top.addEventListener("click", (e) => {
    if (e.target.closest("#curBtn")) currencyMenu($("#curBtn"));
    else if (e.target.closest("#userBtn")) userMenu($("#userBtn"));
  });
  document.addEventListener("keydown", (e) => {
    const typing = e.target.closest?.("input, textarea, select, [contenteditable]");
    if (e.key === "/" && !typing && !$("#modal").open) {
      e.preventDefault();
      openSearch();
    }
  });
  const head = $(".top");
  addEventListener("scroll", () => head.classList.toggle("scrolled", scrollY > 4), { passive: true });
  addEventListener("pagehide", flush);
  addEventListener("hashchange", route);
}

async function boot() {
  initModal();
  initMenus();
  drawBackdrop();
  bindGlobal();
  onNeedAccount(() => openAuth("create"));
  const refunded = refundOpen();
  settlePending();
  renderTop();
  subscribe(() => {
    if (!!state.user !== signed) renderTop();
    else paintBalance();
    document.documentElement.dataset.motion = state.prefs.motion && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "on" : "off";
  });
  onPrices(() => paintBalance());
  startPrices();
  setInterval(() => {
    settlePending();
    realityCheck();
  }, 15000);
  if (hasCrypto()) await initFair();
  else toast("Open Flexxo over https", "Results are computed with your browser's secure crypto, which only runs on https or localhost.", { bad: true, ms: 9000 });
  await route();
  if (refunded) toast("Unfinished round refunded", `${show(refunded.cur, refunded.amt)} went back to your balance.`);
}

boot();
