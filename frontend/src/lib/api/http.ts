/**
 * Production mode: talks to the Python backend (FastAPI, ../backend).
 * All checking, XP, hearts, levels and achievements happen on the server.
 */
import {
  GameApiError,
  type AnswerResult,
  type AttemptResult,
  type Dashboard,
  type GameApi,
  type Session,
  type StartedAttempt,
} from "./types";

const AUTH_KEY = "mathlingo:auth";

interface StoredAuth extends Session {
  token: string;
}

function readAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as StoredAuth) : null;
  } catch {
    return null;
  }
}

function writeAuth(a: StoredAuth | null) {
  try {
    if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a));
    else localStorage.removeItem(AUTH_KEY);
  } catch {
    /* ignore */
  }
}

function errorFor(status: number, body: unknown): GameApiError {
  const b = body as { code?: string; detail?: unknown } | null;
  const inner = b?.detail && typeof b.detail === "object" && !Array.isArray(b.detail) ? (b.detail as { detail?: string }) : null;
  const msg = (typeof b?.detail === "string" ? b.detail : inner?.detail) ?? "";
  switch (status) {
    case 401: return new GameApiError("not_authenticated", msg || "Алдымен жүйеге кіріңіз");
    case 403: return new GameApiError("locked", msg || "Бұл миссия әлі құлыпта");
    case 404: return new GameApiError("not_found", msg || "Табылмады");
    case 409: return new GameApiError(b?.code === "conflict" ? "invalid" : "finished", msg || "Қайшылық");
    case 422: return new GameApiError("invalid", typeof b?.detail === "string" ? b.detail : "Деректер дұрыс емес (email, құпиясөз ≥ 6 таңба)");
    default: return new GameApiError("unknown", msg || `Сервер қатесі (${status})`);
  }
}

export class HttpGameApi implements GameApi {
  readonly mode = "server" as const;

  constructor(private base: string) {
    this.base = base.replace(/\/+$/, "");
  }

  private async req<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const a = readAuth();
    if (auth && a) headers.Authorization = `Bearer ${a.token}`;
    let res: Response;
    try {
      res = await fetch(this.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new GameApiError("network", "Серверге қосылу мүмкін болмады. Python-сервер қосулы ма? (start скриптін іске қосыңыз)");
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = errorFor(res.status, data);
      if (err.code === "not_authenticated" && auth) writeAuth(null); // expired / invalid token
      throw err;
    }
    return data as T;
  }

  async getSession(): Promise<Session | null> {
    const a = readAuth();
    return a ? { userId: a.userId, email: a.email } : null;
  }

  async signUp(input: { email: string; password: string; username: string; grade: number | null }) {
    const r = await this.req<{ token: string; userId: string; email: string }>("POST", "/api/auth/register", input, false);
    writeAuth({ token: r.token, userId: r.userId, email: r.email });
    await this.syncTimezone();
    return { needsConfirmation: false };
  }

  async signIn(input: { email: string; password: string }) {
    const r = await this.req<{ token: string; userId: string; email: string }>("POST", "/api/auth/login", input, false);
    writeAuth({ token: r.token, userId: r.userId, email: r.email });
    await this.syncTimezone();
  }

  async signOut() {
    writeAuth(null);
  }

  /** Streak and the daily goal follow the student's own time zone. */
  private async syncTimezone() {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) await this.req("PATCH", "/api/profile", { timezone: tz }).catch(() => undefined);
  }

  getDashboard() {
    return this.req<Dashboard>("GET", "/api/dashboard");
  }
  async updateProfile(patch: { username?: string; grade?: number | null }) {
    await this.req("PATCH", "/api/profile", patch);
  }
  startAttempt(lessonId: string) {
    return this.req<StartedAttempt>("POST", "/api/attempts", { lessonId });
  }
  submitAnswer(attemptId: string, questionId: string, selectedIndex: number) {
    return this.req<AnswerResult>("POST", `/api/attempts/${encodeURIComponent(attemptId)}/answers`, { questionId, selectedIndex });
  }
  getAttemptResult(attemptId: string) {
    return this.req<AttemptResult>("GET", `/api/attempts/${encodeURIComponent(attemptId)}`);
  }
}
