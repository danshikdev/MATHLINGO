"use client";

import Link from "next/link";
import { ArrowRight, Play, Target } from "lucide-react";
import { ACHIEVEMENTS } from "@/content/curriculum";
import { useGame } from "@/components/providers";
import { WorldCard } from "@/components/game/WorldCard";
import { DashboardGate } from "@/components/ui/Gate";
import { AnimatedNumber, Bar, Img } from "@/components/ui";
import { findLesson, isNewPlayer, nextLesson } from "@/lib/selectors";
import { levelTitle } from "@/lib/rules";
import type { Dashboard } from "@/lib/api";

const DAY = ["Жс", "Дс", "Сс", "Ср", "Бс", "Жм", "Сн"];

function Hero({ d }: { d: Dashboard }) {
  const fresh = isNewPlayer(d);
  const next = nextLesson(d);
  const last = d.lastAttempt;
  const lastLesson = last ? findLesson(d, last.lessonId) : null;
  const name = d.profile.username.trim() || "Зерттеуші";
  return (
    <section className="relative overflow-hidden rounded-card bg-primary text-white shadow-soft">
      <Img src="/images/decorations/cloud-small.webp" className="pointer-events-none absolute bottom-3 right-[42%] w-28 opacity-20" />
      <div className="relative flex flex-col items-center gap-2 p-6 sm:flex-row sm:p-8">
        <div className="order-2 flex-1 text-center sm:order-1 sm:text-left">
          <p className="text-sm font-extrabold uppercase tracking-wide text-white/70">{levelTitle(d.profile.level)}</p>
          <h1 className="mt-1 text-3xl font-black leading-tight sm:text-4xl">Сәлем, {name}!</h1>
          <p className="mt-2 text-lg text-white/90">Бүгін де жаңа білім ашуға дайынсың ба?</p>
          <Link href={next ? `/lesson/${next.id}` : "/worlds"} className="btn-white mt-5 text-lg" data-testid="hero-cta">
            <Play className="size-5" fill="currentColor" />
            {fresh ? "Ойынды бастау" : next ? "Оқуды жалғастыру" : "Әлемдер картасы"}
          </Link>
          {next && !fresh && <p className="mt-2 text-sm text-white/80">Келесі миссия: {next.title}</p>}
          {last && lastLesson && (
            <p className="mt-3 inline-flex flex-wrap items-center gap-x-2 rounded-btn bg-white/12 px-3 py-1.5 text-sm">
              <span className="text-white/75">Соңғы миссия:</span>
              <b>{lastLesson.title}</b>
              <span className="text-white/75">·</span>
              <b>{last.pct}%</b>
              <span className="text-white/75">· {last.passed ? "өтті" : last.status === "failed" ? "жүрек таусылды" : "қайталау керек"}</span>
            </p>
          )}
        </div>
        <Img src="/images/mascot/main.webp" alt="MATHLINGO үкісі картамен" className="order-1 h-40 animate-idle sm:order-2 sm:h-52" />
      </div>
    </section>
  );
}

