/* boolean-lab.js - Boolean expression converter.
   Type an expression; the page converts it step by step and names the law used at every step:
     - break the bars of the expression with De Morgan's theorems, or complement F'
     - NAND-only (NAND–NAND) and NOR-only (NOR–NOR) forms
     - K-map simplification, and SOP ⇄ POS through De Morgan
   Every step is checked against the truth table, and every form is drawn as a live gate circuit
   whose signal can be traced one gate level at a time.
   Exposes window.BoolLab: html(), mount(), snapshot(), parse(), complementSteps()
*/
(function () {
  "use strict";

  const el = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const MAX_VARS = 4;

  /* ---------- AST ----------
     { t: "v", n }  variable      { t: "c", v }  constant 0/1
     { t: "n", a }  complement    { t: "a", xs } AND      { t: "o", xs } OR */
  const V = n => ({ t: "v", n });
  const N = a => ({ t: "n", a });
  const flat = (t, xs) => {
    const out = [];
    xs.forEach(x => (x.t === t ? out.push(...x.xs) : out.push(x)));
    return out.length === 1 ? out[0] : { t, xs: out };
  };
  const A = xs => flat("a", xs);
  const O = xs => flat("o", xs);

  /* ---------- parser ---------- */
  function parse(src) {
    const s = String(src).replace(/[’`´]/g, "'").replace(/\s+/g, "");
    if (!s) throw new Error("Type an expression first, for example (AB + C)'.");
    let i = 0;
    const peek = () => s[i];
    const isVar = ch => /[A-Za-z]/.test(ch || "");
    const isConst = ch => ch === "0" || ch === "1";
    const isAndOp = ch => ["·", "*", ".", "&", "∧", "⋅"].includes(ch);
    const isOrOp = ch => ["+", "|", "∨"].includes(ch);
    const isPrefixNot = ch => ["~", "!", "¬"].includes(ch);
    const startsFactor = ch => isVar(ch) || isConst(ch) || ch === "(" || isPrefixNot(ch);

    function parseOr() {
      const xs = [parseAnd()];
      while (isOrOp(peek())) { i++; xs.push(parseAnd()); }
      return O(xs);
    }
    function parseAnd() {
      const xs = [parseUnary()];
      for (;;) {
        if (isAndOp(peek())) { i++; xs.push(parseUnary()); }
        else if (startsFactor(peek())) xs.push(parseUnary());
        else break;
      }
      return A(xs);
    }
    function parseUnary() {
      if (isPrefixNot(peek())) { i++; return N(parseUnary()); }
      let p = parsePrimary();
      while (peek() === "'") { i++; p = N(p); }
      return p;
    }
    function parsePrimary() {
      const ch = peek();
      if (ch === undefined) throw new Error("The expression ends too early. Is something missing after an operator?");
      if (isVar(ch)) { i++; return V(ch.toUpperCase()); }
      if (isConst(ch)) { i++; return { t: "c", v: +ch }; }
      if (ch === "(") {
        i++;
        const e = parseOr();
        if (peek() !== ")") throw new Error("A closing bracket ')' is missing.");
        i++;
        return e;
      }
      throw new Error(`Unexpected "${ch}" at position ${i + 1}. Use letters, + for OR, · or nothing for AND, ' for NOT and brackets.`);
    }
    const tree = parseOr();
    if (i < s.length) throw new Error(`Unexpected "${s[i]}" at position ${i + 1}.`);
    return tree;
  }

  /* ---------- printing (with an optional highlighted node) ---------- */
  function show(node, hl) {
    const P = { o: 1, a: 2, n: 3, v: 3, c: 3 };
    function go(x) {
      let s;
      if (x.t === "v") s = x.n;
      else if (x.t === "c") s = String(x.v);
      else if (x.t === "n") { const c = go(x.a); s = P[x.a.t] === 3 ? c + "'" : `(${c})'`; }
      else if (x.t === "a") {
        const glue = x.xs.some(y => y.t === "c") ? "·" : "";
        s = x.xs.map(y => (P[y.t] < 2 ? `(${go(y)})` : go(y))).join(glue);
      } else s = x.xs.map(go).join(" + ");
      return x === hl ? `<mark>${s}</mark>` : s;
    }
    return go(node);
  }

  function vars(node, set = new Set()) {
    if (node.t === "v") set.add(node.n);
    else if (node.t === "n") vars(node.a, set);
    else if (node.xs) node.xs.forEach(x => vars(x, set));
    return set;
  }
  const hasConst = node => node.t === "c" || (node.t === "n" ? hasConst(node.a) : node.xs ? node.xs.some(hasConst) : false);
  function ev(node, env) {
    switch (node.t) {
      case "v": return env[node.n];
      case "c": return node.v;
      case "n": return 1 - ev(node.a, env);
      case "a": return node.xs.every(x => ev(x, env)) ? 1 : 0;
      default: return node.xs.some(x => ev(x, env)) ? 1 : 0;
    }
  }
  function truth(node, names) {
    const n = names.length, out = [];
    for (let m = 0; m < (1 << n); m++) {
      const env = {};
      names.forEach((v, k) => { env[v] = (m >> (n - 1 - k)) & 1; });
      out.push(ev(node, env));
    }
    return out;
  }

  /* ---------- De Morgan engine: push one complement inward per step ---------- */
  function rewriteOnce(x) {
    if (x.t === "n") {
      const c = x.a;
      if (c.t === "o") { const r = A(c.xs.map(N)); return { node: r, law: "DM1", hl: r, note: `the bar over the sum breaks: each term gets its own bar and + becomes ·` }; }
      if (c.t === "a") { const r = O(c.xs.map(N)); return { node: r, law: "DM2", hl: r, note: `the bar over the product breaks: each factor gets its own bar and · becomes +` }; }
      if (c.t === "n") return { node: c.a, law: "INV", hl: c.a, note: "two bars cancel" };
      if (c.t === "c") { const r = { t: "c", v: 1 - c.v }; return { node: r, law: "CONST", hl: r }; }
      return null;
    }
    if (x.xs) {
      for (let k = 0; k < x.xs.length; k++) {
        const r = rewriteOnce(x.xs[k]);
        if (r) {
          const xs = x.xs.slice(); xs[k] = r.node;
          const node = x.t === "a" ? A(xs) : O(xs);
          return { ...r, node };
        }
      }
    }
    return null;
  }
  // cancel every double bar at once: X'' = X
  function removeDoubles(x) {
    let changed = false;
    function go(y) {
      if (y.t === "n" && y.a.t === "n") { changed = true; return go(y.a.a); }
      if (y.t === "n") { const a = go(y.a); return a === y.a ? y : N(a); }
      if (y.xs) { const xs = y.xs.map(go); return xs.every((z, i) => z === y.xs[i]) ? y : (y.t === "a" ? A(xs) : O(xs)); }
      return y;
    }
    const node = go(x);
    return { node, changed };
  }
  function pushNots(start, maxSteps = 40) {
    const steps = [];
    let cur = start;
    for (let k = 0; k < maxSteps; k++) {
      const d = removeDoubles(cur);
      if (d.changed && k > 0) {           // a double bar appeared: cancel all of them in one step
        cur = d.node;
        steps.push({ ast: cur, law: "INV", note: "every double bar cancels" });
        continue;
      }
      const r = rewriteOnce(cur);
      if (!r) break;
      cur = r.node;
      steps.push({ ast: cur, law: r.law, note: r.note, hl: r.hl });
    }
    return { steps, result: cur };
  }

  /* ---------- K-map based forms ---------- */
  function minterms(tt) { return tt.map((v, m) => (v ? m : -1)).filter(m => m >= 0); }
  function sopAst(terms, names) {
    const n = names.length;
    const prods = terms.map(p => {
      const lits = [];
      names.forEach((nm, k) => {
        const bit = 1 << (n - 1 - k);
        if (p.mask & bit) return;
        lits.push(p.bits & bit ? V(nm) : N(V(nm)));
      });
      return lits.length ? A(lits) : { t: "c", v: 1 };
    });
    return O(prods);
  }
  function posAst(terms, names) {
    const n = names.length;
    const sums = terms.map(p => {
      const lits = [];
      names.forEach((nm, k) => {
        const bit = 1 << (n - 1 - k);
        if (p.mask & bit) return;
        lits.push(p.bits & bit ? N(V(nm)) : V(nm));
      });
      return lits.length ? O(lits) : { t: "c", v: 0 };
    });
    return A(sums);
  }

  /* ---------- circuits ---------- */
  function circuitFromAst(ast, names, outName) {
    const gates = [], memo = {};
    let k = 0;
    const add = (type, src) => {
      const key = type + ":" + src.join(",");
      if (memo[key]) return memo[key];
      const id = "q" + (++k);
      gates.push([id, type, src]);
      memo[key] = id;
      return id;
    };
    const chunk = (type, src) => {
      while (src.length > 8) src = [add(type, src.slice(0, 8)), ...src.slice(8)];
      return src;
    };
    function build(x) {
      if (x.t === "v") return x.n;
      if (x.t === "n") {
        const c = x.a;
        if (c.t === "a") return add("nand", chunk("and", c.xs.map(build)));
        if (c.t === "o") return add("nor", chunk("or", c.xs.map(build)));
        return add("not", [build(c)]);
      }
      return add(x.t === "a" ? "and" : "or", chunk(x.t === "a" ? "and" : "or", x.xs.map(build)));
    }
    let out = build(ast);
    if (names.includes(out)) out = add("buf", [out]);
    return { name: "", inputs: names, gates, outputs: [[outName, out]], exprs: {}, labels: { "F'": "Complement" } };
  }

  // NAND–NAND from a sum of products (terms: list of literal lists)
  function nandCircuit(terms, names) {
    const gates = [], inv = {};
    let k = 0;
    const nand = src => { const id = "q" + (++k); gates.push([id, "nand", src]); return id; };
    const not = v => inv[v] || (inv[v] = nand([v, v]));
    const lit = L => (L.t === "v" ? L.n : not(L.a.n));            // the signal for a literal
    const outs = terms.map(lits => {
      if (lits.length === 1) {                                     // a lone literal x: the outer NAND needs x'
        const L = lits[0];
        return L.t === "v" ? not(L.n) : L.a.n;
      }
      return nand(lits.map(lit));
    });
    const y = nand(outs.length === 1 ? [outs[0], outs[0]] : outs);
    return { name: "", inputs: names, gates, outputs: [["F", y]], exprs: {} };
  }
  // NOR–NOR from a product of sums
  function norCircuit(sums, names) {
    const gates = [], inv = {};
    let k = 0;
    const nor = src => { const id = "q" + (++k); gates.push([id, "nor", src]); return id; };
    const not = v => inv[v] || (inv[v] = nor([v, v]));
    const lit = L => (L.t === "v" ? L.n : not(L.a.n));
    const outs = sums.map(lits => {
      if (lits.length === 1) { const L = lits[0]; return L.t === "v" ? not(L.n) : L.a.n; }
      return nor(lits.map(lit));
    });
    const y = nor(outs.length === 1 ? [outs[0], outs[0]] : outs);
    return { name: "", inputs: names, gates, outputs: [["F", y]], exprs: {} };
  }
  const litsOf = (x, t) => (x.t === t ? x.xs : [x]);
  const gateCount = c => (c ? c.gates.filter(g => g[1] !== "buf").length : 0);

  /* ---------- conversions ---------- */
  const MODES = [
    { key: "dm", label: "Break the bars (De Morgan)" },
    { key: "comp", label: "Complement F'" },
    { key: "nand", label: "NAND only" },
    { key: "nor", label: "NOR only" },
    { key: "simp", label: "Simplify (K-map)" },
    { key: "pos", label: "SOP ⇄ POS" },
  ];

  function convert(ast, names, mode) {
    const tt = truth(ast, names);
    const ones = minterms(tt);
    const isConst = ones.length === 0 || ones.length === tt.length;
    const r = names.length >= 2 ? KMap.solve(names.length, ones, [], names) : null;
    const sop = isConst ? { t: "c", v: ones.length ? 1 : 0 } : r ? sopAst(r.sop.terms, names) : (tt[1] ? V(names[0]) : N(V(names[0])));
    const pos = isConst ? { t: "c", v: ones.length ? 1 : 0 } : r ? posAst(r.pos.terms, names) : sop;
    const given = { ast, law: "GIVEN", target: "F", lhs: "F" };
    const out = { steps: [], circuit: null, tt, target: "F", note: "" };

    if (mode === "dm") {
      const { steps, result } = pushNots(ast);
      out.steps = [given, ...steps.map(s => ({ ...s, target: "F", lhs: "F" }))];
      out.result = result;
      if (!hasConst(result)) out.circuit = circuitFromAst(result, names, "F");
      const c1 = steps.filter(s => s.law === "DM1").length, c2 = steps.filter(s => s.law === "DM2").length;
      out.note = steps.length
        ? `Used De Morgan's 1st theorem ${c1} time${c1 === 1 ? "" : "s"} and the 2nd theorem ${c2} time${c2 === 1 ? "" : "s"}. Now no bar covers more than a single letter.`
        : "No bar covers a sum or a product here, so there is nothing to break. Try (AB + C)', or switch to Complement F' to see De Morgan at work.";
      return out;
    }

    if (mode === "comp") {
      const start = N(ast);
      const { steps, result } = pushNots(start);
      out.steps = [given, { ast: start, law: "GIVEN", target: "Fc", lhs: "F'", note: "complement both sides: put one bar over the whole expression" },
                   ...steps.map(s => ({ ...s, target: "Fc", lhs: "F'" }))];
      out.target = "Fc";
      out.result = result;
      if (!hasConst(result)) out.circuit = circuitFromAst(result, names, "F'");
      out.note = steps.length ? `${steps.filter(s => s.law === "DM1").length} × De Morgan's 1st theorem, ${steps.filter(s => s.law === "DM2").length} × De Morgan's 2nd theorem, ${steps.filter(s => s.law === "INV").length} × involution.` : "There was nothing to complement step by step.";
      return out;
    }

    if (isConst) {
      out.steps = [given, { ast: sop, law: "KMAP", target: "F", lhs: "F", note: "the function is constant" }];
      out.note = `F is always ${ones.length ? 1 : 0}: no gates are needed, tie the output to ${ones.length ? "+5 V" : "0 V"}.`;
      return out;
    }

    if (mode === "simp") {
      out.steps = [given];
      if (show(sop) !== show(ast)) out.steps.push({ ast: sop, law: "KMAP", target: "F", lhs: "F", note: `group the 1s: ${r ? r.sop.terms.length : 1} group(s)` });
      out.result = sop;
      out.circuit = circuitFromAst(sop, names, "F");
      out.kmap = r;
      out.note = "The K-map gives the simplest sum of products (fewest terms, then fewest literals).";
      return out;
    }

    if (mode === "nand") {
      const terms = litsOf(sop, "o").map(t => litsOf(t, "a"));
      const dbl = N(N(sop));
      const dm = N(A(litsOf(sop, "o").map(N)));
      const tiedNeeded = terms.some(t => t.length > 1 && t.some(L => L.t === "n")) || terms.some(t => t.length === 1 && t[0].t === "v") || terms.length === 1;
      out.steps = [given];
      if (show(sop) !== show(ast)) out.steps.push({ ast: sop, law: "KMAP", target: "F", lhs: "F", note: "start from the minimal sum of products" });
      out.steps.push({ ast: dbl, law: "INV", target: "F", lhs: "F", note: "complement twice: nothing changes", hl: dbl });
      out.steps.push({ ast: dm, law: "DM1", target: "F", lhs: "F", note: "on the inner complement: the bar over the sum becomes a bar over each product", hl: dm.a });
      const nm = L => (L.t === "v" ? L.n : `NAND(${L.a.n}, ${L.a.n})`);
      const inner = terms.map(t => (t.length === 1 ? (t[0].t === "v" ? `NAND(${t[0].n}, ${t[0].n})` : t[0].a.n) : `NAND(${t.map(nm).join(", ")})`));
      out.steps.push({ text: `NAND( ${inner.length === 1 ? inner[0] + ", " + inner[0] : inner.join(", ")} )`, law: "GATES", lhs: "F",
                       note: "each (product)' is a NAND gate and the outer bar over the product of those is one more NAND" });
      if (tiedNeeded) out.steps.push({ text: "X' = (X · X)' = NAND(X, X)", law: "IDEM", lhs: "inverter", note: "complemented inputs and single-input stages use a NAND with both inputs tied" });
      out.circuit = nandCircuit(terms, names);
      out.result = sop;
      out.note = "Any sum of products becomes a NAND–NAND circuit: double complement, then De Morgan's 1st theorem.";
      return out;
    }

    if (mode === "nor") {
      const sums = litsOf(pos, "a").map(s => litsOf(s, "o"));
      const dbl = N(N(pos));
      const dm = N(O(litsOf(pos, "a").map(N)));
      const tiedNeeded = sums.some(s => s.length > 1 && s.some(L => L.t === "n")) || sums.some(s => s.length === 1 && s[0].t === "v") || sums.length === 1;
      out.steps = [given];
      if (show(pos) !== show(ast)) out.steps.push({ ast: pos, law: "KMAP", target: "F", lhs: "F", note: "start from the minimal product of sums (group the 0s)" });
      out.steps.push({ ast: dbl, law: "INV", target: "F", lhs: "F", note: "complement twice: nothing changes", hl: dbl });
      out.steps.push({ ast: dm, law: "DM2", target: "F", lhs: "F", note: "on the inner complement: the bar over the product becomes a bar over each sum", hl: dm.a });
      const nm = L => (L.t === "v" ? L.n : `NOR(${L.a.n}, ${L.a.n})`);
      const inner = sums.map(s => (s.length === 1 ? (s[0].t === "v" ? `NOR(${s[0].n}, ${s[0].n})` : s[0].a.n) : `NOR(${s.map(nm).join(", ")})`));
      out.steps.push({ text: `NOR( ${inner.length === 1 ? inner[0] + ", " + inner[0] : inner.join(", ")} )`, law: "GATES", lhs: "F",
                       note: "each (sum)' is a NOR gate and the outer bar over the sum of those is one more NOR" });
      if (tiedNeeded) out.steps.push({ text: "X' = (X + X)' = NOR(X, X)", law: "IDEM", lhs: "inverter", note: "complemented inputs and single-input stages use a NOR with both inputs tied" });
      out.circuit = norCircuit(sums, names);
      out.result = pos;
      out.note = "Any product of sums becomes a NOR–NOR circuit: double complement, then De Morgan's 2nd theorem.";
      return out;
    }

    // SOP ⇄ POS: group the 0s to get F' as a sum of products, then complement it with De Morgan
    const zeros = tt.map((v, m) => (v ? -1 : m)).filter(m => m >= 0);
    const rz = KMap.solve(names.length, zeros, [], names);
    const fc = sopAst(rz.sop.terms, names);
    const start = N(fc);
    const { steps, result } = pushNots(start);
    out.steps = [given,
      { ast: sop, law: "KMAP", target: "F", lhs: "F", note: "minimal SOP: group the 1s" },
      { ast: fc, law: "KMAP", target: "Fc", lhs: "F'", note: "group the 0s instead: this is the complement F' as a sum of products" },
      { ast: start, law: "INV", target: "F", lhs: "F", note: "F = (F')': complement both sides" },
      ...steps.map(s => ({ ...s, target: "F", lhs: "F" }))];
    out.result = result;
    out.circuit = circuitFromAst(result, names, "F");
    out.note = "The POS comes from the 0s: F' is read from the 0s as a sum of products, and De Morgan's theorems turn (F')' into a product of sums.";
    return out;
  }

  /* ---------- workspace ---------- */
  const EXAMPLES = ["(A + B)'", "(AB)'", "(AB + C)'", "((A + B)C)'", "(A'B + C)'", "AB + CD", "A'B + AB'", "AB + A'C + BC", "(A + B)(A' + C)"];
  const bl = { src: "(AB + C)'", mode: "dm", view: "result", bits: [], upto: Infinity, tracing: false };
  let traceTimer = null;

  function html() {
    return `
      <div class="bl">
        <div class="box bl-input">
          <div class="sl-head">Type a Boolean expression <span>(up to ${MAX_VARS} variables)</span></div>
          <form id="blForm" class="bl-form">
            <input id="blExpr" class="bl-expr" value="${esc(bl.src)}" spellcheck="false" autocomplete="off" aria-label="Boolean expression">
            <button class="btn primary" type="submit">Convert</button>
          </form>
          <p class="km-hint">Write OR as <b>+</b>, AND as <b>·</b> or just side by side (AB), NOT as <b>'</b> after a letter or bracket, e.g. <b>(A + B)'</b>.</p>
          <div class="bl-ex">${EXAMPLES.map(e => `<button class="chip" type="button" data-ex="${esc(e)}">${esc(e)}</button>`).join("")}</div>
          <div id="blErr" class="fault-banner fault-bad" hidden></div>
        </div>

        <div class="bl-modes mode-toggle" id="blModes">
          ${MODES.map(m => `<button type="button" data-m="${m.key}">${m.label}</button>`).join("")}
        </div>

        <div class="km-layout">
          <div class="km-main">
            <div class="box">
              <div class="sl-head">Step-by-step conversion <span>(the law used is named at every step)</span></div>
              <div id="blSteps"></div>
              <p id="blNote" class="bl-note"></p>
            </div>
            <div class="canvas-wrap sl-stage">
              <div class="toolbar">
                <div class="tb-group">
                  <span class="lab-views-lbl">Circuit of:</span>
                  <div class="mode-toggle" id="blView">
                    <button type="button" data-v="given">As typed</button>
                    <button type="button" data-v="result">After conversion</button>
                  </div>
                </div>
                <span id="blCount" class="km-hint" style="margin:0"></span>
              </div>
              <div id="blDiagram" class="ll-diagram"></div>
              <div id="blInputs" class="sl-switches"></div>
              <p class="km-hint" style="text-align:center">Click an input to change it. <span class="ll-key hi">green = 1</span> <span class="ll-key lo">grey = 0</span> <span class="ll-key unk">dashed = not reached yet</span></p>
            </div>
            <div class="box ll-trace">
              <div class="tr-head">
                <div class="sl-head" style="margin:0">How the inputs travel through the gates</div>
                <div class="tb-group">
                  <button id="blTrPlay" class="btn primary" type="button"></button>
                  <button id="blTrPrev" class="btn" type="button" title="Previous level">◀</button>
                  <span id="blTrLvl" class="tr-lvlname"></span>
                  <button id="blTrNext" class="btn" type="button" title="Next level">▶</button>
                  <button id="blTrAll" class="btn" type="button">Show all</button>
                </div>
              </div>
              <div id="blTrace"></div>
            </div>
          </div>
          <div class="km-sidecol">
            <div class="box">
              <div class="sl-head">De Morgan's theorems</div>
              <div class="dm-card"><b>1st theorem</b><span class="dm-rule">(X + Y)' = X' · Y'</span>
                <small>Break the bar over a <b>sum</b>: every term gets a bar, + becomes ·. A NOR gate equals a bubbled AND.</small></div>
              <div class="dm-card"><b>2nd theorem</b><span class="dm-rule">(X · Y)' = X' + Y'</span>
                <small>Break the bar over a <b>product</b>: every factor gets a bar, · becomes +. A NAND gate equals a bubbled OR.</small></div>
              <p class="km-hint">Memory aid: <b>break the line, change the sign</b>. Some books swap the numbering; the rules are the same.</p>
            </div>
            <div class="box">
              <div class="sl-head">Truth table</div>
              <div class="ll-tablewrap"><table id="blTable" class="sl-table"></table></div>
              <div id="blCanon" class="bl-canon"></div>
            </div>
            <div class="box" id="blKmapBox" hidden>
              <div class="sl-head">K-map</div>
              <div id="blKmap"></div>
            </div>
          </div>
        </div>
      </div>`;
  }

  let model = null;   // parsed state for the current expression and mode

  function compute() {
    const ast = parse(bl.src);
    const names = [...vars(ast)].sort();
    if (!names.length) throw new Error("Use at least one variable (a letter).");
    if (names.length > MAX_VARS) throw new Error(`This expression uses ${names.length} variables (${names.join(", ")}). Please use at most ${MAX_VARS}.`);
    const conv = convert(ast, names, bl.mode);
    const given = hasConst(ast) ? null : circuitFromAst(ast, names, "F");
    return { ast, names, conv, given };
  }

  function update() {
    if (!el("blSteps")) return;
    el("blModes").querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.m === bl.mode));
    try {
      model = compute();
      el("blErr").hidden = true;
    } catch (e) {
      el("blErr").hidden = false;
      el("blErr").textContent = "⚠️ " + e.message;
      return;
    }
    const { ast, names, conv, given } = model;
    if (bl.bits.length !== names.length) bl.bits = names.map(() => 0);
    const ttF = conv.tt, ttFc = ttF.map(v => 1 - v);

    // steps, each checked against the truth table it should match
    el("blSteps").innerHTML = `<ol class="derive">${conv.steps.map((s, i) => {
      const expr = s.ast ? show(s.ast, s.hl) : esc(s.text);
      let check = "";
      if (s.ast) {
        const want = s.target === "Fc" ? ttFc : ttF;
        const ok = truth(s.ast, names).every((v, k) => v === want[k]);
        check = `<span class="dv-ok ${ok ? "" : "bad"}" title="${ok ? "Same truth table as " + (s.target === "Fc" ? "F'" : "F") : "Truth table differs"}">${ok ? "✓" : "✗"}</span>`;
      }
      return `<li><span class="dv-num">${i + 1}</span>
        <span class="dv-expr">${s.lhs} = ${expr}</span>
        ${LogicLab.lawChip(s.law)} ${check}
        ${s.note ? `<small class="dv-note">${esc(s.note)}</small>` : ""}</li>`;
    }).join("")}</ol>
    <p class="km-hint"><mark>Highlighted</mark> = the part that changed in that step. ✓ = this line has the same truth table as ${conv.target === "Fc" && bl.mode === "comp" ? "F' (the complement)" : "F"}.</p>`;
    el("blNote").textContent = conv.note;

    // truth table and canonical forms
    const n = names.length;
    const showFc = bl.mode === "comp";
    el("blTable").innerHTML = `<thead><tr><th>m</th>${names.map(v => `<th>${v}</th>`).join("")}<th class="ll-oh">F</th>${showFc ? `<th class="ll-oh">F'</th>` : ""}</tr></thead><tbody>${ttF.map((v, m) => {
      const bits = names.map((_, k) => (m >> (n - 1 - k)) & 1);
      const cur = bits.every((b, k) => b === bl.bits[k]);
      return `<tr class="${cur ? "hi" : ""}" data-m="${m}"><td class="km-mi">${m}</td>${bits.map(b => `<td>${b}</td>`).join("")}<td class="${v ? "y1" : "y0"}">${v}</td>${showFc ? `<td class="${v ? "y0" : "y1"}">${1 - v}</td>` : ""}</tr>`;
    }).join("")}</tbody>`;
    el("blTable").querySelectorAll("tr[data-m]").forEach(tr => {
      tr.onclick = () => { const m = +tr.dataset.m; bl.bits = names.map((_, k) => (m >> (n - 1 - k)) & 1); update(); };
    });
    const ones = minterms(ttF), zeros = ttF.map((v, m) => (v ? -1 : m)).filter(m => m >= 0);
    el("blCanon").innerHTML = `<div class="km-ans"><span>Minterms</span><b>F = Σm(${ones.join(", ") || "–"})</b></div>
      <div class="km-ans"><span>Maxterms</span><b>F = ΠM(${zeros.join(", ") || "–"})</b></div>`;

    // K-map (simplify and SOP/POS modes)
    const showK = (bl.mode === "simp" || bl.mode === "pos") && n >= 2;
    el("blKmapBox").hidden = !showK;
    if (showK) {
      const r = KMap.solve(n, ones, [], names);
      const side = bl.mode === "pos" ? r.pos : r.sop;
      const groups = side.terms.map((p, i) => ({ cells: r.covers(p), color: KMap.GROUP_COLORS[i % KMap.GROUP_COLORS.length] }));
      el("blKmap").innerHTML = KMap.svg({ n, names, vals: ttF, groups, cell: 46 })
        + `<div class="ll-kmexpr">F = ${bl.mode === "pos" ? r.pos.html : r.sop.html}</div>
           <p class="km-hint">${bl.mode === "pos" ? "Groups of 0s give the sum terms of the POS." : "Groups of 1s give the product terms of the SOP."}</p>`;
    }

    // circuit of the given expression or of the converted one
    const circuit = bl.view === "given" ? given : conv.circuit || given;
    el("blView").querySelectorAll("button").forEach(b => {
      b.classList.toggle("active", b.dataset.v === (circuit === given ? "given" : "result"));
      b.disabled = b.dataset.v === "given" ? !given : !conv.circuit;
    });
    const label = { dm: "bars broken, AND/OR/NOT", comp: "F' with AND/OR/NOT", nand: "NAND gates only", nor: "NOR gates only", simp: "minimal AND–OR", pos: "OR–AND (product of sums)" }[bl.mode];
    el("blCount").textContent = `As typed: ${given ? gateCount(given) + " gates" : "–"}  ·  After conversion (${label}): ${conv.circuit ? gateCount(conv.circuit) + " gates" : "–"}`;
    if (!circuit) {
      el("blDiagram").innerHTML = `<p class="sc-empty" style="padding:30px">${esc(conv.note || "No circuit to draw for a constant.")}</p>`;
      el("blInputs").innerHTML = ""; el("blTrace").innerHTML = "";
      return;
    }
    const lv = LogicLab.levels(circuit);
    const maxL = Math.max(...circuit.gates.map(g => lv[g[0]]));
    const upto = Math.min(bl.upto, maxL);
    el("blDiagram").innerHTML = LogicLab.diagram(circuit, bl.bits, true, upto);
    el("blDiagram").querySelectorAll(".ll-in.click").forEach(g => { g.onclick = () => { bl.bits[+g.dataset.i] ^= 1; update(); }; });
    el("blInputs").innerHTML = names.map((v, i) => `<button type="button" class="btn sl-sw ${bl.bits[i] ? "on" : ""}" data-i="${i}">${v} = <b>${bl.bits[i]}</b></button>`).join("");
    el("blInputs").querySelectorAll("button").forEach(b => { b.onclick = () => { bl.bits[+b.dataset.i] ^= 1; update(); }; });
    el("blTrace").innerHTML = LogicLab.traceHtml(circuit, bl.bits, upto);
    el("blTrLvl").textContent = upto >= maxL ? `All ${maxL} level${maxL > 1 ? "s" : ""}` : upto === 0 ? "Inputs only" : `Level ${upto} of ${maxL}`;
    el("blTrPlay").textContent = bl.tracing ? "❚❚ Pause" : "▶ Trace the signal";
    el("blTrPrev").disabled = upto <= 0;
    el("blTrNext").disabled = upto >= maxL;
  }

  function currentMaxLevel() {
    if (!model) return 0;
    const c = bl.view === "given" ? model.given : model.conv.circuit || model.given;
    if (!c) return 0;
    const lv = LogicLab.levels(c);
    return Math.max(...c.gates.map(g => lv[g[0]]));
  }

  function setTracing(p) {
    bl.tracing = p;
    clearInterval(traceTimer); traceTimer = null;
    if (!p) return;
    bl.upto = 0;
    traceTimer = setInterval(() => {
      if (!el("blDiagram")) { setTracing(false); return; }
      if (bl.upto >= currentMaxLevel()) { setTracing(false); bl.upto = Infinity; update(); return; }
      bl.upto += 1;
      update();
    }, 1100);
  }

  function mount() {
    if (!el("blForm")) return;
    el("blForm").onsubmit = e => { e.preventDefault(); bl.src = el("blExpr").value; bl.upto = Infinity; setTracing(false); update(); };
    el("blModes").querySelectorAll("button").forEach(b => {
      b.onclick = () => { bl.mode = b.dataset.m; bl.view = "result"; bl.upto = Infinity; setTracing(false); update(); };
    });
    el("blView").querySelectorAll("button").forEach(b => {
      b.onclick = () => { bl.view = b.dataset.v; bl.upto = Infinity; setTracing(false); update(); };
    });
    document.querySelectorAll(".bl-ex .chip").forEach(b => {
      b.onclick = () => { bl.src = b.dataset.ex; el("blExpr").value = bl.src; bl.upto = Infinity; setTracing(false); update(); };
    });
    el("blTrPlay").onclick = () => { setTracing(!bl.tracing); update(); };
    el("blTrPrev").onclick = () => { setTracing(false); bl.upto = Math.max(0, Math.min(bl.upto, currentMaxLevel()) - 1); update(); };
    el("blTrNext").onclick = () => { setTracing(false); bl.upto = Math.min(currentMaxLevel(), Math.min(bl.upto, currentMaxLevel()) + 1); update(); };
    el("blTrAll").onclick = () => { setTracing(false); bl.upto = Infinity; update(); };
    update();
  }

  function snapshot() {
    if (!model) return { expression: bl.src, mode: bl.mode };
    return { expression: show(model.ast), mode: MODES.find(m => m.key === bl.mode).label,
             steps: model.conv.steps.map(s => `${s.lhs} = ${s.ast ? show(s.ast).replace(/<\/?mark>/g, "") : s.text}  [${LogicLab.LAWS[s.law].name}]`) };
  }

  // testing helpers
  function complementSteps(src) {
    const ast = parse(src);
    return pushNots(N(ast)).steps.map(s => [show(s.ast).replace(/<\/?mark>/g, ""), s.law]);
  }

  window.BoolLab = { html, mount, snapshot, parse, show, truth, convert, complementSteps, vars };
})();