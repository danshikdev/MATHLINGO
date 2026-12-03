"use client";

import Link from "next/link";
import { CircleCheck, Lock, Play, RotateCcw } from "lucide-react";
import type { LessonStatus } from "@/lib/api";
import { RULES } from "@/lib/rules";
import { cn } from "@/lib/cn";

const DIFF = ["", "Жеңіл", "Орташа", "Қиын"];

/** ТЗ §5.1: mission with brief info and a «Бастау» button. */
export function LessonCard({ l, n }: { l: LessonStatus; n: number }) {
  return (
    <article
      className={cn("card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4", !l.unlocked && "bg-white/70")}
      data-testid={`lesson-${l.id}`}
    >
      <span
        className={cn(
          "grid size-12 shrink-0 place-items-center rounded-full text-lg font-black",
          l.completed ? "bg-ok text-white" : l.unlocked ? "bg-primary text-white" : "bg-mute/15 text-mute",
        )}
        aria-hidden
      >
        {l.completed ? <CircleCheck className="size-6" /> : l.unlocked ? n : <Lock className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-extrabold">{l.title}</h3>
        <p className="text-sm text-mute">{l.description}</p>
        <p className="mt-1 flex flex-wrap gap-x-3 text-xs font-bold text-mute">
          <span>{RULES.QUESTIONS_PER_MISSION} сұрақ</span>
          <span>{DIFF[l.difficulty]}</span>
          <span>+{RULES.XP_PER_CORRECT} XP / дұрыс жауап</span>
          {l.bestPct !== null && <span className={l.completed ? "text-ok-dark" : "text-bad-dark"}>Үздік: {l.bestPct}%</span>}
        </p>
      </div>
      {l.unlocked ? (
        <Link href={`/lesson/${l.id}`} className={l.completed ? "btn-soft" : "btn-primary"}>
          {l.completed ? <RotateCcw className="size-4" /> : <Play className="size-4" fill="currentColor" />}
          {l.completed ? "Қайта өту" : "Бастау"}
        </Link>
      ) : (
        <p className="text-sm font-bold text-mute sm:max-w-44">Алдыңғы миссияны {RULES.PASS_PCT}%-дан жоғары аяқта</p>
      )}
    </article>
  );
}
