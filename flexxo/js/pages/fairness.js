// Fairness: your seeds, rotating them, and re-computing any past result yourself.
import { state, subscribe } from "../store.js";
import { $, esc, icon, fmtMult, timeAgo, copyText } from "../util.js";
import { hasCrypto, sha256Hex, floatsFor, rotateSeeds, NEEDS, OUTCOME, takeDraft } from "../fair.js";
import { GAMES, game } from "../games/registry.js";
import { toast } from "../ui.js";

// The settings each game's result depends on, as verifier fields.
const PARAMS = {
  orbit: [["risk", "Risk", ["low", "medium", "high"]], ["segments", "Segments", ["10", "20", "30", "40", "50"]]],
  vault: [["traps", "Traps", [...Array(24)].map((_, i) => String(i + 1))]],
  cascade: [["risk", "Risk", ["low", "medium", "high"]], ["rows", "Rows", ["8", "9", "10", "11", "12", "13", "14", "15", "16"]]],
};

function describe(id, r) {
  switch (id) {
    case "pivot": return { big: r.roll.toFixed(2), small: "Roll, from 0.00 to 100.00" };
    case "strike": return { big: fmtMult(r.result), small: "Result multiplier" };
    case "surge": return { big: fmtMult(r.point), small: "Burst point" };
    case "orbit": return { big: fmtMult(r.mult), small: `Segment ${r.index + 1} under the pin` };
    case "vault": return { big: r.traps.map((t) => t + 1).join(", "), small: "Trap tiles, numbered 1 to 25 left to right, top to bottom" };
    case "cascade": return { big: fmtMult(r.mult), small: `Bucket ${r.slot + 1}; path ${r.path.map((x) => (x ? "R" : "L")).join("")}` };
    case "twenty-one": return { big: r.cards.slice(0, 8).map((c) => c.rank + c.suit).join(" "), small: "The first eight cards in dealing order: you, dealer, you, dealer, then draws" };
  }
}

