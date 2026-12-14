/* engine.js - circuit simulation engine.
 *
 * Nodal analysis: every node voltage is measured against GND, and every element
 * "stamps" conductances G and equivalent injected currents b into  G·V = b.
 *   stampG(a, b, g)      conductance g between nodes a and b
 *   stampI(to, from, i)  current i injected into node `to` and removed from `from`
 *
 * Models
 *   voltage source  stiff Norton equivalent (G = GS, injection = GS·V)
 *   diode / LED     piecewise linear: off = leakage, on = Vf in series with Ron
 *   zener           forward diode + reverse breakdown at Vz
 *   capacitor       DC: open.  Transient: backward-Euler companion (G = C/dt)
 *   inductor        DC: short (wire).  Transient: backward-Euler companion (G = dt/L
 *                   in parallel with the coil current from the previous step)
 *   78xx regulator  ideal output at its rated voltage (with 2 V dropout); the input draws
 *                   the output current plus 5 mA, so a filter capacitor before it shows ripple
 *   transformer     ideal: Vs = Vp × (vs / vp) between S1 and S2, isolated from the primary
 *   74xx logic      digital outputs driven to 0.1 V / 4.8 V with a 20 Ω drive; each input has a
 *                   20 kΩ internal pull-up, so an unconnected input reads HIGH as on a real TTL chip
 *   NPN BJT         piecewise linear: off / active (Ic = beta·Ib) / saturated (Vce = 0.2 V)
 *
 * Transient analysis integrates time-domain behaviour and keeps running cycles
 * until the waveform is in steady state, so clamper DC levels settle correctly.
 */

const ENGINE = {
  GS: 1e4,               // source stiffness (Norton conductance)
  GLEAK: 1e-9,           // tiny leakage to ground keeps the matrix solvable
  RON_DIODE: 1,          // diode on-resistance (Ω): gives crisp, flat clipping
  RON_LED: 15,           // LED on-resistance (Ω)
  VF_SI: 0.7,            // silicon diode forward drop (V)
  MAX_NEWTON: 30,        // max nonlinear iterations per time point
  NEWTON_TOL: 1e-7,      // convergence tolerance (V)
  SAMPLES_PER_CYCLE: 512,
  MAX_CYCLES: 160,
  MIN_CYCLES: 3,
  STEADY_TOL: 1e-3,      // V difference between successive cycles to call it steady
};

/* ---------- netlist ---------- */
function buildNetlist(comps, wires) {
  const parent = {};
  const find = x => {
    if (parent[x] === undefined) parent[x] = x;
    let r = x;
    while (parent[r] !== r) r = parent[r];
    let y = x;
    while (parent[y] !== r) { const nx = parent[y]; parent[y] = r; y = nx; }
    return r;
  };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };

  comps.forEach(c => {
    COMP_DEFS[c.type].pins.forEach(p => find(`${c.id}.${p.id}`));
    if (c.type === "gnd") union(`${c.id}.g`, "NET_GND");
    if (c.type === "sw" && c.props.closed) union(`${c.id}.a`, `${c.id}.b`);
  });
  wires.forEach(w => union(w.from, w.to));

  const gnd = find("NET_GND");
  const index = new Map();
  Object.keys(parent).forEach(k => {
    const r = find(k);
    if (r !== gnd && !index.has(r)) index.set(r, index.size);
  });
  const node = pin => {
    const i = index.get(find(pin));
    return i === undefined ? -1 : i;   // -1 = ground
  };

  const elements = [];
  const caps = [];
  const inds = [];
  comps.forEach(c => {
    if (c.type === "gnd" || c.type === "probe" || c.type === "sw") return;
    const el = { type: c.type, id: c.id, props: c.props, n: {} };
    COMP_DEFS[c.type].pins.forEach(p => { el.n[p.id] = node(`${c.id}.${p.id}`); });
    if (c.type === "cap") { el.capIdx = caps.length; caps.push(el); }
    if (c.type === "ind") { el.indIdx = inds.length; inds.push(el); }
    elements.push(el);
  });

  const probe = comps.find(c => c.type === "probe");
  return {
    n: index.size,
    elements,
    caps,
    inds,
    find,
    gnd,
    outNode: probe ? node(`${probe.id}.in`) : null,
    node,
  };
}

