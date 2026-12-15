/* schematic.js - textbook circuit diagrams for every reference circuit.
   Each diagram is drawn from the same component ids and values as the breadboard preset,
   so changing a value in the inspector or flipping a switch updates the diagram too.
   Exposes window.Schematic:
     has(variantId)  -> true if a diagram exists for that preset
     refresh()       -> redraw into #schematicView (called from renderBoard)
*/
(function () {
  "use strict";
 
  /* ---------- live component values ---------- */
  let COMPS = [];
  const comp = id => COMPS.find(c => c.id === id) || { props: {} };
  const prop = (id, k, d) => { const v = comp(id).props[k]; return v === undefined ? d : v; };
 
  function fmtR(r) {
    if (r >= 1e6) return +(r / 1e6).toFixed(2) + " MΩ";
    if (r >= 1e3) return +(r / 1e3).toFixed(2) + " kΩ";
    return r + " Ω";
  }
  const fmtC = c => c + " µF";
  const fmtL = l => l + " mH";
  const fmtV = v => v + " V";
 
  /* ---------- drawing primitives ----------
     Every two-terminal part is drawn between two points p and q, with straight leads
     filling the space around the symbol. Axis-aligned parts only. */
  function D() { this.g = []; }
  const P = D.prototype;
 
  P.wire = function (...pts) {
    this.g.push(`<polyline class="sc-w" points="${pts.map(p => p.join(",")).join(" ")}"/>`);
  };
  P.dot = function (p) { this.g.push(`<circle class="sc-dot" cx="${p[0]}" cy="${p[1]}" r="3.6"/>`); };
  P.text = function (x, y, t, cls = "", anchor = "middle") {
    this.g.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}">${t}</text>`);
  };
 
  function geom(p, q) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    const n = [-u[1], u[0]];
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const at = (s, t = 0) => [m[0] + u[0] * s + n[0] * t, m[1] + u[1] * s + n[1] * t];
    return { u, n, m, at, vertical: Math.abs(u[1]) > 0.5 };
  }
  const f = p => p[0].toFixed(1) + "," + p[1].toFixed(1);
 
  P.leads = function (p, q, h) {
    const G = geom(p, q);
    this.wire(p, G.at(-h));
    this.wire(G.at(h), q);
    return G;
  };
  // label beside a part: above horizontal parts, right of vertical parts (side = -1 flips)
  P.tag = function (G, lines, side = 1, off = 20) {
    lines = lines.filter(Boolean);
    lines.forEach((t, i) => {
      const cls = i ? "sc-sub" : "sc-lbl";
      if (G.vertical) this.text(G.m[0] + off * side, G.m[1] - 2 + i * 14, t, cls, side > 0 ? "start" : "end");
      else if (side > 0) this.text(G.m[0], G.m[1] - off - (lines.length - 1 - i) * 14, t, cls);
      else this.text(G.m[0], G.m[1] + off + 8 + i * 14, t, cls);
    });
  };
 
  P.res = function (p, q, lines, side) {
    const G = this.leads(p, q, 22);
    const pts = [G.at(-22)];
    for (let i = 0; i < 6; i++) pts.push(G.at(-22 + (i + 0.5) * (44 / 6), i % 2 ? -7 : 7));
    pts.push(G.at(22));
    this.g.push(`<polyline class="sc-part" points="${pts.map(f).join(" ")}"/>`);
    this.tag(G, lines, side);
  };
  P.cap = function (p, q, lines, side) {
    const G = this.leads(p, q, 5);
    [-5, 5].forEach(s => this.g.push(`<line class="sc-part" x1="${G.at(s, -14)[0]}" y1="${G.at(s, -14)[1]}" x2="${G.at(s, 14)[0]}" y2="${G.at(s, 14)[1]}"/>`));
    this.tag(G, lines, side);
  };
  // inductor: four half-circle humps between p and q
  P.ind = function (p, q, lines, side) {
    const G = this.leads(p, q, 22);
    let path = `M${f(G.at(-22))}`;
    for (let i = 1; i <= 4; i++) path += ` A5.5,5.5 0 0 1 ${f(G.at(-22 + i * 11))}`;
    this.g.push(`<path class="sc-part" d="${path}"/>`);
    this.tag(G, lines, side);
  };
  // anode at a, cathode at k
  P.diode = function (a, k, lines, side, led) {
    const G = this.leads(a, k, 11);
    const tint = led ? ` style="fill:${led};stroke:var(--fg);stroke-width:1.4"` : "";
    this.g.push(`<polygon class="sc-fill" points="${[G.at(-11, -10), G.at(-11, 10), G.at(11, 0)].map(f).join(" ")}"${tint}/>`);
    this.g.push(`<line class="sc-part" x1="${G.at(11, -10)[0]}" y1="${G.at(11, -10)[1]}" x2="${G.at(11, 10)[0]}" y2="${G.at(11, 10)[1]}"/>`);
    if (led) {
      [-2, 6].forEach(s => {
        const a0 = G.at(s, -14), a1 = G.at(s + 8, -26);
        this.g.push(`<line class="sc-part thin" x1="${a0[0]}" y1="${a0[1]}" x2="${a1[0]}" y2="${a1[1]}"/>`
          + `<polygon class="sc-fill" points="${[a1, G.at(s + 3, -24), G.at(s + 7, -20)].map(f).join(" ")}"/>`);
      });
    }
    this.tag(G, lines, side, led ? 34 : 20);
  };
  // + terminal at p, - terminal at q
  P.bat = function (p, q, lines, side) {
    const G = this.leads(p, q, 5);
    this.g.push(`<line class="sc-part thick" x1="${G.at(-5, -15)[0]}" y1="${G.at(-5, -15)[1]}" x2="${G.at(-5, 15)[0]}" y2="${G.at(-5, 15)[1]}"/>`);
    this.g.push(`<line class="sc-part" x1="${G.at(5, -8)[0]}" y1="${G.at(5, -8)[1]}" x2="${G.at(5, 8)[0]}" y2="${G.at(5, 8)[1]}"/>`);
    const s = side || 1;
    // + and - marks sit on the side away from the label, whichever way the battery points
    const pl = G.at(-13), mi = G.at(13);
    if (G.vertical) { pl[0] = mi[0] = G.m[0] - 20 * s; }
    else { pl[1] = mi[1] = G.m[1] + 22 * s; }
    this.text(pl[0], pl[1] + 4, "+", "sc-pm");
    this.text(mi[0], mi[1] + 4, "−", "sc-pm");
    this.tag(G, lines, side, 24);
  };
  P.ac = function (top, bot, lines) {
    const G = this.leads(top, bot, 18);
    const [cx, cy] = G.m;
    this.g.push(`<circle class="sc-part" cx="${cx}" cy="${cy}" r="18"/>`
      + `<path class="sc-part" d="M${cx - 10},${cy} q5,-10 10,0 t10,0"/>`);
    this.text(cx - 26, cy - 2, lines[0], "sc-lbl", "end");
    if (lines[1]) this.text(cx - 26, cy + 12, lines[1], "sc-sub", "end");
    this.text(cx + 14, cy - 22, "+", "sc-pm");
  };
  P.sw = function (p, q, closed, lines, id, side) {
    const G = this.leads(p, q, 22);
    const a = G.at(-22), b = G.at(22);
    const tip = closed ? b : G.at(14, 16 * (side || 1));   // open lever swings away from the label
    const click = id ? ` data-sw="${id}" style="cursor:pointer"` : "";
    this.g.push(`<g class="sc-swg"${click}><rect x="${Math.min(a[0], b[0]) - 10}" y="${Math.min(a[1], b[1]) - 22}" width="${Math.abs(b[0] - a[0]) + 20}" height="${Math.abs(b[1] - a[1]) + 44}" fill="transparent"/>`
      + `<line class="sc-lever ${closed ? "on" : ""}" x1="${a[0]}" y1="${a[1]}" x2="${tip[0]}" y2="${tip[1]}"/>`
      + `<circle class="sc-term" cx="${a[0]}" cy="${a[1]}" r="3.4"/><circle class="sc-term" cx="${b[0]}" cy="${b[1]}" r="3.4"/></g>`);
    this.tag(G, [lines[0], (lines[1] || "") + (closed ? "closed" : "open")], side, 24);
  };
  P.gnd = function (p) {
    const [x, y] = p;
    this.wire(p, [x, y + 10]);
    this.g.push(`<line class="sc-part" x1="${x - 13}" y1="${y + 10}" x2="${x + 13}" y2="${y + 10}"/>`
      + `<line class="sc-part" x1="${x - 8}" y1="${y + 15}" x2="${x + 8}" y2="${y + 15}"/>`
      + `<line class="sc-part" x1="${x - 3}" y1="${y + 20}" x2="${x + 3}" y2="${y + 20}"/>`);
  };
  P.term = function (p) { this.g.push(`<circle class="sc-term" cx="${p[0]}" cy="${p[1]}" r="4"/>`); };
  // output port: + terminal at top, - terminal at bottom, label between
  P.outPort = function (x, yTop, yBot, label = "Vo") {
    this.term([x, yTop]); this.term([x, yBot]);
    this.text(x + 12, yTop + 4, "+", "sc-pm", "start");
    this.text(x + 12, yBot + 4, "−", "sc-pm", "start");
    this.g.push(`<line class="sc-arrow" x1="${x}" y1="${yTop + 14}" x2="${x}" y2="${yBot - 14}" marker-end="url(#scArrow)"/>`);
    this.text(x + 10, (yTop + yBot) / 2 + 5, label, "sc-out", "start");
  };
  // NPN transistor: centre c; returns base, collector, emitter pin points
  P.npn = function (c, label) {
    const [x, y] = c;
    const B = [x - 34, y], C = [x + 14, y - 34], E = [x + 14, y + 34];
    this.g.push(`<circle class="sc-part" cx="${x}" cy="${y}" r="22"/>`
      + `<line class="sc-part thick" x1="${x - 8}" y1="${y - 13}" x2="${x - 8}" y2="${y + 13}"/>`
      + `<line class="sc-part" x1="${B[0]}" y1="${y}" x2="${x - 8}" y2="${y}"/>`
      + `<polyline class="sc-part" points="${x - 8},${y - 6} ${x + 14},${y - 20} ${C[0]},${C[1]}"/>`
      + `<polyline class="sc-part" points="${x - 8},${y + 6} ${x + 14},${y + 20} ${E[0]},${E[1]}"/>`
      + `<polygon class="sc-fill" points="${x + 14},${y + 20} ${x + 3},${y + 18} ${x + 9},${y + 10}"/>`);
    this.text(x + 28, y + 4, label, "sc-lbl", "start");
    this.text(B[0] + 8, y - 6, "B", "sc-pin");
    this.text(C[0] + 10, C[1] + 12, "C", "sc-pin", "start");
    this.text(E[0] + 10, E[1] - 4, "E", "sc-pin", "start");
    return { B, C, E };
  };
  // logic gate with left-centre at (x, y); returns input and output pins
  P.gate = function (type, x, y, pins) {
    const bub = /^(nand|nor|not)$/.test(type);
    const body = {
      and: `M${x},${y - 24} H${x + 32} A24,24 0 0 1 ${x + 32},${y + 24} H${x} Z`,
      nand: `M${x},${y - 24} H${x + 32} A24,24 0 0 1 ${x + 32},${y + 24} H${x} Z`,
      or: `M${x},${y - 24} Q${x + 14},${y} ${x},${y + 24} Q${x + 40},${y + 24} ${x + 58},${y} Q${x + 40},${y - 24} ${x},${y - 24} Z`,
      nor: `M${x},${y - 24} Q${x + 14},${y} ${x},${y + 24} Q${x + 40},${y + 24} ${x + 58},${y} Q${x + 40},${y - 24} ${x},${y - 24} Z`,
      xor: `M${x + 6},${y - 24} Q${x + 20},${y} ${x + 6},${y + 24} Q${x + 44},${y + 24} ${x + 62},${y} Q${x + 44},${y - 24} ${x + 6},${y - 24} Z M${x - 2},${y - 24} Q${x + 12},${y} ${x - 2},${y + 24}`,
      not: `M${x},${y - 22} L${x + 44},${y} L${x},${y + 22} Z`,
    }[type];
    const w = { and: 56, nand: 56, or: 58, nor: 58, xor: 62, not: 44 }[type];
    this.g.push(`<path class="sc-gate" d="${body}"/>`);
    let ox = x + w;
    if (bub) { this.g.push(`<circle class="sc-gate" cx="${ox + 5}" cy="${y}" r="5"/>`); ox += 10; }
    const ins = type === "not" ? [[x, y]] : [[x, y - 12], [x, y + 12]];
    const inX = type === "or" || type === "nor" ? x + 6 : type === "xor" ? x + 10 : x;
    ins.forEach(p => { if (inX !== x) this.wire(p, [inX, p[1]]); });
    if (pins) {
      ins.forEach((p, i) => this.text(p[0] - 4, p[1] - 4, pins[i], "sc-pin", "end"));
      this.text(ox + 4, y - 6, pins[ins.length], "sc-pin", "start");
    }
    return { ins, out: [ox, y] };
  };
  P.box = function (x, y, w, h, title, sub) {
    this.g.push(`<rect class="sc-box" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>`);
    this.text(x + w / 2, y + h / 2 + (sub ? -2 : 5), title, "sc-lbl");
    if (sub) this.text(x + w / 2, y + h / 2 + 13, sub, "sc-sub");
  };
  P.svg = function (title, note, h = 330) {
    return `<svg class="sc-svg" viewBox="0 0 640 ${h}" role="img" aria-label="${title} circuit diagram">
      <defs><marker id="scArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" class="sc-fill"/></marker></defs>
      <text x="20" y="26" class="sc-title">${title}</text>
      ${note ? `<text x="20" y="${h - 14}" class="sc-note">${note}</text>` : ""}
      ${this.g.join("\n")}
    </svg>`;
  };
 
  /* ---------- two-port ladder layout ----------
     Source on the left, a top rail of series parts and shunt branches, a ground rail,
     and the Vo output port on the right. Used by clippers, clampers, multipliers,
     filters and the voltage divider. */
  const TOPY = 74, BOTY = 262;
 
  function ladder(d, src, seq, noOut) {
    const sx = 95, outX = 585, x0 = 150, x1 = 545;
    if (src.kind === "ac") d.ac([sx, TOPY], [sx, BOTY], src.lines);
    else d.bat([sx, TOPY], [sx, BOTY], src.lines, -1);
    d.gnd([sx, BOTY]);
    d.wire([sx, TOPY], [x0, TOPY]);
    const step = (x1 - x0) / seq.length;
    seq.forEach((e, i) => {
      const a = x0 + i * step, b = a + step;
      if (e.series) {
        const p = [a, TOPY], q = [b, TOPY];
        drawPart(d, e.series, p, q);
      } else {
        d.wire([a, TOPY], [b, TOPY]);
        const n = e.branches.length, gap = 74;
        e.branches.forEach((items, j) => {
          const bx = (a + b) / 2 + (j - (n - 1) / 2) * gap;
          d.dot([bx, TOPY]); d.dot([bx, BOTY]);
          const slot = (BOTY - TOPY) / items.length;
          items.forEach((it, k) => drawPart(d, it, [bx, TOPY + k * slot], [bx, TOPY + (k + 1) * slot]));
        });
      }
    });
    if (noOut) { d.wire([sx, BOTY], [x1, BOTY]); return; }
    d.wire([x1, TOPY], [outX, TOPY]);
    d.wire([sx, BOTY], [outX, BOTY]);
    d.outPort(outX, TOPY, BOTY);
  }
 
  // part spec: { k: "res"|"cap"|"diode"|"bat", id, flip }
  // diode: p->q is anode->cathode unless flip. bat: p is + unless flip.
  function drawPart(d, s, p, q) {
    const [a, b] = s.flip ? [q, p] : [p, q];
    const side = s.side || 1;
    if (s.k === "res") d.res(p, q, [s.name || "R", fmtR(prop(s.id, "r", 1000))], side);
    else if (s.k === "cap") d.cap(p, q, [s.name || "C", fmtC(prop(s.id, "c", 10))], side);
    else if (s.k === "ind") d.ind(p, q, [s.name || "L", fmtL(prop(s.id, "l", 1))], side);
    else if (s.k === "diode") d.diode(a, b, [s.name || "D"], side);
    else if (s.k === "bat") d.bat(a, b, [s.name || "VB", fmtV(prop(s.id, "v", 2))], side);
    else if (s.k === "zener") d.diode(a, b, [s.name || "Z", "Vz " + fmtV(prop(s.id, "vz", 5.1))], side);
    else if (s.k === "led") led(d, a, b, s.id, s.name || "LED", side);
    else if (s.k === "sw") d.sw(p, q, !!prop(s.id, "closed", false), [s.name || "S", ""], s.id, side);
  }
 
  // LED drawn in its colour with its forward voltage from LED_TYPES
  function led(d, a, k, id, name = "LED", side = 1) {
    const t = ledType(prop(id, "color", "#ef4444"));
    d.diode(a, k, [name, `${t.name}, Vf ${t.vf} V`], side, t.hex);
  }
 
  const AC = id => ({ kind: "ac", lines: ["Vi", prop(id, "vp", 5) + " V peak"] });
  const DC = (id, name = "V") => ({ kind: "dc", lines: [name, fmtV(prop(id, "v", 5))] });
 
  /* ---------- diagram catalogue ----------
     Each entry mirrors the preset with the same id in circuit-data.js. */
  const R = (id = "rl", name = "R") => ({ k: "res", id, name });
  const Dd = (flip, name = "D") => ({ k: "diode", id: "d1", flip, name });
 
  function series(neg, bias) {
    // series clipper: diode in the top rail, R (+ optional VB) across the output
    // positive clipper: cathode faces the source; negative clipper: anode faces the source
    const br = bias ? [R(), { k: "bat", id: "vb", flip: bias === "n" }] : [R()];
    return { src: AC("vi"), seq: [{ series: Dd(!neg) }, { branches: [br] }],
             note: bias ? "Vo is taken across R and VB together." : "Vo is taken across the load resistor R." };
  }
  function shunt(neg, bias) {
    // shunt clipper: R in the top rail, diode (+ optional VB) across the output
    // positive clipper: anode at the output node; negative clipper: cathode at the output node
    const dio = { k: "diode", id: "d1", flip: neg, name: "D" };
    const br = bias ? [dio, { k: "bat", id: "vb", flip: bias === "n" }] : [dio];
    return { src: AC("vi"), seq: [{ series: R() }, { branches: [br] }],
             note: bias ? "The output is limited at a level set by VB and the 0.7 V diode drop."
                        : "The diode conducts on one half-cycle and holds Vo near 0.7 V." };
  }
  function clamp(neg, bias) {
    // clamper: C in the top rail, diode (+ optional VB) and load RL across the output
    // positive clamper: cathode at the output node; negative clamper: anode at the output node
    const dio = { k: "diode", id: "d1", flip: !neg, name: "D" };
    const br = bias ? [dio, { k: "bat", id: "vb", flip: bias === "n" }] : [dio];
    return { src: AC("vi"), seq: [{ series: { k: "cap", id: "c1", name: "C" } }, { branches: [br, [R("rl", "RL")]] }],
             note: neg ? "Output is shifted down: it swings between about 0 and −2Vm (plus VB if biased)."
                       : "Output is shifted up: it swings between about 0 and +2Vm (plus VB if biased)." };
  }
 
  const LADDERS = {
    ohms_law: { src: { kind: "dc", get lines() { return ["V", fmtV(prop("v1", "v", 10))]; } }, seq: [{ series: R("r1", "R1") }, { branches: [[R("r2", "R2")]] }],
                note: "Vo = V × R2 / (R1 + R2)." },
    clip_ser_pos: series(false), clip_ser_neg: series(true),
    clip_ser_pos_pbias: series(false, "p"), clip_ser_pos_nbias: series(false, "n"),
    clip_ser_neg_pbias: series(true, "p"), clip_ser_neg_nbias: series(true, "n"),
    zener_reg: { src: { kind: "dc", get lines() { return ["Vin", fmtV(prop("v1", "v", 12))]; } }, seq: [{ series: R("rs", "RS") }, { branches: [[{ k: "zener", id: "z1", flip: true, name: "Z" }], [R("rl", "RL")]] }],
                 note: "The reverse-biased zener holds Vo at Vz. IR = (Vin − Vz)/RS, IL = Vz/RL, IZ = IR − IL." },
    zener_clip: { src: AC("vi"), seq: [{ series: R() }, { branches: [[{ k: "zener", id: "z1", flip: true, name: "Z" }]] }],
                  note: "Positive half: the zener breaks down and holds Vo at +Vz. Negative half: it conducts forward and holds Vo at −0.7 V." },
    zener_b2b: { src: AC("vi"), seq: [{ series: R() }, { branches: [[{ k: "zener", id: "z1", flip: true, name: "Z1" }, { k: "zener", id: "z2", name: "Z2" }]] }],
                 note: "Back-to-back zeners: one breaks down while the other conducts forward, so Vo is clipped at ±(Vz + 0.7 V) on both halves." },
    clip_shunt_pos: shunt(false), clip_shunt_neg: shunt(true),
    clip_shunt_pos_pbias: shunt(false, "p"), clip_shunt_pos_nbias: shunt(false, "n"),
    clip_shunt_neg_pbias: shunt(true, "p"), clip_shunt_neg_nbias: shunt(true, "n"),
    clip_dual: { src: AC("vi"), seq: [{ series: R() }, { branches: [
                   [{ k: "diode", id: "d1", name: "D1" }, { k: "bat", id: "vb1", name: "VB1" }],
                   [{ k: "diode", id: "d2", flip: true, name: "D2" }, { k: "bat", id: "vb2", flip: true, name: "VB2" }]] }],
                 note: "D1 clips the top at +(VB1 + 0.7 V); D2 clips the bottom at −(VB2 + 0.7 V)." },
    clamp_pos: clamp(false), clamp_neg: clamp(true),
    clamp_pos_pbias: clamp(false, "p"), clamp_pos_nbias: clamp(false, "n"),
    clamp_neg_pbias: clamp(true, "p"), clamp_neg_nbias: clamp(true, "n"),
    doubler: { src: AC("vi"), seq: [{ series: { k: "cap", id: "c1", name: "C1" } },
                 { branches: [[{ k: "diode", id: "d1", flip: true, name: "D1" }]] },
                 { series: { k: "diode", id: "d2", name: "D2" } },
                 { branches: [[{ k: "cap", id: "c2", name: "C2" }], [R("rl", "RL")]] }],
               note: "Vo across C2: 2Vm with ideal diodes, 2Vm − 1.4 V with silicon diodes; a heavy RL makes it sag and ripple." },
    rc_lpf: { src: AC("vi"), seq: [{ series: R("r1", "R") }, { branches: [[{ k: "cap", id: "c1", name: "C" }]] }],
              note: "fc = 1 / (2πRC). High frequencies are shunted to ground by C." },
    rc_hpf: { src: AC("vi"), seq: [{ series: { k: "cap", id: "c1", name: "C" } }, { branches: [[R("r1", "R")]] }],
              note: "fc = 1 / (2πRC). C blocks DC and low frequencies." },
    rl_lpf: { src: AC("vi"), seq: [{ series: { k: "ind", id: "l1", name: "L" } }, { branches: [[R("r1", "R")]] }],
              note: "fc = R / (2πL). XL = 2πfL grows with frequency, so L blocks high frequencies." },
    rl_hpf: { src: AC("vi"), seq: [{ series: R("r1", "R") }, { branches: [[{ k: "ind", id: "l1", name: "L" }]] }],
              note: "fc = R / (2πL). At low frequencies L is almost a short, pulling Vo to ground." },
    rlc_ser_bp: { src: AC("vi"), seq: [{ series: { k: "ind", id: "l1", name: "L" } }, { series: { k: "cap", id: "c1", name: "C" } },
                  { branches: [[R("r1", "R")]] }],
                  note: "At f0 = 1/(2π√LC) XL = XC cancel, so all of Vi reaches R. BW = R/(2πL), Q = (1/R)√(L/C)." },
    rlc_ser_bs: { src: AC("vi"), seq: [{ series: R("r1", "R") }, { branches: [[{ k: "ind", id: "l1", name: "L" }, { k: "cap", id: "c1", name: "C" }]] }],
                  note: "At f0 the series LC branch is almost a short, pulling Vo to 0. BW = R/(2πL), Q = (1/R)√(L/C)." },
    rlc_par_bp: { src: AC("vi"), seq: [{ series: R("r1", "R") }, { branches: [[{ k: "ind", id: "l1", name: "L" }], [{ k: "cap", id: "c1", name: "C" }]] }],
                  note: "At f0 the L ∥ C tank has very high impedance, so Vo ≈ Vi. BW = 1/(2πRC), Q = R√(C/L)." },
  };
 
  /* ---------- hand-placed diagrams ---------- */
  const CUSTOM = {
    // parallel RLC band-stop: the L ∥ C tank sits in the signal path, R is across the output
    rlc_par_bs(d) {
      const sx = 95, top = 124, bot = 262, a = 170, b = 330, m = 36, rx = 450, outX = 585;
      d.ac([sx, top], [sx, bot], AC("vi").lines);
      d.gnd([sx, bot]);
      d.wire([sx, top], [a, top]);
      d.dot([a, top]); d.dot([b, top]);
      d.wire([a, top - m], [a, top + m]); d.wire([b, top - m], [b, top + m]);
      drawPart(d, { k: "ind", id: "l1", name: "L" }, [a, top - m], [b, top - m]);
      drawPart(d, { k: "cap", id: "c1", name: "C", side: -1 }, [a, top + m], [b, top + m]);
      d.wire([b, top], [outX, top]);
      d.dot([rx, top]); d.dot([rx, bot]);
      drawPart(d, R("r1", "R"), [rx, top], [rx, bot]);
      d.wire([sx, bot], [outX, bot]);
      d.outPort(outX, top, bot);
      return { note: "At f0 the L ∥ C tank has very high impedance and blocks the signal, so Vo ≈ 0. BW = 1/(2πRC), Q = R√(C/L).", h: 330 };
    },
    wheatstone(d) { return bridge(d, 0); },
    wheatstone_led(d) { return bridge(d, 1); },
    wheatstone_2led(d) { return bridge(d, 2); },
    // Power supply from the class notes: mains -> step-down transformer -> bridge -> filter -> 7805 -> RL
    regulator_7805(d) {
      const bot = 285, rail = 170;
      const vs = prop("t1", "vs", 12), vpri = prop("t1", "vp", 230);
      d.ac([60, 110], [60, 230], [`${vpri} V`, `${prop("vi", "freq", 50)} Hz`]);
      // transformer: primary coil x = 100, iron core, secondary coil x = 136
      const coil = (x, sweep) => {
        let path = `M${x},130`;
        for (let i = 1; i <= 4; i++) path += ` A10,10 0 0 ${sweep} ${x},${130 + i * 20}`;
        d.g.push(`<path class="sc-part" d="${path}"/>`);
      };
      d.wire([60, 110], [100, 110], [100, 130]); d.wire([60, 230], [100, 230], [100, 210]);
      coil(100, 1); coil(136, 0);
      d.g.push(`<line class="sc-part" x1="114" y1="124" x2="114" y2="216"/><line class="sc-part" x1="122" y1="124" x2="122" y2="216"/>`);
      d.text(118, 98, `${vpri} V : ${vs} V`, "sc-sub");
      d.text(118, 250, "step-down", "sc-sub");
      // bridge rectifier: left vertex L to ground, right vertex R is +
      const L = [175, rail], T = [220, 120], R = [265, rail], B = [220, 220];
      d.wire([136, 130], [136, T[1]], T); d.wire([136, 210], [136, B[1]], B);
      d.diode(L, T, ["D1"], -1); d.diode(T, R, ["D4"]);
      d.diode(L, B, ["D2"], -1); d.diode(B, R, ["D3"]);
      [L, T, R, B].forEach(p => d.dot(p));
      d.text(220, 174, "bridge", "sc-sub");
      // L goes down to ground, hopping over the wire to B
      d.wire(L, [L[0], B[1] - 7]);
      d.g.push(`<path class="sc-w" d="M${L[0]},${B[1] - 7} A7,7 0 0 1 ${L[0]},${B[1] + 7}"/>`);
      d.wire([L[0], B[1] + 7], [L[0], bot]);
      // filter, regulator, output
      d.wire(R, [415, rail]);
      d.cap([300, rail], [300, bot], ["C1", fmtC(prop("c1", "c", 470))]);
      d.cap([375, rail], [375, bot], ["C2", fmtC(prop("c2", "c", 0.1))]);
      d.dot([300, rail]); d.dot([375, rail]);
      d.box(415, rail - 26, 80, 52, prop("reg1", "model", "7805"), "regulator");
      d.text(421, rail - 32, "IN", "sc-pin", "start"); d.text(489, rail - 32, "OUT", "sc-pin", "end");
      d.wire([455, rail + 26], [455, bot]); d.text(461, rail + 42, "GND", "sc-pin", "start");
      d.wire([495, rail], [575, rail]);
      d.cap([520, rail], [520, bot], ["C3", fmtC(prop("c3", "c", 0.1))]);
      d.res([575, rail], [575, bot], ["RL", fmtR(prop("rl", "r", 1000))]);
      d.dot([520, rail]);
      d.wire([L[0], bot], [575, bot]);
      [300, 375, 455, 520].forEach(x => d.dot([x, bot]));
      d.gnd([L[0], bot]);
      d.text(560, rail - 12, "Vo = 5 V", "sc-out");
      const dc = (vs * Math.SQRT2 - 1.4).toFixed(1);
      return { note: `Bridge output smoothed by C1 to about ${dc} V DC; the 7805 holds Vo at a steady 5 V.`, h: 350 };
    },
    bjt_amp(d) {
      const vcc = 60, bot = 280;
      d.bat([60, vcc + 20], [60, bot], ["VCC", fmtV(prop("v1", "v", 12))], -1);
      d.gnd([60, bot]);
      d.wire([60, vcc + 20], [60, vcc], [344, vcc]);
      d.text(250, vcc - 8, "+VCC", "sc-pin");
      const q = d.npn([330, 170], "Q1 (NPN)");
      d.dot([200, vcc]);
      d.res([200, vcc], [200, q.B[1]], ["R1", fmtR(prop("r1", "r", 33000))], -1);
      d.dot([200, q.B[1]]);
      d.wire([200, q.B[1]], q.B);
      d.res([200, q.B[1]], [200, bot], ["R2", fmtR(prop("r2", "r", 10000))], -1);
      d.res([q.C[0], vcc], [q.C[0], 104], ["RC", fmtR(prop("rc", "r", 2200))]);
      d.wire([q.C[0], 104], q.C);
      d.dot([q.C[0], 118]);
      d.wire([q.C[0], 118], [540, 118]);
      d.res(q.E, [q.E[0], bot], ["RE", fmtR(prop("re", "r", 470))]);
      d.wire([60, bot], [540, bot]);
      d.dot([200, bot]); d.dot([q.E[0], bot]);
      d.outPort(540, 118, bot);
      return "R1 and R2 set the base bias; Vo is taken at the collector.";
    },
    bjt_switch(d) {
      const top = 60, bot = 280;
      d.bat([60, top + 20], [60, bot], ["V", fmtV(prop("v1", "v", 5))], -1);
      d.gnd([60, bot]);
      const q = d.npn([400, 210], "Q1");
      d.wire([60, top + 20], [60, top], [q.C[0], top]);
      d.dot([140, top]);
      d.sw([140, top], [140, 140], prop("sw1", "closed", true), ["SW"], "sw1", -1);
      d.wire([140, 140], [140, q.B[1]], [190, q.B[1]]);
      d.res([190, q.B[1]], q.B, ["RB", fmtR(prop("rb", "r", 1000))]);
      led(d, [q.C[0], top], [q.C[0], 112], "led1");
      d.res([q.C[0], 112], q.C, ["RC", fmtR(prop("rc", "r", 330))]);
      d.wire(q.E, [q.E[0], bot], [60, bot]);
      return "Closing SW drives the base: Q1 saturates and the LED lights.";
    },
    tripler(d) { return multiplierLadder(d, 3); },
    quadrupler(d) { return multiplierLadder(d, 4); },
    dig_switches(d) { return switchLoop(d, "and"); },
    dig_switches_or(d) { return switchLoop(d, "or"); },
    dig_transistors(d) {
      const top = 60, bot = 280;
      d.bat([60, top + 20], [60, bot], ["VCC", fmtV(prop("v1", "v", 5))], -1);
      d.gnd([60, bot]);
      const q = d.npn([380, 210], "Q1");
      d.wire([60, top + 20], [60, top], [q.C[0], top]);
      d.dot([140, top]);
      d.sw([140, top], [140, 140], prop("sw1", "closed", false), ["Input A"], "sw1", -1);
      d.wire([140, 140], [140, q.B[1]], [190, q.B[1]]);
      d.res([190, q.B[1]], q.B, ["RB", fmtR(prop("rb", "r", 4700))]);
      d.res([q.C[0], top], [q.C[0], 130], ["RC", fmtR(prop("rc", "r", 1000))]);
      d.wire([q.C[0], 130], q.C);
      d.dot([q.C[0], 152]);
      d.wire([q.C[0], 152], [520, 152]);
      led(d, [520, 152], [520, bot], "led1", "LED  Y");
      d.wire(q.E, [q.E[0], bot]);
      d.wire([60, bot], [520, bot]);
      d.dot([q.E[0], bot]);
      return "A = 1 turns Q1 on and pulls Y low; A = 0 leaves RC holding Y high: Y = A'.";
    },
    // RTL NAND: Q1 and Q2 in series, so the output is pulled low only when both bases are driven
    dig_rtl_nand(d) {
      const top = 50, bot = 300;
      d.bat([60, 70], [60, bot], ["VCC", fmtV(prop("v1", "v", 5))], -1);
      d.gnd([60, bot]);
      d.wire([60, 70], [60, top], [420, top]);
      d.dot([126, top]); d.dot([180, top]);
      d.res([420, top], [420, 118], ["RC", fmtR(prop("rc", "r", 1000))], -1);
      const q1 = d.npn([406, 168], "Q1"), q2 = d.npn([406, 252], "Q2");
      d.wire([420, 118], q1.C);
      d.dot([420, 126]);
      d.wire([420, 126], [470, 126]);
      led(d, [470, 126], [560, 126], "led1", "LED  Y");
      d.gnd([560, 126]);
      d.wire(q1.E, q2.C);
      d.wire(q2.E, [420, bot], [60, bot]);
      d.sw([180, top], [180, 120], prop("swA", "closed", true), ["A"], "swA", 1);
      d.wire([180, 120], [180, 168], [230, 168]);
      d.res([230, 168], q1.B, ["RB", fmtR(prop("rbA", "r", 4700))]);
      d.sw([126, top], [126, 120], prop("swB", "closed", false), ["B"], "swB", -1);
      d.wire([126, 120], [126, 252], [230, 252]);
      d.res([230, 252], q2.B, ["RB", fmtR(prop("rbB", "r", 4700))]);
      return { note: "Y is pulled low only when Q1 AND Q2 both conduct: Y = (A · B)'. The LED shows Y.", h: 360 };
    },
    // RTL NOR: Q1 and Q2 in parallel, so either one pulls the output low
    dig_rtl_nor(d) {
      const top = 50;
      d.bat([60, 70], [60, 250], ["VCC", fmtV(prop("v1", "v", 5))], -1);
      d.gnd([60, 250]);
      d.wire([60, 70], [60, top], [450, top]);
      d.dot([126, top]); d.dot([170, top]);
      d.res([450, top], [450, 150], ["RC", fmtR(prop("rc", "r", 1000))]);
      const q1 = d.npn([366, 230], "Q1"), q2 = d.npn([506, 230], "Q2");
      d.wire(q1.C, [380, 160], [520, 160], q2.C);
      d.wire([450, 150], [450, 160]);
      d.dot([450, 160]);
      led(d, [520, 160], [600, 160], "led1", "LED  Y");
      d.gnd([600, 160]);
      d.gnd(q1.E); d.gnd(q2.E);
      d.sw([170, top], [170, 130], prop("swA", "closed", false), ["A"], "swA", 1);
      d.wire([170, 130], [170, 230], [200, 230]);
      d.res([200, 230], q1.B, ["RB", fmtR(prop("rbA", "r", 4700))]);
      d.sw([126, top], [126, 130], prop("swB", "closed", false), ["B"], "swB", -1);
      d.wire([126, 130], [126, 315], [420, 315], [420, 230]);
      d.res([420, 230], q2.B, ["RB", fmtR(prop("rbB", "r", 4700))]);
      return { note: "Either transistor conducting pulls Y low, so Y = 1 only when A = B = 0: Y = (A + B)'.", h: 360 };
    },
    // gate-level diagrams drawn by the logic simulator, following the breadboard switches
    dig_half_adder() { return logicDiagram("ha", ["swA", "swB"], "Green LED = Sum (7486 pin 3), yellow LED = Carry (7408 pin 3). VCC = pin 14, GND = pin 7."); },
    dig_half_sub() { return logicDiagram("hs_2ic", ["swA", "swB"], "Green LED = Difference, red LED = Borrow. Borrow = (A ⊕ B)·B, which equals A'B on every row."); },
    dig_parity_gen() { return logicDiagram("pg_even", ["swA", "swB", "swC", "swD"], "One 7486: gates 1 and 2 make A ⊕ B and C ⊕ D, gate 3 combines them into P (pin 8)."); },
    pud_floating(d) { return pud(d, "float"); },
    pud_pulldown(d) { return pud(d, "down"); },
    pud_pullup(d) { return pud(d, "up"); },
    dig_7408_7432(d) { return icGate(d, "and", "7408", ["1", "2", "3"], "Y = A · B"); },
    dig_7400(d) { return icGate(d, "nand", "7400", ["1", "2", "3"], "Y = (A · B)'"); },
    dig_7400_7402(d) { return icGate(d, "nor", "7402", ["2", "3", "1"], "Y = (A + B)'"); },
    dig_7483(d) {
      inputSwitches(d);
      d.box(270, 130, 120, 110, "7483", "");
      d.text(330, 222, "4-bit adder", "sc-sub");
      d.wire([200, 136], [200, 160], [270, 160]);
      d.wire([120, 136], [120, 200], [270, 200]);
      pullDowns(d, 160, 200);
      d.text(276, 164, "A1", "sc-pin", "start"); d.text(276, 204, "B1", "sc-pin", "start");
      d.text(330, 256, "A2, B2, C0 tied to 0", "sc-sub");
      d.text(384, 154, "S2", "sc-pin", "end"); d.text(384, 209, "S1", "sc-pin", "end");
      const outLed = (y, x, rid, lid, name, side) => {
        d.res([390, y], [x - 20, y], ["R", fmtR(prop(rid, "r", 330))]);
        d.wire([x - 20, y], [x, y]);
        const t = ledType(prop(lid, "color", "#22c55e"));
        d.diode([x, y], [x, 262], [name, t.name], side, t.hex);
      };
      outLed(150, 555, "r1", "led1", "S2", 1);
      outLed(205, 470, "r2", "led2", "S1", -1);
      d.wire([470, 262], [555, 262]);
      d.gnd([470, 262]);
      return "A1 + B1 in binary: 0 + 1 = 01 (S1 on), 1 + 1 = 10 (S2 on, S1 off). VCC = pin 5, GND = pin 12.";
    },
  };
 
  // Wheatstone bridge: R1 / R2 form the left leg (node A), R3 / R4 the right leg (node B).
  // leds = 0: open terminals A and B; 1: one LED A -> B; 2: red LED A -> B and green LED B -> A.
  // Under the drawing: the live VA, VB and VAB from the simulator, and what they mean.
  function bridge(d, leds) {
    const bx = 70, top = 70, bot = 270, L = 230, Rr = 430, mid = 170;
    d.bat([bx, top], [bx, bot], ["V", fmtV(prop("v1", "v", 10))], -1);
    d.gnd([bx, bot]);
    d.wire([bx, top], [Rr, top]);
    d.wire([bx, bot], [Rr, bot]);
    d.dot([L, top]); d.dot([L, bot]);
    d.res([L, top], [L, mid], ["R1", fmtR(prop("r1", "r", 1000))], -1);
    d.res([L, mid], [L, bot], ["R2", fmtR(prop("r2", "r", 2000))], -1);
    d.res([Rr, top], [Rr, mid], ["R3", fmtR(prop("r3", "r", 1500))]);
    d.res([Rr, mid], [Rr, bot], ["R4", fmtR(prop("r4", "r", 3000))]);
    d.dot([L, mid]); d.dot([Rr, mid]);
    d.text(L - 12, mid - 4, "A", "sc-pin", "end"); d.text(Rr + 12, mid - 4, "B", "sc-pin", "start");
    if (leds === 0) {
      d.term([L + 50, mid]); d.term([Rr - 50, mid]);
      d.wire([L, mid], [L + 50, mid]); d.wire([Rr - 50, mid], [Rr, mid]);
      d.text((L + Rr) / 2, mid - 8, "VAB", "sc-out");
      d.text((L + Rr) / 2, mid + 22, "0 V when balanced", "sc-sub");
    } else if (leds === 1) {
      led(d, [L, mid], [Rr, mid], "led1", "LED (A → B)");
    } else {
      const xa = 290, xb = 370, yr = 140, yg = 200;
      d.wire([L, mid], [xa, mid]); d.wire([xb, mid], [Rr, mid]);
      d.wire([xa, yr], [xa, yg]); d.wire([xb, yr], [xb, yg]);
      d.dot([xa, mid]); d.dot([xb, mid]);
      led(d, [xa, yr], [xb, yr], "led1", "LED1 (A → B)");
      led(d, [xb, yg], [xa, yg], "led2", "LED2 (B → A)", -1);
    }

    // live readings
    const sim = typeof state !== "undefined" ? state.simResult : null;
    if (sim && sim.nl && sim.V) {
      const v = pin => { const i = sim.nl.node(pin); return i >= 0 ? sim.V[i] : 0; };
      const va = v("r1.b"), vb = v("r3.b"), vab = va - vb;
      const f2 = x => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2);
      d.text(320, 304, `VA = ${f2(va)} V  ·  VB = ${f2(vb)} V  ·  VAB = VA − VB = ${vab >= 0.005 ? "+" : ""}${f2(vab)} V`, "sc-out");
      const verdict = Math.abs(vab) < 0.005
        ? "Balanced: A and B are at the same voltage, so no current crosses the middle."
        : vab > 0 ? "Unbalanced: A is higher than B, so current is pushed from A to B across the middle."
                  : "Unbalanced: B is higher than A, so current is pushed from B to A across the middle.";
      d.text(320, 324, verdict, "sc-sub");
      let y = 342;
      if (leds) {
        const st = id => (sim.ledStatuses || {})[id] || { on: false, curMa: 0 };
        const names = leds === 1 ? [["led1", "The LED"]] : [["led1", "Red LED1"], ["led2", "Green LED2"]];
        const lit = names.filter(([id]) => st(id).on);
        const why = lit.length ? lit.map(([id, nm]) => `${nm} is ON (${st(id).curMa.toFixed(1)} mA)`).join(", ") + "."
          : Math.abs(vab) < 0.005 ? "No voltage across the LEDs, so they are all off."
          : leds === 1 && vab < 0 ? "The LED is off: B is higher, so it is reverse biased and blocks current."
          : `The LEDs are off: |VAB| = ${Math.abs(vab).toFixed(2)} V is below their turn-on voltage (about 2 V).`;
        d.text(320, y, why, "sc-out"); y += 18;
      }
      const r1 = +prop("r1", "r", 1000), r2 = +prop("r2", "r", 2000), r3 = +prop("r3", "r", 1500);
      if (r1 > 0) d.text(320, y, `To balance it: R4 = R2 × R3 / R1 = ${fmtR(+(r2 * r3 / r1).toPrecision(3))}`, "sc-sub");
    }
    const note = leds === 0 ? "Balanced when R1 × R4 = R2 × R3. The Vo probe reads node A to ground."
      : leds === 1 ? "The LED lights only when VA − VB is above its turn-on voltage (about 1.8 V for red)."
      : "Red lights when A is higher, green when B is higher. At balance both are dark.";
    return { note, h: 402 };
  }

  // Cockcroft-Walton ladder in the textbook zig-zag layout: pump capacitors on the top row,
  // smoothing capacitors on the bottom row, diodes zig-zagging between them.
  function multiplierLadder(d, stages) {
    const X = [130, 90], Y = [130, 300];                   // source top and bottom
    const A = [270, 90], C = [430, 90];                    // top row nodes
    const Yb = [200, 300], B = [350, 300], Dn = [510, 300]; // bottom row nodes
    d.ac(X, Y, ["Vi", prop("vi", "vp", 5) + " V peak"]);
    d.cap(X, A, ["C1", fmtC(prop("c1", "c", 22))]);
    d.cap(A, C, ["C3", fmtC(prop("c3", "c", 22))]);
    d.wire(Y, Yb);
    d.cap(Yb, B, ["C2", fmtC(prop("c2", "c", 22))], -1);
    d.diode(Yb, A, ["D1"], -1);
    d.diode(A, B, ["D2"], -1);
    d.diode(B, C, ["D3"], 1);
    [A, B, C, Yb].forEach(p => d.dot(p));
    if (stages === 3) {
      // Vo = 3Vm across C1 + C3, i.e. from node C to the source end of C1 (grounded)
      d.wire(X, [70, 90]); d.gnd([70, 90]);
      d.wire(C, [560, 90]);
      d.term([560, 90]); d.text(572, 94, "+", "sc-pm", "start");
      d.wire([560, 180], [560, 190]); d.gnd([560, 190]);
      d.term([560, 180]); d.text(572, 184, "−", "sc-pm", "start");
      d.g.push(`<line class="sc-arrow" x1="560" y1="104" x2="560" y2="166" marker-end="url(#scArrow)"/>`);
      d.text(572, 140, "Vo = 3Vm", "sc-out", "start");
      // load RL across the output, from node C to ground
      d.dot([490, 90]);
      d.res([490, 90], [490, 180], ["RL", fmtR(prop("rl", "r", 22000))], -1);
      d.gnd([490, 180]);
      return { note: "Vo is across C1 + C3: 3Vm with ideal diodes, 3Vm − 3 × 0.7 V with silicon diodes; a heavy RL makes it sag and ripple.", h: 390 };
    }
    d.cap(B, Dn, ["C4", fmtC(prop("c4", "c", 22))], -1);
    d.diode(C, Dn, ["D4"], 1);
    d.dot(Dn);
    d.gnd([Yb[0], 300]);
    d.wire(Dn, [580, 300]);
    d.term([580, 300]); d.text(580, 322, "+", "sc-pm");
    d.text(580, 268, "Vo = 4Vm", "sc-out");
    d.text(580, 284, "to ground", "sc-sub");
    // load RL across the output, from Vo to ground
    d.dot([545, 300]);
    d.res([545, 300], [545, 350], ["RL", fmtR(prop("rl", "r", 22000))], -1);
    d.gnd([545, 350]);
    return { note: "Vo is across C2 + C4: 4Vm with ideal diodes, 4Vm − 4 × 0.7 V with silicon diodes; a heavy RL makes it sag and ripple.", h: 390 };
  }
 
  // +5 V supply and the two input switches used by the logic diagrams
  function inputSwitches(d) {
    d.bat([62, 80], [62, 262], ["5 V"], -1);
    d.gnd([62, 262]);
    d.wire([62, 80], [62, 60], [200, 60]);
    d.text(90, 52, "+5 V", "sc-pin");
    d.dot([120, 60]);
    d.sw([200, 60], [200, 136], prop("swA", "closed", true), ["A"], "swA", 1);
    d.sw([120, 60], [120, 136], prop("swB", "closed", false), ["B"], "swB", -1);
  }
  // 1 kΩ pull-down from each switch input to ground (A at x 200 hops over B's wire)
  function pullDowns(d, yA, yB) {
    d.dot([120, yB]); d.dot([200, yA]);
    d.res([120, yB], [120, 262], ["Rpd", fmtR(prop("rpB", "r", 1000))], -1);
    d.wire([200, yA], [200, yB - 7]);
    d.g.push(`<path class="sc-w" d="M200,${yB - 7} A7,7 0 0 1 200,${yB + 7}"/>`);
    d.res([200, yB + 7], [200, 262], ["Rpd", fmtR(prop("rpA", "r", 1000))], -1);
    d.wire([62, 262], [200, 262]); d.dot([120, 262]);
  }
  // single switch into a 7408 gate (pin 2 tied to +5 V, so Y = A): floating, pull-down or pull-up input
  function pud(d, mode) {
    d.bat([62, 80], [62, 262], ["5 V"], -1);
    d.gnd([62, 262]);
    d.wire([62, 80], [62, 60], [200, 60]);
    d.text(90, 52, "+5 V", "sc-pin");
    const g = d.gate("and", 310, 180, ["1", "2", "3"]);
    const yA = g.ins[0][1];
    d.wire(g.ins[1], [g.ins[1][0] - 34, g.ins[1][1]]); d.term([g.ins[1][0] - 34, g.ins[1][1]]);
    d.text(g.ins[1][0] - 42, g.ins[1][1] + 4, "+5 V", "sc-pin", "end");
    d.text(338, 226, "IC 7408", "sc-lbl");
    outputLed(d, g.out);
    const closed = prop("swA", "closed", false);
    if (mode === "up") {
      d.res([200, 60], [200, yA], ["Rpu", fmtR(prop("rpu", "r", 10000))], -1);
      d.dot([200, 60]); d.dot([200, yA]);
      d.wire([200, yA], g.ins[0]);
      d.sw([200, yA], [200, 262], closed, ["A"], "swA", 1);
      d.wire([62, 262], [200, 262]);
      return closed ? "Switch pressed: the input is pulled to 0 V, so Y = 0. Current through Rpu = 5 V / " + fmtR(prop("rpu", "r", 10000)) + "."
                    : "Switch open: Rpu pulls the input up to 5 V, so Y = 1. Pressing the switch gives a 0 (active-low).";
    }
    d.sw([200, 60], [200, 136], closed, ["A"], "swA", 1);
    d.wire([200, 136], [200, yA], g.ins[0]);
    if (mode === "down") {
      d.dot([200, yA]);
      d.res([200, yA], [200, 262], ["Rpd", fmtR(prop("rpd", "r", 1000))], -1);
      d.wire([62, 262], [200, 262]);
      return closed ? "Switch closed: the input is connected to 5 V, so Y = 1." : "Switch open: Rpd pulls the input down to 0 V, so Y = 0.";
    }
    d.text(210, yA - 34, "nothing holds this input", "sc-sub", "start");
    d.text(210, yA - 20, "when the switch is open", "sc-sub", "start");
    return closed ? "Switch closed: the input is 5 V, so Y = 1." : "Switch open: the input is floating. A TTL chip reads a floating input as 1, so the LED stays ON.";
  }
  function outputLed(d, from) {
    d.wire(from, [450, from[1]]);
    d.res([450, from[1]], [530, from[1]], ["R", fmtR(prop("r1", "r", 330))]);
    d.wire([530, from[1]], [560, from[1]]);
    led(d, [560, from[1]], [560, 262], "led1", "LED  Y", -1);
    d.gnd([560, 262]);
  }
  function icGate(d, type, part, pins, expr) {
    inputSwitches(d);
    const g = d.gate(type, 310, 180, pins);
    d.wire([200, 136], [200, g.ins[0][1]], g.ins[0]);
    d.wire([120, 136], [120, g.ins[1][1]], g.ins[1]);
    pullDowns(d, g.ins[0][1], g.ins[1][1]);
    d.text(338, 226, `IC ${part}`, "sc-lbl");
    d.text(338, 240, `one of four gates`, "sc-sub");
    outputLed(d, g.out);
    d.text(400, 120, expr, "sc-out");
    return type === "xor" ? "The XOR output is the sum bit of a half adder. VCC = pin 14, GND = pin 7."
                          : "Pin numbers shown. VCC = pin 14 to +5 V, GND = pin 7.";
  }
  // battery, two switches, resistor and LED in one loop (AND = series, OR = parallel)
  function switchLoop(d, type) {
    const top = 80, bot = 270;
    d.bat([70, top], [70, bot], ["V", fmtV(prop("v1", "v", 5))], -1);
    d.gnd([70, bot]);
    if (type === "and") {
      d.wire([70, top], [130, top]);
      d.sw([130, top], [230, top], prop("sw1", "closed", true), ["A"], "sw1", -1);
      d.wire([230, top], [270, top]);
      d.sw([270, top], [370, top], prop("sw2", "closed", true), ["B"], "sw2", -1);
    } else {
      d.wire([70, top], [150, top]);
      d.dot([150, top]); d.dot([350, top]);
      d.wire([150, top], [200, top]);
      d.sw([200, top], [300, top], prop("sw1", "closed", true), ["A"], "sw1", -1);
      d.wire([300, top], [350, top]);
      d.wire([150, top], [150, 160], [200, 160]);
      d.sw([200, 160], [300, 160], prop("sw2", "closed", false), ["B"], "sw2", -1);
      d.wire([300, 160], [350, 160], [350, top]);
    }
    d.wire([type === "and" ? 370 : 350, top], [400, top]);
    d.res([400, top], [500, top], ["R", fmtR(prop("r1", "r", 330))]);
    d.wire([500, top], [560, top], [560, 140]);
    led(d, [560, 140], [560, 210], "led1", "LED  Y", -1);
    d.wire([560, 210], [560, bot], [70, bot]);
    return type === "and" ? "Series switches: the LED lights only when A AND B are closed."
                          : "Parallel switches: the LED lights when A OR B is closed.";
  }
 
  function logicDiagram(id, switches, note) {
    if (!window.LogicLab) return { raw: "", note };
    const bits = switches.map(sw => prop(sw, "closed", false) ? 1 : 0);
    return { raw: LogicLab.diagram(id, bits, false), note };
  }
 
  /* ---------- diagrams drawn from the student's own board ----------
     1. If the board is a source, a chain of series parts along the top and branches to ground,
        it is drawn as a textbook ladder (like the clipper and clamper diagrams).
     2. Anything else (transistors, ICs, bridges...) is drawn as a schematic of the board itself:
        every part becomes its symbol at the same place and angle, joined by the same wires. */
  const TWO_PIN = { res: ["a", "b"], cap: ["a", "b"], ind: ["a", "b"], diode: ["a", "k"], zener: ["a", "k"], led: ["a", "k"], sw: ["a", "b"], dc_v: ["p", "n"] };
  const PREFIX = { res: "R", cap: "C", ind: "L", diode: "D", zener: "Z", led: "LED", sw: "S", dc_v: "VB", npn: "Q", reg78xx: "U", xfmr: "TR", probe: "Vo" };
 
  function nets(comps, wires) {
    const parent = {};
    const find = x => {
      if (parent[x] === undefined) parent[x] = x;
      while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
      return x;
    };
    const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
    comps.forEach(c => {
      COMP_DEFS[c.type].pins.forEach(p => find(`${c.id}.${p.id}`));
      if (c.type === "gnd") union(`${c.id}.g`, "GND");
    });
    find("GND");
    wires.forEach(w => union(w.from, w.to));
    return { net: pin => find(pin), gnd: find("GND") };
  }
 
  // the set of connections, ignoring positions, angles and values
  function signature(comps, wires) {
    const N = nets(comps, wires), groups = {};
    comps.forEach(c => COMP_DEFS[c.type].pins.forEach(p => {
      const k = `${c.id}.${p.id}`, r = N.net(k);
      (groups[r] = groups[r] || []).push(c.type === "gnd" ? "GND" : k);
    }));
    return comps.map(c => c.id + ":" + c.type).sort().join(",") + "|"
      + Object.values(groups).map(g => [...new Set(g)].sort().join("+")).sort().join("|");
  }
  function matchesPreset(id, board) {
    const p = typeof PRESETS !== "undefined" && PRESETS[id];
    return !!p && signature(p.comps, p.wires) === signature(board.comps, board.wires);
  }
 
  function partNames(comps) {
    const count = {}, names = {};
    comps.forEach(c => {
      const pre = PREFIX[c.type];
      if (!pre) return;
      count[pre] = (count[pre] || 0) + 1;
      names[c.id] = pre;
    });
    const seen = {};
    comps.forEach(c => {
      const pre = PREFIX[c.type];
      if (!pre) return;
      seen[pre] = (seen[pre] || 0) + 1;
      names[c.id] = count[pre] > 1 ? pre + seen[pre] : pre;
    });
    return names;
  }
 
  function tryLadder(comps, wires) {
    const wired = new Set();
    wires.forEach(w => { wired.add(w.from.split(".")[0]); wired.add(w.to.split(".")[0]); });
    const used = comps.filter(c => wired.has(c.id) || c.type === "gnd");
    const srcs = used.filter(c => c.type === "ac_v");
    const src = srcs[0] || used.find(c => c.type === "dc_v");
    if (!src || srcs.length > 1) return null;
    if (used.some(c => !TWO_PIN[c.type] && !["gnd", "probe", "ac_v"].includes(c.type))) return null;
    const N = nets(used, wires), G = N.gnd;
    const net = (c, pin) => N.net(`${c.id}.${pin}`);
    if (net(src, "n") !== G || net(src, "p") === G) return null;
    const names = partNames(used);
 
    const els = used.filter(c => c !== src && TWO_PIN[c.type]).map(c => {
      const [p1, p2] = TWO_PIN[c.type];
      return { c, p1, p2, n1: net(c, p1), n2: net(c, p2) };
    });
    if (els.some(e => e.n1 === e.n2)) return null;          // a part shorted by its own wire
    const inNet = net(src, "p");
    const probe = used.find(c => c.type === "probe");
    const touches = (e, n) => e.n1 === n || e.n2 === n;
    const other = (e, n) => (e.n1 === n ? e.n2 : e.n1);
 
    // shortest path of series parts from the source to the probe (or the farthest node)
    const prev = { [inNet]: null }, order = [inNet];
    for (let i = 0; i < order.length; i++) {
      const n = order[i];
      els.forEach(e => {
        if (!touches(e, n)) return;
        const m = other(e, n);
        if (m === G || m in prev) return;
        prev[m] = { n, e };
        order.push(m);
      });
    }
    let outNet = probe ? net(probe, "in") : order[order.length - 1];
    if (!(outNet in prev)) return null;
    const main = [], series = [];
    for (let n = outNet; n !== null && n !== undefined; n = prev[n] && prev[n].n) {
      main.unshift(n);
      if (prev[n]) series.unshift(prev[n].e);
    }
    const left = new Set(els.filter(e => !series.includes(e)));
    const spec = (e, fromNet) => {
      const flip = e.n1 !== fromNet;   // pin 1 (anode, +, a) is on the far side
      const k = { res: "res", cap: "cap", ind: "ind", diode: "diode", zener: "zener", led: "led", sw: "sw", dc_v: "bat" }[e.c.type];
      return { k, id: e.c.id, name: names[e.c.id], flip };
    };
 
    const seq = [];
    for (let i = 0; i < main.length; i++) {
      if (i > 0) seq.push({ series: spec(series[i - 1], main[i - 1]) });
      const branches = [];
      // follow each unused part from this node down to ground through nodes with nothing else on them
      for (const e0 of [...left].filter(e => touches(e, main[i]))) {
        if (!left.has(e0)) continue;
        const chain = [];
        let e = e0, at = main[i];
        for (;;) {
          chain.push(spec(e, at));
          left.delete(e);
          const nx = other(e, at);
          if (nx === G) break;
          if (main.includes(nx)) return null;          // a part bridging two top-rail nodes
          const more = [...left].filter(x => touches(x, nx));
          if (more.length !== 1) return null;          // a node that splits: not a simple ladder
          at = nx; e = more[0];
        }
        branches.push(chain);
      }
      if (branches.length) seq.push({ branches });
    }
    if (left.size || !seq.length) return null;
    const sourceLines = src.type === "ac_v" ? AC(src.id).lines : DC(src.id, "V").lines;
    return { src: { kind: src.type === "ac_v" ? "ac" : "dc", lines: sourceLines }, seq, noOut: !probe };
  }
 
  /* symbol of each part in its own board box, so it lines up with the board's pins and wires */
  function skinPart(c, names) {
    const def = COMP_DEFS[c.type], v = c.props || {};
    const nm = names[c.id] || "";
    const L = (x1, y1, x2, y2, cls = "sc-w") => `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    const T = (x, y, t, cls = "sc-lbl", a = "middle") => `<text x="${x}" y="${y}" text-anchor="${a}" class="${cls}">${t}</text>`;
    const pin = id => def.pins.find(p => p.id === id);
    let g = "";
    const two = (draw) => { const [a, b] = TWO_PIN[c.type].map(pin); g += draw(a.dx, b.dx, a.dy); };
    if (c.type === "res") two((x1, x2, y) => {
      const m = (x1 + x2) / 2, pts = [[m - 22, y]];
      for (let i = 0; i < 6; i++) pts.push([m - 22 + (i + 0.5) * 44 / 6, y + (i % 2 ? -7 : 7)]);
      pts.push([m + 22, y]);
      return L(x1, y, m - 22, y) + L(m + 22, y, x2, y)
        + `<polyline class="sc-part" points="${pts.map(p => p.join(",")).join(" ")}"/>`
        + T(m, y - 12, nm) + T(m, y + 22, fmtR(v.r), "sc-sub");
    });
    else if (c.type === "cap") two((x1, x2, y) => {
      const m = (x1 + x2) / 2;
      return L(x1, y, m - 5, y) + L(m + 5, y, x2, y) + L(m - 5, y - 13, m - 5, y + 13, "sc-part") + L(m + 5, y - 13, m + 5, y + 13, "sc-part")
        + T(m - 14, y - 6, "+", "sc-pm") + T(m, y - 17, nm) + T(m, y + 27, fmtC(v.c), "sc-sub");
    });
    else if (c.type === "ind") two((x1, x2, y) => {
      const m = (x1 + x2) / 2;
      let path = `M${m - 22},${y}`;
      for (let i = 1; i <= 4; i++) path += ` A5.5,5.5 0 0 1 ${m - 22 + i * 11},${y}`;
      return L(x1, y, m - 22, y) + L(m + 22, y, x2, y) + `<path class="sc-part" d="${path}"/>`
        + T(m, y - 12, nm) + T(m, y + 22, fmtL(v.l), "sc-sub");
    });
    else if (["diode", "zener", "led"].includes(c.type)) two((x1, x2, y) => {
      const m = (x1 + x2) / 2, col = c.type === "led" ? ` style="fill:${ledType(v.color).hex}"` : "";
      let s = L(x1, y, m - 10, y) + L(m + 10, y, x2, y)
        + `<polygon class="sc-fill"${col} points="${m - 10},${y - 9} ${m - 10},${y + 9} ${m + 10},${y}"/>` + L(m + 10, y - 9, m + 10, y + 9, "sc-part");
      if (c.type === "zener") s += L(m + 10, y - 9, m + 15, y - 12, "sc-part") + L(m + 10, y + 9, m + 5, y + 12, "sc-part");
      if (c.type === "led") s += L(m - 1, y - 12, m + 6, y - 20, "sc-part thin") + L(m + 5, y - 12, m + 12, y - 20, "sc-part thin");
      const sub = c.type === "zener" ? "Vz " + fmtV(v.vz) : c.type === "led" ? `${ledType(v.color).name}, ${ledType(v.color).vf} V` : "";
      return s + T(m, y - 15, nm) + (sub ? T(m, y + 24, sub, "sc-sub") : "") + T(x1 + 6, y - 5, "A", "sc-pin") + T(x2 - 6, y - 5, "K", "sc-pin");
    });
    else if (c.type === "sw") two((x1, x2, y) => {
      const m = (x1 + x2) / 2, on = !!v.closed;
      return L(x1, y, m - 18, y) + L(m + 18, y, x2, y)
        + `<g class="sc-swg" data-sw="${c.id}" style="cursor:pointer"><rect x="${m - 26}" y="${y - 22}" width="52" height="34" fill="transparent"/>`
        + `<line class="sc-lever ${on ? "on" : ""}" x1="${m - 18}" y1="${y}" x2="${on ? m + 18 : m + 12}" y2="${on ? y : y - 14}"/>`
        + `<circle class="sc-term" cx="${m - 18}" cy="${y}" r="3"/><circle class="sc-term" cx="${m + 18}" cy="${y}" r="3"/></g>`
        + T(m, y + 20, `${nm} ${on ? "closed" : "open"}`, "sc-sub");
    });
    else if (c.type === "dc_v") {
      const p = pin("p"), n = pin("n"), x = 58;
      g += `<polyline class="sc-w" points="${p.dx},${p.dy} ${x},${p.dy} ${x},${p.dy + 6}"/><polyline class="sc-w" points="${n.dx},${n.dy} ${x},${n.dy} ${x},${n.dy - 8}"/>`
        + L(x - 14, p.dy + 6, x + 14, p.dy + 6, "sc-part thick") + L(x - 8, n.dy - 8, x + 8, n.dy - 8, "sc-part")
        + T(x + 20, p.dy + 4, "+", "sc-pm") + T(x + 20, n.dy + 2, "−", "sc-pm")
        + T(x - 22, p.dy + 10, nm || "V", "sc-lbl", "end") + T(x - 22, p.dy + 24, fmtV(v.v), "sc-sub", "end");
    } else if (c.type === "ac_v") {
      const p = pin("p"), n = pin("n"), cx = 48, cy = 28, r = 14;
      g += L(p.dx, p.dy, cx + 9, p.dy) + L(n.dx, n.dy, cx + 9, n.dy)
        + `<circle class="sc-part" cx="${cx}" cy="${cy}" r="${r}"/><path class="sc-part" d="M${cx - 8},${cy} q4,-9 8,0 t8,0"/>`
        + T(cx, cy - r - 4, "Vi", "sc-lbl") + T(cx, cy + r + 13, `${v.vp} V, ${v.freq} Hz`, "sc-sub") + T(cx + 18, p.dy - 2, "+", "sc-pm", "start");
    } else if (c.type === "gnd") {
      g += L(28, 4, 28, 20) + L(14, 20, 42, 20, "sc-part") + L(19, 26, 37, 26, "sc-part") + L(24, 32, 32, 32, "sc-part");
    } else if (c.type === "probe") {
      g += L(4, 21, 22, 21) + `<circle class="sc-term" cx="26" cy="21" r="4"/>` + T(36, 26, "Vo", "sc-out", "start");
    } else if (c.type === "npn") {
      const B = pin("b"), C = pin("c"), E = pin("e"), x = 40, y = 35;
      g += `<circle class="sc-part" cx="${x}" cy="${y}" r="20"/>` + L(x - 8, y - 12, x - 8, y + 12, "sc-part thick")
        + L(B.dx, B.dy, x - 8, y) + `<polyline class="sc-part" points="${x - 8},${y - 5} ${C.dx},${C.dy + 12} ${C.dx},${C.dy}"/>`
        + `<polyline class="sc-part" points="${x - 8},${y + 5} ${E.dx},${E.dy - 12} ${E.dx},${E.dy}"/>`
        + `<polygon class="sc-fill" points="${E.dx},${E.dy - 12} ${E.dx - 10},${E.dy - 15} ${E.dx - 5},${E.dy - 21}"/>`
        + T(x - 24, y - 24, nm, "sc-lbl") + T(B.dx + 6, B.dy - 5, "B", "sc-pin") + T(C.dx + 8, C.dy + 6, "C", "sc-pin", "start") + T(E.dx + 8, E.dy, "E", "sc-pin", "start");
    } else if (c.type === "xfmr") {
      // two coils facing an iron core, leads to P1/P2 (left) and S1/S2 (right)
      const coil = (x, sweep) => {
        let path = `M${x},22`;
        for (let i = 1; i <= 4; i++) path += ` A6,6 0 0 ${sweep} ${x},${22 + i * 9}`;
        return `<path class="sc-part" d="${path}"/>`;
      };
      g += `<polyline class="sc-w" points="4,16 34,16 34,22"/><polyline class="sc-w" points="4,64 34,64 34,58"/>`
        + `<polyline class="sc-w" points="100,16 70,16 70,22"/><polyline class="sc-w" points="100,64 70,64 70,58"/>`
        + coil(34, 1) + coil(70, 0) + L(48, 20, 48, 60, "sc-part") + L(56, 20, 56, 60, "sc-part")
        + T(52, 10, `${nm} ${v.vp} V : ${v.vs} V`, "sc-sub") + T(52, 76, "transformer", "sc-sub");
    } else {
      // regulator and 74xx ICs: a labelled box with numbered pins
      g += `<rect class="sc-box" x="2" y="10" width="${def.w - 4}" height="${def.h - 20}" rx="5"/>`
        + T(def.w / 2, def.h / 2 + 5, c.props.part || c.props.model || def.name, "sc-lbl");
      def.pins.forEach(p => {
        const y2 = p.dy < def.h / 2 ? 10 : def.h - 10;
        g += L(p.dx, p.dy, p.dx, y2) + T(p.dx, p.dy < def.h / 2 ? 22 : def.h - 14, p.label.split(":")[0], "sc-pin");
      });
    }
    return g;
  }
 
  function skinSchematic(comps, wires) {
    const names = partNames(comps);
    let g = "";
    routeWires(comps, wires).forEach(({ pts }) => { g += `<polyline class="sc-w" points="${pts.map(p => p.join(",")).join(" ")}"/>`; });
    const ends = {};
    wires.forEach(w => [w.from, w.to].forEach(k => { ends[k] = (ends[k] || 0) + 1; }));
    comps.forEach(c => {
      const def = COMP_DEFS[c.type], rot = compRot(c);
      g += `<g transform="translate(${c.x},${c.y})${rot ? ` rotate(${rot} ${def.w / 2} ${def.h / 2})` : ""}">${uprightText(skinPart(c, names), rot)}</g>`;
      def.pins.forEach(p => {
        if ((ends[`${c.id}.${p.id}`] || 0) >= 2) { const q = getPinPos(c, p.id); g += `<circle class="sc-dot" cx="${q.x}" cy="${q.y}" r="3.6"/>`; }
      });
    });
    // parts placed outside the standard area: frame the drawing around them
    let view = [0, 0, BOARD_W, BOARD_H];
    const bx = comps.map(compBox);
    if (bx.some(b => b.x0 < 0 || b.y0 < 0 || b.x1 > BOARD_W || b.y1 > BOARD_H)) {
      const x0 = Math.min(...bx.map(b => b.x0)) - 40, y0 = Math.min(...bx.map(b => b.y0)) - 40;
      view = [x0, y0, Math.max(...bx.map(b => b.x1)) + 40 - x0, Math.max(...bx.map(b => b.y1)) + 40 - y0];
    }
    return `<svg class="sc-svg" viewBox="${view.join(" ")}" role="img" aria-label="Circuit diagram of your board">${g}</svg>`;
  }
 
  function autoDiagram(board, title, note) {
    const { comps, wires } = board;
    COMPS = comps;
    if (!comps.length) return `<div class="sc-empty">Add parts to the board and the diagram appears here.</div>`;
    const lad = tryLadder(comps, wires);
    if (lad) {
      const d = new D();
      ladder(d, lad.src, lad.seq, lad.noOut);
      return d.svg(title, note || (lad.noOut ? "Add a Vo probe [P] to mark the output." : "Drawn live from your board."));
    }
    return `<div class="sc-raw"><div class="sc-raw-title">${title}</div>${skinSchematic(comps, wires)}`
      + `<p class="sc-raw-note">${note || "Drawn live from your board: each part is shown as its symbol, joined by the same wires."}</p></div>`;
  }
 
  /* ---------- public API ---------- */
  // boards from ic-presets.js are drawn as the gate diagram they were built from
  const logicOf = id => (typeof PRESETS !== "undefined" && PRESETS[id] && PRESETS[id].logic) || null;
  function has(id) { return !!(LADDERS[id] || CUSTOM[id] || logicOf(id)); }
 
  function render(id) {
    const d = new D();
    let note = "";
    const v = (typeof state !== "undefined" && state.topics)
      ? (state.topics.flatMap(t => t.variants).find(x => x.id === id) || {}).label : "";
    if (LADDERS[id]) { ladder(d, LADDERS[id].src, LADDERS[id].seq); note = LADDERS[id].note; }
    else if (CUSTOM[id] || logicOf(id)) {
      const lg = logicOf(id);
      const r = lg ? logicDiagram(lg.id, lg.switches, lg.note) : CUSTOM[id](d);
      if (r && typeof r === "object" && r.raw !== undefined) {
        return `<div class="sc-raw"><div class="sc-raw-title">${v || id}</div><div class="sc-raw-scroll">${r.raw}</div><p class="sc-raw-note">${r.note}</p></div>`;
      }
      if (r && typeof r === "object") return d.svg(v || id, r.note, r.h);
      note = r;
    }
    else return `<div class="sc-empty">No diagram for this circuit yet.</div>`;
    return d.svg(v || id, note);
  }
 
  // the diagram for whichever board is showing: the textbook drawing while the ready-made circuit
  // is unchanged, otherwise a diagram drawn from the board itself
  function current() {
    const board = state.boards[state.boardMode];
    if (state.boardMode === "reference") {
      if (has(state.variantId) && matchesPreset(state.variantId, board)) {
        COMPS = board.comps;
        return render(state.variantId);
      }
      return autoDiagram(board, "Your changed circuit", "Drawn from your changed board. ↺ Reset restores the textbook drawing.");
    }
    return autoDiagram(board, "Your circuit");
  }
 
  function refresh() {
    ["schematicView", "liveSchematic"].forEach(hostId => {
      const host = document.getElementById(hostId);
      if (!host || host.hidden || host.closest("[hidden]")) return;
      host.innerHTML = current();
      host.querySelectorAll("[data-sw]").forEach(g => {
        g.onclick = () => toggleSwitch(g.dataset.sw);
      });
    });
  }
 
  function renderFor(id, comps) { COMPS = comps || []; return render(id); }
 
  window.Schematic = { has, refresh, renderFor, signature, tryLadder };
})();
 