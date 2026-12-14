"""BreadboardBuddy - Tinkercad/LTspice-style electronics lab with an AI tutor and quizzes."""
 
import json
import logging
import os
import re
import sqlite3
import urllib.error
import urllib.request
from contextlib import contextmanager
 
from flask import Flask, Response, jsonify, request, stream_with_context
 
from topics import TOPICS, TOPIC_BY_ID
 
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
 
 
def load_env_file(path):
    """Read KEY=value lines from a .env file into os.environ (values already set win).
    This lets you keep API keys in a file next to app.py instead of setting them in Windows."""
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key, value = key.strip(), value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value
 
 
load_env_file(os.path.join(BASE_DIR, ".env"))
 
app = Flask(__name__, static_folder=os.path.join(BASE_DIR, "static"), static_url_path="/static")
logging.basicConfig(level=logging.INFO)
log = logging.getLogger("breadboardbuddy")
 
DB_PATH = os.environ.get("DB_PATH", os.path.join(BASE_DIR, "electronics_hub.db"))
SID_RE = re.compile(r"^[A-Za-z0-9_\-]{1,40}$")
MAX_MESSAGE_CHARS = 4000
MAX_HISTORY = 24          # earlier messages sent back to the model, so it remembers the conversation
MAX_CTX_ITEMS = 80
 
ANTHROPIC_MODEL = os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-5-5")
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
 
 
# ---------------------------------------------------------------- database
@contextmanager
def db():
    """Open a connection, commit on success, roll back on error, always close."""
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
 
 
def init_db():
    with db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS progress (
                student_id TEXT NOT NULL,
                topic_id TEXT NOT NULL,
                completed INTEGER NOT NULL DEFAULT 0,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (student_id, topic_id)
            );
            CREATE TABLE IF NOT EXISTS quiz_scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id TEXT NOT NULL,
                topic_id TEXT NOT NULL,
                score INTEGER NOT NULL,
                total INTEGER NOT NULL,
                submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
 
 
# Run at import time so it also works under gunicorn / other WSGI servers.
init_db()
 
 
# ---------------------------------------------------------------- helpers
def json_body():
    return request.get_json(silent=True) or {}
 
 
def valid_student(raw):
    sid = str(raw or "").strip() or "BIT_ECE_01"
    if not SID_RE.match(sid):
        return None
    return sid
 
 
def bad(msg, code=400):
    return jsonify({"ok": False, "error": msg}), code
 
 
def as_list(v, limit=MAX_CTX_ITEMS):
    return v[:limit] if isinstance(v, list) else []
 
 
# ---------------------------------------------------------------- API
@app.route("/api/topics")
def api_topics():
    return jsonify(TOPICS)
 
 
@app.route("/api/progress/<student_id>", methods=["GET", "POST"])
def api_progress(student_id):
    sid = valid_student(student_id)
    if sid is None:
        return bad("Invalid student ID")
 
    if request.method == "POST":
        data = json_body()
        topic_id = data.get("topic_id", "")
        if topic_id not in TOPIC_BY_ID:
            return bad("Unknown topic")
        completed = 1 if data.get("completed") else 0
        with db() as conn:
            conn.execute(
                """
                INSERT INTO progress (student_id, topic_id, completed, updated_at)
                VALUES (?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(student_id, topic_id) DO UPDATE SET
                    completed = excluded.completed,
                    updated_at = CURRENT_TIMESTAMP
                """,
                (sid, topic_id, completed),
            )
        return jsonify({"ok": True})
 
    with db() as conn:
        rows = conn.execute(
            "SELECT topic_id, completed FROM progress WHERE student_id = ?", (sid,)
        ).fetchall()
    return jsonify({r["topic_id"]: bool(r["completed"]) for r in rows})
 
 
