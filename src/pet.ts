import "@fontsource-variable/rethink-sans";
import { invoke, listen, type State } from "./lib/api";
import { PetView, type PetCfg } from "./lib/petart";
import { petCfg, type Config } from "./lib/types";

const box = document.createElement("div"); box.style.cssText = "height:100%;pointer-events:none"; document.body.append(box);
const pet = new PetView(box);
type Key = { vk: number; left: boolean; down: boolean }; type Click = { b: number; down: boolean }; type At = { x: number; y: number };

if ("__STREAM__" in window) { // the copy that OBS shows, fed by DeskLoom on this PC
  const bg = new URLSearchParams(location.search).get("bg"); if (bg && /^[0-9a-f]{6}$/i.test(bg)) document.body.style.background = "#" + bg;
  const es = new EventSource("events"), on = <T,>(n: string, f: (v: T) => void) => es.addEventListener(n, (e) => f(JSON.parse((e as MessageEvent).data)));
  on<PetCfg>("pet", (c) => pet.set(c)); on<Key>("key", (k) => pet.key(k.vk, k.left, k.down)); on<Click>("click", (m) => pet.mouse(m.b, m.down)); on<At>("move", (m) => pet.move(m.x, m.y));
} else {
  document.body.style.cursor = "grab"; document.body.setAttribute("data-tauri-drag-region", "");
  let size = 0.8, t = 0; const set = (c: Config) => { size = c.extras.petSize; pet.set(petCfg(c)); };
  invoke<State>("get_state").then((s) => set(s.config)); listen<Config>("config", set);
  listen<Key>("key", (k) => pet.key(k.vk, k.left, k.down)); listen<Click>("click", (m) => pet.mouse(m.b, m.down)); listen<At>("move", (m) => pet.move(m.x, m.y));
  addEventListener("mousemove", (e) => pet.over(e.clientX, e.clientY));
  // Scroll over the pet to make it bigger or smaller.
  addEventListener("wheel", (e) => { e.preventDefault(); size = Math.min(4, Math.max(0.35, size * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); if (!t) t = window.setTimeout(() => { t = 0; invoke("pet_size", { size }); }, 40); }, { passive: false });
}
