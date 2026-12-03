-- MATHLINGO · SQLite schema (ТЗ §10). Created automatically on first start.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id               TEXT PRIMARY KEY,
  email            TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash    TEXT NOT NULL,
  username         TEXT NOT NULL DEFAULT '',
  avatar_url       TEXT,
  grade            INTEGER CHECK (grade BETWEEN 5 AND 7),
  total_xp         INTEGER NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
  current_level    INTEGER NOT NULL DEFAULT 1 CHECK (current_level BETWEEN 1 AND 3),
  hearts           INTEGER NOT NULL DEFAULT 5 CHECK (hearts BETWEEN 0 AND 5),
  streak           INTEGER NOT NULL DEFAULT 0,
  last_active_date TEXT,
  timezone         TEXT NOT NULL DEFAULT 'Asia/Almaty',
  created_at       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS worlds (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  topics      TEXT NOT NULL DEFAULT '[]',      -- JSON array
  image_url   TEXT,
  order_index INTEGER NOT NULL UNIQUE,
  is_active   INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS lessons (
  id          TEXT PRIMARY KEY,
  world_id    INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  difficulty  INTEGER NOT NULL DEFAULT 1 CHECK (difficulty BETWEEN 1 AND 3),
  order_index INTEGER NOT NULL,
  is_active   INTEGER NOT NULL DEFAULT 1,
  UNIQUE (world_id, order_index)
);

CREATE TABLE IF NOT EXISTS questions (
  id             TEXT PRIMARY KEY,
  lesson_id      TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  question_text  TEXT NOT NULL,
  question_type  TEXT NOT NULL DEFAULT 'single_choice',
  options        TEXT NOT NULL,                 -- JSON array of 4 strings
  correct_answer INTEGER NOT NULL CHECK (correct_answer BETWEEN 0 AND 3),
  explanation    TEXT NOT NULL DEFAULT '[]',    -- JSON array of steps
  points         INTEGER NOT NULL DEFAULT 10,
  is_active      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS achievements (
  id              TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  icon_url        TEXT,
  condition_type  TEXT NOT NULL,
  condition_value INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS attempts (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id          TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  status             TEXT NOT NULL DEFAULT 'in_progress'
                     CHECK (status IN ('in_progress', 'completed', 'failed', 'abandoned')),
  question_ids       TEXT NOT NULL,             -- JSON array, shuffled order
  hearts_left        INTEGER NOT NULL,
  score              INTEGER NOT NULL DEFAULT 0, -- percentage
  correct_answers    INTEGER NOT NULL DEFAULT 0,
  wrong_answers      INTEGER NOT NULL DEFAULT 0,
  earned_xp          INTEGER NOT NULL DEFAULT 0,
  is_passed          INTEGER NOT NULL DEFAULT 0,
  new_achievements   TEXT NOT NULL DEFAULT '[]',
  unlocked_lesson_id TEXT,
  unlocked_world     TEXT,
  started_at         TEXT NOT NULL,
  completed_at       TEXT
);
CREATE INDEX IF NOT EXISTS attempts_user_idx ON attempts (user_id, completed_at);

-- One row per answered question: answers are immutable, resubmission is idempotent.
CREATE TABLE IF NOT EXISTS attempt_answers (
  seq            INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id     TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  question_id    TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  selected_index INTEGER NOT NULL CHECK (selected_index BETWEEN 0 AND 3),
  is_correct     INTEGER NOT NULL,
  xp_awarded     INTEGER NOT NULL DEFAULT 0,
  answered_at    TEXT NOT NULL,
  UNIQUE (attempt_id, question_id)
);
CREATE INDEX IF NOT EXISTS attempt_answers_user_idx ON attempt_answers (user_id, answered_at);

-- XP ledger: XP for a question is earned once per user (ТЗ §6.1).
CREATE TABLE IF NOT EXISTS xp_awards (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  attempt_id  TEXT REFERENCES attempts(id) ON DELETE SET NULL,
  xp          INTEGER NOT NULL,
  awarded_at  TEXT NOT NULL,
  PRIMARY KEY (user_id, question_id)
);

CREATE TABLE IF NOT EXISTS user_progress (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  world_id     INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  lesson_id    TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  is_completed INTEGER NOT NULL DEFAULT 0,
  progress     INTEGER NOT NULL DEFAULT 0,    -- best percentage
  updated_at   TEXT NOT NULL,
  UNIQUE (user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS user_achievements (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at    TEXT NOT NULL,
  UNIQUE (user_id, achievement_id)
);
