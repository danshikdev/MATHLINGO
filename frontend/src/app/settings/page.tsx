"use client";

import { useEffect, useState } from "react";
import { Check, Database, Trash2 } from "lucide-react";
import { useGame } from "@/components/providers";
import { PageTitle } from "@/components/ui";
import { cn } from "@/lib/cn";

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-4 py-3">
      <div className="flex-1">
        <p className="font-extrabold">{label}</p>
        <p className="text-sm text-mute">{hint}</p>
      </div>
      <button
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn("relative h-8 w-14 shrink-0 rounded-full transition", checked ? "bg-primary" : "bg-mute/30")}
      >
        <span className={cn("absolute top-1 size-6 rounded-full bg-white shadow transition-all", checked ? "left-7" : "left-1")} />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const { api, mode, dashboard, refresh, settings, setSettings, session } = useGame();
  const [name, setName] = useState("");
  const [grade, setGrade] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (dashboard) {
      setName(dashboard.profile.username);
      setGrade(dashboard.profile.grade);
    }
  }, [dashboard]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!api) return;
    setErr(null);
    try {
      await api.updateProfile({ username: name.trim(), grade });
      await refresh();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageTitle>Баптаулар</PageTitle>

      {session !== null && (
        <form onSubmit={save} className="card space-y-4 p-5">
          <h2 className="font-extrabold">Профиль</h2>
          <label className="block">
            <span className="text-sm font-bold text-mute">Атың</span>
            <input className="field mt-1" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Мысалы, Аружан" />
          </label>
          <fieldset>
            <legend className="text-sm font-bold text-mute">Сынып</legend>
            <div className="mt-1 flex gap-2">
              {[5, 6, 7].map((g) => (
                <button
                  type="button"
                  key={g}
                  aria-pressed={grade === g}
                  onClick={() => setGrade(grade === g ? null : g)}
                  className={cn("h-12 flex-1 rounded-field border-2 font-extrabold transition", grade === g ? "border-primary bg-primary/10 text-primary" : "border-primary/15 text-mute hover:border-primary/40")}
                >
                  {g}-сынып
                </button>
              ))}
            </div>
          </fieldset>
          {err && <p className="text-sm font-bold text-bad-dark" role="alert">{err}</p>}
          <button className="btn-primary" type="submit" disabled={!dashboard}>
            {saved ? <><Check className="size-4" /> Сақталды</> : "Сақтау"}
          </button>
        </form>
      )}

      <section className="card divide-y divide-primary/10 px-5 py-2">
        <Toggle
          label="Анимациялар"
          hint="Конфетти, маскот қозғалысы, ауысулар. Жүйедегі Reduced Motion әрқашан ескеріледі."
          checked={settings.animations}
          onChange={(v) => setSettings({ animations: v })}
        />
      </section>

      <section id="mode" className="card scroll-mt-20 p-5">
        <h2 className="flex items-center gap-2 font-extrabold"><Database className="size-5 text-primary" /> Деректер</h2>
        {mode === "server" ? (
          <p className="mt-1 text-sm text-mute">Прогресс Python-серверде (SQLite дерекқоры) сақталады. Жауаптар серверде тексеріледі, XP мен жүректерді тек сервер өзгертеді.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-mute">
              <b>Демо-режим.</b> Сервер қосылмаған: прогресс тек осы браузерде сақталады және аккаунт жоқ. Нақты қолдану үшін
              жобаны start скриптімен іске қосыңыз (README).
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {!confirmReset ? (
                <button className="btn-soft" onClick={() => setConfirmReset(true)}>
                  <Trash2 className="size-4" /> Прогресті тазалау
                </button>
              ) : (
                <>
                  <button
                    className="btn bg-bad text-white shadow-btn hover:bg-bad-dark"
                    onClick={async () => { await api?.resetProgress?.(); await refresh(); setConfirmReset(false); }}
                  >
                    Иә, бәрін өшіру
                  </button>
                  <button className="btn-soft" onClick={() => setConfirmReset(false)}>Болдырмау</button>
                </>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
