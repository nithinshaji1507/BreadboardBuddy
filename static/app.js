/* BreadboardBuddy app controller: state, navigation, editing, quizzes, tutor chat, startup. */
// random id for this open page only (never saved): lets the server rate-limit per tab, not per college IP
const PAGE_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
 
const $ = id => document.getElementById(id);
 
let state = {
  topics: [],
  track: "analog",
  topicId: "clipper-circuits",
  variantId: "clip_ser_pos_pbias",
  boardMode: "reference",
  labView: "board",     // "board" = breadboard workbench, "switchsim" = switch-logic simulator
  refView: "board",     // reference board: "board" = breadboard, "diagram" = circuit diagram
  mode: "home",         // "home" = welcome page, "lab" = learn & build, "quiz" = self-check
  subtab: "basics",     // "basics" = learn the idea, "builder" = try it in the lab
  boards: { reference: { comps: [], wires: [] }, sandbox: { comps: [], wires: [] } },
  selectedCompId: null,
  pendingPin: null,
  dragging: null,
  cursorPos: { x: 260, y: 180 },
  simResult: null,
  quizAnswers: {},      // `${topicId}_${qi}` -> chosen option index (locked once chosen)
  quizSets: {},         // topicId -> AI-generated questions currently shown (instead of the built-in ones)
  quizSeen: {},         // topicId -> AI questions already asked, so new sets do not repeat them
  quizLoading: {},      // topicId -> true while the AI is writing questions
  quizError: {},        // topicId -> last error message from the AI
};
 
function activeBoard() { return state.boards[state.boardMode]; }
 
function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove("show"), 1800);
}
 
function toggleHelpModal(open) {
  $("helpModal").classList.toggle("open", open);
}
 
/* ================= ICONS (1.5px stroke, 24px grid) ================= */
const ICO = d => `<svg class="ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${d}</svg>`;
const ICON = {
  sun: ICO('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  gear: ICO('<circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4z"/>'),
  moon: ICO('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>'),
  book: ICO('<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5z"/>'),
  flask: ICO('<path d="M9.5 3.5h5M10.5 3.5v5.5L5 19a1.3 1.3 0 0 0 1.2 1.5h11.6A1.3 1.3 0 0 0 19 19l-5.5-10V3.5M7.5 14.5h9"/>'),
  check: ICO('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>'),
  board: ICO('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h.01M11 9h.01M15 9h.01M7 13h.01M11 13h.01M15 13h.01M7 9v4h4M15 9v4"/>'),
  scope: ICO('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M5.5 12.5c1.5 0 1.8-5 3.3-5s1.8 6 3.2 6 1.8-4 3.3-4 1.5 2.5 3.2 2.5M8 20.5h8M12 17v3.5"/>'),
  gate: ICO('<path d="M6 6h5a6 6 0 0 1 0 12H6zM3 9.5h3M3 14.5h3M17 12h4"/>'),
  grid: ICO('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/><path d="M14.5 6.5h3v3h-3z"/>'),
  swap: ICO('<path d="M4 8h13l-3-3M20 16H7l3 3"/>'),
  chat: ICO('<path d="M4 5.5h16v10H9l-5 4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/>'),
  bug: ICO('<rect x="7.5" y="8" width="9" height="12" rx="4.5"/><path d="M9.5 8a2.5 2.5 0 0 1 5 0M12 12v8M3.5 13h4M16.5 13h4M4.5 8.5l3 2M19.5 8.5l-3 2M4.5 19l3-2M19.5 19l-3-2"/>'),
  arrow: ICO('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  wave: ICO('<path d="M2.5 12c2 0 2.5-6 4.75-6S9.75 18 12 18s2.75-12 4.75-12 2.75 6 4.75 6"/>'),
  bits: ICO('<path d="M3 16h3V8h4v8h4V8h4v8h3"/>'),
};

/* ================= THEME + ACCENT =================
   Themes: light, dark (default), ultra (pure black). Ultra keeps data-theme="dark" so every dark rule
   still applies, plus the "ultra" class on <html>. Saved in the browser only: cc_theme and cc_accent. */
const THEME_BG = { light: "#F7F7F5", dark: "#0B0D10", ultra: "#000000" };
const ACCENTS = [
  ["Amber", "#F5A524"], ["Cyan", "#22D3EE"], ["Green", "#22C55E"], ["Blue", "#60A5FA"],
  ["Violet", "#A78BFA"], ["Pink", "#F472B6"], ["Red", "#F87171"], ["Lime", "#A3E635"],
];
function currentTheme() { return localStorage.getItem("cc_theme") || "dark"; }

/* Ultra dark background: "dots" (dot matrix, the default) or "print" (fingerprint). Both sit behind glass
   modules. Saved in the browser as cc_bg. */
function currentBg() { return localStorage.getItem("cc_bg") === "print" ? "print" : "dots"; }
/* cursor: "iron" (soldering iron, default), "wand" or "default" (the normal system cursor). Saved as cc_cursor. */
function currentCursor() { const c = localStorage.getItem("cc_cursor"); return c === "wand" || c === "default" ? c : "iron"; }
function applyCursor(c) {
  if (c) localStorage.setItem("cc_cursor", c);
  c = currentCursor();
  const html = document.documentElement;
  ["iron", "wand", "default"].forEach(k => html.classList.toggle("cur-" + k, k === c));
  // a small nudge towards the spells, only for people who picked the wand
  const hint = matchMedia("(pointer: fine)").matches ? "The wand is listening. Close this and try typing \u201clumos\u201d."
    : "The wand is listening. Try \u201clumos\u201d in the Custom hex box below.";
  $("wandHint").textContent = c === "wand" ? hint : "";
  if (!canCast()) html.classList.remove("lumos");                        // put the wand away and its light goes out
  document.querySelectorAll("[data-cursor-pick]").forEach(b => {
    b.classList.toggle("on", b.dataset.cursorPick === c); b.setAttribute("aria-checked", b.dataset.cursorPick === c);
  });
}
/* The soldering iron heats up while the left button is held: its tip turns red and glows, then cools down. */
function initIronHeat() {
  const glow = document.createElement("div"), html = document.documentElement, on = { passive: true, capture: true };
  glow.className = "iron-glow"; glow.setAttribute("aria-hidden", "true");
  document.body.appendChild(glow);
  const place = e => { glow.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; };
  const cool = () => html.classList.remove("iron-hot");
  window.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse" || e.button !== 0 || currentCursor() !== "iron") return;
    if (e.target.closest && e.target.closest("input[type=text], input[type=number], input:not([type]), textarea")) return;   // text cursor there
    place(e); html.classList.add("iron-hot");
  }, on);
  window.addEventListener("pointermove", e => { if (e.pointerType === "mouse") place(e); }, on);
  ["pointerup", "pointercancel", "dragend", "blur"].forEach(t => window.addEventListener(t, cool, on));
}
/* Lumos also brings out a glowing golden snitch. It darts about, hovers and dodges the mouse, and is blended so it
   looks like it flies behind the text (see .snitch). It never blocks a click; click or tap right on it to catch it
   and it flies off for a few seconds. Nox sends it away. */
