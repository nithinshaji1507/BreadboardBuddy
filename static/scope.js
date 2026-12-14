/* scope.js - oscilloscope view: draws the settled waveform computed by engine.js. */
 
const SCOPE_STYLE = {
  bgTop: "#140f2b",
  bgBottom: "#0c0819",
  minorGrid: "rgba(167,139,250,0.08)",
  majorGrid: "rgba(167,139,250,0.22)",
  axis: "rgba(221,214,254,0.55)",
  label: "#a7a0cc",
  vin: "#a78bfa",
  vout: "#34d399",
  ref: "#f87171",
};
 
/* Pick a 1-2-5 division size so the vertical axis has about five divisions per half. */
function scopeNiceStep(range) {
  const raw = range / 5;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / mag;
  const nice = f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10;
  return nice * mag;
}
 
// time/div choices (ms). The screen is 10 divisions wide, like a bench oscilloscope.
const SCOPE_TIMEBASES = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20];
// Until the student picks a time/div, choose one that shows about 2 to 2.5 cycles of the input.
function autoTimeDiv() {
  const f = (state.simResult && state.simResult.freq) || 1000;
  const want = (2.5 * 1000 / f) / 10;   // ms per division for 2.5 cycles across 10 divisions
  const fit = SCOPE_TIMEBASES.filter(t => t <= want + 1e-9);
  return fit.length ? fit[fit.length - 1] : SCOPE_TIMEBASES[0];
}
function scopeTimeDiv() {
  if (!state.timeDivManual || !SCOPE_TIMEBASES.includes(state.timeDiv)) state.timeDiv = autoTimeDiv();
  return state.timeDiv;
}
function setTimeDiv(v) {
  if (v === "auto") { state.timeDivManual = false; } else { state.timeDiv = +v; state.timeDivManual = true; }
  renderScope();
}
 
// adds the time/div selector to the scope header the first time the scope is drawn
function ensureTimebaseControl() {
  if ($("scopeTimebase")) return;
  const head = document.querySelector(".scope-head");
  if (!head) return;
  const wrap = document.createElement("label");
  wrap.className = "scope-tb";
  wrap.innerHTML = `Time/div <select id="scopeTimebase" onchange="setTimeDiv(this.value)"></select>`;
  head.appendChild(wrap);
}
 
function scopeFormatMs(ms) {
  return (Math.round(ms * 100) / 100) + " ms";
}
 
function scopeFormatVolts(v) {
  const r = Math.round(v * 100) / 100;
  return (r > 0 ? "+" : "") + (Object.is(r, -0) ? 0 : r) + " V";
}
 
