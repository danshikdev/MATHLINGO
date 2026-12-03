import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import db, game  # noqa: E402
from app.config import CONTENT_PATH  # noqa: E402

CONTENT = json.loads(CONTENT_PATH.read_text(encoding="utf-8"))
KEY = {q["id"]: q["correct"] for q in CONTENT["questions"]}
LESSONS = [l["id"] for w in sorted(CONTENT["worlds"], key=lambda w: w["order"])
           for l in sorted([l for l in CONTENT["lessons"] if l["world"] == w["slug"]], key=lambda l: l["order"])]


@pytest.fixture
def conn(tmp_path):
    c = db.connect(tmp_path / "test.db")
    db.init_db(c)
    yield c
    c.close()


def make_user(conn, email="aru@example.kz"):
    return game.register(conn, email=email, password_hash="x", username="Аружан", grade=6)


def play(conn, uid, lesson, n_correct):
    """Plays a mission: first n_correct answers right, the rest wrong."""
    s = game.start_attempt(conn, uid, lesson)
    results = []
    for i, q in enumerate(s["questions"]):
        pick = KEY[q["id"]] if i < n_correct else (KEY[q["id"]] + 1) % 4
        r = game.submit_answer(conn, uid, s["attemptId"], q["id"], pick)
        results.append(r)
        if r["status"] != "in_progress":
            break
    return s, results, game.get_attempt_result(conn, uid, s["attemptId"])
