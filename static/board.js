/* Circuit board: component artwork, wiring, inspector, oscilloscope and board interactions. */
 
const BOARD_W = 680;
const BOARD_H = 465;
// the whole board is 3 x 3 of these; the box on the page is a window that pans and zooms over it (app.js)
const WORLD = { x0: -BOARD_W, y0: -BOARD_H, x1: 2 * BOARD_W, y1: 2 * BOARD_H };
 
function isDarkTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark";
}
 
/* ---------- live circuit analysis (runs on every edit) ---------- */
function runCircuitSolver() {
  const { comps, wires } = activeBoard();
  const nl = buildNetlist(comps, wires);
  const faults = [];
  const warnings = [];
 
  if (!comps.some(c => c.type === "gnd")) {
    faults.push("Missing Ground (GND): Press [G] to add a Ground reference.");
  }
  comps.forEach(c => {
    if (c.type === "dc_v" || c.type === "ac_v") {
      if (nl.find(`${c.id}.p`) === nl.find(`${c.id}.n`)) {
        faults.push(`SHORT CIRCUIT DETECTED on ${COMP_DEFS[c.type].name} (${c.id}): + and - terminals are shorted with 0 Ω! Current → ∞ A.`);
      }
    }
  });
 
  const ac = comps.find(c => c.type === "ac_v");
  const vp = ac ? (Number(ac.props.vp) || 5) : 0;
  const freq = ac ? (Number(ac.props.freq) || 50) : 50;
 
  // DC operating point: used for LED current and IC supply checks.
  const V = solveDC(nl, vp);
  const vAt = i => (i >= 0 ? V[i] : 0);
 
  const ledStatuses = {};
  nl.elements.forEach(el => {
    if (el.type === "led") {
      const vd = vAt(el.n.a) - vAt(el.n.k);
      const vf = ledType(el.props.color).vf;
      const curMa = vd >= vf ? ((vd - vf) / ENGINE.RON_LED) * 1000 : 0;
      ledStatuses[el.id] = { on: curMa > 1.5, burnt: curMa > 35, curMa };
      if (curMa > 35) faults.push(`OVER-CURRENT ON LED (${el.id}): ${curMa.toFixed(0)} mA flowing (max 30 mA)! Press [R] to add a 330 Ω series resistor.`);
    }
    if (el.type.startsWith("ic74")) {
      const is83 = el.type === "ic7483";
      const vcc = vAt(el.n[is83 ? "vcc" : "p14"]) - vAt(el.n[is83 ? "gnd" : "p7"]);
      const part = el.props.part;
      if (vcc > 5.8) faults.push(`OVERVOLTAGE DAMAGE on ${part}: VCC is ${vcc.toFixed(1)} V (max 5.5 V)!`);
      else if (vcc < 4.2) warnings.push(`Unpowered IC (${part}): Connect Pin 14 (VCC) to +5 V and Pin 7 (GND) to 0 V.`);
      else {
        // TTL reads 0 below 0.8 V and 1 above 2.0 V; in between the gate may read either
        COMP_DEFS[el.type].pins.forEach(p => {
          if (p.out || ["p7", "p14", "vcc", "gnd"].includes(p.id)) return;
          const v = vAt(el.n[p.id]) - vAt(el.n[is83 ? "gnd" : "p7"]);
          if (v > 0.8 && v < 2.0) warnings.push(`Undefined logic level on ${part} pin ${p.label}: ${v.toFixed(2)} V is between 0.8 V and 2.0 V. Use a smaller pull-down resistor (1 kΩ or less).`);
        });
      }
    }
  });
 
  // Settled time-domain waveform for AC circuits, computed once per edit.
  const wave = ac && faults.length === 0 ? simulateSteady(nl, freq, vp) : null;

  // With a transformer, the scope's input trace shows the secondary (what the circuit actually gets)
  const xf = comps.find(c => c.type === "xfmr");
  const k = xf ? (Number(xf.props.vs) || 12) / (Number(xf.props.vp) || 230) : 1;
  if (wave && xf) wave.vin = wave.vin.map(v => v * k);

  state.simResult = { nl, V, faults, warnings, ledStatuses, wave, vp: vp * k, freq, viLabel: xf ? "Vs (secondary)" : "" };
  renderBoard();
  renderScope();
}
 
/* ---------- component artwork ---------- */
function getResistorBands(ohms) {
  const colors = ["#1e293b","#78350f","#dc2626","#ea580c","#eab308","#16a34a","#2563eb","#7c3aed","#64748b","#f8fafc"];
  let r = Math.max(1, Math.round(ohms));
  let exp = 0;
  while (r >= 100) { r = Math.round(r / 10); exp++; }
  const d1 = Math.floor(r / 10) % 10;
  const d2 = r % 10;
  return [colors[d1] || colors[1], colors[d2] || colors[0], colors[Math.min(9, exp)] || colors[2]];
}
 
function formatOhms(r) {
  return r >= 1000 ? (r / 1000).toFixed(r % 1000 === 0 ? 0 : 1) + " kΩ" : r + " Ω";
}
 
