"""HTTP tests against a real uvicorn server (no extra test dependencies)."""
import json
import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import pytest

from conftest import KEY

ROOT = Path(__file__).resolve().parent.parent


def _free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="module")
def base(tmp_path_factory):
    port = _free_port()
    env = {**os.environ, "MATHLINGO_DATA_DIR": str(tmp_path_factory.mktemp("data"))}
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port)],
                         cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}"
    for _ in range(100):
        try:
            urllib.request.urlopen(url + "/api/health", timeout=1)
            break
        except OSError:
            time.sleep(0.1)
    yield url
    p.terminate()
    p.wait(5)


def call(base, method, path, body=None, token=None, headers=None):
    h = {"Content-Type": "application/json", **(headers or {})}
    if token:
        h["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, method=method, headers=h,
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read() or b"null"), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null"), dict(e.headers)


def test_health(base):
    s, b, _ = call(base, "GET", "/api/health")
    assert s == 200 and b["questions"] == 40


def test_auth_flow_and_game(base):
    s, b, _ = call(base, "POST", "/api/auth/register", {"email": "aru@x.kz", "password": "secret1", "username": "Аружан", "grade": 6})
    assert s == 200 and b["token"]
    s, _, _ = call(base, "POST", "/api/auth/register", {"email": "aru@x.kz", "password": "secret1", "username": "X"})
    assert s == 409, "duplicate email"
    s, _, _ = call(base, "POST", "/api/auth/login", {"email": "aru@x.kz", "password": "wrong"})
    assert s == 401
    s, b, _ = call(base, "POST", "/api/auth/login", {"email": "ARU@x.kz", "password": "secret1"})
    assert s == 200
    tok = b["token"]

    assert call(base, "GET", "/api/dashboard")[0] == 401
    assert call(base, "GET", "/api/dashboard", token="garbage")[0] == 401
    s, d, _ = call(base, "GET", "/api/dashboard", token=tok)
    assert s == 200 and d["profile"]["username"] == "Аружан" and len(d["worlds"]) == 4

    assert call(base, "POST", "/api/attempts", {"lessonId": "fractions-1"}, tok)[0] == 403
    s, a, _ = call(base, "POST", "/api/attempts", {"lessonId": "arithmetic-1"}, tok)
    assert s == 200 and "correct" not in json.dumps(a)
    for i, q in enumerate(a["questions"]):
        pick = KEY[q["id"]] if i != 1 else (KEY[q["id"]] + 1) % 4
        s, r, _ = call(base, "POST", f"/api/attempts/{a['attemptId']}/answers", {"questionId": q["id"], "selectedIndex": pick}, tok)
        assert s == 200
    assert r["status"] == "completed"
    s, res, _ = call(base, "GET", f"/api/attempts/{a['attemptId']}", token=tok)
    assert (res["correct"], res["wrong"], res["pct"], res["earnedXp"], res["passed"]) == (4, 1, 80, 40, True)
    assert len(res["review"]) == 5

    assert call(base, "POST", f"/api/attempts/{a['attemptId']}/answers", {"questionId": "x", "selectedIndex": 9}, tok)[0] == 422
    assert call(base, "PATCH", "/api/profile", {"username": "Аружан Б.", "grade": 7}, tok)[0] == 200
    assert call(base, "GET", "/api/dashboard", token=tok)[1]["profile"]["grade"] == 7

    # another user cannot read this attempt
    _, b2, _ = call(base, "POST", "/api/auth/register", {"email": "dan@x.kz", "password": "secret1", "username": "Данияр"})
    assert call(base, "GET", f"/api/attempts/{a['attemptId']}", token=b2["token"])[0] == 404


def test_cors_for_local_frontend(base):
    req = urllib.request.Request(base + "/api/health", method="OPTIONS", headers={
        "Origin": "http://localhost:3001", "Access-Control-Request-Method": "GET"})
    with urllib.request.urlopen(req) as r:
        assert r.headers["access-control-allow-origin"] == "http://localhost:3001"
