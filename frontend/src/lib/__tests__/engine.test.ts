import { test } from "node:test";
import assert from "node:assert/strict";
import { LESSONS, QUESTIONS, WORLDS } from "../../content/curriculum";
import { buildDashboard, emptyDb, getAttemptResult, startAttempt, submitAnswer, type DemoDb } from "../engine";
import { RULES } from "../rules";

const key = (id: string) => QUESTIONS.find((q) => q.id === id)!.correct;
const wrong = (id: string) => (key(id) + 1) % 4;

/** Plays a whole mission; `pick(i)` decides whether question i is answered correctly. */
function play(db: DemoDb, lessonId: string, pick: (i: number) => boolean) {
  const s = startAttempt(db, lessonId);
  const results = [];
  for (const [i, q] of s.questions.entries()) {
    const r = submitAnswer(db, s.attemptId, q.id, pick(i) ? key(q.id) : wrong(q.id));
    results.push(r);
    if (r.status !== "in_progress") break;
  }
  return { s, results, res: getAttemptResult(db, s.attemptId) };
}

test("content: 4 worlds, 8 missions × 5 questions, valid answers", () => {
  assert.equal(WORLDS.length, 4);
  assert.equal(LESSONS.length, 8);
  for (const l of LESSONS) assert.equal(QUESTIONS.filter((q) => q.lesson === l.id).length, RULES.QUESTIONS_PER_MISSION, l.id);
  for (const q of QUESTIONS) {
    assert.equal(new Set(q.options).size, 4, `${q.id} unique options`);
    assert.ok(q.explanation.length > 0, `${q.id} explanation`);
  }
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
});

test("only the first mission is open at the start; locked missions are refused", () => {
  const db = emptyDb();
  const d = buildDashboard(db);
  assert.deepEqual(d.worlds.map((w) => w.unlocked), [true, false, false, false]);
  assert.equal(d.worlds[0].lessons[1].unlocked, false);
  assert.throws(() => startAttempt(db, "fractions-1"), /құлыпта/);
  assert.throws(() => startAttempt(db, "arithmetic-2"), /құлыпта/);
});

test("start payload never contains the correct answer", () => {
  const s = startAttempt(emptyDb(), "arithmetic-1");
  assert.equal(s.questions.length, 5);
  for (const q of s.questions) assert.deepEqual(Object.keys(q).sort(), ["id", "options", "text"]);
});

test("correct = +10 XP, wrong = −1 heart, answer cannot be changed, XP once per question", () => {
  const db = emptyDb();
  const s = startAttempt(db, "arithmetic-1");
  const [q1, q2] = s.questions;
  const r1 = submitAnswer(db, s.attemptId, q1.id, key(q1.id));
  assert.equal(r1.isCorrect, true);
  assert.equal(r1.xpAwarded, 10);
  assert.equal(db.profile.totalXp, 10);

  const dup = submitAnswer(db, s.attemptId, q1.id, wrong(q1.id)); // try to change / resend
  assert.equal(dup.duplicate, true);
  assert.equal(dup.isCorrect, true, "stored answer is returned, not the new one");
  assert.equal(db.profile.totalXp, 10, "no double XP on resend");

  const r2 = submitAnswer(db, s.attemptId, q2.id, wrong(q2.id));
  assert.equal(r2.isCorrect, false);
  assert.equal(r2.hearts, 4);
  assert.equal(r2.correctIndex, key(q2.id));
  assert.ok(r2.explanation.length > 0);
});

test("full mission: 5/5 → 50 XP, passed, next mission unlocked, achievements", () => {
  const db = emptyDb();
  const { res } = play(db, "arithmetic-1", () => true);
  assert.equal(res.status, "completed");
  assert.equal(res.correct, 5);
  assert.equal(res.pct, 100);
  assert.equal(res.earnedXp, 50);
  assert.equal(res.passed, true);
  assert.equal(res.unlockedLessonId, "arithmetic-2");
  assert.deepEqual([...res.newAchievements].sort(), ["first_step", "quick_mind"]);
  assert.equal(buildDashboard(db).profile.streak, 1);
});

test("replaying a mission does not create infinite XP (§6.1)", () => {
  const db = emptyDb();
  play(db, "arithmetic-1", () => true);
  const again = play(db, "arithmetic-1", () => true).res;
  assert.equal(again.earnedXp, 0);
  assert.equal(db.profile.totalXp, 50);
  assert.equal(again.newAchievements.length, 0, "achievements are granted once");
});

test("pass threshold 60 %: 3/5 passes, 2/5 does not", () => {
  const a = emptyDb();
  assert.equal(play(a, "arithmetic-1", (i) => i < 3).res.passed, true);
  const b = emptyDb();
  const r = play(b, "arithmetic-1", (i) => i < 2).res;
  assert.equal(r.passed, false);
  assert.equal(r.status, "completed");
  assert.equal(buildDashboard(b).worlds[0].lessons[1].unlocked, false);
});

test("hearts: five mistakes → 0 hearts → mission fails (§6.2)", () => {
  const db = emptyDb();
  const { results, res } = play(db, "arithmetic-1", () => false);
  assert.equal(results.at(-1)!.hearts, 0);
  assert.equal(res.status, "failed");
  assert.equal(res.passed, false);
  assert.throws(() => submitAnswer(db, res.attemptId, "ar1-1", 0) && submitAnswer(db, res.attemptId, "ar2-1", 0));
});

test("world unlock + levels follow mission completion, not XP (§6)", () => {
  const db = emptyDb();
  play(db, "arithmetic-1", () => true);
  const r = play(db, "arithmetic-2", () => true).res;
  assert.equal(r.unlockedWorld, "fractions");
  assert.ok(r.newAchievements.includes("explorer"));
  let d = buildDashboard(db);
  assert.equal(d.profile.level, 2);
  assert.equal(d.worlds[0].progress, 100);
  assert.equal(d.worlds[1].unlocked, true);

  for (const l of LESSONS.slice(2)) play(db, l.id, () => true);
  d = buildDashboard(db);
  assert.equal(d.profile.level, 3);
  assert.equal(d.profile.totalXp, 400);
  assert.equal(d.completedMissions, 8);
  assert.ok(d.achievements.some((a) => a.id === "master"));
  assert.ok(d.achievements.some((a) => a.id === "xp_collector"));
});

test("question order is shuffled per attempt", () => {
  const orders = new Set<string>();
  for (let i = 0; i < 20; i++) orders.add(startAttempt(emptyDb(), "arithmetic-1").questions.map((q) => q.id).join());
  assert.ok(orders.size > 3);
});

test("daily goal and weekly activity count answered questions", () => {
  const db = emptyDb();
  play(db, "arithmetic-1", (i) => i % 2 === 0);
  const d = buildDashboard(db);
  assert.equal(d.todayAnswered, 5);
  assert.equal(d.week.length, 7);
  assert.equal(d.week[6].count, 5);
});
