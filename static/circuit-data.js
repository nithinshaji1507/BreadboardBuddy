/* Component definitions, hotkeys and pre-built circuit presets. */
 
const COMP_DEFS = {
  dc_v:   { name:"DC Battery", key:"V", cat:"Sources", w:86, h:56, props:{ v:5 }, pins:[{id:"p",label:"+",dx:86,dy:18},{id:"n",label:"-",dx:86,dy:38}] },
  ac_v:   { name:"AC Input", key:"A", cat:"Sources", w:86, h:56, props:{ vp:5, freq:1000 }, pins:[{id:"p",label:"~",dx:86,dy:18},{id:"n",label:"GND",dx:86,dy:38}] },
  gnd:    { name:"Ground", key:"G", cat:"Sources", w:56, h:46, props:{}, pins:[{id:"g",label:"GND",dx:28,dy:4}] },
  probe:  { name:"Vo Probe", key:"P", cat:"Input/Out", w:72, h:42, props:{}, pins:[{id:"in",label:"Vo",dx:4,dy:21}] },
  sw:     { name:"Switch", key:"S", cat:"Input/Out", w:82, h:46, props:{ closed:false }, pins:[{id:"a",label:"A",dx:4,dy:23},{id:"b",label:"B",dx:78,dy:23}] },
  led:    { name:"5mm LED", key:"L", cat:"Input/Out", w:76, h:48, props:{ color:"#ef4444" }, pins:[{id:"a",label:"+",dx:4,dy:24},{id:"k",label:"-",dx:72,dy:24}] },
  res:    { name:"Resistor", key:"R", cat:"Passives", w:92, h:40, props:{ r:1000 }, pins:[{id:"a",label:"1",dx:4,dy:20},{id:"b",label:"2",dx:88,dy:20}] },
  cap:    { name:"Capacitor", key:"C", cat:"Passives", w:80, h:46, props:{ c:1 }, pins:[{id:"a",label:"+",dx:4,dy:23},{id:"b",label:"-",dx:76,dy:23}] },
  ind:    { name:"Inductor", key:"I", cat:"Passives", w:86, h:40, props:{ l:1 }, pins:[{id:"a",label:"1",dx:4,dy:20},{id:"b",label:"2",dx:82,dy:20}] },   // l in mH
  diode:  { name:"Diode", key:"D", cat:"Semiconductors", w:86, h:42, props:{ vf:0.7 }, pins:[{id:"a",label:"A",dx:4,dy:21},{id:"k",label:"K",dx:82,dy:21}] },
  zener:  { name:"Zener", key:"Z", cat:"Semiconductors", w:86, h:42, props:{ vz:5.1 }, pins:[{id:"a",label:"A",dx:4,dy:21},{id:"k",label:"K",dx:82,dy:21}] },
  npn:    { name:"NPN BJT", key:"T", cat:"Semiconductors", w:78, h:70, props:{ beta:100 }, pins:[{id:"b",label:"B",dx:4,dy:35},{id:"c",label:"C",dx:62,dy:6},{id:"e",label:"E",dx:62,dy:64}] },
  // ideal step-down transformer: vp and vs are the rated primary and secondary voltages (V rms)
  xfmr:   { name:"Transformer", key:"X", cat:"Power ICs", w:104, h:80, props:{ vp:230, vs:12 }, pins:[{id:"p1",label:"P1",dx:4,dy:16},{id:"p2",label:"P2",dx:4,dy:64},{id:"s1",label:"S1",dx:100,dy:16},{id:"s2",label:"S2",dx:100,dy:64}] },
  reg78xx:{ name:"78xx Reg", key:"8", cat:"Power ICs", w:94, h:68, props:{ model:"7805" }, pins:[{id:"in",label:"1:IN",dx:4,dy:22},{id:"gnd",label:"2:GND",dx:47,dy:64},{id:"out",label:"3:OUT",dx:90,dy:22}] },
  ic7400: { name:"7400 NAND", key:"1", cat:"74xx Logic ICs", w:152, h:78, props:{ part:"7400" }, pins:[
    {id:"p1",label:"1:1A",dx:14,dy:74},{id:"p2",label:"2:1B",dx:35,dy:74},{id:"p3",label:"3:1Y",dx:56,dy:74,out:true},
    {id:"p4",label:"4:2A",dx:77,dy:74},{id:"p5",label:"5:2B",dx:98,dy:74},{id:"p6",label:"6:2Y",dx:119,dy:74,out:true},{id:"p7",label:"7:GND",dx:138,dy:74},
    {id:"p14",label:"14:VCC",dx:14,dy:4},{id:"p13",label:"13:4B",dx:35,dy:4},{id:"p12",label:"12:4A",dx:56,dy:4},
    {id:"p11",label:"11:4Y",dx:77,dy:4,out:true},{id:"p10",label:"10:3B",dx:98,dy:4},{id:"p9",label:"9:3A",dx:119,dy:4},{id:"p8",label:"8:3Y",dx:138,dy:4,out:true}
  ]},
  ic7402: { name:"7402 NOR", key:"2", cat:"74xx Logic ICs", w:152, h:78, props:{ part:"7402" }, pins:[
    {id:"p1",label:"1:1Y",dx:14,dy:74,out:true},{id:"p2",label:"2:1A",dx:35,dy:74},{id:"p3",label:"3:1B",dx:56,dy:74},
    {id:"p4",label:"4:2Y",dx:77,dy:74,out:true},{id:"p5",label:"5:2A",dx:98,dy:74},{id:"p6",label:"6:2B",dx:119,dy:74},{id:"p7",label:"7:GND",dx:138,dy:74},
    {id:"p14",label:"14:VCC",dx:14,dy:4},{id:"p13",label:"13:4Y",dx:35,dy:4,out:true},{id:"p12",label:"12:4B",dx:56,dy:4},
    {id:"p11",label:"11:4A",dx:77,dy:4},{id:"p10",label:"10:3Y",dx:98,dy:4,out:true},{id:"p9",label:"9:3B",dx:119,dy:4},{id:"p8",label:"8:3A",dx:138,dy:4}
  ]},
  ic7404: { name:"7404 NOT", key:"3", cat:"74xx Logic ICs", w:152, h:78, props:{ part:"7404" }, pins:[
    {id:"p1",label:"1:1A",dx:14,dy:74},{id:"p2",label:"2:1Y",dx:35,dy:74,out:true},{id:"p3",label:"3:2A",dx:56,dy:74},
    {id:"p4",label:"4:2Y",dx:77,dy:74,out:true},{id:"p5",label:"5:3A",dx:98,dy:74},{id:"p6",label:"6:3Y",dx:119,dy:74,out:true},{id:"p7",label:"7:GND",dx:138,dy:74},
    {id:"p14",label:"14:VCC",dx:14,dy:4},{id:"p13",label:"13:6A",dx:35,dy:4},{id:"p12",label:"12:6Y",dx:56,dy:4,out:true},
    {id:"p11",label:"11:5A",dx:77,dy:4},{id:"p10",label:"10:5Y",dx:98,dy:4,out:true},{id:"p9",label:"9:4A",dx:119,dy:4},{id:"p8",label:"8:4Y",dx:138,dy:4,out:true}
  ]},
  ic7408: { name:"7408 AND", key:"4", cat:"74xx Logic ICs", w:152, h:78, props:{ part:"7408" }, pins:[
    {id:"p1",label:"1:1A",dx:14,dy:74},{id:"p2",label:"2:1B",dx:35,dy:74},{id:"p3",label:"3:1Y",dx:56,dy:74,out:true},
    {id:"p4",label:"4:2A",dx:77,dy:74},{id:"p5",label:"5:2B",dx:98,dy:74},{id:"p6",label:"6:2Y",dx:119,dy:74,out:true},{id:"p7",label:"7:GND",dx:138,dy:74},
    {id:"p14",label:"14:VCC",dx:14,dy:4},{id:"p13",label:"13:4B",dx:35,dy:4},{id:"p12",label:"12:4A",dx:56,dy:4},
    {id:"p11",label:"11:4Y",dx:77,dy:4,out:true},{id:"p10",label:"10:3B",dx:98,dy:4},{id:"p9",label:"9:3A",dx:119,dy:4},{id:"p8",label:"8:3Y",dx:138,dy:4,out:true}
  ]},
  ic7432: { name:"7432 OR", key:"5", cat:"74xx Logic ICs", w:152, h:78, props:{ part:"7432" }, pins:[
    {id:"p1",label:"1:1A",dx:14,dy:74},{id:"p2",label:"2:1B",dx:35,dy:74},{id:"p3",label:"3:1Y",dx:56,dy:74,out:true},
    {id:"p4",label:"4:2A",dx:77,dy:74},{id:"p5",label:"5:2B",dx:98,dy:74},{id:"p6",label:"6:2Y",dx:119,dy:74,out:true},{id:"p7",label:"7:GND",dx:138,dy:74},
    {id:"p14",label:"14:VCC",dx:14,dy:4},{id:"p13",label:"13:4B",dx:35,dy:4},{id:"p12",label:"12:4A",dx:56,dy:4},
    {id:"p11",label:"11:4Y",dx:77,dy:4,out:true},{id:"p10",label:"10:3B",dx:98,dy:4},{id:"p9",label:"9:3A",dx:119,dy:4},{id:"p8",label:"8:3Y",dx:138,dy:4,out:true}
  ]},
  ic7486: { name:"7486 XOR", key:"6", cat:"74xx Logic ICs", w:152, h:78, props:{ part:"7486" }, pins:[
    {id:"p1",label:"1:1A",dx:14,dy:74},{id:"p2",label:"2:1B",dx:35,dy:74},{id:"p3",label:"3:1Y",dx:56,dy:74,out:true},
    {id:"p4",label:"4:2A",dx:77,dy:74},{id:"p5",label:"5:2B",dx:98,dy:74},{id:"p6",label:"6:2Y",dx:119,dy:74,out:true},{id:"p7",label:"7:GND",dx:138,dy:74},
    {id:"p14",label:"14:VCC",dx:14,dy:4},{id:"p13",label:"13:4B",dx:35,dy:4},{id:"p12",label:"12:4A",dx:56,dy:4},
    {id:"p11",label:"11:4Y",dx:77,dy:4,out:true},{id:"p10",label:"10:3B",dx:98,dy:4},{id:"p9",label:"9:3A",dx:119,dy:4},{id:"p8",label:"8:3Y",dx:138,dy:4,out:true}
  ]},
  ic7483: { name:"7483 Adder", key:"7", cat:"74xx Logic ICs", w:170, h:78, props:{ part:"7483" }, pins:[
    {id:"a1",label:"A1",dx:14,dy:74},{id:"b1",label:"B1",dx:35,dy:74},{id:"a2",label:"A2",dx:56,dy:74},{id:"b2",label:"B2",dx:77,dy:74},
    {id:"c0",label:"C0",dx:98,dy:74},{id:"gnd",label:"12:GND",dx:148,dy:74},
    {id:"vcc",label:"5:VCC",dx:14,dy:4},{id:"s1",label:"S1",dx:38,dy:4,out:true},{id:"s2",label:"S2",dx:62,dy:4,out:true},
    {id:"s3",label:"S3",dx:86,dy:4,out:true},{id:"s4",label:"S4",dx:110,dy:4,out:true},{id:"c4",label:"C4",dx:144,dy:4,out:true}
  ]}
};
 