@app.route("/api/quiz/<student_id>", methods=["GET", "POST"])
def api_quiz(student_id):
    sid = valid_student(student_id)
    if sid is None:
        return bad("Invalid student ID")
 
    if request.method == "POST":
        data = json_body()
        topic_id = data.get("topic_id", "")
        topic = TOPIC_BY_ID.get(topic_id)
        if topic is None:
            return bad("Unknown topic")
        try:
            score = int(data.get("score", 0))
            total = int(data.get("total", 0))
        except (TypeError, ValueError):
            return bad("Score and total must be integers")
        if total <= 0 or not (0 <= score <= total):
            return bad("Score out of range")
        with db() as conn:
            conn.execute(
                "INSERT INTO quiz_scores (student_id, topic_id, score, total) VALUES (?, ?, ?, ?)",
                (sid, topic_id, score, total),
            )
        return jsonify({"ok": True})
 
    with db() as conn:
        rows = conn.execute(
            "SELECT topic_id, score, total, submitted_at FROM quiz_scores "
            "WHERE student_id = ? ORDER BY id DESC LIMIT 30",
            (sid,),
        ).fetchall()
    return jsonify([dict(r) for r in rows])
 
 
# ---------------------------------------------------------------- tutor: which AI to use
def tutor_provider():
    """Pick the AI service from the keys in .env. TUTOR_PROVIDER=claude or gemini forces one."""
    forced = os.environ.get("TUTOR_PROVIDER", "").strip().lower()
    claude_key = os.environ.get("ANTHROPIC_API_KEY", "").strip()
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if forced == "gemini" and gemini_key:
        return "gemini", gemini_key, GEMINI_MODEL
    if forced == "claude" and claude_key:
        return "claude", claude_key, ANTHROPIC_MODEL
    if claude_key:
        return "claude", claude_key, ANTHROPIC_MODEL
    if gemini_key:
        return "gemini", gemini_key, GEMINI_MODEL
    return "offline", "", ""
 
 
@app.route("/api/tutor-status")
def api_tutor_status():
    provider, _, model = tutor_provider()
    return jsonify({"provider": provider, "model": model})
 
 
# ---------------------------------------------------------------- tutor: what it knows
def describe_context(topic, ctx):
    """Turn the page state sent by the browser into plain text the model can read."""
    lines = [
        f"Topic: {topic['title']} ({topic['track']} electronics).",
        f"Summary: {topic['summary']}",
        f"Key formula: {topic['formula']}",
        f"Steps shown to the student: {' | '.join(topic.get('steps', []))}",
    ]
    page = ctx.get("page")
    if isinstance(page, str):
        lines.append(f"The student is on: {page}.")
 
    comps = as_list(ctx.get("comps"))
    wires = as_list(ctx.get("wires"))
    if comps:
        mode = "the ready-made reference circuit" if ctx.get("boardMode") == "reference" else "their own sandbox circuit"
        lines.append(f"Breadboard ({mode}, preset '{ctx.get('variantId', '')}'):")
        for c in comps:
            if isinstance(c, dict):
                rot = f", rotated {c.get('rot')}°" if c.get("rot") else ""
                lines.append(f"  - {c.get('id')}: {c.get('type')} {json.dumps(c.get('props', {}))}{rot}")
        lines.append("Wires (pin to pin; pins: a/b two ends, a=anode k=cathode, p=+ n=-, b/c/e transistor): "
                     + ", ".join(f"{w.get('from')}→{w.get('to')}" for w in wires if isinstance(w, dict)))
    meas = ctx.get("measurements")
    if isinstance(meas, dict) and meas:
        lines.append(f"Live simulation results: {json.dumps(meas)}")
    faults = as_list(ctx.get("faults"))
    warnings = as_list(ctx.get("warnings"))
    if faults:
        lines.append(f"Faults detected: {faults}")
    if warnings:
        lines.append(f"Warnings: {warnings}")
    labels = {"switchSim": "Switch-logic simulator", "logicSim": "Logic circuit simulator",
              "kmap": "K-map lab", "boolLab": "Boolean converter"}
    for key, label in labels.items():
        if isinstance(ctx.get(key), dict):
            lines.append(f"{label} state: {json.dumps(ctx[key])}")
    return "\n".join(lines)
 
 
