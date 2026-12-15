/* Ready-made IC boards built from the logic simulator's own gate lists (LogicLab.CIRCUITS), so the breadboard,
   the textbook diagram and the truth table always describe the same circuit.
   Every gate is given a place on a real 74xx chip, then the board is laid out in columns:
   supply | switches with 1 kΩ pull-downs | chips | 330 Ω resistors and LEDs.
   Adds PRESETS["ic_<circuit id>"]; schematic.js draws the matching gate diagram from PRESETS[...].logic. */
(function () {
  // circuit id -> the switch positions the board opens with (input order as in LogicLab.CIRCUITS)
  const BOARDS = {
    g_or: [1, 0], g_not: [0], g_xor: [1, 0], g_xnor: [1, 1],
    u_nand_xor: [1, 0], u_nor_xnor: [1, 1], sop_andor: [1, 1, 0, 0], sop_nand: [1, 1, 0, 0], pos_orand: [1, 0, 0, 1], pos_nor: [1, 0, 0, 1],
    ha_nand: [1, 0], ha_nor: [1, 0], fa_ha: [1, 0, 1], fa_sop: [1, 0, 1],
    hs: [0, 1], fs: [0, 1, 0],
    pg3_even: [1, 0, 0], pg3_odd: [1, 0, 0], pc4_even: [1, 0, 0, 1], pc4_odd: [1, 0, 0, 0], pg_odd: [1, 0, 1, 1],
    pc_even: [1, 0, 1, 1, 1], pc_odd: [1, 0, 1, 1, 0],
    rca2: [0, 1, 0, 1], cla2: [0, 1, 0, 1, 0], cmp1: [1, 0], cmp2: [1, 0, 0, 1], mul2: [1, 1, 1, 1],
    addsub1: [1, 1, 0], bcd_corr: [0, 1, 1, 0],
  };
  const CHIP = { and: "7408", or: "7432", not: "7404", nand: "7400", nor: "7402", xor: "7486" };
  const CHIP_ORDER = ["xor", "not", "and", "nand", "nor", "or"];
  const SLOTS = [["p1", "p2", "p3"], ["p4", "p5", "p6"], ["p9", "p10", "p8"], ["p12", "p13", "p11"]];   // [input, input, output]
  const SLOTS_NOR = [["p2", "p3", "p1"], ["p5", "p6", "p4"], ["p8", "p9", "p10"], ["p11", "p12", "p13"]];
  const SLOTS_NOT = [["p1", "p2"], ["p3", "p4"], ["p5", "p6"], ["p9", "p8"], ["p11", "p10"], ["p13", "p12"]];
  const IN_COLORS = ["#fbbf24", "#a78bfa", "#fb923c", "#f472b6", "#a3e635"];
  const LED_COLORS = ["#22c55e", "#facc15", "#3b82f6", "#ef4444"];
  const RED = "#f87171", GREY = "#94a3b8", BLUE = "#38bdf8";

  /* Rewrite the circuit with gates the chips really have: 3-input AND/OR become two 2-input gates, and an XNOR
     becomes XOR + NOT. A NOT uses a spare XOR gate (other input at +5 V) when that saves a whole 7404. */
  function realGates(c) {
    const xors = c.gates.filter(g => g[1] === "xor" || g[1] === "xnor").length;
    const nots = c.gates.filter(g => g[1] === "not" || g[1] === "xnor").length;
    const spareXor = xors > 0 && xors + nots <= 4 && !c.gates.some(g => g[1] === "and");
    const inv = (id, src) => (spareXor ? [id, "xor", [src, "VCC"]] : [id, "not", [src]]);
    const out = [];
    c.gates.forEach(([id, type, src]) => {
      if (type === "xnor") out.push([id + "_x", "xor", src], inv(id, id + "_x"));
      else if (type === "not") out.push(inv(id, src[0]));
      else if (src.length === 3) out.push([id + "_1", type, [src[0], src[1]]], [id, type, [id + "_1", src[2]]]);
      else out.push([id, type, src]);
    });
    return { gates: out, spareXor: spareXor && nots > 0 };
  }

  function build(id, bits) {
    const c = LogicLab.CIRCUITS[id];
    const { gates, spareXor } = realGates(c);
    const comps = [], wires = [], outPin = {}, color = { VCC: RED };
    const wire = (from, to, col) => wires.push({ from, to, color: col });
    const spread = (n, top, bottom) => Array.from({ length: n }, (_, i) => Math.round(n === 1 ? (top + bottom) / 2 : top + i * (bottom - top) / (n - 1)));

    comps.push({ id: "v1", type: "dc_v", x: 6, y: 12, props: { v: 5 } });
    comps.push({ id: "g1", type: "gnd", x: 24, y: 415, props: {} }, { id: "g2", type: "gnd", x: 618, y: 415, props: {} });
    wire("v1.n", "g1.g", GREY);
    outPin.VCC = "v1.p";

    // chips: one package for every four gates of a kind (six for the 7404)
    const chips = [], place = {};
    CHIP_ORDER.forEach(type => {
      const list = gates.filter(g => g[1] === type);
      const slots = type === "not" ? SLOTS_NOT : type === "nor" ? SLOTS_NOR : SLOTS;
      list.forEach((g, i) => {
        if (i % slots.length === 0) chips.push({ id: "ic" + (chips.length + 1), type });
        const slot = slots[i % slots.length], ic = chips[chips.length - 1].id;
        place[g[0]] = { ic, slot };
        outPin[g[0]] = `${ic}.${slot[slot.length - 1]}`;
        color[g[0]] = BLUE;
      });
    });
    const twoCols = chips.length > 3, rows = twoCols ? Math.ceil(chips.length / 2) : chips.length;

    // switches, each with its pull-down resistor just below (turned round so it sits next to the switch output)
    const n = c.inputs.length, swX = twoCols ? 114 : 125, rpGap = n === 5 ? 50 : 56, swY = n === 5 ? spread(5, 4, 372) : spread(n, n > 2 ? 14 : 90, n > 2 ? 350 : 270);
    c.inputs.forEach((name, i) => {
      const sw = "sw" + name, rp = "rp" + name;
      color[name] = IN_COLORS[i];
      outPin[name] = sw + ".b";
      comps.push({ id: sw, type: "sw", x: swX, y: swY[i], props: { closed: !!bits[i], name } });
      comps.push({ id: rp, type: "res", x: swX, y: swY[i] + rpGap, rot: 180, props: { r: 1000 } });
      wire("v1.p", sw + ".a", RED);
      wire(sw + ".b", rp + ".a", IN_COLORS[i]);
      wire(rp + ".b", "g1.g", GREY);
    });

    // place and power the chips
    const chipY = spread(rows, rows > 2 ? 34 : 70, rows > 2 ? 350 : 300);
    chips.forEach((ch, i) => {
      const part = CHIP[ch.type];
      comps.push({ id: ch.id, type: "ic" + part, x: twoCols ? (i < rows ? 226 : 394) : 280, y: chipY[twoCols ? i % rows : i], props: { part } });
      wire("v1.p", ch.id + ".p14", RED);
      wire(ch.id + ".p7", "g2.g", GREY);
    });
    gates.forEach(([gid, , src]) => src.forEach((s, k) => wire(outPin[s], `${place[gid].ic}.${place[gid].slot[k]}`, color[s])));

    // outputs: resistor, then LED
    const m = c.outputs.length, ledY = spread(m, m > 1 ? 40 : 170, m > 1 ? 320 : 170);
    c.outputs.forEach(([name, g], i) => {
      const r = "r" + (i + 1), led = "led" + (i + 1);
      comps.push({ id: r, type: "res", x: twoCols ? 566 : 470, y: twoCols ? ledY[i] - 14 : ledY[i] + 4, props: { r: 330 } });
      comps.push({ id: led, type: "led", x: twoCols ? 582 : 588, y: twoCols ? ledY[i] + 34 : ledY[i], rot: twoCols ? 180 : 0,   // turned round so + sits under the resistor
         props: { color: LED_COLORS[i], name } });
      wire(outPin[g], r + ".a", BLUE);
      wire(r + ".b", led + ".a", BLUE);
      wire(led + ".k", "g2.g", GREY);
    });

    const parts = [...new Set(chips.map(ch => CHIP[ch.type]))].join(" + ");
    const note = `Chips: ${parts}. Pin 14 = +5 V and pin 7 = GND on each. `
      + (spareXor ? "The NOT is a spare XOR gate with its other input at +5 V (X ⊕ 1 = X'), so no 7404 is needed. " : "")
      + (gates.some(g => g[0].endsWith("_1")) ? "Each 3-input gate is made from two 2-input gates. " : "")
      + "Flip the switches and compare the LEDs with the truth table.";
    return { comps, wires, logic: { id, switches: c.inputs.map(x => "sw" + x), note } };
  }

  Object.entries(BOARDS).forEach(([id, bits]) => { PRESETS["ic_" + id] = build(id, bits); });
})();
