"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Map as MapIcon, RotateCcw, Sparkles } from "lucide-react";
import { ACHIEVEMENTS } from "@/content/curriculum";
import { useGame } from "@/components/providers";
import { ErrorView, Img, LoadingView, MathText, SignInRequired } from "@/components/ui";
import { GameApiError, type AttemptResult } from "@/lib/api";
import { findLesson, findWorld, worldOfLesson } from "@/lib/selectors";
import { RULES } from "@/lib/rules";
import { cn } from "@/lib/cn";

function AchievementPopup({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const list = ACHIEVEMENTS.filter((a) => ids.includes(a.id));
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="ach-h" onClick={onClose}>
      <motion.div
        initial={{ scale: 0.6, opacity: 0, rotate: -4 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 16 }}
        className="w-full max-w-sm rounded-modal bg-white p-6 text-center shadow-lift"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="flex items-center justify-center gap-1 text-sm font-extrabold uppercase tracking-wide text-primary">
          <Sparkles className="size-4" /> Жаңа жетістік!
        </p>
        <ul className="mt-3 space-y-3">
          {list.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-card bg-bg p-3 text-left">
              <Img src={a.icon} className="h-16 w-14" />
              <div>
                <h2 id="ach-h" className="font-extrabold">{a.title}</h2>
                <p className="text-sm text-mute">{a.description}</p>
              </div>
            </li>
          ))}
        </ul>
        <button className="btn-primary mt-5 w-full" onClick={onClose} autoFocus>Керемет!</button>
      </motion.div>
    </div>
  );
}