/* ---------- linear algebra ---------- */
function gaussianSolve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
    [M[i], M[maxRow]] = [M[maxRow], M[i]];
    if (Math.abs(M[i][i]) < 1e-15) continue;
    for (let k = i + 1; k < n; k++) {
      const f = M[k][i] / M[i][i];
      if (f === 0) continue;
      for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = Math.abs(M[i][i]) < 1e-15 ? 0 : s / M[i][i];
  }
  return x;
}

/* ---------- element stamping ---------- */
function assemble(nl, V, ctx) {
  const n = nl.n;
  const A = Array.from({ length: n }, () => new Array(n).fill(0));
  const b = new Array(n).fill(0);
  const vAt = i => (i >= 0 ? V[i] : 0);

  const stampG = (i, j, g) => {
    if (i >= 0) A[i][i] += g;
    if (j >= 0) A[j][j] += g;
    if (i >= 0 && j >= 0) { A[i][j] -= g; A[j][i] -= g; }
  };
  const stampI = (to, from, cur) => {
    if (to >= 0) b[to] += cur;
    if (from >= 0) b[from] -= cur;
  };
  // current gm·(v(cp) − v(cn)) − i0 flowing out of node `out` and into node `into`
  const stampVCCS = (out, into, cp, cn, gm, i0) => {
    const add = (r, c, v) => { if (r >= 0 && c >= 0) A[r][c] += v; };
    add(out, cp, gm); add(out, cn, -gm); add(into, cp, -gm); add(into, cn, gm);
    stampI(out, into, i0);
  };
  for (let i = 0; i < n; i++) A[i][i] += ENGINE.GLEAK;

  // Diode-like element between anode a and cathode k: on when va - vk >= vf.
  const diode = (a, k, vf, ron) => {
    if (vAt(a) - vAt(k) >= vf) { stampG(a, k, 1 / ron); stampI(a, k, vf / ron); }
    else stampG(a, k, ENGINE.GLEAK);
  };

  for (const el of nl.elements) {
    const N = el.n, P = el.props;
    switch (el.type) {
      case "dc_v":
        stampG(N.p, N.n, ENGINE.GS); stampI(N.p, N.n, ENGINE.GS * (Number(P.v) || 0));
        break;
      case "ac_v":
        stampG(N.p, N.n, ENGINE.GS); stampI(N.p, N.n, ENGINE.GS * ctx.vin);
        break;
      case "res":
        stampG(N.a, N.b, 1 / Math.max(0.1, Number.isFinite(Number(P.r)) ? Number(P.r) : 1000));   // 0 Ω acts as 0.1 Ω, not as a missing value
        break;
      case "cap":
        if (ctx.dt) {
          const g = ((Number(P.c) || 1) * 1e-6) / ctx.dt;
          stampG(N.a, N.b, g);
          stampI(N.a, N.b, g * ctx.capPrev[el.capIdx]);
        } else {
          stampG(N.a, N.b, ENGINE.GLEAK);
        }
        break;
      case "ind":
        // l is in mH. Current i flows a -> b: i(now) = i(prev) + (dt / L) · v(now)
        if (ctx.dt) {
          const g = ctx.dt / (Math.max(1e-6, Number(P.l) || 1) * 1e-3);
          stampG(N.a, N.b, g);
          stampI(N.b, N.a, ctx.indPrev[el.indIdx]);
        } else {
          stampG(N.a, N.b, ENGINE.GS);   // DC: an inductor is just a piece of wire
        }
        break;
      case "diode":
        // Vf = 0 is allowed: an ideal diode, used by the voltage-multiplier presets
        diode(N.a, N.k, Number.isFinite(Number(P.vf)) && P.vf !== "" ? Math.max(0, Number(P.vf)) : ENGINE.VF_SI, ENGINE.RON_DIODE);
        break;
      case "led":
        diode(N.a, N.k, ledType(P.color).vf, ENGINE.RON_LED);   // Vf from the LED colour
        break;
      case "zener": {
        const vz = Number(P.vz) || 5.1;
        if (vAt(N.a) - vAt(N.k) >= ENGINE.VF_SI) diode(N.a, N.k, ENGINE.VF_SI, ENGINE.RON_DIODE);
        else if (vAt(N.k) - vAt(N.a) >= vz) { stampG(N.k, N.a, 1 / ENGINE.RON_DIODE); stampI(N.k, N.a, vz / ENGINE.RON_DIODE); }
        else stampG(N.a, N.k, ENGINE.GLEAK);
        break;
      }
      case "npn": {
        // Piecewise-linear NPN, re-evaluated every solver iteration until the region is stable:
        //   off:       Vbe < 0.7 V, no collector current
        //   active:    Ic = beta * Ib, with Ib = (Vbe - 0.7) / 50 Ω  (a voltage-controlled current source)
        //   saturated: C-E behaves as Vce(sat) = 0.2 V behind 10 Ω
        const vbe = vAt(N.b) - vAt(N.e);
        if (vbe < ENGINE.VF_SI) {
          stampG(N.b, N.e, ENGINE.GLEAK);
          stampG(N.c, N.e, ENGINE.GLEAK);
          break;
        }
        stampG(N.b, N.e, 1 / 50); stampI(N.b, N.e, ENGINE.VF_SI / 50);
        const beta = Number(P.beta) || 100;
        const gm = beta / 50, i0 = (beta * ENGINE.VF_SI) / 50;
        const vce = vAt(N.c) - vAt(N.e);
        const icActive = gm * vbe - i0;
        if (vce < 0.2 || (vce - 0.2) / 10 < icActive) {
          stampG(N.c, N.e, 1 / 10); stampI(N.c, N.e, 0.2 / 10);          // saturated
        } else {
          stampVCCS(N.c, N.e, N.b, N.e, gm, i0);                          // active
        }
        break;
      }
      case "reg78xx": {
        const target = P.model === "7812" ? 12 : P.model === "7809" ? 9 : 5;
        const vin = vAt(N.in) - vAt(N.gnd);
        const vout = vin >= target + 2 ? target : Math.max(0, vin - 2);
        stampG(N.out, N.gnd, 500); stampI(N.out, N.gnd, 500 * vout);
        // the input supplies the load current plus about 5 mA for the IC itself
        const iout = Math.max(0, 500 * (vout - (vAt(N.out) - vAt(N.gnd))));
        if (vin > 0.5) stampI(N.gnd, N.in, Math.min(iout + 0.005, vin * 0.05));
        break;
      }
      case "xfmr": {
        // Norton form of an ideal voltage-controlled source: V(S1) − V(S2) = n · (V(P1) − V(P2))
        const ratio = (Number(P.vs) || 12) / (Number(P.vp) || 230);
        stampG(N.s1, N.s2, ENGINE.GS);
        stampVCCS(N.s2, N.s1, N.p1, N.p2, ENGINE.GS * ratio, 0);
        stampG(N.s2, -1, 1e-6);   // 1 MΩ: gives the isolated secondary a reference
        break;
      }
      default:
        if (el.type.startsWith("ic74")) stampLogic(el, vAt, N, stampG, stampI);
    }
  }
  return { A, b };
}

