/* rescode.js - resistor colour code lab (3, 4 and 5 band).
   Click a colour for each band and read the value, or type a value and get its colours.
   "Test me" draws a random resistor to read. Nothing is saved: the state lives only in this page. */
const ResCode = (() => {
  // digit, multiplier exponent, tolerance (%) for each colour; null = this colour cannot go in that band
  const COLORS = [
    { k: "black",  name: "Black",  hex: "#1A1A1A", d: 0, m: 0,  t: null },
    { k: "brown",  name: "Brown",  hex: "#7B3F00", d: 1, m: 1,  t: 1 },
    { k: "red",    name: "Red",    hex: "#D32F2F", d: 2, m: 2,  t: 2 },
    { k: "orange", name: "Orange", hex: "#F57C00", d: 3, m: 3,  t: null },
    { k: "yellow", name: "Yellow", hex: "#FBC02D", d: 4, m: 4,  t: null },
    { k: "green",  name: "Green",  hex: "#2E7D32", d: 5, m: 5,  t: 0.5 },
    { k: "blue",   name: "Blue",   hex: "#1565C0", d: 6, m: 6,  t: 0.25 },
    { k: "violet", name: "Violet", hex: "#7B1FA2", d: 7, m: 7,  t: 0.1 },
    { k: "grey",   name: "Grey",   hex: "#8E8E8E", d: 8, m: 8,  t: 0.05 },
    { k: "white",  name: "White",  hex: "#F5F5F5", d: 9, m: 9,  t: null },
    { k: "gold",   name: "Gold",   hex: "#C9A227", d: null, m: -1, t: 5 },
    { k: "silver", name: "Silver", hex: "#B8BEC6", d: null, m: -2, t: 10 },
  ];
  const C = Object.fromEntries(COLORS.map(c => [c.k, c]));

  // the jobs of the bands, left to right, for each kind of resistor
  const LAYOUT = {
    3: ["d", "d", "m"],
    4: ["d", "d", "m", "t"],
    5: ["d", "d", "d", "m", "t"],
  };
  const ROLE_NAME = { d: "digit", m: "Multiplier", t: "Tolerance" };
  const ORD = ["1st", "2nd", "3rd"];

  const st = {
    n: 4,
    bands: { 3: ["yellow", "violet", "red"], 4: ["yellow", "violet", "red", "gold"], 5: ["brown", "black", "black", "brown", "brown"] },
    sel: 0,          // band being edited
    find: "",        // value typed in "find the colours"
    findMsg: "",
    quiz: null,      // { n, bands, answer, tries, msg, ok }
  };

  const el = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

  function allowed(role, pos) {
    return COLORS.filter(c => role === "d" ? c.d !== null && !(pos === 0 && c.d === 0)
      : role === "m" ? true : c.t !== null);
  }

  /* value of a set of bands: { ohms, tol, digits, mult } */
  function valueOf(n, bands) {
    const roles = LAYOUT[n];
    let digits = "", mult = 0, tol = 20;
    roles.forEach((r, i) => {
      const c = C[bands[i]];
      if (r === "d") digits += c.d;
      else if (r === "m") mult = c.m;
      else tol = c.t;
    });
    const ohms = Number(digits) * Math.pow(10, mult);
    return { ohms: +ohms.toPrecision(6), tol, digits, mult };
  }

  function fmt(ohms) {
    const units = [[1e9, "GΩ"], [1e6, "MΩ"], [1e3, "kΩ"], [1, "Ω"]];
    for (const [f, u] of units) {
      if (ohms >= f || f === 1) {
        const v = +(ohms / f).toPrecision(4);
        return `${v} ${u}`;
      }
    }
  }
  const pow10 = m => m < 0 ? `× ${Math.pow(10, m)}` : `× ${Number(Math.pow(10, m)).toLocaleString("en-US")}`;

  /* "4.7k", "4k7", "470R", "1M", "0.47", "220 ohm" -> ohms (number) or null */
  function parseValue(s) {
    s = String(s || "").trim().replace(/\s+/g, "").replace(/ohms?|Ω/gi, "");
    if (!s) return null;
    let m = s.match(/^(\d+)([rRkKmMgG])(\d+)$/);            // 4k7 style: the letter is the decimal point
    if (m) s = `${m[1]}.${m[3]}${m[2] === "r" || m[2] === "R" ? "" : m[2]}`;
    m = s.match(/^(\d*\.?\d+)([rRkKmMgG]?)$/);
    if (!m) return null;
    const f = { "": 1, r: 1, R: 1, k: 1e3, K: 1e3, m: 1e6, M: 1e6, g: 1e9, G: 1e9 }[m[2]];
    const v = parseFloat(m[1]) * f;
    return v > 0 && isFinite(v) ? v : null;
  }

  /* ohms -> colour list for n bands (keeps the current tolerance), or an error message */
  function bandsFor(ohms, n, tolColor) {
    const nd = n === 5 ? 3 : 2;
    for (let e = -2; e <= 9; e++) {
      const mant = ohms / Math.pow(10, e);
      const r = Math.round(mant);
      if (Math.abs(mant - r) > 1e-6 * Math.max(1, mant)) continue;
      if (r < Math.pow(10, nd - 1) || r >= Math.pow(10, nd)) continue;
      const digs = String(r).split("").map(Number);
      const out = digs.map(d => COLORS.find(c => c.d === d).k);
      out.push(COLORS.find(c => c.m === e).k);
      if (n > 3) out.push(tolColor);
      return out;
    }
    const tooMany = String(+ohms.toPrecision(12)).replace(/^0\.0*|\./g, "").replace(/0+$/, "").length > nd;
    return tooMany
      ? `${fmt(ohms)} needs more than ${nd} significant digits. ${n === 5 ? "" : "Try the 5-band resistor, it has 3 digit bands."}`
      : `${fmt(ohms)} is outside the range a ${n}-band code can show (0.1 Ω to ${n === 5 ? "999 GΩ" : "99 GΩ"}).`;
  }

  /* ---------- drawing ---------- */
  function resistorSvg(n, bands, { sel = -1, clickable = false, id = "" } = {}) {
    const body = n === 5 ? "#6E9BD1" : "#D9BE8F";          // metal-film (5-band) resistors are usually blue
    const bodyEdge = n === 5 ? "#3F6FA8" : "#A88A5A";
    const xs = n === 3 ? [118, 150, 182] : n === 4 ? [112, 140, 168, 228] : [106, 130, 154, 178, 232];
    const bw = 16;
    const bandRects = bands.map((k, i) => {
      const c = C[k], x = xs[i];
      const shine = k === "gold" || k === "silver" ? `<rect x="${x}" y="30" width="${bw}" height="58" fill="url(#rcShine)" pointer-events="none"/>` : "";
      const ring = i === sel ? `<rect x="${x - 4}" y="22" width="${bw + 8}" height="74" rx="4" fill="none" class="rc-selring"/>` : "";
      const click = clickable ? ` class="rc-band" role="button" tabindex="0" aria-label="Band ${i + 1}: ${c.name}" data-band="${i}"` : "";
      return `<g${click}>${ring}<rect x="${x}" y="30" width="${bw}" height="58" fill="${c.hex}"/>${shine}</g>`;
    }).join("");
    return `<svg ${id ? `id="${id}"` : ""} class="rc-svg" viewBox="0 0 360 118" role="img" aria-label="${n}-band resistor: ${bands.map(k => C[k].name).join(", ")}">
      <defs>
        <linearGradient id="rcShine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>
        <linearGradient id="rcBody${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
      </defs>
      <line x1="0" y1="59" x2="360" y2="59" stroke="#9AA3AE" stroke-width="5" stroke-linecap="round"/>
      <path d="M78 34 Q84 22 100 26 L 260 26 Q 276 22 282 34 L 282 84 Q 276 96 260 92 L 100 92 Q 84 96 78 84 Z" fill="${body}" stroke="${bodyEdge}" stroke-width="2"/>
      ${bandRects}
      <path d="M78 34 Q84 22 100 26 L 260 26 Q 276 22 282 34 L 282 84 Q 276 96 260 92 L 100 92 Q 84 96 78 84 Z" fill="url(#rcBody${n})" pointer-events="none"/>
    </svg>`;
  }

  function chipText(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? "#111" : "#fff";
  }

  /* ---------- page ---------- */
  function html() {
    return `<div class="rc">
      <div class="box rc-main">
        <div class="rc-top">
          <div class="mode-toggle rc-n" role="radiogroup" aria-label="Number of bands">
            ${[3, 4, 5].map(n => `<button type="button" role="radio" data-n="${n}">${n} bands</button>`).join("")}
          </div>
          <span class="rc-tip">Read from the end <b>without</b> the gap. The gold or silver tolerance band sits on its own at the right.</span>
        </div>
        <div id="rcDraw"></div>
        <div id="rcRoles" class="rc-roles"></div>
        <div id="rcPicker" class="rc-picker"></div>
        <div id="rcResult" class="rc-result" aria-live="polite"></div>
      </div>

      <div class="rc-side">
        <div class="box">
          <h3 class="rc-h">Find the colours for a value</h3>
          <form id="rcFindForm" class="rc-find">
            <input id="rcFind" type="text" placeholder="e.g. 4.7k, 220, 1M, 4k7" autocomplete="off" spellcheck="false" aria-label="Resistance value">
            <button class="btn primary" type="submit">Show colours</button>
          </form>
          <p id="rcFindMsg" class="rc-msg"></p>
        </div>

        <div class="box">
          <h3 class="rc-h">Test me</h3>
          <div id="rcQuiz"></div>
        </div>

        <div class="box">
          <h3 class="rc-h">The colour chart</h3>
          <p class="rc-mnemonic">Remember the order 0 to 9 with: <b>B</b>lack <b>B</b>rown <b>R</b>ed <b>O</b>range <b>Y</b>ellow <b>G</b>reen <b>B</b>lue <b>V</b>iolet <b>G</b>rey <b>W</b>hite: "<i>BB ROY of Great Britain had a Very Good Wife</i>".</p>
          <div class="rc-tablewrap"><table class="rc-table">
            <thead><tr><th>Colour</th><th>Digit</th><th>Multiplier</th><th>Tolerance</th></tr></thead>
            <tbody>${COLORS.map(c => `<tr><td><span class="rc-sw" style="background:${c.hex}"></span>${c.name}</td>
              <td>${c.d ?? "-"}</td><td>${pow10(c.m)}</td><td>${c.t !== null ? "±" + c.t + "%" : "-"}</td></tr>`).join("")}
              <tr><td><span class="rc-sw rc-none"></span>No band</td><td>-</td><td>-</td><td>±20%</td></tr></tbody>
          </table></div>
        </div>
      </div>
    </div>`;
  }

  function draw() {
    const n = st.n, bands = st.bands[n], roles = LAYOUT[n];
    document.querySelectorAll(".rc-n button").forEach(b => {
      const on = +b.dataset.n === n;
      b.classList.toggle("active", on); b.setAttribute("aria-checked", on);
    });
    el("rcDraw").innerHTML = resistorSvg(n, bands, { sel: st.sel, clickable: true, id: "rcSvg" });
    el("rcDraw").querySelectorAll(".rc-band").forEach(g => {
      g.onclick = () => { st.sel = +g.dataset.band; draw(); };
      g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); g.onclick(); } };
    });

    let di = 0;
    el("rcRoles").innerHTML = roles.map((r, i) => {
      const label = r === "d" ? `${ORD[di++]} digit` : ROLE_NAME[r];
      const c = C[bands[i]];
      const val = r === "d" ? c.d : r === "m" ? pow10(c.m) : `±${c.t}%`;
      return `<button type="button" class="rc-role${i === st.sel ? " on" : ""}" data-band="${i}">
        <span class="rc-role-n">Band ${i + 1}</span><span class="rc-role-l">${label}</span>
        <span class="rc-role-v"><span class="rc-sw" style="background:${c.hex}"></span>${c.name} · ${val}</span></button>`;
    }).join("");
    el("rcRoles").querySelectorAll(".rc-role").forEach(b => b.onclick = () => { st.sel = +b.dataset.band; draw(); });

    const role = roles[st.sel];
    let dj = 0; roles.slice(0, st.sel).forEach(r => { if (r === "d") dj++; });
    const what = role === "d" ? `${ORD[dj]} digit` : ROLE_NAME[role].toLowerCase();
    el("rcPicker").innerHTML = `<div class="rc-pick-h">Pick a colour for band ${st.sel + 1} (${what})</div>
      <div class="rc-chips">${allowed(role, st.sel).map(c => {
        const v = role === "d" ? c.d : role === "m" ? pow10(c.m) : `±${c.t}%`;
        return `<button type="button" class="rc-chip${bands[st.sel] === c.k ? " on" : ""}" data-k="${c.k}" style="--c:${c.hex};--ct:${chipText(c.hex)}" aria-pressed="${bands[st.sel] === c.k}">
          <b>${c.name}</b><small>${v}</small></button>`;
      }).join("")}</div>
      ${role === "d" && st.sel === 0 ? `<p class="rc-note">Black is not offered here: a resistor's value never starts with 0.</p>` : ""}`;
    el("rcPicker").querySelectorAll(".rc-chip").forEach(b => b.onclick = () => {
      bands[st.sel] = b.dataset.k;
      if (st.sel < bands.length - 1) st.sel++;           // move on to the next band, like reading left to right
      draw();
    });

    const v = valueOf(n, bands);
    const lo = v.ohms * (1 - v.tol / 100), hi = v.ohms * (1 + v.tol / 100);
    const digitCols = roles.map((r, i) => r === "d" ? `<span class="rc-dig" style="--c:${C[bands[i]].hex};--ct:${chipText(C[bands[i]].hex)}">${C[bands[i]].d}</span>` : "").join("");
    el("rcResult").innerHTML = `
      <div class="rc-value">${fmt(v.ohms)} <span>±${v.tol}%</span></div>
      <div class="rc-work"><span class="rc-step">Digits</span>${digitCols}
        <span class="rc-op">${pow10(v.mult)}</span><span class="rc-op">=</span><span class="rc-op"><b>${Number(v.ohms.toPrecision(6)).toLocaleString("en-US")} Ω</b></span></div>
      <p class="rc-range">${n === 3 ? "No tolerance band, so it is ±20%. " : ""}The real resistor can be anywhere from <b>${fmt(lo)}</b> to <b>${fmt(hi)}</b>.</p>`;
  }

  /* ---------- test me ---------- */
  const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
  const E24x = [100, 110, 120, 150, 180, 220, 249, 270, 330, 390, 470, 499, 560, 680, 820, 909];
  function newQuiz() {
    const n = st.n, rnd = a => a[Math.floor(Math.random() * a.length)];
    const mant = n === 5 ? rnd(E24x) : rnd(E12);
    const exp = n === 5 ? rnd([-1, 0, 0, 1, 1, 2, 3]) : rnd([-1, 0, 1, 1, 2, 2, 3, 4]);
    const ohms = +(mant * Math.pow(10, exp)).toPrecision(6);
    const tol = n === 5 ? rnd(["brown", "red", "green"]) : rnd(["gold", "gold", "silver"]);
    const bands = bandsFor(ohms, n, tol);
    st.quiz = { n, bands, ohms, tol: n === 3 ? 20 : C[tol].t, msg: "", ok: null };
    drawQuiz();
  }
  function drawQuiz() {
    const q = st.quiz;
    if (!q || q.n !== st.n) { newQuiz(); return; }
    el("rcQuiz").innerHTML = `${resistorSvg(q.n, q.bands)}
      <form id="rcQuizForm" class="rc-find">
        <input id="rcQuizIn" type="text" placeholder="Your answer, e.g. 4.7k" autocomplete="off" spellcheck="false" aria-label="Your answer in ohms">
        <button class="btn primary" type="submit">Check</button>
        <button class="btn" type="button" id="rcQuizNew">New one</button>
      </form>
      <p class="rc-msg ${q.ok === true ? "ok" : q.ok === false ? "bad" : ""}" aria-live="polite">${q.msg}</p>`;
    el("rcQuizNew").onclick = newQuiz;
    el("rcQuizForm").onsubmit = e => {
      e.preventDefault();
      const v = parseValue(el("rcQuizIn").value);
      if (v === null) { q.ok = null; q.msg = "Type a value like 470, 4.7k or 1M."; drawQuiz(); return; }
      const right = Math.abs(v - q.ohms) <= q.ohms * 1e-6;
      const digs = q.bands.slice(0, q.n === 5 ? 3 : 2).map(k => C[k].d).join("");
      const mult = C[q.bands[q.n === 5 ? 3 : 2]];
      q.ok = right;
      q.msg = right
        ? `✓ Correct: ${fmt(q.ohms)} ±${q.tol}%. Press "New one" for another.`
        : `✗ Not quite. Digits ${digs}, multiplier ${mult.name} ${pow10(mult.m)} → ${fmt(q.ohms)} ±${q.tol}%.`;
      drawQuiz();
    };
  }

  function mount() {
    document.querySelectorAll(".rc-n button").forEach(b => b.onclick = () => {
      st.n = +b.dataset.n; st.sel = 0; draw(); drawQuiz();
    });
    el("rcFind").value = st.find;
    el("rcFindMsg").textContent = st.findMsg;
    el("rcFindForm").onsubmit = e => {
      e.preventDefault();
      st.find = el("rcFind").value;
      const v = parseValue(st.find);
      if (v === null) { st.findMsg = "Type a value like 470, 4.7k, 4k7 or 1M."; el("rcFindMsg").textContent = st.findMsg; return; }
      const tolK = st.n > 3 ? st.bands[st.n][st.n - 1] : null;
      const out = bandsFor(v, st.n, tolK);
      if (typeof out === "string") { st.findMsg = out; }
      else { st.bands[st.n] = out; st.sel = 0; st.findMsg = `${fmt(v)} on a ${st.n}-band resistor: ${out.map(k => C[k].name).join(", ")}.`; draw(); }
      el("rcFindMsg").textContent = st.findMsg;
    };
    draw();
    drawQuiz();
  }

  function snapshot() {
    const v = valueOf(st.n, st.bands[st.n]);
    return { bands: st.n, colours: st.bands[st.n].map(k => C[k].name), value: fmt(v.ohms), tolerance: `±${v.tol}%` };
  }

  return { html, mount, snapshot, parseValue, bandsFor, valueOf };
})();
