# BreadboardBuddy

Interactive electronics teaching website for first-year engineering students
(analog + digital). Flask backend, vanilla JS frontend, no build step.

## Run
- `python app.py`, then open http://127.0.0.1:5000. Hard refresh with Ctrl+F5 after JS/CSS changes.
- Deploy: Render free plan via render.yaml (Blueprint). gunicorn, 1 worker / 8 threads, health check /healthz,
  Python from .python-version, deps pinned in requirements.txt. On Render the key is set in the dashboard
  (GEMINI_API_KEY), not .env. BEHIND_PROXY=1 makes rate limits see real visitor IPs.
- AI endpoints are rate limited in memory, per open page (random X-Page-Id kept only in the page: RATE_CHAT_PER_MIN=30,
  RATE_QUIZ_PER_MIN=10) and per IP (RATE_CHAT_PER_IP_MIN=300, RATE_QUIZ_PER_IP_MIN=100), so a class on one IP is not blocked.
- AI tutor keys go in `.env` (never commit it):
  GEMINI_API_KEY=..., GEMINI_MODEL=gemini-3.5-flash-lite  (or ANTHROPIC_API_KEY=...)

## Files
- app.py: Flask API (topics, AI quiz questions /api/quiz-generate, streaming AI tutor /api/chat as NDJSON), .env loader
- topics.py: all topic text, steps, formulas, quizzes, which simulators each topic shows
- templates/index.html: page shell; script order matters:
  circuit-data, engine, board, scope, schematic, switch-logic, kmap, logic-lab, ic-presets, boolean-lab, rescode, app
