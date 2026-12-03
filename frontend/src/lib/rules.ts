/**
 * Game rules (ТЗ §5.3, §6). Mirrored 1:1 in backend/app/game.py (the server is authoritative) —
 * change both together.
 */
export const RULES = {
  /** §6.1 Правильный ответ: +10 XP (only the first time a question is solved). */
  XP_PER_CORRECT: 10,
  /** §6.2 Начальное количество сердец (per mission in the MVP). */
  START_HEARTS: 5,
  /** §5.3 Одна миссия — пять вопросов. */
  QUESTIONS_PER_MISSION: 5,
  /** A mission counts as completed (and unlocks the next one) at ≥ 60 %. */
  PASS_PCT: 60,
  /** §4.7 «Бүгін 3 тапсырма орында». */
  DAILY_GOAL: 3,
} as const;

export const LEVELS = [
  { level: 1, title: "Зерттеуші", hint: "Арифметика аралын аяқта" },
  { level: 2, title: "Білім іздеуші", hint: "Барлық әлемдерді аяқта" },
  { level: 3, title: "Математика шебері", hint: "Ең жоғары деңгей" },
] as const;

export const levelTitle = (level: number) => LEVELS[Math.max(0, Math.min(2, level - 1))].title;

/** Local calendar date key, YYYY-MM-DD. */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
