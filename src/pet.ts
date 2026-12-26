import "@fontsource-variable/rethink-sans";
import { inTauri, invoke, listen, type State } from "./lib/api";
import { PetView, type PetCfg } from "./lib/petart";
import { petCfg, type Config } from "./lib/types";

const box = document.createElement("div"); box.style.cssText = "height:100%;pointer-events:none"; document.body.append(box);
const pet = new PetView(box);
type Key = { vk: number; left: boolean; down: boolean }; type Click = { b: number; down: boolean }; type Song = { on: boolean } & NonNullable<Parameters<PetView["music"]>[1]>;
/** x, y: on the screen. px, py: in the pet's own picture, if it is on the desktop. */
type At = { x: number; y: number; px: number | null; py: number | null };
type On = <T>(n: string, f: (v: T) => void) => void;
const wire = (on: On) => {
  on<Key>("key", (k) => pet.key(k.vk, k.left, k.down)); on<Click>("click", (m) => pet.mouse(m.b, m.down)); on<Song>("music", (s) => pet.music(s.on, s)); on<number>("voice", (v) => pet.voice(v));
  on<At>("move", (m) => { if (m.px != null && m.py != null) pet.near(m.px, m.py); pet.move(m.x, m.y); });
};

if ("__STREAM__" in window) { // the copy that OBS shows, fed by DeskLoom on this PC
  const bg = new URLSearchParams(location.search).get("bg"); if (bg && /^[0-9a-f]{6}$/i.test(bg)) document.body.style.background = "#" + bg;
  const es = new EventSource("events"), on: On = (n, f) => es.addEventListener(n, (e) => f(JSON.parse((e as MessageEvent).data)));
  on<PetCfg>("pet", (c) => pet.set(c)); wire(on);
} else {
  document.body.style.cursor = "grab"; document.body.setAttribute("data-tauri-drag-region", "");
  let size = 0.8, t = 0, cfg: Config | null = null; const set = (c: Config) => { cfg = c; size = c.extras.petSize; pet.set(petCfg(c)); };
  // Shivers or pants in extreme weather, if a weather widget looks it up anyway.
  const weather = () => { if (!cfg?.widgets.some((w) => w.type === "weather")) return pet.mind.weather(null); const { lat, lon } = cfg.settings.weather; fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m`).then((r) => r.json()).then((r) => pet.mind.weather(r.current.temperature_2m)).catch(() => {}); };
  invoke<State>("get_state").then((s) => { set(s.config); weather(); setInterval(weather, 3600000); }); listen<Config>("config", set); wire((n, f) => { listen(n, f); });
  if (!inTauri) addEventListener("mousemove", (e) => pet.over(e.clientX, e.clientY));
  // Scroll over the pet to make it bigger or smaller.
  addEventListener("wheel", (e) => { e.preventDefault(); size = Math.min(4, Math.max(0.35, size * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); if (!t) t = window.setTimeout(() => { t = 0; invoke("pet_size", { size }); }, 40); }, { passive: false });
}