function renderScope() {
  const cv = $("scopeCanvas");
  if (!cv) return;
 
  const cssW = cv.clientWidth || 640;
  const cssH = 250;
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(cssW * dpr);
  cv.height = Math.round(cssH * dpr);
  cv.style.height = cssH + "px";
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
 
  const W = cssW, H = cssH;
  const padL = 58, padR = 18, padT = 22, padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
 
  // background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, SCOPE_STYLE.bgTop);
  bg.addColorStop(1, SCOPE_STYLE.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
 
  ensureTimebaseControl();
  const tbSel = $("scopeTimebase");
  if (tbSel) {
    const cur = scopeTimeDiv();
    tbSel.innerHTML = `<option value="auto" ${state.timeDivManual ? "" : "selected"}>Auto (${cur} ms)</option>`
      + SCOPE_TIMEBASES.map(t => `<option value="${t}" ${state.timeDivManual && t === cur ? "selected" : ""}>${t} ms</option>`).join("");
  }
  const sim = state.simResult;
  const { comps } = activeBoard();
  const ac = comps.find(c => c.type === "ac_v");
  const probe = comps.find(c => c.type === "probe");
 
  if (!sim || sim.faults.length) {
    drawScopeMessage(ctx, W, H, sim && sim.faults.length ? "Fix the circuit fault to see the waveform" : "Waiting for circuit…");
    $("scopeReadout").textContent = "";
    return;
  }
 
  if (!ac || !sim.wave) {
    drawDcScope(ctx, W, H, padL, padR, padT, padB, sim, probe);
    return;
  }
 
  const vp = sim.vp;
  const wave = sim.wave;
  const N = wave.vout.length;
  let peak = Math.abs(vp);
  wave.vout.forEach(v => { peak = Math.max(peak, Math.abs(v)); });
  const step = scopeNiceStep(2 * peak * 1.15);
  const span = Math.ceil((peak * 1.15) / step) * step;   // symmetric axis: -span .. +span
 
  // real time axis: 10 divisions of time/div, so a higher frequency shows more cycles
  const timeDiv = scopeTimeDiv();
  const windowMs = timeDiv * 10;
  const freq = sim.freq;
  const periodMs = 1000 / freq;
  const cycles = windowMs / periodMs;
  const X = frac => padL + frac * plotW;                  // frac 0..1 across the time window
  const Y = v => padT + plotH / 2 - (v / span) * (plotH / 2);
 
  // minor and major graticule
  ctx.lineWidth = 1;
  for (let v = -span; v <= span + 1e-9; v += step / 2) {
    const major = Math.abs(v / step - Math.round(v / step)) < 1e-6;
    ctx.strokeStyle = major ? SCOPE_STYLE.majorGrid : SCOPE_STYLE.minorGrid;
    ctx.beginPath();
    ctx.moveTo(padL, Y(v) + 0.5);
    ctx.lineTo(padL + plotW, Y(v) + 0.5);
    ctx.stroke();
  }
  for (let i = 0; i <= 10; i++) {
    const x = Math.round(X(i / 10)) + 0.5;
    ctx.strokeStyle = i % 5 === 0 ? SCOPE_STYLE.majorGrid : SCOPE_STYLE.minorGrid;
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
  }
 
  // axes
  ctx.strokeStyle = SCOPE_STYLE.axis;
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + plotH); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(padL + plotW, Y(0)); ctx.stroke();
 
  // labels
  ctx.font = "600 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillStyle = SCOPE_STYLE.label;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let v = -span; v <= span + 1e-9; v += step) {
    ctx.fillText(scopeFormatVolts(v), padL - 7, Y(v));
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let i = 0; i <= 10; i += 2) {
    ctx.fillText(scopeFormatMs(i * timeDiv), X(i / 10), padT + plotH + 8);
  }
 
  // reference lines at +Vmax and -Vmax (dashed, as on the lecture slides)
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = SCOPE_STYLE.ref;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 1.1;
  [vp, -vp].forEach(lvl => {
    ctx.beginPath(); ctx.moveTo(padL, Y(lvl)); ctx.lineTo(padL + plotW, Y(lvl)); ctx.stroke();
  });
  ctx.restore();
  ctx.fillStyle = SCOPE_STYLE.ref;
  ctx.textAlign = "left";
  ctx.fillText("+Vmax", padL + plotW - 44, Y(vp) - 9);
  ctx.fillText("-Vmax", padL + plotW - 44, Y(-vp) + 9);
 
  // traces: the settled cycle repeated across the time window
  const M = Math.min(20000, Math.max(Math.round(plotW * 2), Math.round(cycles * 96)));
  const sampleAt = (samples, frac) => {
    const ph = (frac * cycles) % 1;               // position inside one period, 0..1
    const fi = ph * N, i0 = Math.floor(fi) % N, i1 = (i0 + 1) % N, t = fi - Math.floor(fi);
    return samples[i0] + (samples[i1] - samples[i0]) * t;
  };
  const traceTo = (samples, color, width, dash, glow) => {
    const pts = [];
    for (let j = 0; j <= M; j++) pts.push([X(j / M), Y(sampleAt(samples, j / M))]);
    const path = () => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    };
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.setLineDash(dash || []);
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    path();
    ctx.stroke();
    ctx.restore();
  };
 
  traceTo(wave.vin, SCOPE_STYLE.vin, 1.5, [6, 4], false);
  traceTo(wave.vout, SCOPE_STYLE.vout, 2.6, [], true);

  // Vo max / Vo min marked with dotted green lines, so the clipping or clamping level can be read
  // straight off the screen (e.g. a clipper flat at +2.7 V, a clamper sitting between −0.7 V and +9.3 V).
  let vmax = -Infinity, vmin = Infinity;
  wave.vout.forEach(v => { vmax = Math.max(vmax, v); vmin = Math.min(vmin, v); });
  if (vmax - vmin > 0.05) {
    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = SCOPE_STYLE.vout;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1.2;
    [vmax, vmin].forEach(lvl => { ctx.beginPath(); ctx.moveTo(padL, Y(lvl)); ctx.lineTo(padL + plotW, Y(lvl)); ctx.stroke(); });
    ctx.restore();
    ctx.font = "700 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
    ctx.textAlign = "left";
    const tag = (txt, y) => {
      const w = ctx.measureText(txt).width + 10;
      ctx.fillStyle = "rgba(12,8,25,0.85)";
      ctx.fillRect(padL + 6, y - 8, w, 16);
      ctx.fillStyle = SCOPE_STYLE.vout;
      ctx.textBaseline = "middle";
      ctx.fillText(txt, padL + 11, y);
    };
    // keep the two tags apart when the levels are close, and inside the plot
    let yTop = Y(vmax) - 10, yBot = Y(vmin) + 10;
    yTop = Math.max(padT + 9, Math.min(padT + plotH - 9, yTop));
    yBot = Math.max(padT + 9, Math.min(padT + plotH - 9, yBot));
    if (yBot - yTop < 18) yBot = yTop + 18;
    tag(`Vo max ${scopeFormatVolts(vmax)}`, yTop);
    tag(`Vo min ${scopeFormatVolts(vmin)}`, yBot);
  }
 
  // legend
  ctx.font = "700 12px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  drawLegendItem(ctx, padL + 8, 11, SCOPE_STYLE.vin, sim.viLabel || "Vi (input)", true);
  drawLegendItem(ctx, padL + 118, 11, SCOPE_STYLE.vout, "Vo (output)", false);
 
  // readout
  $("scopeReadout").textContent =
    `f = ${freq} Hz  |  T = ${scopeFormatMs(periodMs)}  |  Vo: max ${scopeFormatVolts(vmax)}, min ${scopeFormatVolts(vmin)}  |  ${sim.viLabel ? "Vs" : "Vi"} ±${vp.toFixed(1)} V`;
  if (cycles > plotW / 6) {
    ctx.fillStyle = "#fbbf24"; ctx.textAlign = "right"; ctx.textBaseline = "top";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.fillText(`${Math.round(cycles)} cycles on screen: choose a smaller time/div`, padL + plotW - 6, padT + 4);
  }
}
 
