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

  function ladder(d, src, seq) {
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
    else if (s.k === "diode") d.diode(a, b, [s.name || "D"], side);
    else if (s.k === "bat") d.bat(a, b, [s.name || "VB", fmtV(prop(s.id, "v", 2))], side);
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
    ohms_law: { src: DC("v1", "V"), seq: [{ series: R("r1", "R1") }, { branches: [[R("r2", "R2")]] }],
                note: "Vo = V × R2 / (R1 + R2)." },
    clip_ser_pos: series(false), clip_ser_neg: series(true),
    clip_ser_pos_pbias: series(false, "p"), clip_ser_pos_nbias: series(false, "n"),
    clip_ser_neg_pbias: series(true, "p"), clip_ser_neg_nbias: series(true, "n"),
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
                 { branches: [[{ k: "cap", id: "c2", name: "C2" }]] }],
               note: "C1 and D1 clamp the input up; D2 and C2 peak-detect it: Vo ≈ 2Vm − 1.4 V (DC)." },
    rc_lpf: { src: AC("vi"), seq: [{ series: R("r1", "R") }, { branches: [[{ k: "cap", id: "c1", name: "C" }]] }],
              note: "fc = 1 / (2πRC). High frequencies are shunted to ground by C." },
    rc_hpf: { src: AC("vi"), seq: [{ series: { k: "cap", id: "c1", name: "C" } }, { branches: [[R("r1", "R")]] }],
              note: "fc = 1 / (2πRC). C blocks DC and low frequencies." },
  };

  /* ---------- hand-placed diagrams ---------- */
  const CUSTOM = {
    wheatstone(d) {
      const bx = 70, top = 70, bot = 270, L = 230, Rr = 430;
      d.bat([bx, top], [bx, bot], ["V", fmtV(prop("v1", "v", 10))], -1);
      d.gnd([bx, bot]);
      d.wire([bx, top], [Rr, top]);
      d.wire([bx, bot], [Rr, bot]);
      d.dot([L, top]); d.dot([L, bot]);
      d.res([L, top], [L, 170], ["R1", fmtR(prop("r1", "r", 1000))], -1);
      d.res([L, 170], [L, bot], ["R2", fmtR(prop("r2", "r", 2000))], -1);
      d.res([Rr, top], [Rr, 170], ["R3", fmtR(prop("r3", "r", 1500))]);
      d.res([Rr, 170], [Rr, bot], ["R4", fmtR(prop("r4", "r", 3000))]);
      d.dot([L, 170]); d.dot([Rr, 170]);
      d.term([L + 50, 170]); d.term([Rr - 50, 170]);
      d.wire([L, 170], [L + 50, 170]); d.wire([Rr - 50, 170], [Rr, 170]);
      d.text((L + Rr) / 2, 166, "VAB = 0", "sc-out");
      d.text((L + Rr) / 2, 184, "when balanced", "sc-sub");
      d.text(L - 12, 166, "A", "sc-pin", "end"); d.text(Rr + 12, 166, "B", "sc-pin", "start");
      d.wire([Rr, 170], [560, 170]); d.wire([Rr, bot], [560, bot]);
      d.outPort(560, 170, bot);
      return "Balanced when R1 / R2 = R3 / R4. The probe reads node A to ground.";
    },
    regulator_7805(d) {
      const top = 90, bot = 270;
      d.bat([70, top], [70, bot], ["Vin", fmtV(prop("v1", "v", 9))], -1);
      d.gnd([70, bot]);
      d.wire([70, top], [190, top]);
      d.box(190, top - 26, 110, 52, prop("reg1", "model", "7805"), "regulator");
      d.text(198, top - 32, "IN (1)", "sc-pin", "start");
      d.text(292, top - 32, "OUT (3)", "sc-pin", "end");
      d.wire([245, top + 26], [245, bot]);
      d.text(252, top + 44, "GND (2)", "sc-pin", "start");
      d.dot([245, bot]);
      d.wire([300, top], [440, top]);
      d.dot([370, top]);
      d.wire([370, top], [370, 120]);
      d.res([370, 120], [370, 190], ["R", fmtR(prop("r1", "r", 330))]);
      led(d, [370, 190], [370, bot], "led1");
      d.dot([370, bot]);
      d.wire([70, bot], [560, bot]);
      d.wire([440, top], [560, top]);
      d.outPort(560, top, bot, "5 V");
      return "The 7805 holds its output at 5 V for any input from about 7 V to 25 V.";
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
    dig_7408_7432(d) { return icGate(d, "and", "7408", ["1", "2", "3"], "Y = A · B"); },
    dig_7400(d) { return icGate(d, "nand", "7400", ["1", "2", "3"], "Y = (A · B)'"); },
    dig_7400_7402(d) { return icGate(d, "nor", "7402", ["2", "3", "1"], "Y = (A + B)'"); },
    dig_full_adder(d) { return icGate(d, "xor", "7486", ["1", "2", "3"], "Sum = A ⊕ B"); },
    dig_7483(d) {
      inputSwitches(d);
      d.box(300, 130, 120, 110, "7483", "");
      d.text(360, 206, "4-bit adder", "sc-sub");
      d.wire([200, 136], [200, 160], [300, 160]);
      d.wire([120, 136], [120, 200], [300, 200]);
      d.text(306, 156, "A1", "sc-pin", "start"); d.text(306, 196, "B1", "sc-pin", "start");
      d.text(360, 256, "A2, B2, C0 tied to 0", "sc-sub");
      d.text(414, 176, "S2", "sc-pin", "end");
      outputLed(d, [420, 180]);
      return "A1 + B1 = 1 + 1 = 10₂, so S2 goes high. VCC = pin 5, GND = pin 12.";
    },
  };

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
      return { note: "Vo is taken across C1 + C3 (Vm + 2Vm ≈ 3Vm − 3 × 0.7 V).", h: 390 };
    }
    d.cap(B, Dn, ["C4", fmtC(prop("c4", "c", 22))], -1);
    d.diode(C, Dn, ["D4"], 1);
    d.dot(Dn);
    d.gnd([Yb[0], 300]);
    d.wire(Dn, [580, 300]);
    d.term([580, 300]); d.text(580, 322, "+", "sc-pm");
    d.text(580, 268, "Vo = 4Vm", "sc-out");
    d.text(580, 284, "to ground", "sc-sub");
    return { note: "Vo is taken across C2 + C4 (2Vm + 2Vm ≈ 4Vm − 4 × 0.7 V).", h: 390 };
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

  /* ---------- public API ---------- */
  function has(id) { return !!(LADDERS[id] || CUSTOM[id]); }

  function render(id) {
    const d = new D();
    let note = "";
    const v = (typeof state !== "undefined" && state.topics)
      ? (state.topics.flatMap(t => t.variants).find(x => x.id === id) || {}).label : "";
    if (LADDERS[id]) { ladder(d, LADDERS[id].src, LADDERS[id].seq); note = LADDERS[id].note; }
    else if (CUSTOM[id]) {
      const r = CUSTOM[id](d);
      if (r && typeof r === "object" && r.raw !== undefined) {
        return `<div class="sc-raw"><div class="sc-raw-title">${v || id}</div>${r.raw}<p class="sc-raw-note">${r.note}</p></div>`;
      }
      if (r && typeof r === "object") return d.svg(v || id, r.note, r.h);
      note = r;
    }
    else return `<div class="sc-empty">No diagram for this circuit yet.</div>`;
    return d.svg(v || id, note);
  }

  function refresh() {
    const host = document.getElementById("schematicView");
    if (!host || host.hidden) return;
    COMPS = (state.boards.reference && state.boards.reference.comps) || [];
    host.innerHTML = render(state.variantId);
    host.querySelectorAll("[data-sw]").forEach(g => {
      g.onclick = () => toggleSwitch(g.dataset.sw);
    });
  }

  function renderFor(id, comps) { COMPS = comps || []; return render(id); }

  window.Schematic = { has, refresh, renderFor };
})();