function renderComponentArt(c, def, sim, stroke, sw, isDark) {
  const labelFill = isDark ? "#ddd6fe" : "#334155";
  let g = "";
  if (c.type === "res") {
    const [b1, b2, b3] = getResistorBands(c.props.r);
    g += `<line x1="4" y1="20" x2="88" y2="20" stroke="#94a3b8" stroke-width="3"/>
          <path d="M 18 11 Q 22 9 28 12 L 64 12 Q 70 9 74 11 L 74 29 Q 70 31 64 28 L 28 28 Q 22 31 18 29 Z" fill="#e6cfa7" stroke="${stroke}" stroke-width="${sw}"/>
          <rect x="25" y="12" width="5" height="16" fill="${b1}"/>
          <rect x="35" y="12" width="5" height="16" fill="${b2}"/>
          <rect x="45" y="12" width="5" height="16" fill="${b3}"/>
          <rect x="61" y="12" width="4" height="16" fill="#d97706"/>
          <text x="46" y="38" text-anchor="middle" font-size="9" font-weight="800" fill="${labelFill}">${formatOhms(c.props.r)}</text>`;
  } else if (c.type === "cap") {
    g += `<line x1="4" y1="23" x2="76" y2="23" stroke="#94a3b8" stroke-width="3"/>
          <rect x="20" y="7" width="40" height="32" rx="6" fill="#1d4ed8" stroke="${stroke}" stroke-width="${sw}"/>
          <rect x="49" y="7" width="8" height="32" rx="2" fill="#93c5fd"/>
          <text x="53" y="27" text-anchor="middle" font-size="11" font-weight="900" fill="#1e3a8a">−</text>
          <text x="35" y="27" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">${c.props.c}µF</text>`;
  } else if (c.type === "ind") {
    // copper coil wound on a dark core
    let coil = "";
    for (let i = 0; i < 6; i++) coil += `<ellipse cx="${26 + i * 7}" cy="20" rx="4" ry="11" fill="none" stroke="#d97706" stroke-width="3"/>`;
    g += `<line x1="4" y1="20" x2="82" y2="20" stroke="#94a3b8" stroke-width="3"/>
          <rect x="20" y="12" width="46" height="16" rx="5" fill="#334155" stroke="${stroke}" stroke-width="${sw}"/>
          ${coil}
          <text x="43" y="40" text-anchor="middle" font-size="9" font-weight="800" fill="${labelFill}">${c.props.l} mH</text>`;
  } else if (c.type === "diode" || c.type === "zener") {
    const bodyFill = c.type === "zener" ? "#ea580c" : "#1e293b";
    g += `<line x1="4" y1="21" x2="82" y2="21" stroke="#94a3b8" stroke-width="3"/>
          <rect x="20" y="10" width="46" height="22" rx="4" fill="${bodyFill}" stroke="${stroke}" stroke-width="${sw}"/>
          <rect x="54" y="10" width="7" height="22" fill="#e2e8f0"/>
          <polygon points="34,15 34,27 46,21" fill="#94a3b8"/>
          <text x="43" y="39" text-anchor="middle" font-size="8.5" font-weight="800" fill="${labelFill}">${c.type === "zener" ? "Vz " + c.props.vz + "V" : "1N4007"}</text>`;
  } else if (c.type === "led") {
    const st = sim.ledStatuses[c.id] || {};
    const glow = st.burnt ? "#1e293b" : (st.on ? c.props.color : (isDark ? "#334155" : "#e2e8f0"));
    g += `<line x1="4" y1="24" x2="24" y2="24" stroke="#94a3b8" stroke-width="3"/>
          <line x1="52" y1="24" x2="72" y2="24" stroke="#94a3b8" stroke-width="3"/>
          ${st.on && !st.burnt ? `<circle cx="38" cy="24" r="22" fill="${c.props.color}" opacity="0.32"/>` : ""}
          <circle cx="38" cy="24" r="14" fill="${glow}" stroke="${stroke}" stroke-width="${sw}"/>
          <circle cx="33" cy="19" r="3.5" fill="#fff" opacity="0.65"/>
          ${st.burnt ? `<text x="38" y="29" text-anchor="middle" font-size="15" font-weight="700" fill="#EF4444">✕</text>` : ""}
          ${c.props.name ? `<text x="38" y="${compRot(c) === 180 ? -1 : 49}" text-anchor="middle" font-size="11" font-weight="800" fill="${labelFill}">${c.props.name}</text>` : ""}`;
  } else if (c.type === "dc_v") {
    g += `<rect width="${def.w}" height="${def.h}" rx="7" fill="#172a46" stroke="${stroke}" stroke-width="${sw}"/>
          <rect x="0" y="0" width="24" height="${def.h}" rx="7" fill="#d97706"/>
          <text x="49" y="25" text-anchor="middle" font-size="11" font-weight="800" fill="#f8fafc">${c.props.v} V</text>
          <text x="49" y="40" text-anchor="middle" font-size="9" font-weight="700" fill="#93c5fd">DC SUPPLY</text>`;
  } else if (c.type === "ac_v") {
    g += `<rect width="${def.w}" height="${def.h}" rx="7" fill="#0f233f" stroke="${stroke}" stroke-width="${sw}"/>
          <path d="M 14 28 Q 22 12 30 28 T 46 28" fill="none" stroke="#38bdf8" stroke-width="2.5"/>
          <text x="44" y="46" text-anchor="middle" font-size="9.5" font-weight="800" fill="#bae6fd">${c.props.vp}Vp ${c.props.freq}Hz</text>`;
  } else if (c.type === "gnd") {
    const gCol = isDark ? "#a78bfa" : "#1e293b";
    g += `<line x1="28" y1="4" x2="28" y2="22" stroke="${gCol}" stroke-width="3"/>
          <line x1="12" y1="22" x2="44" y2="22" stroke="${gCol}" stroke-width="3"/>
          <line x1="18" y1="29" x2="38" y2="29" stroke="${gCol}" stroke-width="3"/>
          <line x1="24" y1="36" x2="32" y2="36" stroke="${gCol}" stroke-width="3"/>`;
  } else if (c.type === "sw") {
    const swName = (/^sw([A-Z]\w*)$/.exec(c.id) || [])[1];   // input switches of the ready-made logic boards: swA, swB, swCin...
    g += `<rect width="${def.w}" height="${def.h}" rx="7" fill="#1e3554" stroke="${stroke}" stroke-width="${sw}"/>
          <rect x="14" y="10" width="54" height="18" rx="4" fill="#0b1628" data-toggle style="cursor:pointer"/>
          <rect x="${c.props.closed ? 42 : 17}" y="12" width="23" height="14" rx="3" fill="${c.props.closed ? "#22c55e" : "#ef4444"}"
                data-toggle style="cursor:pointer"/>
          <text x="41" y="40" text-anchor="middle" font-size="9" font-weight="800" fill="#f8fafc"
                data-toggle style="cursor:pointer">${swName ? `${swName} = ${c.props.closed ? 1 : 0} [Space]` : c.props.closed ? "ON [Space]" : "OFF [Space]"}</text>`;
  } else if (c.type === "npn") {
    g += `<line x1="4" y1="35" x2="34" y2="35" stroke="#94a3b8" stroke-width="3"/>
          <line x1="50" y1="24" x2="62" y2="6" stroke="#94a3b8" stroke-width="3"/>
          <line x1="50" y1="46" x2="62" y2="64" stroke="#94a3b8" stroke-width="3"/>
          <path d="M 32 16 A 20 20 0 1 1 32 54 Z" fill="#172a46" stroke="${stroke}" stroke-width="${sw}"/>
          <text x="44" y="38" text-anchor="middle" font-size="9" font-weight="800" fill="#f8fafc">2N2222</text>`;
  } else if (c.type === "xfmr") {
    const coil = (x, dir) => [0, 1, 2, 3].map(i => `<path d="M ${x} ${22 + i * 10} a 6 5 0 0 ${dir} 0 10" fill="none" stroke="#fbbf24" stroke-width="2.2"/>`).join("");
    g += `<rect width="${def.w}" height="${def.h}" rx="7" fill="#172a46" stroke="${stroke}" stroke-width="${sw}"/>
          <polyline points="4,16 30,16 30,22" fill="none" stroke="#94a3b8" stroke-width="2"/><polyline points="4,64 30,64 30,62" fill="none" stroke="#94a3b8" stroke-width="2"/>
          <polyline points="100,16 74,16 74,22" fill="none" stroke="#94a3b8" stroke-width="2"/><polyline points="100,64 74,64 74,62" fill="none" stroke="#94a3b8" stroke-width="2"/>
          ${coil(30, 1)}${coil(74, 0)}
          <line x1="48" y1="20" x2="48" y2="64" stroke="#cbd5e1" stroke-width="2"/><line x1="56" y1="20" x2="56" y2="64" stroke="#cbd5e1" stroke-width="2"/>
          <text x="52" y="13" text-anchor="middle" font-size="9" font-weight="800" fill="#f8fafc">${c.props.vp}V : ${c.props.vs}V</text>
          <text x="52" y="76" text-anchor="middle" font-size="7.5" font-weight="700" fill="#93c5fd">STEP-DOWN</text>`;
  } else if (c.type === "reg78xx") {
    g += `<rect x="12" y="0" width="70" height="14" rx="2" fill="#cbd5e1" stroke="#64748b"/>
          <circle cx="47" cy="7" r="3.5" fill="#0f172a"/>
          <rect y="12" width="${def.w}" height="${def.h - 12}" rx="4" fill="#172a46" stroke="${stroke}" stroke-width="${sw}"/>
          <text x="${def.w / 2}" y="42" text-anchor="middle" fill="#fff" font-size="12" font-weight="800">${c.props.model}</text>`;
  } else if (c.type.startsWith("ic74")) {
    g += `<rect y="6" width="${def.w}" height="${def.h - 12}" rx="4" fill="#162844" stroke="${stroke}" stroke-width="${sw}"/>
          <path d="M 0 ${def.h / 2 - 6} A 6 6 0 0 1 0 ${def.h / 2 + 6}" fill="#0b1628"/>
          <text x="${def.w / 2}" y="${def.h / 2 + 4}" text-anchor="middle" fill="#f8fafc" font-size="12" font-weight="800">${c.props.part}</text>`;
  } else if (c.type === "probe") {
    g += `<rect width="${def.w}" height="${def.h}" rx="8" fill="#064e3b" stroke="#34d399" stroke-width="2"/>
          <text x="${def.w / 2 + 4}" y="${def.h / 2 + 4}" text-anchor="middle" fill="#a7f3d0" font-size="11.5" font-weight="800">Vo Scope</text>`;
  }
  return g;
}
 
