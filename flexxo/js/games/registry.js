// The games, and the lit artwork drawn for each tile.
import { ORBIT_COLORS } from "../fair.js";

export const GAMES = [
  { id: "surge", name: "Surge", kind: "instant", blurb: "The multiplier climbs until it drops. Cash out before it does.", base: "#0b3d1c", glow: "rgba(71,234,91,.55)" },
  { id: "pivot", name: "Pivot", kind: "instant", blurb: "Pick a number. Roll above or below it.", base: "#0f2560", glow: "rgba(77,141,255,.55)" },
  { id: "vault", name: "Vault", kind: "instant", blurb: "Open tiles for gems. Stop before you hit a trap.", base: "#063a3a", glow: "rgba(58,214,196,.5)" },
  { id: "cascade", name: "Cascade", kind: "instant", blurb: "Drop a ball through the pegs. The edges pay most.", base: "#1e1452", glow: "rgba(166,107,255,.55)" },
  { id: "strike", name: "Strike", kind: "instant", blurb: "Name a multiplier. Win if the result reaches it.", base: "#4a2c06", glow: "rgba(242,201,76,.55)" },
  { id: "orbit", name: "Orbit", kind: "instant", blurb: "Spin the ring. Where the pin stops, you're paid.", base: "#1c2128", glow: "rgba(233,233,230,.4)" },
  { id: "twenty-one", name: "Twenty-One", kind: "table", blurb: "Classic blackjack. Get closer to 21 than the dealer.", base: "#45101a", glow: "rgba(242,71,79,.55)" },
];
export const game = (id) => GAMES.find((g) => g.id === id);

let n = 0;
/** Lit background shared by every tile: light from above, the colour's own shadow below. */
function ground(base, id) {
  return `<defs>
    <radialGradient id="l${id}" cx="50%" cy="8%" r="95%"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="s${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
    <linearGradient id="w${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dcdcd8"/></linearGradient>
    <filter id="g${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>
  </defs>
  <rect width="200" height="250" fill="${base}"/><rect width="200" height="250" fill="url(#l${id})"/><rect width="200" height="250" fill="url(#s${id})"/>`;
}

