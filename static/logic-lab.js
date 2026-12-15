/* logic-lab.js - gate-level logic circuit simulator.
   Each circuit is a list of gates. The page lays the gates out in columns by logic level,
   routes the wires around the gates, and colours every wire by its live logic value.
   A trace mode sends the inputs through the circuit one gate level at a time, and circuits
   that come from an algebraic identity show the derivation with the law used at every step.
   Exposes window.LogicLab:
     html(ids)  -> workspace markup showing the circuits whose ids are listed
     mount()    -> wire up events (call after html() is in the DOM)
     snapshot() -> small state object for the AI tutor
     diagram(idOrCircuit, inputBits, interactive, upto) -> SVG of one circuit
     traceHtml(circuit, bits, upto), deriveHtml(steps), lawChip(key), LAWS, levels(circuit)
*/
(function () {
  "use strict";

  const el = id => document.getElementById(id);

  /* ---------- laws used in derivations ---------- */
  const LAWS = {
    GIVEN: { name: "Given", rule: "" },
    SOP:   { name: "From the truth table", rule: "one term per row where the output is 1" },
    DM1:   { name: "De Morgan's 1st theorem", rule: "(X + Y)' = X' · Y'", hint: "The complement of a sum is the product of the complements. A NOR gate is an AND gate with inverted inputs (a bubbled AND)." },
    DM2:   { name: "De Morgan's 2nd theorem", rule: "(X · Y)' = X' + Y'", hint: "The complement of a product is the sum of the complements. A NAND gate is an OR gate with inverted inputs (a bubbled OR)." },
    INV:   { name: "Involution (double complement)", rule: "(X')' = X", hint: "Inverting twice gives back the original signal." },
    IDEM:  { name: "Idempotent law", rule: "X · X = X,  X + X = X", hint: "Tying both inputs of a gate together." },
    COMP:  { name: "Complement law", rule: "X + X' = 1,  X · X' = 0" },
    IDENT: { name: "Identity law", rule: "X · 1 = X,  X + 0 = X" },
    NULL:  { name: "Null (annulment) law", rule: "X + 1 = 1,  X · 0 = 0" },
    ABS:   { name: "Absorption law", rule: "X + XY = X" },
    DIST:  { name: "Distributive law", rule: "X(Y + Z) = XY + XZ" },
    DIST2: { name: "Distributive law (2nd form)", rule: "X + YZ = (X + Y)(X + Z)" },
    XOR:   { name: "XOR definition", rule: "X ⊕ Y = X'Y + XY'" },
    XNOR:  { name: "XNOR definition", rule: "(X ⊕ Y)' = X'Y' + XY" },
    CONST: { name: "Complement of a constant", rule: "0' = 1,  1' = 0" },
    KMAP:  { name: "K-map simplification", rule: "group adjacent 1s (SOP) or 0s (POS)" },
    CHESS: { name: "K-map checkerboard", rule: "no two 1s are adjacent, so nothing groups", hint: "A checkerboard K-map is the fingerprint of XOR / XNOR: the expression cannot be shortened by grouping, so it is built from XOR gates instead." },
    GATES: { name: "Read the gates", rule: "each (…)' of a product is a NAND, of a sum is a NOR" },
  };

  function lawChip(key) {
    const L = LAWS[key] || { name: key, rule: "" };
    const dm = key === "DM1" || key === "DM2" ? " dm" : "";
    return `<span class="law-chip${dm}" title="${L.hint || L.rule}">${L.name}${L.rule ? ` <i>${L.rule}</i>` : ""}</span>`;
  }

  function deriveHtml(steps, lhs = "Y") {
    return `<ol class="derive">${steps.map((s, i) => `
      <li><span class="dv-num">${i + 1}</span>
        <span class="dv-expr">${s.lhs ? s.lhs + " =" : i === 0 ? lhs + " =" : "="} ${s.e}</span>
        ${lawChip(s.law)}
        ${s.note ? `<small class="dv-note">${s.note}</small>` : ""}</li>`).join("")}</ol>
      <p class="km-hint">Some textbooks number De Morgan's theorems the other way round. The rule shown in each chip is what matters.</p>`;
  }

  /* ---------- circuit catalogue ----------
     gates: [id, type, [sources]]; a source is an input name or another gate id.
     outputs: [name, gate id]. Gates are listed in evaluation order. Gates may have 1 to 8 inputs.
     law: true marks a circuit whose outputs L and R must always be equal.
     derive: algebra steps [{ lhs, e, law, note }] shown under "Why it works". */
  const CIRCUITS = {
    /* basic gates */
    g_and: { group: "Basic gates", name: "AND gate", inputs: ["A", "B"], gates: [["g1", "and", ["A", "B"]]], outputs: [["Y", "g1"]],
      exprs: { Y: "Y = A · B" }, about: "The output is 1 only when every input is 1, like two switches in series.", ics: "7408 (quad 2-input AND)" },
    g_or: { group: "Basic gates", name: "OR gate", inputs: ["A", "B"], gates: [["g1", "or", ["A", "B"]]], outputs: [["Y", "g1"]],
      exprs: { Y: "Y = A + B" }, about: "The output is 1 when at least one input is 1, like two switches in parallel.", ics: "7432 (quad 2-input OR)" },
    g_not: { group: "Basic gates", name: "NOT gate (inverter)", inputs: ["A"], gates: [["g1", "not", ["A"]]], outputs: [["Y", "g1"]],
      exprs: { Y: "Y = A'" }, about: "The output is the opposite of the input. The small circle (bubble) means 'invert'.", ics: "7404 (hex inverter)" },
    g_nand: { group: "Basic gates", name: "NAND gate", inputs: ["A", "B"], gates: [["g1", "nand", ["A", "B"]]], outputs: [["Y", "g1"]],
      exprs: { Y: "Y = (A · B)' = A' + B'" }, about: "AND followed by NOT: the output is 0 only when both inputs are 1. By De Morgan's 2nd theorem it is also an OR of the inverted inputs.", ics: "7400 (quad 2-input NAND)" },
    g_nor: { group: "Basic gates", name: "NOR gate", inputs: ["A", "B"], gates: [["g1", "nor", ["A", "B"]]], outputs: [["Y", "g1"]],
      exprs: { Y: "Y = (A + B)' = A' · B'" }, about: "OR followed by NOT: the output is 1 only when both inputs are 0. By De Morgan's 1st theorem it is also an AND of the inverted inputs.", ics: "7402 (quad 2-input NOR)" },
    g_xor: { group: "Basic gates", name: "XOR gate", inputs: ["A", "B"], gates: [["g1", "xor", ["A", "B"]]], outputs: [["Y", "g1"]],
      exprs: { Y: "Y = A ⊕ B = A'B + AB'" }, about: "Exclusive OR: the output is 1 when the inputs are different.", ics: "7486 (quad 2-input XOR)" },
    g_xnor: { group: "Basic gates", name: "XNOR gate", inputs: ["A", "B"], gates: [["g1", "xnor", ["A", "B"]]], outputs: [["Y", "g1"]],
      exprs: { Y: "Y = (A ⊕ B)' = A'B' + AB" }, about: "Exclusive NOR: the output is 1 when the inputs are equal. It is the 1-bit equality detector.", ics: "74266, or a 7486 followed by a 7404" },

    /* Boolean laws: L is the left side, R the right side */
    law_dm1: { group: "Boolean laws (L = left side, R = right side)", name: "De Morgan's 1st theorem: (A + B)' = A'·B'", law: true, inputs: ["A", "B"],
      gates: [["n1", "nor", ["A", "B"]], ["i1", "not", ["A"]], ["i2", "not", ["B"]], ["a1", "and", ["i1", "i2"]]],
      outputs: [["L", "n1"], ["R", "a1"]], exprs: { L: "L = (A + B)'", R: "R = A' · B'" },
      about: "A NOR gate and an AND gate with inverted inputs give the same output on every row. That is why a NOR is drawn as a 'bubbled AND'.",
      derive: [{ e: "(A + B)'", law: "GIVEN" }, { e: "A' · B'", law: "DM1", note: "Break the bar over the sum and change + into ·" }],
      ics: "L: 7402.  R: 7404 + 7408" },
    law_dm2: { group: "Boolean laws (L = left side, R = right side)", name: "De Morgan's 2nd theorem: (A·B)' = A' + B'", law: true, inputs: ["A", "B"],
      gates: [["n1", "nand", ["A", "B"]], ["i1", "not", ["A"]], ["i2", "not", ["B"]], ["o1", "or", ["i1", "i2"]]],
      outputs: [["L", "n1"], ["R", "o1"]], exprs: { L: "L = (A · B)'", R: "R = A' + B'" },
      about: "A NAND gate and an OR gate with inverted inputs give the same output on every row. That is why a NAND is drawn as a 'bubbled OR'.",
      derive: [{ e: "(A · B)'", law: "GIVEN" }, { e: "A' + B'", law: "DM2", note: "Break the bar over the product and change · into +" }],
      ics: "L: 7400.  R: 7404 + 7432" },
    law_dm3: { group: "Boolean laws (L = left side, R = right side)", name: "De Morgan for 3 variables: (A + B + C)' = A'B'C'", law: true, inputs: ["A", "B", "C"],
      gates: [["n1", "nor", ["A", "B", "C"]], ["i1", "not", ["A"]], ["i2", "not", ["B"]], ["i3", "not", ["C"]], ["a1", "and", ["i1", "i2", "i3"]]],
      outputs: [["L", "n1"], ["R", "a1"]], exprs: { L: "L = (A + B + C)'", R: "R = A' · B' · C'" },
      about: "De Morgan's theorems work for any number of variables: break the bar and change every + into ·.",
      derive: [{ e: "(A + B + C)'", law: "GIVEN" }, { e: "((A + B) + C)'", law: "GIVEN", note: "group two of the terms" },
               { e: "(A + B)' · C'", law: "DM1" }, { e: "A' · B' · C'", law: "DM1", note: "apply it again to (A + B)'" }],
      ics: "L: 7427 (3-input NOR).  R: 7404 + 7411 (3-input AND)" },
    law_abs: { group: "Boolean laws (L = left side, R = right side)", name: "Absorption: A + AB = A", law: true, inputs: ["A", "B"],
      gates: [["a1", "and", ["A", "B"]], ["o1", "or", ["A", "a1"]], ["b1", "buf", ["A"]]],
      outputs: [["L", "o1"], ["R", "b1"]], exprs: { L: "L = A + A·B", R: "R = A" },
      about: "Whenever AB = 1, A is already 1, so the AB term never changes the result. B has no effect at all.",
      derive: [{ e: "A + AB", law: "GIVEN" }, { e: "A·1 + AB", law: "IDENT" }, { e: "A(1 + B)", law: "DIST", note: "factor out A" },
               { e: "A · 1", law: "NULL", note: "1 + B = 1" }, { e: "A", law: "IDENT" }],
      ics: "L: 7408 + 7432.  R: just a wire" },
    law_red: { group: "Boolean laws (L = left side, R = right side)", name: "Redundant literal: A + A'B = A + B", law: true, inputs: ["A", "B"],
      gates: [["i1", "not", ["A"]], ["a1", "and", ["i1", "B"]], ["o1", "or", ["A", "a1"]], ["o2", "or", ["A", "B"]]],
      outputs: [["L", "o1"], ["R", "o2"]], exprs: { L: "L = A + A'B", R: "R = A + B" },
      about: "The A' in the second term is redundant: when A = 1 the output is already 1, so the second term only matters when A = 0, where A' = 1.",
      derive: [{ e: "A + A'B", law: "GIVEN" }, { e: "(A + A')(A + B)", law: "DIST2" }, { e: "1 · (A + B)", law: "COMP" }, { e: "A + B", law: "IDENT" }],
      ics: "L: 7404 + 7408 + 7432.  R: 7432" },
    law_comb: { group: "Boolean laws (L = left side, R = right side)", name: "Combining: AB + AB' = A", law: true, inputs: ["A", "B"],
      gates: [["i1", "not", ["B"]], ["a1", "and", ["A", "B"]], ["a2", "and", ["A", "i1"]], ["o1", "or", ["a1", "a2"]], ["b1", "buf", ["A"]]],
      outputs: [["L", "o1"], ["R", "b1"]], exprs: { L: "L = AB + AB'", R: "R = A" },
      about: "This is exactly what a K-map group of two does: the variable that changes inside the group (B) drops out.",
      derive: [{ e: "AB + AB'", law: "GIVEN" }, { e: "A(B + B')", law: "DIST", note: "factor out A" }, { e: "A · 1", law: "COMP" }, { e: "A", law: "IDENT" }],
      ics: "L: 7404 + 7408 + 7432.  R: just a wire" },
    law_dist: { group: "Boolean laws (L = left side, R = right side)", name: "Distributive: A(B + C) = AB + AC", law: true, inputs: ["A", "B", "C"],
      gates: [["o1", "or", ["B", "C"]], ["a1", "and", ["A", "o1"]], ["a2", "and", ["A", "B"]], ["a3", "and", ["A", "C"]], ["o2", "or", ["a2", "a3"]]],
      outputs: [["L", "a1"], ["R", "o2"]], exprs: { L: "L = A(B + C)", R: "R = AB + AC" },
      about: "Multiplying out works just like ordinary algebra. The left side needs 2 gates, the right side needs 3: factoring saves hardware.",
      derive: [{ e: "A(B + C)", law: "GIVEN" }, { e: "AB + AC", law: "DIST" }],
      ics: "L: 7432 + 7408.  R: 7408 + 7432" },

    /* NAND as a universal gate */
    u_nand_not: { group: "NAND as a universal gate", name: "NOT from NAND (inputs tied)", inputs: ["A"],
      gates: [["g1", "nand", ["A", "A"]]], outputs: [["Y", "g1"]], exprs: { Y: "Y = (A · A)' = A'" },
      about: "Tie both inputs of a NAND together and it becomes an inverter.",
      derive: [{ e: "(A · A)'", law: "GIVEN" }, { e: "A'", law: "IDEM", note: "A · A = A" }], ics: "1 gate of a 7400" },
    u_nand_and: { group: "NAND as a universal gate", name: "AND from NAND (NAND + inverter)", inputs: ["A", "B"],
      gates: [["g1", "nand", ["A", "B"]], ["g2", "nand", ["g1", "g1"]]], outputs: [["Y", "g2"]], exprs: { Y: "Y = ((AB)')' = AB" },
      about: "A NAND followed by a NAND wired as an inverter cancels the inversion and leaves AND.",
      derive: [{ e: "((AB)' · (AB)')'", law: "GIVEN" }, { e: "((AB)')'", law: "IDEM" }, { e: "AB", law: "INV" }], ics: "2 gates of a 7400" },
    u_nand_or: { group: "NAND as a universal gate", name: "OR from NAND (3 gates)", inputs: ["A", "B"],
      gates: [["g1", "nand", ["A", "A"]], ["g2", "nand", ["B", "B"]], ["g3", "nand", ["g1", "g2"]]], outputs: [["Y", "g3"]],
      exprs: { Y: "Y = (A' · B')' = A + B" },
      about: "Invert both inputs, then NAND them. De Morgan's 2nd theorem turns the NAND of inverted inputs into an OR.",
      derive: [{ e: "(A' · B')'", law: "GIVEN", note: "G1 = A', G2 = B', G3 NANDs them" }, { e: "(A')' + (B')'", law: "DM2" }, { e: "A + B", law: "INV" }],
      ics: "3 gates of a 7400" },
    u_nand_nor: { group: "NAND as a universal gate", name: "NOR from NAND (4 gates)", inputs: ["A", "B"],
      gates: [["g1", "nand", ["A", "A"]], ["g2", "nand", ["B", "B"]], ["g3", "nand", ["g1", "g2"]], ["g4", "nand", ["g3", "g3"]]], outputs: [["Y", "g4"]],
      exprs: { Y: "Y = ((A' · B')')' = (A + B)'" },
      about: "Build OR from three NANDs, then invert it with a fourth.",
      derive: [{ e: "((A' · B')')'", law: "GIVEN" }, { e: "A' · B'", law: "INV" }, { e: "(A + B)'", law: "DM1", note: "read right to left: A'·B' = (A + B)'" }],
      ics: "All 4 gates of one 7400" },
    u_nand_xor: { group: "NAND as a universal gate", name: "XOR from 4 NAND gates", inputs: ["A", "B"],
      gates: [["g1", "nand", ["A", "B"]], ["g2", "nand", ["A", "g1"]], ["g3", "nand", ["B", "g1"]], ["g4", "nand", ["g2", "g3"]]], outputs: [["Y", "g4"]],
      exprs: { Y: "Y = A ⊕ B" },
      about: "The classic four-NAND XOR. G1 = (AB)' is shared by G2 and G3.",
      derive: [{ e: "( (A·(AB)')' · (B·(AB)')' )'", law: "GIVEN" },
               { e: "(A·(AB)')'' + (B·(AB)')''", law: "DM2", note: "on the output gate G4" },
               { e: "A·(AB)' + B·(AB)'", law: "INV" },
               { e: "(A + B) · (AB)'", law: "DIST", note: "factor out (AB)'" },
               { e: "(A + B) · (A' + B')", law: "DM2" },
               { e: "AA' + AB' + A'B + BB'", law: "DIST", note: "multiply out" },
               { e: "AB' + A'B", law: "COMP", note: "AA' = BB' = 0" },
               { e: "A ⊕ B", law: "XOR" }],
      ics: "All 4 gates of one 7400" },

    /* NOR as a universal gate */
    u_nor_not: { group: "NOR as a universal gate", name: "NOT from NOR (inputs tied)", inputs: ["A"],
      gates: [["g1", "nor", ["A", "A"]]], outputs: [["Y", "g1"]], exprs: { Y: "Y = (A + A)' = A'" },
      about: "Tie both inputs of a NOR together and it becomes an inverter.",
      derive: [{ e: "(A + A)'", law: "GIVEN" }, { e: "A'", law: "IDEM", note: "A + A = A" }], ics: "1 gate of a 7402" },
    u_nor_or: { group: "NOR as a universal gate", name: "OR from NOR (NOR + inverter)", inputs: ["A", "B"],
      gates: [["g1", "nor", ["A", "B"]], ["g2", "nor", ["g1", "g1"]]], outputs: [["Y", "g2"]], exprs: { Y: "Y = ((A + B)')' = A + B" },
      about: "A NOR followed by a NOR wired as an inverter leaves OR.",
      derive: [{ e: "((A + B)' + (A + B)')'", law: "GIVEN" }, { e: "((A + B)')'", law: "IDEM" }, { e: "A + B", law: "INV" }], ics: "2 gates of a 7402" },
    u_nor_and: { group: "NOR as a universal gate", name: "AND from NOR (3 gates)", inputs: ["A", "B"],
      gates: [["g1", "nor", ["A", "A"]], ["g2", "nor", ["B", "B"]], ["g3", "nor", ["g1", "g2"]]], outputs: [["Y", "g3"]],
      exprs: { Y: "Y = (A' + B')' = A · B" },
      about: "Invert both inputs, then NOR them. De Morgan's 1st theorem turns the NOR of inverted inputs into an AND.",
      derive: [{ e: "(A' + B')'", law: "GIVEN", note: "G1 = A', G2 = B', G3 NORs them" }, { e: "(A')' · (B')'", law: "DM1" }, { e: "A · B", law: "INV" }],
      ics: "3 gates of a 7402" },
    u_nor_nand: { group: "NOR as a universal gate", name: "NAND from NOR (4 gates)", inputs: ["A", "B"],
      gates: [["g1", "nor", ["A", "A"]], ["g2", "nor", ["B", "B"]], ["g3", "nor", ["g1", "g2"]], ["g4", "nor", ["g3", "g3"]]], outputs: [["Y", "g4"]],
      exprs: { Y: "Y = ((A' + B')')' = (A · B)'" },
      about: "Build AND from three NORs, then invert it with a fourth.",
      derive: [{ e: "((A' + B')')'", law: "GIVEN" }, { e: "A' + B'", law: "INV" }, { e: "(A · B)'", law: "DM2", note: "read right to left: A' + B' = (AB)'" }],
      ics: "All 4 gates of one 7402" },
    u_nor_xnor: { group: "NOR as a universal gate", name: "XNOR from 4 NOR gates", inputs: ["A", "B"],
      gates: [["g1", "nor", ["A", "B"]], ["g2", "nor", ["A", "g1"]], ["g3", "nor", ["B", "g1"]], ["g4", "nor", ["g2", "g3"]]], outputs: [["Y", "g4"]],
      exprs: { Y: "Y = (A ⊕ B)'" },
      about: "The mirror image of the four-NAND XOR. With NOR gates the same wiring gives XNOR; add a fifth NOR as an inverter for XOR.",
      derive: [{ e: "( (A + (A + B)')' + (B + (A + B)')' )'", law: "GIVEN" },
               { e: "(A + (A + B)')'' · (B + (A + B)')''", law: "DM1", note: "on the output gate G4" },
               { e: "(A + (A + B)') · (B + (A + B)')", law: "INV" },
               { e: "(A + B)' + AB", law: "DIST2", note: "read right to left with X = (A + B)'" },
               { e: "A'B' + AB", law: "DM1" },
               { e: "(A ⊕ B)'", law: "XNOR" }],
      ics: "All 4 gates of one 7402" },

    /* two-level forms with universal gates */
    sop_andor: { group: "SOP and POS with universal gates", name: "Y = AB + CD as AND–OR", inputs: ["A", "B", "C", "D"],
      gates: [["a1", "and", ["A", "B"]], ["a2", "and", ["C", "D"]], ["o1", "or", ["a1", "a2"]]], outputs: [["Y", "o1"]],
      exprs: { Y: "Y = AB + CD" }, about: "A sum of products built directly: AND gates feed one OR gate. Compare it with the NAND–NAND version.",
      ics: "7408 + 7432 (two IC types)" },
    sop_nand: { group: "SOP and POS with universal gates", name: "Y = AB + CD as NAND–NAND", inputs: ["A", "B", "C", "D"],
      gates: [["g1", "nand", ["A", "B"]], ["g2", "nand", ["C", "D"]], ["g3", "nand", ["g1", "g2"]]], outputs: [["Y", "g3"]],
      exprs: { Y: "Y = ((AB)' · (CD)')' = AB + CD" },
      about: "Replace every gate of an AND–OR circuit with a NAND and it still works. The proof is two steps: double complement, then De Morgan's 1st theorem.",
      derive: [{ e: "AB + CD", law: "GIVEN" }, { e: "((AB + CD)')'", law: "INV", note: "complement twice: nothing changes" },
               { e: "((AB)' · (CD)')'", law: "DM1", note: "on the inner complement" },
               { e: "NAND( NAND(A, B), NAND(C, D) )", law: "GATES" }],
      ics: "3 gates of one 7400 (one IC type)" },
    pos_orand: { group: "SOP and POS with universal gates", name: "Y = (A + B)(C + D) as OR–AND", inputs: ["A", "B", "C", "D"],
      gates: [["o1", "or", ["A", "B"]], ["o2", "or", ["C", "D"]], ["a1", "and", ["o1", "o2"]]], outputs: [["Y", "a1"]],
      exprs: { Y: "Y = (A + B)(C + D)" }, about: "A product of sums built directly: OR gates feed one AND gate. Compare it with the NOR–NOR version.",
      ics: "7432 + 7408 (two IC types)" },
    pos_nor: { group: "SOP and POS with universal gates", name: "Y = (A + B)(C + D) as NOR–NOR", inputs: ["A", "B", "C", "D"],
      gates: [["g1", "nor", ["A", "B"]], ["g2", "nor", ["C", "D"]], ["g3", "nor", ["g1", "g2"]]], outputs: [["Y", "g3"]],
      exprs: { Y: "Y = ((A + B)' + (C + D)')' = (A + B)(C + D)" },
      about: "Replace every gate of an OR–AND circuit with a NOR and it still works: double complement, then De Morgan's 2nd theorem.",
      derive: [{ e: "(A + B)(C + D)", law: "GIVEN" }, { e: "(((A + B)(C + D))')'", law: "INV" },
               { e: "((A + B)' + (C + D)')'", law: "DM2", note: "on the inner complement" },
               { e: "NOR( NOR(A, B), NOR(C, D) )", law: "GATES" }],
      ics: "3 gates of one 7402 (one IC type)" },

    /* adders */
    ha: {
      group: "Adders", name: "Half Adder (XOR + AND)", inputs: ["A", "B"],
      gates: [["x1", "xor", ["A", "B"]], ["a1", "and", ["A", "B"]]],
      outputs: [["S", "x1"], ["C", "a1"]],
      exprs: { S: "S = A ⊕ B = A'B + AB'", C: "C = A · B" },
      about: "Adds two bits. The XOR gives the Sum bit; the AND gives the Carry, which is 1 only for 1 + 1 = 10₂.",
      derive: [{ lhs: "S", e: "A'B + AB'", law: "SOP", note: "Sum is 1 on rows 01 and 10" },
               { e: "A ⊕ B", law: "XOR", note: "1 when the inputs are different: one XOR gate" },
               { lhs: "C", e: "AB", law: "SOP", note: "Carry is 1 only on row 11: one AND gate" }],
      ics: "7486 (XOR) for S, 7408 (AND) for C",
    },
    ha_nand: {
      group: "Adders", name: "Half Adder using NAND only", inputs: ["A", "B"],
      gates: [["g1", "nand", ["A", "B"]], ["g2", "nand", ["A", "g1"]], ["g3", "nand", ["B", "g1"]],
              ["g4", "nand", ["g2", "g3"]], ["g5", "nand", ["g1", "g1"]]],
      outputs: [["S", "g4"], ["C", "g5"]],
      exprs: { S: "S = ((A·(AB)')' · (B·(AB)')')'", C: "C = ((AB)')' = AB" },
      about: "Five NAND gates. G1 makes (AB)'; G2, G3 and G5 build the XOR; G4, with both inputs tied, inverts (AB)' back to AB.",
      derive: [{ lhs: "S", e: "((A·(AB)')' · (B·(AB)')')'", law: "GIVEN", note: "from G2, G3 and G5" },
               { e: "A·(AB)' + B·(AB)'", law: "DM2", note: "then (X')' = X" },
               { e: "(A + B)(A' + B')", law: "DM2", note: "after factoring out (AB)'" },
               { e: "AB' + A'B = A ⊕ B", law: "COMP" },
               { lhs: "C", e: "((AB)' · (AB)')' = ((AB)')' = AB", law: "INV", note: "G4 has both inputs tied, so it inverts G1" }],
      ics: "One 7400 (4 NAND gates) plus one more NAND",
    },
    ha_nor: {
      group: "Adders", name: "Half Adder using NOR only", inputs: ["A", "B"],
      gates: [["n1", "nor", ["A", "A"]], ["n2", "nor", ["B", "B"]], ["n3", "nor", ["A", "B"]],
              ["n4", "nor", ["n1", "n2"]], ["n5", "nor", ["n3", "n4"]]],
      outputs: [["S", "n5"], ["C", "n4"]],
      exprs: { S: "S = ((A + B)' + (A' + B')')'", C: "C = (A' + B')' = AB" },
      about: "Five NOR gates. G1 and G2 make A' and B'; G4 gives C = (A' + B')'; G5 combines G3 = (A + B)' and C into S.",
      derive: [{ lhs: "C", e: "(A' + B')'", law: "GIVEN", note: "from G4" }, { e: "A'' · B'' = AB", law: "DM1" },
               { lhs: "S", e: "((A + B)' + AB)'", law: "GIVEN", note: "from G5" }, { e: "(A + B)'' · (AB)' = (A + B)(A' + B')", law: "DM1", note: "then De Morgan's 2nd on (AB)'" },
               { e: "AB' + A'B = A ⊕ B", law: "COMP" }],
      ics: "One 7402 (4 NOR gates) plus one more NOR",
    },
    fa_ha: {
      group: "Adders", name: "Full Adder (two half adders + OR)", inputs: ["A", "B", "Cin"],
      gates: [["x1", "xor", ["A", "B"]], ["a1", "and", ["A", "B"]], ["x2", "xor", ["x1", "Cin"]],
              ["a2", "and", ["x1", "Cin"]], ["o1", "or", ["a1", "a2"]]],
      outputs: [["S", "x2"], ["Cout", "o1"]],
      exprs: { S: "S = A ⊕ B ⊕ Cin", Cout: "Cout = AB + (A ⊕ B)·Cin" },
      about: "The first half adder adds A and B; the second adds Cin to that sum. Either half adder can produce a carry, so the OR gate combines them.",
      derive: [{ lhs: "S", e: "A'B'Cin + A'BCin' + AB'Cin' + ABCin", law: "SOP", note: "Sum is 1 on rows 1, 2, 4 and 7 (an odd number of 1s)" },
               { e: "A'(B'Cin + BCin') + A(B'Cin' + BCin)", law: "DIST", note: "factor out A' from the first two terms and A from the last two" },
               { e: "A'(B ⊕ Cin) + A(B ⊕ Cin)'", law: "XOR", note: "B'Cin + BCin' = B ⊕ Cin, and B'Cin' + BCin is its complement (XNOR)" },
               { e: "A'X + AX'   with X = B ⊕ Cin", law: "GIVEN", note: "call the bracket X" },
               { e: "A ⊕ X = A ⊕ B ⊕ Cin", law: "XOR" },
               { lhs: "Cout", e: "A'BCin + AB'Cin + ABCin' + ABCin", law: "SOP", note: "Carry is 1 on rows 3, 5, 6 and 7 (two or more 1s)" },
               { e: "AB(Cin' + Cin) + Cin(A'B + AB')", law: "DIST", note: "pair rows 6 and 7, then rows 3 and 5" },
               { e: "AB · 1 + Cin(A ⊕ B)", law: "COMP", note: "Cin' + Cin = 1, and A'B + AB' = A ⊕ B" },
               { e: "AB + Cin(A ⊕ B)", law: "IDENT", note: "this is exactly the two-half-adder circuit: the OR combines AB and Cin(A ⊕ B)" }],
      ics: "7486 (2 XOR), 7408 (2 AND), 7432 (1 OR)",
      fixed: {
        at: { A: [48, 60], B: [48, 104], Cin: [48, 320], x1: [220, 72], a1: [220, 212], x2: [440, 84], a2: [440, 212],
              o1: [590, 270], "out:S": [740, 84], "out:Cout": [740, 270] },
        swap: ["o1"],
        via: { "x1.0": [], "x1.1": [190], "a1.0": [160], "a1.1": [130], "x2.0": [], "x2.1": [380],
               "a2.0": [330], "a2.1": [380], "o1.0": [300], "o1.1": [545], "out:S": [], "out:Cout": [] },
      },
    },
    fa_sop: {
      group: "Adders", name: "Full Adder (K-map SOP form)", inputs: ["A", "B", "Cin"],
      gates: [["x1", "xor", ["A", "B"]], ["x2", "xor", ["x1", "Cin"]], ["a1", "and", ["A", "B"]],
              ["a2", "and", ["B", "Cin"]], ["a3", "and", ["A", "Cin"]], ["o1", "or", ["a1", "a2", "a3"]]],
      outputs: [["S", "x2"], ["Cout", "o1"]],
      exprs: { S: "S = A ⊕ B ⊕ Cin", Cout: "Cout = AB + BCin + ACin" },
      about: "Cout read straight from its K-map: the carry is 1 whenever at least two of A, B and Cin are 1.",
      derive: [{ lhs: "Cout", e: "A'BCin + AB'Cin + ABCin' + ABCin", law: "SOP", note: "minterms 3, 5, 6 and 7" },
               { e: "AB + BCin + ACin", law: "KMAP", note: "three groups of two: cells 6–7 give AB, cells 3–7 give BCin, cells 5–7 give ACin (cell 7 is shared)" },
               { e: "AB + Cin(A ⊕ B)", law: "DIST", note: "the same function as the two-half-adder form; the K-map version needs 3 ANDs and a 3-input OR" },
               { lhs: "S", e: "A ⊕ B ⊕ Cin", law: "XOR", note: "a checkerboard K-map: no groups, so it stays as XORs" }],
      ics: "7486 (2 XOR), 7408 (3 AND), 7432 or 744075 (3-input OR)",
    },

    /* subtractors */
    hs: {
      group: "Subtractors", name: "Half Subtractor", inputs: ["A", "B"],
      gates: [["x1", "xor", ["A", "B"]], ["n1", "not", ["A"]], ["a1", "and", ["n1", "B"]]],
      outputs: [["D", "x1"], ["Bo", "a1"]],
      exprs: { D: "D = A ⊕ B = A'B + AB'", Bo: "Borrow = A' · B" },
      about: "Computes A − B for single bits. A borrow is needed only for 0 − 1, which is why Borrow = A'B.",
      derive: [{ lhs: "D", e: "A'B + AB'", law: "SOP", note: "Difference is 1 on rows 01 and 10" },
               { e: "A ⊕ B", law: "XOR", note: "the same XOR as the half adder's Sum" },
               { lhs: "Borrow", e: "A'B", law: "SOP", note: "a borrow is needed only on row 01 (0 − 1): a NOT on A and an AND" }],
      ics: "7486 (XOR), 7404 (NOT), 7408 (AND)",
    },
    hs_2ic: {
      group: "Subtractors", name: "Half Subtractor (as wired on the breadboard)", inputs: ["A", "B"],
      gates: [["x1", "xor", ["A", "B"]], ["a1", "and", ["x1", "B"]]],
      outputs: [["D", "x1"], ["Bo", "a1"]],
      exprs: { D: "D = A ⊕ B", Bo: "Borrow = (A ⊕ B)·B = A'B" },
      about: "Borrow = (A ⊕ B)·B equals A'B on every row, so the breadboard needs only a 7486 and a 7408.",
      derive: [{ e: "(A ⊕ B)·B", law: "GIVEN" }, { e: "(A'B + AB')·B", law: "XOR" }, { e: "A'BB + AB'B", law: "DIST" },
               { e: "A'B + 0", law: "IDEM", note: "BB = B and B'B = 0" }, { e: "A'B", law: "IDENT" }],
      ics: "7486 (XOR), 7408 (AND)",
    },
    fs: {
      group: "Subtractors", name: "Full Subtractor (two half subtractors + OR)", inputs: ["A", "B", "Bin"],
      gates: [["x1", "xor", ["A", "B"]], ["n1", "not", ["A"]], ["a1", "and", ["n1", "B"]],
              ["x2", "xor", ["x1", "Bin"]], ["n2", "not", ["x1"]], ["a2", "and", ["n2", "Bin"]], ["o1", "or", ["a1", "a2"]]],
      outputs: [["D", "x2"], ["Bout", "o1"]],
      exprs: { D: "D = A ⊕ B ⊕ Bin", Bout: "Bout = A'B + A'Bin + B·Bin = A'B + (A ⊕ B)'·Bin" },
      about: "Computes A − B − Bin. The first half subtractor does A − B; the second subtracts Bin from that difference. The OR gate combines the two borrows.",
      derive: [{ lhs: "D", e: "A'B'Bin + A'BBin' + AB'Bin' + ABBin", law: "SOP", note: "Difference is 1 on rows 1, 2, 4 and 7" },
               { e: "A'(B'Bin + BBin') + A(B'Bin' + BBin)", law: "DIST", note: "factor out A' from the first two terms and A from the last two" },
               { e: "A'(B ⊕ Bin) + A(B ⊕ Bin)'", law: "XOR", note: "B'Bin + BBin' = B ⊕ Bin, and B'Bin' + BBin is its complement (XNOR)" },
               { e: "A'X + AX'   with X = B ⊕ Bin", law: "GIVEN", note: "call the bracket X" },
               { e: "A ⊕ X = A ⊕ B ⊕ Bin", law: "XOR", note: "exactly the same as the full adder's Sum" },
               { lhs: "Bout", e: "A'B'Bin + A'BBin' + A'BBin + ABBin", law: "SOP", note: "Borrow is 1 on rows 1, 2, 3 and 7" },
               { e: "A'B(Bin' + Bin) + Bin(A'B' + AB)", law: "DIST", note: "pair rows 2 and 3, then rows 1 and 7" },
               { e: "A'B · 1 + Bin(A ⊕ B)'", law: "COMP", note: "Bin' + Bin = 1, and A'B' + AB = (A ⊕ B)' (XNOR)" },
               { e: "A'B + Bin(A ⊕ B)'", law: "IDENT", note: "this is the two-half-subtractor circuit: NOT the first XOR, AND it with Bin, then OR with A'B" },
               { e: "A'B + A'Bin + BBin", law: "KMAP", note: "the same function read from the K-map" }],
      ics: "7486 (2 XOR), 7404 (2 NOT), 7408 (2 AND), 7432 (1 OR)",
      fixed: {
        at: { Bin: [48, 40], A: [48, 100], B: [48, 144], x1: [310, 112], n1: [180, 282], a1: [310, 270], x2: [640, 100],
              n2: [520, 188], a2: [640, 200], o1: [760, 258], "out:D": [910, 100], "out:Bout": [910, 258] },
        swap: ["a1", "x2", "o1"],
        via: { "x1.0": [], "x1.1": [284], "n1.0": [130], "a1.0": [], "a1.1": [262], "x2.0": [], "x2.1": [410],
               "n2.0": [490], "a2.0": [], "a2.1": [410, 88, 450, 240, 612], "o1.0": [], "o1.1": [728], "out:D": [], "out:Bout": [] },
      },
    },
    addsub1: {
      group: "Subtractors", name: "1-bit Adder/Subtractor (mode M)", inputs: ["A", "B", "M"],
      gates: [["bx", "xor", ["B", "M"]], ["x1", "xor", ["A", "bx"]], ["s1", "xor", ["x1", "M"]],
              ["a1", "and", ["A", "bx"]], ["a2", "and", ["x1", "M"]], ["o1", "or", ["a1", "a2"]]],
      outputs: [["S", "s1"], ["Cout", "o1"]],
      exprs: { S: "S = A ⊕ (B ⊕ M) ⊕ M", Cout: "Cout = A(B ⊕ M) + (A ⊕ B ⊕ M)·M" },
      about: "M = 0 adds A + B. M = 1 subtracts: the XOR inverts B and M also enters as the carry-in, so the circuit computes A + B' + 1 = A − B (2's complement). In subtract mode Cout = 1 means no borrow.",
      ics: "7486 (XOR) + one full adder; for 4 bits, four XORs + a 7483",
    },

    /* parity: 3-bit message, as in the video */
    pg3_even: {
      group: "Parity", name: "Even Parity Generator (3-bit)", inputs: ["A", "B", "C"],
      gates: [["x1", "xor", ["A", "B"]], ["x2", "xor", ["x1", "C"]]],
      outputs: [["P", "x2"]],
      exprs: { P: "P = A ⊕ B ⊕ C" },
      about: "The sender adds P so the 4-bit word A B C P always has an even number of 1s. P = 1 whenever the 3-bit message has an odd number of 1s.",
      derive: [{ lhs: "P", e: "A'B'C + A'BC' + AB'C' + ABC", law: "SOP", note: "P is 1 on rows 1, 2, 4 and 7 (an odd number of 1s in ABC)" },
               { e: "no grouping possible", law: "CHESS", note: "the 1s sit on a checkerboard in the K-map" },
               { e: "A'(B'C + BC') + A(B'C' + BC)", law: "DIST", note: "factor out A' from the first two terms and A from the last two" },
               { e: "A'(B ⊕ C) + A(B ⊕ C)'", law: "XOR", note: "B'C + BC' = B ⊕ C, and B'C' + BC is its complement (XNOR)" },
               { e: "A'X + AX'   with X = B ⊕ C", law: "GIVEN", note: "call the bracket X" },
               { e: "A ⊕ X = A ⊕ B ⊕ C", law: "XOR", note: "two XOR gates" }],
      ics: "One 7486 (2 of its 4 XOR gates)",
    },
    pg3_odd: {
      group: "Parity", name: "Odd Parity Generator (3-bit)", inputs: ["A", "B", "C"],
      gates: [["x1", "xor", ["A", "B"]], ["x2", "xor", ["x1", "C"]], ["n1", "not", ["x2"]]],
      outputs: [["P", "n1"]],
      exprs: { P: "P = (A ⊕ B ⊕ C)'" },
      about: "Makes the 4-bit word A B C P always have an odd number of 1s. P = 1 whenever the message has an even number of 1s (including none).",
      derive: [{ lhs: "P", e: "A'B'C' + A'BC + AB'C + ABC'", law: "SOP", note: "P is 1 on rows 0, 3, 5 and 6 (an even number of 1s in ABC)" },
               { e: "no grouping possible", law: "CHESS" },
               { e: "A'(B'C' + BC) + A(B'C + BC')", law: "DIST", note: "factor out A' and A" },
               { e: "A'(B ⊕ C)' + A(B ⊕ C)", law: "XNOR", note: "B'C' + BC = (B ⊕ C)'" },
               { e: "A'X' + AX   with X = B ⊕ C", law: "GIVEN" },
               { e: "(A ⊕ X)' = (A ⊕ B ⊕ C)'", law: "XNOR", note: "the even-parity XOR chain followed by a NOT gate" }],
      ics: "7486 (2 XOR) + 7404 (1 NOT)",
    },
    pc4_even: {
      group: "Parity", name: "Even Parity Checker (3 bits + P)", inputs: ["A", "B", "C", "P"],
      gates: [["x1", "xor", ["A", "B"]], ["x2", "xor", ["C", "P"]], ["x3", "xor", ["x1", "x2"]]],
      outputs: [["PC", "x3"]],
      exprs: { PC: "PC = A ⊕ B ⊕ C ⊕ P" },
      about: "The receiver checks the 4 bits that arrived (message + P sent with even parity). PC = 0: the count of 1s is even, no error. PC = 1: an odd count arrived, so a bit was flipped.",
      derive: [{ lhs: "PC", e: "Σm(1, 2, 4, 7, 8, 11, 13, 14)", law: "SOP", note: "PC is 1 on every row with an odd number of 1s in ABCP" },
               { e: "no grouping possible", law: "CHESS" },
               { e: "A'B'(C'P + CP') + A'B(C'P' + CP) + AB(C'P + CP') + AB'(C'P' + CP)", law: "DIST", note: "one K-map row at a time" },
               { e: "(A'B' + AB)(C ⊕ P) + (A'B + AB')(C ⊕ P)'", law: "DIST", note: "C'P + CP' = C ⊕ P; collect the matching rows" },
               { e: "(A ⊕ B)'(C ⊕ P) + (A ⊕ B)(C ⊕ P)'", law: "XOR", note: "A'B + AB' = A ⊕ B, A'B' + AB = (A ⊕ B)'" },
               { e: "(A ⊕ B) ⊕ (C ⊕ P)", law: "XOR", note: "X'Y + XY' with X = A ⊕ B, Y = C ⊕ P: three XOR gates" }],
      ics: "One 7486 (3 of its 4 XOR gates)",
    },
    pc4_odd: {
      group: "Parity", name: "Odd Parity Checker (3 bits + P)", inputs: ["A", "B", "C", "P"],
      gates: [["x1", "xor", ["A", "B"]], ["x2", "xor", ["C", "P"]], ["x3", "xor", ["x1", "x2"]], ["n1", "not", ["x3"]]],
      outputs: [["PC", "n1"]],
      exprs: { PC: "PC = (A ⊕ B ⊕ C ⊕ P)'" },
      about: "Checks a word sent with odd parity. PC = 1 means an error: an even number of 1s arrived.",
      derive: [{ lhs: "PC", e: "Σm(0, 3, 5, 6, 9, 10, 12, 15)", law: "SOP", note: "PC is 1 on every row with an even number of 1s" },
               { e: "no grouping possible", law: "CHESS" },
               { e: "(A'B' + AB)(C ⊕ P)' + (A'B + AB')(C ⊕ P)", law: "DIST", note: "same grouping as the even checker" },
               { e: "(A ⊕ B)'(C ⊕ P)' + (A ⊕ B)(C ⊕ P)", law: "XNOR" },
               { e: "((A ⊕ B) ⊕ (C ⊕ P))'", law: "XNOR", note: "the even checker's three XORs followed by a NOT gate" }],
      ics: "7486 (3 XOR) + 7404 (1 NOT)",
    },

    /* parity: 4-bit message */
    pg_even: {
      group: "Parity", name: "Even Parity Generator (4-bit)", inputs: ["A", "B", "C", "D"],
      gates: [["x1", "xor", ["A", "B"]], ["x2", "xor", ["C", "D"]], ["x3", "xor", ["x1", "x2"]]],
      outputs: [["P", "x3"]],
      exprs: { P: "P = A ⊕ B ⊕ C ⊕ D" },
      about: "Adds a parity bit P so the 5-bit word (message + P) always has an even number of 1s. P is 1 when the message has an odd number of 1s.",
      derive: [{ lhs: "P", e: "Σm(1, 2, 4, 7, 8, 11, 13, 14)", law: "SOP", note: "an odd number of 1s in ABCD" },
               { e: "no grouping possible", law: "CHESS" },
               { e: "(A ⊕ B)'(C ⊕ D) + (A ⊕ B)(C ⊕ D)'", law: "XOR", note: "same steps as the 3-bit + P checker" },
               { e: "(A ⊕ B) ⊕ (C ⊕ D)", law: "XOR", note: "three XOR gates in a tree" }],
      ics: "One 7486 (3 of its 4 XOR gates)",
    },
    pg_odd: {
      group: "Parity", name: "Odd Parity Generator (4-bit)", inputs: ["A", "B", "C", "D"],
      gates: [["x1", "xor", ["A", "B"]], ["x2", "xor", ["C", "D"]], ["x3", "xnor", ["x1", "x2"]]],
      outputs: [["P", "x3"]],
      exprs: { P: "P = (A ⊕ B ⊕ C ⊕ D)'" },
      about: "Makes the 5-bit word always have an odd number of 1s: the even-parity result, complemented.",
      derive: [{ lhs: "P", e: "Σm(0, 3, 5, 6, 9, 10, 12, 15)", law: "SOP", note: "an even number of 1s in ABCD" },
               { e: "(A ⊕ B)'(C ⊕ D)' + (A ⊕ B)(C ⊕ D)", law: "XNOR" },
               { e: "((A ⊕ B) ⊕ (C ⊕ D))'", law: "XNOR", note: "last stage is an XNOR" }],
      ics: "7486 (XOR) with the last stage inverted (7404), or an XNOR gate",
    },
    pc_even: {
      group: "Parity", name: "Even Parity Checker (4 bits + P)", inputs: ["A", "B", "C", "D", "P"],
      gates: [["x1", "xor", ["A", "B"]], ["x2", "xor", ["C", "D"]], ["x3", "xor", ["x1", "x2"]], ["x4", "xor", ["x3", "P"]]],
      outputs: [["CP", "x4"]],
      exprs: { CP: "CP = A ⊕ B ⊕ C ⊕ D ⊕ P" },
      about: "Checks a received word sent with even parity. CP = 0 means no error; CP = 1 means an odd number of 1s arrived, so a bit was flipped.",
      ics: "One 7486 (all 4 XOR gates)",
    },
    pc_odd: {
      group: "Parity", name: "Odd Parity Checker (4 bits + P)", inputs: ["A", "B", "C", "D", "P"],
      gates: [["x1", "xor", ["A", "B"]], ["x2", "xor", ["C", "D"]], ["x3", "xor", ["x1", "x2"]], ["x4", "xnor", ["x3", "P"]]],
      outputs: [["CP", "x4"]],
      exprs: { CP: "CP = (A ⊕ B ⊕ C ⊕ D ⊕ P)'" },
      about: "Checks a word sent with odd parity. CP = 1 means an error (an even number of 1s arrived).",
      ics: "7486 with the final stage inverted",
    },

    /* multi-bit arithmetic */
    rca2: { group: "Multi-bit arithmetic", name: "2-bit Ripple-Carry Adder (A1A0 + B1B0)", inputs: ["A1", "A0", "B1", "B0"],
      gates: [["x0", "xor", ["A0", "B0"]], ["c0", "and", ["A0", "B0"]], ["x1", "xor", ["A1", "B1"]], ["x2", "xor", ["x1", "c0"]],
              ["a1", "and", ["A1", "B1"]], ["a2", "and", ["x1", "c0"]], ["o1", "or", ["a1", "a2"]]],
      outputs: [["C2", "o1"], ["S1", "x2"], ["S0", "x0"]],
      exprs: { S0: "S0 = A0 ⊕ B0", S1: "S1 = A1 ⊕ B1 ⊕ C1,  C1 = A0B0", C2: "C2 = A1B1 + (A1 ⊕ B1)·C1" },
      about: "Bit 0 uses a half adder; bit 1 uses a full adder that must wait for the carry C1 to ripple in. A 4-bit adder (7483) chains four such stages.",
      ics: "7486, 7408, 7432 (or one 7483 for 4 bits)" },
    cla2: { group: "Multi-bit arithmetic", name: "2-bit Carry Look-Ahead Adder", inputs: ["A1", "A0", "B1", "B0", "C0"],
      gates: [["p0", "xor", ["A0", "B0"]], ["g0", "and", ["A0", "B0"]], ["p1", "xor", ["A1", "B1"]], ["g1", "and", ["A1", "B1"]],
              ["t1", "and", ["p0", "C0"]], ["u1", "and", ["p1", "g0"]], ["u2", "and", ["p1", "p0", "C0"]],
              ["c1", "or", ["g0", "t1"]], ["c2", "or", ["g1", "u1", "u2"]],
              ["s0", "xor", ["p0", "C0"]], ["s1", "xor", ["p1", "c1"]]],
      outputs: [["C2", "c2"], ["S1", "s1"], ["S0", "s0"]],
      exprs: { S0: "S0 = P0 ⊕ C0", S1: "S1 = P1 ⊕ C1,  C1 = G0 + P0C0", C2: "C2 = G1 + P1G0 + P1P0C0" },
      about: "Pi = Ai ⊕ Bi (propagate) and Gi = AiBi (generate). C2 is computed straight from the G and P signals in two gate levels, without waiting for C1: that is the look-ahead. Use Trace to see C2 arrive at the same level as C1.",
      ics: "74182 look-ahead carry generator with a 74181, or gates" },
    cmp1: { group: "Multi-bit arithmetic", name: "1-bit Magnitude Comparator", inputs: ["A", "B"],
      gates: [["na", "not", ["A"]], ["nb", "not", ["B"]], ["gt", "and", ["A", "nb"]], ["eq", "xnor", ["A", "B"]], ["lt", "and", ["na", "B"]]],
      outputs: [["GT", "gt"], ["EQ", "eq"], ["LT", "lt"]],
      exprs: { GT: "A > B: AB'", EQ: "A = B: (A ⊕ B)' = A'B' + AB", LT: "A < B: A'B" },
      about: "Exactly one of the three outputs is 1 on every row.", ics: "7404, 7408 and an XNOR (or 7486 + 7404)" },
    cmp2: { group: "Multi-bit arithmetic", name: "2-bit Magnitude Comparator (A1A0 vs B1B0)", inputs: ["A1", "A0", "B1", "B0"],
      gates: [["na1", "not", ["A1"]], ["nb1", "not", ["B1"]], ["na0", "not", ["A0"]], ["nb0", "not", ["B0"]],
              ["e1", "xnor", ["A1", "B1"]], ["e0", "xnor", ["A0", "B0"]],
              ["g1", "and", ["A1", "nb1"]], ["g2", "and", ["e1", "A0", "nb0"]], ["l1", "and", ["na1", "B1"]], ["l2", "and", ["e1", "na0", "B0"]],
              ["eq", "and", ["e1", "e0"]], ["gt", "or", ["g1", "g2"]], ["lt", "or", ["l1", "l2"]]],
      outputs: [["GT", "gt"], ["EQ", "eq"], ["LT", "lt"]],
      exprs: { GT: "A > B: A1B1' + E1·A0B0'", EQ: "A = B: E1·E0,  Ei = (Ai ⊕ Bi)'", LT: "A < B: A1'B1 + E1·A0'B0" },
      about: "Compare the most significant bits first. Only when they are equal (E1 = 1) do the lower bits decide. The 7485 IC does this for 4 bits.",
      ics: "7485 (4-bit comparator), or gates" },
    mul2: { group: "Multi-bit arithmetic", name: "2×2 Binary Multiplier", inputs: ["A1", "A0", "B1", "B0"],
      gates: [["p0", "and", ["A0", "B0"]], ["m1", "and", ["A1", "B0"]], ["m2", "and", ["A0", "B1"]], ["m3", "and", ["A1", "B1"]],
              ["p1", "xor", ["m1", "m2"]], ["c1", "and", ["m1", "m2"]], ["p2", "xor", ["m3", "c1"]], ["p3", "and", ["m3", "c1"]]],
      outputs: [["P3", "p3"], ["P2", "p2"], ["P1", "p1"], ["P0", "p0"]],
      exprs: { P0: "P0 = A0B0", P1: "P1 = A1B0 ⊕ A0B1", P2: "P2 = A1B1 ⊕ C1,  C1 = A1B0·A0B1", P3: "P3 = A1B1 · C1" },
      about: "Like long multiplication: four AND gates form the partial products, then two half adders add the columns. 11 × 11 = 1001 (3 × 3 = 9).",
      ics: "7408 (4 AND) + two half adders (7486 + 7408)" },
    bcd_corr: { group: "Multi-bit arithmetic", name: "BCD Adder correction logic (K)", inputs: ["C4", "S3", "S2", "S1"],
      gates: [["a1", "and", ["S3", "S2"]], ["a2", "and", ["S3", "S1"]], ["k", "or", ["C4", "a1", "a2"]]],
      outputs: [["K", "k"]],
      exprs: { K: "K = C4 + S3S2 + S3S1" },
      about: "Looks at the 7483's binary sum. K = 1 when the sum is above 9 (1010 to 1111) or produced a carry C4; then 0110 (6) is added and a decimal carry goes to the next digit.",
      ics: "7408 + 7432 feeding a second 7483" },
  };

  const OUT_LABEL = {
    S: "Sum", C: "Carry", Cout: "Carry out", D: "Difference", Bo: "Borrow", Bout: "Borrow out", P: "Parity bit", CP: "Error", PC: "Parity check (error)",
    Y: "Output", L: "Left side", R: "Right side", S0: "Sum bit 0", S1: "Sum bit 1", C2: "Carry out",
    GT: "A > B", EQ: "A = B", LT: "A < B", P0: "Product bit 0", P1: "Product bit 1", P2: "Product bit 2", P3: "Product bit 3",
    K: "Add 0110?", F: "Output",
  };

  /* ---------- evaluation ---------- */
  const FN = {
    and: v => v.every(Boolean) ? 1 : 0, or: v => v.some(Boolean) ? 1 : 0, not: v => 1 - v[0], buf: v => v[0],
    nand: v => v.every(Boolean) ? 0 : 1, nor: v => v.some(Boolean) ? 0 : 1,
    xor: v => v.reduce((a, b) => a ^ b, 0), xnor: v => 1 - v.reduce((a, b) => a ^ b, 0),
  };
  const get = idOrC => (typeof idOrC === "string" ? CIRCUITS[idOrC] : idOrC);

  function evaluate(c, bits) {
    const val = {};
    c.inputs.forEach((n, i) => { val[n] = bits[i]; });
    c.gates.forEach(([id, type, src]) => { val[id] = FN[type](src.map(s => val[s])); });
    return val;
  }
  function rowsFor(c) {
    const n = c.inputs.length, rows = [];
    for (let i = 0; i < (1 << n); i++) {
      const bits = c.inputs.map((_, k) => (i >> (n - 1 - k)) & 1);
      const v = evaluate(c, bits);
      rows.push({ bits, outs: c.outputs.map(([, g]) => v[g]) });
    }
    return rows;
  }
  function levels(c) {
    const level = {};
    c.inputs.forEach(n => { level[n] = 0; });
    c.gates.forEach(([id, , src]) => { level[id] = 1 + Math.max(...src.map(s => level[s])); });
    return level;
  }
  // gates are numbered in the order the signal reaches them: by level, then as listed
  const LABELS = new WeakMap();
  function gateLabel(c, id) {
    if (!LABELS.has(c)) {
      const lv = levels(c), m = {};
      c.gates.map((g, i) => ({ id: g[0], i, l: lv[g[0]] })).sort((a, b) => a.l - b.l || a.i - b.i)
        .forEach((g, k) => { m[g.id] = "G" + (k + 1); });
      LABELS.set(c, m);
    }
    return LABELS.get(c)[id];
  }

  /* ---------- symbolic expression of every gate output (for the trace) ---------- */
  function symbols(c) {
    const S = {};
    c.inputs.forEach(n => { S[n] = { s: n, p: 3 }; });
    const wrap = (x, p) => (x.p < p ? `(${x.s})` : x.s);
    const glue = c.inputs.some(n => n.length > 1) ? "·" : "";   // AB for single letters, A1·B1 otherwise
    const prod = xs => xs.map(x => wrap(x, 2)).join(glue);
    c.gates.forEach(([id, type, src]) => {
      const xs = src.map(s => S[s]);
      const same = xs.every(x => x.s === xs[0].s);
      const not = x => (x.p === 3 ? x.s + "'" : `(${x.s})'`);
      let r;
      switch (type) {
        case "buf": r = xs[0]; break;
        case "not": r = { s: not(xs[0]), p: 3 }; break;
        case "and": r = same ? xs[0] : { s: prod(xs), p: 2 }; break;
        case "or": r = same ? xs[0] : { s: xs.map(x => wrap(x, 1)).join(" + "), p: 1 }; break;
        case "nand": r = { s: same ? not(xs[0]) : `(${prod(xs)})'`, p: 3 }; break;
        case "nor": r = { s: same ? not(xs[0]) : `(${xs.map(x => wrap(x, 1)).join(" + ")})'`, p: 3 }; break;
        case "xor": r = { s: xs.map(x => wrap(x, 2)).join(" ⊕ "), p: 1 }; break;
        case "xnor": r = { s: `(${xs.map(x => wrap(x, 2)).join(" ⊕ ")})'`, p: 3 }; break;
      }
      S[id] = r.s.length > 70 ? { s: gateLabel(c, id), p: 3 } : r;
    });
    return S;
  }

  /* ---------- layout ---------- */
  const GW = 56, COLG = 150, X0 = 230;
  const halfH = g => Math.max(24, (g[2].length - 1) * 6 + 12);
  const hasBubble = type => /^(nand|nor|not|xnor)$/.test(type);

  /* A circuit can set "fixed" to be drawn like its textbook diagram instead of being placed automatically:
     at   = [x, y] of every input, gate and "out:NAME"
     swap = two-input gates whose first input is drawn on the lower pin
     via  = path of each wire ("gate.inputIndex" or "out:NAME"): turn points as alternating x, y, x, ...
            ([] = straight line, [x] = one vertical run at x) */
  function layout(c) {
    const level = levels(c), pos = {};
    const maxL = Math.max(...c.gates.map(g => level[g[0]]));
    if (c.fixed) {
      Object.entries(c.fixed.at).forEach(([id, [x, y]]) => { pos[id] = { x, y }; });
      const outX = pos["out:" + c.outputs[0][0]].x;
      return { pos, level, maxL, outX, W: outX + 110, H: Math.max(...Object.values(pos).map(p => p.y)) + 60 };
    }
    const height = Math.max(c.inputs.length * 74, 220);
    c.inputs.forEach((n, i) => { pos[n] = { x: 48, y: 70 + i * 74 + (height - c.inputs.length * 74) / 2 }; });

    for (let L = 1; L <= maxL; L++) {
      const col = c.gates.filter(g => level[g[0]] === L);
      // place each gate near the average height of its sources, then spread them apart
      const want = col.map(g => ({ id: g[0], h: halfH(g), y: g[2].reduce((a, s) => a + pos[s].y, 0) / g[2].length }));
      const mean = ys => ys.reduce((a, y) => a + y, 0) / ys.length;
      const wanted = mean(want.map(w => w.y));
      want.sort((a, b) => a.y - b.y);
      for (let i = 1; i < want.length; i++) want[i].y = Math.max(want[i].y, want[i - 1].y + want[i - 1].h + want[i].h + 36);
      const shift = mean(want.map(w => w.y)) - wanted;   // keep the column centred where it wanted to be
      // move the whole column down if it would start above the top margin, so gates never overlap
      const lift = Math.max(0, want[0].h + 32 - (want[0].y - shift));
      want.forEach(w => { pos[w.id] = { x: X0 + (L - 1) * COLG, y: w.y - shift + lift }; });
    }
    // outputs line up with the gate that drives them
    const outX = X0 + (maxL - 1) * COLG + GW + 130;
    const outs = c.outputs.map(([name, g]) => ({ name, y: pos[g].y }));
    outs.sort((a, b) => a.y - b.y);
    for (let i = 1; i < outs.length; i++) outs[i].y = Math.max(outs[i].y, outs[i - 1].y + 70);
    outs.forEach(o => { pos["out:" + o.name] = { x: outX, y: o.y }; });

    const ys = Object.values(pos).map(p => p.y);
    return { pos, level, maxL, outX, W: outX + 110, H: Math.max(...ys) + 80 };
  }

  // pin positions
  function gateOut(c, L, id) {
    const g = c.gates.find(x => x[0] === id), p = L.pos[id];
    return [p.x + GW + (hasBubble(g[1]) ? 10 : 0), p.y];
  }
  function gateIn(c, L, id, k) {
    const g = c.gates.find(x => x[0] === id), p = L.pos[id];
    const n = g[2].length;
    if (n === 1) return [p.x, p.y];
    if (c.fixed && c.fixed.swap.includes(id)) k = n - 1 - k;
    return [p.x, p.y + (k - (n - 1) / 2) * (n > 2 ? 12 : 24)];
  }
  function srcPoint(c, L, s) {
    return c.inputs.includes(s) ? [L.pos[s].x + 46, L.pos[s].y] : gateOut(c, L, s);
  }

  /* ---------- wire routing (same idea as the breadboard router) ---------- */
  function routeFixed(c, L) {
    const wires = [];
    const add = (key, net, a, b) => {
      const pts = [a];
      let [x, y] = a;
      c.fixed.via[key].forEach((t, i) => { if (i % 2) y = t; else x = t; pts.push([x, y]); });
      if (y !== b[1]) pts.push([x, b[1]]);
      pts.push(b);
      wires.push({ net, pts });
    };
    c.gates.forEach(([id, , src]) => src.forEach((s, k) => add(`${id}.${k}`, s, srcPoint(c, L, s), gateIn(c, L, id, k))));
    c.outputs.forEach(([name, g]) => { const p = L.pos["out:" + name]; add("out:" + name, g, gateOut(c, L, g), [p.x - 18, p.y]); });

    // a junction dot goes wherever wires of one net leave a point in three or more directions
    const dots = [];
    wires.forEach(w => w.pts.slice(1, -1).forEach(p => {
      if (dots.some(d => d.p[0] === p[0] && d.p[1] === p[1])) return;
      const dirs = new Set();
      wires.filter(o => o.net === w.net).forEach(o => o.pts.slice(1).forEach((b, i) => {
        const a = o.pts[i], k = a[1] === b[1] ? 0 : 1;   // k: the axis this segment runs along
        if (a[1 - k] !== p[1 - k]) return;
        const lo = Math.min(a[k], b[k]), hi = Math.max(a[k], b[k]);
        if (p[k] < lo || p[k] > hi) return;
        if (p[k] > lo) dirs.add(k + "-");
        if (p[k] < hi) dirs.add(k + "+");
      }));
      if (dirs.size > 2) dots.push({ p, net: w.net });
    }));
    return { wires, dots };
  }

  function route(c, L) {
    if (c.fixed) return routeFixed(c, L);
    const boxes = [];
    c.gates.forEach(g => {
      const p = L.pos[g[0]], h = halfH(g);
      boxes.push({ x0: p.x - 2, y0: p.y - h - 2, x1: p.x + GW + (hasBubble(g[1]) ? 12 : 2), y1: p.y + h + 2 });
    });
    c.inputs.forEach(n => { const p = L.pos[n]; boxes.push({ x0: p.x - 30, y0: p.y - 17, x1: p.x + 46, y1: p.y + 17 }); });

    const conns = [];
    c.gates.forEach(([id, , src]) => src.forEach((s, k) => conns.push({ net: s, a: srcPoint(c, L, s), b: gateIn(c, L, id, k) })));
    c.outputs.forEach(([name, g]) => conns.push({ net: g, a: gateOut(c, L, g), b: [L.pos["out:" + name].x - 18, L.pos["out:" + name].y] }));
    conns.sort((p, q) => Math.abs(p.b[0] - p.a[0]) - Math.abs(q.b[0] - q.a[0]));

    const placed = [];
    const hit = (a, b, bx) => Math.max(a[0], b[0]) > bx.x0 && Math.min(a[0], b[0]) < bx.x1 && Math.max(a[1], b[1]) > bx.y0 && Math.min(a[1], b[1]) < bx.y1;
    const cost = (path, net) => {
      let t = 0;
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i], b = path[i + 1];
        const len = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
        if (!len) continue;
        t += len;
        if (i > 0 && i < path.length - 2) boxes.forEach(bx => { if (hit(a, b, bx)) t += 5000; });
        const hz = a[1] === b[1];
        placed.forEach(s => {
          const same = s.net === net, shz = s.a[1] === s.b[1];
          if (hz === shz) {
            const k = hz ? 1 : 0, o = hz ? 0 : 1;
            if (Math.abs(a[k] - s.a[k]) < 5) {
              const ov = Math.min(Math.max(a[o], b[o]), Math.max(s.a[o], s.b[o])) - Math.max(Math.min(a[o], b[o]), Math.min(s.a[o], s.b[o]));
              if (ov > 0) t += ov * (same ? 0.15 : 9);
            }
          } else if (!same) {
            const [h0, h1, v0, v1] = hz ? [a, b, s.a, s.b] : [s.a, s.b, a, b];
            if (v0[0] > Math.min(h0[0], h1[0]) && v0[0] < Math.max(h0[0], h1[0]) &&
                h0[1] > Math.min(v0[1], v1[1]) && h0[1] < Math.max(v0[1], v1[1])) t += 22;
          }
        });
      }
      return t + path.length * 5;
    };
    const clean = pts => pts.filter((p, i) => {
      if (i === 0 || i === pts.length - 1) return true;
      const a = pts[i - 1], b = pts[i + 1];
      if (p[0] === a[0] && p[1] === a[1]) return false;
      return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
    });

    const wires = [];
    conns.forEach(cn => {
      const s1 = [cn.a[0] + 12, cn.a[1]], s2 = [cn.b[0] - 12, cn.b[1]];
      const cands = [];
      for (let x = Math.min(s1[0], s2[0]) - 40; x <= Math.max(s1[0], s2[0]) + 40; x += 6) cands.push([s1, [x, s1[1]], [x, s2[1]], s2]);
      for (let y = Math.min(s1[1], s2[1]) - 90; y <= Math.max(s1[1], s2[1]) + 90; y += 6) cands.push([s1, [s1[0], y], [s2[0], y], s2]);
      let best = null, bc = Infinity;
      cands.forEach(mid => {
        const raw = [cn.a, ...mid, cn.b];
        const k = cost(raw, cn.net);
        if (k < bc) { bc = k; best = clean(raw); }
      });
      for (let i = 0; i < best.length - 1; i++) placed.push({ a: best[i], b: best[i + 1], net: cn.net });
      wires.push({ net: cn.net, pts: best });
    });

    // junction dots where a wire leaves another wire of the same net
    const dots = [];
    const onSeg = (p, a, b) => (a[0] === b[0] && p[0] === a[0] && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1]))
      || (a[1] === b[1] && p[1] === a[1] && p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]));
    const segCovered = (a, b, w) => wires.some(o => o !== w && o.net === w.net && o.pts.some((q, i) => i < o.pts.length - 1 && onSeg(a, q, o.pts[i + 1]) && onSeg(b, q, o.pts[i + 1])));
    wires.forEach(w => {
      for (let i = 1; i < w.pts.length; i++) {
        if (!segCovered(w.pts[i - 1], w.pts[i], w)) {
          const p = w.pts[i - 1];   // the point where this wire leaves the shared trunk
          if (i > 1 && !dots.some(d => d[0] === p[0] && d[1] === p[1])) dots.push({ p, net: w.net });
          break;
        }
      }
    });
    return { wires, dots };
  }

  /* ---------- drawing ---------- */
  function gateShape(g, x, y, cls) {
    const type = g[1], h = halfH(g), n = g[2].length;
    const base = { and: "and", nand: "and", or: "or", nor: "or", xor: "xor", xnor: "xor", not: "not", buf: "not" }[type];
    let d;
    if (base === "and") d = `M${x},${y - h} H${x + 30} A26,${h} 0 0 1 ${x + 30},${y + h} H${x} Z`;
    else if (base === "or") d = `M${x},${y - h} Q${x + 14},${y} ${x},${y + h} Q${x + 38},${y + h} ${x + GW},${y} Q${x + 38},${y - h} ${x},${y - h} Z`;
    else if (base === "xor") d = `M${x + 6},${y - h} Q${x + 20},${y} ${x + 6},${y + h} Q${x + 40},${y + h} ${x + GW},${y} Q${x + 40},${y - h} ${x + 6},${y - h} Z M${x - 2},${y - h} Q${x + 12},${y} ${x - 2},${y + h}`;
    else d = `M${x},${y - 20} L${x + GW},${y} L${x},${y + 20} Z`;
    let s = `<path class="ll-gate ${cls}" d="${d}"/>`;
    if (hasBubble(type)) s += `<circle class="ll-gate ${cls}" cx="${x + GW + 5}" cy="${y}" r="5"/>`;
    // inputs of OR-style gates meet the curved back
    if (base === "or" || base === "xor") {
      const ix = base === "or" ? x + 7 : x + 12;
      for (let k = 0; k < n; k++) {
        const yy = y + (n === 1 ? 0 : (k - (n - 1) / 2) * (n > 2 ? 12 : 24));
        s += `<line class="ll-stub" x1="${x}" y1="${yy}" x2="${ix}" y2="${yy}"/>`;
      }
    }
    return s;
  }

  // upto = highest gate level whose output is known (Infinity: the whole circuit is settled)
  function diagram(idOrC, bits, interactive, upto = Infinity) {
    const c = get(idOrC);
    const L = layout(c), R = route(c, L);
    const v = evaluate(c, bits);
    const known = net => L.level[net] <= upto;
    const cls = net => (known(net) ? (v[net] ? "hi" : "lo") : "unk");
    let s = `<svg class="ll-svg" viewBox="0 0 ${L.W} ${L.H}" role="img" aria-label="${c.name} logic diagram">`;
    R.wires.forEach(w => {
      s += `<polyline class="ll-wire ${cls(w.net)}" points="${w.pts.map(p => p.join(",")).join(" ")}"/>`;
    });
    R.dots.forEach(({ p, net }) => {
      s += `<circle class="ll-dot ${cls(net)}" cx="${p[0]}" cy="${p[1]}" r="3.6"/>`;
    });
    c.gates.forEach(g => {
      const [gid, type] = g;
      const p = L.pos[gid], lv = L.level[gid];
      const state = lv > upto ? "pend" : lv === upto ? "now" : "";
      s += gateShape(g, p.x, p.y, state);
      const o = gateOut(c, L, gid);
      s += `<text x="${o[0] + 4}" y="${p.y - 8}" class="ll-bit ${cls(gid)}">${known(gid) ? v[gid] : "?"}</text>`;
      s += `<text x="${p.x + 22}" y="${p.y + halfH(g) + 15}" text-anchor="middle" class="ll-gname">${gateLabel(c, gid)} ${type.toUpperCase()}</text>`;
    });
    c.inputs.forEach((n, i) => {
      const p = L.pos[n], on = bits[i];
      s += `<g class="ll-in ${on ? "hi" : "lo"}${interactive ? " click" : ""}" data-i="${i}">
        <rect x="${p.x - 28}" y="${p.y - 15}" width="66" height="30" rx="8"/>
        <text x="${p.x - 12}" y="${p.y + 5}" text-anchor="middle" class="ll-inname">${n}</text>
        <text x="${p.x + 24}" y="${p.y + 5}" text-anchor="middle" class="ll-inval">${on}</text>
        <line x1="${p.x + 38}" y1="${p.y}" x2="${p.x + 46}" y2="${p.y}" class="ll-wire ${on ? "hi" : "lo"}"/></g>`;
    });
    c.outputs.forEach(([name, g]) => {
      const p = L.pos["out:" + name], k = known(g), on = v[g];
      s += `<circle cx="${p.x}" cy="${p.y}" r="15" class="ll-led ${k ? (on ? "hi" : "lo") : "unk"}"/>
        <text x="${p.x}" y="${p.y + 5}" text-anchor="middle" class="ll-ledval">${k ? on : "?"}</text>
        <text x="${p.x + 24}" y="${p.y - 2}" class="ll-outname">${name}</text>
        <text x="${p.x + 24}" y="${p.y + 13}" class="ll-outsub">${(c.labels && c.labels[name]) || OUT_LABEL[name] || ""}</text>`;
    });
    return s + `</svg>`;
  }

  /* ---------- signal trace: how the inputs travel through the gates ---------- */
  function traceHtml(idOrC, bits, upto) {
    const c = get(idOrC);
    const v = evaluate(c, bits), lv = levels(c), S = symbols(c);
    const maxL = Math.max(...c.gates.map(g => lv[g[0]]));
    const nm = s => (c.inputs.includes(s) ? s : gateLabel(c, s));
    let out = `<li class="tr-lvl ${upto === 0 ? "now" : ""}"><b>Start</b> Inputs set: ${c.inputs.map((n, i) =>
      `<span class="tr-v ${bits[i] ? "hi" : "lo"}">${n} = ${bits[i]}</span>`).join(" ")}</li>`;
    for (let L = 1; L <= Math.min(upto, maxL); L++) {
      const gs = c.gates.filter(g => lv[g[0]] === L);
      out += `<li class="tr-lvl ${L === upto ? "now" : ""}"><b>Level ${L}</b>${L === 1 ? " <small>(gates fed only by the inputs)</small>" : ""}
        <ul>${gs.map(([id, type, src]) => `<li>
          <span class="tr-g">${gateLabel(c, id)} ${type.toUpperCase()}</span>(${src.map(s => `${nm(s)} = <span class="tr-v ${v[s] ? "hi" : "lo"}">${v[s]}</span>`).join(", ")})
          → <span class="tr-v ${v[id] ? "hi" : "lo"}">${v[id]}</span>
          <span class="tr-e">${gateLabel(c, id)} = ${S[id].s}</span></li>`).join("")}</ul></li>`;
    }
    if (upto >= maxL) {
      out += `<li class="tr-lvl done"><b>Outputs</b> ${c.outputs.map(([n, g]) =>
        `<span class="tr-v ${v[g] ? "hi" : "lo"}">${n} = ${v[g]}</span>`).join(" ")}
        <small>(${maxL} gate level${maxL > 1 ? "s" : ""}: the signal passes through ${maxL} gate delay${maxL > 1 ? "s" : ""} on its longest path)</small></li>`;
    }
    return `<ol class="tr-list">${out}</ol>`;
  }

  /* ---------- workspace ---------- */
  const lab = { ids: [], id: null, bits: [], playing: false, upto: Infinity, tracing: false };
  let timer = null, traceTimer = null;

  function current() { return CIRCUITS[lab.id]; }
  function rowIndex() { return lab.bits.reduce((a, b) => a * 2 + b, 0); }
  function maxLevel(c) { const lv = levels(c); return Math.max(...c.gates.map(g => lv[g[0]])); }

  function html(ids) {
    lab.ids = ids.filter(i => CIRCUITS[i]);
    if (!lab.ids.includes(lab.id)) { lab.id = lab.ids[0]; lab.bits = CIRCUITS[lab.id].inputs.map(() => 0); lab.upto = Infinity; }
    const groups = [...new Set(lab.ids.map(i => CIRCUITS[i].group))];
    const opts = groups.map(g => `<optgroup label="${g}">${lab.ids.filter(i => CIRCUITS[i].group === g)
      .map(i => `<option value="${i}" ${i === lab.id ? "selected" : ""}>${CIRCUITS[i].name}</option>`).join("")}</optgroup>`).join("");
    return `
      <div class="sl-layout ll-layout">
        <div class="sl-main">
          <div class="canvas-wrap sl-stage">
            <div class="toolbar">
              <div class="tb-group">
                <select id="llCircuit" class="variant-sel" aria-label="Circuit">${opts}</select>
              </div>
              <div class="tb-group"><button id="llPlay" class="btn" type="button"></button></div>
            </div>
            <div id="llDiagram" class="ll-diagram"></div>
            <p id="llAbout" class="sl-caption"></p>
            <div id="llInputs" class="sl-switches"></div>
            <p class="km-hint" style="text-align:center">Click an input (or a truth-table row). <span class="ll-key hi">green = 1 (HIGH)</span> <span class="ll-key lo">grey = 0 (LOW)</span> <span class="ll-key unk">dashed = not reached yet</span></p>
          </div>
          <div class="box">
            <div class="sl-head">K-maps of the outputs</div>
            <div id="llKmaps" class="ll-kmaps"></div>
          </div>
          <details class="box ll-trace" id="llTraceBox"${lab.traceOpen ? " open" : ""}>
            <summary class="sl-head ll-sum">How the inputs travel through the gates <small>(click to ${lab.traceOpen ? "hide" : "show"} the step-by-step trace)</small></summary>
            <div class="tr-head">
              <div class="tb-group">
                <button id="llTrPlay" class="btn primary" type="button"></button>
                <button id="llTrPrev" class="btn" type="button" title="Previous level">◀</button>
                <span id="llTrLvl" class="tr-lvlname"></span>
                <button id="llTrNext" class="btn" type="button" title="Next level">▶</button>
                <button id="llTrAll" class="btn" type="button">Show all</button>
              </div>
            </div>
            <div id="llTrace"></div>
          </details>
          <div class="box" id="llDeriveBox">
            <div class="sl-head">Why it works: the algebra, step by step</div>
            <div id="llDerive"></div>
          </div>
        </div>
        <div class="sl-side">
          <div class="box">
            <div class="sl-head">Outputs</div>
            <div id="llOutputs"></div>
          </div>
          <div class="box">
            <div class="sl-head">Truth table <span>(click a row)</span></div>
            <div class="ll-tablewrap"><table id="llTable" class="sl-table"></table></div>
          </div>
          <div class="box">
            <div class="sl-head">Build it with ICs</div>
            <p id="llIcs" class="ll-ics"></p>
          </div>
        </div>
      </div>`;
  }

  function update() {
    if (!el("llDiagram")) return;
    const c = current();
    const v = evaluate(c, lab.bits);
    const rows = rowsFor(c), cur = rowIndex();
    const maxL = maxLevel(c);
    const upto = Math.min(lab.upto, maxL);

    el("llDiagram").innerHTML = diagram(c, lab.bits, true, upto);
    el("llDiagram").querySelectorAll(".ll-in.click").forEach(g => {
      g.onclick = () => { const i = +g.dataset.i; lab.bits[i] ^= 1; update(); };
    });
    el("llAbout").textContent = c.about;
    el("llInputs").innerHTML = c.inputs.map((n, i) =>
      `<button type="button" class="btn sl-sw ${lab.bits[i] ? "on" : ""}" data-i="${i}">${n} = <b>${lab.bits[i]}</b></button>`).join("");
    el("llInputs").querySelectorAll("button").forEach(b => { b.onclick = () => { lab.bits[+b.dataset.i] ^= 1; update(); }; });
    el("llPlay").textContent = lab.playing ? "❚❚ Pause rows" : "▶ Step through all rows";

    // trace
    el("llTrace").innerHTML = traceHtml(c, lab.bits, upto);
    el("llTrLvl").textContent = upto >= maxL ? `All ${maxL} level${maxL > 1 ? "s" : ""}` : upto === 0 ? "Inputs only" : `Level ${upto} of ${maxL}`;
    el("llTrPlay").textContent = lab.tracing ? "❚❚ Pause" : "▶ Trace the signal";
    el("llTrPrev").disabled = upto <= 0;
    el("llTrNext").disabled = upto >= maxL;

    // derivation
    el("llDeriveBox").hidden = !c.derive;
    if (c.derive) el("llDerive").innerHTML = deriveHtml(c.derive, c.outputs.length === 1 ? c.outputs[0][0] : (c.law ? "L" : "Y"));

    const lawOk = c.law && rows.every(r => r.outs[0] === r.outs[1]);
    el("llOutputs").innerHTML = c.outputs.map(([name, g]) => `
      <div class="ll-outrow"><span class="ll-pill ${v[g] ? "hi" : "lo"}">${name} = ${v[g]}</span>
        <span class="ll-expr">${c.exprs[name]}</span></div>`).join("")
      + (c.law ? `<p class="law-ok">${lawOk ? "✓ L = R on every row of the truth table: the law holds." : "✗ L and R differ on some row."}</p>` : "")
      + `<p class="km-hint">Inputs ${c.inputs.join(" ")} = ${lab.bits.join(" ")} (row ${cur}).</p>`;

    const hdr = [...c.inputs, ...c.outputs.map(o => o[0])].map((h, i) => `<th class="${i >= c.inputs.length ? "ll-oh" : ""}">${h}</th>`).join("");
    el("llTable").innerHTML = `<thead><tr>${hdr}</tr></thead><tbody>${rows.map((r, i) =>
      `<tr class="${i === cur ? "hi" : ""}" data-r="${i}">${r.bits.map(b => `<td>${b}</td>`).join("")}${r.outs.map(o => `<td class="${o ? "y1" : "y0"}">${o}</td>`).join("")}</tr>`).join("")}</tbody>`;
    el("llTable").querySelectorAll("tr[data-r]").forEach(tr => { tr.onclick = () => { lab.bits = rows[+tr.dataset.r].bits.slice(); update(); }; });

    // K-map per output (2 to 4 inputs), grouped with the minimal SOP
    if (c.inputs.length >= 2 && c.inputs.length <= 4 && window.KMap) {
      el("llKmaps").innerHTML = c.outputs.map(([name], oi) => {
        const ones = rows.map((r, i) => r.outs[oi] ? i : -1).filter(i => i >= 0);
        const r = KMap.solve(c.inputs.length, ones, [], c.inputs);
        const groups = r.sop.terms.map((p, i) => ({ cells: r.covers(p), color: KMap.GROUP_COLORS[i % KMap.GROUP_COLORS.length] }));
        const vals = rows.map((row) => row.outs[oi]);
        const checker = r.sop.terms.length === ones.length && ones.length > 1 && r.sop.terms.every(p => p.mask === 0)
          && ones.every(a => ones.every(b => a === b || ((a ^ b) & ((a ^ b) - 1)) !== 0));
        return `<div class="ll-km"><div class="ll-kmtitle">${name} <span>${(c.labels && c.labels[name]) || OUT_LABEL[name] || ""}</span></div>
          ${KMap.svg({ n: c.inputs.length, names: c.inputs, vals, groups, mark: cur, cell: 46 })}
          <div class="ll-kmexpr">${name} = ${r.sop.html}</div>
          ${checker ? `<div class="km-hint">Checkerboard pattern: no two 1s are neighbours, so nothing can be grouped. This is the signature of XOR.</div>` : ""}</div>`;
      }).join("");
    } else {
      el("llKmaps").innerHTML = `<p class="km-hint">This circuit has ${c.inputs.length} input${c.inputs.length > 1 ? "s" : ""}. K-maps here are drawn for 2 to 4 variables, so use the truth table instead.</p>`;
    }
    el("llIcs").textContent = c.ics;
  }

  function setPlaying(p) {
    lab.playing = p;
    clearInterval(timer); timer = null;
    if (p) timer = setInterval(() => {
      if (!el("llDiagram")) { setPlaying(false); return; }
      const c = current(), n = c.inputs.length, next = (rowIndex() + 1) % (1 << n);
      lab.bits = c.inputs.map((_, k) => (next >> (n - 1 - k)) & 1);
      update();
    }, 1200);
  }

  function setTracing(p) {
    lab.tracing = p;
    clearInterval(traceTimer); traceTimer = null;
    if (!p) return;
    lab.upto = 0;
    traceTimer = setInterval(() => {
      if (!el("llDiagram")) { setTracing(false); return; }
      const maxL = maxLevel(current());
      if (lab.upto >= maxL) { setTracing(false); lab.upto = Infinity; update(); return; }
      lab.upto += 1;
      update();
    }, 1100);
  }

  function mount() {
    if (!el("llDiagram")) return;
    const tb = el("llTraceBox");
    tb.ontoggle = () => {   // remember open/closed while the page is open; stop the trace when hidden
      lab.traceOpen = tb.open;
      tb.querySelector("small").textContent = `(click to ${tb.open ? "hide" : "show"} the step-by-step trace)`;
      if (!tb.open && lab.tracing) { setTracing(false); update(); }
    };
    el("llCircuit").onchange = e => {
      lab.id = e.target.value; lab.bits = current().inputs.map(() => 0);
      lab.upto = Infinity; setTracing(false); update();
    };
    el("llPlay").onclick = () => { setPlaying(!lab.playing); update(); };
    el("llTrPlay").onclick = () => { setPlaying(false); setTracing(!lab.tracing); update(); };
    el("llTrPrev").onclick = () => { setTracing(false); lab.upto = Math.max(0, Math.min(lab.upto, maxLevel(current())) - 1); update(); };
    el("llTrNext").onclick = () => { setTracing(false); lab.upto = Math.min(maxLevel(current()), Math.min(lab.upto, maxLevel(current())) + 1); update(); };
    el("llTrAll").onclick = () => { setTracing(false); lab.upto = Infinity; update(); };
    update();
  }

  function snapshot() {
    const c = current();
    if (!c) return null;
    const v = evaluate(c, lab.bits);
    return { circuit: c.name, inputs: c.inputs.map((n, i) => `${n}=${lab.bits[i]}`).join(", "),
             outputs: c.outputs.map(([n, g]) => `${n}=${v[g]}`).join(", "), expressions: Object.values(c.exprs),
             traceLevel: Number.isFinite(lab.upto) ? lab.upto : "all" };
  }

  window.LogicLab = { html, mount, snapshot, diagram, traceHtml, deriveHtml, lawChip, LAWS, CIRCUITS, evaluate, rowsFor, levels, symbols };
})();