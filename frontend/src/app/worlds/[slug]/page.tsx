"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { DashboardGate } from "@/components/ui/Gate";
import { Bar, ErrorView, Img } from "@/components/ui";
import { LessonCard } from "@/components/game/LessonCard";
import { WorldStatusLabel } from "@/components/game/WorldCard";
import { findWorld } from "@/lib/selectors";

export default function WorldPage() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/worlds" className="mb-4 inline-flex items-center gap-1 text-sm font-extrabold text-primary hover:underline">
        <ArrowLeft className="size-4" /> Әлемдер картасы
      </Link>
      <DashboardGate>
        {(d) => {
          const w = findWorld(d, slug);
          if (!w) return <ErrorView message="Мұндай әлем жоқ." />;
          const prev = d.worlds.find((x) => x.order === w.order - 1);
          return (
            <div className="space-y-6">
              <section className="card relative flex flex-col items-center gap-4 overflow-hidden p-6 sm:flex-row">
                <Img src={w.image} alt={w.title} className={w.unlocked ? "h-48 animate-idle" : "h-48 opacity-60 grayscale"} />
                <div className="w-full flex-1">
                  <WorldStatusLabel w={w} />
                  <h1 className="text-3xl font-black">{w.title}</h1>
                  <p className="mt-1 text-mute">{w.description}</p>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {w.topics.map((t) => (
                      <li key={t} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{t}</li>
                    ))}
                  </ul>
                  <div className="mt-4 flex items-center gap-2">
                    <Bar value={w.progress} color="bg-ok" label="Әлем прогресі" />
                    <span className="font-extrabold">{w.progress}%</span>
                  </div>
                </div>
              </section>

              {!w.unlocked && prev && (
                <p className="card flex items-center gap-2 p-4 font-bold text-mute">
                  <Lock className="size-4" /> Бұл әлем «{prev.title}» аяқталғанда ашылады.
                </p>
              )}

              <section>
                <h2 className="mb-3 text-xl font-extrabold">Миссиялар</h2>
                <div className="space-y-3">
                  {w.lessons.map((l, i) => (
                    <LessonCard key={l.id} l={l} n={i + 1} />
                  ))}
                </div>
              </section>
            </div>
          );
        }}
      </DashboardGate>
    </div>
  );
}
