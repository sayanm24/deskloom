import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { invoke, listen, type State } from "../lib/api";
import type { Config, Mon } from "../lib/types";

interface App { cfg: Config; mons: Mon[]; paused: boolean; status: string; version: string; screen: string; setScreen(k: string): void; save(f: (c: Config) => void): void; say(m: string): void; picked: string; pick(id: string): void; preview: string; setPreview(id: string): void }
const Ctx = createContext<App>(null!);
export const useApp = () => useContext(Ctx);

export function Store({ children }: { children: ReactNode }) {
  const [s, set] = useState<State | null>(null), [screen, setScreen] = useState(""), [msg, setMsg] = useState(""), [picked, pick] = useState(""), [preview, setPreview] = useState("");
  const cfg = useRef<Config | null>(null), timer = useRef(0), edited = useRef(0), hide = useRef(0);
  const say = useCallback((m: string) => { setMsg(m); clearTimeout(hide.current); hide.current = window.setTimeout(() => setMsg(""), 6000); }, []);
  const put = (c: Config) => { cfg.current = c; set((x) => x && { ...x, config: c }); };
  useEffect(() => {
    invoke<State>("get_state").then((x) => { cfg.current = x.config; set(x); setScreen(x.monitors[0]?.key ?? ""); if (x.notice) say(x.notice); });
    const un = [
      // While the user is dragging a slider, our own copy is the newest one.
      listen<Config>("config", (c) => { if (!timer.current && Date.now() - edited.current > 300) put(c); }),
      listen<Mon[]>("monitors", (m) => set((x) => x && { ...x, monitors: m })),
      listen<boolean>("user-paused", (p) => set((x) => x && { ...x, paused: p })),
      listen<string>("status", (v) => set((x) => x && { ...x, status: v })),
      listen<string>("notice", say),
    ];
    return () => { un.forEach((u) => u.then((f) => f())); };
  }, [say]);
  const save = useCallback((f: (c: Config) => void) => {
    const n = structuredClone(cfg.current!); f(n); put(n); edited.current = Date.now(); clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { timer.current = 0; edited.current = Date.now(); invoke("save_config", { config: cfg.current }).catch((e) => say(String(e))); }, 90);
  }, [say]);
  if (!s) return null;
  return <Ctx.Provider value={{ cfg: s.config, mons: s.monitors, paused: s.paused, status: s.status ?? "", version: s.version, screen, setScreen, save, say, picked, pick, preview, setPreview }}>{children}{msg && <div className="toast" role="status">{msg}</div>}</Ctx.Provider>;
}
