// Toasts, the dialog, menus and sounds.
import { $, esc, icon } from "./util.js";
import { state } from "./store.js";

/* ---------- toasts ---------- */
export function toast(title, text = "", { bad = false, ms = 4200 } = {}) {
  const box = $("#toasts");
  const el = document.createElement("div");
  el.className = `toast${bad ? " bad" : ""}`;
  el.innerHTML = `${icon(bad ? "info" : "check")}<div><b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ""}</div><button type="button" aria-label="Dismiss">${icon("x", "sm")}</button>`;
  const close = () => {
    if (el.classList.contains("out")) return;
    el.classList.add("out");
    setTimeout(() => el.remove(), 230);
  };
  el.querySelector("button").addEventListener("click", close);
  box.append(el);
  while (box.children.length > 4) box.firstElementChild.remove();
  setTimeout(close, ms);
}

/* ---------- the one dialog ---------- */
let onClose = null;
const dlg = () => $("#modal");

/**
 * Opens the dialog with a title and body. `mount` wires up the body and may
 * return a cleanup function.
 */
export function openModal({ title, body, wide = false, mount }) {
  const d = dlg();
  if (d.open) closeModal(true);
  d.className = `modal${wide ? " wide" : ""}`;
  d.innerHTML = `<div class="m-head"><h2 id="modalTitle">${esc(title)}</h2><button type="button" class="iconbtn" data-close aria-label="Close">${icon("x")}</button></div><div class="m-body">${body}</div>`;
  d.showModal();
  const cleanup = mount?.(d.querySelector(".m-body"), d);
  onClose = typeof cleanup === "function" ? cleanup : null;
  d.querySelector("[data-close]").addEventListener("click", () => closeModal());
  return d;
}
export function setModalTitle(t) {
  const h = $("#modalTitle");
  if (h) h.textContent = t;
}
export function closeModal(now = false) {
  const d = dlg();
  if (!d.open) return;
  onClose?.();
  onClose = null;
  if (now || document.documentElement.dataset.motion === "off") {
    d.close();
    d.innerHTML = "";
    return;
  }
  d.classList.add("closing");
  setTimeout(() => {
    d.classList.remove("closing");
    d.close();
    d.innerHTML = "";
  }, 160);
}
export function initModal() {
  const d = dlg();
  d.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeModal();
  });
  // A click on the dimmed area outside the box closes it.
  d.addEventListener("mousedown", (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeModal();
  });
}

/* ---------- popover menus ---------- */
let openMenu = null;
export function toggleMenu(anchor, html, mount) {
  if (openMenu && openMenu.anchor === anchor) return closeMenu();
  closeMenu();
  const m = document.createElement("div");
  m.className = "menu";
  m.setAttribute("role", "menu");
  m.innerHTML = html;
  anchor.parentElement.append(m);
  anchor.setAttribute("aria-expanded", "true");
  openMenu = { anchor, el: m };
  mount?.(m);
  m.querySelector("button, a")?.focus({ preventScroll: true });
}
export function closeMenu() {
  if (!openMenu) return;
  openMenu.anchor.setAttribute("aria-expanded", "false");
  openMenu.el.remove();
  openMenu = null;
}
export function initMenus() {
  document.addEventListener("mousedown", (e) => {
    if (openMenu && !openMenu.el.contains(e.target) && !openMenu.anchor.contains(e.target)) closeMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && openMenu) {
      const a = openMenu.anchor;
      closeMenu();
      a.focus();
    }
  });
}

/* ---------- sound ---------- */
let ctx = null;
const TONES = {
  click: [[520, 0.04, 0.05]],
  bet: [[330, 0.06, 0.06]],
  win: [[660, 0.08, 0.08], [880, 0.1, 0.08], [1320, 0.16, 0.07]],
  lose: [[220, 0.14, 0.07], [165, 0.2, 0.06]],
  tick: [[900, 0.02, 0.03]],
  reveal: [[740, 0.06, 0.06]],
};
export function sound(name) {
  if (!state.prefs.sound) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    let t = ctx.currentTime;
    for (const [f, d, v] of TONES[name] || []) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + d + 0.02);
      t += d * 0.8;
    }
  } catch {
    /* sound is optional */
  }
}

/* ---------- celebration ---------- */
/** A short burst of coins from an element, for claims and big wins. */
export function burst(anchor, color = "#f2c94c") {
  if (document.documentElement.dataset.motion === "off" || !anchor) return;
  const r = anchor.getBoundingClientRect();
  const box = document.createElement("div");
  box.className = "burst";
  box.setAttribute("aria-hidden", "true");
  box.style.left = r.left + r.width / 2 + "px";
  box.style.top = r.top + r.height / 2 + "px";
  for (let i = 0; i < 16; i++) {
    const s = document.createElement("i");
    const a = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
    const d = 46 + Math.random() * 54;
    s.style.setProperty("--dx", Math.cos(a) * d + "px");
    s.style.setProperty("--dy", Math.sin(a) * d - 24 + "px");
    s.style.background = color;
    s.style.animationDelay = Math.round(Math.random() * 60) + "ms";
    box.append(s);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 900);
}