const SNITCH_WING = "M5 -3 C12 -13 24 -16 38 -13 C34 -11 32 -10 30 -9 C33 -9 34 -8.6 35 -8 C30 -6.6 27 -6 24 -5.6 C26 -5 27 -4.6 28 -4 C20 -1.6 12 -.6 5 0 Z";
const snitch = { el: null, raf: 0, timer: 0, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, hold: 0, dodge: 0, last: 0, leaving: false };
const lumosLit = () => document.documentElement.classList.contains("lumos");
const between = (a, b) => a + Math.random() * (b - a);
function endSnitch() { cancelAnimationFrame(snitch.raf); snitch.raf = 0; if (snitch.el) { snitch.el.remove(); snitch.el = null; } }
function startSnitch() {
  clearTimeout(snitch.timer);
  if (snitch.raf || !lumosLit() || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const el = snitch.el = document.createElement("div");
  el.className = "snitch"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<svg viewBox="-40 -20 80 40"><defs><radialGradient id="snitchGold" cx=".36" cy=".3" r=".8">
      <stop offset="0" stop-color="#FFF6CF"/><stop offset=".35" stop-color="#F2C14A"/><stop offset="1" stop-color="#8A5A0C"/></radialGradient></defs>
    ${[1, -1].map(m => `<g transform="scale(${m} 1)"><g class="snitch-wing"><path d="${SNITCH_WING}"/><path class="vein" d="M6 -2 C14 -9 24 -12 35 -12.6 M7 -1.6 C15 -6 23 -8 31 -8.2"/></g></g>`).join("")}
    <circle r="6.4" fill="url(#snitchGold)" stroke="#6E470A" stroke-width=".6"/>
    <path d="M-6.2 .6 C-3 2.6 3 2.6 6.2 .6 M-3.4 -5.2 C-1.4 -3 -1.4 -1 -3.6 1.6 M3.4 -5.2 C1.4 -3 1.4 -1 3.6 1.6" fill="none" stroke="#7A4F0B" stroke-width=".7" stroke-linecap="round"/></svg>`;
  document.body.appendChild(el);
  const side = Math.random() < .5 ? -60 : innerWidth + 60;
  Object.assign(snitch, { x: side, y: between(.15, .7) * innerHeight, vx: 0, vy: 0, hold: 0, dodge: 0, leaving: false, last: performance.now() });
  aimSnitch();
  snitch.raf = requestAnimationFrame(flySnitch);
}
/* pick the next spot: usually a short hop, sometimes a long dash; never right next to where it is now */
function aimSnitch(fromX, fromY) {
  const W = innerWidth, H = innerHeight, m = Math.min(50, W * .12);
  const a = fromX === undefined ? Math.random() * Math.PI * 2 : Math.atan2(snitch.y - fromY, snitch.x - fromX) + between(-.7, .7);
  const d = Math.min(W, 900) * (Math.random() < .3 ? between(.5, .9) : between(.15, .4));
  const fold = (v, lo, hi) => Math.max(lo, Math.min(hi, v < lo ? 2 * lo - v : v > hi ? 2 * hi - v : v));   // bounce off the edges
  snitch.tx = fold(snitch.x + Math.cos(a) * d, m, W - m);
  snitch.ty = fold(snitch.y + Math.sin(a) * d * .7, 70, H - 60);
  snitch.hold = 0;
}
function leaveSnitch() { snitch.leaving = true; snitch.tx = snitch.x < innerWidth / 2 ? -160 : innerWidth + 160; snitch.ty = snitch.y - between(40, 200); }
function flySnitch(now) {
  const s = snitch, dt = Math.min(.033, Math.max(0, (now - s.last) / 1000)), t = now / 1000;
  s.last = now;
  if (!s.leaving && !lumosLit()) leaveSnitch();
  const dx = s.tx - s.x, dy = s.ty - s.y;
  if (!s.leaving) {
    if (Math.hypot(dx, dy) < 14) { if (!s.hold) s.hold = now + between(250, 1900); else if (now > s.hold) aimSnitch(); }
    // it notices the mouse, but not instantly, so a quick hand can catch it
    if (spell.mouse && now > s.dodge && Math.hypot(spell.x - s.x, spell.y - s.y) < 75) { s.dodge = now + 1100; aimSnitch(spell.x, spell.y); }
  }
  s.vx += (dx * 16 - s.vx * 6.4) * dt; s.vy += (dy * 16 - s.vy * 6.4) * dt;
  s.x += s.vx * dt; s.y += s.vy * dt;
  if (s.leaving && (s.x < -50 || s.x > innerWidth + 50)) { endSnitch(); if (lumosLit()) s.timer = setTimeout(startSnitch, 4000); return; }
  const bob = Math.sin(t * 5.2) * 3 + Math.sin(t * 8.7) * 1.6, tilt = Math.max(-28, Math.min(28, s.vx * .04));
  s.el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y + bob).toFixed(1)}px) rotate(${tilt.toFixed(1)}deg)`;
  s.raf = requestAnimationFrame(flySnitch);
}
function initSnitch() {
  window.addEventListener("pointerdown", e => {
    if (!snitch.raf || snitch.leaving || Math.hypot(e.clientX - snitch.x, e.clientY - snitch.y) > (e.pointerType === "mouse" ? 18 : 30)) return;
    snitch.el.classList.add("caught");
    showToast("You caught the snitch! 150 points.");
    leaveSnitch();
  }, { passive: true, capture: true });
}
function setBg(b) { localStorage.setItem("cc_bg", b === "print" ? "print" : "dots"); applyTheme(currentTheme()); }

function applyTheme(t) {
  if (!THEME_BG[t]) t = "dark";
  const html = document.documentElement, bg = currentBg();
  html.setAttribute("data-theme", t === "light" ? "light" : "dark");
  html.classList.toggle("ultra", t === "ultra");
  html.classList.toggle("bg-print", t === "ultra" && bg === "print");
  html.classList.toggle("bg-dots", t === "ultra" && bg === "dots");
  localStorage.setItem("cc_theme", t);
  setThemeIcon(t);
  applyAccent();
  document.querySelectorAll("[data-theme-pick]").forEach(b => {
    b.classList.toggle("on", b.dataset.themePick === t); b.setAttribute("aria-checked", b.dataset.themePick === t);
  });
  document.querySelectorAll("[data-bg-pick]").forEach(b => {
    b.classList.toggle("on", b.dataset.bgPick === bg); b.setAttribute("aria-checked", b.dataset.bgPick === bg);
  });
  if (state.mode === "lab" && state.subtab === "builder") { renderBoard(); renderScope(); }
}
/* Minimal fingerprint texture for ultra dark: concentric, slightly wobbly ridge loops around a core,
   each with a few breaks (ridge endings), faded at the edges. Seeded, so it looks the same on every visit.
   It is drawn once into two still images: a grey one for the page and an accent-coloured one that the glass
   modules use as their own background. Both are pinned to the screen (background-attachment: fixed) so they
   line up exactly, and the print looks lit up only where the glass covers it. No script runs while scrolling. */
let fpRidges = "";
function fingerprintSvg(stroke, opacity) {
  const cx = 960, cy = 500;
  if (!fpRidges) {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 34; i++) {
      const base = 14 + i * 20;
      let d = "";
      for (let k = 0; k <= 180; k++) {
        const t = k / 180 * Math.PI * 2;
        // every ridge is a scaled copy of one wobbly, slightly egg-shaped loop, so neighbours never cross
        const wob = 1 + .045 * Math.sin(3 * t + .6) + .025 * Math.sin(5 * t + 1.3) + .012 * Math.sin(9 * t + 2.1);
        const egg = Math.sin(t) > 0 ? 1 - .1 * Math.sin(t) ** 2 : 1;      // a little flatter at the bottom
        d += `${k ? "L" : "M"}${(cx + base * wob * Math.cos(t)).toFixed(0)} ${(cy + base * 1.28 * wob * egg * Math.sin(t)).toFixed(0)}`;
      }
      // ridge endings: long dashes with a few short gaps, different on every ridge
      const gaps = [];
      for (let g = 0; g < 2 + Math.floor(rnd() * 3); g++) gaps.push(Math.round(160 + rnd() * 420), Math.round(14 + rnd() * 22));
      fpRidges += `<path d="${d}" stroke-dasharray="${gaps.join(" ")}" stroke-dashoffset="${Math.round(rnd() * 500)}"/>`;
    }
  }
  const paint = stroke === "grey"
    ? `<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="300" y1="-100" x2="1300" y2="1000"><stop offset="0" stop-color="#9A9A9A"/><stop offset=".55" stop-color="#525252"/><stop offset="1" stop-color="#1E1E1E"/></linearGradient>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 1600 1100" width="1600" height="1100"><defs>${paint}
    <radialGradient id="f" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="820"><stop offset=".4" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <mask id="m" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1600" height="1100"><rect x="-100" y="-100" width="1600" height="1100" fill="url(#f)"/></mask></defs>
    <g fill="none" stroke="${stroke === "grey" ? "url(#g)" : stroke}" stroke-opacity="${opacity}" stroke-width="2.6" stroke-linecap="round" mask="url(#m)">${fpRidges}</g></svg>`;
}
const fpCache = {};
function paintFingerprint() {
  const html = document.documentElement;
  if (!html.classList.contains("bg-print")) return;
  const acc = getComputedStyle(html).getPropertyValue("--accent").trim() || "#F5A524";
  const url = (k, svg) => fpCache[k] || (fpCache[k] = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  html.style.setProperty("--fp-grey", url("grey", fingerprintSvg("grey", .5)));
  html.style.setProperty("--fp-accent", url(acc, fingerprintSvg(acc, .38)));
}

/* Easter egg: type "lumos" anywhere (not in a text box, not on the breadboard where letters add parts)
   and a soft wand light follows the pointer. "nox" puts it out. Nothing is saved. */
/* Hidden "invisible ink" notes: drawn on a layer behind the page that is masked to the lumos light,
   so they only show where the wand shines. [left %, top %, rotation°, size px, text]. Edit freely. */
const SECRET_NOTES = [
  [3, 14, -8, 26, "V = I × R"],
  [84, 9, 6, 24, "τ = RC"],
  [6, 46, 5, 22, "f₀ = 1 / (2π√LC)"],
  [80, 40, -5, 22, "(A + B)' = A'·B'"],
  [2, 78, -4, 21, "Σ I in = Σ I out"],
  [72, 74, 7, 21, "Vo = Vz while Iz > 0"],
  [34, 90, -2, 22, "BB ROY of Great Britain had a Very Good Wife"],
  [40, 4, 3, 21, "Psst… you found the hidden lab notes."],
  [56, 58, -6, 20, "Always add the pull-down resistor."],
  [16, 62, 8, 19, "Silicon diode: 0.7 V. Always."],
  [60, 24, 4, 19, "Q = (1/R)·√(L/C)"],
  [24, 30, -7, 19, "Made by Nithin, Sandeep & Mythrayan"],
  [88, 60, -9, 19, "Type nox to hide these again"],
  [30, 78, 4, 21, "Other words work too: expelliarmus, aguamenti, incendio… and one unforgivable one."],
];
// the makers' Instagram, with a hand-drawn camera glyph
const SECRET_INSTA = `<span class="secret-insta" style="left:6%;top:88%;transform:rotate(-3deg);font-size:22px">
  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"/><circle cx="12" cy="12" r="4.6"/><circle class="dot" cx="17.4" cy="6.6" r="1.1"/></svg>@imblindnotstupid</span>`;
// a little hand-drawn circuit: battery, resistor and LED in a loop
const SECRET_SKETCH = `<svg class="secret-sketch" viewBox="0 0 220 140" style="left:46%;top:36%;transform:rotate(-4deg)">
  <path d="M30 30 H95 l6-10 10 20 10-20 10 20 10-20 6 10 H190 V70 M190 104 V112 H30 V78 M30 62 V30"/>
  <path d="M18 62 H42 M24 78 H36"/>
  <path d="M176 70 H204 L190 92 Z M176 92 H204 M190 92 V104"/>
  <path d="M206 64 l10 -8 M211 72 l10 -8"/>
  <text x="108" y="14">R = 220 Ω</text><text x="4" y="58">9 V</text><text x="150" y="128">LED glows</text>
</svg>`;

/* Colour spells: typed like "lumos". A beam of light leaves the wand tip, climbs to the top of the page, spreads
   along the top edge, and the accent colour slowly changes. "finite" brings the old accent back.
   They need the Elder Wand cursor (phones have no cursor, so there they always work).
   [accent, message, style]. "strike" is a fast crackling bolt, straight along the wand; "curse"
   is a thicker, wilder strike that also flashes and shakes the page a little; "fire" is a stream of flames that
   licks along the top edge; "water" is a flowing jet that sheds drops and splashes. Add a line to add a spell. */
const SPELLS = {
  expelliarmus: ["#FF2D2D", "Expelliarmus!", "strike"],
  vermillious: ["#FF2D2D", "Vermillious!", "strike"],
  avadakedavra: ["#22E052", "Avada Kedavra!", "curse"],
  aguamenti: ["#38BDF8", "Aguamenti! Keep water away from the breadboard.", "water"],
  incendio: ["#FF7A1A", "Incendio! That resistor is getting warm.", "fire"],
};
const BOLT = { charge: .22, hit: .8, release: 1.15, gone: 1.75, end: 2.9 };   // seconds after casting
const STRIKE = { charge: .12, hit: .4, release: 1.05, gone: 1.4, end: 2.6 };
const CURSE = { charge: .3, hit: .5, release: 1.5, gone: 1.85, end: 3.1 };   // gathers longer, hits faster, holds longer
const FLOW = { charge: .2, hit: .75, release: 1.5, gone: 2, end: 3.2 };          // fire and water
const FLAME = ["255,246,214", "255,196,64", "255,112,26", "205,42,16"];         // white-hot, yellow, orange, red
const FLAME_LIGHT = ["255,206,90", "255,150,30", "235,80,20", "110,96,90"];     // on the light theme it ends in smoke
/* soft round blobs, drawn once per colour and stamped many times (much faster than a gradient per flame) */
const blobs = {};
function blob(rgb) {
  if (!blobs[rgb]) {
    const c = blobs[rgb] = document.createElement("canvas"), x = c.getContext("2d");
    c.width = c.height = 64;
    const q = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    q.addColorStop(0, `rgba(${rgb},1)`); q.addColorStop(.4, `rgba(${rgb},.55)`); q.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = q; x.fillRect(0, 0, 64, 64);
  }
  return blobs[rgb];
}
const canCast = () => !matchMedia("(pointer: fine)").matches || currentCursor() === "wand";
const spell = { active: null, before: null, x: null, y: null, mouse: false, bolt: null, canvas: null };
function castSpell(word) {
  const [hex, msg, style] = SPELLS[word], flow = style === "fire" || style === "water", fierce = style === "curse", strike = fierce || style === "strike";
  if (!spell.active) spell.before = localStorage.getItem("cc_accent");   // "finite" goes back to this
  spell.active = word;
  localStorage.setItem("cc_accent", hex);                                // saved now, shown when the beam lands
  const land = () => { fadeAccent(2400); showToast(msg + " Type finite to undo."); };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { spell.bolt = null; land(); return; }
  const running = !!spell.bolt, o = boltOrigin();
  spell.bolt = { hex, strike, fierce, style: flow ? style : null, parts: [], T: fierce ? CURSE : strike ? STRIKE : flow ? FLOW : BOLT, arcs: [], arcAt: -1, land, landed: false, t0: performance.now(), last: 0, ox: o.x, oy: o.y, embers: [],
    tx: Math.max(innerWidth * .07, Math.min(innerWidth * .93, spell.mouse ? o.x - (strike ? o.y : Math.max(160, o.y * .55)) : innerWidth * (strike ? .62 : .5))) };
  if (!running) requestAnimationFrame(drawBolt);
}
/* a small, fading tremble of the page content; the beam and dialogs sit outside .shell and stay still */
function shakePage() {
  const el = document.querySelector(".shell");
  if (!el.animate) return;
  const n = 16, px = innerWidth < 640 ? 2.5 : 4;
  const html = document.documentElement;
  html.classList.add("shaking");                                         // no sideways scrollbar while it moves
  const anim = el.animate(Array.from({ length: n + 1 }, (_, i) => {
    const k = i === n ? 0 : px * (1 - i / n) ** 1.3, side = i % 2 ? 1 : -1;
    return { transform: `translate(${(side * k).toFixed(2)}px, ${((Math.random() * 2 - 1) * k * .8).toFixed(2)}px)` };
  }), { duration: 800, easing: "linear" });
  anim.onfinish = anim.oncancel = () => html.classList.remove("shaking");
}
// with a mouse the beam starts at the cursor's tip; by touch there is no wand, so it rises from the bottom of the screen
function boltOrigin() { return spell.mouse && spell.x !== null ? { x: spell.x, y: spell.y } : { x: innerWidth / 2, y: innerHeight }; }
function drawBolt(now) {
  const b = spell.bolt, W = innerWidth, H = innerHeight;
  if (!b || (now - b.t0 > b.T.end * 1000 && !b.parts.length)) {
    spell.bolt = null;
    if (spell.canvas) { spell.canvas.remove(); spell.canvas = null; }
    return;
  }
  const T = b.T, k = Math.min(devicePixelRatio || 1, 2);
  let c = spell.canvas;
  if (!c) {
    c = spell.canvas = document.createElement("canvas");
    c.className = "spell-beam"; c.setAttribute("aria-hidden", "true");
    document.body.appendChild(c);
  }
  if (c.width !== Math.round(W * k) || c.height !== Math.round(H * k)) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
  const g = c.getContext("2d"), t = Math.max(0, (now - b.t0) / 1000), dt = Math.min(.04, Math.max(0, t - b.last));
  b.last = t;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, W, H);
  const light = currentTheme() === "light";
  g.globalCompositeOperation = light || b.style === "water" ? "source-over" : "lighter";   // water is not a light
  const rate = (innerWidth < 640 ? .55 : 1) * dt * 60;                    // particles per frame, fewer on phones
  const rgb = hexRgb(b.hex).join(","), hot = hexRgb(mixHex(b.hex, "#FFFFFF", .86)).join(",");
  const warm = hexRgb(mixHex(b.hex, "#FFE0B8", .5)).join(",");
  const span = (from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
  const soft = u => u * u * (3 - 2 * u);
  const orb = (x, y, r, a) => {
    if (a <= 0 || r <= 0) return;
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(${hot},${a})`); q.addColorStop(.12, `rgba(${rgb},${a * .75})`);
    q.addColorStop(.4, `rgba(${rgb},${a * .18})`); q.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
  };

  if (t < T.release) { const o = boltOrigin(); b.ox = o.x; b.oy = o.y; }   // the beam stays on the tip while it is held
  const ox = b.ox, oy = b.oy, tx = b.tx;
  // leaves along the wand (up and to the left), then bends up to the top edge
  const reach = oy * .5, cx = b.strike ? (ox + tx) / 2 : spell.mouse ? ox - Math.min(reach, Math.max(0, ox - 10)) * .9 : ox + W * .12, cy = b.strike ? oy / 2 : oy - reach * .9;
  const head = soft(span(T.charge, T.hit)), tail = soft(span(T.release, T.gone));
  const at = (u, strand) => {
    const v = 1 - u, env = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** .7;
    const dx = 2 * v * (cx - ox) + 2 * u * (tx - cx), dy = 2 * v * (cy - oy) + 2 * u * (0 - cy), d = Math.hypot(dx, dy) || 1;
    let off = b.strike ? (Math.sin(u * 31 - t * 47) * 2.2 + Math.sin(u * 73 - t * 83 + 1) * 1.3) * (b.fierce ? 2 : 1)
      : b.style === "water" ? Math.sin(u * 6 - t * 7) * 8 + Math.sin(u * 13 - t * 10 + 1) * 2.5   // a slow, rolling wave
      : Math.sin(u * 9 - t * 11) * 5 + Math.sin(u * 21 - t * 19 + 1) * 2.4;
    if (strand) off += Math.sin(u * 17 - t * 14 + strand * Math.PI) * 11;
    off *= env || 0;
    return [v * v * ox + 2 * v * u * cx + u * u * tx - dy / d * off, v * v * oy + 2 * v * u * cy + dx / d * off, -dy / d, dx / d];
  };
  // a ribbon of light that is thin at both ends
  const ribbon = (pts, w, fill) => {
    const L = [], R = [], n = pts.length - 1;
    pts.forEach(([x, y, nx, ny], i) => {
      const u = i / n, h = w * .5 * Math.min(1, .25 + u * 3) * (b.landed ? 1 : Math.min(1, (1 - u) * 5 + .12));
      L.push([x + nx * h, y + ny * h]); R.push([x - nx * h, y - ny * h]);
    });
    g.beginPath(); L.concat(R.reverse()).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.closePath(); g.fillStyle = fill; g.fill();
  };
  const tangent = (core, i) => {
    const a = core[Math.max(0, i - 1)], c = core[Math.min(70, i + 1)], d = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    return [(c[0] - a[0]) / d, (c[1] - a[1]) / d];
  };
  const flame = (x, y, vx, vy, big) => b.parts.push({ kind: "flame", x, y, vx, vy, age: 0, life: .3 + Math.random() * .45,
    r0: 3 + Math.random() * 3, r1: (big ? 24 : 13) + Math.random() * 12, seed: Math.random() * 7 });
  const drop = (x, y, vx, vy, r, life) => b.parts.push({ kind: "drop", x, y, vx, vy, age: 0, life, r });
  if (head > tail && b.style) {
    const core = Array.from({ length: 71 }, (_, i) => at(tail + (head - tail) * i / 70, 0)), fade = 1 - tail * .6;
    if (b.style === "fire") {
      // flames pour off the stream along its direction, swell, rise and burn out from white-hot to red
      const puff = (i, big) => {
        const [x, y] = core[i], [ux, uy] = tangent(core, i), v = 40 + Math.random() * 110;
        flame(x + (Math.random() - .5) * 6, y + (Math.random() - .5) * 6, ux * v + (Math.random() - .5) * 70, uy * v + (Math.random() - .5) * 70, big);
      };
      for (let k = Math.random(); k < 16 * rate; k++) puff(Math.floor(Math.random() * 70), false);
      if (!b.landed) for (let k = Math.random(); k < 6 * rate; k++) puff(70 - Math.floor(Math.random() * 4), true);   // the fireball in front
      ribbon(core, 9, `rgba(255,140,40,${(light ? .45 : .3) * fade})`);
      ribbon(core, 3, `rgba(${light ? "255,170,60" : "255,236,190"},${.85 * fade})`);
    } else {
      // a jet of water: see-through body, a shine down one side, streaks running along it, drops falling off it
      ribbon(core, 16, `rgba(${rgb},${(light ? .45 : .34) * fade})`);
      ribbon(core, 7, `rgba(${rgb},${.6 * fade})`);
      ribbon(core.map(([x, y, nx, ny]) => [x + nx * 2.8, y + ny * 2.8, nx, ny]), 1.5, `rgba(255,255,255,${(light ? .7 : .55) * fade})`);
      g.lineCap = "round"; g.lineWidth = 1.6; g.strokeStyle = `rgba(${hot},${.75 * fade})`;
      for (let k = 0; k < 7; k++) {
        const i0 = Math.floor(((t * 1.3 + k / 7) % 1) * 64), o = Math.sin(k * 2.1) * 3;
        g.beginPath();
        for (let i = i0; i <= i0 + 6; i++) { const [x, y, nx, ny] = core[i]; i === i0 ? g.moveTo(x + nx * o, y + ny * o) : g.lineTo(x + nx * o, y + ny * o); }
        g.stroke();
      }
      if (!b.landed) { const [hx, hy] = core[70]; g.fillStyle = `rgba(${rgb},.75)`; g.beginPath(); g.arc(hx, hy, 7, 0, 7); g.fill(); }
      for (let k = Math.random(); k < 1.1 * rate; k++) {
        const i = 8 + Math.floor(Math.random() * 62), [x, y, nx, ny] = core[i], [ux, uy] = tangent(core, i), side = Math.random() * 2 - 1;
        drop(x + nx * side * 6, y + ny * side * 6, ux * (60 + Math.random() * 140) + nx * side * 90, uy * (60 + Math.random() * 140) + ny * side * 90, .9 + Math.random() * 1.3, .45 + Math.random() * .4);   // fine spray
      }
    }
  } else if (head > tail) {
    const line = strand => Array.from({ length: 71 }, (_, i) => at(tail + (head - tail) * i / 70, strand));
    const core = line(0), pulse = .92 + .08 * Math.sin(t * 38), fade = 1 - tail * .6;
    const big = b.fierce ? 1.7 : 1;
    for (let i = 9; i >= 1; i--) ribbon(core, (5 + i * i * .75) * big, `rgba(${rgb},${(light ? .05 : .042) * fade})`);
    if (b.strike) {
      // electricity around the beam: new jagged arcs about 20 times a second, some forking away from it
      if (t - b.arcAt > .05) {
        b.arcAt = t;
        const R = () => Math.random() * 2 - 1;
        b.arcs = Array.from({ length: b.fierce ? 6 : 3 }, () => ({ w: (.8 + Math.random() * .8) * big, off: Array.from({ length: 36 }, () => R() * (6 + Math.random() * 13) * big) }))
          .concat(Array.from({ length: b.fierce ? 12 : 5 }, () => ({ w: .9 * big, from: Math.random(), side: Math.random() < .5 ? -1 : 1, len: (35 + Math.random() * 75) * big, off: Array.from({ length: 7 }, () => R() * 8) })));
      }
      for (const arc of b.arcs) {
        g.beginPath();
        arc.off.forEach((o, i) => {
          const q = i / (arc.off.length - 1);
          let x, y;
          if (arc.from === undefined) {                                     // runs along the beam
            const [px, py, nx, ny] = core[Math.round(q * 70)], e = Math.min(1, Math.min(q, 1 - q) * 8);
            x = px + nx * o * e; y = py + ny * o * e;
          } else {                                                          // forks off, leaning forward
            const [px, py, nx, ny] = core[Math.round(arc.from * 70)], f = q * arc.len, e = q * (1 - q) * 4;
            x = px + (ny * .8 + nx * arc.side * .6) * f + nx * o * e; y = py + (-nx * .8 + ny * arc.side * .6) * f + ny * o * e;
          }
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        });
        g.lineJoin = "round";
        g.strokeStyle = `rgba(${rgb},${.2 * fade})`; g.lineWidth = arc.w * 5; g.stroke();
        g.strokeStyle = `rgba(${light ? rgb : warm},${.85 * fade})`; g.lineWidth = arc.w; g.stroke();
      }
      // pulses of power running up the beam
      if (b.landed) [0, .5].forEach(n => { const [px, py] = core[Math.round(((t * 2.6 + n) % 1) * 70)]; orb(px, py, 38 * big, .5 * fade); });
    } else [1, 2].forEach(n => ribbon(line(n), 1.5, `rgba(${rgb},${.6 * fade})`));
    ribbon(core, (light ? 9 : 5.5) * pulse * big, `rgba(${rgb},${.85 * fade})`);
    ribbon(core, 2.4 * pulse * big, `rgba(${hot},${fade})`);
    const [hx, hy] = core[70];
    if (!b.landed) orb(hx, hy, 70 * big, .95);
    if (t < T.hit + .2 && Math.random() < .7) {
      b.embers.push({ x: hx, y: hy, vx: (Math.random() - .5) * 60, vy: 10 + Math.random() * 50, age: 0, life: .5 + Math.random() * .7, r: .6 + Math.random() * .8 });
    }
  }
  // light gathers at the tip first and dies away when the beam lets go
  orb(ox, oy, (20 + 34 * soft(span(0, T.charge))) * (b.fierce ? 1.6 : 1), .9 * soft(span(0, T.charge)) * (1 - span(T.release, T.release + .3)));

  if (t >= T.hit && !b.landed) { b.landed = true; b.land(); if (b.fierce) shakePage(); }
  if (b.landed && b.style === "fire" && t < T.hit + 1.3) {
    // the fire catches along the top edge and spreads both ways, the flames clinging to it
    const spread = (W * .15 + W * soft(span(T.hit, T.hit + 1.1))) * .5;
    for (let k = Math.random(); k < 12 * rate; k++) {
      const x = tx + (Math.random() * 2 - 1) * spread;
      flame(x, 2 + Math.random() * 4, Math.sign(x - tx) * Math.random() * 80, 20 + Math.random() * 90, Math.random() < .4);
    }
  }
  if (b.landed && b.style === "water") {
    if (!b.splashed) {                                                      // splash: a burst of drops falls back down
      b.splashed = true;
      for (let k = 0; k < (W < 640 ? 18 : 30); k++) drop(tx, 3, (Math.random() * 2 - 1) * 300, 40 + Math.random() * 260, 1 + Math.random() * 2, .7 + Math.random() * .5);
    }
    // the water runs out along the top edge as a wavy sheet, thins out and drips
    const a = 1 - soft(span(T.hit + .6, T.end)), r = 40 + (Math.max(tx, W - tx) + 100) * (1 - (1 - span(T.hit, T.end - .6)) ** 3);
    const depth = x => (3 + 6 * (1 - Math.abs(x - tx) / r)) * a * (1 + .35 * Math.sin(x * .045 - t * 6));
    if (a > 0) {
      g.beginPath(); g.moveTo(tx - r, 0);
      for (let x = tx - r; x <= tx + r; x += 8) g.lineTo(x, depth(x));
      g.lineTo(tx + r, 0); g.closePath();
      g.fillStyle = `rgba(${rgb},${(light ? .5 : .4) * a})`; g.fill();
      g.beginPath();
      for (let x = tx - r; x <= tx + r; x += 8) x === tx - r ? g.moveTo(x, depth(x)) : g.lineTo(x, depth(x));
      g.strokeStyle = `rgba(${light ? rgb : hot},${.7 * a})`; g.lineWidth = 1.2; g.stroke();
      for (let k = Math.random(); k < .35 * rate * a; k++) { const x = tx + (Math.random() * 2 - 1) * r; drop(x, depth(x), 0, 20, 1.2 + Math.random() * 1.4, .9); }
    }
  }
  if (b.landed && b.style !== "water") {
    // the light runs out along the top edge in both directions
    const a = 1 - soft(span(T.hit + .5, T.end)), r = 60 + (Math.max(tx, W - tx) + 200) * (1 - (1 - span(T.hit, T.end - .5)) ** 3);
    const wash = g.createLinearGradient(tx - r, 0, tx + r, 0);
    [[0, 0], [.18, .55], [.5, 1], [.82, .55], [1, 0]].forEach(([q, v]) => wash.addColorStop(q, `rgba(${rgb},${v * a})`));
    g.fillStyle = wash; g.fillRect(tx - r, 0, r * 2, 2.5);
    g.save(); g.translate(tx, 0); g.scale(1, Math.min(.5, 130 / r));          // soft glow hanging below the edge
    const q = g.createRadialGradient(0, 0, 0, 0, 0, r);
    q.addColorStop(0, `rgba(${rgb},${.34 * a})`); q.addColorStop(.5, `rgba(${rgb},${.1 * a})`); q.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = q; g.fillRect(-r, 0, r * 2, r); g.restore();
    if (b.fierce) {                                                         // one soft wash of light over the page, then gone
      g.fillStyle = `rgba(${rgb},${.16 * (1 - soft(span(T.hit, T.hit + .9)))})`; g.fillRect(0, 0, W, H);
    }
    orb(tx, 0, b.fierce ? 220 : 120, .9 * (1 - soft(span(T.hit, T.gone))));
  }
  // flames and drops
  b.parts = b.parts.filter(p => (p.age += dt) < p.life && p.y < H + 20);
  for (const p of b.parts) {
    const q = p.age / p.life;
    if (p.kind === "flame") {
      const drag = Math.exp(-2.6 * dt);
      p.vx *= drag; p.vy = p.vy * drag - 260 * dt;                           // hot air rises
      p.x += p.vx * dt + Math.sin(p.age * 17 + p.seed) * 26 * dt; p.y += p.vy * dt;
      const r = p.r0 + (p.r1 - p.r0) * Math.sqrt(q), col = (light ? FLAME_LIGHT : FLAME)[Math.min(3, Math.floor(q * 4))];
      g.globalAlpha = (1 - q) ** .8 * (light ? .42 : .5) * (.8 + Math.random() * .2);
      g.drawImage(blob(col), p.x - r, p.y - r, r * 2, r * 2);
    } else {
      p.vy += 1100 * dt; p.x += p.vx * dt; p.y += p.vy * dt;                 // falls, stretched along its path
      g.globalAlpha = (1 - q) ** 1.5;
      g.lineCap = "round"; g.lineWidth = p.r * 2; g.strokeStyle = `rgba(${rgb},.8)`;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .012, p.y - p.vy * .012); g.stroke();
      g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.arc(p.x - p.r * .3, p.y - p.r * .3, p.r * .4, 0, 7); g.fill();
    }
  }
  g.globalAlpha = 1;
  b.embers = b.embers.filter(e => (e.age += dt) < e.life);
  for (const e of b.embers) {
    e.x += e.vx * dt; e.y += e.vy * dt;
    g.fillStyle = `rgba(${rgb},${(1 - e.age / e.life) * .8})`;
    g.beginPath(); g.arc(e.x, e.y, e.r, 0, 7); g.fill();
  }
  requestAnimationFrame(drawBolt);
}

function initLumos() {
  let typed = "";
  const light = document.createElement("div");
  light.className = "lumos-light";
  light.setAttribute("aria-hidden", "true");
  document.body.appendChild(light);
  const secret = document.createElement("div");
  secret.className = "secret-ink";
  secret.setAttribute("aria-hidden", "true");
  document.body.prepend(secret);
  const html = document.documentElement;
  const shine = () => { html.style.setProperty("--mx", spell.x + "px"); html.style.setProperty("--my", spell.y + "px"); };
  // always know where the wand tip is, so a spell starts there even if the mouse hasn't moved since
  const track = e => {
    spell.x = e.clientX; spell.y = e.clientY; spell.mouse = e.pointerType === "mouse";
    if (html.classList.contains("lumos")) shine();
  };
  const reveal = () => {
    if (!secret.innerHTML) {
      // handwriting font, loaded only the first time someone finds the easter egg
      const f = document.createElement("link");
      f.rel = "stylesheet"; f.href = "https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&display=swap";
      document.head.appendChild(f);
      secret.innerHTML = SECRET_NOTES.map(([x, y, r, s, t]) =>
        `<span style="left:${x}%;top:${y}%;transform:rotate(${r}deg);font-size:${s}px">${escapeHtml(t)}</span>`).join("") + SECRET_INSTA + SECRET_SKETCH;
    }
  };
  document.addEventListener("keydown", e => {
    const tag = (e.target.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (state.mode === "lab" && state.subtab === "builder" && state.labView === "board") return;
    if (!/^[a-z]$/i.test(e.key)) return;
    typed = (typed + e.key.toLowerCase()).slice(-14);
    if (cast(typed)) typed = "";
  });
  // runs the spell that the text ends with; also used by the colour box in settings, so phones can cast too
  const cast = text => {
    const word = Object.keys(SPELLS).find(w => text.endsWith(w));
    const lit = html.classList.contains("lumos");
    if ((word || (text.endsWith("lumos") && !lit)) && !canCast()) showToast("Only the Elder Wand can do that. Pick it in Settings.");
    else if (word) castSpell(word);
    else if (text.endsWith("lumos") && !lit) {
      reveal();
      if (spell.x !== null) shine();
      html.classList.add("lumos");
      startSnitch();
      showToast(currentTheme() === "light" ? "Lumos! (It was already quite bright in here.) Type nox to put it out." : "Lumos! Type nox to put it out.");
    } else if (text.endsWith("finite") && (spell.active || lit)) {
      if (spell.active) setAccent(spell.before, 1200);
      if (lit) putOut();
      showToast("Finite! Everything is back to normal.");
    } else if (text.endsWith("nox") && lit) {
      putOut();
      showToast("Nox.");
    } else return false;
    return true;
  };
  const putOut = () => html.classList.remove("lumos");
  window.castWord = cast;
  ["pointermove", "pointerover", "pointerdown"].forEach(t => window.addEventListener(t, track, { passive: true, capture: true }));
}

function toggleTheme() { applyTheme(currentTheme() === "light" ? "dark" : "light"); }
function initTheme() { applyTheme(currentTheme()); applyCursor(); $("settingsBtn").innerHTML = ICON.gear; }
function setThemeIcon(theme) {
  const b = $("themeBtn");
  b.innerHTML = theme === "light" ? ICON.moon : ICON.sun;
  b.title = theme === "light" ? "Switch to dark theme" : "Switch to light theme";
  b.setAttribute("aria-label", b.title);
}

/* colour maths for readable accents (WCAG relative luminance) */
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgbHex(c) { return "#" + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase(); }
function lum(h) { return hexRgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; })
  .reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0); }
function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
function mixHex(a, b, t) { const p = hexRgb(a), q = hexRgb(b); return rgbHex(p.map((v, i) => v + (q[i] - v) * t)); }
/* Push the colour toward white (dark themes) or black (light theme) until it reads at 4.5:1 on the page. */
function readableAccent(hex, bg) {
  const toward = lum(bg) > .5 ? "#000000" : "#FFFFFF";
  let c = hex;
  for (let t = .05; contrast(c, bg) < 4.5 && t <= 1; t += .05) c = mixHex(hex, toward, t);
  return c;
}
function normHex(v) {
  v = (v || "").trim().replace(/^#?/, "#");
  if (/^#[0-9a-f]{3}$/i.test(v)) v = "#" + v.slice(1).split("").map(x => x + x).join("");
  return /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : null;
}
const ACCENT_PROPS = ["--accent", "--accent-2", "--accent-hover", "--accent-bg", "--on-accent", "--neon"];
function paintAccent(acc) {
  const st = document.documentElement.style, light = currentTheme() === "light";
  const on = contrast(acc, "#000000") >= contrast(acc, "#FFFFFF") ? "#0B0D10" : "#FFFFFF";
  const [r, g, b2] = hexRgb(acc);
  st.setProperty("--accent", acc); st.setProperty("--accent-2", acc);
  st.setProperty("--accent-hover", mixHex(acc, light ? "#000000" : "#FFFFFF", .14));
  st.setProperty("--accent-bg", `rgba(${r},${g},${b2},${light ? .1 : .14})`);
  st.setProperty("--on-accent", on);
  st.setProperty("--neon", acc);
}
let accentFade = 0;
function applyAccent() {
  cancelAnimationFrame(accentFade);
  const st = document.documentElement.style, hex = normHex(localStorage.getItem("cc_accent"));
  if (hex) paintAccent(readableAccent(hex, THEME_BG[currentTheme()] || THEME_BG.dark));
  else ACCENT_PROPS.forEach(p => st.removeProperty(p));
  paintFingerprint();
  renderSettings();
}
/* Move slowly from the colour on screen to the saved one. */
function fadeAccent(ms) {
  const shown = () => normHex(getComputedStyle(document.documentElement).getPropertyValue("--accent"));
  const from = shown();
  applyAccent();
  const to = shown();
  if (!from || !to || from === to) return;
  paintAccent(from);
  const t0 = performance.now();
  const step = now => {
    const u = Math.max(0, Math.min(1, (now - t0) / ms));
    if (u >= 1) { applyAccent(); return; }
    paintAccent(mixHex(from, to, u * u * (3 - 2 * u)));
    accentFade = requestAnimationFrame(step);
  };
  accentFade = requestAnimationFrame(step);
}
function setAccent(hex, fadeMs) {
  spell.active = spell.bolt = null;                // picking a colour ends a colour spell
  if (hex) localStorage.setItem("cc_accent", hex); else localStorage.removeItem("cc_accent");
  if (fadeMs) fadeAccent(fadeMs); else applyAccent();
}

/* settings dialog */
function renderSettings() {
  const box = $("setSwatches"); if (!box) return;
  const cur = normHex(localStorage.getItem("cc_accent"));
  box.innerHTML = ACCENTS.map(([name, hex], i) => {
    const on = cur ? cur === hex : i === 0;
    return `<button type="button" class="swatch${on ? " on" : ""}" role="radio" aria-checked="${on}" title="${name} ${hex}"
      aria-label="${name}" style="--sw:${hex}" onclick="setAccent(${i ? `'${hex}'` : "null"})"><span></span>${name}</button>`;
  }).join("");
  $("setHexPrev").style.background = cur || "var(--accent)";
  if (document.activeElement !== $("setHex")) $("setHex").value = cur && !ACCENTS.some(a => a[1] === cur) ? cur : "";
}
function toggleSettings(open) {
  $("settingsModal").classList.toggle("open", open);
  if (open) { renderSettings(); $("setErr").textContent = ""; setTimeout(() => $("settingsClose").focus(), 0); }
  else $("settingsBtn").focus();
}
/* "Sign in" is a friendly joke: the site has no accounts. The "I WANT TO SIGN IN" button runs away from
   the pointer (or a tapping finger) and hands focus to "Okay fine", which sends you off to learn. */
const SIGNIN_TAUNTS = ["Nope.", "Nice try :)", "Not happening!", "Too slow!", "It's too much work, remember?", "Okay fine is right there →", "Persistent, aren't you?"];
const signin = { dodges: 0, broken: false };
const SIGNIN_TRIES = 4;     // on this attempt the button gives up and shatters
function toggleSignin(open) {
  $("signinModal").classList.toggle("open", open);
  if (open) {
    signin.dodges = 0; signin.broken = false;
    const run = $("signinRun");
    run.classList.remove("fled", "cracking"); run.hidden = false; run.style.left = run.style.top = "";
    $("signinNo").classList.remove("beckon");
    $("signinPlay").querySelectorAll(".shard, .signin-half").forEach(n => n.remove());
    $("signinTaunt").textContent = "";
    setTimeout(() => $("signinNo").focus(), 0);
  } else $("signInBtn").focus();
}
function dodgeSignin(px, py) {
  if (signin.broken) return;
  if (signin.dodges >= SIGNIN_TRIES - 1) { shatterSignin(); return; }
  const card = $("signinPlay"), run = $("signinRun"), stay = $("signinNo");   // the button only runs around inside this area
  const b = run.getBoundingClientRect();
  if (px === undefined) { px = b.left + b.width / 2; py = b.top + b.height / 2; }
  if (!run.classList.contains("fled")) {           // leave the button row first, so "Okay fine" settles before we measure it
    const c0 = card.getBoundingClientRect();
    run.style.left = (b.left - c0.left) + "px"; run.style.top = (b.top - c0.top) + "px";
    run.classList.add("fled");
  }
  const c = card.getBoundingClientRect(), o = stay.getBoundingClientRect();
  const pad = 10, w = b.width, h = b.height;
  let best = null, bestD = -1;
  for (let i = 0; i < 80; i++) {
    const gap = i < 50 ? 14 : 4;                   // prefer clear space around "Okay fine"; squeeze in if the screen is narrow
    const x = pad + Math.random() * Math.max(0, c.width - w - 2 * pad), y = pad + Math.random() * Math.max(0, c.height - h - 2 * pad);
    const ax = c.left + x, ay = c.top + y;
    const hitsStay = ax < o.right + gap && ax + w > o.left - gap && ay < o.bottom + gap && ay + h > o.top - gap;
    if (hitsStay) continue;
    const d = Math.hypot(ax + w / 2 - px, ay + h / 2 - py);
    if (d > bestD) { bestD = d; best = [x, y]; }
  }
  if (!best) return;
  void run.offsetWidth;                            // start the slide from where it was
  run.style.left = best[0] + "px"; run.style.top = best[1] + "px";
  $("signinTaunt").textContent = SIGNIN_TAUNTS[signin.dodges++ % SIGNIN_TAUNTS.length];
  stay.focus();
}
/* After too many tries the button cracks, splits in two, then breaks into falling shards,
   and "Okay fine" starts to glow slowly so you know where to go. */
function shatterSignin() {
  signin.broken = true;
  const run = $("signinRun"), play = $("signinPlay"), stay = $("signinNo");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const p = play.getBoundingClientRect(), b = run.getBoundingClientRect();
  const x = b.left - p.left, y = b.top - p.top, w = b.width, h = b.height;
  $("signinTaunt").textContent = "…it broke. Guess that settles it.";
  const done = () => { stay.classList.add("beckon"); stay.focus(); };
  if (still) { run.hidden = true; done(); return; }

  run.classList.add("cracking");                              // 1. crack and shake
  setTimeout(() => {
    run.hidden = true;                                         // 2. split along the crack
    const halves = ["left", "right"].map(side => {
      const half = run.cloneNode(true);
      half.removeAttribute("id"); half.hidden = false;
      half.className = "btn outline signin-run fled signin-half " + side;
      half.style.left = x + "px"; half.style.top = y + "px"; half.style.width = w + "px";
      half.setAttribute("aria-hidden", "true"); half.tabIndex = -1;
      play.appendChild(half);
      half.animate([{ transform: "translate(0,0) rotate(0)" },
        { transform: `translate(${side === "left" ? -7 : 7}px, 2px) rotate(${side === "left" ? -6 : 6}deg)` }],
        { duration: 260, easing: "ease-out", fill: "forwards" });
      return half;
    });
    setTimeout(() => {                                         // 3. burst into shards that fall
      halves.forEach(hh => hh.remove());
      const col = getComputedStyle(document.documentElement).getPropertyValue("--fg").trim() || "#E8EAED";
      for (let i = 0; i < 16; i++) {
        const sh = document.createElement("span");
        sh.className = "shard";
        const sx = x + Math.random() * w, sy = y + Math.random() * h, size = 5 + Math.random() * 7;
        sh.style.cssText = `left:${sx}px;top:${sy}px;width:${size}px;height:${size}px;background:${i % 3 ? col : "var(--mut)"}`;
        sh.style.clipPath = `polygon(${Math.random() * 40}% 0, 100% ${Math.random() * 50}%, ${50 + Math.random() * 50}% 100%, 0 ${40 + Math.random() * 60}%)`;
        play.appendChild(sh);
        const dx = (sx - (x + w / 2)) * (1.4 + Math.random()) + (Math.random() - .5) * 40;
        const up = -(20 + Math.random() * 40), fall = 110 + Math.random() * 90, spin = (Math.random() - .5) * 720;
        sh.animate([
          { transform: "translate(0,0) rotate(0)", opacity: 1 },
          { transform: `translate(${dx * .5}px, ${up}px) rotate(${spin * .4}deg)`, opacity: 1, offset: .3 },
          { transform: `translate(${dx}px, ${fall}px) rotate(${spin}deg)`, opacity: 0 },
        ], { duration: 900 + Math.random() * 500, easing: "cubic-bezier(.2,.6,.4,1)", fill: "forwards" })
          .onfinish = () => sh.remove();
      }
      setTimeout(done, 450);                                   // 4. the light points to "Okay fine"
    }, 300);
  }, 420);
}

function initSignin() {
  const run = $("signinRun"), card = document.querySelector(".signin-card");   // chase it anywhere on the card
  $("signInBtn").onclick = () => toggleSignin(true);
  $("signinClose").onclick = () => toggleSignin(false);
  $("signinNo").onclick = () => { toggleSignin(false); if (state.mode === "home") startTrack("analog"); };
  // run away when the pointer comes close, or the moment it is touched, focused or clicked
  card.addEventListener("pointermove", e => {
    const b = run.getBoundingClientRect();
    const near = e.clientX > b.left - 18 && e.clientX < b.right + 18 && e.clientY > b.top - 18 && e.clientY < b.bottom + 18;
    if (near) dodgeSignin(e.clientX, e.clientY);
  });
  run.addEventListener("pointerdown", e => { e.preventDefault(); dodgeSignin(e.clientX, e.clientY); });
  run.addEventListener("focus", () => dodgeSignin());
  run.addEventListener("click", e => { e.preventDefault(); dodgeSignin(); });
  $("signinModal").onclick = e => { if (e.target === $("signinModal")) toggleSignin(false); };
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && $("signinModal").classList.contains("open")) toggleSignin(false);
  });
}

function initSettings() {
  $("settingsBtn").onclick = () => toggleSettings(true);
  $("settingsClose").onclick = () => toggleSettings(false);
  $("settingsModal").onclick = e => { if (e.target === $("settingsModal")) toggleSettings(false); };
  document.querySelectorAll("[data-theme-pick]").forEach(b => b.onclick = () => applyTheme(b.dataset.themePick));
  document.querySelectorAll("[data-cursor-pick]").forEach(b => b.onclick = () => applyCursor(b.dataset.cursorPick));
  document.querySelectorAll("[data-bg-pick]").forEach(b => b.onclick = () => { setBg(b.dataset.bgPick); if (currentTheme() !== "ultra") applyTheme("ultra"); });
  $("setHex").oninput = () => { const h = normHex($("setHex").value); if (h) $("setHexPrev").style.background = h; };
  $("setHexForm").onsubmit = e => {
    e.preventDefault();
    const word = $("setHex").value.replace(/\s+/g, "").toLowerCase();
    if (/^[a-z]+$/.test(word) && castWord(word)) {
      $("setHex").value = ""; $("setErr").textContent = ""; $("setHex").blur(); toggleSettings(false); return;
    }
    const h = normHex($("setHex").value);
    if (!h) { $("setErr").textContent = "Enter a hex colour like #22D3EE or #2DE."; return; }
    $("setErr").textContent = ""; setAccent(h);
    const used = document.documentElement.style.getPropertyValue("--accent").trim();
    if (used && used !== h) $("setErr").textContent = `Shown as ${used} here so text stays readable on this background.`;
  };
  $("setReset").onclick = () => { $("setHex").value = ""; $("setErr").textContent = ""; setAccent(null); };
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && $("settingsModal").classList.contains("open")) toggleSettings(false);
  });
}

/* ================= AI TUTOR CHAT =================
   A real conversation: every message goes to the server with the earlier messages and the live
   page state; the reply streams in piece by piece and is shown as formatted Markdown. */
const CHAT_GREETING = "Hi! I'm your lab tutor. Ask me any study question: how a circuit works, why your waveform looks the way it does, a derivation, or a viva question. I can see the circuit you're working on. I only answer educational questions.";
const chat = { history: [], busy: false, abort: null, status: null };
 
function toggleChat() {
  const dock = $("chatDock");
  dock.classList.toggle("open");
  if (dock.classList.contains("open")) { $("chatInput").focus(); loadTutorStatus(); }
}
function toggleChatSize() {
  $("chatDock").classList.toggle("wide");
  $("chatExpand").textContent = $("chatDock").classList.contains("wide") ? "⇲" : "⛶";
}
 
async function loadTutorStatus() {
  if (chat.status) return;
  try {
    const r = await fetch("/api/tutor-status");
    chat.status = await r.json();
  } catch (e) { chat.status = { provider: "offline" }; }
  const st = chat.status;
  $("chatStatus").textContent = st.provider === "claude" ? `Claude (${st.model}) · sees your live circuit`
    : st.provider === "gemini" ? `Gemini (${st.model}) · sees your live circuit`
    : "Offline mode: add an API key to .env for full chat";
  $("chatStatus").classList.toggle("offline", st.provider === "offline");
}
 
function newChat() {
  if (chat.abort) chat.abort.abort();
  chat.history = [];
  $("chatMsgs").innerHTML = "";
  appendChatMsg("bot", CHAT_GREETING);
  $("chatInput").focus();
}
 
function sendQuickChat(text) {
  $("chatInput").value = text;
  sendChat();
}
 
// what the tutor should know about the page right now
function chatContext() {
  const b = activeBoard();
  const sim = state.simResult || { faults: [], warnings: [] };
  const ctx = {
    page: state.mode === "home" ? "the welcome page" : state.mode === "quiz" ? "the quiz"
      : state.subtab === "basics" ? "the 'Learn the idea' page" : `the lab (${state.labView === "board" ? (state.boardMode === "sandbox" ? "Build it yourself" : "Ready-made circuit") : state.labView})`,
    boardMode: state.boardMode,
    variantId: state.variantId,
    comps: b.comps.map(c => ({ id: c.id, type: c.type, props: c.props, ...(c.rot ? { rot: c.rot } : {}) })),
    wires: b.wires.map(w => ({ from: w.from, to: w.to })),
    faults: sim.faults,
    warnings: sim.warnings,
  };
  // live numbers from the simulator
  const m = {};
  if (sim.wave && sim.wave.vout) {
    const r2 = v => Math.round(v * 100) / 100;
    m.vo_max = r2(Math.max(...sim.wave.vout));
    m.vo_min = r2(Math.min(...sim.wave.vout));
    m.vi_peak = sim.vp;
    m.freq = sim.freq;
  } else if (sim.nl && sim.V) {
    const pins = {};
    b.comps.forEach(c => (COMP_DEFS[c.type].pins || []).forEach(p => {
      const i = sim.nl.node(`${c.id}.${p.id}`);
      if (Object.keys(pins).length < 40) pins[`${c.id}.${p.id}`] = i >= 0 ? Math.round(sim.V[i] * 100) / 100 : 0;
    }));
    m.dc_pin_volts = pins;
  }
  if (sim.ledStatuses && Object.keys(sim.ledStatuses).length) {
    m.leds = Object.fromEntries(Object.entries(sim.ledStatuses).map(([id, st]) => [id, st.burnt ? "burnt out" : st.on ? `on (${st.curMa.toFixed(1)} mA)` : "off"]));
  }
  ctx.measurements = m;
  if (state.labView === "switchsim") ctx.switchSim = SwitchLogic.snapshot();
  if (state.labView === "logicsim") ctx.logicSim = LogicLab.snapshot();
  if (state.labView === "kmap") ctx.kmap = KMap.snapshot();
  if (state.labView === "boolsim") ctx.boolLab = BoolLab.snapshot();
  if (state.labView === "rescode") ctx.resistorColourCode = ResCode.snapshot();
  return ctx;
}
 
async function sendChat() {
  const inp = $("chatInput");
  const text = inp.value.trim();
  if (chat.busy) { if (chat.abort) chat.abort.abort(); return; }
  if (!text) return;
  inp.value = "";
  autoGrow(inp);
  appendChatMsg("user", text);
  const bubble = appendChatMsg("bot", "", "pending");
  bubble.innerHTML = `<span class="typing"><i></i><i></i><i></i></span>`;
  setChatBusy(true);
 
  let reply = "";
  chat.abort = new AbortController();
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Page-Id": PAGE_ID },
      signal: chat.abort.signal,
      body: JSON.stringify({ message: text, history: chat.history, topic_id: state.topicId, context: chatContext() }),
    });
    if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", errorText = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        let ev;
        try { ev = JSON.parse(line); } catch (e) { continue; }
        if (ev.t) { reply += ev.t; bubble.innerHTML = renderMarkdown(reply); scrollChat(); }
        if (ev.error) errorText = ev.error;
      }
    }
    if (errorText) {
      bubble.classList.add("err");
      bubble.innerHTML = renderMarkdown((reply ? reply + "\n\n" : "") + "" + errorText
        + "\n\nFix the key or model in `.env`, restart `python app.py`, then ask again.");
    }
  } catch (err) {
    if (err.name === "AbortError") reply += reply ? "\n\n*(stopped)*" : "*(stopped)*";
    else { bubble.classList.add("err"); reply = ""; bubble.innerHTML = renderMarkdown("Could not reach the tutor. Check that `python app.py` is still running."); }
    if (reply) bubble.innerHTML = renderMarkdown(reply);
  } finally {
    bubble.classList.remove("pending");
    if (reply) {
      chat.history.push({ role: "user", content: text }, { role: "assistant", content: reply });
      chat.history = chat.history.slice(-24);
    }
    chat.abort = null;
    setChatBusy(false);
    scrollChat();
  }
}
 
function setChatBusy(b) {
  chat.busy = b;
  const btn = $("chatSend");
  btn.textContent = b ? "■ Stop" : "Send";
  btn.classList.toggle("stop", b);
}
 
function scrollChat() { const box = $("chatMsgs"); box.scrollTop = box.scrollHeight; }
 
function appendChatMsg(role, text, extraClass) {
  const box = $("chatMsgs");
  const div = document.createElement("div");
  div.className = "msg " + role + (extraClass ? " " + extraClass : "");
  if (role === "bot") div.innerHTML = renderMarkdown(text); else div.textContent = text;
  box.appendChild(div);
  scrollChat();
  return div;
}
 
function autoGrow(t) { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 140) + "px"; }
 
/* The AI sometimes writes LaTeX ($\eta$, $V_m$, \frac{a}{b}) even though it is told not to.
   Turn it into plain symbols, with <sub>/<sup> for indices (input is already HTML-escaped). */
const LATEX_SYMBOLS = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", eta: "η", theta: "θ", lambda: "λ",
  mu: "µ", pi: "π", rho: "ρ", sigma: "σ", Sigma: "Σ", tau: "τ", phi: "φ", omega: "ω", Omega: "Ω", times: "×",
  cdot: "·", approx: "≈", neq: "≠", ne: "≠", le: "≤", leq: "≤", ge: "≥", geq: "≥", pm: "±", infty: "∞",
  rightarrow: "→", to: "→", Rightarrow: "⇒", leftrightarrow: "↔", oplus: "⊕", odot: "⊙", degree: "°", circ: "°",
  overline: "", bar: "", quad: " ", qquad: "  ", left: "", right: "" };
function latexToText(t) {
  let prev;
  do {
    prev = t;
    t = t.replace(/\\(?:text|mathrm|mathbf|textbf|operatorname)\{([^{}]*)\}/g, "$1")
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)")
      .replace(/\\sqrt\{([^{}]*)\}/g, "√($1)")
      .replace(/_\{([^{}]*)\}/g, "<sub>$1</sub>").replace(/\^\{([^{}]*)\}/g, "<sup>$1</sup>");
  } while (t !== prev);
  return t.replace(/\\([A-Za-z]+)/g, (m, w) => (w in LATEX_SYMBOLS ? LATEX_SYMBOLS[w] : w))
    .replace(/_([A-Za-z0-9])/g, "<sub>$1</sub>").replace(/\^([A-Za-z0-9])/g, "<sup>$1</sup>")
    .replace(/[{}]/g, "").replace(/\\,|\\;|\\!/g, " ");
}

/* small, safe Markdown renderer: everything is escaped first, then formatting is added */
function renderMarkdown(src) {
  const esc = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = t => esc(t)
    .replace(/\$\$([^$]+)\$\$|\$([^$\n]+)\$|\\\((.+?)\\\)/g, (m, a, b, c) => latexToText(a || b || c))
    .replace(/\\([A-Za-z]+)/g, (m, w) => (w in LATEX_SYMBOLS ? LATEX_SYMBOLS[w] : m))
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const out = [];
  let list = null, para = [], table = null;
  const flushPara = () => { if (para.length) { out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; } };
  const cells = l => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());
  const flushTable = () => {
    if (!table) return;
    const [head, ...rows] = table;
    out.push(`<div class="md-table"><table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join("")}</tr></thead>`
      + `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
    table = null;
  };
  const flushList = () => { if (list) { out.push(`<${list.tag}>${list.items.map(i => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`); list = null; } };
  const parts = String(src || "").split(/```/);
  parts.forEach((chunk, k) => {
    if (k % 2 === 1) {   // fenced code block
      flushPara(); flushList(); flushTable();
      out.push(`<pre><code>${esc(chunk.replace(/^[a-z]*\n/, ""))}</code></pre>`);
      return;
    }
    chunk.split("\n").forEach(line => {
      if (/^\s*\|.*\|\s*$/.test(line)) {          // Markdown table row
        flushPara(); flushList();
        if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) return;   // the |---|---| line under the header
        (table = table || []).push(cells(line));
        return;
      }
      flushTable();
      const h = line.match(/^\s*#{1,4}\s+(.*)/);
      const ul = line.match(/^\s*[-*•]\s+(.*)/);
      const ol = line.match(/^\s*\d+[.)]\s+(.*)/);
      if (h) { flushPara(); flushList(); out.push(`<h4>${inline(h[1])}</h4>`); }
      else if (ul || ol) {
        flushPara();
        const tag = ul ? "ul" : "ol";
        if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
        list.items.push((ul || ol)[1]);
      } else if (!line.trim()) { flushPara(); flushList(); }
      else { flushList(); para.push(line); }
    });
  });
  flushPara(); flushList(); flushTable();
  return out.join("");
}
 
/* ================= BOARD STATE ================= */
function loadPresetInto(targetMode, presetKey) {
  const p = PRESETS[presetKey] || PRESETS.ohms_law;
  views[targetMode] = null;
  state.boards[targetMode] = {
    comps: JSON.parse(JSON.stringify(p.comps)),
    wires: JSON.parse(JSON.stringify(p.wires)),
  };
  if (state.boardMode === targetMode) {
    state.selectedCompId = state.boards[targetMode].comps[0]?.id || null;
    state.pendingPin = null;
    runCircuitSolver();
  }
}
 
/* Props for a newly placed part: the part's defaults, overridden by the current topic's
   part_defaults (topics.py). The multiplier topic gives ideal diodes and a 47 kΩ load (with the usual 1000 Hz and 1 µF),
   so a circuit built by hand behaves like the presets. */
function partDefaults(type) {
  const topic = state.topics.find(t => t.id === state.topicId);
  const extra = (topic && topic.part_defaults && topic.part_defaults[type]) || {};
  return { ...JSON.parse(JSON.stringify(COMP_DEFS[type].props)), ...extra };
}

// true while the sandbox still holds only the starter parts (AC source, probe, ground)
function sandboxIsBlank() {
  const sb = state.boards.sandbox;
  return sb.comps.length === 3 && sb.wires.length === 1 && sb.comps.every(c => c.id.endsWith("_user"));
}

function initBlankSandbox() {
  views.sandbox = null;
  state.boards.sandbox = {
    comps: [
      { id: "vi_user", type: "ac_v", x: 45, y: 150, props: partDefaults("ac_v") },
      { id: "vo_user", type: "probe", x: 520, y: 120, props: {} },
      { id: "gnd_user", type: "gnd", x: 260, y: 330, props: {} },
    ],
    wires: [{ from: "vi_user.n", to: "gnd_user.g", color: "#94a3b8" }],
  };
}
 
function switchBoardMode(newMode) {
  state.labView = "board";
  state.boardMode = newMode;
  state.selectedCompId = activeBoard().comps[0]?.id || null;
  state.pendingPin = null;
  runCircuitSolver();
  renderWorkspace();
}
 
function toggleRefView() {
  state.refView = state.refView === "diagram" ? "board" : "diagram";
  state.pendingPin = null;
  renderWorkspace();
}
 
function selectVariant(vId) {
  state.variantId = vId;
  state.boardMode = "reference";
  loadPresetInto("reference", vId);
  renderWorkspace();
}
 
/* ================= EDITING ================= */
function addComponent(type) {
  const v = currentView(), def = COMP_DEFS[type];
  const spot = freeSpot(def, v.cx - def.w / 2, v.cy - def.h / 2);
  addComponentAt(type, spot.x, spot.y);
  // the free spot can be outside the box when that part of the board is full: move the view to it
  const r = boardSize();
  if (Math.abs(spot.x + def.w / 2 - v.cx) > (r.width / v.s - def.w) / 2 || Math.abs(spot.y + def.h / 2 - v.cy) > (r.height / v.s - def.h) / 2) {
    setView(spot.x + def.w / 2, spot.y + def.h / 2, v.s);
  }
}

// the empty place nearest to (x, y), searched in growing rings, with room for wires around the part
function freeSpot(def, x, y) {
  const boxes = activeBoard().comps.map(compBox), GAP = 24, STEP = 30;
  const free = (px, py) => px > WORLD.x0 + 6 && py > WORLD.y0 + 6 && px + def.w < WORLD.x1 - 6 && py + def.h < WORLD.y1 - 6
    && boxes.every(b => px + def.w + GAP < b.x0 || px > b.x1 + GAP || py + def.h + GAP < b.y0 || py > b.y1 + GAP);
  for (let ring = 0; ring < 45; ring++) {
    let best = null, bestD = Infinity;
    for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
      const px = x + i * STEP, py = y + j * STEP, d = i * i + j * j;
      if (d < bestD && free(px, py)) { best = { x: px, y: py }; bestD = d; }
    }
    if (best) return best;
  }
  return { x, y };
}
 
function addComponentAt(type, x, y) {
  const { comps } = activeBoard();
  const id = `${type}_${Math.floor(100 + Math.random() * 900)}`;
  const c = { id, type, x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10, props: partDefaults(type) };
  keepOnBoard(c);
  comps.push(c);
  state.selectedCompId = id;
  runCircuitSolver();
  renderInspector();
}
 
function updateProp(id, key, val) {
  const c = activeBoard().comps.find(x => x.id === id);
  if (!c) return;
  if (typeof val === "number" && !Number.isFinite(val)) return; // ignore empty/invalid numeric input
  c.props[key] = val;
  runCircuitSolver();
  renderInspector();
}
 
function toggleSwitch(id) {
  const c = activeBoard().comps.find(x => x.id === id);
  if (c) { c.props.closed = !c.props.closed; runCircuitSolver(); renderInspector(); }
}
 
// keep a (possibly rotated) part inside the board
function keepOnBoard(c) {
  const b = compBox(c);
  if (b.x0 < WORLD.x0 + 6) c.x += WORLD.x0 + 6 - b.x0;
  if (b.y0 < WORLD.y0 + 6) c.y += WORLD.y0 + 6 - b.y0;
  if (b.x1 > WORLD.x1 - 6) c.x -= b.x1 - (WORLD.x1 - 6);
  if (b.y1 > WORLD.y1 - 6) c.y -= b.y1 - (WORLD.y1 - 6);
}
 
// Ctrl+R: turn the part 90° clockwise about its centre; its wires stay on the same pins
function rotatePart(id) {
  const c = activeBoard().comps.find(x => x.id === id);
  if (!c) return;
  c.rot = (compRot(c) + 90) % 360;
  keepOnBoard(c);
  runCircuitSolver();
  renderInspector();
  showToast(`${COMP_DEFS[c.type].name} rotated to ${c.rot}°`);
}
 
// swap which pins the wires land on, so each wire stays where it is on the board
function swapWireEnds(id, p1, p2) {
  activeBoard().wires.forEach(w => {
    ["from", "to"].forEach(end => {
      if (w[end] === `${id}.${p1}`) w[end] = `${id}.${p2}`;
      else if (w[end] === `${id}.${p2}`) w[end] = `${id}.${p1}`;
    });
  });
}
 
// Ctrl+Shift+R: turn a diode, LED, zener or capacitor end for end in the same holes
// (the drawing turns 180° and the wires now meet the opposite leads), or swap a battery's + and −
function reversePart(id) {
  const c = activeBoard().comps.find(x => x.id === id);
  if (!c || !POLARIZED.includes(c.type)) return;
  if (c.type === "dc_v") {
    swapWireEnds(id, "p", "n");
    showToast(`Battery ${id} reversed: the wires on + and − have swapped`);
  } else {
    const [p1, p2] = COMP_DEFS[c.type].pins.map(p => p.id);
    swapWireEnds(id, p1, p2);
    c.rot = (compRot(c) + 180) % 360;
    showToast(`${COMP_DEFS[c.type].name} ${id} reversed`);
  }
  runCircuitSolver();
  renderInspector();
}
const flipDiode = reversePart;   // older name, kept for saved links
 
function clickPin(pinKey) {
  if (!state.pendingPin) { state.pendingPin = pinKey; renderBoard(); return; }
  if (state.pendingPin !== pinKey) {
    const wires = activeBoard().wires;
    const exists = wires.some(w =>
      (w.from === state.pendingPin && w.to === pinKey) || (w.from === pinKey && w.to === state.pendingPin));
    if (!exists) {
      const colors = ["#38bdf8", "#f87171", "#34d399", "#fbbf24", "#a78bfa"];
      wires.push({ from: state.pendingPin, to: pinKey, color: colors[wires.length % colors.length] });
    }
  }
  state.pendingPin = null;
  runCircuitSolver();
}
 
function removeWire(idx) {
  activeBoard().wires.splice(idx, 1);
  runCircuitSolver();
}
 
function deleteSelected() {
  if (!state.selectedCompId) return;
  const id = state.selectedCompId;
  const b = activeBoard();
  b.comps = b.comps.filter(c => c.id !== id);
  b.wires = b.wires.filter(w => !w.from.startsWith(id + ".") && !w.to.startsWith(id + "."));
  state.selectedCompId = b.comps[0]?.id || null;
  runCircuitSolver();
  renderInspector();
}
 
/* ---------- drag & drop ---------- */
function startDrag(e, id) {
  state.selectedCompId = id;
  const c = activeBoard().comps.find(x => x.id === id);
  if (!c) return;
  // offsets in board units, so dragging works on a board scaled down to fit a phone
  const p = boardPoint(e);
  // a tap (no movement) on a switch's slider flips it; with a finger, anywhere on the switch will do
  const toggle = c.type === "sw" && (e.pointerType === "touch" || !!e.target.closest("[data-toggle]"));
  state.dragging = { id, ox: p.x - c.x, oy: p.y - c.y, cx: e.clientX, cy: e.clientY, toggle };
  // The board redraws while dragging, which removes the touched part's element. On phones the finger's
  // events stay tied to that element and are lost, so hand them to the board <svg>, which is never replaced.
  const svg = $("boardSvg");
  if (svg && e.pointerId !== undefined) { try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
  if (e.cancelable) e.preventDefault();
  renderInspector();
  renderBoard();
}
 
/* ---------- moving around the board ----------
   The box is a window onto a bigger board (WORLD in board.js). A view is the board point at the centre of the
   box plus the scale in screen pixels per board unit; null means the starting view. Each board keeps its own.
   Mouse: drag an empty area, Ctrl + scroll. Touch: one finger moves, two fingers zoom. Keys: + - 0. */
const ZOOM_MIN = 0.25, ZOOM_MAX = 3;
const views = { reference: null, sandbox: null };
const touches = new Map();   // pointers now down on the board: id -> [clientX, clientY]
let pan = null, pinch = null, justPanned = false;

function boardSize() {
  const r = $("boardSvg") && $("boardSvg").getBoundingClientRect();
  return r && r.width ? r : { left: 0, top: 0, width: BOARD_W, height: BOARD_H };
}
function currentView() {
  if (views[state.boardMode]) return views[state.boardMode];
  const r = boardSize(), fit = Math.min(r.width / BOARD_W, r.height / BOARD_H);
  if (r.width >= 480) return { cx: BOARD_W / 2, cy: BOARD_H / 2, s: fit };
  const s = r.height / BOARD_H;   // phones: start at a readable size on the left side of the circuit
  return { cx: r.width / 2 / s, cy: BOARD_H / 2, s };
}
function setView(cx, cy, s) {
  views[state.boardMode] = {
    cx: Math.max(WORLD.x0, Math.min(WORLD.x1, cx)), cy: Math.max(WORLD.y0, Math.min(WORLD.y1, cy)),
    s: Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, s)),
  };
  applyBoardView();
}
function applyBoardView() {
  const svg = $("boardSvg");
  if (!svg) return;
  const r = boardSize(), v = currentView(), w = r.width / v.s, h = r.height / v.s;
  svg.setAttribute("viewBox", `${v.cx - w / 2} ${v.cy - h / 2} ${w} ${h}`);
}
// zoom by a factor, keeping the board point under (clientX, clientY) in place (default: centre of the box)
function zoomBoard(k, clientX, clientY) {
  const r = boardSize(), v = currentView();
  const dx = clientX === undefined ? 0 : clientX - r.left - r.width / 2, dy = clientY === undefined ? 0 : clientY - r.top - r.height / 2;
  const s = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, v.s * k));
  setView(v.cx + dx / v.s - dx / s, v.cy + dy / v.s - dy / s, s);
}
function fitBoard() {
  const boxes = activeBoard().comps.map(compBox);
  if (!boxes.length) { views[state.boardMode] = null; applyBoardView(); return; }
  const x0 = Math.min(...boxes.map(b => b.x0)) - 30, x1 = Math.max(...boxes.map(b => b.x1)) + 30;
  const y0 = Math.min(...boxes.map(b => b.y0)) - 30, y1 = Math.max(...boxes.map(b => b.y1)) + 30;
  const r = boardSize();
  setView((x0 + x1) / 2, (y0 + y1) / 2, Math.min(r.width / (x1 - x0), r.height / (y1 - y0), 1.5));
}

function boardPoint(e) {
  const r = boardSize(), v = currentView();
  return { x: v.cx + (e.clientX - r.left - r.width / 2) / v.s, y: v.cy + (e.clientY - r.top - r.height / 2) / v.s };
}

function attachBoardEvents() {
  const svg = $("boardSvg");
  if (!svg) return;
  touches.clear(); pan = pinch = null;
  svg.onmousemove = e => {
    const p = boardPoint(e);
    state.cursorPos = { x: p.x - 35, y: p.y - 20 };
  };
  // runs after a part's own startDrag, so state.dragging says whether a part was grabbed
  svg.addEventListener("pointerdown", e => {
    if (e.button > 0) return;
    if (e.isPrimary) touches.clear();
    justPanned = false;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2) {
      state.dragging = pan = null;
      pinch = pinchState();
    } else if (touches.size === 1 && !state.dragging) {
      pan = { id: e.pointerId, x: e.clientX, y: e.clientY, view: currentView(), moved: false };
    }
  });
  svg.addEventListener("wheel", e => {
    if (!e.ctrlKey && !e.metaKey) return;   // a plain scroll still scrolls the page
    e.preventDefault();
    zoomBoard(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), e.clientX, e.clientY);
  }, { passive: false });
  // moving the board must not delete the wire the drag started on
  svg.addEventListener("click", e => { if (justPanned) { justPanned = false; e.stopPropagation(); } }, true);
  applyBoardView();
}
function pinchState() {
  const [a, b] = [...touches.values()];
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])) };
}

// pointer events cover mouse, touch and pen
window.addEventListener("pointermove", e => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && touches.size === 2) {
    const now = pinchState(), v = currentView();
    justPanned = true;
    setView(v.cx - (now.x - pinch.x) / v.s, v.cy - (now.y - pinch.y) / v.s, v.s);
    zoomBoard(now.d / pinch.d, now.x, now.y);
    pinch = now;
    return;
  }
  if (pan && pan.id === e.pointerId) {
    const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
    if (!pan.moved && Math.hypot(dx, dy) < 5) return;   // still a click
    if (!pan.moved) {
      pan.moved = justPanned = true;
      try { $("boardSvg").setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    setView(pan.view.cx - dx / pan.view.s, pan.view.cy - dy / pan.view.s, pan.view.s);
    return;
  }
  const g = state.dragging;
  if (!g) return;
  const c = activeBoard().comps.find(x => x.id === g.id);
  if (!c) return;
  if (!g.moved && Math.hypot(e.clientX - g.cx, e.clientY - g.cy) < 5) return;
  g.moved = true;
  const p = boardPoint(e);
  c.x = Math.round((p.x - g.ox) / 10) * 10;
  c.y = Math.round((p.y - g.oy) / 10) * 10;
  keepOnBoard(c);
  renderBoard();
});

function endPointer(e) {
  const g = state.dragging;
  state.dragging = null;
  if (g && g.toggle && !g.moved && e.type === "pointerup") toggleSwitch(g.id);
  touches.delete(e.pointerId);
  pinch = pan = null;
  // one finger of a pinch is still down: carry on moving with it
  if (touches.size === 1) {
    const [id, [x, y]] = [...touches][0];
    pan = { id, x, y, view: currentView(), moved: true };
  }
}
window.addEventListener("pointerup", endPointer);
window.addEventListener("pointercancel", endPointer);
window.addEventListener("resize", applyBoardView);

/* ---------- keyboard shortcuts ---------- */
function setupGlobalShortcuts() {
  window.addEventListener("keydown", e => {
    const tag = (e.target && e.target.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (state.mode !== "lab" || state.subtab !== "builder") return;
    if (state.labView !== "board") return;       // the simulators have no board shortcuts
    if (showDiagram() && e.key !== "?") return;  // no editing while the circuit diagram is shown
 
    const k = e.key.toLowerCase();
    if (e.key === "?") {
      e.preventDefault();
      toggleHelpModal(!$("helpModal").classList.contains("open"));
      return;
    }
    if (e.key === "Escape") {
      toggleHelpModal(false);
      if (state.pendingPin) { state.pendingPin = null; renderBoard(); showToast("Wire cancelled"); }
      else { state.selectedCompId = null; renderBoard(); renderInspector(); }
      return;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && ["+", "=", "-", "0"].includes(e.key)) {
      e.preventDefault();
      if (e.key === "0") fitBoard(); else zoomBoard(e.key === "-" ? 1 / 1.25 : 1.25);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      deleteSelected();
      showToast("Deleted selected component");
      return;
    }
    if (e.code === "Space") {
      const c = activeBoard().comps.find(x => x.id === state.selectedCompId);
      if (c && c.type === "sw") {
        e.preventDefault();
        toggleSwitch(c.id);
        showToast(`Switch ${c.id}: ${c.props.closed ? "ON" : "OFF"}`);
      }
      return;
    }
    if (k === "r" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();   // stop the browser from reloading the page
      const c = activeBoard().comps.find(x => x.id === state.selectedCompId);
      if (!c) { showToast("Click a part first, then press Ctrl+R"); return; }
      if (e.shiftKey) {
        if (POLARIZED.includes(c.type)) reversePart(c.id);
        else showToast(`${COMP_DEFS[c.type].name} has no polarity to reverse. Ctrl+R rotates it.`);
      } else rotatePart(c.id);
      return;
    }
    if (HOTKEY_MAP[k] && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const type = HOTKEY_MAP[k];
      addComponentAt(type, state.cursorPos.x, state.cursorPos.y);
      showToast(`Added ${COMP_DEFS[type].name} [${COMP_DEFS[type].key}]`);
    }
  });
}
 
/* ================= NAVIGATION & RENDERING ================= */
function renderAll() {
  const home = state.mode === "home";
  $("homeBtn").classList.toggle("active", home);
  $("modeLabBtn").classList.toggle("active", state.mode === "lab");
  $("modeQuizBtn").classList.toggle("active", state.mode === "quiz");
  document.querySelector(".main-grid").classList.toggle("home", home);
  if (home) { renderHome(); return; }
  renderSidebar();
  renderWorkspace();
}
 
function trackTopics(track) {
  return state.topics.filter(t => t.track === track);
}
 
/* ---------- welcome page ---------- */
/* PCB traces behind the hero; each one is drawn twice: a faint copper line and an amber current pulse. */
const HERO_TRACES = [
  ["M0 70H210V150H430V110H640", 0, 9], ["M1200 56H990V136H830V214H700", 1.5, 11],
  ["M0 296H150V236H370V318H540", 3, 8], ["M1200 330H1050V268H890V356H760V430", .8, 13],
  ["M300 0V54H520V34H780V0", 4.2, 7], ["M0 440H270V398H490V472H660", 2.4, 12],
  ["M1200 470H960V424H830", 5, 6], ["M640 520V470H720V390H930", 6.3, 14],
];
function heroBg() {
  const pads = [];
  HERO_TRACES.forEach(([d]) => {
    let x = 0, y = 0, list = [];
    d.replace(/([MHV])([\d.]+)(?:\s([\d.]+))?/g, (_, c, a, b2) => {
      if (c === "M") { x = +a; y = +b2; } else if (c === "H") x = +a; else y = +a;
      list.push([x, y]);
    });
    pads.push(list[0], list[list.length - 1]);
    list.slice(1, -1).forEach((p, i) => { if (i % 2 === 0) pads.push(p.concat("via")); });
  });
  return `<svg class="lp-traces" viewBox="0 0 1200 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    ${HERO_TRACES.map(([d]) => `<path class="tr" d="${d}"/>`).join("")}
    ${pads.map(p => p[2] ? `<circle class="via" cx="${p[0]}" cy="${p[1]}" r="3.2"/>` : `<circle class="pad" cx="${p[0]}" cy="${p[1]}" r="5"/>`).join("")}
    ${HERO_TRACES.map(([d, delay, dur]) => `<path class="pulse" pathLength="630" d="${d}" style="animation-duration:${dur}s;animation-delay:-${delay}s"/>`).join("")}
  </svg>`;
}

/* Oscilloscope panel: shunt positive clipper at 1 kHz, Vi = 5 V peak.
   10 x 8 divisions of 40 px; 2 V/div (20 px per volt); 0.2 ms/div (two cycles). */
function heroScope() {
  const W = 400, H = 320, mid = H / 2;
  let vi = "", vo = "";
  for (let x = 0; x <= W; x += 2) {
    const v = 5 * Math.sin(2 * Math.PI * x / 200);
    vi += `${x ? "L" : "M"}${x} ${(mid - v * 20).toFixed(1)}`;
    vo += `${x ? "L" : "M"}${x} ${(mid - Math.min(v, 0.7) * 20).toFixed(1)}`;
  }
  let grid = "";
  for (let i = 1; i < 10; i++) grid += `<path class="${i === 5 ? "ax" : "gl"}" d="M${i * 40} 0V${H}"/>`;
  for (let j = 1; j < 8; j++) grid += `<path class="${j === 4 ? "ax" : "gl"}" d="M0 ${j * 40}H${W}"/>`;
  for (let x = 8; x < W; x += 8) grid += `<path class="tk" d="M${x} ${mid - 3}V${mid + 3}"/>`;
  for (let y = 8; y < H; y += 8) grid += `<path class="tk" d="M${W / 2 - 3} ${y}H${W / 2 + 3}"/>`;
  return `<figure class="lp-scope" aria-label="Oscilloscope: shunt positive clipper. Vi is a 5 V sine; Vo follows the negative half and stays flat at +0.7 V on the positive half.">
    <div class="lp-scope-top"><span class="tag">CH1 <b class="c1">Vi</b> 2 V/div</span><span class="tag">CH2 <b class="c2">Vo</b> 2 V/div</span><span class="tag right">1 kHz</span></div>
    <svg viewBox="-8 -8 ${W + 16} ${H + 16}" class="lp-screen" role="img">
      <defs><clipPath id="lpSweep"><rect class="sweep" x="-8" y="-8" width="${W + 16}" height="${H + 16}"/></clipPath></defs>
      <rect x="-8" y="-8" width="${W + 16}" height="${H + 16}" rx="6" class="scr"/>
      <rect x="0" y="0" width="${W}" height="${H}" class="frame"/>${grid}
      <g clip-path="url(#lpSweep)">
        <path class="vi" d="${vi}"/><path class="vo" d="${vo}"/>
      </g>
      <text x="${W - 4}" y="${mid - 14 - 4}" class="lvl" text-anchor="end">+0.7 V</text>
    </svg>
    <div class="lp-scope-bot"><span class="tag">0.2 ms/div</span><span class="tag">Shunt positive clipper · Si diode</span></div>
  </figure>`;
}

function renderHome() {
  const list = track => trackTopics(track).map((t, i) => `<li><button type="button" onclick="openTopic('${t.id}')">
      <span class="n">${String(i + 1).padStart(2, "0")}</span><span class="t">${escapeHtml(t.title)}</span>${ICON.arrow}</button></li>`).join("");
  const n = { a: trackTopics("analog").length, d: trackTopics("digital").length };
  const tools = [
    ["board", "Circuit simulator", "Place parts on a breadboard and read live voltages and currents.", "openTool('board', 'ohms-law')"],
    ["scope", "Oscilloscope", "Input and output waveforms with real V/div and time/div settings.", "openTool('board', 'clipper-circuits')"],
    ["gate", "Logic circuit simulator", "Flip inputs and trace every gate's output, with the algebra beside it.", "openTool('logicsim')"],
    ["grid", "K-map lab", "Fill a 2, 3 or 4 variable map and get the simplest SOP or POS.", "openTool('kmap')"],
    ["swap", "Boolean converter", "De Morgan steps, NAND-only and NOR-only forms, SOP to POS.", "openTool('boolsim')"],
    ["chat", "AI lab tutor", "Ask about the circuit on screen. It answers study questions only.", "toggleChat()"],
    ["bug", "DeadBread fault finding", "Broken circuits to debug. Opens a separate practice site.", null],
  ];
  $("workspace").innerHTML = `
    <section class="lp">
      <div class="lp-hero">
        <div class="lp-hero-bg">${heroBg()}</div>
        <div class="lp-hero-in">
          <div class="lp-copy">
            <span class="mono-tag">Interactive electronics lab</span>
            <h1>Learn electronics by watching it work.</h1>
            <p>Each topic starts with a plain-language idea, then lets you build the circuit, flip switches, and watch the waveform change. A short quiz at the end tells you what stuck. No experience needed.</p>
            <div class="lp-cta">
              <button class="btn primary big" type="button" onclick="startTrack('analog')">Start learning</button>
              <button class="btn outline big" type="button" onclick="startTrack('digital')">Explore digital</button>
            </div>
            <p class="lp-quiet">${state.topics.length} topics · live circuit simulator · instant quiz feedback</p>
            <button type="button" class="lp-hint" onclick="toggleSettings(true)">${ICON.gear}<span>Tip: change the theme (light, dark, ultra dark) and accent colour in <u>Settings</u></span></button>
          </div>
          ${heroScope()}
        </div>
      </div>

      <section class="lp-sec">
        <h2>How each topic works</h2>
        <div class="lp-how">
          <div><span class="mono-num">01</span>${ICON.book}<h3>Learn the idea</h3><p>A real-world analogy, the steps in order, and the one formula you need.</p></div>
          <div><span class="mono-num">02</span>${ICON.flask}<h3>Try it in the lab</h3><p>Change values and flip switches; the circuit, diagram and scope respond at once.</p></div>
          <div><span class="mono-num">03</span>${ICON.check}<h3>Check yourself</h3><p>Quick questions with explanations, so you know what to revisit.</p></div>
        </div>
      </section>

      <section class="lp-sec">
        <h2>Two tracks</h2>
        <p class="lp-sub">Both tracks cover the first two semesters. Topics build on each other, so going in order helps.</p>
        <div class="lp-tracks">
          <div class="lp-track"><div class="lp-track-h">${ICON.wave}<h3>Analog</h3><span class="mono-tag">${n.a} topics</span></div><ol>${list("analog")}</ol></div>
          <div class="lp-track"><div class="lp-track-h">${ICON.bits}<h3>Digital</h3><span class="mono-tag">${n.d} topics</span></div><ol>${list("digital")}</ol></div>
        </div>
      </section>

      <section class="lp-sec">
        <h2>On the bench</h2>
        <div class="lp-tools">
          ${tools.map(([ic, t, d, go]) => go
            ? `<button type="button" class="lp-tool" onclick="${go}">${ICON[ic]}<h3>${t}</h3><p>${d}</p></button>`
            : `<a class="lp-tool" href="https://deadbread.onrender.com" target="_blank" rel="noopener">${ICON[ic]}<h3>${t}</h3><p>${d}</p></a>`).join("")}
        </div>
      </section>

      <footer class="lp-foot">
        <div class="lp-foot-brand"><svg class="logo-mark" viewBox="0 0 28 28" width="24" height="24" aria-hidden="true"><rect x="1.5" y="1.5" width="25" height="25" rx="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 15h4l2.2-6 3.4 11 3-8.5 1.9 3.5H23" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>BreadboardBuddy</span></div>
        <p>Built by engineers, for engineers.</p>
        <p class="credits">Made by <b>Nithin Shaji</b>, <b>Sandeep G</b> and <b>Mythrayan Varma D</b></p>
        <nav class="lp-foot-links" aria-label="Footer">
          <button type="button" onclick="startTrack('analog')">Learn &amp; build</button>
          <button type="button" onclick="state.mode='quiz';renderAll()">Quizzes</button>
          <a href="https://deadbread.onrender.com" target="_blank" rel="noopener">DeadBread</a>
        </nav>
      </footer>
    </section>`;
}

/* Home page tool cards: open a topic straight on that tool in the lab. view is a special view key ("logicsim",
   "kmap", "boolsim": the first topic that has it) or "board" with a topic id (its ready-made circuit). */
function openTool(view, id) {
  const t = id ? state.topics.find(x => x.id === id) : state.topics.find(x => specialViews(x).some(v => v.key === view));
  if (!t) return;
  openTopic(t.id);
  goStep("lab");
  if (view === "board") switchBoardMode("reference"); else openSpecial(view);
}

function openTopic(id) {
  const topic = state.topics.find(t => t.id === id);
  if (!topic) return;
  state.track = topic.track;
  state.mode = "lab";
  selectTopic(id);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
 
function startTrack(track) {
  const first = trackTopics(track)[0];
  if (first) openTopic(first.id);
}
 
function nextTopic() {
  const list = state.topics.filter(t => t.track === state.track);
  const i = list.findIndex(t => t.id === state.topicId);
  if (i >= 0 && i < list.length - 1) openTopic(list[i + 1].id);
  else { state.mode = "home"; renderAll(); }
}
 
// the three steps every topic follows
function goStep(step) {
  if (step === "quiz") state.mode = "quiz";
  else { state.mode = "lab"; state.subtab = step === "learn" ? "basics" : "builder"; }
  renderAll();
}
 
function topicHeaderHtml(topic) {
  const step = state.mode === "quiz" ? "quiz" : state.subtab === "basics" ? "learn" : "lab";
  const list = state.topics.filter(t => t.track === topic.track);
  const n = list.indexOf(topic) + 1;
  const stepBtn = (key, num, title, sub) => `
    <button class="step ${step === key ? "active" : ""}" onclick="goStep('${key}')">
      <span class="step-num">${num}</span><span class="step-txt"><b>${title}</b><small>${sub}</small></span></button>`;
  return `
    <div class="topic-head">
      <div>
        <div class="crumbs"><a onclick="state.mode='home';renderAll()">Home</a> › ${topic.track === "analog" ? "Analog" : "Digital"} › Topic ${n} of ${list.length}</div>
        <h1>${escapeHtml(topic.title)}</h1>
        <p>${escapeHtml(topic.summary)}</p>
      </div>
    </div>
    <div class="stepper">
      ${stepBtn("learn", 1, "Learn the idea", "Analogy, steps, formula")}
      <span class="step-line"></span>
      ${stepBtn("lab", 2, "Try it in the lab", "Build, simulate, experiment")}
      <span class="step-line"></span>
      ${stepBtn("quiz", 3, "Check yourself", `${quizQuestions(topic).length} questions`)}
    </div>`;
}
 
function renderSidebar() {
  $("trackAnalog").className = "track-btn" + (state.track === "analog" ? " active" : "");
  $("trackDigital").className = "track-btn" + (state.track === "digital" ? " active" : "");
  const count = tr => state.topics.filter(t => t.track === tr).length;
  $("trackAnalog").textContent = `Analog (${count("analog")})`;
  $("trackDigital").textContent = `Digital (${count("digital")})`;
  $("topicList").innerHTML = trackTopics(state.track).map((t, i) => `
    <button class="topic-item ${t.id === state.topicId ? "active" : ""}" onclick="selectTopic('${t.id}')">
      <span class="t-num">${i + 1}</span>
      <span class="t-title">${escapeHtml(t.title)}</span>
    </button>`).join("");
}
 
function selectTopic(id) {
  state.topicId = id;
  const topic = state.topics.find(t => t.id === id);
  if (topic) {
    state.track = topic.track;
    if (state.mode === "home") state.mode = "lab";
    state.subtab = "basics";   // every topic opens on "Learn the idea"
    state.variantId = topic.variants[0].id;
    state.boardMode = "reference";
    state.labView = defaultLabView(topic);
    loadPresetInto("reference", state.variantId);
    if (sandboxIsBlank()) initBlankSandbox();   // starter AC source picks up this topic's frequency
  }
  renderAll();
}
 
function renderWorkspace() {
  const topic = state.topics.find(t => t.id === state.topicId) || state.topics[0];
  if (!topic) return;
 
  if (state.mode === "quiz") {
    renderQuizSection(topic);
    return;
  }
 
  $("workspace").innerHTML = `
    <div class="panel">
      ${topicHeaderHtml(topic)}
      ${state.subtab === "builder" ? `
      <div class="lab-views">
        <span class="lab-views-lbl">View:</span>
        <div class="mode-toggle">
          ${specialViews(topic).map(v => `<button class="${state.labView === v.key ? "active" : ""}" onclick="openSpecial('${v.key}')">${v.label}</button>`).join("")}
          ${topic.kmaplab ? "" : `
          <button class="${state.labView === "board" && state.boardMode === "reference" ? "active" : ""}" onclick="switchBoardMode('reference')">Ready-made circuit</button>
          <button class="${state.labView === "board" && state.boardMode === "sandbox" ? "active" : ""}" onclick="switchBoardMode('sandbox')">Build it yourself</button>`}
        </div>
      </div>` : ""}
 
      ${state.subtab === "basics" ? renderBasicsHtml(topic)
        : activeSpecial(topic) ? activeSpecial(topic).html() : renderWorkbenchHtml(topic)}
    </div>
  `;
 
  const special = state.subtab === "builder" && activeSpecial(topic);
  if (special) {
    special.mount();
  } else if (state.subtab === "builder") {
    attachBoardEvents();
    renderBoard();
    renderInspector();
    renderScope();
  }
}
 
// interactive simulators a topic can offer beside (or instead of) the breadboard
function specialViews(topic) {
  const views = [];
  if (!topic) return views;
  if (topic.rescode) views.push({ key: "rescode", label: "Colour Code Lab", html: () => ResCode.html(), mount: () => ResCode.mount() });
  if (topic.switchsim) views.push({ key: "switchsim", label: "Switch Logic Simulator", html: () => SwitchLogic.html(), mount: () => SwitchLogic.mount() });
  if (topic.logicsim) views.push({ key: "logicsim", label: "Logic Circuit Simulator", html: () => LogicLab.html(topic.logicsim), mount: () => LogicLab.mount() });
  if (topic.kmaplab) views.push({ key: "kmap", label: "K-Map Lab", html: () => KMap.html(), mount: () => KMap.mount() });
  if (topic.boolsim) views.push({ key: "boolsim", label: "Boolean Converter", html: () => BoolLab.html(), mount: () => BoolLab.mount() });
  return views;
}
 
function defaultLabView(topic) {
  const views = specialViews(topic);
  return views.length ? views[0].key : "board";
}
 
function activeSpecial(topic) {
  return specialViews(topic).find(v => v.key === state.labView) || null;
}
 
function openSpecial(key) {
  state.labView = key;
  state.pendingPin = null;
  renderWorkspace();
}
 
function openSwitchSim() { openSpecial("switchsim"); }
 
function renderBasicsHtml(topic) {
  return `
    <div class="learn">
      <div class="learn-card idea">
        <div class="learn-ico">${ICON.book}</div>
        <div><h3>The big idea</h3><p>${escapeHtml(topic.analogy)}</p></div>
      </div>
      <div class="learn-grid">
        <div class="learn-card">
          <h3>How it works, step by step</h3>
          <ol class="learn-steps">${topic.steps.map(s => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
        </div>
        <div class="learn-card">
          <h3>The key formula</h3>
          <div class="formula">${escapeHtml(topic.formula)}</div>
          <p class="learn-hint">No need to memorise it yet: in the lab you'll see each part of it change the output.</p>
        </div>
      </div>
      <div class="learn-next">
        <div><b>Ready to try it?</b><br><span>Open the lab, change a value and watch what happens.</span></div>
        <button class="btn primary big" onclick="goStep('lab')">Try it in the lab →</button>
      </div>
    </div>
  `;
}
 
/* ================= QUIZZES =================
   Each topic has built-in questions (topics.py). "New AI questions" asks the AI tutor for a fresh set
   about the same topic; the previous AI questions are sent along so the next set does not repeat them. */
function quizQuestions(topic) {
  return state.quizSets[topic.id] || topic.quiz || [];
}

function resetQuizAttempt(topicId) {
  Object.keys(state.quizAnswers).forEach(k => { if (k.startsWith(topicId + "_")) delete state.quizAnswers[k]; });
}

async function generateQuiz(topicId) {
  if (state.quizLoading[topicId]) return;
  state.quizLoading[topicId] = true;
  state.quizError[topicId] = "";
  renderWorkspace();
  try {
    const res = await fetch("/api/quiz-generate", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Page-Id": PAGE_ID },
      body: JSON.stringify({ topic_id: topicId, count: 8, avoid: state.quizSeen[topicId] || [] }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    state.quizSets[topicId] = data.questions;
    state.quizSeen[topicId] = [...(state.quizSeen[topicId] || []), ...data.questions.map(q => q.q)].slice(-60);
    resetQuizAttempt(topicId);
    showToast(`${data.questions.length} new questions ready`);
  } catch (err) {
    state.quizError[topicId] = err.message || "Could not get questions from the AI";
  }
  state.quizLoading[topicId] = false;
  if (state.mode === "quiz" && state.topicId === topicId) renderWorkspace();
}

function useBuiltInQuiz(topicId) {
  delete state.quizSets[topicId];
  resetQuizAttempt(topicId);
  renderWorkspace();
}

function retryQuiz(topicId) {
  resetQuizAttempt(topicId);
  renderWorkspace();
}

function renderQuizSection(topic) {
  const qs = quizQuestions(topic);
  const isAi = !!state.quizSets[topic.id];
  const loading = !!state.quizLoading[topic.id];
  const error = state.quizError[topic.id];
  const allDone = qs.length && qs.every((_, i) => state.quizAnswers[`${topic.id}_${i}`] !== undefined);
  const score = qs.reduce((n, q, i) => n + (state.quizAnswers[`${topic.id}_${i}`] === q.ans ? 1 : 0), 0);
  $("workspace").innerHTML = `
    <div class="panel">
      ${topicHeaderHtml(topic)}
      <div class="quiz-bar">
        <div>
          <span class="quiz-tag ${isAi ? "ai" : ""}">${isAi ? "AI-generated set" : "Built-in questions"}</span>
          <span class="quiz-bar-txt">Pick an answer for each question. You'll see the explanation straight away. Nothing is saved.</span>
        </div>
        <div class="quiz-bar-btns">
          ${isAi ? `<button class="btn" onclick="useBuiltInQuiz('${topic.id}')" ${loading ? "disabled" : ""}>Built-in questions</button>` : ""}
          <button class="btn primary" onclick="generateQuiz('${topic.id}')" ${loading ? "disabled" : ""}>
            ${loading ? "Writing questions…" : isAi ? "Another AI set" : "New AI questions"}</button>
        </div>
      </div>
      ${error ? `<p class="quiz-err">${escapeHtml(error)}</p>` : ""}
      ${isAi ? `<p class="quiz-note">These questions were written by the AI just now. If an answer looks wrong, ask the AI lab tutor to explain it.</p>` : ""}
      ${qs.length === 0 ? `<p>No quiz questions for this topic yet.</p>` : ""}
      <div style="${loading ? "opacity:.45;pointer-events:none" : ""}">
      ${qs.map((q, qi) => {
        const chosen = state.quizAnswers[`${topic.id}_${qi}`];
        const locked = chosen !== undefined;
        return `<div class="box">
          <b>Q${qi + 1}. ${escapeHtml(q.q)}</b>
          <div style="margin-top:8px">
            ${q.options.map((opt, oi) => {
              let cls = "quiz-opt";
              if (locked) {
                if (oi === q.ans) cls += " correct";
                else if (oi === chosen) cls += " wrong";
              }
              return `<button class="${cls}" ${locked ? "disabled" : ""} onclick="answerQuiz('${topic.id}',${qi},${oi})">${escapeHtml(opt)}</button>`;
            }).join("")}
          </div>
          ${locked ? `<p style="margin-top:8px;font-size:13px;color:var(--accent)">${escapeHtml(q.exp)}</p>` : ""}
        </div>`;
      }).join("")}
      </div>
      ${allDone ? `<div class="quiz-result">
        <div><b>${score} / ${qs.length} correct.</b> ${score === qs.length ? "Great work!" : "Read the explanations above, then try the lab again."}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn" onclick="goStep('lab')">Back to the lab</button>
          <button class="btn" onclick="retryQuiz('${topic.id}')">↻ Retry these</button>
          <button class="btn" onclick="generateQuiz('${topic.id}')" ${loading ? "disabled" : ""}>New AI questions</button>
          <button class="btn primary" onclick="nextTopic()">Next topic →</button>
        </div></div>` : ""}
    </div>
  `;
}

/* Quizzes are instant self-checks: answers live only in this page and nothing is sent or saved. */
function answerQuiz(topicId, qi, oi) {
  const key = `${topicId}_${qi}`;
  if (state.quizAnswers[key] !== undefined) return; // each question is answered once
  state.quizAnswers[key] = oi;
  renderWorkspace();
}

/* ================= STARTUP ================= */
function bindEvents() {
  $("homeBtn").onclick = () => { state.mode = "home"; renderAll(); };
  $("modeLabBtn").onclick = () => { state.mode = "lab"; renderAll(); };
  $("modeQuizBtn").onclick = () => { state.mode = "quiz"; renderAll(); };
  $("trackAnalog").onclick = () => {
    state.track = "analog";
    const first = state.topics.find(t => t.track === "analog");
    if (first) selectTopic(first.id);
  };
  $("trackDigital").onclick = () => {
    state.track = "digital";
    const first = state.topics.find(t => t.track === "digital");
    if (first) selectTopic(first.id);
  };
  $("themeBtn").onclick = toggleTheme;
  $("navStart").onclick = () => startTrack("analog");
  $("navToggle").onclick = () => {
    const open = document.querySelector("header").classList.toggle("nav-open");
    $("navToggle").setAttribute("aria-expanded", open);
    $("navToggle").setAttribute("aria-label", open ? "Close menu" : "Open menu");
  };
  $("mainNav").addEventListener("click", e => {
    if (e.target.closest("button,a") && e.target.id !== "themeBtn") document.querySelector("header").classList.remove("nav-open");
  });
  $("helpBtn").onclick = () => toggleHelpModal(true);
  $("helpClose").onclick = () => toggleHelpModal(false);
  $("helpModal").onclick = e => { if (e.target === $("helpModal")) toggleHelpModal(false); };
  $("chatFab").onclick = toggleChat;
  $("chatClose").onclick = toggleChat;
  $("chatExpand").onclick = toggleChatSize;
  $("chatNew").onclick = newChat;
  $("chatForm").onsubmit = e => { e.preventDefault(); sendChat(); };
  $("chatInput").addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!chat.busy) sendChat(); }
  });
  $("chatInput").addEventListener("input", e => autoGrow(e.target));
  appendChatMsg("bot", CHAT_GREETING);
  document.querySelectorAll(".chat-chips .chip").forEach(btn => {
    btn.onclick = () => sendQuickChat(btn.dataset.q);
  });
}
 
async function init() {
  initTheme();
  initSettings();
  initLumos();
  initIronHeat();
  initSnitch();
  initSignin();
  bindEvents();
  setupGlobalShortcuts();
  try {
    const res = await fetch("/api/topics");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.topics = await res.json();
  } catch (err) {
    $("workspace").innerHTML = `<div class="panel"><b>Could not load course topics.</b> Check that the server is running and reload the page.</div>`;
    return;
  }
  // The site keeps no user data; clear the "last topic" key that older versions left behind.
  try { localStorage.removeItem("cc_last_topic"); } catch (e) { /* storage may be blocked */ }
  const topic = state.topics.find(t => t.id === state.topicId) || state.topics[0];
  state.track = topic.track;
  state.topicId = topic.id;
  state.variantId = topic.variants[0].id;
  state.labView = defaultLabView(topic);
  loadPresetInto("reference", state.variantId);
  initBlankSandbox();
  runCircuitSolver();
  renderAll();
}
 
// Globals used by inline handlers in generated markup.
window.toggleSwitch = toggleSwitch;
window.startDrag = startDrag;
window.zoomBoard = zoomBoard;
window.fitBoard = fitBoard;
window.clickPin = clickPin;
window.removeWire = removeWire;
window.updateProp = updateProp;
window.flipDiode = flipDiode;
window.rotatePart = rotatePart;
window.reversePart = reversePart;
window.addComponent = addComponent;
window.deleteSelected = deleteSelected;
window.loadPresetInto = loadPresetInto;
window.initBlankSandbox = initBlankSandbox;
window.copyRefToSandbox = copyRefToSandbox;
window.switchBoardMode = switchBoardMode;
window.selectVariant = selectVariant;
window.selectTopic = selectTopic;
window.answerQuiz = answerQuiz;
window.generateQuiz = generateQuiz;
window.useBuiltInQuiz = useBuiltInQuiz;
window.retryQuiz = retryQuiz;
window.renderInspector = renderInspector;
window.runCircuitSolver = runCircuitSolver;
window.renderWorkspace = renderWorkspace;
window.openSwitchSim = openSwitchSim;
window.openSpecial = openSpecial;
window.openTopic = openTopic;
window.startTrack = startTrack;
window.nextTopic = nextTopic;
window.goStep = goStep;
window.toggleRefView = toggleRefView;
window.toggleHelpModal = toggleHelpModal;
window.toggleTheme = toggleTheme;
 
init();
 