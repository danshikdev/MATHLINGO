import type { Dashboard, LessonStatus, WorldStatus } from "./api/types";

export const allLessons = (d: Dashboard): LessonStatus[] => d.worlds.flatMap((w) => w.lessons);

/** First unlocked mission that is not completed yet. */
export const nextLesson = (d: Dashboard) => allLessons(d).find((l) => l.unlocked && !l.completed) ?? null;

export const findLesson = (d: Dashboard, id: string) => allLessons(d).find((l) => l.id === id) ?? null;

export const findWorld = (d: Dashboard, slug: string): WorldStatus | null => d.worlds.find((w) => w.slug === slug) ?? null;

export const worldOfLesson = (d: Dashboard, lessonId: string) => d.worlds.find((w) => w.lessons.some((l) => l.id === lessonId)) ?? null;

export const isNewPlayer = (d: Dashboard) => d.profile.totalXp === 0 && !d.lastAttempt;
