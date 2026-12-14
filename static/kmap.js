/* kmap.js - Karnaugh map solver, K-map drawing and the K-Map Lab.
   Exposes window.KMap:
     solve(n, ones, dcs, names) -> { sop, pos, covers(term), ones, zeros, dcs }
         sop / pos: { terms, primes, essential, html, text }  (minimal answer for the 1s / the 0s)
     svg({ n, names, vals, groups, mark, cell, click }) -> SVG of the map with groups drawn on it
     GROUP_COLORS, html(), mount(), snapshot()
   A term (group) is a cube { bits, mask }: a 1 in mask means that variable changes inside the group
   and drops out. Variable names[k] is bit (n - 1 - k) of the cell number, so A is the most significant bit. */
(function () {
  "use strict";
  const el = id => document.getElementById(id);
  const GROUP_COLORS = ["#f87171", "#60a5fa", "#34d399", "#fbbf24", "#c084fc", "#f472b6", "#22d3ee", "#fb923c"];
  const NAMES = ["A", "B", "C", "D"];
  const popcount = x => { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; };
  const isDc = v => v === 2 || v === "x" || v === "X";
  const byNum = (a, b) => a - b;
  const keyOf = p => p.bits + ":" + p.mask;

  /* ---------- solver ---------- */
  function coversOf(n, p) {
    const out = [];
    for (let m = 0; m < (1 << n); m++) if ((m & ~p.mask) === p.bits) out.push(m);
    return out;
  }

  // Quine-McCluskey: keep merging cubes that differ in one variable; cubes that never merge are prime.
  function primeImplicants(cells) {
    let cur = cells.map(m => ({ bits: m, mask: 0 }));
    const primes = new Map();
    while (cur.length) {
      const used = new Set(), next = new Map();
      for (let i = 0; i < cur.length; i++) {
        for (let j = i + 1; j < cur.length; j++) {
          const a = cur[i], b = cur[j];
          if (a.mask !== b.mask) continue;
          const d = a.bits ^ b.bits;
          if (d && !(d & (d - 1))) {
            const p = { bits: a.bits & ~d, mask: a.mask | d };
            next.set(keyOf(p), p);
            used.add(i); used.add(j);
          }
        }
      }
      cur.forEach((p, i) => { if (!used.has(i)) primes.set(keyOf(p), p); });
      cur = [...next.values()];
    }
    return [...primes.values()];
  }

  // Exact minimum cover of the required cells: fewest groups, then fewest literals.
  function minimalCover(n, req, primes) {
    const cov = primes.map(p => coversOf(n, p));
    const lits = primes.map(p => n - popcount(p.mask));
    const essential = new Set();
    req.forEach(m => {
      const c = primes.map((_, i) => i).filter(i => cov[i].includes(m));
      if (c.length === 1) essential.add(c[0]);
    });
    let best = null;
    function search(chosen, unc, l) {
      if (best && (chosen.length > best.n || (chosen.length === best.n && l >= best.l))) return;
      if (!unc.length) { best = { n: chosen.length, l, set: chosen.slice() }; return; }
      if (best && chosen.length + 1 > best.n) return;
      // branch on the uncovered cell that the fewest groups can cover
      let pick = unc[0], fewest = Infinity;
      unc.forEach(m => {
        const k = primes.reduce((s, _, i) => s + (cov[i].includes(m) ? 1 : 0), 0);
        if (k < fewest) { fewest = k; pick = m; }
      });
      const cands = primes.map((_, i) => i).filter(i => cov[i].includes(pick))
        .sort((a, b) => cov[b].length - cov[a].length || lits[a] - lits[b] || a - b);
      cands.forEach(i => search([...chosen, i], unc.filter(m => !cov[i].includes(m)), l + lits[i]));
    }
    const start = [...essential];
    const unc = req.filter(m => !start.some(i => cov[i].includes(m)));
    search(start, unc, start.reduce((s, i) => s + lits[i], 0));
    return { chosen: best ? best.set : [], essential };
  }

  // bigger groups first; equal sizes in textbook order (A before B, A' before A)
  const sortTerms = (n, terms) => terms.slice().sort((a, b) =>
    popcount(b.mask) - popcount(a.mask) || a.mask - b.mask || a.bits - b.bits);

  // literals of a term: SOP reads a group of 1s (0 -> X'), POS reads a group of 0s (1 -> X')
  function literals(p, names, kind) {
    const n = names.length, out = [];
    names.forEach((nm, k) => {
      const bit = 1 << (n - 1 - k);
      if (p.mask & bit) return;
      const one = (p.bits & bit) !== 0;
      out.push({ name: nm, bar: kind === "sop" ? !one : one });
    });
    return out;
  }
  const litHtml = L => (L.bar ? `<span class="ov">${L.name}</span>` : L.name);
  const litText = L => L.name + (L.bar ? "'" : "");

  function termStr(p, names, kind, html) {
    const ls = literals(p, names, kind), f = html ? litHtml : litText;
    if (kind === "sop") return ls.length ? ls.map(f).join("") : "1";
    if (!ls.length) return "0";
    return ls.length === 1 ? f(ls[0]) : "(" + ls.map(f).join(" + ") + ")";
  }
  function exprStr(terms, names, kind, html, colors) {
    if (!terms.length) return kind === "sop" ? "0" : "1";
    const parts = terms.map((p, i) => {
      const t = termStr(p, names, kind, html);
      return colors ? `<span style="color:${colors[i % colors.length]};font-weight:800">${t}</span>` : t;
    });
    return parts.join(kind === "sop" ? " + " : (html ? "" : " · "));
  }

  function solve(n, ones, dcs, names) {
    names = names || NAMES.slice(0, n);
    const all = 1 << n;
    const inRange = m => Number.isInteger(m) && m >= 0 && m < all;
    ones = [...new Set(ones)].filter(inRange).sort(byNum);
    dcs = [...new Set(dcs || [])].filter(m => inRange(m) && !ones.includes(m)).sort(byNum);
    const zeros = [];
    for (let m = 0; m < all; m++) if (!ones.includes(m) && !dcs.includes(m)) zeros.push(m);

    const side = (req, kind) => {
      const primes = req.length
        ? sortTerms(n, primeImplicants([...req, ...dcs].sort(byNum)).filter(p => coversOf(n, p).some(m => req.includes(m))))
        : [];
      const cover = req.length ? minimalCover(n, req, primes) : { chosen: [], essential: new Set() };
      const terms = sortTerms(n, cover.chosen.map(i => primes[i]));
      const essential = new Set([...cover.essential].map(i => keyOf(primes[i])));
      return {
        kind, terms, primes, essential,
        html: exprStr(terms, names, kind, true),
        text: exprStr(terms, names, kind, false),
        literals: terms.reduce((s, p) => s + n - popcount(p.mask), 0),
      };
    };
    return { n, names, ones, dcs, zeros, sop: side(ones, "sop"), pos: side(zeros, "pos"), covers: p => coversOf(n, p) };
  }

  /* ---------- drawing ---------- */
  const GRAY = { 1: [0, 1], 2: [0, 1, 3, 2] };
  const split = n => { const rv = n === 4 ? 2 : 1; return { rv, cv: n - rv }; };
  let clipId = 0;

  // contiguous runs of grid positions; a group that wraps gives two runs, open at the map edges
  function runs(pos, len) {
    pos = [...new Set(pos)].sort(byNum);
    const out = [];
    pos.forEach(p => {
      const r = out[out.length - 1];
      if (r && p === r[1] + 1) r[1] = p; else out.push([p, p]);
    });
    if (out.length === 2 && out[0][0] === 0 && out[1][1] === len - 1) {
      return [[out[0][0], out[0][1], true, false], [out[1][0], out[1][1], false, true]];
    }
    return out.map(([a, b]) => [a, b, false, false]);
  }

  function svg(o) {
    const n = o.n, names = o.names || NAMES.slice(0, n), c = o.cell || 52;
    const { rv, cv } = split(n);
    const rg = GRAY[rv], cg = GRAY[cv];
    // o.lits = "sop" | "pos": write what each Gray code means beside it
    // (SOP: 0 → A', 1 → A, read as a product; POS: 0 → A, 1 → A', read as a sum)
    const L = o.lits ? 132 : 76, T = o.lits ? 84 : 66;
    const mapW = cg.length * c, mapH = rg.length * c;
    const W = L + mapW + 20, H = T + mapH + 20;
    const code = (v, b) => v.toString(2).padStart(b, "0");
    const at = m => ({ i: rg.indexOf(m >> cv), j: cg.indexOf(m & ((1 << cv) - 1)) });
    const id = "kmclip" + (++clipId);
    let s = `<defs><clipPath id="${id}"><rect x="${L}" y="${T}" width="${mapW}" height="${mapH}"/></clipPath></defs>`;

    // corner: row variables below the diagonal, column variables above it
    s += `<line class="km-diag" x1="${L - 58}" y1="${T - 52}" x2="${L}" y2="${T}"/>`;
    s += `<text class="km-var" x="${L - 40}" y="${T - 4}" text-anchor="middle">${names.slice(0, rv).join("")}</text>`;
    s += `<text class="km-var" x="${L - 12}" y="${T - 38}" text-anchor="middle">${names.slice(rv).join("")}</text>`;
    cg.forEach((g, j) => { s += `<text class="km-code" x="${L + j * c + c / 2}" y="${T - 10}" text-anchor="middle">${code(g, cv)}</text>`; });
    rg.forEach((g, i) => { s += `<text class="km-code" x="${L - 10}" y="${T + i * c + c / 2 + 4}" text-anchor="end">${code(g, rv)}</text>`; });
    if (o.lits) {
      const lit = (g, bits, vars) => vars.map((v, k) => {
        const one = (g >> (bits - 1 - k)) & 1;
        return o.lits === "pos" ? (one ? v + "'" : v) : (one ? v : v + "'");
      }).join(o.lits === "pos" ? " + " : "");
      cg.forEach((g, j) => { s += `<text class="km-lit" x="${L + j * c + c / 2}" y="${T - 27}" text-anchor="middle">${lit(g, cv, names.slice(rv))}</text>`; });
      rg.forEach((g, i) => { s += `<text class="km-lit" x="${L - 10 - 8 * rv - 8}" y="${T + i * c + c / 2 + 4}" text-anchor="end">${lit(g, rv, names.slice(0, rv))}</text>`; });
    }

    // cells
    for (let m = 0; m < (1 << n); m++) {
      const { i, j } = at(m), x = L + j * c, y = T + i * c, v = o.vals ? o.vals[m] : 0;
      const cls = isDc(v) ? "dc" : v ? "one" : "zero";
      s += `<g class="km-cell ${cls}${o.click ? " click" : ""}" data-m="${m}">`
        + `<rect x="${x}" y="${y}" width="${c}" height="${c}"/>`
        + `<text class="km-idx" x="${x + 5}" y="${y + 12}">${m}</text>`
        + `<text class="km-val" x="${x + c / 2}" y="${y + c / 2 + 7}" text-anchor="middle">${isDc(v) ? "X" : v ? 1 : 0}</text></g>`;
    }

    // groups: one rounded outline per piece, inset a little more for each group so overlaps stay visible
    (o.groups || []).forEach((g, k) => {
      if (!g.cells || !g.cells.length) return;
      const ins = Math.min(c / 2 - 6, 4 + (k % 4) * 4);
      const rows = runs(g.cells.map(m => at(m).i), rg.length);
      const cols = runs(g.cells.map(m => at(m).j), cg.length);
      const faded = o.focus !== undefined && o.focus !== null && o.focus !== k;
      rows.forEach(([r0, r1, rOpen0, rOpen1]) => cols.forEach(([c0, c1, cOpen0, cOpen1]) => {
        const x0 = cOpen0 ? L - c : L + c0 * c + ins, x1 = cOpen1 ? L + mapW + c : L + (c1 + 1) * c - ins;
        const y0 = rOpen0 ? T - c : T + r0 * c + ins, y1 = rOpen1 ? T + mapH + c : T + (r1 + 1) * c - ins;
        s += `<rect class="km-group" clip-path="url(#${id})" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="12"`
          + ` style="stroke:${g.color};fill:${g.color}${faded ? ";opacity:.18" : ""}"/>`;
      }));
    });

    if (o.mark !== undefined && o.mark !== null && o.mark >= 0 && o.mark < (1 << n)) {
      const { i, j } = at(o.mark);
      s += `<rect class="km-mark" x="${L + j * c + 2}" y="${T + i * c + 2}" width="${c - 4}" height="${c - 4}" rx="6"/>`;
    }
    return `<svg class="km-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${n}-variable Karnaugh map">${s}</svg>`;
  }

  /* ---------- K-Map Lab ---------- */
  const EXAMPLES = [
    { label: "2 var: A + B", n: 2, form: "min", terms: "1, 2, 3", dcs: "" },
    { label: "3 var: wrap-around", n: 3, form: "min", terms: "0, 2, 4, 6", dcs: "" },
    { label: "3 var: maxterms", n: 3, form: "max", terms: "0, 1, 2", dcs: "" },
    { label: "Four corners", n: 4, form: "min", terms: "0, 2, 8, 10", dcs: "" },
    { label: "Wrap-around", n: 4, form: "min", terms: "4, 6, 12, 14", dcs: "" },
    { label: "Minterms + don't cares", n: 4, form: "min", terms: "1, 3, 7, 11, 15", dcs: "0, 2, 5" },
    { label: "Maxterms + don't cares", n: 4, form: "max", terms: "0, 3, 4, 7, 8, 12", dcs: "1, 11" },
    { label: "XOR checkerboard", n: 4, form: "min", terms: "1, 2, 4, 7, 8, 11, 13, 14", dcs: "" },
  ];
  const lab = { n: 4, form: "min", view: "sop", terms: "0, 2, 5, 7, 8, 10, 13, 15", dcs: "", vals: null, err: "", focus: null };

  function parseList(str, n, what) {
    const all = 1 << n, out = [];
    (str || "").split(/[\s,;]+/).filter(Boolean).forEach(t => {
      if (!/^\d+$/.test(t)) throw new Error(`"${t}" in ${what} is not a cell number. Type numbers separated by commas, e.g. 0, 2, 5.`);
      const m = +t;
      if (m >= all) throw new Error(`${what}: ${m} is too big. With ${n} variables the cells are 0 to ${all - 1}.`);
      if (!out.includes(m)) out.push(m);
    });
    return out.sort(byNum);
  }

  // turn the typed lists into the map (1 / 0 / 2 = don't care for every cell)
  function apply() {
    try {
      const terms = parseList(lab.terms, lab.n, lab.form === "min" ? "Minterms" : "Maxterms");
      const dcs = parseList(lab.dcs, lab.n, "Don't cares");
      const both = terms.filter(m => dcs.includes(m));
      if (both.length) throw new Error(`Cell ${both.join(", ")} is in both lists. A cell is either a ${lab.form === "min" ? "minterm" : "maxterm"} or a don't care, not both.`);
      const vals = new Array(1 << lab.n).fill(lab.form === "min" ? 0 : 1);
      terms.forEach(m => { vals[m] = lab.form === "min" ? 1 : 0; });
      dcs.forEach(m => { vals[m] = 2; });
      lab.vals = vals;
      lab.err = "";
    } catch (e) {
      lab.err = e.message;
      if (!lab.vals || lab.vals.length !== 1 << lab.n) lab.vals = new Array(1 << lab.n).fill(0);
    }
  }
  // write the lists back from the map (after a cell click)
  function fromVals() {
    const want = lab.form === "min" ? 1 : 0;
    lab.terms = lab.vals.map((v, m) => (v === want ? m : -1)).filter(m => m >= 0).join(", ");
    lab.dcs = lab.vals.map((v, m) => (v === 2 ? m : -1)).filter(m => m >= 0).join(", ");
    lab.err = "";
  }

  function html() {
    return `
      <div class="km">
        <div class="box">
          <div class="toolbar" style="flex-wrap:wrap;gap:10px">
            <div class="tb-group"><span class="lab-views-lbl">Variables:</span>
              <div class="mode-toggle" id="kmN">${[2, 3, 4].map(k => `<button type="button" data-n="${k}">${k} (${NAMES.slice(0, k).join(", ")})</button>`).join("")}</div></div>
            <div class="tb-group"><span class="lab-views-lbl">Enter as:</span>
              <div class="mode-toggle" id="kmForm">
                <button type="button" data-f="min">Minterms Σm (F = 1)</button>
                <button type="button" data-f="max">Maxterms ΠM (F = 0)</button></div></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px">
            <label class="km-in"><span id="kmTermsLbl">Minterms</span><input id="kmTerms" spellcheck="false" autocomplete="off"></label>
            <label class="km-in">Don't cares d( ) (optional)<input id="kmDcs" spellcheck="false" autocomplete="off" placeholder="e.g. 5, 11"></label>
          </div>
          <p class="km-hint">Type cell numbers separated by commas, or click the cells on the map: each click goes 0 → 1 → X → 0.
            Switching between minterms and maxterms keeps your numbers and reads them the other way.</p>
          <div class="bl-ex" id="kmEx">${EXAMPLES.map((e, i) => `<button class="chip" type="button" data-ex="${i}">${e.label}</button>`).join("")}</div>
          <div id="kmErr" class="fault-banner fault-bad" hidden></div>
        </div>

        <div class="km-layout">
          <div class="km-main">
            <div class="canvas-wrap">
              <div class="toolbar">
                <div class="tb-group"><span class="lab-views-lbl">Show groups for:</span>
                  <div class="mode-toggle" id="kmView">
                    <button type="button" data-v="sop">SOP: group the 1s</button>
                    <button type="button" data-v="pos">POS: group the 0s</button></div></div>
                <span id="kmCheck" class="km-hint" style="margin:0"></span>
              </div>
              <div class="km-mapwrap">
                <div><div id="kmMap"></div><div id="kmMapExpr" class="ll-kmexpr km-expr"></div></div>
                <div class="km-side-ctrl" id="kmGroups"></div>
              </div>
            </div>
            <div class="box">
              <div class="sl-head">Truth table</div>
              <div class="ll-tablewrap"><table id="kmTable" class="sl-table km-table"></table></div>
              <p class="km-hint">Pick each row: <b>1</b> = minterm (m), <b>0</b> = maxterm (M), <b>X</b> = don't care (d). The map and answer update at once.</p>
            </div>
            <div class="box">
              <div class="sl-head">Prime implicants <span id="kmPiHead"></span></div>
              <div class="ll-tablewrap"><table id="kmPrimes" class="sl-table km-ptable"></table></div>
              <p class="km-hint">A prime implicant is a group that cannot be made any bigger. ★ Essential: it is the only group covering some cell, so every minimal answer must use it.</p>
            </div>
          </div>
          <div class="km-sidecol">
            <div class="box">
              <div class="sl-head">Answer</div>
              <div id="kmCanon"></div>
              <div id="kmMin"></div>
            </div>
            <div class="box km-learn">
              <div class="sl-head">Grouping rules</div>
              <p>1. A group holds only 1s (SOP) or only 0s (POS). Don't cares (X) may join either.</p>
              <p>2. A group is a rectangle of 1, 2, 4, 8 or 16 cells.</p>
              <p>3. Make every group as large as possible, and use as few groups as possible. Groups may overlap.</p>
              <p>4. The edges wrap: left meets right, top meets bottom, and the four corners are neighbours.</p>
              <p>5. Use an X only when it makes a group bigger. An X never needs to be covered.</p>
              <p>6. Read a group: a variable that changes inside it drops out. SOP: stays 1 → A, stays 0 → A'. POS: stays 0 → A, stays 1 → A'.</p>
            </div>
          </div>
        </div>
      </div>`;
  }

  function solved() {
    const names = NAMES.slice(0, lab.n);
    const ones = [], dcs = [];
    lab.vals.forEach((v, m) => { if (v === 1) ones.push(m); else if (v === 2) dcs.push(m); });
    return solve(lab.n, ones, dcs, names);
  }

  // set one row directly from the truth table: 1 = minterm, 0 = maxterm, 2 = don't care
  function setVal(m, v) {
    lab.vals[m] = v;
    fromVals();
    el("kmTerms").value = lab.terms;
    el("kmDcs").value = lab.dcs;
    update();
  }

  function cycle(m) {
    lab.vals[m] = (lab.vals[m] + 1) % 3;      // 0 -> 1 -> X -> 0
    fromVals();
    el("kmTerms").value = lab.terms;
    el("kmDcs").value = lab.dcs;
    update();
  }

  function update() {
    if (!el("kmMap")) return;
    const n = lab.n, names = NAMES.slice(0, n);
    el("kmN").querySelectorAll("button").forEach(b => b.classList.toggle("active", +b.dataset.n === n));
    el("kmForm").querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.f === lab.form));
    el("kmView").querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.v === lab.view));
    el("kmTermsLbl").textContent = lab.form === "min" ? "Minterms Σm( ): cells where F = 1" : "Maxterms ΠM( ): cells where F = 0";
    el("kmErr").hidden = !lab.err;
    el("kmErr").textContent = lab.err ? "⚠️ " + lab.err : "";

    const r = solved(), side = r[lab.view], sop = lab.view === "sop";
    const colors = GROUP_COLORS;
    const groups = side.terms.map((p, i) => ({ cells: r.covers(p), color: colors[i % colors.length] }));
    el("kmMap").innerHTML = svg({ n, names, vals: lab.vals, groups, cell: 58, click: true, focus: lab.focus, lits: lab.view });
    el("kmMap").querySelectorAll(".km-cell.click").forEach(g => { g.onclick = () => cycle(+g.dataset.m); });
    el("kmMapExpr").innerHTML = `F = ${exprStr(side.terms, names, lab.view, true, colors)}`;

    // check the answer against every row of the truth table
    const covered = new Set(side.terms.flatMap(p => r.covers(p)));
    const ok = lab.vals.every((v, m) => v === 2 || (sop ? (v === 1) === covered.has(m) : (v === 0) === covered.has(m)));
    el("kmCheck").innerHTML = ok ? `✓ Checked against all ${1 << n} rows of the truth table` : `<span style="color:var(--bad)">✗ Does not match the truth table</span>`;

    // one card per group: which cells, which variables drop out, the term it gives
    el("kmGroups").innerHTML = side.terms.length ? side.terms.map((p, i) => {
      const cells = r.covers(p), dropped = names.filter((_, k) => p.mask & (1 << (n - 1 - k)));
      const xs = cells.filter(m => lab.vals[m] === 2);
      return `<div class="km-ans" data-g="${i}" style="grid-template-columns:18px 1fr;cursor:default">
          <span class="km-swatch" style="background:${colors[i % colors.length]}"></span>
          <b class="km-expr">${termStr(p, names, lab.view, true)}</b>
          <small>Group of ${cells.length}: cells ${cells.join(", ")}.
            ${dropped.length ? `${dropped.join(" and ")} change${dropped.length === 1 ? "s" : ""} inside, so ${dropped.length === 1 ? "it drops" : "they drop"} out.` : "A single cell: nothing drops out."}
            ${xs.length ? ` Uses don't care${xs.length > 1 ? "s" : ""} ${xs.join(", ")}.` : ""}</small></div>`;
    }).join("") + `<p class="km-hint">Hover a group to pick it out on the map.</p>`
      : `<p class="km-hint">${sop ? "There are no 1s to group, so F = 0." : "There are no 0s to group, so F = 1."}</p>`;
    el("kmGroups").querySelectorAll("[data-g]").forEach(d => {
      d.onmouseenter = () => { lab.focus = +d.dataset.g; redrawMap(r, groups); };
      d.onmouseleave = () => { lab.focus = null; redrawMap(r, groups); };
    });

    // canonical forms and both minimal answers
    const dTxt = r.dcs.length ? ` + d(${r.dcs.join(", ")})` : "";
    el("kmCanon").innerHTML = `<div class="km-ans"><span>Minterms</span><b>F = Σm(${r.ones.join(", ") || "–"})${dTxt}</b></div>
      <div class="km-ans"><span>Maxterms</span><b>F = ΠM(${r.zeros.join(", ") || "–"})${dTxt}</b></div>`;
    const row = (kind, title, s) => `<div class="km-ans km-min ${lab.view === kind ? "on" : ""}" data-v="${kind}" style="cursor:pointer">
        <span>${title}</span><b class="km-expr">F = ${s.html}</b>
        <small>${s.terms.length} group${s.terms.length === 1 ? "" : "s"}, ${s.literals} literal${s.literals === 1 ? "" : "s"}</small></div>`;
    el("kmMin").innerHTML = row("sop", "Minimal SOP", r.sop) + row("pos", "Minimal POS", r.pos)
      + `<p class="km-hint">Both answers give the same F. Click one to see its groups on the map.</p>`;
    el("kmMin").querySelectorAll("[data-v]").forEach(d => { d.onclick = () => { lab.view = d.dataset.v; lab.focus = null; update(); }; });

    // prime implicant table for the side being shown
    const used = new Set(side.terms.map(keyOf));
    el("kmPiHead").textContent = sop ? "(groups of 1s)" : "(groups of 0s)";
    el("kmPrimes").innerHTML = side.primes.length
      ? `<thead><tr><th>Group</th><th>Cells</th><th>Essential</th><th>In the answer</th></tr></thead><tbody>${side.primes.map(p =>
          `<tr><td class="km-expr">${termStr(p, names, lab.view, true)}</td><td>${r.covers(p).join(", ")}</td>
           <td>${side.essential.has(keyOf(p)) ? "★" : ""}</td><td>${used.has(keyOf(p)) ? "✓" : ""}</td></tr>`).join("")}</tbody>`
      : `<tbody><tr><td>No ${sop ? "1s" : "0s"} to group.</td></tr></tbody>`;

    // truth table
    // each row: pick 1 (minterm m), 0 (maxterm M) or X (don't care) with its own button
    const pick = (m, v) => [[1, "1"], [0, "0"], [2, "X"]].map(([val, txt]) =>
      `<button type="button" class="km-pick${v === val ? " on v" + val : ""}" data-m="${m}" data-v="${val}" title="${val === 1 ? "Minterm: F = 1" : val === 0 ? "Maxterm: F = 0" : "Don't care"}">${txt}</button>`).join("");
    el("kmTable").innerHTML = `<thead><tr><th>#</th>${names.map(v => `<th>${v}</th>`).join("")}<th class="ll-oh">F</th><th>Term</th></tr></thead><tbody>${lab.vals.map((v, m) =>
      `<tr><td class="km-mi">${m}</td>${names.map((_, k) => `<td>${(m >> (n - 1 - k)) & 1}</td>`).join("")}
       <td class="km-picks">${pick(m, v)}</td>
       <td class="${v === 2 ? "dc" : v ? "y1" : "y0"}">${v === 2 ? "d" + m : v ? "m" + m : "M" + m}</td></tr>`).join("")}</tbody>`;
    el("kmTable").querySelectorAll(".km-pick").forEach(b => { b.onclick = () => setVal(+b.dataset.m, +b.dataset.v); });
  }

  function redrawMap(r, groups) {
    const names = NAMES.slice(0, lab.n);
    el("kmMap").innerHTML = svg({ n: lab.n, names, vals: lab.vals, groups, cell: 58, click: true, focus: lab.focus, lits: lab.view });
    el("kmMap").querySelectorAll(".km-cell.click").forEach(g => { g.onclick = () => cycle(+g.dataset.m); });
  }

  function mount() {
    if (!el("kmMap")) return;
    apply();
    el("kmTerms").value = lab.terms;
    el("kmDcs").value = lab.dcs;
    el("kmTerms").oninput = () => { lab.terms = el("kmTerms").value; apply(); update(); };
    el("kmDcs").oninput = () => { lab.dcs = el("kmDcs").value; apply(); update(); };
    el("kmN").querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        const n = +b.dataset.n;
        if (n === lab.n) return;
        const ex = EXAMPLES.find(e => e.n === n && e.form === lab.form) || EXAMPLES.find(e => e.n === n);
        load(ex);
      };
    });
    el("kmForm").querySelectorAll("button").forEach(b => {
      b.onclick = () => { lab.form = b.dataset.f; lab.view = lab.form === "min" ? "sop" : "pos"; lab.focus = null; apply(); update(); };
    });
    el("kmView").querySelectorAll("button").forEach(b => { b.onclick = () => { lab.view = b.dataset.v; lab.focus = null; update(); }; });
    el("kmEx").querySelectorAll("[data-ex]").forEach(b => { b.onclick = () => load(EXAMPLES[+b.dataset.ex]); });
    update();
  }

  function load(ex) {
    Object.assign(lab, { n: ex.n, form: ex.form, view: ex.form === "min" ? "sop" : "pos", terms: ex.terms, dcs: ex.dcs, focus: null });
    lab.vals = null;
    apply();
    el("kmTerms").value = lab.terms;
    el("kmDcs").value = lab.dcs;
    update();
  }

  function snapshot() {
    if (!lab.vals) apply();
    const r = solved();
    return {
      variables: lab.n, entered_as: lab.form === "min" ? "minterms" : "maxterms",
      minterms: r.ones, maxterms: r.zeros, dont_cares: r.dcs,
      showing: lab.view === "sop" ? "SOP (groups of 1s)" : "POS (groups of 0s)",
      minimal_sop: "F = " + r.sop.text, minimal_pos: "F = " + r.pos.text,
      error: lab.err || undefined,
    };
  }

  window.KMap = { solve, svg, GROUP_COLORS, html, mount, snapshot };
})();
