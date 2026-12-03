"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Lock, Play } from "lucide-react";
import { DashboardGate } from "@/components/ui/Gate";
import { Bar, Img, PageTitle } from "@/components/ui";
import { WorldStatusLabel } from "@/components/game/WorldCard";
import type { Dashboard } from "@/lib/api";
import { cn } from "@/lib/cn";

// island positions (% of map) — desktop: left→right zig-zag, mobile: top→bottom
const POS = {
  wide: [[13, 64], [37, 34], [62, 66], [86, 35]],
  tall: [[30, 12], [70, 36], [30, 61], [70, 86]],
};

function useWide() {
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = matchMedia("(min-width: 768px)");
    const f = () => setWide(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return wide;
}

function WorldMap({ d }: { d: Dashboard }) {
  const wide = useWide();
  const [sel, setSel] = useState(() => Math.max(0, d.worlds.findIndex((w) => w.unlocked && !w.completed)));
  const P = wide ? POS.wide : POS.tall;
  const w = d.worlds[sel];
  const next = w.lessons.find((l) => l.unlocked && !l.completed);
  const path = (a: number[], b: number[]) =>
    wide
      ? `M${a[0]} ${a[1]} C${(a[0] + b[0]) / 2} ${a[1]}, ${(a[0] + b[0]) / 2} ${b[1]}, ${b[0]} ${b[1]}`
      : `M${a[0]} ${a[1]} C${a[0]} ${(a[1] + b[1]) / 2}, ${b[0]} ${(a[1] + b[1]) / 2}, ${b[0]} ${b[1]}`;

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "relative overflow-hidden rounded-modal shadow-soft",
          "h-[640px] bg-gradient-to-b from-[#8fd0ff] via-[#bfe6ff] to-[#e9f6ff] md:aspect-[16/9] md:h-auto",
        )}
      >
        <Img src="/images/backgrounds/world-map.webp" alt="" className="absolute inset-0 hidden h-full w-full object-cover md:block" />
        <Img src="/images/decorations/cloud-large.webp" alt="" className="absolute -left-8 top-[40%] w-40 opacity-80 md:hidden" />
        <Img src="/images/decorations/cloud-small.webp" alt="" className="absolute -right-6 top-[18%] w-32 opacity-80 md:hidden" />
        <Img src="/images/decorations/cloud-large.webp" alt="" className="absolute -right-10 bottom-[2%] w-44 opacity-80 md:hidden" />
        {wide !== null && (
          <>
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              {P.slice(1).map((p, i) => (
                <path
                  key={i}
                  d={path(P[i], p)}
                  fill="none"
                  stroke={d.worlds[i].completed ? "#FFC857" : "#FFFFFF"}
                  strokeWidth={6}
                  strokeLinecap="round"
                  strokeDasharray="0.1 14"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
            <Img src="/images/decorations/signpost.webp" alt="" className="absolute bottom-[2%] right-[1%] h-16 md:h-24" />
            {d.worlds.map((x, i) => {
              const on = i === sel;
              return (
                <button
                  key={x.slug}
                  onClick={() => setSel(i)}
                  aria-label={`${x.title}${x.unlocked ? "" : " (құлыпта)"}`}
                  aria-pressed={on}
                  className="absolute flex w-[40%] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-card md:w-[21%]"
                  style={{ left: `${P[i][0]}%`, top: `${P[i][1]}%` }}
                  data-testid={`map-${x.slug}`}
                >
                  <motion.div
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1, y: [0, -6, 0] }}
                    transition={{ scale: { type: "spring", stiffness: 220, damping: 16, delay: i * 0.08 }, opacity: { delay: i * 0.08 }, y: { duration: 4 + i * 0.5, repeat: Infinity, ease: "easeInOut" } }}
                    whileTap={{ scale: 0.97 }}
                    className="relative"
                  >
                    <Img src={x.image} alt="" className={cn("w-full transition duration-300", !x.unlocked ? "opacity-60 grayscale" : on ? "scale-105 drop-shadow-xl" : "")} />
                    {!x.unlocked && (
                      <span className="absolute inset-0 grid place-items-center">
                        <span className="rounded-full bg-ink/70 p-3 text-white"><Lock className="size-6" /></span>
                      </span>
                    )}
                    {x.completed && <Img src="/images/achievements/medal-gold.webp" alt="Аяқталды" className="absolute -right-1 top-2 h-10" />}
                  </motion.div>
                  <span className={cn("-mt-3 rounded-full px-3 py-1 text-xs font-extrabold shadow-soft md:text-sm", on ? "bg-primary text-white" : "bg-white text-ink")}>
                    {x.title}
                  </span>
                </button>
              );
            })}
          </>
        )}
      </div>

      <AnimatePresence mode="wait">
        <motion.section
          key={w.slug}
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="card flex flex-col items-center gap-4 p-5 sm:flex-row"
        >
          <Img src={w.unlocked ? "/images/mascot/main.webp" : "/images/mascot/curious.webp"} className="h-28 animate-idle" />
          <div className="w-full flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold">{w.title}</h2>
              <WorldStatusLabel w={w} />
            </div>
            <p className="text-sm text-mute">{w.description}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {w.topics.map((t) => (
                <li key={t} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{t}</li>
              ))}
            </ul>
            <div className="mt-3 flex items-center gap-2">
              <Bar value={w.progress} color="bg-ok" label={`${w.title} прогресі`} />
              <span className="text-sm font-extrabold">{w.progress}%</span>
            </div>
          </div>
          {w.unlocked ? (
            <div className="flex w-full flex-col gap-2 sm:w-auto">
              {next && (
                <Link href={`/lesson/${next.id}`} className="btn-primary">
                  <Play className="size-4" fill="currentColor" /> Бастау
                </Link>
              )}
              <Link href={`/worlds/${w.slug}`} className="btn-soft">
                Миссиялар <ArrowRight className="size-4" />
              </Link>
            </div>
          ) : (
            <p className="max-w-[220px] text-sm font-bold text-mute">
              <Lock className="mr-1 inline size-3.5" />
              Алдымен «{d.worlds[sel - 1]?.title}» әлемін аяқта.
            </p>
          )}
        </motion.section>
      </AnimatePresence>
    </div>
  );
}

export default function WorldsPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageTitle sub="Әр әлемде екі миссия. Миссияны 60%-дан жоғары аяқтасаң, келесісі ашылады.">Әлемдер картасы</PageTitle>
      <DashboardGate>{(d) => <WorldMap d={d} />}</DashboardGate>
    </div>
  );
}