function drawLegendItem(ctx, x, y, color, label, dashed) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.setLineDash(dashed ? [5, 3] : []);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 22, y); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#ede9ff";
  ctx.fillText(label, x + 30, y);
}
 
function drawScopeMessage(ctx, W, H, text) {
  ctx.fillStyle = "#a7a0cc";
  ctx.font = "600 13px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, W / 2, H / 2);
}
 
/* No AC source on the board: show the steady DC levels. Vin (the supply) is drawn dashed and Vo solid,
   on a labelled scale, so regulation is easy to see. With a zener in the circuit, I, Iz and IL are shown too. */
function drawDcScope(ctx, W, H, padL, padR, padT, padB, sim, probe) {
  const plotH = H - padT - padB, plotW = W - padL - padR;
  const vAt = i => (i >= 0 ? sim.V[i] : 0);
  const v = probe && sim.nl.outNode >= 0 ? vAt(sim.nl.outNode) : 0;
  const { comps } = activeBoard();
  const src = comps.find(c => c.type === "dc_v");
  const vin = src ? Number(src.props.v) || 0 : null;
  const top = Math.max(Math.abs(v), Math.abs(vin || 0), 1);
  const step = scopeNiceStep(top * 1.25);
  const span = Math.max(step * 2, Math.ceil((top * 1.15) / step) * step);
  const lo = v >= 0 && (vin === null || vin >= 0) ? 0 : -span;   // all levels positive: show 0 V and up only
  const Y = val => padT + plotH - ((val - lo) / (span - lo)) * plotH;

  // graticule and voltage labels
  ctx.lineWidth = 1;
  ctx.font = "600 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  for (let g = lo; g <= span + 1e-9; g += step) {
    ctx.strokeStyle = Math.abs(g) < 1e-9 ? SCOPE_STYLE.axis : SCOPE_STYLE.majorGrid;
    ctx.beginPath(); ctx.moveTo(padL, Y(g) + 0.5); ctx.lineTo(padL + plotW, Y(g) + 0.5); ctx.stroke();
    ctx.fillStyle = SCOPE_STYLE.label;
    ctx.fillText(scopeFormatVolts(g), padL - 7, Y(g));
  }
  ctx.strokeStyle = SCOPE_STYLE.axis;
  ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + plotH); ctx.stroke();

  const level = (val, color, dashed, label) => {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = dashed ? 1.8 : 2.6;
    if (dashed) ctx.setLineDash([7, 5]); else { ctx.shadowColor = color; ctx.shadowBlur = 10; }
    ctx.beginPath(); ctx.moveTo(padL, Y(val)); ctx.lineTo(padL + plotW, Y(val)); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = color; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
    ctx.fillText(label, padL + plotW - 6, Y(val) - 4);
  };
  if (src) level(vin, SCOPE_STYLE.vin, true, `Vin ${scopeFormatVolts(vin)}`);
  if (probe) level(v, SCOPE_STYLE.vout, false, `Vo ${scopeFormatVolts(v)}`);
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  if (src) drawLegendItem(ctx, padL + 8, 11, SCOPE_STYLE.vin, "Vin (supply)", true);
  if (probe) drawLegendItem(ctx, padL + 150, 11, SCOPE_STYLE.vout, "Vo (output)", false);

  // zener circuits: supply current I, zener current Iz and load current IL = I − Iz
  let extra = "";
  const zEl = sim.nl.elements.filter(e => e.type === "zener");
  const sEl = src && sim.nl.elements.find(e => e.id === src.id);
  if (zEl.length === 1 && sEl) {
    const z = zEl[0], vz = Number(z.props.vz) || 5.1;
    const vr = vAt(z.n.k) - vAt(z.n.a);
    const iz = vr >= vz ? (vr - vz) / ENGINE.RON_DIODE : 0;
    const i = ENGINE.GS * (vin - (vAt(sEl.n.p) - vAt(sEl.n.n)));
    const mA = x => (x * 1000).toFixed(1) + " mA";
    extra = `  |  I = ${mA(i)}, Iz = ${mA(iz)}, IL = ${mA(i - iz)}${iz <= 0 ? " (zener OFF: not regulating)" : ""}`;
  }
  $("scopeReadout").textContent = probe
    ? `DC: ${src ? `Vin = ${scopeFormatVolts(vin)}, ` : ""}Vo = ${scopeFormatVolts(v)}${extra}`
    : "Press [P] to place a Vo probe and measure the voltage";
}

 