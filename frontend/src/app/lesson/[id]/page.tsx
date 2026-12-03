"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Heart, Lock, X } from "lucide-react";
import { useGame } from "@/components/providers";
import { Confetti } from "@/components/game/Confetti";
import { AnimatedNumber, Bar, ErrorView, Img, MathText, SignInRequired } from "@/components/ui";
import { GameApiError, type AnswerResult, type StartedAttempt } from "@/lib/api";
import { findLesson, worldOfLesson } from "@/lib/selectors";
import { cn } from "@/lib/cn";

function Hearts({ value, max }: { value: number; max: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-label={`Жүректер: ${value}/${max}`} data-testid="hearts" data-value={value}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className="relative grid size-6 place-items-center">
          <Heart className="absolute size-5 text-mute/25" fill="currentColor" />
          <AnimatePresence>
            {i < value && (
              <motion.span
                key="on"
                className="absolute"
                initial={false}
                exit={{ scale: [1, 1.4, 0], opacity: [1, 1, 0], y: -6 }}
                transition={{ duration: 0.35 }}
              >
                <Heart className="size-5 text-bad" fill="currentColor" />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

function ExitDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && onStay();
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [onStay]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="exit-h">
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-full max-w-sm rounded-modal bg-white p-6 text-center shadow-lift">
        <Img src="/images/mascot/curious.webp" className="mx-auto h-28" />
        <h2 id="exit-h" className="mt-2 text-xl font-extrabold">Миссиядан шығасың ба?</h2>
        <p className="mt-1 text-mute">Бұл әрекеттің нәтижесі сақталмайды. Алынған XP сенде қалады.</p>
        <div className="mt-5 grid gap-2">
          <button className="btn-primary" onClick={onStay} autoFocus>Жалғастыру</button>
          <button className="btn-soft" onClick={onLeave}>Шығу</button>
        </div>
      </motion.div>
    </div>
  );
}

export default function LessonPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { api, session, dashboard, refresh } = useGame();

  const [attempt, setAttempt] = useState<StartedAttempt | null>(null);
  const [loadError, setLoadError] = useState<GameApiError | null>(null);
  const [i, setI] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const [res, setRes] = useState<AnswerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hearts, setHearts] = useState(5);
  const [xp, setXp] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [confetti, setConfetti] = useState(0);
  const [shake, setShake] = useState(0);
  const [exit, setExit] = useState(false);
  const started = useRef<string | null>(null);

  const lesson = dashboard ? findLesson(dashboard, id) : null;
  const world = dashboard ? worldOfLesson(dashboard, id) : null;

  const start = useCallback(async () => {
    if (!api || !id) return;
    setLoadError(null);
    try {
      const a = await api.startAttempt(id);
      setAttempt(a);
      setHearts(a.hearts);
      setI(0); setSel(null); setRes(null); setXp(0); setAnswered(0);
    } catch (e) {
      setLoadError(e instanceof GameApiError ? e : new GameApiError("network", "Миссияны жүктеу мүмкін болмады"));
    }
  }, [api, id]);

  useEffect(() => {
    // One attempt per visit (also guards React strict-mode double effects and route transitions).
    if (!api || !id || session === undefined || session === null || started.current === id) return;
    started.current = id;
    void start();
  }, [api, session, start]);

  const q = attempt?.questions[i];
  const finished = res !== null && res.status !== "in_progress";

  const check = useCallback(async () => {
    if (!api || !attempt || !q || sel === null || res || busy) return;
    setBusy(true);
    setSubmitError(null);
    try {
      // Safe to retry: the server treats repeated submissions as idempotent.
      const r = await api.submitAnswer(attempt.attemptId, q.id, sel);
      setRes(r);
      setHearts(r.hearts);
      setAnswered((n) => n + 1);
      if (!r.duplicate) setXp((v) => v + r.xpAwarded);
      if (r.isCorrect) setConfetti((n) => n + 1);
      else setShake((n) => n + 1);
    } catch (e) {
      setSubmitError(e instanceof GameApiError ? e.message : "Желі қатесі");
    } finally {
      setBusy(false);
    }
  }, [api, attempt, q, sel, res, busy]);

  const next = useCallback(async () => {
    if (!res || !attempt) return;
    if (finished) {
      await refresh();
      router.push(`/results/${attempt.attemptId}`);
      return;
    }
    setI((n) => n + 1);
    setSel(null);
    setRes(null);
  }, [res, attempt, finished, refresh, router]);

  // Keyboard (ТЗ §12): 1–4 choose, Enter check / continue. Focused buttons handle Enter themselves.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (exit || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea")) return;
      const n = Number(e.key);
      if (!res && n >= 1 && n <= 4) setSel(n - 1);
      if (e.key === "Enter" && !t.closest("button, a")) {
        e.preventDefault();
        void (res ? next() : check());
      }
      if (e.key === "Escape") setExit(true);
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [res, next, check, exit]);

  if (session === null) return <div className="p-4 pt-16"><SignInRequired /></div>;
  if (loadError)
    return (
      <div className="p-4 pt-16">
        {loadError.code === "locked" ? (
          <div className="card mx-auto flex max-w-md flex-col items-center p-8 text-center">
            <Img src="/images/mascot/curious.webp" className="h-32" />
            <p className="mt-3 flex items-center gap-2 text-lg font-extrabold"><Lock className="size-5" /> Миссия әлі құлыпта</p>
            <p className="mt-1 text-mute">Алдыңғы миссияны 60%-дан жоғары нәтижемен аяқта.</p>
            <Link href="/worlds" className="btn-primary mt-5">Картаға оралу</Link>
          </div>
        ) : (
          <ErrorView message={loadError.message} onRetry={start} />
        )}
      </div>
    );
  if (!attempt || !q)
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-4 pt-8" aria-busy="true" aria-label="Миссия жүктелуде">
        <div className="h-4 animate-pulse rounded-full bg-primary/10" />
        <div className="h-40 animate-pulse rounded-card bg-primary/10" />
        <div className="h-64 animate-pulse rounded-card bg-primary/10" />
      </div>
    );

  const total = attempt.questions.length;
  const mascot = !res ? "thinking" : res.isCorrect ? "happy" : "curious";

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 pb-72 pt-4 sm:pb-64">
      {/* top bar */}
      <div className="flex items-center gap-3">
        <button onClick={() => setExit(true)} aria-label="Миссиядан шығу" className="rounded-full p-2 text-mute transition hover:bg-primary/10 active:scale-95">
          <X className="size-6" />
        </button>
        <Bar value={(answered / total) * 100} color="bg-ok" label="Миссия барысы" className="h-4" />
        <Hearts value={hearts} max={attempt.maxHearts} />
        <span className="flex items-center gap-1 font-extrabold" title="Осы миссияда алынған XP" data-testid="lesson-xp">
          <Img src="/images/achievements/gem-purple.webp" alt="XP" className="h-6 w-5" />
          <AnimatedNumber value={xp} />
        </span>
      </div>

      <p className="mt-5 text-sm font-extrabold text-mute">
        {world?.title ?? ""}{world ? " · " : ""}{lesson?.title ?? ""} · <span data-testid="q-counter">{i + 1}/{total}</span>
      </p>

      {/* question */}
      <AnimatePresence mode="wait">
        <motion.div
          key={q.id}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          transition={{ duration: 0.25 }}
        >
          <div className="mt-3 flex items-center gap-4">
            <div className="relative shrink-0">
              <AnimatePresence mode="wait">
                <motion.div key={mascot} initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Img src={`/images/mascot/${mascot}.webp`} className="size-24 animate-idle sm:size-32" />
                </motion.div>
              </AnimatePresence>
            </div>
            <h1 className="relative rounded-card bg-white px-5 py-4 text-xl font-extrabold leading-snug shadow-soft sm:text-2xl" data-testid="question" data-qid={q.id}>
              <span className="absolute -left-2 top-1/2 size-4 -translate-y-1/2 rotate-45 bg-white" aria-hidden />
              <MathText text={q.text} big />
            </h1>
          </div>

          <motion.div
            key={shake}
            animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : {}}
            transition={{ duration: 0.35 }}
            className="mt-6 grid gap-3 sm:grid-cols-2"
            role="radiogroup"
            aria-label="Жауап нұсқалары"
          >
            {q.options.map((o, k) => {
              const state = res ? (k === res.correctIndex ? "ok" : k === res.selectedIndex ? "bad" : "dim") : k === sel ? "sel" : "idle";
              return (
                <button
                  key={k}
                  role="radio"
                  aria-checked={k === sel}
                  disabled={!!res || busy}
                  onClick={() => setSel(k)}
                  data-option={k}
                  data-state={state}
                  className={cn(
                    "flex min-h-16 items-center gap-3 rounded-card border-2 border-b-4 bg-white p-4 text-left text-lg font-extrabold transition duration-150 active:scale-[.97] disabled:active:scale-100",
                    state === "idle" && "border-primary/10 hover:border-primary-light/60 hover:bg-primary/5",
                    state === "sel" && "border-primary bg-primary/10",
                    state === "ok" && "border-ok bg-ok-soft",
                    state === "bad" && "border-bad bg-bad-soft",
                    state === "dim" && "border-primary/10 opacity-50",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-btn border-2 text-sm",
                      state === "sel" ? "border-primary text-primary" : state === "ok" ? "border-ok bg-ok text-white" : state === "bad" ? "border-bad bg-bad text-white" : "border-primary/15 text-mute",
                    )}
                  >
                    {k + 1}
                  </span>
                  <MathText text={o} big />
                </button>
              );
            })}
          </motion.div>
        </motion.div>
      </AnimatePresence>

      {/* feedback bar */}
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-20 border-t-2 px-4 pt-4 transition-colors",
          !res ? "border-primary/10 bg-white" : res.isCorrect ? "border-ok bg-ok-soft" : "border-bad bg-bad-soft",
        )}
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
      >
        <Confetti fire={confetti} />
        <div className="mx-auto flex max-w-2xl flex-col gap-3" aria-live="polite">
          {res && (
            <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.25 }} className="flex items-start gap-3" data-testid="feedback" data-correct={res.isCorrect}>
              <Img src={res.isCorrect ? "/images/decorations/card-correct.webp" : "/images/decorations/card-wrong.webp"} className="hidden h-16 shrink-0 rounded-btn sm:block" />
              <div className="min-w-0">
                {res.isCorrect ? (
                  <>
                    <p className="text-xl font-black text-ok-dark">Дұрыс! {res.xpAwarded > 0 && `+${res.xpAwarded} XP`}</p>
                    {res.xpAlreadyEarned && <p className="text-sm font-bold text-ok-dark/80">Бұл сұрақтың XP-і бұрын алынған.</p>}
                  </>
                ) : (
                  <>
                    <p className="text-xl font-black text-bad-dark">Қате · −1 жүрек</p>
                    <p className="font-bold">
                      Дұрыс жауап: <MathText text={q.options[res.correctIndex]} big />
                    </p>
                    <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-[15px]" data-testid="explanation">
                      {res.explanation.map((t, n) => (
                        <li key={n}><MathText text={t} /></li>
                      ))}
                    </ol>
                  </>
                )}
                {res.status === "failed" && <p className="mt-1 font-extrabold text-bad-dark">Жүректер таусылды — миссия тоқтатылды.</p>}
              </div>
            </motion.div>
          )}
          {submitError && (
            <p className="rounded-field bg-bad-soft px-3 py-2 text-sm font-bold text-bad-dark" role="alert">
              {submitError} — қайта басып көр.
            </p>
          )}
          <button
            onClick={res ? next : check}
            disabled={!res && (sel === null || busy)}
            className={cn("btn w-full text-lg text-white shadow-btn", !res ? "bg-primary hover:bg-primary-dark" : res.isCorrect ? "bg-ok hover:bg-ok-dark" : "bg-bad hover:bg-bad-dark")}
            data-testid={res ? "continue" : "check"}
            autoFocus={!!res}
          >
            {busy ? "Тексерілуде…" : res ? (finished ? "Нәтижені көру" : "Жалғастыру") : "Тексеру"}
          </button>
        </div>
      </div>

      {exit && <ExitDialog onStay={() => setExit(false)} onLeave={() => { void refresh(); router.push(world ? `/worlds/${world.slug}` : "/worlds"); }} />}
    </div>
  );
}