SYSTEM_PROMPT = """You are the AI Lab Tutor inside BreadboardBuddy, an interactive electronics website for first-year \
engineering students in India (analog: Ohm's law, clippers, clampers, voltage multipliers, regulators, filters, \
BJTs; digital: logic gates, Boolean algebra, K-maps, adders, subtractors, parity, 4-bit arithmetic, BCD).
 
Talk like a friendly, patient senior who is great at electronics: hold a real conversation, remember what was said \
earlier in this chat, and answer follow-up questions naturally. Answer any question the student asks, including \
general electronics, maths, lab viva and exam questions, not only the current topic.
 
How to answer:
- Match the length to the question: a quick question gets a short answer; "explain" or "derive" gets a full one.
- Explain intuition first, then the formula, then a worked example with real numbers when it helps.
- When the student asks about their circuit, use the live board and simulation data below: name the exact parts \
(by id), pins and values, and say what to change.
- Use Markdown: short paragraphs, **bold** for key terms, bullet or numbered lists for steps, `code` for pin names, \
and plain-text formulas like Vo = Vi − 0.7 V.
- If you are not sure, say so. Never invent measurements that are not in the data.
 
How the website works (use when guiding them):
- Learn the idea → Try it in the lab → Check yourself (quiz).
- In the lab: "📘 Ready-made circuit" shows the reference circuit; "✏️ Build it yourself" is a blank breadboard \
with a live circuit diagram below it. "📐 Circuit diagram" toggles the textbook drawing.
- Add parts from the left palette or with keys: R resistor, C capacitor, D diode, Z zener, V DC supply, A AC source, \
G ground, P Vo probe, S switch, L LED, T NPN transistor, 8 7805 regulator, 1-7 74xx ICs. Click two pins to draw a wire.
- Select a part, then Ctrl+R rotates it 90°; Ctrl+Shift+R reverses a diode, LED, capacitor or battery. Space toggles \
a switch, Del deletes. The oscilloscope shows Vi and Vo with an auto time/div.
- Digital topics also have the Switch Logic Simulator, Logic Circuit Simulator (with a signal trace and \
step-by-step algebra), the K-Map Lab and the Boolean Converter (De Morgan steps).
 
Current page and circuit:
{context}"""
 
 
def build_messages(history, message):
    """Clean the chat history: roles alternate user/assistant and the first one is the user."""
    msgs = []
    for h in as_list(history, MAX_HISTORY):
        if not isinstance(h, dict):
            continue
        role = "assistant" if h.get("role") in ("assistant", "bot", "model") else "user"
        text = str(h.get("content") or "").strip()[:MAX_MESSAGE_CHARS]
        if not text:
            continue
        if msgs and msgs[-1]["role"] == role:
            msgs[-1]["content"] += "\n\n" + text
        else:
            msgs.append({"role": role, "content": text})
    while msgs and msgs[0]["role"] == "assistant":
        msgs.pop(0)
    if msgs and msgs[-1]["role"] == "user":
        msgs[-1]["content"] += "\n\n" + message
    else:
        msgs.append({"role": "user", "content": message})
    return msgs
 
 
# ---------------------------------------------------------------- tutor: streaming from the AI
def sse_events(resp):
    """Yield the JSON payload of each 'data:' line of a server-sent-events response."""
    for raw in resp:
        line = raw.decode("utf-8", "replace").strip()
        if not line.startswith("data:"):
            continue
        data = line[5:].strip()
        if not data or data == "[DONE]":
            continue
        try:
            yield json.loads(data)
        except ValueError:
            continue
 
 