/* 74xx logic: decide each output from the input voltages, then drive it as a source. */
function stampLogic(el, vAt, N, stampG, stampI) {
  const gnd = N.gnd !== undefined ? N.gnd : N.p7;
  const vcc = N.vcc !== undefined ? N.vcc : N.p14;
  // Real TTL inputs float HIGH: model each input as a 20 kΩ pull-up to VCC inside the chip.
  // A switch input therefore needs a pull-down resistor (1 kΩ or less) to read a clean 0.
  COMP_DEFS[el.type].pins.forEach(p => {
    if (!p.out && !["p7", "p14", "vcc", "gnd"].includes(p.id)) stampG(N[p.id], vcc, 1 / 20000);
  });
  const supply = vAt(vcc) - vAt(gnd);
  if (supply < 4.2 || supply > 5.8) return;

  const hi = pin => vAt(N[pin]) - vAt(gnd) >= 2.0;
  let outs;
  switch (el.type) {
    case "ic7400": outs = [["p3", !(hi("p1") && hi("p2"))], ["p6", !(hi("p4") && hi("p5"))], ["p8", !(hi("p9") && hi("p10"))], ["p11", !(hi("p12") && hi("p13"))]]; break;
    case "ic7402": outs = [["p1", !(hi("p2") || hi("p3"))], ["p4", !(hi("p5") || hi("p6"))], ["p10", !(hi("p8") || hi("p9"))], ["p13", !(hi("p11") || hi("p12"))]]; break;
    case "ic7404": outs = [["p2", !hi("p1")], ["p4", !hi("p3")], ["p6", !hi("p5")], ["p8", !hi("p9")], ["p10", !hi("p11")], ["p12", !hi("p13")]]; break;
    case "ic7408": outs = [["p3", hi("p1") && hi("p2")], ["p6", hi("p4") && hi("p5")], ["p8", hi("p9") && hi("p10")], ["p11", hi("p12") && hi("p13")]]; break;
    case "ic7432": outs = [["p3", hi("p1") || hi("p2")], ["p6", hi("p4") || hi("p5")], ["p8", hi("p9") || hi("p10")], ["p11", hi("p12") || hi("p13")]]; break;
    case "ic7486": outs = [["p3", hi("p1") !== hi("p2")], ["p6", hi("p4") !== hi("p5")], ["p8", hi("p9") !== hi("p10")], ["p11", hi("p12") !== hi("p13")]]; break;
    case "ic7483": {
      const a = (hi("a1") ? 1 : 0) + (hi("a2") ? 2 : 0);
      const bb = (hi("b1") ? 1 : 0) + (hi("b2") ? 2 : 0);
      const sum = a + bb + (hi("c0") ? 1 : 0);
      outs = [["s1", !!(sum & 1)], ["s2", !!(sum & 2)], ["s3", !!(sum & 4)], ["s4", !!(sum & 8)], ["c4", sum > 15]];
      break;
    }
    default: return;
  }
  outs.forEach(([pin, bit]) => {
    const o = N[pin];
    stampG(o, gnd, 20);
    stampI(o, gnd, 20 * (bit ? 4.8 : 0.1));
  });
}

