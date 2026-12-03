/**
 * Pure game engine for the browser demo mode. Same rules as the SQL functions in
 * backend/app/game.py (used only in offline demo mode). No React / no storage — unit tested.
 */
import { ACHIEVEMENTS, LESSONS, QUESTIONS, WORLDS, type AchievementId } from "@/content/curriculum";
import { RULES, dayKey } from "./rules";
import {
  GameApiError,
  type AnswerResult,
  type AttemptResult,
  type AttemptStatus,
  type AttemptSummary,
  type Dashboard,
  type Level,
  type StartedAttempt,
  type WorldStatus,
} from "./api/types";

export interface AttemptRow {
  id: string;
  lessonId: string;
  status: AttemptStatus;
  questionIds: string[];
  heartsLeft: number;
  /** Answers in the order given. */
  answers: Array<{ questionId: string; selected: number; correct: boolean; xp: number }>;
  earnedXp: number;
  pct: number;
  passed: boolean;
  newAchievements: AchievementId[];
  unlockedLessonId: string | null;
  unlockedWorld: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface DemoDb {
  version: 1;
  profile: { username: string; grade: number | null; totalXp: number; hearts: number; streak: number; lastActiveDate: string | null };
  attempts: Record<string, AttemptRow>;
  /** questionId → attemptId that earned the XP. Guarantees XP once per question. */
  xpAwards: Record<string, string>;
  progress: Record<string, { bestPct: number; completed: boolean }>;
  achievements: Partial<Record<AchievementId, string>>;
  /** dayKey → answered questions. */
  activity: Record<string, number>;
}

export const emptyDb = (): DemoDb => ({
  version: 1,
  profile: { username: "", grade: null, totalXp: 0, hearts: RULES.START_HEARTS, streak: 0, lastActiveDate: null },
  attempts: {},
  xpAwards: {},
  progress: {},
  achievements: {},
  activity: {},
});

// ─────────────────────────────────────────────────────────── progression

const lessonsOf = (world: string) => LESSONS.filter((l) => l.world === world).sort((a, b) => a.order - b.order);

export function worldCompleted(db: DemoDb, slug: string) {
  const ls = lessonsOf(slug);
  return ls.length > 0 && ls.every((l) => db.progress[l.id]?.completed);
}

export function worldUnlocked(db: DemoDb, slug: string) {
  const w = WORLDS.find((x) => x.slug === slug);
  if (!w) return false;
  const prev = WORLDS.find((x) => x.order === w.order - 1);
  return !prev || worldCompleted(db, prev.slug);
}

export function lessonUnlocked(db: DemoDb, lessonId: string) {
  const l = LESSONS.find((x) => x.id === lessonId);
  if (!l || !worldUnlocked(db, l.world)) return false;
  const prev = lessonsOf(l.world).find((x) => x.order === l.order - 1);
  return !prev || Boolean(db.progress[prev.id]?.completed);
}

export function levelOf(db: DemoDb): Level {
  if (WORLDS.every((w) => worldCompleted(db, w.slug))) return 3;
  if (worldCompleted(db, "arithmetic")) return 2;
  return 1;
}

function worldStatuses(db: DemoDb): WorldStatus[] {
  return [...WORLDS]
    .sort((a, b) => a.order - b.order)
    .map((w) => {
      const lessons = lessonsOf(w.slug).map((l) => ({
        id: l.id,
        world: l.world,
        order: l.order,
        title: l.title,
        description: l.description,
        difficulty: l.difficulty,
        unlocked: lessonUnlocked(db, l.id),
        completed: Boolean(db.progress[l.id]?.completed),
        bestPct: db.progress[l.id]?.bestPct ?? null,
      }));
      const done = lessons.filter((l) => l.completed).length;
      return {
        slug: w.slug,
        order: w.order,
        title: w.title,
        description: w.description,
        image: w.image,
        topics: w.topics,
        unlocked: worldUnlocked(db, w.slug),
        completed: worldCompleted(db, w.slug),
        progress: lessons.length ? Math.round((done / lessons.length) * 100) : 0,
        lessons,
      };
    });
}

const summary = (a: AttemptRow): AttemptSummary => {
  const correct = a.answers.filter((x) => x.correct).length;
  return {
    attemptId: a.id,
    lessonId: a.lessonId,
    status: a.status,
    correct,
    wrong: a.answers.length - correct,
    total: a.questionIds.length,
    earnedXp: a.earnedXp,
    pct: a.pct,
    passed: a.passed,
    heartsLeft: a.heartsLeft,
    finishedAt: a.completedAt,
    newAchievements: a.newAchievements,
    unlockedLessonId: a.unlockedLessonId,
    unlockedWorld: a.unlockedWorld,
  };
};

export function buildDashboard(db: DemoDb, now = new Date()): Dashboard {
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - i));
    const k = dayKey(d);
    return { date: k, count: db.activity[k] ?? 0 };
  });
  const finished = Object.values(db.attempts)
    .filter((a) => a.completedAt)
    .sort((a, b) => (a.completedAt! < b.completedAt! ? 1 : -1));
  return {
    profile: {
      username: db.profile.username,
      grade: db.profile.grade,
      email: null,
      totalXp: db.profile.totalXp,
      level: levelOf(db),
      hearts: db.profile.hearts,
      streak: currentStreak(db, now),
    },
    worlds: worldStatuses(db),
    achievements: Object.entries(db.achievements).map(([id, at]) => ({ id: id as AchievementId, unlockedAt: at! })),
    week,
    todayAnswered: db.activity[dayKey(now)] ?? 0,
    dailyGoal: RULES.DAILY_GOAL,
    completedMissions: LESSONS.filter((l) => db.progress[l.id]?.completed).length,
    totalMissions: LESSONS.length,
    lastAttempt: finished[0] ? summary(finished[0]) : null,
  };
}

