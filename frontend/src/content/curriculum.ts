/**
 * MATHLINGO curriculum.
 *
 * The source of truth is backend/app/content/curriculum.json (the server owns the answers).
 * src/content/curriculum.json is a copy for the UI and the offline demo mode —
 * refresh it with `python scripts/sync_content.py` after editing content.
 * Inline LaTeX goes between `$...$` (rendered with KaTeX).
 */
import data from "./curriculum.json";

export interface WorldDef {
  slug: "arithmetic" | "fractions" | "equations" | "geometry";
  order: number;
  title: string;
  description: string;
  image: string;
  topics: string[];
}

export interface LessonDef {
  id: string;
  world: WorldDef["slug"];
  order: number;
  title: string;
  description: string;
  difficulty: 1 | 2 | 3;
}

export interface QuestionDef {
  id: string;
  lesson: string;
  text: string;
  options: [string, string, string, string];
  correct: 0 | 1 | 2 | 3;
  explanation: string[];
}

export type AchievementId = "first_step" | "quick_mind" | "explorer" | "xp_collector" | "master";

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  icon: string;
  condition: "lessons_completed" | "worlds_completed" | "total_xp" | "correct_streak";
  value: number;
}

export const WORLDS = data.worlds as WorldDef[];
export const LESSONS = data.lessons as LessonDef[];
export const QUESTIONS = data.questions as QuestionDef[];
export const ACHIEVEMENTS = data.achievements as AchievementDef[];
