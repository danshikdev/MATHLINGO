"use client";

import { CircleCheck, Lock } from "lucide-react";
import { ACHIEVEMENTS } from "@/content/curriculum";
import { DashboardGate } from "@/components/ui/Gate";
import { Img, PageTitle } from "@/components/ui";
import { cn } from "@/lib/cn";

const dateFmt = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
};

export default function AchievementsPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle sub="Миссияларды орында — марапаттар өзі келеді.">Жетістіктер</PageTitle>
      <DashboardGate>
        {(d) => (
          <>
            <p className="mb-4 font-extrabold text-mute">{d.achievements.length} / {ACHIEVEMENTS.length} ашылды</p>
            <ul className="grid gap-4 sm:grid-cols-2">
              {ACHIEVEMENTS.map((a) => {
                const got = d.achievements.find((x) => x.id === a.id);
                return (
                  <li key={a.id} className={cn("card flex items-center gap-4 p-4", !got && "bg-white/70")} data-testid={`ach-${a.id}`} data-unlocked={!!got}>
                    <Img src={a.icon} alt="" className={cn("h-20 w-20 shrink-0", !got && "opacity-35 grayscale")} />
                    <div>
                      <h2 className="font-extrabold">{a.title}</h2>
                      <p className="text-sm text-mute">{a.description}</p>
                      <p className={cn("mt-1 inline-flex items-center gap-1 text-xs font-extrabold", got ? "text-ok-dark" : "text-mute")}>
                        {got ? <CircleCheck className="size-3.5" /> : <Lock className="size-3.5" />}
                        {got ? `Ашылды · ${dateFmt(got.unlockedAt)}` : "Құлыпта"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </DashboardGate>
    </div>
  );
}
