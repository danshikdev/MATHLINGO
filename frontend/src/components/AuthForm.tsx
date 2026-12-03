"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/components/providers";
import { Img } from "@/components/ui";
import { cn } from "@/lib/cn";

// Demo account: prefilled on /login, created by the backend on startup (backend/app/main.py).
const DEMO = { email: "demo@mathlingo.kz", password: "demo123" };

/** /login and /register. In demo mode explains that accounts need the Python server. */
export function AuthForm({ kind }: { kind: "login" | "register" }) {
  const { api, mode, refresh } = useGame();
  const router = useRouter();
  const [email, setEmail] = useState(kind === "login" ? DEMO.email : "");
  const [password, setPassword] = useState(kind === "login" ? DEMO.password : "");
  const [username, setUsername] = useState("");
  const [grade, setGrade] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const reg = kind === "register";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!api) return;
    setBusy(true);
    setMsg(null);
    try {
      if (reg) {
        const { needsConfirmation } = await api.signUp({ email, password, username: username.trim(), grade });
        if (needsConfirmation) {
          setMsg({ ok: true, text: "Тіркелдің! Поштаңа келген сілтеме арқылы email-ды растап, кейін кір." });
          return;
        }
      } else {
        await api.signIn({ email, password });
      }
      await refresh();
      router.push("/");
    } catch (e2) {
      setMsg({ ok: false, text: (e2 as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-modal bg-white p-6 shadow-soft sm:p-8">
        <Img src={reg ? "/images/mascot/celebrating.webp" : "/images/mascot/happy.webp"} className="mx-auto h-28" />
        <h1 className="mt-2 text-center text-2xl font-black">{reg ? "Тіркелу" : "Кіру"}</h1>

        {mode === "demo" ? (
          <div className="mt-4 space-y-4 text-center">
            <p className="rounded-card bg-warn/15 p-4 text-sm">
              Сайт қазір <b>демо-режимде</b>: аккаунттар әлі қосылмаған, прогресс осы браузерде сақталады.
              Python-сервер қосылғанда (start скрипті) бұл бетте нақты {reg ? "тіркелу" : "кіру"} жұмыс істейді.
            </p>
            <Link href="/" className="btn-primary w-full">Демо-режимде ойнау</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            {reg && (
              <>
                <label className="block">
                  <span className="text-sm font-bold text-mute">Атың</span>
                  <input className="field mt-1" required maxLength={40} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="nickname" />
                </label>
                <fieldset>
                  <legend className="text-sm font-bold text-mute">Сынып</legend>
                  <div className="mt-1 flex gap-2">
                    {[5, 6, 7].map((g) => (
                      <button type="button" key={g} aria-pressed={grade === g} onClick={() => setGrade(g)}
                        className={cn("h-11 flex-1 rounded-field border-2 font-extrabold", grade === g ? "border-primary bg-primary/10 text-primary" : "border-primary/15 text-mute")}>
                        {g}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
            <label className="block">
              <span className="text-sm font-bold text-mute">Email</span>
              <input className="field mt-1" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label className="block">
              <span className="text-sm font-bold text-mute">Құпиясөз</span>
              <input className="field mt-1" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={reg ? "new-password" : "current-password"} />
            </label>
            {msg && <p className={cn("rounded-field px-3 py-2 text-sm font-bold", msg.ok ? "bg-ok-soft text-ok-dark" : "bg-bad-soft text-bad-dark")} role="alert">{msg.text}</p>}
            <button className="btn-primary w-full" disabled={busy}>{busy ? "Күте тұр…" : reg ? "Тіркелу" : "Кіру"}</button>
            <p className="text-center text-sm text-mute">
              {reg ? "Аккаунтың бар ма? " : "Аккаунтың жоқ па? "}
              <Link href={reg ? "/login" : "/register"} className="font-extrabold text-primary hover:underline">{reg ? "Кіру" : "Тіркелу"}</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