function ProgressPanel({ d }: { d: Dashboard }) {
  const max = Math.max(5, ...d.week.map((x) => x.count));
  const items: Array<[string, React.ReactNode]> = [
    ["Жалпы XP", <AnimatedNumber key="xp" value={d.profile.totalXp} />],
    ["Миссиялар", `${d.completedMissions}/${d.totalMissions}`],
    ["Деңгей", levelTitle(d.profile.level)],
    ["Жетістіктер", `${d.achievements.length}/${ACHIEVEMENTS.length}`],
  ];
  return (
    <section className="card p-5" aria-labelledby="progress-h">
      <h2 id="progress-h" className="mb-3 font-extrabold">Прогресс</h2>
      <dl className="grid grid-cols-2 gap-2.5 text-sm">
        {items.map(([k, v]) => (
          <div key={k} className="rounded-field bg-bg p-3">
            <dt className="text-mute">{k}</dt>
            <dd className="font-extrabold">{v}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-4 text-sm font-extrabold text-mute">Апталық белсенділік</h3>
      <div className="mt-2 flex h-24 items-end gap-2" role="img" aria-label={`Соңғы 7 күндегі жауаптар: ${d.week.map((x) => x.count).join(", ")}`}>
        {d.week.map((x, i) => {
          const day = new Date(`${x.date}T12:00:00`).getDay();
          const today = i === d.week.length - 1;
          return (
            <div key={x.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] font-bold text-mute">{x.count || ""}</span>
              <div
                className={today ? "w-full rounded-t-md bg-primary" : "w-full rounded-t-md bg-primary-light/60"}
                style={{ height: `${Math.max(6, (x.count / max) * 70)}%` }}
              />
              <span className={today ? "text-[10px] font-extrabold text-primary" : "text-[10px] text-mute"}>{DAY[day]}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function DailyMission({ d }: { d: Dashboard }) {
  const done = Math.min(d.dailyGoal, d.todayAnswered);
  const ok = done >= d.dailyGoal;
  return (
    <section className="card flex items-center gap-4 p-5">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-warn/25 text-[#a26f00]">
        <Target className="size-6" />
      </span>
      <div className="flex-1">
        <h2 className="font-extrabold">Күнделікті миссия</h2>
        <p className="text-sm text-mute">{ok ? "Бүгінгі мақсат орындалды!" : `Бүгін ${d.dailyGoal} тапсырма орында`}</p>
        <div className="mt-2 flex items-center gap-2">
          <Bar value={(done / d.dailyGoal) * 100} color={ok ? "bg-ok" : "bg-warn"} label="Күнделікті мақсат" />
          <span className="text-sm font-extrabold tabular-nums">{done}/{d.dailyGoal}</span>
        </div>
      </div>
    </section>
  );
}

function AchievementsPreview({ d }: { d: Dashboard }) {
  const unlocked = [...d.achievements].sort((a, b) => (a.unlockedAt < b.unlockedAt ? 1 : -1)).map((a) => a.id);
  // last three unlocked; if fewer, fill with the next locked ones
  const ids = [...unlocked.slice(0, 3), ...ACHIEVEMENTS.map((a) => a.id).filter((id) => !unlocked.includes(id))].slice(0, 3);
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-extrabold">Жетістіктер</h2>
        <Link href="/achievements" className="text-sm font-extrabold text-primary hover:underline">Барлығы</Link>
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {ids.map((id) => {
          const a = ACHIEVEMENTS.find((x) => x.id === id)!;
          const on = unlocked.includes(id);
          return (
            <li key={id} className="text-center">
              <Img src={a.icon} alt="" className={on ? "mx-auto h-14" : "mx-auto h-14 opacity-35 grayscale"} />
              <p className="mt-1 text-[11px] font-extrabold leading-tight">{a.title}</p>
              {!on && <p className="text-[10px] text-mute">Құлыпта</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function HomePage() {
  const { mode } = useGame();
  return (
    <DashboardGate>
      {(d) => (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-6">
            <Hero d={d} />
            <section>
              <div className="mb-3 flex items-end justify-between">
                <h2 className="text-xl font-extrabold">Математикалық әлемдер</h2>
                <Link href="/worlds" className="inline-flex items-center gap-1 text-sm font-extrabold text-primary hover:underline">
                  Карта <ArrowRight className="size-4" />
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {d.worlds.map((w, i) => (
                  <WorldCard key={w.slug} w={w} index={i} prevTitle={d.worlds[i - 1]?.title} />
                ))}
              </div>
            </section>
            {mode === "demo" && (
              <p className="rounded-card border-2 border-dashed border-warn/60 bg-warn/10 px-4 py-3 text-sm text-ink/80">
                <b>Демо-режим:</b> прогресс тек осы браузерде сақталады. Нақты аккаунттар мен серверде тексеру үшін жобаны start скриптімен іске қосыңыз.
              </p>
            )}
          </div>
          <aside className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
            <ProgressPanel d={d} />
            <div className="grid content-start gap-4">
              <DailyMission d={d} />
              <AchievementsPreview d={d} />
            </div>
          </aside>
        </div>
      )}
    </DashboardGate>
  );
}

