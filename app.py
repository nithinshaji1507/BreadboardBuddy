"""CircuitCraft - Tinkercad/LTspice-style electronics lab with a tutor and quizzes."""

import json
import logging
import os
import re
import sqlite3
from contextlib import contextmanager

import urllib.request
from flask import Flask, Response, jsonify, request

from topics import TOPICS, TOPIC_BY_ID

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__, static_folder=os.path.join(BASE_DIR, "static"), static_url_path="/static")
logging.basicConfig(level=logging.INFO)
log = logging.getLogger("circuitcraft")

DB_PATH = os.environ.get("DB_PATH", os.path.join(BASE_DIR, "electronics_hub.db"))
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
GEMINI_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
SID_RE = re.compile(r"^[A-Za-z0-9_\-]{1,40}$")
MAX_MESSAGE_CHARS = 1000
MAX_CTX_ITEMS = 80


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


# ---------------------------------------------------------------- tutor
def build_local_tutor_reply(message, topic, ctx):
    q = (message or "").lower()
    faults = as_list(ctx.get("faults"))
    warnings = as_list(ctx.get("warnings"))
    comps = as_list(ctx.get("comps"))
    wires = as_list(ctx.get("wires"))
    mode = ctx.get("boardMode", "reference")
    sw = ctx.get("switchSim") if isinstance(ctx.get("switchSim"), dict) else None

    if sw and any(k in q for k in ["wrong", "error", "fix", "help", "stuck", "debug", "why",
                                   "not working", "check", "explain", "current", "flow"]):
        lit = "ON" if sw.get("output") else "OFF"
        return (
            f"You're on the {sw.get('gate', 'switch')} with {sw.get('inputs', '')}, so the LED is {lit}.\n"
            f"Logic: {sw.get('expr', '')}.\n\n"
            "The moving dots only travel along wires that have a closed path from + to −. "
            "In the NOT, NAND and NOR circuits the switches sit across the LED, so closing them bypasses it. "
            "The LED colour sets its forward voltage: red 1.8 V, yellow 2.1 V, green 2.2 V, blue and white 3.2 V. "
            "Use the flow button to swap between conventional current (+ → −) and electron flow (− → +). "
            "Click truth-table rows to jump straight to each input combination."
        )

    if any(k in q for k in ["wrong", "error", "fix", "help", "stuck", "debug", "why", "not working", "check"]):
        if faults:
            return (
                f"I spotted a circuit fault on your board right now:\n"
                f"• {faults[0]}\n\n"
                "Fix that connection first (click any wire to delete it, or select a part and press [Del]). "
                "Once resolved, check your oscilloscope waveform!"
            )
        if warnings:
            return (
                f"Your circuit has no short circuits, but there is a warning:\n"
                f"• {warnings[0]}\n\n"
                "Tip: On 74xx DIP ICs, Pin 14 (top-left) goes to +5 V and Pin 7 (bottom-right) goes to GND."
            )
        if mode == "sandbox" and len(wires) <= 1:
            steps_txt = "\n".join(f"{i + 1}. {s}" for i, s in enumerate(topic.get("steps", [])))
            return (
                f"You're in Sandbox mode for **{topic['title']}** with only {len(wires)} wire connected so far.\n\n"
                f"Follow these steps to wire it:\n{steps_txt}\n\n"
                "Click one pin dot, then click the destination pin dot to draw a wire!"
            )

    if any(k in q for k in ["de morgan", "demorgan", "de-morgan", "complement", "bubble"]):
        return (
            "De Morgan's theorems tell you how to break a bar (complement) over a group:\n"
            "• **1st theorem:** (X + Y)' = X' · Y'  (bar over a sum → product of bars; a NOR is a bubbled AND)\n"
            "• **2nd theorem:** (X · Y)' = X' + Y'  (bar over a product → sum of bars; a NAND is a bubbled OR)\n"
            "Memory aid: *break the line, change the sign*.\n\n"
            "Open the 🔄 Boolean Converter, type your expression and press **Break the bars**: every step names the theorem it used."
        )

    if any(k in q for k in ["pin", "7400", "7402", "7404", "7408", "7432", "7486", "7483", "ic"]):
        return (
            "Here is the quick 74xx IC pinout guide on this board:\n"
            "• **Power (All 14-pin ICs):** Pin 14 = VCC (+5 V), Pin 7 = GND (0 V).\n"
            "• **7400 (NAND), 7408 (AND), 7432 (OR), 7486 (XOR):** Gate 1 inputs = Pins 1 & 2, Output = Pin 3.\n"
            "• **7402 (NOR):** Gate 1 Output = Pin 1, Inputs = Pins 2 & 3.\n"
            "• **7404 (NOT):** Pin 1 = Input, Pin 2 = Output.\n"
            "• **7483 (4-Bit Adder):** Pin 5 = VCC, Pin 12 = GND, Inputs A1/B1 & A2/B2, Sum Outputs S1–S4."
        )

    if any(k in q for k in ["shortcut", "key", "hotkey"]):
        return (
            "Hover your mouse over the circuit grid and press:\n"
            "• **[R]** Resistor  • **[C]** Capacitor  • **[D]** Diode  • **[Z]** Zener\n"
            "• **[V]** DC Supply  • **[A]** AC Source  • **[G]** Ground  • **[P]** Vo Probe\n"
            "• **[S]** Switch  • **[L]** 5mm LED  • **[T]** NPN BJT  • **[8]** 7805 Reg\n"
            "• **[1]–[7]** 74xx Logic ICs  • **[F]** Flip Diode  • **[Space]** Toggle Switch"
        )

    if any(k in q for k in ["clipper", "clamper", "bias", "waveform", "diode"]):
        return (
            f"For **{topic['title']}**:\n"
            f"• **Key Formula:** {topic.get('formula', '')}\n"
            "• **Clippers** shave off peaks above/below ±(VB + 0.7 V) without shifting the baseline.\n"
            "• **Clampers** use a series capacitor [C] to shift the entire sine wave up or down by ±(Vm − 0.7 V).\n"
            "• Select any diode and press **[F]** to flip its Anode/Cathode direction and watch Vo invert live!"
        )

    comp_names = ", ".join(str(c.get("type", "")) for c in comps if isinstance(c, dict)) or "none yet"
    return (
        f"You're currently working on **{topic['title']}** ({mode} mode) with components: `{comp_names}`.\n\n"
        f"• **Core Principle:** {topic.get('analogy', '')}\n"
        f"• **Formula:** {topic.get('formula', '')}\n\n"
        "Ask me *'check my circuit'*, *'explain the formula'*, *'show IC pins'*, or *'what keys do I press?'* anytime!"
    )


