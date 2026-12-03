"""
MATHLINGO game logic (ТЗ §5, §6, §11). Everything that affects the score happens here, on the server:
answer checking, XP, hearts, levels, unlocks, streak and achievements.

Rules
  XP_PER_CORRECT = 10   only the first time a user solves a question (no XP farming)
  START_HEARTS   = 5    per mission; wrong answer −1; 0 → mission failed
  QUESTIONS      = 5    per mission, shuffled on start
  PASS_PCT       = 60   mission completed → next mission / world unlocks
  DAILY_GOAL     = 3    answered questions per day
"""
from __future__ import annotations

import json
import random
import sqlite3
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .db import tx

XP_PER_CORRECT = 10
START_HEARTS = 5
QUESTIONS_PER_MISSION = 5
PASS_PCT = 60
DAILY_GOAL = 3


class GameError(Exception):
    """Business error with a stable code the frontend understands."""

    STATUS = {"not_authenticated": 401, "locked": 403, "not_found": 404, "invalid": 422, "finished": 409, "conflict": 409}

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message

    @property
    def status(self) -> int:
        return self.STATUS.get(self.code, 400)


# ───────────────────────────────────────────────────────────── helpers

def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _tz(name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(name or "Asia/Almaty")
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("UTC")


def _local_day(iso_or_dt: str | datetime, tz: ZoneInfo) -> date:
    dt = datetime.fromisoformat(iso_or_dt.replace("Z", "+00:00")) if isinstance(iso_or_dt, str) else iso_or_dt
    return dt.astimezone(tz).date()


def _user(conn: sqlite3.Connection, user_id: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not row:
        raise GameError("not_authenticated", "Пайдаланушы табылмады")
    return row


# ───────────────────────────────────────────────────────── progression

def _world_rows(conn):
    return conn.execute("SELECT * FROM worlds WHERE is_active = 1 ORDER BY order_index").fetchall()


def _lesson_rows(conn, world_id: int):
    return conn.execute(
        "SELECT * FROM lessons WHERE world_id = ? AND is_active = 1 ORDER BY order_index", (world_id,)
    ).fetchall()


def _completed_lessons(conn, user_id: str) -> set[str]:
    rows = conn.execute("SELECT lesson_id FROM user_progress WHERE user_id = ? AND is_completed = 1", (user_id,))
    return {r["lesson_id"] for r in rows}


class Progress:
    """Snapshot of what a user has unlocked / completed."""

    def __init__(self, conn: sqlite3.Connection, user_id: str):
        self.worlds = _world_rows(conn)
        self.lessons = {w["id"]: _lesson_rows(conn, w["id"]) for w in self.worlds}
        self.done = _completed_lessons(conn, user_id)

    def world_completed(self, world_id: int) -> bool:
        ls = self.lessons.get(world_id, [])
        return bool(ls) and all(l["id"] in self.done for l in ls)

    def world_unlocked(self, world_id: int) -> bool:
        prev = None
        for w in self.worlds:
            if w["id"] == world_id:
                return prev is None or self.world_completed(prev["id"])
            prev = w
        return False

    def lesson_unlocked(self, lesson_id: str) -> bool:
        for w in self.worlds:
            ls = self.lessons[w["id"]]
            for i, l in enumerate(ls):
                if l["id"] == lesson_id:
                    return self.world_unlocked(w["id"]) and (i == 0 or ls[i - 1]["id"] in self.done)
        return False

    def level(self) -> int:
        if self.worlds and all(self.world_completed(w["id"]) for w in self.worlds):
            return 3
        if self.worlds and self.world_completed(self.worlds[0]["id"]):
            return 2
        return 1

    def unlocked_lessons(self) -> list[str]:
        return [l["id"] for w in self.worlds for l in self.lessons[w["id"]] if self.lesson_unlocked(l["id"])]

    def unlocked_worlds(self) -> list[str]:
        return [w["slug"] for w in self.worlds if self.world_unlocked(w["id"])]


# ───────────────────────────────────────────────────────────── users

def register(conn: sqlite3.Connection, *, email: str, password_hash: str, username: str, grade: int | None) -> str:
    uid = str(uuid.uuid4())
    try:
        with tx(conn, immediate=True):
            conn.execute(
                "INSERT INTO users (id, email, password_hash, username, grade, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (uid, email.strip(), password_hash, username.strip()[:40], grade, _iso(_now())),
            )
    except sqlite3.IntegrityError as e:
        raise GameError("conflict", "Бұл email бұрын тіркелген") from e
    return uid


def update_profile(conn: sqlite3.Connection, user_id: str, patch: dict[str, Any]) -> None:
    allowed = {"username", "grade", "timezone"}  # XP, hearts, level can never be set by the client
    fields = {k: v for k, v in patch.items() if k in allowed and v is not None or (k == "grade" and k in patch)}
    if "username" in fields:
        fields["username"] = str(fields["username"]).strip()[:40]
    if "grade" in fields and fields["grade"] is not None and fields["grade"] not in (5, 6, 7):
        raise GameError("invalid", "Сынып 5, 6 немесе 7 болуы керек")
    if "timezone" in fields:
        try:
            ZoneInfo(fields["timezone"])
        except (ZoneInfoNotFoundError, ValueError):
            fields.pop("timezone")
    if not fields:
        return
    sets = ", ".join(f"{k} = ?" for k in fields)
    with tx(conn):
        conn.execute(f"UPDATE users SET {sets} WHERE id = ?", (*fields.values(), user_id))


# ─────────────────────────────────────────────────────────── attempts

def start_attempt(conn: sqlite3.Connection, user_id: str, lesson_id: str, rng: random.Random | None = None) -> dict:
    rng = rng or random.SystemRandom()
    with tx(conn, immediate=True):
        _user(conn, user_id)
        if not conn.execute("SELECT 1 FROM lessons WHERE id = ? AND is_active = 1", (lesson_id,)).fetchone():
            raise GameError("not_found", "Сабақ табылмады")
        if not Progress(conn, user_id).lesson_unlocked(lesson_id):
            raise GameError("locked", "Бұл миссия әлі құлыпта")

        conn.execute(
            "UPDATE attempts SET status = 'abandoned' WHERE user_id = ? AND lesson_id = ? AND status = 'in_progress'",
            (user_id, lesson_id),
        )
        rows = conn.execute(
            "SELECT id, question_text, options FROM questions WHERE lesson_id = ? AND is_active = 1", (lesson_id,)
        ).fetchall()
        if not rows:
            raise GameError("not_found", "Бұл сабақта сұрақтар жоқ")
        rows = list(rows)
        rng.shuffle(rows)
        rows = rows[:QUESTIONS_PER_MISSION]

        attempt_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO attempts (id, user_id, lesson_id, question_ids, hearts_left, started_at) VALUES (?, ?, ?, ?, ?, ?)",
            (attempt_id, user_id, lesson_id, json.dumps([r["id"] for r in rows]), START_HEARTS, _iso(_now())),
        )
        conn.execute("UPDATE users SET hearts = ? WHERE id = ?", (START_HEARTS, user_id))

    return {
        "attemptId": attempt_id,
        "lessonId": lesson_id,
        "hearts": START_HEARTS,
        "maxHearts": START_HEARTS,
        # never includes the correct answer
        "questions": [{"id": r["id"], "text": r["question_text"], "options": json.loads(r["options"])} for r in rows],
    }


def submit_answer(conn: sqlite3.Connection, user_id: str, attempt_id: str, question_id: str, selected: int) -> dict:
    # BEGIN IMMEDIATE serialises concurrent submissions (double clicks, retries).
    with tx(conn, immediate=True):
        a = conn.execute("SELECT * FROM attempts WHERE id = ? AND user_id = ?", (attempt_id, user_id)).fetchone()
        if not a:
            raise GameError("not_found", "Әрекет табылмады")
        if question_id not in json.loads(a["question_ids"]):
            raise GameError("invalid", "Сұрақ бұл миссияға жатпайды")
        q = conn.execute("SELECT * FROM questions WHERE id = ?", (question_id,)).fetchone()
        explanation = json.loads(q["explanation"])

        ex = conn.execute(
            "SELECT * FROM attempt_answers WHERE attempt_id = ? AND question_id = ?", (attempt_id, question_id)
        ).fetchone()
        if ex:  # idempotent replay — return the stored answer, award nothing
            return {
                "questionId": question_id, "selectedIndex": ex["selected_index"], "isCorrect": bool(ex["is_correct"]),
                "correctIndex": q["correct_answer"], "explanation": explanation, "xpAwarded": 0,
                "xpAlreadyEarned": bool(ex["is_correct"]) and ex["xp_awarded"] == 0,
                "hearts": a["hearts_left"], "status": a["status"], "duplicate": True,
            }
        if a["status"] != "in_progress":
            raise GameError("finished", "Миссия аяқталған")
        if not isinstance(selected, int) or isinstance(selected, bool) or not 0 <= selected <= 3:
            raise GameError("invalid", "Жауап нұсқасы дұрыс емес")

        correct = selected == q["correct_answer"]
        xp = 0
        hearts = a["hearts_left"]
        now = _iso(_now())
        if correct:
            cur = conn.execute(
                "INSERT INTO xp_awards (user_id, question_id, attempt_id, xp, awarded_at) VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT (user_id, question_id) DO NOTHING",
                (user_id, question_id, attempt_id, XP_PER_CORRECT, now),
            )
            if cur.rowcount == 1:
                xp = XP_PER_CORRECT
                conn.execute("UPDATE users SET total_xp = total_xp + ? WHERE id = ?", (xp, user_id))
        else:
            hearts = max(0, hearts - 1)

        conn.execute(
            "INSERT INTO attempt_answers (attempt_id, question_id, user_id, selected_index, is_correct, xp_awarded, answered_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (attempt_id, question_id, user_id, selected, int(correct), xp, now),
        )
        conn.execute(
            "UPDATE attempts SET hearts_left = ?, earned_xp = earned_xp + ?, correct_answers = correct_answers + ?, "
            "wrong_answers = wrong_answers + ? WHERE id = ?",
            (hearts, xp, int(correct), int(not correct), attempt_id),
        )
        conn.execute("UPDATE users SET hearts = ? WHERE id = ?", (hearts, user_id))

        answered = conn.execute("SELECT COUNT(*) FROM attempt_answers WHERE attempt_id = ?", (attempt_id,)).fetchone()[0]
        status = "in_progress"
        if hearts == 0 or answered >= len(json.loads(a["question_ids"])):
            status = _finish_attempt(conn, attempt_id)

    return {
        "questionId": question_id, "selectedIndex": selected, "isCorrect": correct, "correctIndex": q["correct_answer"],
        "explanation": explanation, "xpAwarded": xp, "xpAlreadyEarned": correct and xp == 0,
        "hearts": hearts, "status": status, "duplicate": False,
    }


def _finish_attempt(conn: sqlite3.Connection, attempt_id: str) -> str:
    """Closes an attempt inside the caller's transaction: score, progress, unlocks, streak, level, achievements."""
    a = conn.execute("SELECT * FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
    user_id = a["user_id"]
    user = _user(conn, user_id)
    total = len(json.loads(a["question_ids"])) or 1
    pct = round(100 * a["correct_answers"] / total)
    status = "failed" if a["hearts_left"] == 0 else "completed"
    passed = status == "completed" and pct >= PASS_PCT
    now = _now()

    before = Progress(conn, user_id)
    lessons_before, worlds_before = set(before.unlocked_lessons()), set(before.unlocked_worlds())

    world_id = conn.execute("SELECT world_id FROM lessons WHERE id = ?", (a["lesson_id"],)).fetchone()[0]
    conn.execute(
        """INSERT INTO user_progress (user_id, world_id, lesson_id, is_completed, progress, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id, lesson_id) DO UPDATE SET
             progress = MAX(user_progress.progress, excluded.progress),
             is_completed = MAX(user_progress.is_completed, excluded.is_completed),
             updated_at = excluded.updated_at""",
        (user_id, world_id, a["lesson_id"], int(passed), pct, _iso(now)),
    )

    after = Progress(conn, user_id)
    unlocked_lesson = next((l for l in after.unlocked_lessons() if l not in lessons_before), None)
    unlocked_world = next((w for w in after.unlocked_worlds() if w not in worlds_before), None)

    # streak (§4.1) in the student's own time zone
    tz = _tz(user["timezone"])
    today = _local_day(now, tz)
    last = date.fromisoformat(user["last_active_date"]) if user["last_active_date"] else None
    streak = user["streak"] if last == today else (user["streak"] + 1 if last == today - timedelta(days=1) else 1)
    conn.execute(
        "UPDATE users SET streak = ?, last_active_date = ?, current_level = ?, hearts = ? WHERE id = ?",
        (streak, today.isoformat(), after.level(), START_HEARTS, user_id),  # MVP: hearts refill after a mission
    )

    # achievements
    run = best = 0
    for r in conn.execute("SELECT is_correct FROM attempt_answers WHERE attempt_id = ? ORDER BY seq", (attempt_id,)):
        run = run + 1 if r["is_correct"] else 0
        best = max(best, run)
    metrics = {
        "lessons_completed": len(after.done),
        "worlds_completed": sum(after.world_completed(w["id"]) for w in after.worlds),
        "total_xp": conn.execute("SELECT total_xp FROM users WHERE id = ?", (user_id,)).fetchone()[0],
        "correct_streak": best,
    }
    new: list[str] = []
    for ach in conn.execute("SELECT * FROM achievements ORDER BY rowid").fetchall():
        if metrics.get(ach["condition_type"], 0) >= ach["condition_value"]:
            cur = conn.execute(
                "INSERT INTO user_achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?) "
                "ON CONFLICT (user_id, achievement_id) DO NOTHING",
                (user_id, ach["id"], _iso(now)),
            )
            if cur.rowcount == 1:
                new.append(ach["id"])

    conn.execute(
        "UPDATE attempts SET status = ?, score = ?, is_passed = ?, completed_at = ?, new_achievements = ?, "
        "unlocked_lesson_id = ?, unlocked_world = ? WHERE id = ?",
        (status, pct, int(passed), _iso(now), json.dumps(new), unlocked_lesson, unlocked_world, attempt_id),
    )
    return status


def _summary(a: sqlite3.Row) -> dict:
    return {
        "attemptId": a["id"], "lessonId": a["lesson_id"], "status": a["status"],
        "correct": a["correct_answers"], "wrong": a["wrong_answers"], "total": len(json.loads(a["question_ids"])),
        "earnedXp": a["earned_xp"], "pct": a["score"], "passed": bool(a["is_passed"]), "heartsLeft": a["hearts_left"],
        "finishedAt": a["completed_at"], "newAchievements": json.loads(a["new_achievements"]),
        "unlockedLessonId": a["unlocked_lesson_id"], "unlockedWorld": a["unlocked_world"],
    }


def get_attempt_result(conn: sqlite3.Connection, user_id: str, attempt_id: str) -> dict:
    a = conn.execute("SELECT * FROM attempts WHERE id = ? AND user_id = ?", (attempt_id, user_id)).fetchone()
    if not a:
        raise GameError("not_found", "Нәтиже табылмады")
    answers = {
        r["question_id"]: r
        for r in conn.execute("SELECT * FROM attempt_answers WHERE attempt_id = ?", (attempt_id,))
    }
    review = []
    for qid in json.loads(a["question_ids"]):
        q = conn.execute("SELECT * FROM questions WHERE id = ?", (qid,)).fetchone()
        ans = answers.get(qid)
        review.append({
            "questionId": qid, "text": q["question_text"], "options": json.loads(q["options"]),
            "selectedIndex": ans["selected_index"] if ans else None,
            # correct answers only for questions the user actually answered
            "correctIndex": q["correct_answer"] if ans else None,
            "isCorrect": bool(ans["is_correct"]) if ans else None,
            "explanation": json.loads(q["explanation"]) if ans else [],
        })
    return {**_summary(a), "review": review}


def get_dashboard(conn: sqlite3.Connection, user_id: str) -> dict:
    u = _user(conn, user_id)
    tz = _tz(u["timezone"])
    today = _local_day(_now(), tz)
    p = Progress(conn, user_id)
    best = {
        r["lesson_id"]: r["progress"]
        for r in conn.execute("SELECT lesson_id, progress FROM user_progress WHERE user_id = ?", (user_id,))
    }

    worlds = []
    for w in p.worlds:
        ls = p.lessons[w["id"]]
        done = sum(l["id"] in p.done for l in ls)
        worlds.append({
            "slug": w["slug"], "order": w["order_index"], "title": w["title"], "description": w["description"],
            "image": w["image_url"], "topics": json.loads(w["topics"]),
            "unlocked": p.world_unlocked(w["id"]), "completed": p.world_completed(w["id"]),
            "progress": round(100 * done / len(ls)) if ls else 0,
            "lessons": [{
                "id": l["id"], "world": w["slug"], "order": l["order_index"], "title": l["title"],
                "description": l["description"], "difficulty": l["difficulty"],
                "unlocked": p.lesson_unlocked(l["id"]), "completed": l["id"] in p.done,
                "bestPct": best.get(l["id"]),
            } for l in ls],
        })

    # activity: answered questions per local day, last 7 days
    since = _iso(_now() - timedelta(days=8))
    per_day: dict[date, int] = {}
    for r in conn.execute("SELECT answered_at FROM attempt_answers WHERE user_id = ? AND answered_at >= ?", (user_id, since)):
        d = _local_day(r["answered_at"], tz)
        per_day[d] = per_day.get(d, 0) + 1
    week = [{"date": (today - timedelta(days=6 - i)).isoformat(), "count": per_day.get(today - timedelta(days=6 - i), 0)}
            for i in range(7)]

    last_active = date.fromisoformat(u["last_active_date"]) if u["last_active_date"] else None
    streak = u["streak"] if last_active and last_active >= today - timedelta(days=1) else 0
    last = conn.execute(
        "SELECT * FROM attempts WHERE user_id = ? AND completed_at IS NOT NULL ORDER BY completed_at DESC LIMIT 1",
        (user_id,),
    ).fetchone()

    return {
        "profile": {
            "username": u["username"], "grade": u["grade"], "email": u["email"], "totalXp": u["total_xp"],
            "level": p.level(), "hearts": u["hearts"], "streak": streak,
        },
        "worlds": worlds,
        "achievements": [
            {"id": r["achievement_id"], "unlockedAt": r["unlocked_at"]}
            for r in conn.execute(
                "SELECT achievement_id, unlocked_at FROM user_achievements WHERE user_id = ? ORDER BY unlocked_at", (user_id,)
            )
        ],
        "week": week,
        "todayAnswered": per_day.get(today, 0),
        "dailyGoal": DAILY_GOAL,
        "completedMissions": len(p.done),
        "totalMissions": sum(len(v) for v in p.lessons.values()),
        "lastAttempt": _summary(last) if last else None,
    }