/* ---------- workbench layout ---------- */
// parts shown before searching; everything else (ICs, transistor, zener, regulator) is found by search
// parts whose direction matters: "Reverse polarity" turns them end for end
const POLARIZED = ["diode", "zener", "led", "cap", "dc_v"];
 
const PALETTE_CORE = ["dc_v", "ac_v", "gnd", "res", "cap", "ind", "diode", "led", "sw", "probe"];
const PALETTE_WORDS = {
  dc_v: "battery supply dc voltage source", ac_v: "ac signal sine input source generator",
  gnd: "ground earth 0v", res: "resistor ohm", cap: "capacitor farad", ind: "inductor coil henry choke", diode: "diode 1n4007 rectifier",
  zener: "zener diode regulator", led: "led light lamp", sw: "switch spst button", probe: "probe scope output vo",
  npn: "npn bjt transistor 2n2222", xfmr: "transformer step down 230v 12v mains power supply", reg78xx: "regulator 7805 7809 7812 power ic",
  ic7400: "nand ic 74 chip", ic7402: "nor ic 74 chip", ic7404: "not inverter ic 74 chip",
  ic7408: "and ic 74 chip", ic7432: "or ic 74 chip", ic7486: "xor ic 74 chip", ic7483: "adder 4-bit ic 74 chip",
};
 
function paletteButton(type, d) {
  return `<button class="comp-btn" onclick="addComponent('${type}')" title="Shortcut: [${d.key}]">${d.name}<small>+ Add</small><kbd>${d.key}</kbd></button>`;
}
 
