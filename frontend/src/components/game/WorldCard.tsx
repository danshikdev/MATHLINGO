"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { CircleCheck, Lock } from "lucide-react";
import { Bar, Img } from "@/components/ui";
import type { WorldStatus } from "@/lib/api";
import { cn } from "@/lib/cn";

export function WorldStatusLabel({ w }: { w: WorldStatus }) {
  if (!w.unlocked)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-mute">
        <Lock className="size-3.5" /> Құлыпта
      </span>
    );
  if (w.completed)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-ok-dark">
        <CircleCheck className="size-3.5" /> Аяқталды
      </span>
    );
  return <span className="text-xs font-extrabold text-primary">Ашық</span>;
}

/** ТЗ §4.4: illustration, title, description, progress bar, %, availability. */
export function WorldCard({ w, index = 0, prevTitle }: { w: WorldStatus; index?: number; prevTitle?: string }) {
  const body = (
    <>
      <Img src={w.image} alt="" className={cn("h-28 w-24 shrink-0 transition duration-300 sm:w-28", w.unlocked ? "group-hover:scale-105" : "opacity-50 grayscale")} />
      <div className="min-w-0 flex-1">
        <h3 className="font-extrabold leading-tight">{w.title}</h3>
        <p className="mt-0.5 text-sm leading-snug text-mute">{w.description}</p>
        <div className="mt-2.5 flex items-center gap-2">
          <Bar value={w.progress} color="bg-ok" label={`${w.title}: ${w.progress}%`} />
          <span className="w-10 text-right text-sm font-extrabold tabular-nums">{w.progress}%</span>
        </div>
        <div className="mt-1.5">
          <WorldStatusLabel w={w} />
          {!w.unlocked && prevTitle && <span className="ml-1 text-xs text-mute">· алдымен «{prevTitle}»</span>}
        </div>
      </div>
    </>
  );
  const cls = "group card flex items-center gap-3 p-4 transition duration-200";
  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: index * 0.05, duration: 0.25 }}>
      {w.unlocked ? (
        <Link href={`/worlds/${w.slug}`} className={cn(cls, "hover:-translate-y-1 hover:shadow-lift")} data-testid={`world-${w.slug}`}>
          {body}
        </Link>
      ) : (
        <div className={cn(cls, "bg-white/70")} aria-disabled data-testid={`world-${w.slug}`}>
          {body}
        </div>
      )}
    </motion.div>
  );
}
