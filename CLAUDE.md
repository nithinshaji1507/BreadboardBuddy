# BreadboardBuddy

Interactive electronics teaching website for first-year engineering students
(analog + digital). Flask backend, vanilla JS frontend, no build step.

## Run
- `python app.py`, then open http://127.0.0.1:5000. Hard refresh with Ctrl+F5 after JS/CSS changes.
- AI tutor keys go in `.env` (never commit it):
  GEMINI_API_KEY=..., GEMINI_MODEL=gemini-3.5-flash-lite  (or ANTHROPIC_API_KEY=...)

## Files
- app.py: Flask API, SQLite progress/quiz (electronics_hub.db), streaming AI tutor (/api/chat, NDJSON), .env loader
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
- Ctrl+R rotates the selected part 90°; Ctrl+Shift+R reverses polarity (diode, LED, zener, cap, battery).
- De Morgan naming: 1st theorem (X+Y)' = X'Y', 2nd theorem (XY)' = X'+Y'.
- Derivations follow the ALL ABOUT ELECTRONICS videos (half/full adder, subtractors, parity).
- Write for first-year students: plain language, no jargon without explanation.
- After changing logic circuits or derivations, check every step against the truth table.
- Keep debug off and host 127.0.0.1 by default. Never commit .env or the .db file.