function paletteHtml(query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) {
    return `<div class="pal-group">Main components</div><div class="pal-grid">`
      + PALETTE_CORE.map(t => paletteButton(t, COMP_DEFS[t])).join("")
      + `</div><p class="pal-hint">Search for ICs (7400, 7408…), the NPN transistor, zener or the 7805 regulator.</p>`;
  }
  // every typed word must match the start of a word in the part's name, category or keywords
  const terms = q.split(/\s+/);
  const hits = Object.entries(COMP_DEFS).filter(([type, d]) => {
    const words = `${d.name} ${d.cat} ${type} ${PALETTE_WORDS[type] || ""}`.toLowerCase().split(/[\s/()-]+/);
    return terms.every(t => words.some(w => w.startsWith(t)));
  });
  return hits.length
    ? `<div class="pal-group">Results</div><div class="pal-grid">${hits.map(([t, d]) => paletteButton(t, d)).join("")}</div>`
    : `<p class="pal-hint">No parts match "${escapeHtml(query)}".</p>`;
}
 
function filterPalette(query) {
  state.palQuery = query;
  const list = $("palList");
  if (list) list.innerHTML = paletteHtml(query);
}
 
function renderWorkbenchHtml(topic) {
  const palHtml = `<input id="palSearch" class="pal-search" type="search" placeholder="Search parts: IC, transistor, 7805…"
      value="${escapeHtml(state.palQuery || "")}" oninput="filterPalette(this.value)" aria-label="Search components">
    <div id="palList">${paletteHtml(state.palQuery)}</div>`;
 
  const variantDropdown = topic.variants.length > 1
    ? `<select class="variant-sel" onchange="selectVariant(this.value)">
        ${topic.variants.map(v => `<option value="${v.id}" ${v.id === state.variantId ? "selected" : ""}>${v.label}</option>`).join("")}
       </select>`
    : `<span style="font-weight:700;font-size:12.5px;color:var(--accent)">${topic.variants[0].label}</span>`;
 
  return `
    <div id="faultArea"></div>
    <div class="wb-layout">
      <div class="palette">${palHtml}</div>
 
      <div>
        <div class="canvas-wrap">
          <div class="toolbar">
            <div class="tb-group">
              ${state.boardMode === "reference"
                ? `${variantDropdown} <button class="btn" onclick="loadPresetInto('reference','${state.variantId}');renderWorkspace()">↺ Reset</button>
                   <button class="btn view-toggle" onclick="toggleRefView()">${showDiagram() ? "Breadboard" : "Circuit diagram"}</button>`
                : `<button class="btn primary" onclick="initBlankSandbox();runCircuitSolver();renderInspector()">↺ Reset Starter Tray</button>
                   <button class="btn" onclick="copyRefToSandbox()">Copy the ready-made circuit</button>`}
              <button class="btn danger" onclick="deleteSelected()">Delete <kbd>Del</kbd></button>
            </div>
            <button class="btn" onclick="toggleHelpModal(true)"><kbd>?</kbd> All Keys</button>
          </div>
          <details class="shortcut-details">
          <summary>Keyboard shortcuts <span>(optional: every action also has a button)</span></summary>
          <div class="shortcut-bar">
            <span><kbd>R</kbd> Resistor</span>
            <span><kbd>C</kbd> Cap</span>
            <span><kbd>D</kbd> Diode</span>
            <span><kbd>V</kbd> DC</span>
            <span><kbd>A</kbd> AC</span>
            <span><kbd>G</kbd> GND</span>
            <span><kbd>P</kbd> Probe</span>
            <span><kbd>1</kbd>–<kbd>7</kbd> 74xx ICs</span>
            <span><kbd>Ctrl</kbd>+<kbd>R</kbd> Rotate</span>
            <span><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> Reverse polarity</span>
            <span><kbd>Space</kbd> Toggle Switch</span>
          </div>
          </details>
          ${showDiagram() ? "" : `<p class="board-hint">Tap a switch to flip it. <b id="ledReadout"></b></p>`}
          <div class="board-view"${showDiagram() ? " hidden" : ""}>
            <svg id="boardSvg" viewBox="0 0 ${BOARD_W} ${BOARD_H}"></svg>
            <div class="board-bar">
            <span class="board-tip">Drag an empty area to move. <span class="on-desk"><kbd>Ctrl</kbd> + scroll to zoom.</span><span class="on-phone">Pinch to zoom.</span></span>
            <div class="board-zoom" role="group" aria-label="Board zoom">
              <button type="button" onclick="zoomBoard(1/1.25)" aria-label="Zoom out" title="Zoom out (-)">−</button>
              <button type="button" onclick="zoomBoard(1.25)" aria-label="Zoom in" title="Zoom in (+)">+</button>
              <button type="button" class="fit" onclick="fitBoard()" title="Show the whole circuit (0)">Fit</button>
            </div>
            </div>
          </div>
          <div id="schematicView" class="schematic-view"${showDiagram() ? "" : " hidden"}></div>
        </div>
 
        ${state.boardMode === "sandbox" ? `
        <details class="live-sc" ${state.liveDiagramClosed ? "" : "open"} ontoggle="state.liveDiagramClosed=!this.open;if(this.open)Schematic.refresh()">
          <summary>Circuit diagram of your board <small>(redraws as you add parts and wires)</small></summary>
          <div id="liveSchematic" class="schematic-view"></div>
        </details>` : ""}
 
        <div class="scope-box">
          <div class="scope-head">
            <span>Oscilloscope <small style="opacity:.7;font-weight:500">(computed live from the circuit)</small></span>
            <span id="scopeReadout">Purple: input Vi · Green: output Vo</span>
          </div>
          <canvas id="scopeCanvas" width="640" height="200"></canvas>
        </div>
      </div>
 
      <div class="inspector" id="inspectorPanel"></div>
    </div>
  `;
}
 
function copyRefToSandbox() {
  loadPresetInto("sandbox", state.variantId);
  renderWorkspace();
}
 
/* ---------- rotation ----------
   A part keeps its unrotated box at (x, y, w, h) and turns about the centre of that box
   by c.rot = 0, 90, 180 or 270 degrees (clockwise on screen). */
function compRot(c) { return (((c.rot || 0) % 360) + 360) % 360; }
 