def ask_gemini(api_key, prompt):
    """Call Gemini. The key goes in a header (not the URL) and thinking is disabled for speed."""
    payload = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.4,
            "maxOutputTokens": 400,
            "thinkingConfig": {"thinkingBudget": 0},
        },
    }).encode("utf-8")
    req = urllib.request.Request(
        GEMINI_URL,
        data=payload,
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    parts = body["candidates"][0]["content"]["parts"]
    text = "".join(p.get("text", "") for p in parts).strip()
    if not text:
        raise ValueError("Empty Gemini response")
    return text


@app.route("/api/chat", methods=["POST"])
def api_chat():
    data = json_body()
    message = str(data.get("message") or "").strip()[:MAX_MESSAGE_CHARS]
    if not message:
        return bad("Empty message")
    topic = TOPIC_BY_ID.get(data.get("topic_id")) or TOPICS[0]
    ctx = data.get("context") if isinstance(data.get("context"), dict) else {}
    ctx = dict(ctx)
    ctx["comps"] = as_list(ctx.get("comps"))
    ctx["wires"] = as_list(ctx.get("wires"))
    ctx["faults"] = as_list(ctx.get("faults"))
    ctx["warnings"] = as_list(ctx.get("warnings"))

    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if gemini_key:
        sim_labels = {"switchSim": "Switch-logic simulator", "logicSim": "Logic circuit simulator", "kmap": "K-map lab",
                      "boolLab": "Boolean converter"}
        switch_note = "".join(
            f"{label} state: {json.dumps(ctx[key])}. "
            for key, label in sim_labels.items() if isinstance(ctx.get(key), dict)
        )
        system_prompt = (
            "You are an encouraging, concise Analog & Digital Electronics Lab Tutor embedded inside a "
            "Tinkercad/LTspice-style web simulator. "
            f"Current topic: {topic['title']} ({topic['summary']}). Formula: {topic['formula']}. "
            f"Student board state: mode={ctx.get('boardMode')}, "
            f"components={json.dumps(ctx['comps'])}, wires={json.dumps(ctx['wires'])}, "
            f"faults={ctx['faults']}, warnings={ctx['warnings']}. "
            f"{switch_note}"
            "Give clear, step-by-step guidance referencing their exact components, pin numbers, or keyboard "
            "shortcuts ([R], [C], [D], [V], [A], [G], [P], [F], [1]-[7]). Keep answers under 140 words."
        )
        try:
            reply = ask_gemini(gemini_key, f"{system_prompt}\n\nStudent question: {message}")
            return jsonify({"reply": reply, "source": "gemini"})
        except Exception as exc:  # network, quota, bad key, malformed response
            log.warning("Gemini call failed, using built-in tutor: %s", exc)

    return jsonify({"reply": build_local_tutor_reply(message, topic, ctx), "source": "built-in"})


# ---------------------------------------------------------------- pages
@app.route("/")
def index():
    with open(os.path.join(BASE_DIR, "templates", "index.html"), encoding="utf-8") as fh:
        return Response(fh.read(), mimetype="text/html")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    host = os.environ.get("HOST", "127.0.0.1")  # local only by default
    debug = os.environ.get("FLASK_DEBUG") == "1"  # debugger off unless explicitly enabled
    app.run(host=host, port=port, debug=debug)