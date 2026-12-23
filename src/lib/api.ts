import { convertFileSrc, invoke as tauriInvoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import type { Config, Mon } from "./types";
import { mockInvoke, mockListen } from "./mock";

export const inTauri = "__TAURI_INTERNALS__" in window;
export const invoke = <T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T> =>
  inTauri ? tauriInvoke<T>(cmd, args) : (mockInvoke(cmd, args) as Promise<T>);

/** Window-scoped, so a wallpaper only hears events meant for its own monitor. */
export const listen = <T>(name: string, f: (v: T) => void) =>
  inTauri ? getCurrentWebviewWindow().listen<T>(name, (e) => f(e.payload)) : mockListen(name, f as (v: unknown) => void);

/** Turns a saved path into something an <img>, <video> or <iframe> can load. */
export const url = (src: string) => (!inTauri || /^(https?:|data:|blob:|\/scenes\/)/.test(src) ? src : convertFileSrc(src));
export interface State { config: Config; monitors: Mon[]; paused: boolean; notice: string | null; status?: string; version: string }