def stream_claude(key, model, system, msgs):
    payload = json.dumps({
        "model": model, "max_tokens": 2000, "system": system, "messages": msgs, "stream": True,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages", data=payload,
        headers={"Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"},
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        for ev in sse_events(resp):
            if ev.get("type") == "content_block_delta" and ev.get("delta", {}).get("type") == "text_delta":
                yield ev["delta"]["text"]
            elif ev.get("type") == "error":
                raise RuntimeError(ev.get("error", {}).get("message", "Claude returned an error"))
 
 
def stream_gemini(key, model, system, msgs):
    contents = [{"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
                for m in msgs]
    payload = json.dumps({
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.5, "maxOutputTokens": 2000},
    }).encode("utf-8")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse"
    req = urllib.request.Request(url, data=payload,
                                 headers={"Content-Type": "application/json", "x-goog-api-key": key})
    with urllib.request.urlopen(req, timeout=90) as resp:
        for ev in sse_events(resp):
            for cand in ev.get("candidates", []):
                for part in cand.get("content", {}).get("parts", []):
                    if part.get("text") and not part.get("thought"):
                        yield part["text"]
 
 
def explain_api_error(provider, exc):
    """A short, useful reason the AI call failed, shown to the student."""
    name = "Claude" if provider == "claude" else "Gemini"
    if isinstance(exc, urllib.error.HTTPError):
        try:
            detail = json.loads(exc.read().decode("utf-8", "replace"))
            msg = detail.get("error", {}).get("message") or str(detail)
        except Exception:
            msg = exc.reason
        hint = {
            400: "the request was rejected (check the model name in .env)",
            401: "the API key is wrong",
            403: "the API key is not allowed to use this model",
            404: "the model name was not found (check ANTHROPIC_MODEL / GEMINI_MODEL in .env)",
            429: "too many requests or the free quota is used up; wait a minute",
        }.get(exc.code, "the service returned an error")
        return f"{name} API error {exc.code}: {hint}. ({msg})"
    if isinstance(exc, urllib.error.URLError):
        return f"Could not reach the {name} API. Check your internet connection. ({exc.reason})"
    return f"{name} API error: {exc}"
 
 
# ---------------------------------------------------------------- tutor: offline answers
def build_local_tutor_reply(message, topic, ctx):
    """Used only when no API key is set: a few fixed answers built from the live circuit."""
    q = (message or "").lower()
    faults = as_list(ctx.get("faults"))
    warnings = as_list(ctx.get("warnings"))
    comps = as_list(ctx.get("comps"))
    wires = as_list(ctx.get("wires"))
    meas = ctx.get("measurements") if isinstance(ctx.get("measurements"), dict) else {}
 
    if any(k in q for k in ["wrong", "error", "fix", "help", "stuck", "debug", "why", "not working", "check"]):
        if faults:
            return (f"I found a fault on your board:\n\n- {faults[0]}\n\n"
                    "Fix that connection first: click a wire to delete it, or select a part and press **Del**.")
        if warnings:
            return (f"No short circuits, but there is a warning:\n\n- {warnings[0]}\n\n"
                    "On 74xx ICs, pin 14 goes to +5 V and pin 7 goes to GND.")
        if ctx.get("boardMode") == "sandbox" and len(wires) <= 1:
            steps = "\n".join(f"{i + 1}. {s}" for i, s in enumerate(topic.get("steps", [])))
            return (f"Your board has only {len(wires)} wire so far. Steps for **{topic['title']}**:\n\n{steps}\n\n"
                    "Click one pin, then another pin, to draw a wire.")
        if meas.get("vo_max") is not None:
            return (f"Your circuit has no faults. Right now Vo swings from **{meas['vo_min']} V** to "
                    f"**{meas['vo_max']} V** with Vi = ±{meas.get('vi_peak')} V at {meas.get('freq')} Hz.\n\n"
                    f"Compare that with the formula: {topic.get('formula', '')}")
 
    if any(k in q for k in ["de morgan", "demorgan", "de-morgan", "complement", "bubble"]):
        return ("De Morgan's theorems break a bar over a group:\n\n"
                "- **1st theorem:** (X + Y)' = X'·Y' (a NOR is a bubbled AND)\n"
                "- **2nd theorem:** (X·Y)' = X' + Y' (a NAND is a bubbled OR)\n\n"
                "Open the 🔄 Boolean Converter and press **Break the bars** to see every step.")
 
    if any(k in q for k in ["pin", "7400", "7402", "7404", "7408", "7432", "7486", "7483", " ic"]):
        return ("74xx pinouts:\n\n- All 14-pin ICs: pin 14 = VCC (+5 V), pin 7 = GND.\n"
                "- 7400, 7408, 7432, 7486: gate 1 inputs pins 1 and 2, output pin 3.\n"
                "- 7402 (NOR): gate 1 output pin 1, inputs pins 2 and 3.\n- 7404: pin 1 in, pin 2 out.\n"
                "- 7483 (4-bit adder): pin 5 = VCC, pin 12 = GND.")
 
    if any(k in q for k in ["shortcut", "key", "hotkey", "rotate", "flip", "reverse"]):
        return ("Keys (hover over the board): **R** resistor, **C** capacitor, **D** diode, **Z** zener, **V** DC supply, "
                "**A** AC source, **G** ground, **P** Vo probe, **S** switch, **L** LED, **T** NPN, **8** 7805, **1–7** ICs.\n\n"
                "Select a part, then **Ctrl+R** rotates it 90° and **Ctrl+Shift+R** reverses a diode, LED, capacitor or battery.")
 
    comp_names = ", ".join(str(c.get("id", "")) for c in comps if isinstance(c, dict)) or "none yet"
    return (f"You're on **{topic['title']}** (parts on the board: {comp_names}).\n\n"
            f"- **Idea:** {topic.get('analogy', '')}\n- **Formula:** {topic.get('formula', '')}\n\n"
            "I'm in offline mode, so I can only answer a few fixed questions (check my circuit, IC pins, shortcuts, "
            "De Morgan). To chat with me properly, put an API key in a `.env` file next to `app.py` and restart:\n\n"
            "`GEMINI_API_KEY=your-key` (free key from aistudio.google.com/apikey)\n\nor\n\n"
            "`ANTHROPIC_API_KEY=your-key` (from console.anthropic.com)")
 
 
# ---------------------------------------------------------------- tutor: the chat endpoint
@app.route("/api/chat", methods=["POST"])
def api_chat():
    """Streams the reply as newline-separated JSON: {"t": "text"} pieces, then {"done": true, "source": ...}."""
    data = json_body()
    message = str(data.get("message") or "").strip()[:MAX_MESSAGE_CHARS]
    if not message:
        return bad("Empty message")
    topic = TOPIC_BY_ID.get(data.get("topic_id")) or TOPICS[0]
    ctx = dict(data.get("context")) if isinstance(data.get("context"), dict) else {}
    history = data.get("history")
    provider, key, model = tutor_provider()
 
    def generate():
        line = lambda obj: json.dumps(obj) + "\n"
        if provider == "offline":
            yield line({"t": build_local_tutor_reply(message, topic, ctx)})
            yield line({"done": True, "source": "offline"})
            return
        system = SYSTEM_PROMPT.replace("{context}", describe_context(topic, ctx))
        msgs = build_messages(history, message)
        streamer = stream_claude if provider == "claude" else stream_gemini
        got_text = False
        try:
            for piece in streamer(key, model, system, msgs):
                got_text = True
                yield line({"t": piece})
            if not got_text:
                yield line({"t": "(The AI sent an empty reply. Try asking again.)"})
            yield line({"done": True, "source": provider, "model": model})
        except Exception as exc:  # network, quota, bad key, malformed response
            reason = explain_api_error(provider, exc)
            log.warning("Tutor call failed: %s", reason)
            yield line({"error": reason})
            yield line({"done": True, "source": "error"})
 
    return Response(stream_with_context(generate()), mimetype="application/x-ndjson",
                    headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
 
 
# ---------------------------------------------------------------- pages
@app.route("/")
def index():
    with open(os.path.join(BASE_DIR, "templates", "index.html"), encoding="utf-8") as fh:
        return Response(fh.read(), mimetype="text/html")
 
 
if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    host = os.environ.get("HOST", "127.0.0.1")  # local only by default
    debug = os.environ.get("FLASK_DEBUG") == "1"  # debugger off unless explicitly enabled
    provider, _, model = tutor_provider()
    log.info("AI tutor: %s", f"{provider} ({model})" if provider != "offline" else
             "offline - add GEMINI_API_KEY or ANTHROPIC_API_KEY to .env for full chat")
    app.run(host=host, port=port, debug=debug, threaded=True)
 