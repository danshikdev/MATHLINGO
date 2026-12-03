"""Game rules (ТЗ §5–6) tested directly against SQLite."""
import threading

import pytest

from app import db, game
from conftest import CONTENT, KEY, LESSONS, make_user, play


def test_content_is_valid(conn):
    assert len(CONTENT["worlds"]) == 4 and len(CONTENT["lessons"]) == 8
    for l in CONTENT["lessons"]:
        assert sum(q["lesson"] == l["id"] for q in CONTENT["questions"]) == 5
    for q in CONTENT["questions"]:
        assert len(set(q["options"])) == 4 and q["explanation"]
    assert conn.execute("SELECT COUNT(*) FROM questions").fetchone()[0] == 40


def test_seed_is_idempotent(conn):
    db.init_db(conn)
    assert conn.execute("SELECT COUNT(*) FROM worlds").fetchone()[0] == 4


def test_only_first_mission_open(conn):
    uid = make_user(conn)
    d = game.get_dashboard(conn, uid)
    assert [w["unlocked"] for w in d["worlds"]] == [True, False, False, False]
    with pytest.raises(game.GameError) as e:
        game.start_attempt(conn, uid, "fractions-1")
    assert e.value.code == "locked"
    with pytest.raises(game.GameError):
        game.start_attempt(conn, uid, "arithmetic-2")


def test_start_payload_has_no_answers(conn):
    s = game.start_attempt(conn, make_user(conn), "arithmetic-1")
    assert len(s["questions"]) == 5
    for q in s["questions"]:
        assert set(q) == {"id", "text", "options"}


def test_answer_xp_hearts_and_idempotency(conn):
    uid = make_user(conn)
    s = game.start_attempt(conn, uid, "arithmetic-1")
    q1, q2 = s["questions"][:2]
    r = game.submit_answer(conn, uid, s["attemptId"], q1["id"], KEY[q1["id"]])
    assert r["isCorrect"] and r["xpAwarded"] == 10
    dup = game.submit_answer(conn, uid, s["attemptId"], q1["id"], (KEY[q1["id"]] + 1) % 4)
    assert dup["duplicate"] and dup["isCorrect"] and dup["xpAwarded"] == 0, "answer cannot be changed"
    assert game.get_dashboard(conn, uid)["profile"]["totalXp"] == 10
    r2 = game.submit_answer(conn, uid, s["attemptId"], q2["id"], (KEY[q2["id"]] + 1) % 4)
    assert not r2["isCorrect"] and r2["hearts"] == 4 and r2["correctIndex"] == KEY[q2["id"]] and r2["explanation"]
    for bad in (7, -1):
        with pytest.raises(game.GameError):
            game.submit_answer(conn, uid, s["attemptId"], s["questions"][2]["id"], bad)
    with pytest.raises(game.GameError):
        game.submit_answer(conn, uid, s["attemptId"], "ge2-1", 0)


def test_full_mission_and_unlock(conn):
    uid = make_user(conn)
    _, _, r = play(conn, uid, "arithmetic-1", 5)
    assert (r["status"], r["pct"], r["passed"], r["earnedXp"]) == ("completed", 100, True, 50)
    assert r["unlockedLessonId"] == "arithmetic-2"
    assert sorted(r["newAchievements"]) == ["first_step", "quick_mind"]
    d = game.get_dashboard(conn, uid)
    assert d["profile"]["streak"] == 1 and d["todayAnswered"] == 5 and len(d["week"]) == 7


def test_no_xp_farming_on_replay(conn):
    uid = make_user(conn)
    play(conn, uid, "arithmetic-1", 5)
    _, _, again = play(conn, uid, "arithmetic-1", 5)
    assert again["earnedXp"] == 0 and again["newAchievements"] == []
    assert game.get_dashboard(conn, uid)["profile"]["totalXp"] == 50


def test_pass_threshold(conn):
    a = make_user(conn, "a@x.kz")
    assert play(conn, a, "arithmetic-1", 3)[2]["passed"]
    b = make_user(conn, "b@x.kz")
    r = play(conn, b, "arithmetic-1", 2)[2]
    assert r["status"] == "completed" and not r["passed"]
    assert not game.get_dashboard(conn, b)["worlds"][0]["lessons"][1]["unlocked"]