// a point in the part's own (unrotated) coordinates -> offset from (c.x, c.y) after rotation
function rotLocal(def, rot, x, y) {
  const cx = def.w / 2, cy = def.h / 2, dx = x - cx, dy = y - cy;
  if (rot === 90) return [cx - dy, cy + dx];
  if (rot === 180) return [cx - dx, cy - dy];
  if (rot === 270) return [cx + dy, cy - dx];
  return [x, y];
}
 
// the part's box on the board after rotation
function compBox(c) {
  const def = COMP_DEFS[c.type];
  const side = compRot(c) % 180 !== 0;
  const w = side ? def.h : def.w, h = side ? def.w : def.h;
  const x0 = c.x + def.w / 2 - w / 2, y0 = c.y + def.h / 2 - h / 2;
  return { x0, y0, x1: x0 + w, y1: y0 + h, w, h };
}
 
// keep text readable: turn every <text x y> back by the part's rotation
function uprightText(svg, rot) {
  if (!rot) return svg;
  return svg.replace(/<text x="([-\d.]+)" y="([-\d.]+)"/g,
    (m, x, y) => `${m} transform="rotate(${-rot} ${x} ${y})"`);
}
 
/* ---------- wiring & board drawing ---------- */
function getPinPos(comp, pinId) {
  const def = COMP_DEFS[comp.type];
  const pin = def.pins.find(p => p.id === pinId);
  if (!pin) return { x: comp.x, y: comp.y };
  const [x, y] = rotLocal(def, compRot(comp), pin.dx, pin.dy);
  return { x: comp.x + x, y: comp.y + y };
}
 
/* ---------- wire router ----------
   Each wire leaves its pin in the pin's natural direction (left, right, up or down),
   then the router tries many orthogonal paths between the two pin stubs and keeps the
   cheapest. Cost = length + bends, with heavy penalties for running under a component,
   for lying on top of another wire, for running right beside one, and for crossing a wire.
   When the simple paths all pay a penalty, it also tries detours with one more bend.
   Crossings are drawn with a small hop (see wirePath), like Tinkercad. */
const ROUTE = { STUB: 14, GRID: 10, HIT_PART: 4000, OVERLAP: 6, OVERLAP_SAME: 0.6, NEAR: 0.8, NEAR_GAP: 10, CROSS: 60, BEND: 8, OFF_BOARD: 3000, DETOUR_GRID: 30 };
 
function pinExit(c, pinId) {
  const def = COMP_DEFS[c.type];
  if (!def.pins.some(x => x.id === pinId)) return null;
  const pp = getPinPos(c, pinId), b = compBox(c);
  const pos = [pp.x, pp.y];
  const dl = pos[0] - b.x0, dr = b.x1 - pos[0], du = pos[1] - b.y0, dd = b.y1 - pos[1];
  const m = Math.min(dl, dr, du, dd);
  let stub;
  if (m === dl) stub = [b.x0 - ROUTE.STUB, pos[1]];
  else if (m === dr) stub = [b.x1 + ROUTE.STUB, pos[1]];
  else if (m === du) stub = [pos[0], b.y0 - ROUTE.STUB];
  else stub = [pos[0], b.y1 + ROUTE.STUB];
  return { pos, stub };
}
 
