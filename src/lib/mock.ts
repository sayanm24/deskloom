// Stand-in for the Windows side so the interface can be opened in a normal browser (npm run dev).
import type { Config } from "./types";
const names: [string, string][] = [["blackhole","Event horizon"],["aurora","Northern ridge"],["rainglass","Rain on glass"],["nightdrive","Night drive"],["warp","Star drift"],["ink","Ink in water"],["pulse","Bass rings"]];
const scene = (id: string, name: string, particles: string, motion = "sway") => ({ id: "b-" + id, name, kind: "scene", src: `/scenes/${id}.jpg`, thumb: "", rot: true, opts: { depth: `/scenes/${id}-depth.jpg`, amount: 0.4, focus: 0.3, motion, speed: 1, particles, density: 0.4 } });
let cfg: Config = {
  library: [...names.map(([src, name]) => ({ id: "b-" + src, name, kind: "shader", src, thumb: "", rot: true, opts: { audio: src === "pulse" } })), ...[["sea","Golden sea"],["cloudsea","Above the clouds"],["orbit","Home planet"],["peaks","Mirror lake"],["lantern","Lantern festival"],["moonhair","Moonlight and petals"],["citynight","City at night"],["rainwalk","Walk in the rain"]].map(([src, name], n) => ({ id: (n > 3 ? "b-art-" : "b-") + src, name, kind: "shader", src, thumb: `/scenes/thumbs/${src}.jpg`, rot: true, opts: {} })), scene("summer","Summer hill","dust"), scene("crossing","Last crossing","none"), scene("lanterns","Lantern lake","fireflies"), scene("sakura","Sakura walk","petals"), scene("rooftop","Rooftop night","snow")] as Config["library"], seen: [], lock: "",
  screens: {}, span: false, fit: "cover",
  widgets: [{ id: "w-clock", type: "clock", screen: "all", x: 0.06, y: 0.1, scale: 1, color: "#ffffff", style: "digital" }],
  todos: [], playlist: { on: false, minutes: 30, shuffle: false },
  extras: { taskbarVolume: false, taskbarIcons: false, pet: false, petColor: "", petPos: null, petKind: "owl", petName: "", petShowName: true, petDesk: "keyboard", petFace: true, petAccent: "", petFeelings: true, petPatience: 80, petTired: "", petWoken: "", petNap: 60, petStream: false, petStreamKeys: false, petMouse: true, petExact: true, petLeft: "Left", petRight: "Right", petSize: 0.8, cursor: null },
  settings: { pause: "maximized", battery: true, muted: true, volume: 0.5, fps: 60, quality: 1, autostart: false, lockSync: false,
    hotkeys: { next: "Ctrl+Alt+Right", pause: "Ctrl+Alt+P", mute: "Ctrl+Alt+M" }, weather: { city: "Kolkata", lat: 22.5726, lon: 88.3639 }, newsUrl: "https://feeds.bbci.co.uk/news/world/rss.xml", motion: { on: true, strength: 1, smooth: 0.5, invert: false, x: true, y: true, desktopOnly: false } },
};
const mons = [{ key: "DISPLAY1", x: 0, y: 0, w: 1920, h: 1080, scale: 1, primary: true }];
const subs: Record<string, ((v: unknown) => void)[]> = {};
const emit = (n: string, v: unknown) => (subs[n] ?? []).forEach((f) => f(v));
export const mockListen = async (n: string, f: (v: unknown) => void) => { (subs[n] ??= []).push(f); return () => { subs[n] = subs[n].filter((x) => x !== f); }; };
export async function mockInvoke(cmd: string, a: Record<string, unknown> = {}): Promise<unknown> {
  const w = window as unknown as { __mock?: (cmd: string, a: unknown) => unknown; __cfg?: Config };
  const over = w.__mock?.(cmd, a);
  if (over !== undefined) return over;
  switch (cmd) {
    case "get_state": return { config: structuredClone(cfg), monitors: mons, paused: false, notice: null, version: "0.1.0" };
    case "wall_info": return { wall: { label: "x", mon: mons[0], paused: false }, all: mons, config: structuredClone(cfg) };
    case "save_config": cfg = structuredClone(a.config as Config); w.__cfg = cfg; emit("config", structuredClone(cfg)); return;
    case "toggle_todo": cfg.todos = cfg.todos.map((t) => (t.id === a.id ? { ...t, done: !t.done } : t)); emit("config", structuredClone(cfg)); return;
    case "save_asset": return "data:image/jpeg;base64," + a.data;
    case "fetch_feed": return "<rss><channel>" + ["River ferry returns after two years","New telescope opens to students","City plants its ten thousandth tree"].map((t) => `<item><title>${t}</title><link>https://example.com</link></item>`).join("") + "</channel></rss>";
    case "system_stats": return { cpu: 23, mem: 61, battery: 84, charging: true };
    case "now_playing": return { title: "Paper lanterns", artist: "Demo artist", playing: true, art: null };
    case "control": if (a.action === "pause") emit("user-paused", true); return;
    case "inspect_paths": return (a.paths as string[]).map((p) => ({ path: p, kind: "image", name: "Picture" }));
  }
}
