"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";

const COLORS = ["#6654D9", "#8B7CF6", "#58C99A", "#FFC857", "#FF8EB8", "#4FB6F0"];

/** Small confetti burst for correct answers (ТЗ §7). Re-fires when `fire` changes. */
export function Confetti({ fire }: { fire: number }) {
  const [visible, setVisible] = useState(false);
  const pieces = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        x: (Math.random() - 0.5) * 360,
        y: -120 - Math.random() * 160,
        r: Math.random() * 540 - 270,
        c: COLORS[i % COLORS.length],
        w: 6 + Math.random() * 6,
        round: i % 3 === 0,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fire],
  );
  useEffect(() => {
    if (!fire) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 1100);
    return () => clearTimeout(t);
  }, [fire]);
  if (!visible) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center" aria-hidden>
      {pieces.map((p, i) => (
        <motion.span
          key={`${fire}-${i}`}
          className="absolute top-0"
          style={{ width: p.w, height: p.round ? p.w : p.w * 0.45, background: p.c, borderRadius: p.round ? 999 : 2 }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 140], opacity: [1, 1, 0], rotate: p.r }}
          transition={{ duration: 1, ease: "easeOut" }}
        />
      ))}
    </div>
  );
}
