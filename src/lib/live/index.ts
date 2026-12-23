import type { Make } from "./core";
const anime = (n: string) => () => import("./art").then((m) => ({ default: m.art(n) }));
/** Loaded only when shown, so the app starts just as fast. */
export const LIVE: Record<string, () => Promise<{ default: Make }>> = {
  peaks: () => import("./peaks"), sea: () => import("./sea"), cloudsea: () => import("./clouds"), orbit: () => import("./earth"),
  lantern: anime("lantern"), moonhair: anime("moonhair"), citynight: anime("citynight"), rainwalk: anime("rainwalk"),
};