/** Streak is "alive" if the last active day is today or yesterday. */
function currentStreak(db: DemoDb, now: Date) {
  const last = db.profile.lastActiveDate;
  if (!last) return 0;
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  return last === dayKey(now) || last === dayKey(y) ? db.profile.streak : 0;
}

// ─────────────────────────────────────────────────────────── attempts

export function startAttempt(db: DemoDb, lessonId: string, opts: { rng?: () => number; now?: Date; id?: string } = {}): StartedAttempt {
  const rng = opts.rng ?? Math.random;
  const now = opts.now ?? new Date();
  const lesson = LESSONS.find((l) => l.id === lessonId);
  if (!lesson) throw new GameApiError("not_found", "Сабақ табылмады");
  if (!lessonUnlocked(db, lessonId)) throw new GameApiError("locked", "Бұл сабақ әлі құлыпта");

  for (const a of Object.values(db.attempts)) if (a.lessonId === lessonId && a.status === "in_progress") a.status = "abandoned";

  const pool = QUESTIONS.filter((q) => q.lesson === lessonId).map((q) => q.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const ids = pool.slice(0, RULES.QUESTIONS_PER_MISSION);
  const id = opts.id ?? `a_${now.getTime().toString(36)}_${Math.floor(rng() * 1e9).toString(36)}`;
  db.attempts[id] = {
    id,
    lessonId,
    status: "in_progress",
    questionIds: ids,
    heartsLeft: RULES.START_HEARTS,
    answers: [],
    earnedXp: 0,
    pct: 0,
    passed: false,
    newAchievements: [],
    unlockedLessonId: null,
    unlockedWorld: null,
    startedAt: now.toISOString(),
    completedAt: null,
  };
  db.profile.hearts = RULES.START_HEARTS;
  return {
    attemptId: id,
    lessonId,
    hearts: RULES.START_HEARTS,
    maxHearts: RULES.START_HEARTS,
    questions: ids.map((qid) => {
      const q = QUESTIONS.find((x) => x.id === qid)!;
      return { id: q.id, text: q.text, options: [...q.options] }; // no correct answer here
    }),
  };
}

export function submitAnswer(db: DemoDb, attemptId: string, questionId: string, selected: number, now = new Date()): AnswerResult {
  const a = db.attempts[attemptId];
  if (!a) throw new GameApiError("not_found", "Әрекет табылмады");
  const q = QUESTIONS.find((x) => x.id === questionId);
  if (!q || !a.questionIds.includes(questionId)) throw new GameApiError("invalid", "Сұрақ бұл миссияға жатпайды");

  const existing = a.answers.find((x) => x.questionId === questionId);
  if (existing) {
    // Idempotent replay: return the stored outcome, award nothing again.
    return {
      questionId, selectedIndex: existing.selected, isCorrect: existing.correct, correctIndex: q.correct,
      explanation: q.explanation, xpAwarded: 0, xpAlreadyEarned: existing.correct && existing.xp === 0,
      hearts: a.heartsLeft, status: a.status, duplicate: true,
    };
  }
  if (a.status !== "in_progress") throw new GameApiError("finished", "Миссия аяқталған");
  if (!Number.isInteger(selected) || selected < 0 || selected > 3) throw new GameApiError("invalid", "Жауап нұсқасы дұрыс емес");

  const correct = selected === q.correct;
  let xp = 0;
  if (correct && !db.xpAwards[questionId]) {
    db.xpAwards[questionId] = attemptId;
    xp = RULES.XP_PER_CORRECT;
    db.profile.totalXp += xp;
    a.earnedXp += xp;
  }
  if (!correct) a.heartsLeft = Math.max(0, a.heartsLeft - 1);
  db.profile.hearts = a.heartsLeft;
  a.answers.push({ questionId, selected, correct, xp });

  const today = dayKey(now);
  db.activity[today] = (db.activity[today] ?? 0) + 1;

  if (a.heartsLeft === 0 || a.answers.length >= a.questionIds.length) finishAttempt(db, a, now);

  return {
    questionId, selectedIndex: selected, isCorrect: correct, correctIndex: q.correct, explanation: q.explanation,
    xpAwarded: xp, xpAlreadyEarned: correct && xp === 0, hearts: a.heartsLeft, status: a.status, duplicate: false,
  };
}

function finishAttempt(db: DemoDb, a: AttemptRow, now: Date) {
  const correct = a.answers.filter((x) => x.correct).length;
  a.pct = Math.round((correct / a.questionIds.length) * 100);
  a.status = a.heartsLeft === 0 ? "failed" : "completed";
  a.passed = a.status === "completed" && a.pct >= RULES.PASS_PCT;
  a.completedAt = now.toISOString();
  // MVP: hearts refill when a mission ends (the attempt keeps its own heartsLeft).
  db.profile.hearts = RULES.START_HEARTS;

  const unlockedBefore = new Set(LESSONS.filter((l) => lessonUnlocked(db, l.id)).map((l) => l.id));
  const worldsBefore = new Set(WORLDS.filter((w) => worldUnlocked(db, w.slug)).map((w) => w.slug));

  const p = db.progress[a.lessonId] ?? { bestPct: 0, completed: false };
  db.progress[a.lessonId] = { bestPct: Math.max(p.bestPct, a.pct), completed: p.completed || a.passed };

  a.unlockedLessonId = LESSONS.find((l) => !unlockedBefore.has(l.id) && lessonUnlocked(db, l.id))?.id ?? null;
  a.unlockedWorld = WORLDS.find((w) => !worldsBefore.has(w.slug) && worldUnlocked(db, w.slug))?.slug ?? null;

  // streak (§4.1 Streak — дни активности)
  const today = dayKey(now);
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (db.profile.lastActiveDate !== today) {
    db.profile.streak = db.profile.lastActiveDate === dayKey(y) ? db.profile.streak + 1 : 1;
    db.profile.lastActiveDate = today;
  }

  // achievements
  let run = 0;
  let best = 0;
  for (const x of a.answers) {
    run = x.correct ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const lessonsDone = LESSONS.filter((l) => db.progress[l.id]?.completed).length;
  const worldsDone = WORLDS.filter((w) => worldCompleted(db, w.slug)).length;
  const metric = { lessons_completed: lessonsDone, worlds_completed: worldsDone, total_xp: db.profile.totalXp, correct_streak: best };
  for (const ach of ACHIEVEMENTS) {
    if (!db.achievements[ach.id] && metric[ach.condition] >= ach.value) {
      db.achievements[ach.id] = now.toISOString();
      a.newAchievements.push(ach.id);
    }
  }
}

export function getAttemptResult(db: DemoDb, attemptId: string): AttemptResult {
  const a = db.attempts[attemptId];
  if (!a) throw new GameApiError("not_found", "Нәтиже табылмады");
  const review = a.questionIds.map((qid) => {
    const q = QUESTIONS.find((x) => x.id === qid)!;
    const ans = a.answers.find((x) => x.questionId === qid);
    return {
      questionId: qid,
      text: q.text,
      options: [...q.options],
      selectedIndex: ans ? ans.selected : null,
      // Correct answers are revealed only for questions the user actually answered.
      correctIndex: ans ? q.correct : null,
      isCorrect: ans ? ans.correct : null,
      explanation: ans ? q.explanation : [],
    };
  });
  return { ...summary(a), review };
}
