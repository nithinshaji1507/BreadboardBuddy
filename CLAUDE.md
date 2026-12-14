# BreadboardBuddy

Interactive electronics teaching website for first-year engineering students
(analog + digital). Flask backend, vanilla JS frontend, no build step.

## Run
- `python app.py`, then open http://127.0.0.1:5000. Hard refresh with Ctrl+F5 after JS/CSS changes.
- AI tutor keys go in `.env` (never commit it):
  GEMINI_API_KEY=..., GEMINI_MODEL=gemini-3.5-flash-lite  (or ANTHROPIC_API_KEY=...)

## Files
- app.py: Flask API (topics, AI quiz questions /api/quiz-generate, streaming AI tutor /api/chat as NDJSON), .env loader
- topics.py: all topic text, steps, formulas, quizzes, which simulators each topic shows
- templates/index.html: page shell; script order matters:
  circuit-data, engine, board, scope, schematic, switch-logic, kmap, logic-lab, boolean-lab, app
- static/circuit-data.js: COMP_DEFS (parts, pins) and PRESETS (ready-made circuits)
- static/engine.js: MNA circuit solver (diodes/LEDs piecewise-linear, backward-Euler capacitors, NPN)
- static/board.js: breadboard drawing, wire router, inspector, part rotation (c.rot = 0/90/180/270)
- static/schematic.js: textbook circuit diagrams + auto diagrams drawn from the user's board
- static/scope.js: oscilloscope (auto time/div from frequency)
- static/logic-lab.js: gate-level logic simulator, signal trace, algebra derivations with law chips
- static/boolean-lab.js: Boolean converter (De Morgan steps, NAND/NOR-only, SOP<->POS)
- static/kmap.js, static/switch-logic.js: K-map lab and switch logic simulator
- static/app.js: app state, navigation, keyboard shortcuts, tutor chat UI
- static/style.css + static/theme-pro.css: styling (purple "Twilight" dark theme)

## Conventions
- Lab values for clippers/clampers: 1000 Hz, R = 1 kΩ, C = 1 µF, Vi = 5 V peak.
- Exception: clamper presets use RL = 100 kΩ (RC ≫ T) so freshers see the ideal flat clamp;
  the topic steps tell students to set RL = 1 kΩ to see the tilted lab-CRO waveform.
- Voltage-multiplier presets: ideal diodes (Vf = 0 V, allowed by engine.js), 22 µF, 50 Hz and a real load
  (RL 10k / 47k / 56k), so Vo sits near n·Vm (≈ 9 / 14 / 18 V) and still shows a visible ripple.
- Topics can set "part_defaults" (topics.py) so parts placed in "Build it yourself" match the presets
  (multipliers: 50 Hz, 22 µF, Vf 0, RL 47 kΩ; clampers: RL 100 kΩ).
- Ctrl+R rotates the selected part 90°; Ctrl+Shift+R reverses polarity (diode, LED, zener, cap, battery).
- De Morgan naming: 1st theorem (X+Y)' = X'Y', 2nd theorem (XY)' = X'+Y'.
- Derivations follow the ALL ABOUT ELECTRONICS videos (half/full adder, subtractors, parity).
- Write for first-year students: plain language, no jargon without explanation.
- After changing logic circuits or derivations, check every step against the truth table.
- Keep debug off and host 127.0.0.1 by default. Never commit .env.
- The site stores no user data: walk in, learn, leave. No accounts or student IDs, no progress tracking,
  no saved quiz scores, no database. Quizzes are instant self-checks that live only in the open page.
  The only thing kept in the browser is the light/dark theme choice (localStorage "cc_theme").
  The AI tutor and quiz generator send the question and page context to the AI provider but store nothing.
- The AI tutor answers educational questions only (electronics first, any academic subject allowed).
  Off-topic, creative/role-play and "ignore your rules" requests get a short refusal that points back to
  studying. The rules live in SYSTEM_PROMPT in app.py; retest with real off-topic prompts after editing it.