import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/rethink-sans";
import "./style.css";
import { invoke } from "../lib/api";
import { itemFor, type Item } from "../lib/types";
import { Store, useApp } from "./store";
import { Stage } from "./Stage";
import { Wallpapers } from "./Wallpapers";
import { Widgets } from "./Widgets";
import { Create } from "./Create";
import { Extras } from "./Extras";
import { Settings } from "./Settings";
import { Updates, useUpdates } from "./Updates";

const TABS = ["Wallpapers", "Widgets", "Create", "Extras", "Updates", "Settings"] as const;
/** The room takes its light from the wallpaper: strongest hue in the picture becomes the accent. */
function useLamp(src?: string) {
  useEffect(() => {
    if (!src) return; const i = new Image(); i.src = src;
    i.onload = () => { const c = document.createElement("canvas"); c.width = 32; c.height = 18; const g = c.getContext("2d")!; g.drawImage(i, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 18).data, bins = new Float32Array(24);
      for (let k = 0; k < d.length; k += 4) { const r = d[k] / 255, G = d[k + 1] / 255, b = d[k + 2] / 255, L = 0.3 * r + 0.59 * G + 0.11 * b, a = r - (G + b) / 2, q = 0.866 * (G - b), s = Math.hypot(a, q); bins[Math.floor((((Math.atan2(q, a) / (2 * Math.PI) + 1) % 1) * 24)) % 24] += s * s * (0.2 + L); }
      const top = bins.indexOf(Math.max(...bins)); document.documentElement.style.setProperty("--hue", String((top + 0.5) * 15 + 25)); };
  }, [src]);
}
function App() {
  const { cfg, paused, status, screen, preview } = useApp(), [from, setFrom] = useState<Item>(), [tab, setTab] = useState<(typeof TABS)[number]>("Wallpapers"); useLamp(((tab === "Wallpapers" && cfg.library.find((i) => i.id === preview)) || itemFor(cfg, screen))?.thumb);
  const act = (action: string) => invoke("control", { action }), up = useUpdates(() => setTab("Updates")), waiting = up?.phase === "found" || up?.phase === "ready";
  return <div className="app">
    <nav><strong>DeskLoom</strong><div role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setFrom(undefined); setTab(t); }}>{t}{t === "Updates" && waiting && <i className="dot" role="img" aria-label="An update is waiting" />}</button>)}</div>
      <div className="quick">{status && !paused && <span>{status}</span>}<button onClick={() => act("next")}>Next</button><button onClick={() => act("pause")}>{paused ? "Resume" : "Pause"}</button><button onClick={() => act("mute")}>{cfg.settings.muted ? "Unmute" : "Mute"}</button></div></nav>
    <main>{tab === "Create" ? <Create key={from?.id ?? ""} from={from} done={() => setTab("Wallpapers")} /> : tab === "Updates" ? up && <Updates u={up} /> : <><Stage choosing={tab === "Wallpapers"} animate={(i) => { setFrom(i); setTab("Create"); }} /><div className="pane" key={tab}>{tab === "Wallpapers" ? <Wallpapers /> : tab === "Widgets" ? <Widgets /> : tab === "Extras" ? <Extras /> : <Settings />}</div></>}</main>
  </div>;
}
createRoot(document.getElementById("root")!).render(<Store><App /></Store>);
