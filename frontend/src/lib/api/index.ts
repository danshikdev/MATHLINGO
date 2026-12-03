import { HttpGameApi } from "./http";
import { LocalGameApi } from "./local";
import type { GameApi } from "./types";

let instance: GameApi | null = null;

/**
 * Server mode when NEXT_PUBLIC_API_URL points to the Python backend (set by the start scripts),
 * otherwise the offline demo mode (localStorage).
 */
export function getGameApi(): Promise<GameApi> {
  if (!instance) {
    const url = process.env.NEXT_PUBLIC_API_URL;
    instance = url ? new HttpGameApi(url) : new LocalGameApi();
  }
  return Promise.resolve(instance);
}

export * from "./types";
