"use client";

import type { ReactNode } from "react";
import type { Dashboard } from "@/lib/api";
import { useGame } from "@/components/providers";
import { ErrorView, LoadingView, SignInRequired } from "./index";

/** Renders children only once the dashboard is available; handles loading / auth / errors. */
export function DashboardGate({ children }: { children: (d: Dashboard) => ReactNode }) {
  const { dashboard, session, error, loading, refresh } = useGame();
  if (session === null) return <SignInRequired />;
  if (error && !dashboard) return <ErrorView message={error.message} onRetry={refresh} />;
  if (!dashboard || (loading && !dashboard)) return <LoadingView />;
  return <>{children(dashboard)}</>;
}
