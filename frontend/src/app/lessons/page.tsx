"use client";

import Link from "next/link";
import { DashboardGate } from "@/components/ui/Gate";
import { Img, PageTitle } from "@/components/ui";
import { LessonCard } from "@/components/game/LessonCard";
import { WorldStatusLabel } from "@/components/game/WorldCard";

export default function LessonsPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle sub="Барлық миссиялар әлемдер бойынша. Ашылу реті: әр миссия алдыңғысынан кейін.">Сабақтар</PageTitle>
      <DashboardGate>
        {(d) => (
          <div className="space-y-8">
            {d.worlds.map((w) => {
              let n = 0;
              return (
                <section key={w.slug} aria-labelledby={`h-${w.slug}`}>
                  <Link href={`/worlds/${w.slug}`} className="mb-3 flex items-center gap-3">
                    <Img src={w.image} alt="" className={w.unlocked ? "h-14 w-14" : "h-14 w-14 opacity-50 grayscale"} />
                    <div>
                      <h2 id={`h-${w.slug}`} className="text-lg font-extrabold hover:underline">{w.title}</h2>
                      <WorldStatusLabel w={w} />
                    </div>
                  </Link>
                  <div className="space-y-3">
                    {w.lessons.map((l) => (
                      <LessonCard key={l.id} l={l} n={++n} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </DashboardGate>
    </div>
  );
}