const ART = {
  surge: (id) => `
    <g stroke="#fff" stroke-linecap="round" class="a-stream">${[[24, 40, 0.5], [52, 150, 0.3], [150, 30, 0.45], [176, 120, 0.35], [36, 200, 0.4], [130, 210, 0.25], [88, 22, 0.3], [184, 196, 0.4]].map(([x, y, o]) => `<path d="M${x} ${y}v${14 + o * 30}" stroke-opacity="${o}" stroke-width="2"/>`).join("")}</g>
    <g class="a-rise">
      <path d="M100 98 84 214h32z" fill="#47ea5b" opacity=".5" filter="url(#g${id})"/>
      <path d="M100 104 92 196h16z" fill="#d9ffe0" opacity=".55"/>
      <circle cx="100" cy="96" r="34" fill="#47ea5b" opacity=".55" filter="url(#g${id})"/>
      <circle cx="100" cy="96" r="20" fill="#47ea5b"/><circle cx="100" cy="96" r="20" fill="url(#l${id})"/><circle cx="93" cy="88" r="7" fill="#fff" opacity=".85"/>
      ${[[78, 150, 3], [122, 168, 2.5], [90, 190, 2], [114, 132, 2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#b6ffbf"/>`).join("")}
    </g>`,
  pivot: (id) => `
    <ellipse cx="100" cy="196" rx="70" ry="12" fill="#000" opacity=".35" filter="url(#g${id})"/>
    <g class="a-tiltL"><g transform="rotate(-12 78 120)"><rect x="38" y="80" width="82" height="82" rx="18" fill="#b9b9b4"/><rect x="38" y="74" width="82" height="82" rx="18" fill="url(#w${id})"/>
      ${[[58, 94], [100, 94], [79, 115], [58, 136], [100, 136]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.5" fill="#0f2560"/>`).join("")}</g></g>
    <g class="a-tiltR"><g transform="rotate(14 132 150)"><rect x="98" y="116" width="70" height="70" rx="16" fill="#b9b9b4"/><rect x="98" y="110" width="70" height="70" rx="16" fill="url(#w${id})"/>
      ${[[116, 128], [150, 162], [133, 145]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#47ea5b"/>`).join("")}</g></g>`,
  vault: (id) => {
    const cells = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const x = 32 + c * 48, y = 62 + r * 48, k = r * 3 + c;
      const fill = k === 4 ? "#0f4a22" : k === 6 ? "#4a1218" : "#2b3536";
      cells.push(`<rect x="${x}" y="${y + 4}" width="40" height="40" rx="9" fill="#000" opacity=".35"/><rect x="${x}" y="${y}" width="40" height="40" rx="9" fill="${fill}"/><rect x="${x + 3}" y="${y + 2}" width="34" height="6" rx="3" fill="#fff" opacity=".08"/>`);
    }
    return `${cells.join("")}
      <g class="a-pulse"><circle cx="100" cy="130" r="22" fill="#47ea5b" opacity=".55" filter="url(#g${id})"/>
      <path d="M100 114 114 126 100 146 86 126Z" fill="#47ea5b"/><path d="M100 114 114 126H86Z" fill="#b6ffbf"/><path d="M100 146 92 126H108Z" fill="#2fbf45"/></g>
      <circle cx="52" cy="178" r="11" fill="#f2474f"/><path d="M47 173l10 10M57 173l-10 10" stroke="#2a070a" stroke-width="3" stroke-linecap="round"/>`;
  },
  cascade: (id) => {
    const pegs = [];
    for (let r = 0; r < 6; r++) for (let i = 0; i <= r + 2; i++) pegs.push(`<circle cx="${100 + (i - (r + 2) / 2) * 22}" cy="${58 + r * 24}" r="3.6" fill="#ecebf7"/>`);
    const cols = ["#f2474f", "#f2c94c", "#47ea5b", "#47ea5b", "#f2c94c", "#f2474f"];
    return `${pegs.join("")}
      ${cols.map((c, i) => `<rect x="${37 + i * 22}" y="206" width="19" height="16" rx="4" fill="${c}"/>`).join("")}
      <g class="a-drop"><circle cx="111" cy="106" r="14" fill="#47ea5b" opacity=".6" filter="url(#g${id})"/>
      <circle cx="111" cy="106" r="8.5" fill="#47ea5b"/><circle cx="108" cy="103" r="3" fill="#d9ffde"/></g>`;
  },
  strike: (id) => `
    <ellipse cx="100" cy="206" rx="64" ry="11" fill="#000" opacity=".35" filter="url(#g${id})"/>
    <circle cx="100" cy="128" r="72" fill="#f5f5f3"/><circle cx="100" cy="128" r="72" fill="url(#s${id})" opacity=".6"/>
    <circle cx="100" cy="128" r="54" fill="#2a1903"/><circle cx="100" cy="128" r="36" fill="#f5f5f3"/><circle cx="100" cy="128" r="18" fill="#f2c94c"/>
    <circle cx="100" cy="128" r="22" fill="#f2c94c" opacity=".5" filter="url(#g${id})"/>
    <g class="a-thunk"><path d="M100 128 170 58" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M160 52h16v16l-8 2-10-10z" fill="#47ea5b"/></g>`,
  orbit: (id) => {
    const seg = [1.5, 0, 1.2, 1.9, 0, 3, 1.2, 0, 2, 1.5, 0, 1.2];
    const R = 74, r = 46, cx = 100, cy = 128;
    const arc = (i) => {
      const a0 = (i / seg.length) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 1) / seg.length) * Math.PI * 2 - Math.PI / 2;
      const p = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`;
      return `<path d="M${p(R, a0)}A${R} ${R} 0 0 1 ${p(R, a1)}L${p(r, a1)}A${r} ${r} 0 0 0 ${p(r, a0)}Z" fill="${ORBIT_COLORS[seg[i]]}" stroke="#1c2128" stroke-width="2"/>`;
    };
    return `<ellipse cx="100" cy="212" rx="60" ry="10" fill="#000" opacity=".4" filter="url(#g${id})"/>
      <g class="a-spin">${seg.map((_, i) => arc(i)).join("")}</g><circle cx="100" cy="128" r="${R}" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>
      <circle cx="100" cy="128" r="38" fill="#11151a"/><circle cx="100" cy="128" r="38" fill="url(#l${id})"/>
      <path d="M100 40 90 22h20z" fill="#f5f5f3"/>`;
  },
  "twenty-one": (id) => `
    <ellipse cx="100" cy="212" rx="70" ry="11" fill="#000" opacity=".4" filter="url(#g${id})"/>
    <g class="a-fanL"><g transform="rotate(-14 80 130)"><rect x="40" y="62" width="76" height="108" rx="10" fill="#000" opacity=".3" transform="translate(3 5)"/><rect x="40" y="62" width="76" height="108" rx="10" fill="url(#w${id})"/>
      <text x="50" y="88" font-family="Archivo,sans-serif" font-weight="800" font-size="20" fill="#0b0b0c">A</text><text x="78" y="148" font-size="40" fill="#0b0b0c">♠</text></g></g>
    <g class="a-fanR"><g transform="rotate(10 128 130)"><rect x="90" y="66" width="76" height="108" rx="10" fill="#000" opacity=".3" transform="translate(3 5)"/><rect x="90" y="66" width="76" height="108" rx="10" fill="url(#w${id})"/>
      <text x="100" y="92" font-family="Archivo,sans-serif" font-weight="800" font-size="20" fill="#d3242d">K</text><text x="128" y="152" font-size="40" fill="#d3242d">♥</text></g></g>
    <circle cx="100" cy="196" r="20" fill="#47ea5b"/><circle cx="100" cy="196" r="13" fill="none" stroke="#04140a" stroke-width="3" stroke-dasharray="6 5"/>`,
};

/** A tile's artwork, with ids unique to this copy so several copies can share a page. */
export function art(id) {
  const g = game(id);
  const k = `${id.replace(/\W/g, "")}${++n}`;
  return `<svg viewBox="0 0 200 250" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${g.name}">${ground(g.base, k)}${ART[id](k)}</svg>`;
}
