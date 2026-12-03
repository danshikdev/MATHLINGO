"use client";

import Link from "next/link";
import katex from "katex";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TriangleAlert, LogIn, RotateCw } from "lucide-react";
import { cn } from "@/lib/cn";

/** Artwork image. Plain <img>: assets are pre-optimised WebP (see next.config images.unoptimized). */
export function Img({ src, alt = "", className }: { src: string; alt?: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} draggable={false} decoding="async" className={cn("select-none object-contain", className)} />;
}

export function Bar({ value, color = "bg-primary", className, label }: { value: number; color?: string; className?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cn("h-3 w-full overflow-hidden rounded-full bg-primary/10", className)}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-500 ease-out", color)} style={{ width: `${v}%` }} />
    </div>
  );
}

/** Counts smoothly from the previous value to the new one (ТЗ §7 «XP: счётчик плавно увеличивается»). */
export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const reduce = document.querySelector(".reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(value);
      from.current = value;
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 600);
      const eased = 1 - (1 - k) ** 3;
      setShown(Math.round(start + (value - start) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value]);
  return <span className={cn("tabular-nums", className)}>{shown}</span>;
}

/** Text with inline LaTeX between `$...$`, rendered by KaTeX. */
export function MathText({ text, className, big = false }: { text: string; className?: string; big?: boolean }) {
  const parts = useMemo(() => {
    const out: Array<{ math: boolean; v: string }> = [];
    const re = /\$([^$]+)\$/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push({ math: false, v: text.slice(last, m.index) });
      const tex = big ? m[1].replace(/\\frac/g, "\\dfrac") : m[1];
      out.push({ math: true, v: katex.renderToString(tex, { throwOnError: false, strict: "ignore" }) });
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ math: false, v: text.slice(last) });
    return out;
  }, [text, big]);
  return (
    <span className={className}>
      {parts.map((p, i) => (p.math ? <span key={i} dangerouslySetInnerHTML={{ __html: p.v }} /> : <Fragment key={i}>{p.v}</Fragment>))}
    </span>
  );
}

export function PageTitle({ children, sub, action }: { children: ReactNode; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold md:text-3xl">{children}</h1>
        {sub && <p className="mt-1 text-mute">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-card bg-primary/8", className)} aria-hidden />;
}

export function LoadingView() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Жүктелуде">
      <Skeleton className="h-48" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    </div>
  );
}

/** ТЗ §12: handle network errors. */
export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card mx-auto flex max-w-md flex-col items-center p-8 text-center" role="alert">
      <Img src="/images/mascot/curious.webp" className="h-32" />
      <p className="mt-3 flex items-center gap-2 text-lg font-extrabold">
        <TriangleAlert className="size-5 text-bad" /> Бір нәрсе дұрыс болмады
      </p>
      <p className="mt-1 text-mute">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn-primary mt-5">
          <RotateCw className="size-4" /> Қайталау
        </button>
      )}
    </div>
  );
}

export function SignInRequired() {
  return (
    <div className="card mx-auto flex max-w-md flex-col items-center p-8 text-center">
      <Img src="/images/mascot/main.webp" className="h-36" />
      <h2 className="mt-3 text-xl font-extrabold">Саяхатты бастау үшін кір</h2>
      <p className="mt-1 text-mute">Прогресс, XP және жетістіктер аккаунтыңда сақталады.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link href="/login" className="btn-primary">
          <LogIn className="size-4" /> Кіру
        </Link>
        <Link href="/register" className="btn-soft">
          Тіркелу
        </Link>
      </div>
    </div>
  );
}
