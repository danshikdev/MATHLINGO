"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { BookOpen, Flame, Heart, House, Map as MapIcon, Settings, Trophy, User, type LucideIcon } from "lucide-react";
import { useGame } from "@/components/providers";
import { AnimatedNumber, Img } from "@/components/ui";
import { cn } from "@/lib/cn";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  mobile: boolean;
}

/** ТЗ §4.2 */
const NAV: NavItem[] = [
  { href: "/", label: "Басты бет", icon: House, mobile: true },
  { href: "/worlds", label: "Әлемдер", icon: MapIcon, mobile: true },
  { href: "/lessons", label: "Сабақтар", icon: BookOpen, mobile: true },
  { href: "/achievements", label: "Жетістіктер", icon: Trophy, mobile: true },
  { href: "/profile", label: "Профиль", icon: User, mobile: true },
  { href: "/settings", label: "Баптаулар", icon: Settings, mobile: false },
];

const active = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2" aria-label="MATHLINGO — басты бет">
      <Img src="/images/mascot/happy.webp" className="size-10 shrink-0" />
      {!compact && <span className="text-xl font-black tracking-tight text-primary">MATHLINGO</span>}
    </Link>
  );
}

function Stats() {
  const { dashboard, mode } = useGame();
  const p = dashboard?.profile;
  return (
    <div className="flex items-center gap-1.5 text-sm font-extrabold sm:gap-3">
      {mode === "demo" && (
        <Link
          href="/settings#mode"
          className="hidden rounded-full bg-warn/25 px-2.5 py-1 text-xs font-extrabold text-[#8a6100] sm:inline"
          title="Прогресс тек осы браузерде сақталады"
        >
          Демо
        </Link>
      )}
      <span className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1.5 shadow-soft" title="Жалпы XP">
        <Img src="/images/achievements/gem-purple.webp" alt="XP" className="h-5 w-4" />
        <AnimatedNumber value={p?.totalXp ?? 0} />
      </span>
      <span className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1.5 text-bad shadow-soft" title="Жүректер">
        <Heart className="size-[18px]" fill="currentColor" aria-label="Жүректер" />
        <span className="text-ink">{p?.hearts ?? 5}</span>
      </span>
      <span className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1.5 text-warn shadow-soft" title="Қатарынан белсенді күндер">
        <Flame className="size-[18px]" fill="currentColor" aria-label="Streak" />
        <span className="text-ink">{p?.streak ?? 0}</span>
      </span>
      <Link href="/profile" aria-label="Профиль" className="grid size-10 place-items-center overflow-hidden rounded-full bg-primary-light/20 ring-2 ring-white">
        <Img src="/images/mascot/main.webp" alt="" className="size-9" />
      </Link>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  // The game screen is full-screen and focused (ТЗ §8 mobile: «Игровой экран занимает всю ширину»).
  if (path.startsWith("/lesson/")) return <>{children}</>;

  return (
    <div className="min-h-dvh md:pl-20 xl:pl-60">
      {/* Sidebar: compact on tablet, 240px on desktop (ТЗ §4.2, §8) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-20 flex-col border-r border-primary/10 bg-white px-3 py-4 md:flex xl:w-60 xl:px-4">
        <div className="mb-6 flex justify-center xl:justify-start xl:px-2">
          <span className="xl:hidden"><Logo compact /></span>
          <span className="hidden xl:block"><Logo /></span>
        </div>
        <nav aria-label="Негізгі мәзір" className="flex flex-col gap-1.5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = active(path, href);
            return (
              <Link
                key={href}
                href={href}
                title={label}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex h-12 items-center justify-center gap-3 rounded-btn px-3 font-extrabold transition active:scale-[.97] xl:justify-start xl:px-4",
                  on ? "text-primary" : "text-mute hover:bg-primary/5 hover:text-ink",
                )}
              >
                {on && <motion.span layoutId="nav-on" className="absolute inset-0 rounded-btn border-2 border-primary/25 bg-primary/10" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                <Icon className="relative size-[22px] shrink-0" strokeWidth={2.3} />
                <span className="relative hidden xl:inline">{label}</span>
              </Link>
            );
          })}
        </nav>
        <Img src="/images/decorations/lantern-crystal.webp" className="mx-auto mt-auto hidden w-24 opacity-90 xl:block" />
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-bg/85 px-4 py-3 backdrop-blur md:justify-end md:px-8">
        <span className="md:hidden"><Logo compact /></span>
        <Stats />
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-2 md:px-8 md:pb-12">{children}</main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Негізгі мәзір"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-primary/10 bg-white/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul className="grid grid-cols-5">
          {NAV.filter((n) => n.mobile).map(({ href, label, icon: Icon }) => {
            const on = active(path, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={on ? "page" : undefined}
                  className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-extrabold transition active:scale-95", on ? "text-primary" : "text-mute")}
                >
                  <span className={cn("grid h-8 w-12 place-items-center rounded-full transition", on && "bg-primary/10")}>
                    <Icon className="size-[22px]" strokeWidth={2.3} />
                  </span>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
