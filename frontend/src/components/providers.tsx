"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { getGameApi, GameApiError, type Dashboard, type GameApi, type Session } from "@/lib/api";

interface Settings {
  animations: boolean;
}

interface GameCtx {
  api: GameApi | null;
  mode: "demo" | "server" | null;
  /** undefined while loading */
  session: Session | null | undefined;
  dashboard: Dashboard | null;
  error: GameApiError | null;
  loading: boolean;
  refresh: () => Promise<void>;
  settings: Settings;
  setSettings: (patch: Partial<Settings>) => void;
}

const Ctx = createContext<GameCtx | null>(null);
const SETTINGS_KEY = "mathlingo:settings";

export function GameProvider({ children }: { children: ReactNode }) {
  const [api, setApi] = useState<GameApi | null>(null);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [error, setError] = useState<GameApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [settings, setSettingsState] = useState<Settings>({ animations: true });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) setSettingsState((s) => ({ ...s, ...JSON.parse(raw) }));
    } catch {
      /* ignore */
    }
    getGameApi().then(setApi);
  }, []);

  const refresh = useCallback(async () => {
    if (!api) return;
    setLoading(true);
    try {
      const s = await api.getSession();
      setSession(s);
      if (s) {
        setDashboard(await api.getDashboard());
        setError(null);
      } else {
        setDashboard(null);
      }
    } catch (e) {
      if (e instanceof GameApiError && e.code === "not_authenticated") {
        setSession(null);
        setDashboard(null);
        return;
      }
      setError(e instanceof GameApiError ? e : new GameApiError("network", "Деректерді жүктеу мүмкін болмады"));
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = useMemo<GameCtx>(
    () => ({ api, mode: api?.mode ?? null, session, dashboard, error, loading, refresh, settings, setSettings }),
    [api, session, dashboard, error, loading, refresh, settings, setSettings],
  );

  return (
    <Ctx.Provider value={value}>
      <MotionConfig reducedMotion={settings.animations ? "user" : "always"}>
        <div className={settings.animations ? undefined : "reduce-motion"}>{children}</div>
      </MotionConfig>
    </Ctx.Provider>
  );
}

export function useGame() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useGame must be used inside <GameProvider>");
  return c;
}
