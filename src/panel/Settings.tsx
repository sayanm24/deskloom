import { useState } from "react";
import { useApp } from "./store";
import type { Config } from "../lib/types";
import { Group, Pick, Slide, Switch } from "./ui";

function Key({ label, v, set }: { label: string; v: string; set(v: string): void }) {
  const [on, setOn] = useState(false);
  return <div className="pick"><span>{label}</span><button className="key" onFocus={() => setOn(true)} onBlur={() => setOn(false)} onKeyDown={(e) => {
    if (e.key === "Tab" || e.key === "Escape") return e.currentTarget.blur(); e.preventDefault(); if (e.key === "Backspace") return set("");
    if (["Control", "Alt", "Shift", "Meta"].includes(e.key) || !(e.ctrlKey || e.altKey)) return;
    set([e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.code.replace(/^(Key|Digit|Arrow)/, "")].filter(Boolean).join("+")); e.currentTarget.blur();
  }}>{on ? "Press keys, Backspace to clear" : v || "None"}</button></div>;
}
/** The graphics card that draws the wallpapers, as Windows names it. */
let named = "";
function card() {
  if (!named) {
    const g = document.createElement("canvas").getContext("webgl2"), x = g?.getExtension("WEBGL_debug_renderer_info"), n = g && x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : "", m = (/^ANGLE \([^,]*, (.*?)(?: \(0x| Direct3D|,)/.exec(n)?.[1] ?? n).trim(); g?.getExtension("WEBGL_lose_context")?.loseContext();
    named = !n ? "Graphics acceleration is turned off, so moving wallpapers can't be drawn. Update the driver of your graphics card." : /SwiftShader|Basic Render|llvmpipe/i.test(n) ? "Windows draws without your graphics card now, so moving wallpapers will be very slow. Update the driver of your graphics card." : `Drawing with ${m}. This choice matters only on PCs with two graphics cards.`;
  }
  return named;
}
export function Settings() {
  const { cfg, save, say, version } = useApp(), s = cfg.settings, [city, setCity] = useState(s.weather.city), [feed, setFeed] = useState(s.newsUrl);
  const set = (p: Partial<Config["settings"]>) => save((c) => { Object.assign(c.settings, p); });
  const find = async () => {
    try { const r = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(city.trim())}`)).json(), x = r.results?.[0]; if (!x) return say(`No place called "${city}" was found.`); set({ weather: { city: x.name, lat: x.latitude, lon: x.longitude } }); setCity(x.name); say(`Weather set to ${x.name}, ${x.country}.`); } catch { say("Could not look that up. Check your connection."); }
  };
  return <>
    <Group title="Performance">
      <Pick label="Pause when" v={s.pause} set={(v) => set({ pause: v })} of={[["maximized", "An app covers the screen"], ["fullscreen", "Only fullscreen games"], ["never", "Never"]]} />
      <Switch label="Pause on battery" on={s.battery} set={(v) => set({ battery: v })} />
      <Pick label="Frame rate" v={String(s.fps)} set={(v) => set({ fps: +v })} of={[["24", "24"], ["30", "30"], ["60", "60"]]} />
      <Pick label="Sharpness" v={String(s.quality)} set={(v) => set({ quality: +v })} of={[["0.5", "Light on the GPU"], ["0.75", "Balanced"], ["1", "Full"]]} />
      <Pick label="Graphics card" v={s.gpu ?? "fast"} set={(v) => { set({ gpu: v }); say("Quit DeskLoom from its icon near the clock and open it again to change the graphics card."); }} of={[["fast", "Fastest"], ["saver", "Power saving"]]} />
      <p className="hint">{card()}</p>
    </Group>
    <Group title="Mouse movement">
      <Switch label="Wallpapers follow the mouse" note="Turns the tracking off everywhere. The wallpaper itself keeps moving." on={s.motion.on} set={(on) => set({ motion: { ...s.motion, on } })} />
      {s.motion.on && <><Slide label="Strength" v={s.motion.strength} min={0.1} max={2} step={0.05} set={(strength) => set({ motion: { ...s.motion, strength } })} show={Math.round(s.motion.strength * 100) + "%"} />
        <Slide label="Smoothness" v={s.motion.smooth} set={(smooth) => set({ motion: { ...s.motion, smooth } })} />
        <Pick label="Direction" v={s.motion.x && s.motion.y ? "both" : s.motion.x ? "x" : "y"} set={(d) => set({ motion: { ...s.motion, x: d !== "y", y: d !== "x" } })} of={[["both", "Every way"], ["x", "Left and right"], ["y", "Up and down"]]} />
        <Switch label="Move the opposite way" on={s.motion.invert} set={(invert) => set({ motion: { ...s.motion, invert } })} />
        <Switch label="Only when the mouse is over the desktop" on={s.motion.desktopOnly} set={(desktopOnly) => set({ motion: { ...s.motion, desktopOnly } })} /></>}
      <p className="hint">You can also turn it off for one wallpaper, under its preview.</p>
    </Group>
    <Group title="Sound"><Switch label="Mute video wallpapers" on={s.muted} set={(v) => set({ muted: v })} />{!s.muted && <Slide label="Volume" v={s.volume} set={(v) => set({ volume: v })} />}</Group>
    <Group title="Windows"><Switch label="Start with Windows" on={s.autostart} set={(v) => set({ autostart: v })} /><Switch label="Lock screen follows the desktop" note="Changes your lock screen every time the main wallpaper changes. Windows shows a still picture there." on={s.lockSync} set={(v) => set({ lockSync: v })} /></Group>
    <Group title="Shortcuts">{([["next", "Next wallpaper"], ["pause", "Pause or resume"], ["mute", "Mute or unmute"]] as const).map(([k, n]) => <Key key={k} label={n} v={s.hotkeys[k]} set={(v) => set({ hotkeys: { ...s.hotkeys, [k]: v } })} />)}</Group>
    <Group title="Weather and headlines">
      <form className="row" onSubmit={(e) => { e.preventDefault(); find(); }}><input aria-label="City" value={city} onChange={(e) => setCity(e.target.value)} /><button disabled={!city.trim()}>Set city</button></form>
      <form className="row" onSubmit={(e) => { e.preventDefault(); set({ newsUrl: feed.trim() }); say("News address saved."); }}><input aria-label="News feed address" value={feed} onChange={(e) => setFeed(e.target.value)} /><button disabled={!/^https?:\/\/.+/.test(feed.trim())}>Save feed</button></form>
      <p className="hint">Any RSS or Atom address works. Weather comes from Open-Meteo.</p>
    </Group>
    <p className="hint">DeskLoom {version}</p>
  </>;
}
