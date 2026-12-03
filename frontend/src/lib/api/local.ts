/**
 * Demo mode (no server): runs the game engine in the browser and stores progress
 * in localStorage. Fine for presentations; NOT secure — answers ship in the bundle.
 * Start the Python backend (see README) for the real, server-validated mode.
 */
import { buildDashboard, emptyDb, getAttemptResult, startAttempt, submitAnswer, type DemoDb } from "../engine";
import { GameApiError, type GameApi } from "./types";

const KEY = "mathlingo:demo:v2";

function load(): DemoDb {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const db = JSON.parse(raw) as DemoDb;
      if (db.version === 1) return { ...emptyDb(), ...db, profile: { ...emptyDb().profile, ...db.profile } };
    }
  } catch {
    /* corrupted or unavailable storage → start fresh */
  }
  return emptyDb();
}

function save(db: DemoDb) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage full / private mode — progress lives for this tab only */
  }
}

/** Runs a mutation on a copy and persists it only if it succeeded. */
function tx<T>(fn: (db: DemoDb) => T): T {
  const db = load();
  const out = fn(db);
  save(db);
  return out;
}

export class LocalGameApi implements GameApi {
  readonly mode = "demo" as const;

  async getSession() {
    return { userId: "local", email: null };
  }
  async signUp(): Promise<{ needsConfirmation: boolean }> {
    throw new GameApiError("invalid", "Демо-режимде тіркелу жоқ. Python-сервер қосылғанда қолжетімді болады.");
  }
  async signIn(): Promise<void> {
    throw new GameApiError("invalid", "Демо-режимде кіру жоқ. Python-сервер қосылғанда қолжетімді болады.");
  }
  async signOut() {}

  async getDashboard() {
    return buildDashboard(load());
  }
  async updateProfile(patch: { username?: string; grade?: number | null }) {
    tx((db) => {
      if (patch.username !== undefined) db.profile.username = patch.username.slice(0, 40);
      if (patch.grade !== undefined) db.profile.grade = patch.grade;
    });
  }
  async startAttempt(lessonId: string) {
    return tx((db) => startAttempt(db, lessonId));
  }
  async submitAnswer(attemptId: string, questionId: string, selectedIndex: number) {
    return tx((db) => submitAnswer(db, attemptId, questionId, selectedIndex));
  }
  async getAttemptResult(attemptId: string) {
    return getAttemptResult(load(), attemptId);
  }
  async resetProgress() {
    const name = load().profile;
    const fresh = emptyDb();
    fresh.profile.username = name.username;
    fresh.profile.grade = name.grade;
    save(fresh);
  }
}