def test_hearts_run_out(conn):
    uid = make_user(conn)
    _, results, r = play(conn, uid, "arithmetic-1", 0)
    assert results[-1]["hearts"] == 0 and r["status"] == "failed" and not r["passed"]
    assert game.get_dashboard(conn, uid)["profile"]["hearts"] == 5, "refilled for the next mission"


def test_restart_abandons_previous_attempt(conn):
    uid = make_user(conn)
    old = game.start_attempt(conn, uid, "arithmetic-1")
    game.start_attempt(conn, uid, "arithmetic-1")
    with pytest.raises(game.GameError) as e:
        game.submit_answer(conn, uid, old["attemptId"], old["questions"][0]["id"], 0)
    assert e.value.code == "finished"


def test_users_are_isolated(conn):
    a, b = make_user(conn, "a@x.kz"), make_user(conn, "b@x.kz")
    s = game.start_attempt(conn, a, "arithmetic-1")
    with pytest.raises(game.GameError) as e:
        game.submit_answer(conn, b, s["attemptId"], s["questions"][0]["id"], 0)
    assert e.value.code == "not_found"
    with pytest.raises(game.GameError):
        game.get_attempt_result(conn, b, s["attemptId"])


def test_worlds_levels_achievements(conn):
    uid = make_user(conn)
    play(conn, uid, "arithmetic-1", 5)
    r = play(conn, uid, "arithmetic-2", 5)[2]
    assert r["unlockedWorld"] == "fractions" and "explorer" in r["newAchievements"]
    assert game.get_dashboard(conn, uid)["profile"]["level"] == 2
    for l in LESSONS[2:]:
        play(conn, uid, l, 5)
    d = game.get_dashboard(conn, uid)
    assert d["profile"]["level"] == 3 and d["profile"]["totalXp"] == 400 and d["completedMissions"] == 8
    assert {"master", "xp_collector"} <= {a["id"] for a in d["achievements"]}


def test_shuffle(conn):
    uid = make_user(conn)
    orders = {tuple(q["id"] for q in game.start_attempt(conn, uid, "arithmetic-1")["questions"]) for _ in range(20)}
    assert len(orders) > 3


def test_profile_cannot_touch_xp(conn):
    uid = make_user(conn)
    game.update_profile(conn, uid, {"username": "  Данияр ", "grade": 7, "total_xp": 99999, "hearts": 5})
    p = game.get_dashboard(conn, uid)["profile"]
    assert p["username"] == "Данияр" and p["grade"] == 7 and p["totalXp"] == 0
    with pytest.raises(game.GameError):
        game.update_profile(conn, uid, {"grade": 9})


def test_duplicate_email(conn):
    make_user(conn, "same@x.kz")
    with pytest.raises(game.GameError) as e:
        make_user(conn, "SAME@x.kz")
    assert e.value.code == "conflict"


def test_concurrent_submissions_count_once(tmp_path):
    path = tmp_path / "c.db"
    c = db.connect(path)
    db.init_db(c)
    uid = make_user(c)
    s = game.start_attempt(c, uid, "arithmetic-1")
    q = s["questions"][0]
    out = []

    def worker():
        cc = db.connect(path)
        out.append(game.submit_answer(cc, uid, s["attemptId"], q["id"], KEY[q["id"]]))
        cc.close()

    ts = [threading.Thread(target=worker) for _ in range(6)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sum(not r["duplicate"] for r in out) == 1
    assert c.execute("SELECT total_xp FROM users WHERE id = ?", (uid,)).fetchone()[0] == 10
    assert c.execute("SELECT COUNT(*) FROM attempt_answers").fetchone()[0] == 1


def test_frontend_content_copy_in_sync():
    from pathlib import Path
    from app.config import CONTENT_PATH
    front = Path(__file__).resolve().parents[2] / "frontend" / "src" / "content" / "curriculum.json"
    if front.exists():
        assert front.read_text(encoding="utf-8") == CONTENT_PATH.read_text(encoding="utf-8"), "run scripts/sync_content.py"