const HOTKEY_MAP = {};
Object.entries(COMP_DEFS).forEach(([type, def]) => {
  if (def.key) HOTKEY_MAP[def.key.toLowerCase()] = type;
});
 
/* ================= ALL PRESETS ================= */
// LED colour sets the forward voltage (typical 5 mm LEDs)
const LED_TYPES = {
  red:    { name: "Red",    hex: "#ef4444", vf: 1.8 },
  yellow: { name: "Yellow", hex: "#facc15", vf: 2.1 },
  green:  { name: "Green",  hex: "#22c55e", vf: 2.2 },
  blue:   { name: "Blue",   hex: "#3b82f6", vf: 3.2 },
  white:  { name: "White",  hex: "#f8fafc", vf: 3.2 },
};
function ledType(color) {
  return Object.values(LED_TYPES).find(t => t.hex === color)
    || (color === "#38bdf8" ? LED_TYPES.blue : LED_TYPES.red);   // older saved boards
}
 
const PRESETS = {
  ohms_law: {
    comps:[{id:"v1",type:"dc_v",x:45,y:130,props:{v:10}},{id:"r1",type:"res",x:205,y:110,props:{r:1000}},{id:"r2",type:"res",x:350,y:180,props:{r:1000}},{id:"vo",type:"probe",x:485,y:130,props:{}},{id:"g1",type:"gnd",x:220,y:295,props:{}}],
    wires:[{from:"v1.p",to:"r1.a",color:"#f87171"},{from:"r1.b",to:"r2.a",color:"#38bdf8"},{from:"r1.b",to:"vo.in",color:"#34d399"},{from:"r2.b",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  wheatstone: {
    comps:[{id:"v1",type:"dc_v",x:30,y:160,props:{v:10}},{id:"r1",type:"res",x:170,y:80,props:{r:1000}},{id:"r2",type:"res",x:330,y:80,props:{r:2000}},{id:"r3",type:"res",x:170,y:230,props:{r:1500}},{id:"r4",type:"res",x:330,y:230,props:{r:3000}},{id:"vo",type:"probe",x:475,y:110,props:{}},{id:"g1",type:"gnd",x:475,y:255,props:{}}],
    wires:[{from:"v1.p",to:"r1.a",color:"#f87171"},{from:"v1.p",to:"r3.a",color:"#f87171"},{from:"r1.b",to:"r2.a",color:"#38bdf8"},{from:"r1.b",to:"vo.in",color:"#34d399"},{from:"r3.b",to:"r4.a",color:"#a78bfa"},{from:"r2.b",to:"g1.g",color:"#94a3b8"},{from:"r4.b",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  // Bridge with an LED across the middle (A -> B): it lights when VA is high enough above VB.
  // R1 = R2 = R3 = 470 Ω, so the bridge balances at R4 = 470 Ω; R4 = 100 Ω starts it unbalanced.
  // 470 Ω arms keep both LEDs clearly lit when unbalanced and under 20 mA even at R4 = 0 or open.
  wheatstone_led: {
    comps:[{id:"v1",type:"dc_v",x:30,y:160,props:{v:12}},{id:"r1",type:"res",x:170,y:80,props:{r:470}},{id:"r2",type:"res",x:330,y:80,props:{r:470}},{id:"r3",type:"res",x:170,y:230,props:{r:470}},{id:"r4",type:"res",x:330,y:230,props:{r:100}},{id:"led1",type:"led",x:255,y:150,props:{color:"#ef4444"}},{id:"vo",type:"probe",x:475,y:110,props:{}},{id:"g1",type:"gnd",x:475,y:255,props:{}}],
    wires:[{from:"v1.p",to:"r1.a",color:"#f87171"},{from:"v1.p",to:"r3.a",color:"#f87171"},{from:"r1.b",to:"r2.a",color:"#38bdf8"},{from:"r1.b",to:"vo.in",color:"#34d399"},{from:"r3.b",to:"r4.a",color:"#a78bfa"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"r3.b",color:"#a78bfa"},{from:"r2.b",to:"g1.g",color:"#94a3b8"},{from:"r4.b",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  // Two LEDs back to back across the middle: red conducts A -> B, green conducts B -> A,
  // so the lit LED shows which way the bridge is unbalanced. Both are dark at balance.
  wheatstone_2led: {
    comps:[{id:"v1",type:"dc_v",x:30,y:160,props:{v:12}},{id:"r1",type:"res",x:170,y:80,props:{r:470}},{id:"r2",type:"res",x:330,y:80,props:{r:470}},{id:"r3",type:"res",x:170,y:230,props:{r:470}},{id:"r4",type:"res",x:330,y:230,props:{r:100}},{id:"led1",type:"led",x:185,y:150,props:{color:"#ef4444"}},{id:"led2",type:"led",x:335,y:150,props:{color:"#22c55e"}},{id:"vo",type:"probe",x:475,y:110,props:{}},{id:"g1",type:"gnd",x:475,y:255,props:{}}],
    wires:[{from:"v1.p",to:"r1.a",color:"#f87171"},{from:"v1.p",to:"r3.a",color:"#f87171"},{from:"r1.b",to:"r2.a",color:"#38bdf8"},{from:"r1.b",to:"vo.in",color:"#34d399"},{from:"r3.b",to:"r4.a",color:"#a78bfa"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"r3.b",color:"#a78bfa"},{from:"r3.b",to:"led2.a",color:"#a78bfa"},{from:"led2.k",to:"r1.b",color:"#38bdf8"},{from:"r2.b",to:"g1.g",color:"#94a3b8"},{from:"r4.b",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_ser_pos: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"d1",type:"diode",x:190,y:110,props:{vf:0.7}},{id:"rl",type:"res",x:340,y:185,props:{r:1000}},{id:"vo",type:"probe",x:485,y:110,props:{}},{id:"g1",type:"gnd",x:220,y:305,props:{}}],
    wires:[{from:"vi.p",to:"d1.k",color:"#a78bfa"},{from:"d1.a",to:"rl.a",color:"#34d399"},{from:"rl.a",to:"vo.in",color:"#34d399"},{from:"rl.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_ser_neg: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"d1",type:"diode",x:190,y:110,props:{vf:0.7}},{id:"rl",type:"res",x:340,y:185,props:{r:1000}},{id:"vo",type:"probe",x:485,y:110,props:{}},{id:"g1",type:"gnd",x:220,y:305,props:{}}],
    wires:[{from:"vi.p",to:"d1.a",color:"#a78bfa"},{from:"d1.k",to:"rl.a",color:"#34d399"},{from:"rl.a",to:"vo.in",color:"#34d399"},{from:"rl.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_ser_pos_pbias: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"d1",type:"diode",x:185,y:105,props:{vf:0.7}},{id:"rl",type:"res",x:320,y:160,props:{r:1000}},{id:"vb",type:"dc_v",x:320,y:240,props:{v:2}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:210,y:335,props:{}}],
    wires:[{from:"vi.p",to:"d1.k",color:"#a78bfa"},{from:"d1.a",to:"rl.a",color:"#34d399"},{from:"rl.a",to:"vo.in",color:"#34d399"},{from:"rl.b",to:"vb.p",color:"#f87171"},{from:"vb.n",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_ser_pos_nbias: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"d1",type:"diode",x:185,y:105,props:{vf:0.7}},{id:"rl",type:"res",x:320,y:160,props:{r:1000}},{id:"vb",type:"dc_v",x:320,y:240,props:{v:2}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:210,y:335,props:{}}],
    wires:[{from:"vi.p",to:"d1.k",color:"#a78bfa"},{from:"d1.a",to:"rl.a",color:"#34d399"},{from:"rl.a",to:"vo.in",color:"#34d399"},{from:"rl.b",to:"vb.n",color:"#f87171"},{from:"vb.p",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_ser_neg_pbias: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"d1",type:"diode",x:185,y:105,props:{vf:0.7}},{id:"rl",type:"res",x:320,y:160,props:{r:1000}},{id:"vb",type:"dc_v",x:320,y:240,props:{v:2}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:210,y:335,props:{}}],
    wires:[{from:"vi.p",to:"d1.a",color:"#a78bfa"},{from:"d1.k",to:"rl.a",color:"#34d399"},{from:"rl.a",to:"vo.in",color:"#34d399"},{from:"rl.b",to:"vb.p",color:"#f87171"},{from:"vb.n",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_ser_neg_nbias: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"d1",type:"diode",x:185,y:105,props:{vf:0.7}},{id:"rl",type:"res",x:320,y:160,props:{r:1000}},{id:"vb",type:"dc_v",x:320,y:240,props:{v:2}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:210,y:335,props:{}}],
    wires:[{from:"vi.p",to:"d1.a",color:"#a78bfa"},{from:"d1.k",to:"rl.a",color:"#34d399"},{from:"rl.a",to:"vo.in",color:"#34d399"},{from:"rl.b",to:"vb.n",color:"#f87171"},{from:"vb.p",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  // Zener diode topic: regulator (12 V in, RS 470 Ω, 5.1 V zener, RL 1 kΩ) and 1000 Hz zener clippers (Vz 3.3 V)
  zener_reg: {
    comps:[{id:"v1",type:"dc_v",x:40,y:150,props:{v:12}},{id:"rs",type:"res",x:185,y:105,props:{r:470}},{id:"z1",type:"zener",x:330,y:185,props:{vz:5.1}},{id:"rl",type:"res",x:450,y:200,props:{r:1000}},{id:"vo",type:"probe",x:560,y:105,props:{}},{id:"g1",type:"gnd",x:280,y:305,props:{}}],
    wires:[{from:"v1.p",to:"rs.a",color:"#f87171"},{from:"rs.b",to:"z1.k",color:"#34d399"},{from:"rs.b",to:"rl.a",color:"#34d399"},{from:"rs.b",to:"vo.in",color:"#34d399"},{from:"z1.a",to:"g1.g",color:"#94a3b8"},{from:"rl.b",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  zener_clip: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"rl",type:"res",x:185,y:105,props:{r:1000}},{id:"z1",type:"zener",x:330,y:185,props:{vz:3.3}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:220,y:305,props:{}}],
    wires:[{from:"vi.p",to:"rl.a",color:"#a78bfa"},{from:"rl.b",to:"z1.k",color:"#34d399"},{from:"rl.b",to:"vo.in",color:"#34d399"},{from:"z1.a",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  zener_b2b: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"rl",type:"res",x:185,y:105,props:{r:1000}},{id:"z1",type:"zener",x:330,y:150,props:{vz:3.3}},{id:"z2",type:"zener",x:330,y:240,props:{vz:3.3}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:220,y:340,props:{}}],
    wires:[{from:"vi.p",to:"rl.a",color:"#a78bfa"},{from:"rl.b",to:"z1.k",color:"#34d399"},{from:"rl.b",to:"vo.in",color:"#34d399"},{from:"z1.a",to:"z2.a",color:"#fbbf24"},{from:"z2.k",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_shunt_pos: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"rl",type:"res",x:185,y:105,props:{r:1000}},{id:"d1",type:"diode",x:330,y:185,props:{vf:0.7}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:220,y:305,props:{}}],
    wires:[{from:"vi.p",to:"rl.a",color:"#a78bfa"},{from:"rl.b",to:"d1.a",color:"#34d399"},{from:"rl.b",to:"vo.in",color:"#34d399"},{from:"d1.k",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_shunt_neg: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"rl",type:"res",x:185,y:105,props:{r:1000}},{id:"d1",type:"diode",x:330,y:185,props:{vf:0.7}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:220,y:305,props:{}}],
    wires:[{from:"vi.p",to:"rl.a",color:"#a78bfa"},{from:"rl.b",to:"d1.k",color:"#34d399"},{from:"rl.b",to:"vo.in",color:"#34d399"},{from:"d1.a",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_shunt_pos_pbias: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"rl",type:"res",x:185,y:105,props:{r:1000}},{id:"d1",type:"diode",x:320,y:160,props:{vf:0.7}},{id:"vb",type:"dc_v",x:320,y:240,props:{v:2}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:210,y:335,props:{}}],
    wires:[{from:"vi.p",to:"rl.a",color:"#a78bfa"},{from:"rl.b",to:"d1.a",color:"#34d399"},{from:"rl.b",to:"vo.in",color:"#34d399"},{from:"d1.k",to:"vb.p",color:"#f87171"},{from:"vb.n",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_shunt_pos_nbias: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"rl",type:"res",x:185,y:105,props:{r:1000}},{id:"d1",type:"diode",x:320,y:160,props:{vf:0.7}},{id:"vb",type:"dc_v",x:320,y:240,props:{v:2}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:210,y:335,props:{}}],
    wires:[{from:"vi.p",to:"rl.a",color:"#a78bfa"},{from:"rl.b",to:"d1.a",color:"#34d399"},{from:"rl.b",to:"vo.in",color:"#34d399"},{from:"d1.k",to:"vb.n",color:"#f87171"},{from:"vb.p",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_shunt_neg_pbias: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"rl",type:"res",x:185,y:105,props:{r:1000}},{id:"d1",type:"diode",x:320,y:160,props:{vf:0.7}},{id:"vb",type:"dc_v",x:320,y:240,props:{v:2}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:210,y:335,props:{}}],
    wires:[{from:"vi.p",to:"rl.a",color:"#a78bfa"},{from:"rl.b",to:"d1.k",color:"#34d399"},{from:"rl.b",to:"vo.in",color:"#34d399"},{from:"d1.a",to:"vb.p",color:"#f87171"},{from:"vb.n",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_shunt_neg_nbias: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"rl",type:"res",x:185,y:105,props:{r:1000}},{id:"d1",type:"diode",x:320,y:160,props:{vf:0.7}},{id:"vb",type:"dc_v",x:320,y:240,props:{v:2}},{id:"vo",type:"probe",x:480,y:105,props:{}},{id:"g1",type:"gnd",x:210,y:335,props:{}}],
    wires:[{from:"vi.p",to:"rl.a",color:"#a78bfa"},{from:"rl.b",to:"d1.k",color:"#34d399"},{from:"rl.b",to:"vo.in",color:"#34d399"},{from:"d1.a",to:"vb.n",color:"#f87171"},{from:"vb.p",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clip_dual: {
    comps:[
      {id:"vi",type:"ac_v",x:30,y:150,props:{vp:5,freq:1000}},
      {id:"rl",type:"res",x:150,y:95,props:{r:1000}},
      {id:"d1",type:"diode",x:260,y:155,props:{vf:0.7}},
      {id:"vb1",type:"dc_v",x:260,y:235,props:{v:2}},
      {id:"d2",type:"diode",x:380,y:155,props:{vf:0.7}},
      {id:"vb2",type:"dc_v",x:380,y:235,props:{v:2}},
      {id:"vo",type:"probe",x:505,y:95,props:{}},
      {id:"g1",type:"gnd",x:310,y:335,props:{}}
    ],
    wires:[
      {from:"vi.p",to:"rl.a",color:"#a78bfa"},
      {from:"rl.b",to:"d1.a",color:"#34d399"},{from:"rl.b",to:"d2.k",color:"#34d399"},{from:"rl.b",to:"vo.in",color:"#34d399"},
      {from:"d1.k",to:"vb1.p",color:"#f87171"},{from:"vb1.n",to:"g1.g",color:"#94a3b8"},
      {from:"d2.a",to:"vb2.n",color:"#fbbf24"},{from:"vb2.p",to:"g1.g",color:"#94a3b8"},
      {from:"vi.n",to:"g1.g",color:"#94a3b8"}
    ]
  },
  // Clamper presets use RL = 100 kΩ: RC = 100 ms ≫ T = 1 ms, so the clamp is flat like the textbook.
  // With the lab RL = 1 kΩ (RC = T) the capacitor sags each cycle and the top of the wave tilts.
  clamp_pos: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"c1",type:"cap",x:185,y:105,props:{c:1}},{id:"d1",type:"diode",x:300,y:185,props:{vf:0.7}},{id:"rl",type:"res",x:410,y:185,props:{r:100000}},{id:"vo",type:"probe",x:520,y:105,props:{}},{id:"g1",type:"gnd",x:280,y:305,props:{}}],
    wires:[{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"c1.b",to:"d1.k",color:"#34d399"},{from:"c1.b",to:"rl.a",color:"#34d399"},{from:"c1.b",to:"vo.in",color:"#34d399"},{from:"d1.a",to:"g1.g",color:"#94a3b8"},{from:"rl.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clamp_neg: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"c1",type:"cap",x:185,y:105,props:{c:1}},{id:"d1",type:"diode",x:300,y:185,props:{vf:0.7}},{id:"rl",type:"res",x:410,y:185,props:{r:100000}},{id:"vo",type:"probe",x:520,y:105,props:{}},{id:"g1",type:"gnd",x:280,y:305,props:{}}],
    wires:[{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"c1.b",to:"d1.a",color:"#34d399"},{from:"c1.b",to:"rl.a",color:"#34d399"},{from:"c1.b",to:"vo.in",color:"#34d399"},{from:"d1.k",to:"g1.g",color:"#94a3b8"},{from:"rl.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clamp_pos_pbias: {
    comps:[{id:"vi",type:"ac_v",x:35,y:150,props:{vp:5,freq:1000}},{id:"c1",type:"cap",x:175,y:105,props:{c:1}},{id:"d1",type:"diode",x:295,y:160,props:{vf:0.7}},{id:"vb",type:"dc_v",x:295,y:240,props:{v:2}},{id:"rl",type:"res",x:420,y:185,props:{r:100000}},{id:"vo",type:"probe",x:530,y:105,props:{}},{id:"g1",type:"gnd",x:260,y:335,props:{}}],
    wires:[{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"c1.b",to:"d1.k",color:"#34d399"},{from:"c1.b",to:"rl.a",color:"#34d399"},{from:"c1.b",to:"vo.in",color:"#34d399"},{from:"d1.a",to:"vb.p",color:"#f87171"},{from:"vb.n",to:"g1.g",color:"#94a3b8"},{from:"rl.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clamp_pos_nbias: {
    comps:[{id:"vi",type:"ac_v",x:35,y:150,props:{vp:5,freq:1000}},{id:"c1",type:"cap",x:175,y:105,props:{c:1}},{id:"d1",type:"diode",x:295,y:160,props:{vf:0.7}},{id:"vb",type:"dc_v",x:295,y:240,props:{v:2}},{id:"rl",type:"res",x:420,y:185,props:{r:100000}},{id:"vo",type:"probe",x:530,y:105,props:{}},{id:"g1",type:"gnd",x:260,y:335,props:{}}],
    wires:[{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"c1.b",to:"d1.k",color:"#34d399"},{from:"c1.b",to:"rl.a",color:"#34d399"},{from:"c1.b",to:"vo.in",color:"#34d399"},{from:"d1.a",to:"vb.n",color:"#f87171"},{from:"vb.p",to:"g1.g",color:"#94a3b8"},{from:"rl.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clamp_neg_pbias: {
    comps:[{id:"vi",type:"ac_v",x:35,y:150,props:{vp:5,freq:1000}},{id:"c1",type:"cap",x:175,y:105,props:{c:1}},{id:"d1",type:"diode",x:295,y:160,props:{vf:0.7}},{id:"vb",type:"dc_v",x:295,y:240,props:{v:2}},{id:"rl",type:"res",x:420,y:185,props:{r:100000}},{id:"vo",type:"probe",x:530,y:105,props:{}},{id:"g1",type:"gnd",x:260,y:335,props:{}}],
    wires:[{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"c1.b",to:"d1.a",color:"#34d399"},{from:"c1.b",to:"rl.a",color:"#34d399"},{from:"c1.b",to:"vo.in",color:"#34d399"},{from:"d1.k",to:"vb.p",color:"#f87171"},{from:"vb.n",to:"g1.g",color:"#94a3b8"},{from:"rl.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  clamp_neg_nbias: {
    comps:[{id:"vi",type:"ac_v",x:35,y:150,props:{vp:5,freq:1000}},{id:"c1",type:"cap",x:175,y:105,props:{c:1}},{id:"d1",type:"diode",x:295,y:160,props:{vf:0.7}},{id:"vb",type:"dc_v",x:295,y:240,props:{v:2}},{id:"rl",type:"res",x:420,y:185,props:{r:100000}},{id:"vo",type:"probe",x:530,y:105,props:{}},{id:"g1",type:"gnd",x:260,y:335,props:{}}],
    wires:[{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"c1.b",to:"d1.a",color:"#34d399"},{from:"c1.b",to:"rl.a",color:"#34d399"},{from:"c1.b",to:"vo.in",color:"#34d399"},{from:"d1.k",to:"vb.n",color:"#f87171"},{from:"vb.p",to:"g1.g",color:"#94a3b8"},{from:"rl.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  doubler: {
    comps:[{id:"vi",type:"ac_v",x:35,y:150,props:{vp:5,freq:1000}},{id:"c1",type:"cap",x:160,y:115,props:{c:1}},{id:"d1",type:"diode",x:270,y:190,props:{vf:0}},{id:"d2",type:"diode",x:370,y:115,props:{vf:0}},{id:"c2",type:"cap",x:480,y:190,props:{c:1}},{id:"rl",type:"res",x:560,y:200,props:{r:10000}},{id:"vo",type:"probe",x:580,y:115,props:{}},{id:"g1",type:"gnd",x:280,y:305,props:{}}],
    wires:[{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"c1.b",to:"d1.k",color:"#38bdf8"},{from:"c1.b",to:"d2.a",color:"#38bdf8"},{from:"d2.k",to:"c2.a",color:"#34d399"},{from:"d2.k",to:"vo.in",color:"#34d399"},{from:"d2.k",to:"rl.a",color:"#34d399"},{from:"rl.b",to:"g1.g",color:"#94a3b8"},{from:"d1.a",to:"g1.g",color:"#94a3b8"},{from:"c2.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  // Multiplier presets (1000 Hz, C = 1 µF): ideal diodes (Vf = 0 V) with a real load RL, so Vo sits close
  // to n·Vm (about 9 V, 14 V, 18 V for Vm = 5 V) but still shows the sawtooth ripple of a loaded circuit.
  // RL is chosen per preset (10 kΩ, 47 kΩ, 56 kΩ) so the ripple is clearly visible on each.
  // Students can set each diode's Vf to 0.7 V to see real silicon diodes (n·Vm − n·0.7 V).
  // Half-wave tripler (C1, D1, C2, D2, C3, D3). The textbook takes Vo = 3Vm across C1 + C3, so
  // ground sits on that end of the source (vi.p) and the probe at node C reads 3Vm directly.
  tripler: {
    comps:[{id:"vi",type:"ac_v",x:25,y:190,props:{vp:5,freq:1000}},{id:"g1",type:"gnd",x:40,y:60,props:{}},{id:"c1",type:"cap",x:150,y:90,props:{c:1}},{id:"d1",type:"diode",x:150,y:300,props:{vf:0}},{id:"d2",type:"diode",x:300,y:190,props:{vf:0}},{id:"c2",type:"cap",x:300,y:370,props:{c:1}},{id:"c3",type:"cap",x:300,y:40,props:{c:1}},{id:"d3",type:"diode",x:450,y:190,props:{vf:0}},{id:"rl",type:"res",x:560,y:250,props:{r:47000}},{id:"vo",type:"probe",x:575,y:120,props:{}}],
    wires:[{from:"vi.p",to:"g1.g",color:"#94a3b8"},{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"c1.b",to:"d1.k",color:"#38bdf8"},{from:"vi.n",to:"d1.a",color:"#f472b6"},{from:"c1.b",to:"d2.a",color:"#38bdf8"},{from:"c1.b",to:"c3.a",color:"#38bdf8"},{from:"d2.k",to:"c2.a",color:"#fbbf24"},{from:"vi.n",to:"c2.b",color:"#f472b6"},{from:"d2.k",to:"d3.a",color:"#fbbf24"},{from:"c3.b",to:"d3.k",color:"#34d399"},{from:"d3.k",to:"vo.in",color:"#34d399"},{from:"d3.k",to:"rl.a",color:"#34d399"},{from:"rl.b",to:"g1.g",color:"#94a3b8"}]
  },
  // Half-wave quadrupler: the tripler plus C4 and D4; Vo = 4Vm across C2 + C4, ground at vi.n.
  // RL goes from the output to ground.
  quadrupler: {
    comps:[{id:"vi",type:"ac_v",x:25,y:190,props:{vp:5,freq:1000}},{id:"g1",type:"gnd",x:40,y:380,props:{}},{id:"c1",type:"cap",x:150,y:90,props:{c:1}},{id:"d1",type:"diode",x:150,y:300,props:{vf:0}},{id:"d2",type:"diode",x:270,y:190,props:{vf:0}},{id:"c2",type:"cap",x:270,y:380,props:{c:1}},{id:"c3",type:"cap",x:270,y:40,props:{c:1}},{id:"d3",type:"diode",x:390,y:190,props:{vf:0}},{id:"d4",type:"diode",x:470,y:280,props:{vf:0}},{id:"c4",type:"cap",x:410,y:380,props:{c:1}},{id:"rl",type:"res",x:560,y:410,props:{r:56000}},{id:"vo",type:"probe",x:580,y:330,props:{}}],
    wires:[{from:"vi.n",to:"g1.g",color:"#94a3b8"},{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"c1.b",to:"d1.k",color:"#38bdf8"},{from:"vi.n",to:"d1.a",color:"#94a3b8"},{from:"c1.b",to:"d2.a",color:"#38bdf8"},{from:"c1.b",to:"c3.a",color:"#38bdf8"},{from:"d2.k",to:"c2.a",color:"#fbbf24"},{from:"vi.n",to:"c2.b",color:"#94a3b8"},{from:"d2.k",to:"d3.a",color:"#fbbf24"},{from:"c3.b",to:"d3.k",color:"#34d399"},{from:"d3.k",to:"d4.a",color:"#34d399"},{from:"d2.k",to:"c4.a",color:"#fbbf24"},{from:"d4.k",to:"c4.b",color:"#f472b6"},{from:"d4.k",to:"vo.in",color:"#f472b6"},{from:"d4.k",to:"rl.a",color:"#f472b6"},{from:"rl.b",to:"g1.g",color:"#94a3b8"}]
  },
 
  // Power supply (class notes): 230 V rms mains -> 230 V : 12 V step-down transformer -> bridge D1-D4
  // -> 470 µF filter -> 0.1 µF -> 7805 -> 0.1 µF -> RL. Mains runs at 50 Hz, the one exception to 1000 Hz.
  regulator_7805: {
    comps:[{id:"vi",type:"ac_v",x:10,y:160,props:{vp:325,freq:50}},{id:"t1",type:"xfmr",x:120,y:140,props:{vp:230,vs:12}},{id:"d1",type:"diode",x:250,y:80,props:{vf:0.7}},{id:"d4",type:"diode",x:360,y:80,props:{vf:0.7}},{id:"d2",type:"diode",x:250,y:250,props:{vf:0.7}},{id:"d3",type:"diode",x:360,y:250,props:{vf:0.7}},{id:"c1",type:"cap",x:465,y:150,props:{c:470}},{id:"c2",type:"cap",x:465,y:230,props:{c:0.1}},{id:"reg1",type:"reg78xx",x:560,y:40,props:{model:"7805"}},{id:"c3",type:"cap",x:580,y:150,props:{c:0.1}},{id:"rl",type:"res",x:580,y:230,props:{r:1000}},{id:"vo",type:"probe",x:590,y:300,props:{}},{id:"g1",type:"gnd",x:470,y:390,props:{}}],
    wires:[{from:"vi.p",to:"t1.p1",color:"#a78bfa"},{from:"vi.n",to:"t1.p2",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"},{from:"t1.s1",to:"d1.k",color:"#fbbf24"},{from:"d1.k",to:"d4.a",color:"#fbbf24"},{from:"t1.s2",to:"d2.k",color:"#38bdf8"},{from:"d2.k",to:"d3.a",color:"#38bdf8"},{from:"d1.a",to:"d2.a",color:"#94a3b8"},{from:"d2.a",to:"g1.g",color:"#94a3b8"},{from:"d4.k",to:"d3.k",color:"#f87171"},{from:"d4.k",to:"c1.a",color:"#f87171"},{from:"c1.a",to:"c2.a",color:"#f87171"},{from:"c1.a",to:"reg1.in",color:"#f87171"},{from:"c1.b",to:"g1.g",color:"#94a3b8"},{from:"c2.b",to:"g1.g",color:"#94a3b8"},{from:"reg1.gnd",to:"g1.g",color:"#94a3b8"},{from:"reg1.out",to:"c3.a",color:"#34d399"},{from:"reg1.out",to:"rl.a",color:"#34d399"},{from:"reg1.out",to:"vo.in",color:"#34d399"},{from:"c3.b",to:"g1.g",color:"#94a3b8"},{from:"rl.b",to:"g1.g",color:"#94a3b8"}]
  },
  // RC filters: R = 1 kΩ, C = 0.159 µF gives fc = 1/(2πRC) ≈ 1 kHz, the same as the 1 kHz input,
  // so Vout = 0.707 × 5 V ≈ 3.54 V, matching the RL presets.
  rc_lpf: {
    comps:[{id:"vi",type:"ac_v",x:40,y:140,props:{vp:5,freq:1000}},{id:"r1",type:"res",x:190,y:115,props:{r:1000}},{id:"c1",type:"cap",x:330,y:190,props:{c:0.159}},{id:"vo",type:"probe",x:480,y:115,props:{}},{id:"g1",type:"gnd",x:230,y:295,props:{}}],
    wires:[{from:"vi.p",to:"r1.a",color:"#a78bfa"},{from:"r1.b",to:"c1.a",color:"#34d399"},{from:"r1.b",to:"vo.in",color:"#34d399"},{from:"c1.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  rc_hpf: {
    comps:[{id:"vi",type:"ac_v",x:40,y:140,props:{vp:5,freq:1000}},{id:"c1",type:"cap",x:190,y:115,props:{c:0.159}},{id:"r1",type:"res",x:330,y:190,props:{r:1000}},{id:"vo",type:"probe",x:480,y:115,props:{}},{id:"g1",type:"gnd",x:230,y:295,props:{}}],
    wires:[{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"c1.b",to:"r1.a",color:"#34d399"},{from:"c1.b",to:"vo.in",color:"#34d399"},{from:"r1.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  // RL filters (lab values): L = 1 mH, R = 6.28 Ω, so fc = R / (2πL) ≈ 1 kHz; the input is set to fc
  // RLC resonant filters: L = 25.33 mH, C = 1 µF → f0 = 1/(2π√(LC)) = 1000 Hz, the lab frequency.
  // Series circuits R = 50 Ω: Q = (1/R)√(L/C) ≈ 3.2, BW = R/(2πL) ≈ 314 Hz.
  // Parallel circuits R = 500 Ω: Q = R√(C/L) ≈ 3.1, BW = 1/(2πRC) ≈ 318 Hz.
  rlc_ser_bp: {
    comps:[{id:"vi",type:"ac_v",x:40,y:140,props:{vp:5,freq:1000}},{id:"l1",type:"ind",x:165,y:110,props:{l:25.33}},{id:"c1",type:"cap",x:290,y:110,props:{c:1}},{id:"r1",type:"res",x:400,y:190,props:{r:50}},{id:"vo",type:"probe",x:510,y:110,props:{}},{id:"g1",type:"gnd",x:240,y:300,props:{}}],
    wires:[{from:"vi.p",to:"l1.a",color:"#a78bfa"},{from:"l1.b",to:"c1.a",color:"#38bdf8"},{from:"c1.b",to:"r1.a",color:"#34d399"},{from:"c1.b",to:"vo.in",color:"#34d399"},{from:"r1.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  rlc_ser_bs: {
    comps:[{id:"vi",type:"ac_v",x:40,y:140,props:{vp:5,freq:1000}},{id:"r1",type:"res",x:180,y:105,props:{r:50}},{id:"l1",type:"ind",x:320,y:165,props:{l:25.33}},{id:"c1",type:"cap",x:320,y:245,props:{c:1}},{id:"vo",type:"probe",x:500,y:105,props:{}},{id:"g1",type:"gnd",x:230,y:335,props:{}}],
    wires:[{from:"vi.p",to:"r1.a",color:"#a78bfa"},{from:"r1.b",to:"l1.a",color:"#34d399"},{from:"r1.b",to:"vo.in",color:"#34d399"},{from:"l1.b",to:"c1.a",color:"#38bdf8"},{from:"c1.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  rlc_par_bp: {
    comps:[{id:"vi",type:"ac_v",x:40,y:140,props:{vp:5,freq:1000}},{id:"r1",type:"res",x:180,y:105,props:{r:500}},{id:"l1",type:"ind",x:300,y:185,props:{l:25.33}},{id:"c1",type:"cap",x:420,y:185,props:{c:1}},{id:"vo",type:"probe",x:510,y:105,props:{}},{id:"g1",type:"gnd",x:250,y:320,props:{}}],
    wires:[{from:"vi.p",to:"r1.a",color:"#a78bfa"},{from:"r1.b",to:"l1.a",color:"#34d399"},{from:"r1.b",to:"c1.a",color:"#34d399"},{from:"r1.b",to:"vo.in",color:"#34d399"},{from:"l1.b",to:"g1.g",color:"#94a3b8"},{from:"c1.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  rlc_par_bs: {
    comps:[{id:"vi",type:"ac_v",x:40,y:150,props:{vp:5,freq:1000}},{id:"l1",type:"ind",x:180,y:80,props:{l:25.33}},{id:"c1",type:"cap",x:180,y:170,props:{c:1}},{id:"r1",type:"res",x:380,y:200,props:{r:500}},{id:"vo",type:"probe",x:500,y:110,props:{}},{id:"g1",type:"gnd",x:240,y:320,props:{}}],
    wires:[{from:"vi.p",to:"l1.a",color:"#a78bfa"},{from:"vi.p",to:"c1.a",color:"#a78bfa"},{from:"l1.b",to:"c1.b",color:"#38bdf8"},{from:"l1.b",to:"r1.a",color:"#34d399"},{from:"r1.a",to:"vo.in",color:"#34d399"},{from:"r1.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  rl_lpf: {
    comps:[{id:"vi",type:"ac_v",x:40,y:140,props:{vp:5,freq:1000}},{id:"l1",type:"ind",x:190,y:115,props:{l:1}},{id:"r1",type:"res",x:330,y:190,props:{r:6.28}},{id:"vo",type:"probe",x:480,y:115,props:{}},{id:"g1",type:"gnd",x:230,y:295,props:{}}],
    wires:[{from:"vi.p",to:"l1.a",color:"#a78bfa"},{from:"l1.b",to:"r1.a",color:"#34d399"},{from:"l1.b",to:"vo.in",color:"#34d399"},{from:"r1.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  rl_hpf: {
    comps:[{id:"vi",type:"ac_v",x:40,y:140,props:{vp:5,freq:1000}},{id:"r1",type:"res",x:190,y:115,props:{r:6.28}},{id:"l1",type:"ind",x:330,y:190,props:{l:1}},{id:"vo",type:"probe",x:480,y:115,props:{}},{id:"g1",type:"gnd",x:230,y:295,props:{}}],
    wires:[{from:"vi.p",to:"r1.a",color:"#a78bfa"},{from:"r1.b",to:"l1.a",color:"#34d399"},{from:"r1.b",to:"vo.in",color:"#34d399"},{from:"l1.b",to:"g1.g",color:"#94a3b8"},{from:"vi.n",to:"g1.g",color:"#94a3b8"}]
  },
  bjt_amp: {
    comps:[{id:"v1",type:"dc_v",x:35,y:110,props:{v:12}},{id:"r1",type:"res",x:160,y:70,props:{r:33000}},{id:"r2",type:"res",x:160,y:220,props:{r:10000}},{id:"rc",type:"res",x:320,y:70,props:{r:2200}},{id:"q1",type:"npn",x:300,y:150,props:{beta:100}},{id:"re",type:"res",x:320,y:250,props:{r:470}},{id:"vo",type:"probe",x:460,y:135,props:{}},{id:"g1",type:"gnd",x:210,y:335,props:{}}],
    wires:[{from:"v1.p",to:"r1.a",color:"#f87171"},{from:"v1.p",to:"rc.a",color:"#f87171"},{from:"r1.b",to:"q1.b",color:"#38bdf8"},{from:"r2.a",to:"q1.b",color:"#38bdf8"},{from:"rc.b",to:"q1.c",color:"#34d399"},{from:"q1.c",to:"vo.in",color:"#34d399"},{from:"q1.e",to:"re.a",color:"#a78bfa"},{from:"r2.b",to:"g1.g",color:"#94a3b8"},{from:"re.b",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  bjt_switch: {
    comps:[{id:"v1",type:"dc_v",x:35,y:120,props:{v:5}},{id:"sw1",type:"sw",x:140,y:180,props:{closed:true}},{id:"rb",type:"res",x:235,y:183,props:{r:1000}},{id:"q1",type:"npn",x:340,y:160,props:{beta:100}},{id:"rc",type:"res",x:360,y:65,props:{r:330}},{id:"led1",type:"led",x:470,y:62,props:{color:"#ef4444"}},{id:"g1",type:"gnd",x:350,y:285,props:{}}],
    wires:[{from:"v1.p",to:"sw1.a",color:"#f87171"},{from:"v1.p",to:"led1.a",color:"#f87171"},{from:"led1.k",to:"rc.b",color:"#38bdf8"},{from:"rc.a",to:"q1.c",color:"#38bdf8"},{from:"sw1.b",to:"rb.a",color:"#fbbf24"},{from:"rb.b",to:"q1.b",color:"#fbbf24"},{from:"q1.e",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  dig_switches: {
    comps:[{id:"v1",type:"dc_v",x:35,y:130,props:{v:5}},{id:"sw1",type:"sw",x:150,y:115,props:{closed:true}},{id:"sw2",type:"sw",x:255,y:115,props:{closed:true}},{id:"r1",type:"res",x:365,y:118,props:{r:330}},{id:"led1",type:"led",x:480,y:115,props:{color:"#22c55e"}},{id:"g1",type:"gnd",x:350,y:250,props:{}}],
    wires:[{from:"v1.p",to:"sw1.a",color:"#f87171"},{from:"sw1.b",to:"sw2.a",color:"#fbbf24"},{from:"sw2.b",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  dig_switches_or: {
    comps:[{id:"v1",type:"dc_v",x:35,y:130,props:{v:5}},{id:"sw1",type:"sw",x:175,y:85,props:{closed:true}},{id:"sw2",type:"sw",x:175,y:165,props:{closed:false}},{id:"r1",type:"res",x:325,y:125,props:{r:330}},{id:"led1",type:"led",x:445,y:122,props:{color:"#22c55e"}},{id:"g1",type:"gnd",x:340,y:255,props:{}}],
    wires:[{from:"v1.p",to:"sw1.a",color:"#f87171"},{from:"v1.p",to:"sw2.a",color:"#f87171"},{from:"sw1.b",to:"r1.a",color:"#fbbf24"},{from:"sw2.b",to:"r1.a",color:"#fbbf24"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  dig_transistors: {
    comps:[{id:"v1",type:"dc_v",x:30,y:120,props:{v:5}},{id:"sw1",type:"sw",x:135,y:180,props:{closed:false}},{id:"rb",type:"res",x:230,y:183,props:{r:4700}},{id:"q1",type:"npn",x:335,y:160,props:{beta:100}},{id:"rc",type:"res",x:355,y:65,props:{r:1000}},{id:"led1",type:"led",x:465,y:115,props:{color:"#ef4444"}},{id:"g1",type:"gnd",x:340,y:285,props:{}}],
    wires:[{from:"v1.p",to:"rc.a",color:"#f87171"},{from:"v1.p",to:"sw1.a",color:"#f87171"},{from:"rc.b",to:"q1.c",color:"#38bdf8"},{from:"q1.c",to:"led1.a",color:"#38bdf8"},{from:"sw1.b",to:"rb.a",color:"#fbbf24"},{from:"rb.b",to:"q1.b",color:"#fbbf24"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"q1.e",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  // RTL NAND: two NPN transistors in series pull the output low only when both inputs are 1
  dig_rtl_nand: {
    comps:[{id:"v1",type:"dc_v",x:20,y:170,props:{v:5}},{id:"swA",type:"sw",x:130,y:90,props:{closed:true}},{id:"rbA",type:"res",x:235,y:93,props:{r:4700}},{id:"q1",type:"npn",x:350,y:70,props:{beta:100}},{id:"swB",type:"sw",x:130,y:250,props:{closed:false}},{id:"rbB",type:"res",x:235,y:253,props:{r:4700}},{id:"q2",type:"npn",x:350,y:230,props:{beta:100}},{id:"rc",type:"res",x:440,y:20,props:{r:1000}},{id:"led1",type:"led",x:560,y:120,props:{color:"#ef4444"}},{id:"g1",type:"gnd",x:300,y:380,props:{}}],
    wires:[{from:"v1.p",to:"rc.a",color:"#f87171"},{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"v1.p",to:"swB.a",color:"#f87171"},{from:"rc.b",to:"led1.a",color:"#38bdf8"},{from:"q1.c",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"rbA.a",color:"#fbbf24"},{from:"rbA.b",to:"q1.b",color:"#fbbf24"},{from:"swB.b",to:"rbB.a",color:"#a78bfa"},{from:"rbB.b",to:"q2.b",color:"#a78bfa"},{from:"q1.e",to:"q2.c",color:"#34d399"},{from:"q2.e",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  // RTL NOR: two NPN transistors in parallel pull the output low when either input is 1
  dig_rtl_nor: {
    comps:[{id:"v1",type:"dc_v",x:20,y:170,props:{v:5}},{id:"swA",type:"sw",x:130,y:90,props:{closed:false}},{id:"rbA",type:"res",x:235,y:93,props:{r:4700}},{id:"q1",type:"npn",x:350,y:70,props:{beta:100}},{id:"swB",type:"sw",x:130,y:250,props:{closed:false}},{id:"rbB",type:"res",x:235,y:253,props:{r:4700}},{id:"q2",type:"npn",x:350,y:230,props:{beta:100}},{id:"rc",type:"res",x:440,y:20,props:{r:1000}},{id:"led1",type:"led",x:560,y:120,props:{color:"#ef4444"}},{id:"g1",type:"gnd",x:300,y:380,props:{}}],
    wires:[{from:"v1.p",to:"rc.a",color:"#f87171"},{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"v1.p",to:"swB.a",color:"#f87171"},{from:"rc.b",to:"led1.a",color:"#38bdf8"},{from:"q1.c",to:"led1.a",color:"#38bdf8"},{from:"q2.c",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"rbA.a",color:"#fbbf24"},{from:"rbA.b",to:"q1.b",color:"#fbbf24"},{from:"swB.b",to:"rbB.a",color:"#a78bfa"},{from:"rbB.b",to:"q2.b",color:"#a78bfa"},{from:"q1.e",to:"g1.g",color:"#94a3b8"},{from:"q2.e",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"}]
  },
  // Pull-up / pull-down topic: one 7408 AND gate with pin 2 tied to +5 V, so the LED shows Y = A.
  pud_floating: {
    comps:[{id:"v1",type:"dc_v",x:30,y:130,props:{v:5}},{id:"ic1",type:"ic7408",x:265,y:125,props:{part:"7408"}},{id:"r1",type:"res",x:445,y:190,props:{r:330}},{id:"led1",type:"led",x:545,y:187,props:{color:"#22c55e"}},{id:"swA",type:"sw",x:135,y:95,props:{closed:false}},{id:"g1",type:"gnd",x:380,y:295,props:{}}],
    wires:[{from:"v1.p",to:"ic1.p14",color:"#f87171"},{from:"v1.p",to:"ic1.p2",color:"#f87171"},{from:"ic1.p7",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"ic1.p3",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"swA.b",to:"ic1.p1",color:"#fbbf24"}]
  },
  pud_pulldown: {
    comps:[{id:"v1",type:"dc_v",x:30,y:130,props:{v:5}},{id:"ic1",type:"ic7408",x:265,y:125,props:{part:"7408"}},{id:"r1",type:"res",x:445,y:190,props:{r:330}},{id:"led1",type:"led",x:545,y:187,props:{color:"#22c55e"}},{id:"swA",type:"sw",x:135,y:95,props:{closed:false}},{id:"rpd",type:"res",x:135,y:185,props:{r:1000}},{id:"g1",type:"gnd",x:380,y:295,props:{}}],
    wires:[{from:"v1.p",to:"ic1.p14",color:"#f87171"},{from:"v1.p",to:"ic1.p2",color:"#f87171"},{from:"ic1.p7",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"ic1.p3",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"swA.b",to:"ic1.p1",color:"#fbbf24"},{from:"swA.b",to:"rpd.a",color:"#fbbf24"},{from:"rpd.b",to:"g1.g",color:"#94a3b8"}]
  },
  pud_pullup: {
    comps:[{id:"v1",type:"dc_v",x:30,y:130,props:{v:5}},{id:"ic1",type:"ic7408",x:265,y:125,props:{part:"7408"}},{id:"r1",type:"res",x:445,y:190,props:{r:330}},{id:"led1",type:"led",x:545,y:187,props:{color:"#22c55e"}},{id:"rpu",type:"res",x:135,y:49,props:{r:10000}},{id:"swA",type:"sw",x:135,y:185,props:{closed:false}},{id:"g1",type:"gnd",x:380,y:295,props:{}}],
    wires:[{from:"v1.p",to:"ic1.p14",color:"#f87171"},{from:"v1.p",to:"ic1.p2",color:"#f87171"},{from:"ic1.p7",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"ic1.p3",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"v1.p",to:"rpu.a",color:"#f87171"},{from:"rpu.b",to:"ic1.p1",color:"#fbbf24"},{from:"rpu.b",to:"swA.a",color:"#fbbf24"},{from:"swA.b",to:"g1.g",color:"#94a3b8"}]
  },
  dig_7408_7432: {
    comps:[{id:"v1",type:"dc_v",x:30,y:130,props:{v:5}},{id:"swA",type:"sw",x:135,y:95,props:{closed:true}},{id:"swB",type:"sw",x:135,y:185,props:{closed:true}},{id:"ic1",type:"ic7408",x:265,y:125,props:{part:"7408"}},{id:"r1",type:"res",x:445,y:190,props:{r:330}},{id:"led1",type:"led",x:545,y:187,props:{color:"#22c55e"}},{id:"rpA",type:"res",x:135,y:49,props:{r:1000}},{id:"rpB",type:"res",x:135,y:237,props:{r:1000}},{id:"g1",type:"gnd",x:380,y:295,props:{}}],
    wires:[{from:"v1.p",to:"ic1.p14",color:"#f87171"},{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"v1.p",to:"swB.a",color:"#f87171"},{from:"ic1.p7",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"ic1.p1",color:"#fbbf24"},{from:"swB.b",to:"ic1.p2",color:"#fbbf24"},{from:"ic1.p3",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"rpA.a",color:"#fbbf24"},{from:"rpA.b",to:"g1.g",color:"#94a3b8"},{from:"swB.b",to:"rpB.a",color:"#fbbf24"},{from:"rpB.b",to:"g1.g",color:"#94a3b8"}]
  },
  dig_7400: {
    comps:[{id:"v1",type:"dc_v",x:30,y:130,props:{v:5}},{id:"swA",type:"sw",x:135,y:95,props:{closed:true}},{id:"swB",type:"sw",x:135,y:185,props:{closed:false}},{id:"ic1",type:"ic7400",x:265,y:125,props:{part:"7400"}},{id:"r1",type:"res",x:445,y:190,props:{r:330}},{id:"led1",type:"led",x:545,y:187,props:{color:"#22c55e"}},{id:"rpA",type:"res",x:135,y:49,props:{r:1000}},{id:"rpB",type:"res",x:135,y:237,props:{r:1000}},{id:"g1",type:"gnd",x:380,y:295,props:{}}],
    wires:[{from:"v1.p",to:"ic1.p14",color:"#f87171"},{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"v1.p",to:"swB.a",color:"#f87171"},{from:"ic1.p7",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"ic1.p1",color:"#fbbf24"},{from:"swB.b",to:"ic1.p2",color:"#fbbf24"},{from:"ic1.p3",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"rpA.a",color:"#fbbf24"},{from:"rpA.b",to:"g1.g",color:"#94a3b8"},{from:"swB.b",to:"rpB.a",color:"#fbbf24"},{from:"rpB.b",to:"g1.g",color:"#94a3b8"}]
  },
  dig_7400_7402: {
    comps:[{id:"v1",type:"dc_v",x:30,y:130,props:{v:5}},{id:"swA",type:"sw",x:135,y:95,props:{closed:false}},{id:"swB",type:"sw",x:135,y:185,props:{closed:false}},{id:"ic1",type:"ic7402",x:265,y:125,props:{part:"7402"}},{id:"r1",type:"res",x:445,y:190,props:{r:330}},{id:"led1",type:"led",x:545,y:187,props:{color:"#3b82f6"}},{id:"rpA",type:"res",x:135,y:49,props:{r:1000}},{id:"rpB",type:"res",x:135,y:237,props:{r:1000}},{id:"g1",type:"gnd",x:380,y:295,props:{}}],
    wires:[{from:"v1.p",to:"ic1.p14",color:"#f87171"},{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"v1.p",to:"swB.a",color:"#f87171"},{from:"ic1.p7",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"ic1.p2",color:"#fbbf24"},{from:"swB.b",to:"ic1.p3",color:"#fbbf24"},{from:"ic1.p1",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"rpA.a",color:"#fbbf24"},{from:"rpA.b",to:"g1.g",color:"#94a3b8"},{from:"swB.b",to:"rpB.a",color:"#fbbf24"},{from:"rpB.b",to:"g1.g",color:"#94a3b8"}]
  },
  dig_full_adder: {
    comps:[{id:"v1",type:"dc_v",x:25,y:130,props:{v:5}},{id:"swA",type:"sw",x:125,y:95,props:{closed:true}},{id:"swB",type:"sw",x:125,y:185,props:{closed:false}},{id:"ic1",type:"ic7486",x:250,y:125,props:{part:"7486"}},{id:"r1",type:"res",x:435,y:190,props:{r:330}},{id:"led1",type:"led",x:535,y:187,props:{color:"#22c55e"}},{id:"rpA",type:"res",x:125,y:49,props:{r:1000}},{id:"rpB",type:"res",x:125,y:237,props:{r:1000}},{id:"g1",type:"gnd",x:365,y:295,props:{}}],
    wires:[{from:"v1.p",to:"ic1.p14",color:"#f87171"},{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"v1.p",to:"swB.a",color:"#f87171"},{from:"ic1.p7",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"ic1.p1",color:"#fbbf24"},{from:"swB.b",to:"ic1.p2",color:"#fbbf24"},{from:"ic1.p3",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"rpA.a",color:"#fbbf24"},{from:"rpA.b",to:"g1.g",color:"#94a3b8"},{from:"swB.b",to:"rpB.a",color:"#fbbf24"},{from:"rpB.b",to:"g1.g",color:"#94a3b8"}]
  },
  dig_half_adder: {
    comps:[{id:"v1",type:"dc_v",x:20,y:190,props:{v:5}},{id:"swA",type:"sw",x:130,y:120,props:{closed:true}},{id:"swB",type:"sw",x:130,y:270,props:{closed:false}},{id:"ic1",type:"ic7486",x:290,y:40,props:{part:"7486"}},{id:"ic2",type:"ic7408",x:290,y:300,props:{part:"7408"}},{id:"r1",type:"res",x:480,y:60,props:{r:330}},{id:"led1",type:"led",x:590,y:57,props:{color:"#22c55e"}},{id:"r2",type:"res",x:480,y:320,props:{r:330}},{id:"led2",type:"led",x:590,y:317,props:{color:"#facc15"}},{id:"rpA",type:"res",x:130,y:172,props:{r:1000}},{id:"rpB",type:"res",x:130,y:322,props:{r:1000}},{id:"g1",type:"gnd",x:600,y:200,props:{}}],
    wires:[{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"v1.p",to:"swB.a",color:"#f87171"},{from:"v1.p",to:"ic1.p14",color:"#f87171"},{from:"v1.p",to:"ic2.p14",color:"#f87171"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"ic1.p7",to:"g1.g",color:"#94a3b8"},{from:"ic2.p7",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"ic1.p1",color:"#fbbf24"},{from:"swB.b",to:"ic1.p2",color:"#a78bfa"},{from:"swA.b",to:"ic2.p1",color:"#fbbf24"},{from:"swB.b",to:"ic2.p2",color:"#a78bfa"},{from:"ic1.p3",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"ic2.p3",to:"r2.a",color:"#38bdf8"},{from:"r2.b",to:"led2.a",color:"#38bdf8"},{from:"led2.k",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"rpA.a",color:"#fbbf24"},{from:"rpA.b",to:"g1.g",color:"#94a3b8"},{from:"swB.b",to:"rpB.a",color:"#fbbf24"},{from:"rpB.b",to:"g1.g",color:"#94a3b8"}]
  },
  // Borrow = A'B is wired as (A xor B)·B, which is equal on every row and saves a 7404
  dig_half_sub: {
    comps:[{id:"v1",type:"dc_v",x:20,y:190,props:{v:5}},{id:"swA",type:"sw",x:130,y:120,props:{closed:false}},{id:"swB",type:"sw",x:130,y:270,props:{closed:true}},{id:"ic1",type:"ic7486",x:290,y:40,props:{part:"7486"}},{id:"ic2",type:"ic7408",x:290,y:300,props:{part:"7408"}},{id:"r1",type:"res",x:480,y:60,props:{r:330}},{id:"led1",type:"led",x:590,y:57,props:{color:"#22c55e"}},{id:"r2",type:"res",x:480,y:320,props:{r:330}},{id:"led2",type:"led",x:590,y:317,props:{color:"#ef4444"}},{id:"rpA",type:"res",x:130,y:172,props:{r:1000}},{id:"rpB",type:"res",x:130,y:322,props:{r:1000}},{id:"g1",type:"gnd",x:600,y:200,props:{}}],
    wires:[{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"v1.p",to:"swB.a",color:"#f87171"},{from:"v1.p",to:"ic1.p14",color:"#f87171"},{from:"v1.p",to:"ic2.p14",color:"#f87171"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"ic1.p7",to:"g1.g",color:"#94a3b8"},{from:"ic2.p7",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"ic1.p1",color:"#fbbf24"},{from:"swB.b",to:"ic1.p2",color:"#a78bfa"},{from:"ic1.p3",to:"ic2.p1",color:"#38bdf8"},{from:"swB.b",to:"ic2.p2",color:"#a78bfa"},{from:"ic1.p3",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"ic2.p3",to:"r2.a",color:"#38bdf8"},{from:"r2.b",to:"led2.a",color:"#38bdf8"},{from:"led2.k",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"rpA.a",color:"#fbbf24"},{from:"rpA.b",to:"g1.g",color:"#94a3b8"},{from:"swB.b",to:"rpB.a",color:"#fbbf24"},{from:"rpB.b",to:"g1.g",color:"#94a3b8"}]
  },
  dig_parity_gen: {
    comps:[{id:"v1",type:"dc_v",x:15,y:200,props:{v:5}},{id:"swA",type:"sw",x:125,y:30,props:{closed:true}},{id:"swB",type:"sw",x:125,y:130,props:{closed:false}},{id:"swC",type:"sw",x:125,y:230,props:{closed:true}},{id:"swD",type:"sw",x:125,y:330,props:{closed:true}},{id:"ic1",type:"ic7486",x:300,y:170,props:{part:"7486"}},{id:"r1",type:"res",x:480,y:120,props:{r:330}},{id:"led1",type:"led",x:590,y:117,props:{color:"#3b82f6"}},{id:"rpA",type:"res",x:125,y:82,props:{r:1000}},{id:"rpB",type:"res",x:125,y:182,props:{r:1000}},{id:"rpC",type:"res",x:125,y:282,props:{r:1000}},{id:"rpD",type:"res",x:125,y:382,props:{r:1000}},{id:"g1",type:"gnd",x:600,y:330,props:{}}],
    wires:[{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"v1.p",to:"swB.a",color:"#f87171"},{from:"v1.p",to:"swC.a",color:"#f87171"},{from:"v1.p",to:"swD.a",color:"#f87171"},{from:"v1.p",to:"ic1.p14",color:"#f87171"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"ic1.p7",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"ic1.p1",color:"#fbbf24"},{from:"swB.b",to:"ic1.p2",color:"#fbbf24"},{from:"swC.b",to:"ic1.p4",color:"#a78bfa"},{from:"swD.b",to:"ic1.p5",color:"#a78bfa"},{from:"ic1.p3",to:"ic1.p9",color:"#38bdf8"},{from:"ic1.p6",to:"ic1.p10",color:"#38bdf8"},{from:"ic1.p8",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"rpA.a",color:"#fbbf24"},{from:"rpA.b",to:"g1.g",color:"#94a3b8"},{from:"swB.b",to:"rpB.a",color:"#fbbf24"},{from:"rpB.b",to:"g1.g",color:"#94a3b8"},{from:"swC.b",to:"rpC.a",color:"#fbbf24"},{from:"rpC.b",to:"g1.g",color:"#94a3b8"},{from:"swD.b",to:"rpD.a",color:"#fbbf24"},{from:"rpD.b",to:"g1.g",color:"#94a3b8"}]
  },
  dig_7483: {
    comps:[{id:"v1",type:"dc_v",x:25,y:130,props:{v:5}},{id:"swA",type:"sw",x:125,y:110,props:{closed:true}},{id:"swB",type:"sw",x:125,y:190,props:{closed:true}},{id:"ic1",type:"ic7483",x:250,y:125,props:{part:"7483"}},{id:"r1",type:"res",x:450,y:110,props:{r:330}},{id:"led1",type:"led",x:545,y:107,props:{color:"#22c55e"}},{id:"r2",type:"res",x:450,y:30,props:{r:330}},{id:"led2",type:"led",x:545,y:27,props:{color:"#facc15"}},{id:"rpA",type:"res",x:125,y:64,props:{r:1000}},{id:"rpB",type:"res",x:125,y:242,props:{r:1000}},{id:"g1",type:"gnd",x:375,y:295,props:{}}],
    wires:[{from:"v1.p",to:"ic1.vcc",color:"#f87171"},{from:"v1.p",to:"swA.a",color:"#f87171"},{from:"v1.p",to:"swB.a",color:"#f87171"},{from:"ic1.gnd",to:"g1.g",color:"#94a3b8"},{from:"v1.n",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"ic1.a1",color:"#fbbf24"},{from:"swB.b",to:"ic1.b1",color:"#fbbf24"},{from:"ic1.s2",to:"r1.a",color:"#38bdf8"},{from:"r1.b",to:"led1.a",color:"#38bdf8"},{from:"led1.k",to:"g1.g",color:"#94a3b8"},{from:"ic1.s1",to:"r2.a",color:"#34d399"},{from:"r2.b",to:"led2.a",color:"#34d399"},{from:"led2.k",to:"g1.g",color:"#94a3b8"},{from:"ic1.c0",to:"g1.g",color:"#94a3b8"},{from:"swA.b",to:"rpA.a",color:"#fbbf24"},{from:"rpA.b",to:"g1.g",color:"#94a3b8"},{from:"swB.b",to:"rpB.a",color:"#fbbf24"},{from:"rpB.b",to:"g1.g",color:"#94a3b8"},{from:"ic1.a2",to:"g1.g",color:"#94a3b8"},{from:"ic1.b2",to:"g1.g",color:"#94a3b8"}]
  }
};
 