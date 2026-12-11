// Provably fair results.
//
// Every bet is decided by HMAC-SHA256(server seed, "client seed:nonce:round").
// Before you play you see the SHA-256 hash of the server seed; when you rotate
// seeds, the old server seed is revealed so every past result can be re-computed
// (Fairness page). Each 32-byte HMAC gives eight numbers between 0 and 1.
import { state, update } from "./store.js";
import { CASCADE } from "./games/cascade-tables.js";

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

export function randomHex(bytes = 32) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return hex(a);
}
export const hasCrypto = () => !!(globalThis.crypto && crypto.subtle);

export async function sha256Hex(text) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

/** The numbers for one bet, each in [0, 1). */
export async function floatsFor(server, client, nonce, count) {
  const key = await crypto.subtle.importKey("raw", enc.encode(server), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const out = [];
  for (let round = 0; out.length < count; round++) {
    const b = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${client}:${nonce}:${round}`)));
    for (let i = 0; i < 32 && out.length < count; i += 4) out.push(b[i] / 256 + b[i + 1] / 256 ** 2 + b[i + 2] / 256 ** 3 + b[i + 3] / 256 ** 4);
  }
  return out;
}

export async function initFair() {
  if (state.fair?.hash && state.fair?.server) return;
  const server = randomHex(32);
  const hash = await sha256Hex(server);
  update((s) => {
    s.fair = { server, hash, client: randomHex(6), nonce: 0, previous: [] };
  });
}

/** Takes the next nonce for a bet. */
export function takeNonce() {
  const f = state.fair;
  const seat = { server: f.server, hash: f.hash, client: f.client, nonce: f.nonce };
  update((s) => {
    s.fair.nonce += 1;
  });
  return seat;
}

/** Reveals the current server seed and starts a new pair. */
export async function rotateSeeds(client) {
  const f = state.fair;
  const prev = { server: f.server, hash: f.hash, client: f.client, nonce: f.nonce, at: Date.now() };
  const server = randomHex(32);
  const hash = await sha256Hex(server);
  update((s) => {
    s.fair.previous = [prev, ...(s.fair.previous || [])].slice(0, 25);
    s.fair.server = server;
    s.fair.hash = hash;
    s.fair.nonce = 0;
    if (client) s.fair.client = client;
  });
  return prev;
}

/* ---------- how numbers become results ---------- */

export const RTP = 0.99;
export const floor2 = (v) => Math.floor(v * 100 + 1e-9) / 100;

/** Surge's bust point and Strike's result: P(result ≥ x) = 0.99 / x. */
export const liftPoint = (f) => Math.min(1e6, Math.max(1, floor2(RTP / (1 - f))));

/** Picks the trap tiles without repeats. */
export function vaultTraps(floats, traps) {
  const left = [...Array(25).keys()];
  const out = [];
  for (let i = 0; i < traps; i++) out.push(left.splice(Math.floor(floats[i] * (25 - i)), 1)[0]);
  return out;
}
export function vaultMult(traps, opened) {
  let m = RTP;
  for (let i = 0; i < opened; i++) m *= (25 - i) / (25 - traps - i);
  return floor2(m);
}

const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const SUITS = ["♠", "♥", "♦", "♣"];
export function cardOf(f) {
  const i = Math.floor(f * 52);
  const r = i % 13;
  return { rank: RANKS[r], suit: SUITS[Math.floor(i / 13)], value: r === 0 ? 11 : Math.min(10, r + 1), red: Math.floor(i / 13) === 1 || Math.floor(i / 13) === 2 };
}

export const ORBIT_COLORS = { 0: "#2b2b2f", 1.2: "#e9e9e6", 1.5: "#47ea5b", 1.9: "#4d8dff", 2: "#f2c94c", 3: "#a66bff" };
export const orbitHighColor = "#f2474f";
export function orbitTable(risk, segments) {
  if (risk === "high") return [...Array(segments)].map((_, i) => (i === 0 ? floor2(RTP * segments) : 0));
  const low = [1.5, 1.2, 1.2, 1.2, 0, 1.2, 1.2, 1.2, 1.2, 0];
  const mid = [0, 1.9, 0, 1.5, 0, 2, 0, 1.5, 0, 3];
  const base = risk === "low" ? low : mid;
  return [...Array(segments)].map((_, i) => base[i % 10]);
}

/** How many numbers each game needs per bet. */
export const NEEDS = { pivot: 1, strike: 1, surge: 1, orbit: 1, vault: 24, cascade: 16, "twenty-one": 52 };

/** One function per game: numbers in, result out. The Fairness page uses the same code. */
export const OUTCOME = {
  pivot: (f) => ({ roll: Math.floor(f[0] * 10001) / 100 }),
  strike: (f) => ({ result: liftPoint(f[0]) }),
  surge: (f) => ({ point: liftPoint(f[0]) }),
  orbit: (f, p) => {
    const table = orbitTable(p.risk, p.segments);
    const index = Math.floor(f[0] * p.segments);
    return { index, mult: table[index] };
  },
  vault: (f, p) => ({ traps: vaultTraps(f, p.traps).sort((a, b) => a - b) }),
  cascade: (f, p) => {
    const path = f.slice(0, p.rows).map((x) => (x < 0.5 ? 0 : 1));
    const slot = path.reduce((a, b) => a + b, 0);
    return { path, slot, mult: CASCADE[p.risk][p.rows][slot] };
  },
  "twenty-one": (f) => ({ cards: f.map(cardOf) }),
};

/* A bet handed from Bet history to the Fairness page's verifier. */
let draft = null;
export const setDraft = (d) => (draft = d);
export const takeDraft = () => {
  const d = draft;
  draft = null;
  return d;
};
