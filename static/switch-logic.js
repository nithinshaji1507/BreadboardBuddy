/* switch-logic.js - Switch-based logic gate simulator with animated current flow.
   Used by the "Logic Gates Design using Switches" topic. Exposes window.SwitchLogic:
     html()      -> markup for the workspace
     mount()     -> wire up events and start the animation (call after html() is in the DOM)
     snapshot()  -> small state object for the AI tutor

   Every gate is a real wiring graph. Wires join wherever their end points share the same
   coordinates. The lamp state, the moving current dots and the truth table all come from
   tracing current through that graph from battery + to battery -; nothing uses a formula.

   Textbook circuits used:
     AND  - switches A and B in series with the lamp
     OR   - switches A and B in parallel, in series with the lamp
     NOT  - switch A across (in parallel with) the lamp: closing it bypasses the lamp
     NAND - A and B in series, together across the lamp
     NOR  - A and B in parallel, together across the lamp
*/
(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const C_CONV = "#f97316";   // conventional current dots
  const C_ELEC = "#38bdf8";   // electron dots
  const el = id => document.getElementById(id);
  const key = p => p[0] + "," + p[1];

  /* ---------- fixed frame positions ---------- */
  const BAT_P = [110, 163], BAT_N = [110, 187];   // battery + and - plates
  const LAMP_T = [640, 157], LAMP_B = [640, 193]; // lamp terminals (lamp centre 640,175)
  const TOP = 80, BOT = 290;

  /* ---------- circuit builder ---------- */
  function Builder(b) {
    this.b = b;
    this.edges = [];    // { pts, kind, closed }
    this.symbols = [];  // switch drawings
  }
  Builder.prototype.wire = function (...pts) { this.edges.push({ pts, kind: "wire", closed: true }); };
  Builder.prototype.res = function (a, z) { this.edges.push({ pts: [a, z], kind: "res", closed: true }); };
  Builder.prototype.lamp = function () { this.edges.push({ pts: [LAMP_T, LAMP_B], kind: "lamp", closed: true }); };
  // on/off switch: closed when its input is 1
  Builder.prototype.spst = function (i, p, q) {
    const closed = this.b[i] === 1;
    this.edges.push({ pts: [p, q], kind: "sw", closed });
    this.symbols.push({ type: "spst", i, p, q, closed });
  };
  // lamp in series with the switch network; resistor on the bottom return wire
  Builder.prototype.seriesFrame = function (feed, out) {
    this.wire(BAT_P, [110, TOP], ...feed);
    this.wire(...out, [640, TOP], LAMP_T);
    this.lamp();
    this.wire(LAMP_B, [640, BOT], [400, BOT]);
    this.res([400, BOT], [330, BOT]);
    this.wire([330, BOT], [110, BOT], BAT_N);
  };
  // resistor first, then switch network and lamp both across the two rails.
  // xs = x positions where the switch network meets the rails (left to right)
  Builder.prototype.shuntFrame = function (xs) {
    this.wire(BAT_P, [110, TOP], [170, TOP]);
    this.res([170, TOP], [240, TOP]);
    let prev = [240, TOP];
    xs.forEach(x => { this.wire(prev, [x, TOP]); prev = [x, TOP]; });
    this.wire(prev, [640, TOP], LAMP_T);
    this.lamp();
    prev = [640, BOT];
    this.wire(LAMP_B, prev);
    xs.slice().reverse().forEach(x => { this.wire(prev, [x, BOT]); prev = [x, BOT]; });
    this.wire(prev, [110, BOT], BAT_N);
  };

  const MODES = {
    and: {
      name: "AND GATE CIRCUIT", short: "AND (series)", labels: ["A", "B"], expr: "Y = A · B",
      cap: "Switches A and B are in series with the LED. Current reaches the LED only when both are closed.",
      build(B) {
        B.seriesFrame([[260, TOP]], [[520, TOP]]);
        B.spst(0, [260, TOP], [340, TOP]);
        B.wire([340, TOP], [440, TOP]);
        B.spst(1, [440, TOP], [520, TOP]);
      },
    },
    or: {
      name: "OR GATE CIRCUIT", short: "OR (parallel)", labels: ["A", "B"], expr: "Y = A + B",
      cap: "Switches A and B are in parallel. Either closed switch gives the current a path to the LED.",
      build(B) {
        const J1 = [230, TOP], J2 = [560, TOP];
        B.seriesFrame([J1], [J2]);
        B.wire(J1, [350, TOP]);
        B.spst(0, [350, TOP], [430, TOP]);
        B.wire([430, TOP], J2);
        B.wire(J1, [230, 160], [350, 160]);
        B.spst(1, [350, 160], [430, 160]);
        B.wire([430, 160], [560, 160], J2);
      },
    },
    not: {
      name: "NOT GATE CIRCUIT", short: "NOT (shunt switch)", labels: ["A"], expr: "Y = Ā",
      cap: "Switch A is wired across the LED. Closing A bypasses (short-circuits) the LED, so it turns OFF. The resistor limits the current.",
      build(B) {
        B.shuntFrame([430]);
        B.wire([430, TOP], [430, 150]);
        B.spst(0, [430, 150], [430, 220]);
        B.wire([430, 220], [430, BOT]);
      },
    },
    nand: {
      name: "NAND GATE CIRCUIT", short: "NAND (series shunt)", labels: ["A", "B"], expr: "Y = (A · B)'",
      cap: "A and B are in series, together across the LED. Only when both are closed is the LED bypassed (OFF).",
      build(B) {
        B.shuntFrame([430]);
        B.wire([430, TOP], [430, 105]);
        B.spst(0, [430, 105], [430, 165]);
        B.wire([430, 165], [430, 205]);
        B.spst(1, [430, 205], [430, 265]);
        B.wire([430, 265], [430, BOT]);
      },
    },
    nor: {
      name: "NOR GATE CIRCUIT", short: "NOR (parallel shunt)", labels: ["A", "B"], expr: "Y = (A + B)'",
      cap: "A and B are in parallel, together across the LED. Closing either one bypasses the LED (OFF).",
      build(B) {
        B.shuntFrame([360, 500]);
        B.wire([360, TOP], [360, 150]);
        B.spst(0, [360, 150], [360, 220]);
        B.wire([360, 220], [360, BOT]);
        B.wire([500, TOP], [500, 150]);
        B.spst(1, [500, 150], [500, 220]);
        B.wire([500, 220], [500, BOT]);
      },
    },
  };

  /* ---------- current tracing ----------
     Finds every simple path from battery + to battery - through closed elements.
     The lamp is treated as an element that conducts only when the battery exceeds Vf.
     If some path avoids the lamp, the lamp is bypassed: current takes that path and the
     lamp gets none (this is how the NOT / NAND / NOR shunt circuits work). */
  function solve(mode, b, V, Vf) {
    const B = new Builder(b);
    MODES[mode].build(B);
    const lampConducts = V > Vf;
    const adj = new Map();
    const link = (k, e) => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(e); };
    B.edges.forEach((e, idx) => {
      if (!e.closed || (e.kind === "lamp" && !lampConducts)) return;
      link(key(e.pts[0]), { idx, to: key(e.pts[e.pts.length - 1]), fwd: true });
      link(key(e.pts[e.pts.length - 1]), { idx, to: key(e.pts[0]), fwd: false });
    });
    const start = key(BAT_P), goal = key(BAT_N), paths = [];
    const seen = new Set([start]);
    (function dfs(node, path) {
      if (paths.length > 64) return;
      if (node === goal) { paths.push(path.slice()); return; }
      for (const s of adj.get(node) || []) {
        if (seen.has(s.to)) continue;
        seen.add(s.to); path.push(s);
        dfs(s.to, path);
        path.pop(); seen.delete(s.to);
      }
    })(start, []);

    const lampIdx = B.edges.findIndex(e => e.kind === "lamp");
    const bypass = paths.filter(p => !p.some(s => s.idx === lampIdx));
    const used = bypass.length ? bypass : paths;
    const dir = new Map();   // edge index -> true if current runs first point -> last point
    used.forEach(p => p.forEach(s => { if (!dir.has(s.idx)) dir.set(s.idx, s.fwd); }));
    const lit = !bypass.length && paths.length > 0;
    return { edges: B.edges, symbols: B.symbols, dir, lit, flowing: used.length > 0, bypassed: bypass.length > 0 };
  }

  // logical truth table: what the lamp does with a healthy battery
  function rowsFor(m) {
    const mode = Object.keys(MODES).find(k => MODES[k] === m);
    const n = m.labels.length, out = [];
    for (let i = 0; i < (1 << n); i++) {
      const arr = [];
      for (let k = n - 1; k >= 0; k--) arr.push((i >> k) & 1);
      out.push({ inp: arr, y: solve(mode, arr, 12, 2).lit ? 1 : 0 });
    }
    return out;
  }

  /* ---------- persistent simulator state (survives workspace re-renders) ---------- */
  const sim = { mode: "and", bits: [0, 0], V: 12, R: 500, led: "#ef4444", flow: "conv", playing: false };
  const vf = () => ledType(sim.led).vf;   // forward voltage from the LED colour table
  let timer = null;

  /* ---------- drawing ---------- */
  let flowSegs = [];   // polylines that currently carry current, in conventional direction

  function polyAttr(pts) { return pts.map(p => p[0] + "," + p[1]).join(" "); }
  function term(p) { return `<circle cx="${p[0]}" cy="${p[1]}" r="3.6" class="sl-term"/>`; }

  function drawSymbol(sy, labels) {
    const name = labels[sy.i];
    const val = sim.bits[sy.i];
    if (sy.type === "spst") {
      const [p, q] = [sy.p, sy.q];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const vertical = p[0] === q[0];
      // open levers swing up (horizontal switches) or to the left (vertical ones), away from the label
      const ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + (sy.closed ? 0 : vertical ? 0.45 : -0.4);
      const tip = [p[0] + Math.cos(ang) * len, p[1] + Math.sin(ang) * len];
      const lx = vertical ? p[0] + 16 : (p[0] + q[0]) / 2;
      const ly = vertical ? (p[1] + q[1]) / 2 - 2 : p[1] - 38;
      return `<line x1="${p[0]}" y1="${p[1]}" x2="${tip[0].toFixed(1)}" y2="${tip[1].toFixed(1)}" class="sl-lever ${sy.closed ? "closed" : ""}"/>`
        + term(p) + term(q)
        + `<text x="${lx}" y="${ly}" text-anchor="${vertical ? "start" : "middle"}" class="sl-swl">${name} = ${val}</text>`
        + `<text x="${lx}" y="${ly + 14}" text-anchor="${vertical ? "start" : "middle"}" class="sl-sws">${sy.closed ? "closed" : "open"}</text>`;
    }
    return "";
  }

  function drawSchematic(m, r) {
    flowSegs = [];
    let wires = "", parts = "";
    r.edges.forEach((e, idx) => {
      const on = r.dir.has(idx);
      if (on) flowSegs.push(r.dir.get(idx) ? e.pts : e.pts.slice().reverse());
      if (e.kind === "wire") {
        wires += `<polyline class="sl-wire ${on ? "on" : ""}" points="${polyAttr(e.pts)}"/>`;
      } else if (e.kind === "res") {
        const [a, z] = e.pts, cx = (a[0] + z[0]) / 2, cy = (a[1] + z[1]) / 2;
        wires += `<polyline class="sl-wire ${on ? "on" : ""}" points="${polyAttr(e.pts)}"/>`;
        parts += `<rect x="${cx - 26}" y="${cy - 9}" width="52" height="18" rx="3" class="sl-res"/>
                  <text x="${cx}" y="${cy + 27}" text-anchor="middle">R = ${sim.R} Ω</text>`;
      }
    });
    const lit = r.lit;
    const bY = 175;
    const svg = `<text x="370" y="24" text-anchor="middle" class="sl-title">${m.name}</text>`
      + wires
      + r.symbols.map(sy => drawSymbol(sy, m.labels)).join("")
      + parts
      + `<line x1="92" y1="${bY - 12}" x2="128" y2="${bY - 12}" class="sl-plate long"/>
         <line x1="100" y1="${bY - 4}" x2="120" y2="${bY - 4}" class="sl-plate"/>
         <line x1="92" y1="${bY + 4}" x2="128" y2="${bY + 4}" class="sl-plate long"/>
         <line x1="100" y1="${bY + 12}" x2="120" y2="${bY + 12}" class="sl-plate"/>
         <text x="136" y="${bY - 8}">+</text>
         <text x="136" y="${bY + 18}">−</text>
         <text x="82" y="${bY + 4}" text-anchor="end">${sim.V.toFixed(1)} V</text>
         <circle cx="640" cy="175" r="18" class="sl-lamp ${lit ? "lit" : ""}"${lit ? ` style="fill:${sim.led};filter:drop-shadow(0 0 10px ${sim.led})"` : ""}/>
         <path d="M633,179 Q640,167 647,179" fill="none" class="sl-filament"/>
         <text x="666" y="165">LED Y</text>
         <text x="666" y="181" class="${lit ? "sl-on" : "sl-off"}">${lit ? "ON" : "OFF"}</text>
         ${r.bypassed ? `<text x="666" y="196" class="sl-sws">bypassed</text>` : ""}
         <g id="slFlow"></g>`;
    return svg;
  }

  /* ---------- current-flow animation ---------- */
  let flowEls = [], speed = 0, offset = 0, lastNow = 0, rafId = 0;
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function buildFlow(iMa) {
    const layer = el("slFlow");
    flowEls = [];
    if (!layer) return;
    speed = 28 + Math.min(iMa, 40) * 1.6;
    const col = sim.flow === "conv" ? C_CONV : C_ELEC;
    flowSegs.forEach(seg => {
      const pts = sim.flow === "conv" ? seg : seg.slice().reverse();
      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      }
      const total = cum[cum.length - 1];
      if (total < 1) return;
      const n = Math.max(1, Math.round(total / 30));
      const circles = [];
      for (let i = 0; i < n; i++) {
        const c = document.createElementNS(SVG_NS, "circle");
        c.setAttribute("r", "3.5");
        c.setAttribute("fill", col);
        layer.appendChild(c);
        circles.push(c);
      }
      flowEls.push({ pts, cum, total, circles, spacing: total / n });
    });
  }

  function pointAt(f, d) {
    let k = 0;
    while (k < f.pts.length - 2 && d > f.cum[k + 1]) k++;
    const a = f.pts[k], b = f.pts[k + 1];
    const t = Math.min(1, Math.max(0, (d - f.cum[k]) / ((f.cum[k + 1] - f.cum[k]) || 1)));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  function animate(now) {
    // stop when the simulator has been removed from the page (topic or tab changed)
    if (!el("slSchematic")) { rafId = 0; lastNow = 0; return; }
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
    lastNow = now;
    if (!reduced) offset += dt * speed;
    for (const f of flowEls) {
      f.circles.forEach((c, i) => {
        const d = (((offset + i * f.spacing) % f.total) + f.total) % f.total;
        const p = pointAt(f, d);
        c.setAttribute("cx", p[0].toFixed(1));
        c.setAttribute("cy", p[1].toFixed(1));
      });
    }
    rafId = requestAnimationFrame(animate);
  }

  /* ---------- timing diagram ---------- */
  function drawWave(m, activeIdx) {
    const cv = el("slWave");
    if (!cv) return;
    const ctx = cv.getContext("2d"), dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth || 600, h = Math.round(Math.min(240, Math.max(180, w * 0.28)));
    cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cs = getComputedStyle(document.documentElement);
    const col = k => cs.getPropertyValue(k).trim();
    ctx.clearRect(0, 0, w, h);

    const rows = rowsFor(m), steps = rows.length;
    const traces = [...m.labels.map((l, i) => ({ name: l, pick: r => r.inp[i], color: [col("--accent"), "#a78bfa", "#f472b6"][i] })),
                    { name: "Y", pick: r => r.y, color: col("--ok"), bold: true }];
    const L0 = 34, R0 = 12, T = 8, B = 22, pw = w - L0 - R0;
    const laneH = (h - T - B) / traces.length;
    const X = s => L0 + (s / steps) * pw;

    ctx.font = "11px system-ui, sans-serif";
    ctx.fillStyle = "rgba(128,128,128,0.13)";
    ctx.fillRect(X(activeIdx), T, pw / steps, h - T - B);

    ctx.strokeStyle = col("--line"); ctx.lineWidth = 1;
    for (let s = 0; s <= steps; s++) {
      ctx.beginPath(); ctx.moveTo(X(s), T); ctx.lineTo(X(s), h - B); ctx.stroke();
    }
    ctx.fillStyle = col("--mut");
    rows.forEach((r, idx) => {
      const t = r.inp.join("");
      ctx.fillText(t, X(idx + 0.5) - ctx.measureText(t).width / 2, h - 7);
    });

    traces.forEach((tr, li) => {
      const yHi = T + li * laneH + laneH * 0.2, yLo = T + (li + 1) * laneH - laneH * 0.2;
      ctx.fillStyle = col("--mut");
      ctx.fillText(tr.name, 10, (yHi + yLo) / 2 + 4);
      ctx.strokeStyle = tr.color; ctx.lineWidth = tr.bold ? 2.6 : 1.8; ctx.lineJoin = "round";
      ctx.beginPath();
      rows.forEach((r, idx) => {
        const y = tr.pick(r) ? yHi : yLo;
        if (idx === 0) ctx.moveTo(X(0), y); else ctx.lineTo(X(idx), y);
        ctx.lineTo(X(idx + 1), y);
      });
      ctx.stroke();
    });
  }

  /* ---------- rendering ---------- */
  function currentIndex(rows) {
    return Math.max(0, rows.findIndex(r => r.inp.every((v, k) => v === sim.bits[k])));
  }

  function update() {
    if (!el("slSchematic")) return;
    const m = MODES[sim.mode];
    while (sim.bits.length < m.labels.length) sim.bits.push(0);
    if (sim.bits.length > m.labels.length) sim.bits = sim.bits.slice(0, m.labels.length);

    const rows = rowsFor(m);
    const curIdx = currentIndex(rows);
    const r = solve(sim.mode, sim.bits, sim.V, vf());
    const lampMa = r.lit ? ((sim.V - vf()) / sim.R) * 1000 : 0;
    const batMa = r.lit ? lampMa : r.bypassed ? (sim.V / sim.R) * 1000 : 0;
    const recR = sim.V > vf() ? (sim.V - vf()) / 0.02 : 0;

    el("slVVal").textContent = sim.V.toFixed(1) + " V";
    el("slRVal").textContent = sim.R.toFixed(0) + " Ω";
    el("slVfVal").textContent = vf().toFixed(1) + " V";

    el("slSchematic").innerHTML = drawSchematic(m, r);
    buildFlow(batMa);
    el("slCaption").textContent = m.cap;

    el("slSwitches").innerHTML = m.labels.map((lbl, i) =>
      `<button type="button" class="btn sl-sw ${sim.bits[i] ? "on" : ""}" data-i="${i}">
         Switch ${lbl}: <b>${sim.bits[i]}</b>
       </button>`).join("");
    el("slSwitches").querySelectorAll(".sl-sw").forEach(btn => {
      btn.onclick = () => { const i = +btn.dataset.i; sim.bits[i] = sim.bits[i] ? 0 : 1; update(); };
    });

    el("slFlowBtn").innerHTML = sim.flow === "conv"
      ? `<i class="sl-dot" style="background:${C_CONV}"></i>Conventional current (+ → −)`
      : `<i class="sl-dot" style="background:${C_ELEC}"></i>Electron flow (− → +)`;
    el("slPlay").textContent = sim.playing ? "❚❚ Pause" : "▶ Step through rows";
    el("slRow").max = rows.length - 1;
    el("slRow").value = curIdx;
    el("slRowLbl").textContent = `Row ${curIdx + 1} / ${rows.length}`;

    el("slMetrics").innerHTML = [
      ["Boolean expression", m.expr],
      ["LED Y", r.lit ? "1 (ON)" : "0 (OFF)"],
      ["LED current", `${lampMa.toFixed(1)} mA`],
      ["Battery current", `${batMa.toFixed(1)} mA`],
    ].map(([a, b]) => `<div class="sl-m"><span>${a}</span><b>${b}</b></div>`).join("");

    let chk;
    if (sim.V <= vf()) chk = ["bad", `Battery (${sim.V.toFixed(1)} V) is at or below the LED forward voltage Vf (${vf().toFixed(1)} V), so the LED cannot light.`];
    else if (r.bypassed) chk = ["warn", `The closed switches bypass the LED. ${batMa.toFixed(1)} mA flows through the resistor and switches; the resistor is what stops this being a short circuit.`];
    else if (r.lit && lampMa > 30) chk = ["warn", `LED current is ${lampMa.toFixed(1)} mA (above 30 mA). Raise R toward ${recR.toFixed(0)} Ω for about 20 mA.`];
    else if (r.lit) chk = ["ok", `LED current is ${lampMa.toFixed(1)} mA, a safe level.`];
    else chk = ["ok", "There is no closed path from + to −, so no current flows."];
    el("slCheck").className = "sl-chk " + chk[0];
    el("slCheck").textContent = chk[1];

    const hdr = [...m.labels, "Y"].map(h => `<th>${h}</th>`).join("");
    const body = rows.map((row, idx) =>
      `<tr class="${idx === curIdx ? "hi" : ""}" data-row="${idx}">${row.inp.map(v => `<td>${v}</td>`).join("")}<td class="${row.y ? "y1" : "y0"}">${row.y}</td></tr>`).join("");
    el("slTable").innerHTML = `<thead><tr>${hdr}</tr></thead><tbody>${body}</tbody>`;
    el("slTable").querySelectorAll("tr[data-row]").forEach(tr => {
      tr.onclick = () => { sim.bits = [...rows[+tr.dataset.row].inp]; update(); };
    });

    drawWave(m, curIdx);
  }

  function stepRow() {
    const rows = rowsFor(MODES[sim.mode]);
    sim.bits = [...rows[(currentIndex(rows) + 1) % rows.length].inp];
    update();
  }

  function setPlaying(p) {
    sim.playing = p;
    clearInterval(timer);
    timer = null;
    if (p) timer = setInterval(() => { if (!el("slSchematic")) { setPlaying(false); return; } stepRow(); }, 1100);
  }

  function html() {
    const opts = Object.entries(MODES).map(([k, m]) =>
      `<option value="${k}" ${k === sim.mode ? "selected" : ""}>${m.short}</option>`).join("");
    return `
      <div class="sl-layout">
        <div class="sl-main">
          <div class="canvas-wrap sl-stage">
            <div class="toolbar">
              <div class="tb-group">
                <select id="slMode" class="variant-sel" aria-label="Logic gate">${opts}</select>
                <button id="slFlowBtn" class="btn" type="button" title="Switch between conventional current and electron flow"></button>
              </div>
              <div class="tb-group">
                <button id="slPlay" class="btn primary" type="button"></button>
              </div>
            </div>
            <svg id="slSchematic" class="sl-svg" viewBox="0 0 740 320" role="img" aria-label="Switch-based logic gate circuit with animated current flow"></svg>
            <p id="slCaption" class="sl-caption"></p>
            <div id="slSwitches" class="sl-switches"></div>
            <div class="sl-scrub">
              <input type="range" id="slRow" min="0" max="3" step="1" value="0" aria-label="Truth table row">
              <output id="slRowLbl"></output>
            </div>
          </div>
          <div class="box sl-wavebox">
            <div class="sl-head">Timing diagram (all truth-table rows)</div>
            <canvas id="slWave"></canvas>
          </div>
        </div>

        <div class="sl-side">
          <div class="box">
            <div class="sl-head">Readout</div>
            <div id="slMetrics" class="sl-metrics"></div>
            <div id="slCheck" class="sl-chk"></div>
          </div>
          <div class="box">
            <div class="sl-head">Truth table <span>(click a row)</span></div>
            <table id="slTable" class="sl-table"></table>
          </div>
          <div class="box">
            <div class="sl-head">Circuit values</div>
            <label class="sl-lbl">Battery voltage <output id="slVVal"></output></label>
            <input type="range" id="slV" min="3" max="15" step="0.5" value="${sim.V}">
            <label class="sl-lbl">Series resistor <output id="slRVal"></output></label>
            <input type="range" id="slR" min="50" max="1000" step="10" value="${sim.R}">
            <label class="sl-lbl">LED colour <output id="slVfVal"></output></label>
            <select id="slLed" class="sl-select">${Object.values(LED_TYPES).map(t =>
              `<option value="${t.hex}" ${t.hex === sim.led ? "selected" : ""}>${t.name} (Vf = ${t.vf} V)</option>`).join("")}</select>
          </div>
        </div>
      </div>`;
  }

  function mount() {
    if (!el("slSchematic")) return;
    el("slMode").onchange = e => { sim.mode = e.target.value; sim.bits = [0, 0, 0]; update(); };
    el("slFlowBtn").onclick = () => { sim.flow = sim.flow === "conv" ? "elec" : "conv"; update(); };
    el("slPlay").onclick = () => { setPlaying(!sim.playing); update(); };
    el("slRow").oninput = e => { sim.bits = [...rowsFor(MODES[sim.mode])[+e.target.value].inp]; update(); };
    el("slV").oninput = e => { sim.V = +e.target.value; update(); };
    el("slR").oninput = e => { sim.R = +e.target.value; update(); };
    el("slLed").onchange = e => { sim.led = e.target.value; update(); };
    update();
    if (!rafId) rafId = requestAnimationFrame(animate);
  }

  function snapshot() {
    const m = MODES[sim.mode];
    const r = solve(sim.mode, sim.bits, sim.V, vf());
    return { gate: m.name, expr: m.expr, wiring: m.cap,
             inputs: m.labels.map((l, i) => `${l}=${sim.bits[i]}`).join(", "),
             output: r.lit ? 1 : 0, lampBypassed: r.bypassed,
             battery_V: sim.V, resistor_ohm: sim.R, led: ledType(sim.led).name, led_Vf: vf(),
             flowView: sim.flow === "conv" ? "conventional current" : "electron flow" };
  }

  window.addEventListener("resize", () => {
    if (el("slWave")) drawWave(MODES[sim.mode], currentIndex(rowsFor(MODES[sim.mode])));
  });

  window.SwitchLogic = { html, mount, snapshot, MODES, rowsFor, solve };
})();