/* ---------- solvers ---------- */
function solvePoint(nl, ctx, guess) {
  let V = guess ? guess.slice() : new Array(nl.n).fill(0);
  for (let it = 0; it < ENGINE.MAX_NEWTON; it++) {
    const { A, b } = assemble(nl, V, ctx);
    const next = gaussianSolve(A, b);
    let delta = 0;
    for (let i = 0; i < nl.n; i++) delta = Math.max(delta, Math.abs(next[i] - V[i]));
    V = next;
    if (delta < ENGINE.NEWTON_TOL) break;
  }
  return V;
}

/* DC operating point: capacitors open, AC source held at its peak value. */
function solveDC(nl, vp) {
  return solvePoint(nl, { dt: null, vin: vp, capPrev: [], indPrev: [] }, null);
}

/* Steady-state transient of the AC source. Returns one settled cycle of input and output. */
function simulateSteady(nl, freq, vp) {
  const N = ENGINE.SAMPLES_PER_CYCLE;
  const T = 1 / freq;
  const dt = T / N;
  const capPrev = new Array(nl.caps.length).fill(0);
  const indPrev = new Array(nl.inds.length).fill(0);
  let V = new Array(nl.n).fill(0);
  let prevOut = null;
  let cur = null;

  for (let cyc = 0; cyc < ENGINE.MAX_CYCLES; cyc++) {
    cur = { vin: new Array(N), vout: new Array(N) };
    for (let k = 0; k < N; k++) {
      const t = cyc * T + (k + 1) * dt;
      const vin = vp * Math.sin(2 * Math.PI * freq * t);
      V = solvePoint(nl, { dt, vin, capPrev, indPrev }, V);
      nl.caps.forEach(c => {
        const va = c.n.a >= 0 ? V[c.n.a] : 0;
        const vb = c.n.b >= 0 ? V[c.n.b] : 0;
        capPrev[c.capIdx] = va - vb;
      });
      nl.inds.forEach(l => {
        const va = l.n.a >= 0 ? V[l.n.a] : 0;
        const vb = l.n.b >= 0 ? V[l.n.b] : 0;
        indPrev[l.indIdx] += (dt / (Math.max(1e-6, Number(l.props.l) || 1) * 1e-3)) * (va - vb);
      });
      cur.vin[k] = vin;
      cur.vout[k] = nl.outNode >= 0 ? V[nl.outNode] : 0;
    }
    if (prevOut && cyc + 1 >= ENGINE.MIN_CYCLES) {
      let diff = 0;
      for (let k = 0; k < N; k++) diff = Math.max(diff, Math.abs(cur.vout[k] - prevOut[k]));
      if (diff < ENGINE.STEADY_TOL) break;
    }
    prevOut = cur.vout;
  }
  return cur;
}