"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Settings } from "lucide-react";
import { useGame } from "@/components/providers";
import { DashboardGate } from "@/components/ui/Gate";
import { AnimatedNumber, Bar, Img, PageTitle } from "@/components/ui";
import { WorldStatusLabel } from "@/components/game/WorldCard";
import { LEVELS } from "@/lib/rules";

export default function ProfilePage() {
  const { api, mode, refresh } = useGame();
  const router = useRouter();
  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle>Профиль</PageTitle>
      <DashboardGate>
        {(d) => {
          const p = d.profile;
          const level = LEVELS[p.level - 1];
          return (
            <div className="space-y-6">
              <section className="card flex flex-col items-center gap-5 p-6 sm:flex-row">
                <span className="grid size-32 shrink-0 place-items-center rounded-full bg-primary-light/20">
                  <Img src="/images/mascot/main.webp" className="size-28" />
                </span>
                <div className="flex-1 text-center sm:text-left">
                  <h2 className="text-2xl font-black">{p.username || "Аты жоқ зерттеуші"}</h2>
                  <p className="text-mute">
                    {p.grade ? `${p.grade}-сынып` : "Сынып көрсетілмеген"}
                    {p.email ? ` · ${p.email}` : ""}
                    {mode === "demo" ? " · демо-профиль" : ""}
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                    <Link href="/settings" className="btn-soft py-2 text-sm"><Settings className="size-4" /> Баптаулар</Link>
                    {mode === "server" && (
                      <button
                        className="btn-soft py-2 text-sm"
                        onClick={async () => { await api?.signOut(); await refresh(); router.push("/login"); }}
                      >
                        <LogOut className="size-4" /> Шығу
                      </button>
                    )}
                  </div>
                </div>
              </section>

              <section className="grid gap-4 sm:grid-cols-3">
                <div className="card p-5">
                  <p className="text-sm text-mute">Жалпы XP</p>
                  <p className="text-3xl font-black text-primary"><AnimatedNumber value={p.totalXp} /></p>
                </div>
                <div className="card p-5">
                  <p className="text-sm text-mute">Streak</p>
                  <p className="text-3xl font-black">{p.streak} <span className="text-base text-mute">күн</span></p>
                </div>
                <div className="card p-5">
                  <p className="text-sm text-mute">Миссиялар</p>
                  <p className="text-3xl font-black">{d.completedMissions}<span className="text-base text-mute">/{d.totalMissions}</span></p>
                </div>
              </section>

              {/* ТЗ §6: three levels, progression by missions */}
              <section className="card p-5">
                <h2 className="font-extrabold">Деңгей: {level.title}</h2>
                <ol className="mt-4 grid gap-3 sm:grid-cols-3">
                  {LEVELS.map((l) => (
                    <li
                      key={l.level}
                      className={l.level <= p.level ? "rounded-card border-2 border-primary bg-primary/5 p-4" : "rounded-card border-2 border-dashed border-primary/15 p-4"}
                    >
                      <p className="text-xs font-extrabold text-mute">{l.level}-деңгей</p>
                      <p className="font-extrabold">{l.title}</p>
                      <p className="text-xs text-mute">{l.level <= p.level ? "Жеткен" : l.level === 2 ? "Арифметика аралын аяқта" : "Барлық төрт әлемді аяқта"}</p>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="card p-5">
                <h2 className="mb-3 font-extrabold">Әлемдер бойынша прогресс</h2>
                <ul className="space-y-3">
                  {d.worlds.map((w) => (
                    <li key={w.slug} className="flex items-center gap-3">
                      <Img src={w.image} alt="" className={w.unlocked ? "size-12" : "size-12 opacity-50 grayscale"} />
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold">{w.title}</span>
                          <WorldStatusLabel w={w} />
                        </div>
                        <Bar value={w.progress} color="bg-ok" label={w.title} className="mt-1" />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          );
        }}
      </DashboardGate>
    </div>
  );
}
