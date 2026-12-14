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
 
/* ================= THEME ================= */
function toggleTheme() {
  const html = document.documentElement;
  const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
  html.setAttribute("data-theme", next);
  $("themeBtn").textContent = next === "dark" ? "☀️ Daylight" : "🌙 Twilight";
  localStorage.setItem("cc_theme", next);
  if (state.mode === "lab" && state.subtab === "builder") { renderBoard(); renderScope(); }
}
 
function initTheme() {
  const saved = localStorage.getItem("cc_theme") || "dark";
  document.documentElement.setAttribute("data-theme", saved);
  $("themeBtn").textContent = saved === "dark" ? "☀️ Daylight" : "🌙 Twilight";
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
  $("chatExpand").textContent = $("chatDock").classList.contains("wide") ? "🗗" : "⛶";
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
      bubble.innerHTML = renderMarkdown((reply ? reply + "\n\n" : "") + "⚠️ " + errorText
        + "\n\nFix the key or model in `.env`, restart `python app.py`, then ask again.");
    }
  } catch (err) {
    if (err.name === "AbortError") reply += reply ? "\n\n*(stopped)*" : "*(stopped)*";
    else { bubble.classList.add("err"); reply = ""; bubble.innerHTML = renderMarkdown("⚠️ Could not reach the tutor. Check that `python app.py` is still running."); }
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
  addComponentAt(type, 170 + Math.floor(Math.random() * 170), 110 + Math.floor(Math.random() * 150));
}
 