function routeWires(comps, wires) {
  const boxes = comps.map(c => {
    const b = compBox(c);
    return { id: c.id, x0: b.x0 - 3, y0: b.y0 - 3, x1: b.x1 + 3, y1: b.y1 + 3 };
  });
  // wires stay inside the standard area while every part is in it, so ready-made circuits keep their shape
  const inStd = boxes.every(b => b.x0 >= 0 && b.y0 >= 0 && b.x1 <= BOARD_W && b.y1 <= BOARD_H);
  const lim = inStd ? { x0: 0, y0: 0, x1: BOARD_W, y1: BOARD_H } : WORLD;
  const placed = [];   // { a, b, ends } segments of wires already routed
  const result = [];
 
  const segHitsBox = (a, b, bx) => {
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]);
    const y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    return x1 > bx.x0 && x0 < bx.x1 && y1 > bx.y0 && y0 < bx.y1;
  };
 
  function cost(path, ends) {
    let c = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const len = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
      if (len === 0) continue;
      c += len;
      const stubSeg = i === 0 || i === path.length - 2;   // pin to stub: allowed inside its own part
      boxes.forEach(bx => { if (!stubSeg && segHitsBox(a, b, bx)) c += ROUTE.HIT_PART; });
      const hz = a[1] === b[1];
      for (const s of placed) {
        const shz = s.a[1] === s.b[1];
        const shared = s.ends.some(e => ends.includes(e));
        if (hz === shz) {
          // collinear overlap
          // collinear overlap, or running so close beside another wire that the two are hard to tell apart
          const k = hz ? 1 : 0, o2 = 1 - k, gap = Math.abs(a[k] - s.a[k]);
          if (gap < ROUTE.NEAR_GAP) {
            const o = Math.min(Math.max(a[o2], b[o2]), Math.max(s.a[o2], s.b[o2])) - Math.max(Math.min(a[o2], b[o2]), Math.min(s.a[o2], s.b[o2]));
            if (o > 0) c += o * (gap < 4 ? (shared ? ROUTE.OVERLAP_SAME : ROUTE.OVERLAP) : (shared ? 0 : ROUTE.NEAR));
          }
        } else {
          // perpendicular crossing
          const [h0, h1, v] = hz ? [a, b, s] : [s.a, s.b, { a, b }];
          const vx = v.a[0], hy = h0[1];
          if (vx > Math.min(h0[0], h1[0]) && vx < Math.max(h0[0], h1[0]) &&
              hy > Math.min(v.a[1], v.b[1]) && hy < Math.max(v.a[1], v.b[1]) && !shared) c += ROUTE.CROSS;
        }
      }
    }
    path.forEach(p => { if (p[0] < lim.x0 + 2 || p[0] > lim.x1 - 2 || p[1] < lim.y0 + 2 || p[1] > lim.y1 - 2) c += ROUTE.OFF_BOARD; });
    return c + (path.length - 2) * ROUTE.BEND;
  }
 
  // drop repeated points first, then points in the middle of a straight run
  const simplify = raw => raw.filter((p, i) => i === 0 || p[0] !== raw[i - 1][0] || p[1] !== raw[i - 1][1]).filter((p, i, pts) => {
    if (i === 0 || i === pts.length - 1) return true;
    const a = pts[i - 1], b = pts[i + 1];
    return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
  });
 
  wires.forEach((w, idx) => {
    const [c1Id, p1Id] = w.from.split(".");
    const [c2Id, p2Id] = w.to.split(".");
    const c1 = comps.find(c => c.id === c1Id), c2 = comps.find(c => c.id === c2Id);
    if (!c1 || !c2) return;
    const A = pinExit(c1, p1Id), B = pinExit(c2, p2Id);
    if (!A || !B) return;
    const [s1, s2] = [A.stub, B.stub];
    const cands = [
      [s1, [s2[0], s1[1]], s2],
      [s1, [s1[0], s2[1]], s2],
    ];
    const G = ROUTE.GRID;
    const lo = v => Math.floor(v / G) * G;
    const xs = [], ys = [];
    for (let x = lo(Math.min(s1[0], s2[0])) - 80; x <= Math.max(s1[0], s2[0]) + 80; x += G) xs.push(x);
    for (let y = lo(Math.min(s1[1], s2[1])) - 80; y <= Math.max(s1[1], s2[1]) + 80; y += G) ys.push(y);
    xs.forEach(x => cands.push([s1, [x, s1[1]], [x, s2[1]], s2]));
    ys.forEach(y => cands.push([s1, [s1[0], y], [s2[0], y], s2]));
 
    const ends = [w.from, w.to];
    let best = null, bestC = Infinity;
    const tryPath = mid => {
      const raw = [A.pos, ...mid, B.pos];          // cost the raw path so the pin stubs stay separate
      const c = cost(raw, ends);
      if (c < bestC) { bestC = c; best = simplify(raw); }
    };
    cands.forEach(tryPath);
    // every simple path crosses, overlaps or hides under something: try detours with one more bend
    const clean = Math.abs(A.pos[0] - B.pos[0]) + Math.abs(A.pos[1] - B.pos[1]) + 2 * ROUTE.STUB + 4 * ROUTE.BEND;
    if (bestC > clean + ROUTE.CROSS / 2) {
      const span = Math.max(Math.abs(s1[0] - s2[0]), Math.abs(s1[1] - s2[1]));
      const D = Math.max(ROUTE.DETOUR_GRID, Math.ceil(span / 250) * 10), dx = [], dy = [];   // coarser steps for very long wires
      for (let x = lo(Math.min(s1[0], s2[0])) - 60; x <= Math.max(s1[0], s2[0]) + 60; x += D) dx.push(x);
      for (let y = lo(Math.min(s1[1], s2[1])) - 60; y <= Math.max(s1[1], s2[1]) + 60; y += D) dy.push(y);
      dx.forEach(x => dy.forEach(y => {
        tryPath([s1, [s1[0], y], [x, y], [x, s2[1]], s2]);
        tryPath([s1, [x, s1[1]], [x, y], [s2[0], y], s2]);
      }));
    }
    for (let i = 0; i < best.length - 1; i++) placed.push({ a: best[i], b: best[i + 1], ends });
    result.push({ pts: best, w, idx });
  });
  return result;
}
 
/* SVG path for one routed wire. Where a horizontal run crosses a vertical run of another wire,
   the horizontal wire jumps over it with a small half-circle, so a crossing never looks like a joint.
   Only horizontal runs hop, so each crossing gets exactly one hop. */