export default function ResultsPage() {
  const { id } = useParams<{ id: string }>();
  const { api, session, dashboard } = useGame();
  const [r, setR] = useState<AttemptResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [popup, setPopup] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!api) return;
    setErr(null);
    try {
      const res = await api.getAttemptResult(id);
      setR(res);
      if (res.newAchievements.length) setPopup(true);
    } catch (e) {
      setErr(e instanceof GameApiError ? e.message : "Нәтижені жүктеу мүмкін болмады");
    }
  }, [api, id]);

  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  if (session === null) return <SignInRequired />;
  if (err) return <ErrorView message={err} onRetry={load} />;
  if (!r) return <LoadingView />;

  const lesson = dashboard ? findLesson(dashboard, r.lessonId) : null;
  const world = dashboard ? worldOfLesson(dashboard, r.lessonId) : null;
  const unlockedLesson = dashboard && r.unlockedLessonId ? findLesson(dashboard, r.unlockedLessonId) : null;
  const unlockedWorld = dashboard && r.unlockedWorld ? findWorld(dashboard, r.unlockedWorld) : null;
  const title = r.status === "failed" ? "Жүректер таусылды" : r.passed ? "Миссия аяқталды!" : "Тағы бір рет көр!";

  const stats: Array<[string, string, string]> = [
    ["Дұрыс жауап", String(r.correct), "text-ok-dark"],
    ["Қате", String(r.wrong), "text-bad-dark"],
    ["Алынған XP", `+${r.earnedXp}`, "text-primary"],
    ["Нәтиже", `${r.pct}%`, "text-ink"],
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <motion.section
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="rounded-modal bg-white p-6 text-center shadow-soft sm:p-8"
        data-testid="result"
      >
        <Img src={`/images/mascot/${r.passed ? "celebrating" : "curious"}.webp`} className="mx-auto h-40 animate-idle" />
        <h1 className="mt-2 text-3xl font-black">{title}</h1>
        <p className="text-mute">{world?.title}{world && lesson ? " · " : ""}{lesson?.title}</p>

        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map(([k, v, c]) => (
            <div key={k} className="rounded-field bg-bg p-3">
              <dt className="text-sm text-mute">{k}</dt>
              <dd className={cn("text-2xl font-black tabular-nums", c)} data-testid={`stat-${k}`}>{v}</dd>
            </div>
          ))}
        </dl>

        {!r.passed && r.status !== "failed" && (
          <p className="mt-4 text-sm font-bold text-mute">Келесі миссияны ашу үшін кемінде {RULES.PASS_PCT}% жина.</p>
        )}
        {r.earnedXp === 0 && r.correct > 0 && (
          <p className="mt-2 text-sm text-mute">XP әр сұрақ үшін бір рет қана беріледі — бұл сұрақтарды бұрын шешкенсің.</p>
        )}

        {(r.passed || unlockedLesson || unlockedWorld || r.newAchievements.length > 0) && (
          <div className="mt-5 rounded-card bg-bg p-4">
            <h2 className="font-extrabold">Марапаттар</h2>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
              {r.passed && <Img src="/images/decorations/card-trophy.webp" alt="Миссия кубогы" className="h-20 rounded-card" />}
              {ACHIEVEMENTS.filter((a) => r.newAchievements.includes(a.id)).map((a) => (
                <div key={a.id} className="w-24 text-center">
                  <Img src={a.icon} alt="" className="mx-auto h-14" />
                  <p className="text-xs font-extrabold">{a.title}</p>
                </div>
              ))}
            </div>
            {unlockedWorld && (
              <motion.p initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.3, type: "spring" }} className="mt-3 font-extrabold text-ok-dark">
                Жаңа әлем ашылды: «{unlockedWorld.title}»!
              </motion.p>
            )}
            {!unlockedWorld && unlockedLesson && <p className="mt-3 font-extrabold text-ok-dark">Жаңа миссия ашылды: «{unlockedLesson.title}»</p>}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          {unlockedLesson ? (
            <Link href={`/lesson/${unlockedLesson.id}`} className="btn-primary">Келесі миссия</Link>
          ) : null}
          <Link href={`/lesson/${r.lessonId}`} className={unlockedLesson ? "btn-soft" : "btn-primary"} data-testid="retry">
            <RotateCcw className="size-4" /> Қайта өту
          </Link>
          <Link href={unlockedWorld ? `/worlds/${unlockedWorld.slug}` : "/worlds"} className="btn-soft">
            <MapIcon className="size-4" /> Картаға оралу
          </Link>
        </div>
      </motion.section>

      <section>
        <h2 className="mb-3 text-xl font-extrabold">Жауаптарды талдау</h2>
        <ol className="space-y-2">
          {r.review.map((it, n) => (
            <li key={it.questionId} className={cn("card overflow-hidden border-l-4", it.isCorrect === null ? "border-l-mute/30" : it.isCorrect ? "border-l-ok" : "border-l-bad")}>
              <button
                className="flex w-full items-center gap-3 p-4 text-left"
                onClick={() => setOpen(open === it.questionId ? null : it.questionId)}
                aria-expanded={open === it.questionId}
              >
                <span className="text-sm font-extrabold text-mute">{n + 1}.</span>
                <MathText text={it.text} className="flex-1 font-extrabold" />
                <span className={cn("text-sm font-extrabold", it.isCorrect === null ? "text-mute" : it.isCorrect ? "text-ok-dark" : "text-bad-dark")}>
                  {it.isCorrect === null ? "Жауап берілмеді" : it.isCorrect ? "Дұрыс" : "Қате"}
                </span>
                <ChevronDown className={cn("size-4 text-mute transition", open === it.questionId && "rotate-180")} />
              </button>
              <AnimatePresence initial={false}>
                {open === it.questionId && it.correctIndex !== null && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="px-4 pb-4 text-sm">
                    <p>Сенің жауабың: <b><MathText text={it.options[it.selectedIndex!]} /></b></p>
                    {!it.isCorrect && <p>Дұрыс жауап: <b className="text-ok-dark"><MathText text={it.options[it.correctIndex]} /></b></p>}
                    <ol className="mt-2 list-decimal space-y-0.5 rounded-field bg-bg py-2 pl-8 pr-3">
                      {it.explanation.map((t, k) => <li key={k}><MathText text={t} /></li>)}
                    </ol>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          ))}
        </ol>
      </section>

      {popup && <AchievementPopup ids={r.newAchievements} onClose={() => setPopup(false)} />}
    </div>
  );
}
