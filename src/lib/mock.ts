// Stand-in for the Windows side so the interface can be opened in a normal browser (npm run dev).
import type { Config } from "./types";
const names: [string, string][] = [["aurora","Northern ridge"],["rainglass","Rain on glass"],["nightdrive","Night drive"],["warp","Star drift"],["ink","Ink in water"],["pulse","Bass rings"]];
const scene = (id: string, name: string, particles: string, motion = "sway") => ({ id: "b-" + id, name, kind: "scene", src: `/scenes/${id}.jpg`, thumb: "", rot: true, opts: { depth: `/scenes/${id}-depth.jpg`, amount: 0.4, focus: 0.3, motion, speed: 1, particles, density: 0.4 } });
let cfg: Config = {
  library: [...names.map(([src, name]) => ({ id: "b-" + src, name, kind: "shader", src, thumb: "", rot: true, opts: { audio: src === "pulse" } })), ...[["sea","Golden sea"],["cloudsea","Above the clouds"],["orbit","Home planet"],["incursion","Two Earths"],["blackhole","Black hole"],["wormhole","Wormhole"],["galaxy","Spiral galaxy"],["nebula","Star nursery"],["saturn","Saturn"],["jupiter","Jupiter"],["sun","The Sun"],["pulsar","Pulsar"],["peaks","Mirror lake"],["lantern","Lantern festival"],["moonhair","Moonlight and petals"],["citynight","City at night"],["rainwalk","Walk in the rain"]].map(([src, name], n) => ({ id: (n > 12 ? "b-art-" : "b-") + src, name, kind: "shader", src, thumb: `/scenes/thumbs/${src}.jpg`, rot: true, opts: {} })), scene("summer","Summer hill","dust"), scene("crossing","Last crossing","none"), scene("lanterns","Lantern lake","fireflies"), scene("sakura","Sakura walk","petals"), scene("rooftop","Rooftop night","snow")] as Config["library"], seen: [], lock: "",
  screens: {}, span: false, fit: "cover",
  widgets: [{ id: "w-clock", type: "clock", screen: "all", x: 0.06, y: 0.1, scale: 1, color: "#ffffff", style: "digital" }],
  todos: [], playlist: { on: false, minutes: 30, shuffle: false },
  extras: { taskbarVolume: false, taskbarIcons: false, pet: false, petColor: "", petPos: null, petKind: "owl", petName: "", petShowName: true, petDesk: "keyboard", petFace: true, petAccent: "", petFeelings: true, petPatience: 80, petTired: "", petWoken: "", petNap: 60, petStream: false, petStreamKeys: false, petLively: 0.6, petTalk: true, petMusic: true, petHair: false, petBedtime: true, petMouse: true, petExact: true, petLeft: "Left", petRight: "Right", petSize: 0.8, cursor: null, trail: { kind: "none", click: "none", color: "#7ad7ff", color2: "#ff7ad9", length: 0.5, size: 0.5, amount: 0.5 } },
  settings: { pause: "maximized", battery: true, muted: true, volume: 0.5, fps: 60, quality: 1, gpu: "fast", autostart: false, lockSync: false,
    hotkeys: { next: "Ctrl+Alt+Right", pause: "Ctrl+Alt+P", mute: "Ctrl+Alt+M" }, weather: { city: "Kolkata", lat: 22.5726, lon: 88.3639 }, newsUrl: "https://feeds.bbci.co.uk/news/world/rss.xml", motion: { on: true, strength: 1, smooth: 0.5, invert: false, x: true, y: true, desktopOnly: false }, updates: { auto: true, notify: true } },
};
const mons = [{ key: "DISPLAY1", x: 0, y: 0, w: 1920, h: 1080, scale: 1, primary: true }];
const subs: Record<string, ((v: unknown) => void)[]> = {};
export const mockEmit = (n: string, v: unknown) => emit(n, v);
const emit = (n: string, v: unknown) => (subs[n] ?? []).forEach((f) => f(v));
export const mockListen = async (n: string, f: (v: unknown) => void) => { (subs[n] ??= []).push(f); return () => { subs[n] = subs[n].filter((x) => x !== f); }; };
// Updates: Check now finds 0.5.0, which then downloads and "installs". Set __mock to see one state on its own.
const rel = (version: string, date: string, notes: string) => ({ version, date, notes, page: "https://github.com/sayanm24/deskloom/releases/tag/v" + version, file: "", size: 43411234, sha: "ok" });
let up: Record<string, unknown> = { phase: "current", here: "0.4.0", checked: Date.now() - 4e6, done: 0, fresh: false, releases: "https://github.com/sayanm24/deskloom/releases", trouble: null, next: null, older: [rel("0.4.0", "2026-12-24", "### Space\n- Eight new wallpapers: a black hole, a wormhole, galaxies and planets.\n- Each has its own settings.\n\n### Updates\n- Look for a new version and install it **inside the app**."), rel("0.3.0", "2026-12-23", "### Desk pet\n- All 12 pets redrawn, with moods.\n- A laptop desk and a gaming desk."), rel("0.2.0", "2026-12-23", "First version on GitHub.")] };
const setUp = (p: Record<string, unknown>) => emit("update", (up = { ...up, ...p })), wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
export async function mockInvoke(cmd: string, a: Record<string, unknown> = {}): Promise<unknown> {
  const w = window as unknown as { __mock?: (cmd: string, a: unknown) => unknown; __cfg?: Config };
  const over = w.__mock?.(cmd, a);
  if (over !== undefined) return over;
  switch (cmd) {
    case "get_state": return { config: structuredClone(cfg), monitors: mons, paused: false, notice: null, version: "0.1.0" };
    case "wall_info": return { wall: { label: "x", mon: mons[0], paused: false }, all: mons, config: structuredClone(cfg) };
    case "save_config": cfg = structuredClone(a.config as Config); w.__cfg = cfg; emit("config", structuredClone(cfg)); setTimeout(() => emit("wall-ready", { id: cfg.screens[mons[0].key] ?? "", key: mons[0].key, error: null }), 700); return;
    case "toggle_todo": cfg.todos = cfg.todos.map((t) => (t.id === a.id ? { ...t, done: !t.done } : t)); emit("config", structuredClone(cfg)); return;
    case "save_asset": return "data:image/jpeg;base64," + a.data;
    case "fetch_feed": return "<rss><channel>" + ["River ferry returns after two years","New telescope opens to students","City plants its ten thousandth tree"].map((t) => `<item><title>${t}</title><link>https://example.com</link></item>`).join("") + "</channel></rss>";
    case "system_stats": return { cpu: 23, mem: 61, battery: 84, charging: true };
    case "now_playing": return { title: "Paper lanterns", artist: "Demo artist", playing: true, art: null };
    case "control": if (a.action === "pause") emit("user-paused", true); return;
    case "update_status": return up;
    case "update_check": setUp({ phase: "checking", trouble: null }); await wait(1400); return setUp({ phase: "found", checked: Date.now(), next: rel("0.5.0", "2027-01-14", "The first version that DeskLoom can install by itself.\n\n### New\n- **Layered scenes:** build a wallpaper from your own pictures.\n- Clocks can follow the wallpaper's colour.\n\n### Fixed\n- The pet no longer jumps when a screen is unplugged.") });
    case "update_get": setUp({ phase: "downloading", done: 0 }); for (let d = 0; d < 43411234 && up.phase === "downloading"; d += 5e5) { emit("update-done", d); await wait(90); } if (up.phase === "downloading") setUp({ phase: "ready" }); return;
    case "update_cancel": return setUp({ phase: "found" });
    case "update_install": setUp({ phase: "installing" }); await wait(2500); return setUp({ phase: "current", next: null });
    case "update_seen": return setUp({ fresh: false });
    case "update_wallpapers": if ((a as { look?: boolean })?.look) return { waiting: location.search.includes("found") ? ["Snowfall"] : [] }; await wait(1200); return { got: location.search.includes("found") ? [{ id: "pk-demo", name: "Snowfall", group: "anime", key: "demo", src: "/@pack/pack.json", thumb: "/@pack/thumb.jpg" }] : [], trouble: "" };
    case "find_packs": return location.search.includes("ours") ? [{ rev: "1-1", path: "C:\\Users\\you\\Downloads\\DeskLoom Anime.zip", folder: "Downloads", inside: [{ key: "demo", name: "Living picture" }] }] : location.search.includes("found") ? [{ path: "C:/Users/you/Downloads/anime pack.zip", folder: "Downloads", inside: [{ key: "demo", name: "Living picture" }, { key: "demo2", name: "Another one" }] }] : [];
    case "set_pointer": return "mock" + Date.now();
    case "read_pointer": throw "Pointer files can only be opened in the app.";
    case "inspect_paths": return (a.paths as string[]).map((p) => ({ path: p, kind: /\.zip$/i.test(p) ? "pack" : "image", name: "Picture" }));
    case "import_pack": return [{ id: "pk-demo", name: "Living picture", group: "anime", key: "demo", src: "/@pack/pack.json", thumb: "/@pack/thumb.jpg" }];
  }
}