const HOP_R = 5;
function wirePath(wire, all) {
  const verts = [];
  all.forEach(o => {
    if (o === wire) return;
    for (let i = 0; i < o.pts.length - 1; i++) {
      const a = o.pts[i], b = o.pts[i + 1];
      if (a[0] === b[0] && a[1] !== b[1]) verts.push([a[0], Math.min(a[1], b[1]), Math.max(a[1], b[1])]);
    }
  });
  const p = wire.pts;
  let d = `M ${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    if (a[1] === b[1] && a[0] !== b[0]) {
      const dir = Math.sign(b[0] - a[0]), y = a[1];
      const lo = Math.min(a[0], b[0]) + HOP_R + 2, hi = Math.max(a[0], b[0]) - HOP_R - 2;
      const xs = [...new Set(verts.filter(v => v[0] > lo && v[0] < hi && y > v[1] + 1 && y < v[2] - 1).map(v => v[0]))]
        .sort((m, n) => (m - n) * dir);
      let last = null;
      xs.forEach(x => {
        if (last !== null && Math.abs(x - last) < 2 * HOP_R + 2) return;   // two hops would overlap: keep the first
        d += ` L ${x - dir * HOP_R} ${y} A ${HOP_R} ${HOP_R} 0 0 ${dir > 0 ? 1 : 0} ${x + dir * HOP_R} ${y}`;
        last = x;
      });
    }
    d += ` L ${b[0]} ${b[1]}`;
  }
  return d;
}

// the reference board can show the textbook circuit diagram instead of the breadboard
function showDiagram() {
  return state.boardMode === "reference" && state.refView === "diagram";
}
 
function renderBoard() {
  if (window.Schematic) Schematic.refresh();
  const svg = $("boardSvg");
  // phones: named LEDs as text above the board, since the LEDs may be scrolled out of view
  const readout = $("ledReadout");
  if (readout) {
    const leds = (state.simResult && state.simResult.ledStatuses) || {};
    readout.textContent = activeBoard().comps.filter(c => c.type === "led" && c.props.name)
      .map(c => `${c.props.name} = ${leds[c.id] && leds[c.id].on ? 1 : 0}`).join("   ");
  }
  if (!svg) return;
  const { comps, wires } = activeBoard();
  const sim = state.simResult || { V: {}, find: x => x, faults: [], warnings: [], ledStatuses: {} };
  const isDark = isDarkTheme();
  // board colours follow the active theme
  const css = getComputedStyle(document.documentElement);
  const boardBg = css.getPropertyValue("--board").trim();
  const gridCol = css.getPropertyValue("--grid-line").trim();
  const dotCol = css.getPropertyValue("--grid-dot").trim();
 
  const fa = $("faultArea");
  if (fa) {
    if (sim.faults.length) fa.innerHTML = sim.faults.map(f => `<div class="fault-banner fault-bad">${escapeHtml(f)}</div>`).join("");
    else if (sim.warnings.length) fa.innerHTML = sim.warnings.map(w => `<div class="fault-banner fault-warn">${escapeHtml(w)}</div>`).join("");
    else fa.innerHTML = state.boardMode === "reference"
      ? `<div class="fault-banner fault-ok"><b>Circuit is working.</b> Click any part to change its value, flip a switch, or press <b>Circuit diagram</b> to see the textbook drawing.</div>`
      : `<div class="fault-banner fault-ok"><b>Your own board.</b> Add parts from the left, click two pins to join them with a wire, and watch the circuit diagram below draw itself. <kbd>Ctrl</kbd>+<kbd>R</kbd> rotates the selected part. Stuck? Ask the AI Lab Tutor.</div>`;
  }
 
  let out = `<defs>
    <pattern id="bgrid" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="${gridCol}" stroke-width="1"/>
      <circle cx="0" cy="0" r="1" fill="${dotCol}"/>
    </pattern>
  </defs>
  <rect x="${WORLD.x0}" y="${WORLD.y0}" width="${WORLD.x1 - WORLD.x0}" height="${WORLD.y1 - WORLD.y0}" fill="${boardBg}"/>
  <rect x="${WORLD.x0}" y="${WORLD.y0}" width="${WORLD.x1 - WORLD.x0}" height="${WORLD.y1 - WORLD.y0}" fill="url(#bgrid)" stroke="${gridCol}" stroke-width="3"/>`;
 
  const routed = routeWires(comps, wires);
  routed.forEach(r => {
    const { w, idx } = r, d = wirePath(r, routed);
    out += `<path class="wire-line" d="${d}" stroke="${w.color || "#38bdf8"}" stroke-linejoin="round" onclick="removeWire(${idx})" title="Click to delete wire"/>`;
  });
 
  comps.forEach(c => {
    const def = COMP_DEFS[c.type];
    const sel = c.id === state.selectedCompId;
    const stroke = sel ? "#fbbf24" : (isDark ? "#6d5fb3" : "#334155");
    const sw = sel ? 2.5 : 1.5;
 
    const rot = compRot(c);
    let part = "";
    if (sel) {
      part += `<rect x="-4" y="-4" width="${def.w + 8}" height="${def.h + 8}" rx="10" fill="none" stroke="#fbbf24" stroke-width="1.8" stroke-dasharray="4 3"/>`;
    }
    part += renderComponentArt(c, def, sim, stroke, sw, isDark);
 
    def.pins.forEach(p => {
      const key = `${c.id}.${p.id}`;
      const pinColor = p.id === "g" || p.id === "n" || p.id === "p7" || p.id === "gnd" ? "#475569" : (p.id === "k" ? "#ef4444" : "#0284c7");
      const pinTextCol = c.type.startsWith("ic74") || c.type === "reg78xx" ? "#e2e8f0" : (isDark ? "#c4b5fd" : "#475569");
      part += `<circle class="pin ${state.pendingPin === key ? "selected" : ""}" cx="${p.dx}" cy="${p.dy}" r="4.8" fill="${pinColor}" stroke="#fff" stroke-width="1.3"
                onpointerdown="event.stopPropagation();clickPin('${key}')"><title>${c.id} pin ${p.label}</title></circle>
              <text x="${p.dx}" y="${p.dy < 15 ? p.dy + 13 : p.dy - 7}" text-anchor="middle" font-size="8" font-weight="700" fill="${pinTextCol}">${p.label}</text>`;
    });
    out += `<g transform="translate(${c.x},${c.y})${rot ? ` rotate(${rot} ${def.w / 2} ${def.h / 2})` : ""}" onpointerdown="startDrag(event,'${c.id}')" style="cursor:move;touch-action:none">`
      + uprightText(part, rot) + `</g>`;
  });
 
  svg.innerHTML = out;
  applyBoardView();
}
 
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
 
/* ---------- inspector ---------- */
// resistor slider (log scale, 1 Ω to 1 MΩ): re-solves the circuit while dragging without
// rebuilding the inspector, so the slider keeps the mouse
function slideResistor(id, pos) {
  const c = activeBoard().comps.find(x => x.id === id);
  if (!c) return;
  const raw = Math.pow(10, +pos);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)) - 1);
  c.props.r = Math.round(raw / mag) * mag;           // two significant figures
  if (c.props.r >= 1) c.props.r = +c.props.r.toPrecision(2);
  const box = $("inspR");
  if (box) box.value = c.props.r;
  runCircuitSolver();
}

