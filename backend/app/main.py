"""
MATHLINGO API (FastAPI).

Run:   uvicorn app.main:app --reload --port 8000
Docs:  http://localhost:8000/docs
"""
from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from contextlib import asynccontextmanager
from typing import Annotated, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import config, db, game, security


# Demo account, prefilled in the login form (frontend/src/components/AuthForm.tsx).
DEMO_EMAIL, DEMO_PASSWORD = "demo@mathlingo.kz", "demo123"


def seed_demo_user(conn: sqlite3.Connection) -> None:
    if not conn.execute("SELECT 1 FROM users WHERE email = ?", (DEMO_EMAIL,)).fetchone():
        game.register(conn, email=DEMO_EMAIL, password_hash=security.hash_password(DEMO_PASSWORD), username="Демо", grade=6)


@asynccontextmanager
async def lifespan(_: FastAPI):
    conn = db.connect()
    db.init_db(conn)  # creates tables + loads curriculum (idempotent)
    seed_demo_user(conn)
    conn.close()
    yield


app = FastAPI(
    title="MATHLINGO API",
    version="2.0.0",
    description="Ойын түріндегі математика платформасының сервері: жауаптарды тексеру, XP, жүректер, деңгейлер.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(game.GameError)
async def game_error_handler(_: Request, exc: game.GameError):
    return JSONResponse(status_code=exc.status, content={"code": exc.code, "detail": exc.message})


# ───────────────────────────────────────────────────────── dependencies

def get_db() -> Iterator[sqlite3.Connection]:
    conn = db.connect()
    try:
        yield conn
    finally:
        conn.close()


def current_user(
    conn: Annotated[sqlite3.Connection, Depends(get_db)],
    authorization: Annotated[Optional[str], Header()] = None,
) -> str:
    token = authorization[7:] if authorization and authorization.lower().startswith("bearer ") else None
    user_id = security.decode_token(token) if token else None
    if not user_id or not conn.execute("SELECT 1 FROM users WHERE id = ?", (user_id,)).fetchone():
        raise HTTPException(status_code=401, detail={"code": "not_authenticated", "detail": "Алдымен жүйеге кіріңіз"})
    return user_id


DB = Annotated[sqlite3.Connection, Depends(get_db)]
User = Annotated[str, Depends(current_user)]


# ────────────────────────────────────────────────────────────── schemas

class RegisterIn(BaseModel):
    email: str = Field(min_length=3, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=6, max_length=200)
    username: str = Field(min_length=1, max_length=40)
    grade: Optional[int] = Field(default=None, ge=5, le=7)


class LoginIn(BaseModel):
    email: str
    password: str


class TokenOut(BaseModel):
    token: str
    userId: str
    email: str


class ProfilePatch(BaseModel):
    username: Optional[str] = Field(default=None, max_length=40)
    grade: Optional[int] = Field(default=None, ge=5, le=7)
    timezone: Optional[str] = Field(default=None, max_length=64)


class StartIn(BaseModel):
    lessonId: str


class AnswerIn(BaseModel):
    questionId: str
    selectedIndex: int = Field(ge=0, le=3)


# ─────────────────────────────────────────────────────────────── routes

@app.get("/api/health", tags=["system"])
def health(conn: DB):
    n = conn.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
    return {"status": "ok", "questions": n}


@app.post("/api/auth/register", response_model=TokenOut, tags=["auth"])
def register(body: RegisterIn, conn: DB):
    uid = game.register(
        conn, email=body.email, password_hash=security.hash_password(body.password), username=body.username, grade=body.grade
    )
    return {"token": security.create_token(uid), "userId": uid, "email": body.email.strip()}


@app.post("/api/auth/login", response_model=TokenOut, tags=["auth"])
def login(body: LoginIn, conn: DB):
    row = conn.execute("SELECT id, email, password_hash FROM users WHERE email = ?", (body.email.strip(),)).fetchone()
    if not row or not security.verify_password(body.password, row["password_hash"]):
        raise game.GameError("not_authenticated", "Email немесе құпиясөз қате")
    return {"token": security.create_token(row["id"]), "userId": row["id"], "email": row["email"]}


@app.get("/api/me", tags=["auth"])
def me(user_id: User, conn: DB):
    row = conn.execute("SELECT id, email, username FROM users WHERE id = ?", (user_id,)).fetchone()
    return {"userId": row["id"], "email": row["email"], "username": row["username"]}


@app.get("/api/dashboard", tags=["game"])
def dashboard(user_id: User, conn: DB):
    return game.get_dashboard(conn, user_id)


@app.patch("/api/profile", tags=["game"])
def update_profile(body: ProfilePatch, user_id: User, conn: DB):
    game.update_profile(conn, user_id, body.model_dump(exclude_unset=True))
    return {"ok": True}


@app.post("/api/attempts", tags=["game"])
def start_attempt(body: StartIn, user_id: User, conn: DB):
    return game.start_attempt(conn, user_id, body.lessonId)


@app.post("/api/attempts/{attempt_id}/answers", tags=["game"])
def submit_answer(attempt_id: str, body: AnswerIn, user_id: User, conn: DB):
    return game.submit_answer(conn, user_id, attempt_id, body.questionId, body.selectedIndex)


@app.get("/api/attempts/{attempt_id}", tags=["game"])
def attempt_result(attempt_id: str, user_id: User, conn: DB):
    return game.get_attempt_result(conn, user_id, attempt_id)