function addComponentAt(type, x, y) {
  const { comps } = activeBoard();
  const id = `${type}_${Math.floor(100 + Math.random() * 900)}`;
  const clampedX = Math.max(20, Math.min(520, Math.round(x / 10) * 10));
  const clampedY = Math.max(20, Math.min(380, Math.round(y / 10) * 10));
  comps.push({
    id, type, x: clampedX, y: clampedY,
    props: partDefaults(type),
  });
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
  if (b.x0 < 6) c.x += 6 - b.x0;
  if (b.y0 < 6) c.y += 6 - b.y0;
  if (b.x1 > BOARD_W - 6) c.x -= b.x1 - (BOARD_W - 6);
  if (b.y1 > BOARD_H - 6) c.y -= b.y1 - (BOARD_H - 6);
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
  state.dragging = { id, ox: p.x - c.x, oy: p.y - c.y };
  // The board redraws while dragging, which removes the touched part's element. On phones the finger's
  // events stay tied to that element and are lost, so hand them to the board <svg>, which is never replaced.
  const svg = $("boardSvg");
  if (svg && e.pointerId !== undefined) { try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
  if (e.cancelable) e.preventDefault();
  renderInspector();
  renderBoard();
}
 
function boardPoint(e) {
  const svg = $("boardSvg");
  const r = svg ? svg.getBoundingClientRect() : { left: 0, top: 0, width: BOARD_W, height: BOARD_H };
  return { x: ((e.clientX - r.left) / r.width) * BOARD_W, y: ((e.clientY - r.top) / r.height) * BOARD_H };
}

function attachBoardEvents() {
  const svg = $("boardSvg");
  if (!svg) return;
  svg.onmousemove = e => {
    const rect = svg.getBoundingClientRect();
    state.cursorPos = {
      x: ((e.clientX - rect.left) / rect.width) * BOARD_W - 35,
      y: ((e.clientY - rect.top) / rect.height) * BOARD_H - 20,
    };
  };
}
 
// pointer events cover mouse, touch and pen
window.addEventListener("pointermove", e => {
  if (!state.dragging) return;
  const c = activeBoard().comps.find(x => x.id === state.dragging.id);
  if (!c) return;
  const p = boardPoint(e);
  c.x = Math.max(10, Math.min(540, Math.round((p.x - state.dragging.ox) / 10) * 10));
  c.y = Math.max(10, Math.min(390, Math.round((p.y - state.dragging.oy) / 10) * 10));
  keepOnBoard(c);
  renderBoard();
});
 
window.addEventListener("pointerup", () => { state.dragging = null; });
window.addEventListener("pointercancel", () => { state.dragging = null; });
 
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
const HERO_ART = `
  <svg class="hero-scope" viewBox="0 0 360 230" role="img" aria-label="An oscilloscope showing a sine wave and its clipped output">
    <defs>
      <linearGradient id="heroScreen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1440"/><stop offset="1" stop-color="#0d0920"/></linearGradient>
      <pattern id="heroGrid" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="rgba(167,139,250,.16)"/></pattern>
    </defs>
    <rect x="8" y="8" width="344" height="214" rx="18" fill="url(#heroScreen)" stroke="rgba(167,139,250,.35)"/>
    <rect x="24" y="30" width="312" height="170" rx="8" fill="url(#heroGrid)"/>
    <line x1="24" y1="115" x2="336" y2="115" stroke="rgba(167,139,250,.35)"/>
    <path class="hero-in" pathLength="1000" d="M24 115 C 50 35, 76 35, 102 115 S 154 195, 180 115 S 232 35, 258 115 S 310 195, 336 115" />
    <path class="hero-out" pathLength="1000" d="M24 115 C 34 84, 44 72, 52 72 L 74 72 C 82 72, 92 84, 102 115 S 154 195, 180 115 C 190 84, 200 72, 208 72 L 230 72 C 238 72, 248 84, 258 115 S 310 195, 336 115" />
    <text x="30" y="24" class="hero-lbl">Vi (input)</text>
    <text x="270" y="24" class="hero-lbl out">Vo (clipped)</text>
  </svg>`;
 
function renderHome() {
  const card = track => {
    const list = trackTopics(track);
    return `<div class="path-card">
      <div class="path-head">
        <div><div class="path-ico">${track === "analog" ? "〰️" : "🔢"}</div></div>
        <div style="flex:1">
          <h3>${track === "analog" ? "Analog Electronics" : "Digital Electronics"}</h3>
          <p>${track === "analog"
            ? "Voltages that change smoothly: resistors, diodes, clippers, clampers, filters and transistors."
            : "Signals that are only 0 or 1: logic gates, Boolean algebra, K-maps, adders and parity."}</p>
        </div>
      </div>
      <ol class="path-list">
        ${list.map((t, i) => `<li><button onclick="openTopic('${t.id}')">
          <span class="t-num">${i + 1}</span>
          <span class="t-title">${escapeHtml(t.title)}</span></button></li>`).join("")}
      </ol>
      <button class="btn primary" style="width:100%;margin-top:10px" onclick="startTrack('${track}')">
        Start ${track === "analog" ? "Analog" : "Digital"} →</button>
    </div>`;
  };
  $("workspace").innerHTML = `
    <section class="home">
      <div class="hero">
        <div class="hero-text">
          <span class="eyebrow">Interactive electronics lab · made for first-year engineers</span>
          <h1>Learn electronics by <span class="grad-text">watching it work</span>.</h1>
          <p>Each topic starts with a plain-language idea, then lets you build the circuit, flip switches, and watch the waveform change. A short quiz at the end tells you what stuck. No experience needed.</p>
          <div class="hero-cta">
            <button class="btn primary big" onclick="startTrack('analog')">Start learning →</button>
            <button class="btn big" onclick="startTrack('digital')">Explore Digital</button>
          </div>
          <div class="hero-stats"><span><b>${state.topics.length}</b> topics</span><span><b>Live</b> circuit simulator</span><span><b>Instant</b> quiz feedback</span></div>
        </div>
        <div class="hero-art">${HERO_ART}</div>
      </div>
 
      <h2 class="home-h2">How each topic works</h2>
      <div class="how">
        <div class="how-card"><span class="how-num">1</span><div class="how-ico">💡</div><h3>Learn the idea</h3><p>A real-world analogy, the steps in order, and the one formula you need.</p></div>
        <div class="how-card"><span class="how-num">2</span><div class="how-ico">🧪</div><h3>Try it in the lab</h3><p>Flip switches and change values. The circuit, its diagram and the oscilloscope respond instantly.</p></div>
        <div class="how-card"><span class="how-num">3</span><div class="how-ico">✅</div><h3>Check yourself</h3><p>A few quick questions, each with an explanation, so you know what to revisit.</p></div>
      </div>
 
      <h2 class="home-h2">Choose your path</h2>
      <div class="paths">${card("analog")}${card("digital")}</div>
 
      <div class="tips">
        <div class="tip"><b>Go in order.</b> Topics in each path build on the one before.</div>
        <div class="tip"><b>Stuck?</b> The 🤖 AI Lab Tutor (bottom right) can see your circuit.</div>
        <div class="tip"><b>Shortcuts are optional.</b> Every action also has a button.</div>
        <div class="tip"><b>No sign-up, nothing saved.</b> Open any topic, learn, and leave whenever you like.</div>
      </div>
      <footer class="credits">Made by <b>Nithin Shaji</b>, <b>Sandeep G</b> and <b>Mythrayan Varma D</b></footer>
    </section>`;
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
          <button class="${state.labView === "board" && state.boardMode === "reference" ? "active" : ""}" onclick="switchBoardMode('reference')">📘 Ready-made circuit</button>
          <button class="${state.labView === "board" && state.boardMode === "sandbox" ? "active" : ""}" onclick="switchBoardMode('sandbox')">✏️ Build it yourself</button>`}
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
  if (topic.switchsim) views.push({ key: "switchsim", label: "⚡ Switch Logic Simulator", html: () => SwitchLogic.html(), mount: () => SwitchLogic.mount() });
  if (topic.logicsim) views.push({ key: "logicsim", label: "⚡ Logic Circuit Simulator", html: () => LogicLab.html(topic.logicsim), mount: () => LogicLab.mount() });
  if (topic.kmaplab) views.push({ key: "kmap", label: "🗺️ K-Map Lab", html: () => KMap.html(), mount: () => KMap.mount() });
  if (topic.boolsim) views.push({ key: "boolsim", label: "🔄 Boolean Converter", html: () => BoolLab.html(), mount: () => BoolLab.mount() });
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
        <div class="learn-ico">💡</div>
        <div><h3>The big idea</h3><p>${escapeHtml(topic.analogy)}</p></div>
      </div>
      <div class="learn-grid">
        <div class="learn-card">
          <h3>🧭 How it works, step by step</h3>
          <ol class="learn-steps">${topic.steps.map(s => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
        </div>
        <div class="learn-card">
          <h3>📐 The key formula</h3>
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
          <span class="quiz-tag ${isAi ? "ai" : ""}">${isAi ? "✨ AI-generated set" : "📘 Built-in questions"}</span>
          <span class="quiz-bar-txt">Pick an answer for each question. You'll see the explanation straight away. Nothing is saved.</span>
        </div>
        <div class="quiz-bar-btns">
          ${isAi ? `<button class="btn" onclick="useBuiltInQuiz('${topic.id}')" ${loading ? "disabled" : ""}>📘 Built-in questions</button>` : ""}
          <button class="btn primary" onclick="generateQuiz('${topic.id}')" ${loading ? "disabled" : ""}>
            ${loading ? "⏳ Writing questions…" : isAi ? "✨ Another AI set" : "✨ New AI questions"}</button>
        </div>
      </div>
      ${error ? `<p class="quiz-err">⚠️ ${escapeHtml(error)}</p>` : ""}
      ${isAi ? `<p class="quiz-note">These questions were written by the AI just now. If an answer looks wrong, ask the tutor 💬 to explain it.</p>` : ""}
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
          ${locked ? `<p style="margin-top:8px;font-size:13px;color:var(--accent)">💡 ${escapeHtml(q.exp)}</p>` : ""}
        </div>`;
      }).join("")}
      </div>
      ${allDone ? `<div class="quiz-result">
        <div><b>${score} / ${qs.length} correct.</b> ${score === qs.length ? "Great work!" : "Read the explanations above, then try the lab again."}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn" onclick="goStep('lab')">Back to the lab</button>
          <button class="btn" onclick="retryQuiz('${topic.id}')">↻ Retry these</button>
          <button class="btn" onclick="generateQuiz('${topic.id}')" ${loading ? "disabled" : ""}>✨ New AI questions</button>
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
 