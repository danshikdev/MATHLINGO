/**
 * Contract between the UI and the game backend.
 * Implemented twice with identical behaviour:
 *  - HttpGameApi:  Python backend (FastAPI + SQLite), answers checked on the server
 *  - LocalGameApi:    browser-only demo mode (localStorage)
 */
import type { AchievementId, WorldDef } from "@/content/curriculum";

export type Level = 1 | 2 | 3;
export type AttemptStatus = "in_progress" | "completed" | "failed" | "abandoned";

export interface Profile {
  username: string;
  grade: number | null;
  email: string | null;
  totalXp: number;
  level: Level;
  /** Hearts of the current / most recent mission. */
  hearts: number;
  streak: number;
}

export interface LessonStatus {
  id: string;
  world: WorldDef["slug"];
  order: number;
  title: string;
  description: string;
  difficulty: number;
  unlocked: boolean;
  completed: boolean;
  bestPct: number | null;
}

export interface WorldStatus {
  slug: WorldDef["slug"];
  order: number;
  title: string;
  description: string;
  image: string;
  topics: string[];
  unlocked: boolean;
  completed: boolean;
  /** Share of completed lessons, 0–100. */
  progress: number;
  lessons: LessonStatus[];
}

export interface AttemptSummary {
  attemptId: string;
  lessonId: string;
  status: AttemptStatus;
  correct: number;
  wrong: number;
  total: number;
  earnedXp: number;
  pct: number;
  passed: boolean;
  heartsLeft: number;
  finishedAt: string | null;
  newAchievements: AchievementId[];
  unlockedLessonId: string | null;
  unlockedWorld: string | null;
}

export interface Dashboard {
  profile: Profile;
  worlds: WorldStatus[];
  achievements: Array<{ id: AchievementId; unlockedAt: string }>;
  /** Last 7 days, oldest first. count = answered questions that day. */
  week: Array<{ date: string; count: number }>;
  todayAnswered: number;
  dailyGoal: number;
  completedMissions: number;
  totalMissions: number;
  lastAttempt: AttemptSummary | null;
}

export interface AttemptQuestion {
  id: string;
  text: string;
  options: string[];
}

export interface StartedAttempt {
  attemptId: string;
  lessonId: string;
  hearts: number;
  maxHearts: number;
  questions: AttemptQuestion[];
}

export interface AnswerResult {
  questionId: string;
  selectedIndex: number;
  isCorrect: boolean;
  correctIndex: number;
  explanation: string[];
  /** 10 for a first-ever correct answer to this question, otherwise 0. */
  xpAwarded: number;
  /** Correct, but XP for this question was already earned earlier. */
  xpAlreadyEarned: boolean;
  hearts: number;
  status: AttemptStatus;
  /** True when this request was a repeat of an already stored answer. */
  duplicate: boolean;
}

export interface ReviewItem {
  questionId: string;
  text: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number | null;
  isCorrect: boolean | null;
  explanation: string[];
}

export interface AttemptResult extends AttemptSummary {
  review: ReviewItem[];
}

export interface Session {
  userId: string;
  email: string | null;
}

export interface GameApi {
  readonly mode: "demo" | "server";
  getSession(): Promise<Session | null>;
  signUp(input: { email: string; password: string; username: string; grade: number | null }): Promise<{ needsConfirmation: boolean }>;
  signIn(input: { email: string; password: string }): Promise<void>;
  signOut(): Promise<void>;

  getDashboard(): Promise<Dashboard>;
  updateProfile(patch: { username?: string; grade?: number | null }): Promise<void>;
  startAttempt(lessonId: string): Promise<StartedAttempt>;
  submitAnswer(attemptId: string, questionId: string, selectedIndex: number): Promise<AnswerResult>;
  getAttemptResult(attemptId: string): Promise<AttemptResult>;
  /** Demo mode only: wipe local progress. */
  resetProgress?(): Promise<void>;
}

export class GameApiError extends Error {
  constructor(
    public code: "not_authenticated" | "locked" | "not_found" | "invalid" | "finished" | "network" | "unknown",
    message: string,
  ) {
    super(message);
  }
}
