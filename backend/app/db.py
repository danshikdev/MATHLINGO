"""SQLite access: connection factory, schema creation and content seeding."""
from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from . import config


def connect(path: Path | str | None = None) -> sqlite3.Connection:
    p = Path(path or config.DATABASE_PATH)
    if str(p) != ":memory:":
        p.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(p, timeout=15, isolation_level=None, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 15000")
    if str(p) != ":memory:":
        conn.execute("PRAGMA journal_mode = WAL")
    return conn


@contextmanager
def tx(conn: sqlite3.Connection, immediate: bool = False) -> Iterator[sqlite3.Connection]:
    """Transaction. `immediate=True` takes the write lock up front, serialising concurrent writers."""
    conn.execute("BEGIN IMMEDIATE" if immediate else "BEGIN")
    try:
        yield conn
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    else:
        conn.execute("COMMIT")


def init_db(conn: sqlite3.Connection, content_path: Path | None = None) -> None:
    """Creates tables (if missing) and upserts curriculum content. Safe to run on every start."""
    conn.executescript((Path(__file__).parent / "schema.sql").read_text(encoding="utf-8"))
    seed_content(conn, content_path or config.CONTENT_PATH)


def seed_content(conn: sqlite3.Connection, path: Path) -> None:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    with tx(conn, immediate=True):
        for w in data["worlds"]:
            conn.execute(
                """INSERT INTO worlds (slug, title, description, topics, image_url, order_index)
                   VALUES (?, ?, ?, ?, ?, ?)
                   ON CONFLICT (slug) DO UPDATE SET title = excluded.title, description = excluded.description,
                     topics = excluded.topics, image_url = excluded.image_url, order_index = excluded.order_index""",
                (w["slug"], w["title"], w["description"], json.dumps(w["topics"], ensure_ascii=False), w["image"], w["order"]),
            )
        for l in data["lessons"]:
            conn.execute(
                """INSERT INTO lessons (id, world_id, title, description, difficulty, order_index)
                   VALUES (?, (SELECT id FROM worlds WHERE slug = ?), ?, ?, ?, ?)
                   ON CONFLICT (id) DO UPDATE SET world_id = excluded.world_id, title = excluded.title,
                     description = excluded.description, difficulty = excluded.difficulty, order_index = excluded.order_index""",
                (l["id"], l["world"], l["title"], l["description"], l["difficulty"], l["order"]),
            )
        for q in data["questions"]:
            conn.execute(
                """INSERT INTO questions (id, lesson_id, question_text, options, correct_answer, explanation)
                   VALUES (?, ?, ?, ?, ?, ?)
                   ON CONFLICT (id) DO UPDATE SET lesson_id = excluded.lesson_id, question_text = excluded.question_text,
                     options = excluded.options, correct_answer = excluded.correct_answer, explanation = excluded.explanation""",
                (q["id"], q["lesson"], q["text"], json.dumps(q["options"], ensure_ascii=False), q["correct"],
                 json.dumps(q["explanation"], ensure_ascii=False)),
            )
        for a in data["achievements"]:
            conn.execute(
                """INSERT INTO achievements (id, title, description, icon_url, condition_type, condition_value)
                   VALUES (?, ?, ?, ?, ?, ?)
                   ON CONFLICT (id) DO UPDATE SET title = excluded.title, description = excluded.description,
                     icon_url = excluded.icon_url, condition_type = excluded.condition_type, condition_value = excluded.condition_value""",
                (a["id"], a["title"], a["description"], a["icon"], a["condition"], a["value"]),
            )