export function render(el) {
  el.innerHTML = `<div class="page">
    <header class="page-head"><h1>Fairness</h1><p>Every result on Flexxo comes from three things: a server seed, your seed and a bet number. You can check any of them here.</p></header>
    <div class="fair">
      <section class="panel" aria-labelledby="sH">
        <h2 id="sH" style="font-size:20px;margin-bottom:14px">Your seeds</h2>
        <div id="seeds"></div>
      </section>
      <section class="panel" aria-labelledby="vH">
        <h2 id="vH" style="font-size:20px;margin-bottom:14px">Check a result</h2>
        <form class="vform" id="vf" novalidate>
          <div class="field"><label for="vGame">Game</label><div class="select"><select class="input" id="vGame">${GAMES.map((g) => `<option value="${g.id}">${g.name}</option>`).join("")}</select></div></div>
          <div class="field"><label for="vServer">Server seed</label><input class="input" id="vServer" autocomplete="off" spellcheck="false" placeholder="Revealed after you rotate seeds"></div>
          <div class="row2"><div class="field"><label for="vClient">Your seed</label><input class="input" id="vClient" autocomplete="off" spellcheck="false"></div>
          <div class="field"><label for="vNonce">Bet number (nonce)</label><input class="input" id="vNonce" inputmode="numeric" value="0"></div></div>
          <div id="vParams" class="row2"></div>
          <button class="btn go block" type="submit">Check result</button>
        </form>
        <div class="verify-out" id="vOut" aria-live="polite"><span class="faint">Fill in the seeds of a past bet, or pick one from the list below.</span></div>
      </section>
    </div>
    <section class="sec" aria-labelledby="pH">
      <div class="sec-head"><div><h2 id="pH">Revealed seeds</h2><p>When you rotate, the old server seed is shown here so every bet made with it can be checked.</p></div></div>
      <div id="prev"></div>
    </section>
    <section class="sec" aria-labelledby="hH">
      <h2 id="hH" style="font-size:22px">How it works</h2>
      <div class="panel"><ol class="steps">
        <li>Before you bet, Flexxo picks a secret <b>server seed</b> and shows you its SHA-256 hash. The hash locks the seed in: it can't be swapped later without the hash changing.</li>
        <li>You have your own <b>client seed</b>, which you can change at any time. Each bet also has a <b>nonce</b>, its number: 0, 1, 2 and so on.</li>
        <li>A bet's numbers are HMAC-SHA256(server seed, "client seed:nonce:round"). Each group of 4 bytes becomes a number between 0 and 1.</li>
        <li>Each game turns those numbers into a result the same way every time. The code is the same code the games use.</li>
        <li>When you rotate seeds, the old server seed is revealed. Hash it yourself and compare: it should match the hash you were shown.</li>
      </ol></div>
    </section>
  </div>`;

  /* ---------- current seeds ---------- */
  const drawSeeds = () => {
    const f = state.fair;
    $("#seeds", el).innerHTML = !f
      ? `<p class="muted">${hasCrypto() ? "Seeds are being created." : "Seeds need a secure (https) connection to work."}</p>`
      : `<div class="field"><span class="lbl">Server seed hash</span><div class="copyline"><span class="mono">${esc(f.hash)}</span><button class="iconbtn sm" type="button" data-copy="${esc(f.hash)}" aria-label="Copy the server seed hash">${icon("copy")}</button></div></div>
         <div class="field" style="margin-top:12px"><span class="lbl">Bets made with these seeds</span><b class="num" style="font-size:22px">${f.nonce}</b></div>
         <form id="rot" class="field" style="margin-top:12px" novalidate>
           <label for="newClient"><span>Your seed</span><span class="faint">Letters and numbers, 4 to 32</span></label>
           <div class="row-inline"><input class="input" id="newClient" value="${esc(f.client)}" autocomplete="off" spellcheck="false" aria-describedby="rotErr"><button class="btn" type="submit">${icon("refresh")}Rotate seeds</button></div>
           <span class="err" id="rotErr" role="alert"></span>
           <span class="hint">Rotating reveals the current server seed and starts a new one. Your seed changes to what's in the box.</span>
         </form>`;
    $("#rot", el)?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = $("#newClient", el).value.trim();
      const err = $("#rotErr", el);
      if (!/^[A-Za-z0-9]{4,32}$/.test(v)) {
        err.textContent = "Use 4 to 32 letters or numbers, with no spaces.";
        $("#newClient", el).setAttribute("aria-invalid", "true");
        return;
      }
      if (state.open) {
        err.textContent = "Finish the round in play before rotating.";
        return;
      }
      const prev = await rotateSeeds(v);
      toast("Seeds rotated", `The old server seed is revealed below. ${prev.nonce} bet${prev.nonce === 1 ? "" : "s"} can now be checked.`);
    });
    $("#newClient", el)?.addEventListener("input", (e) => {
      e.target.removeAttribute("aria-invalid");
      $("#rotErr", el).textContent = "";
    });
  };

  /* ---------- revealed seeds ---------- */
  const drawPrev = () => {
    const list = state.fair?.previous || [];
    $("#prev", el).innerHTML = list.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Revealed</th><th>Server seed</th><th>Your seed</th><th class="r">Bets</th><th></th></tr></thead><tbody>${list
          .map((p, i) => `<tr><td class="muted">${timeAgo(p.at)}</td><td><span class="mono">${esc(p.server.slice(0, 16))}…</span></td><td><span class="mono">${esc(p.client)}</span></td><td class="r num">${p.nonce}</td>
            <td class="r"><button class="rowbtn" type="button" data-use="${i}">Use in checker</button></td></tr>`)
          .join("")}</tbody></table></div>`
      : `<div class="empty"><b>No seeds revealed yet.</b><span>Rotate your seeds above to reveal the current server seed and check the bets made with it.</span></div>`;
  };
  $("#prev", el).addEventListener("click", (e) => {
    const b = e.target.closest("[data-use]");
    if (!b) return;
    const p = state.fair.previous[Number(b.dataset.use)];
    fill({ server: p.server, client: p.client, nonce: Math.max(0, p.nonce - 1) });
    $("#vServer", el).focus();
  });
  el.addEventListener("click", async (e) => {
    const c = e.target.closest("[data-copy]");
    if (c && (await copyText(c.dataset.copy))) toast("Copied");
  });

  /* ---------- verifier ---------- */
  const gameSel = $("#vGame", el);
  const drawParams = (values = {}) => {
    const ps = PARAMS[gameSel.value] || [];
    $("#vParams", el).innerHTML = ps
      .map(([k, label, opts]) => `<div class="field"><label for="vp-${k}">${label}</label><div class="select"><select class="input" id="vp-${k}" data-param="${k}">${opts.map((o) => `<option${String(values[k] ?? "") === o ? " selected" : ""}>${o}</option>`).join("")}</select></div></div>`)
      .join("");
    if (gameSel.value === "orbit" && !values.segments) $("#vp-segments", el).value = "20";
    if (gameSel.value === "cascade" && !values.rows) $("#vp-rows", el).value = "12";
    if (gameSel.value === "vault" && !values.traps) $("#vp-traps", el).value = "3";
    if (gameSel.value !== "vault" && gameSel.value !== "pivot" && $("#vp-risk", el) && !values.risk) $("#vp-risk", el).value = "medium";
  };
  const fill = (d) => {
    if (d.game) gameSel.value = d.game;
    drawParams(d.params || {});
    $("#vServer", el).value = d.server || "";
    $("#vClient", el).value = d.client || "";
    $("#vNonce", el).value = d.nonce ?? 0;
  };
  gameSel.addEventListener("change", () => drawParams());
  $("#vf", el).addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = $("#vOut", el);
    const server = $("#vServer", el).value.trim(), client = $("#vClient", el).value.trim(), nonce = Number($("#vNonce", el).value);
    if (!server || !client || !Number.isInteger(nonce) || nonce < 0) {
      out.innerHTML = `<span class="dn">Fill in the server seed, your seed and a whole-number nonce.</span>`;
      return;
    }
    if (!hasCrypto()) {
      out.innerHTML = `<span class="dn">This browser can only check results over a secure (https) connection.</span>`;
      return;
    }
    const id = gameSel.value;
    const params = {};
    el.querySelectorAll("[data-param]").forEach((s) => (params[s.dataset.param] = s.dataset.param === "risk" ? s.value : Number(s.value)));
    const [hash, floats] = await Promise.all([sha256Hex(server), floatsFor(server, client, nonce, NEEDS[id])]);
    const d = describe(id, OUTCOME[id](floats, params));
    const known = [state.fair?.hash, ...(state.fair?.previous || []).map((p) => p.hash)].includes(hash);
    out.innerHTML = `<span class="faint">${game(id).name}, bet ${nonce}</span><span class="num result-pop">${esc(d.big)}</span><span class="muted" style="font-size:14px">${esc(d.small)}</span>
      <span class="faint" style="font-size:13px">Hash of this server seed: <span class="mono">${hash.slice(0, 24)}…</span> ${known ? `<b class="up">matches a hash you were shown</b>` : ""}</span>`;
  });

  // Arriving from Bet history with a bet to check
  const d = takeDraft();
  if (d) {
    fill(d);
    if (d.server) $("#vf", el).requestSubmit();
    else $("#vOut", el).innerHTML = `<span class="muted">This bet used your current server seed, which stays secret until you rotate. Rotate your seeds, then pick them from Revealed seeds.</span>`;
  } else drawParams();

  drawSeeds();
  drawPrev();
  let sig = "";
  const stop = subscribe(() => {
    const f = state.fair;
    const now = `${f?.hash}|${f?.nonce}|${f?.previous?.length}`;
    if (now !== sig) (sig = now), drawSeeds(), drawPrev();
  });
  return stop;
}
