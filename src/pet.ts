import "@fontsource-variable/rethink-sans";
import { invoke, listen, type State } from "./lib/api";
import { PetView } from "./lib/petart";
import { petCfg, type Config } from "./lib/types";

document.body.style.cursor = "grab"; document.body.setAttribute("data-tauri-drag-region", "");
const box = document.createElement("div"); box.style.cssText = "height:100%;pointer-events:none"; document.body.append(box);
const pet = new PetView(box);
invoke<State>("get_state").then((s) => pet.set(petCfg(s.config)));
listen<Config>("config", (c) => pet.set(petCfg(c)));
listen<{ vk: number; left: boolean; down: boolean }>("key", (k) => pet.key(k.vk, k.left, k.down));
listen<{ b: number; down: boolean }>("click", (m) => pet.mouse(m.b, m.down));
listen<{ x: number; y: number }>("move", (m) => pet.move(m.x, m.y));