- static/circuit-data.js: COMP_DEFS (parts, pins) and PRESETS (ready-made circuits)
- static/engine.js: MNA circuit solver (diodes/LEDs piecewise-linear, backward-Euler capacitors, NPN)
- static/board.js: breadboard drawing, wire router, inspector, part rotation (c.rot = 0/90/180/270)
  The board box is a window onto a 3 x 3 larger board (WORLD): pan, zoom and pinch live in app.js ("moving around the
  board"); convert pointer positions with boardPoint(), never from BOARD_W / BOARD_H
- static/schematic.js: textbook circuit diagrams + auto diagrams drawn from the user's board
- static/scope.js: oscilloscope (auto time/div from frequency)
- static/logic-lab.js: gate-level logic simulator, signal trace, algebra derivations with law chips
- static/ic-presets.js: builds ready-made 74xx boards (PRESETS["ic_<id>"]) from LogicLab.CIRCUITS: add an id and its
  opening switch states to BOARDS, then list "ic_<id>" in the topic's variants
- static/boolean-lab.js: Boolean converter (De Morgan steps, NAND/NOR-only, SOP<->POS)
- static/kmap.js, static/switch-logic.js: K-map lab and switch logic simulator
- static/rescode.js: resistor colour code lab (3/4/5 band picker, value -> colours, "Test me"); topic flag "rescode"
- static/app.js: app state, navigation, keyboard shortcuts, tutor chat UI
- static/style.css + static/theme-pro.css + static/theme-lab.css (loaded last): styling. "Precision lab instrument"
  look: dark #0B0D10 / light #F7F7F5, one amber accent for actions (#F5A524 dark, #9E5C00 light for AA contrast),
  Space Grotesk / Inter / JetBrains Mono, 1.5px stroke SVG icons (ICON in app.js), no emoji, gradients or shadows,
  custom amber cursor (pointer: fine only). Scope signals: Vi #F5A524, Vo #4CC9F0.

## Conventions
- Every AC circuit (presets and new AC sources) runs at 1000 Hz, Vi = 5 V peak.
- Lab values for clippers/clampers: R = 1 kΩ, C = 1 µF. RC filter presets use C = 0.159 µF so fc ≈ 1 kHz.
- RLC band-pass/band-stop presets: L = 25.33 mH, C = 1 µF (f0 = 1000 Hz); series R = 50 Ω, parallel R = 500 Ω
  (Q ≈ 3, BW ≈ 315 Hz). Formulas follow the class notes: series BW = R/(2πL), Q = (1/R)√(L/C);
  parallel BW = 1/(2πRC), Q = R√(C/L); f0 = √(f1·f2).
- Power supply preset (voltage-regulator topic, from the class notes): 230 V rms mains (325 V peak, 50 Hz, the
  only AC preset not at 1000 Hz) -> ideal 230 V : 12 V transformer (xfmr part) -> bridge D1-D4 -> C1 470 µF ->
  C2 0.1 µF -> 7805 -> C3 0.1 µF -> RL 1 kΩ. With a transformer the scope's input trace shows the secondary (Vs).
- Exception: clamper presets use RL = 100 kΩ (RC ≫ T) so freshers see the ideal flat clamp;
  the topic steps tell students to set RL = 1 kΩ to see the tilted lab-CRO waveform.
- Voltage-multiplier presets: ideal diodes (Vf = 0 V, allowed by engine.js), C = 1 µF and a real load
  (RL 10k / 47k / 56k), so Vo sits near n·Vm (≈ 9 / 14 / 18 V) and still shows a visible ripple.
- Topics can set "part_defaults" (topics.py) so parts placed in "Build it yourself" match the presets
  (multipliers: Vf 0, RL 47 kΩ; clampers: RL 100 kΩ).
- Ctrl+R rotates the selected part 90°; Ctrl+Shift+R reverses polarity (diode, LED, zener, cap, battery).
- 74xx inputs have a 20 kΩ internal pull-up in engine.js (floating TTL input reads HIGH), and the board warns when an
  input sits between 0.8 and 2.0 V. Every switch input in IC presets needs a 1 kΩ pull-down to GND (rpA, rpB, ...);
  unused 7483 inputs are tied to GND. The pull-up-pull-down topic shows floating / pull-down / pull-up inputs.
- De Morgan naming: 1st theorem (X+Y)' = X'Y', 2nd theorem (XY)' = X'+Y'.
- Derivations follow the ALL ABOUT ELECTRONICS videos (half/full adder, subtractors, parity).
- Write for first-year students: plain language, no jargon without explanation.
- After changing logic circuits or derivations, check every step against the truth table.
- Keep debug off and host 127.0.0.1 by default. Never commit .env.
- The site stores no user data: walk in, learn, leave. No accounts or student IDs, no progress tracking,
  no saved quiz scores, no database. Quizzes are instant self-checks that live only in the open page.
  The only things kept in the browser are display settings: theme (localStorage "cc_theme":
  light / dark / ultra), accent colour ("cc_accent", a hex), ultra background ("cc_bg": dots (default) / print = fingerprint;
  both behind glass panels made of fixed CSS backgrounds, no script loop)
  and cursor ("cc_cursor": iron / wand / default). Settings live in the gear dialog (app.js applyTheme /
  applyAccent); custom accents are pushed lighter/darker until they reach 4.5:1 on the page background.
  Ultra dark keeps data-theme="dark" and adds class "ultra" on <html> (black modules, dot grid, neon edges).
  Easter eggs (app.js SPELLS / initLumos): type lumos, nox, expelliarmus (or vermillious), avadakedavra (shakes the page), aguamenti (water jet), incendio (flames)
  or finite
  anywhere outside a text box and the breadboard; on phones, enter the word in the "Custom hex" box in settings.
  Lumos also releases a glowing golden snitch behind the text (startSnitch); nox sends it away.
  Spells need the Elder Wand cursor. With the soldering iron, holding the left button makes the tip glow red (initIronHeat).
  The AI tutor and quiz generator send the question and page context to the AI provider but store nothing.
- The AI tutor answers educational questions only (electronics first, any academic subject allowed).
  Off-topic, creative/role-play and "ignore your rules" requests get a short refusal that points back to
  studying. The rules live in SYSTEM_PROMPT in app.py; retest with real off-topic prompts after editing it.