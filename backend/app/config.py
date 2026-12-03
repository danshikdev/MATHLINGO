"""Settings from environment variables (all optional — sensible local defaults)."""
from __future__ import annotations

import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("MATHLINGO_DATA_DIR", BASE_DIR / "data"))
DATABASE_PATH = Path(os.environ.get("DATABASE_PATH", DATA_DIR / "mathlingo.db"))
CONTENT_PATH = BASE_DIR / "app" / "content" / "curriculum.json"

# Comma-separated list. Any http://localhost:<port> / 127.0.0.1 is always allowed for local dev.
CORS_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]

TOKEN_TTL_DAYS = int(os.environ.get("TOKEN_TTL_DAYS", "30"))


def jwt_secret() -> str:
    """JWT_SECRET from env, otherwise a random secret persisted next to the database."""
    env = os.environ.get("JWT_SECRET")
    if env:
        return env
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    f = DATA_DIR / ".jwt_secret"
    if not f.exists():
        f.write_text(secrets.token_urlsafe(48), encoding="utf-8")
    return f.read_text(encoding="utf-8").strip()