function renderInspector() {
  const panel = $("inspectorPanel");
  if (!panel) return;
  const { comps } = activeBoard();
  const c = comps.find(x => x.id === state.selectedCompId);
  if (!c) {
    panel.innerHTML = `<h3 style="margin-top:0">Component Inspector</h3><p style="font-size:12.5px;color:var(--mut)">Click any component on the board to edit its value, or press <kbd>?</kbd> to view all keyboard shortcuts.</p>`;
    return;
  }
  const def = COMP_DEFS[c.type];
  let fields = "";
 
  if (c.type === "dc_v") fields += `<div class="insp-field"><label>Bias / Supply Voltage VB (V)</label><input type="number" step="0.5" value="${c.props.v}" onchange="updateProp('${c.id}','v',+this.value)"></div>`;
  if (c.type === "ac_v") {
    fields += `<div class="insp-field"><label>Peak Input Voltage Vm (V)</label><input type="number" step="0.5" min="0.5" value="${c.props.vp}" onchange="updateProp('${c.id}','vp',+this.value)"></div>`;
    fields += `<div class="insp-field"><label>Frequency (Hz)</label><input type="number" step="10" min="1" value="${c.props.freq}" onchange="updateProp('${c.id}','freq',+this.value)"></div>`;
  }
  if (c.type === "res") {
    const pos = Math.min(6, Math.max(0, Math.log10(Math.max(1, Number(c.props.r) || 1))));
    fields += `<div class="insp-field"><label>Resistance R (Ω)</label><input id="inspR" type="number" step="any" min="0" value="${c.props.r}" onchange="updateProp('${c.id}','r',+this.value)">
      <input type="range" min="0" max="6" step="0.01" value="${pos}" oninput="slideResistor('${c.id}',this.value)" aria-label="Drag to change the resistance" style="width:100%;margin-top:6px">
      <small style="display:flex;justify-content:space-between;color:var(--mut)"><span>1 Ω</span><span>drag to sweep</span><span>1 MΩ</span></small></div>`;
  }
  if (c.type === "cap") fields += `<div class="insp-field"><label>Capacitance C (µF)</label><input type="number" step="any" min="0.001" value="${c.props.c}" onchange="updateProp('${c.id}','c',+this.value)"></div>`;
  if (c.type === "ind") fields += `<div class="insp-field"><label>Inductance L (mH)</label><input type="number" step="any" min="0.001" value="${c.props.l}" onchange="updateProp('${c.id}','l',+this.value)"></div>`;
  if (c.type === "diode") {
    fields += `<div class="insp-field"><label>Forward Voltage Drop Vf (V)</label><input type="number" step="0.1" value="${c.props.vf}" onchange="updateProp('${c.id}','vf',+this.value)"></div>`;
  }
  if (c.type === "zener") {
    fields += `<div class="insp-field"><label>Zener Voltage Vz (V)</label><input type="number" step="0.1" value="${c.props.vz}" onchange="updateProp('${c.id}','vz',+this.value)"></div>`;
  }
  if (c.type === "xfmr") {
    fields += `<div class="insp-field"><label>Primary voltage (V rms)</label><input type="number" step="any" min="1" value="${c.props.vp}" onchange="updateProp('${c.id}','vp',+this.value)"></div>`;
    fields += `<div class="insp-field"><label>Secondary voltage (V rms)</label><input type="number" step="any" min="0.1" value="${c.props.vs}" onchange="updateProp('${c.id}','vs',+this.value)"></div>`;
    fields += `<p class="insp-note">Secondary peak = ${(Number(c.props.vs) * Math.SQRT2).toFixed(1)} V. Turns ratio N1 : N2 = ${(Number(c.props.vp) / Number(c.props.vs)).toFixed(1)} : 1.</p>`;
  }
  if (c.type === "reg78xx") {
    fields += `<div class="insp-field"><label>Regulator Model</label><select onchange="updateProp('${c.id}','model',this.value)">
      <option value="7805" ${c.props.model === "7805" ? "selected" : ""}>7805 (+5.0 V)</option>
      <option value="7809" ${c.props.model === "7809" ? "selected" : ""}>7809 (+9.0 V)</option>
      <option value="7812" ${c.props.model === "7812" ? "selected" : ""}>7812 (+12.0 V)</option>
    </select></div>`;
  }
  if (c.type === "led") {
    const cur = ledType(c.props.color);
    fields += `<div class="insp-field"><label>LED colour (sets forward voltage Vf)</label><select onchange="updateProp('${c.id}','color',this.value)">
      ${Object.values(LED_TYPES).map(t => `<option value="${t.hex}" ${t === cur ? "selected" : ""}>${t.name} (Vf = ${t.vf} V)</option>`).join("")}
    </select></div>`;
    const st = (state.simResult && state.simResult.ledStatuses || {})[c.id];
    if (st) fields += `<div style="font-size:12px;color:var(--mut);margin-bottom:8px">Current: <b>${st.curMa.toFixed(1)} mA</b> (aim for about 10 to 20 mA)</div>`;
  }
  if (c.type === "sw") {
    fields += `<button class="btn primary" style="width:100%;margin-bottom:8px" onclick="toggleSwitch('${c.id}')">Toggle Switch <kbd>Space</kbd></button>`;
  }
 
  const polar = POLARIZED.includes(c.type);
  fields += `<div class="insp-actions">
      <button class="btn" onclick="rotatePart('${c.id}')" title="Turn the part 90° clockwise (Ctrl+R). Its wires stay connected.">⟳ Rotate 90°<small>Ctrl + R</small></button>
      ${polar ? `<button class="btn primary" onclick="reversePart('${c.id}')" title="Turn the part end for end in the same holes, so its polarity is reversed (Ctrl+Shift+R).">⇄ Reverse polarity<small>Ctrl + Shift + R</small></button>` : ""}
    </div>`;
  if (polar && c.type !== "dc_v") {
    const ends = c.type === "cap" ? ["+", "−"] : ["anode (A)", "cathode (K)"];
    fields += `<p class="insp-note">Facing: ${["→ right", "↓ down", "← left", "↑ up"][compRot(c) / 90]} (${ends[0]} → ${ends[1]})</p>`;
  }
 
  panel.innerHTML = `
    <h3 style="margin-top:0">${def.name} (${c.id})</h3>
    ${fields}
    <div style="font-size:11.5px;color:var(--mut);margin-top:8px">Shortcut key: <kbd>${def.key}</kbd> • Delete: <kbd>Del</kbd></div>
  `;
}
 
 