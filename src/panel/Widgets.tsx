import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { CLOCKS, TZ } from "../lib/clocks";
import { invoke, url } from "../lib/api";
import { loadImage } from "../lib/wallpaper";
import { useApp } from "./store";
import { uid, type Widget, type WidgetType } from "../lib/types";
import { Group, Pick, Slide, Swatches, Switch } from "./ui";

const KINDS: [WidgetType, string, string][] = [["clock", "Clock", "16 designs"], ["hello", "Greeting", "Good evening, with your name"], ["music", "Now playing", "Song, cover and controls"], ["calendar", "Calendar", "This month at a glance"], ["countdown", "Countdown", "Days until something"], ["note", "Sticky note", "A few words to remember"], ["photo", "Photo", "One picture in a frame"], ["system", "PC monitor", "CPU, memory and battery"], ["weather", "Weather", "Now and the next four days"], ["visualizer", "Music bars", "Moves with whatever is playing"], ["todo", "To do", "Tick tasks off on the desktop"], ["news", "Headlines", "Click one to read it"]];
const STYLES: Partial<Record<WidgetType, [string, string][]>> = { visualizer: [["bars", "Bars"], ["wave", "Wave"], ["ring", "Ring"]] };
export const INK = ["#ffffff", "#ffd9a8", "#ffb3c1", "#c5b8ff", "#a8d4ff", "#b5ecc8", "#1b2136"];

function ClockOptions({ w, set }: { w: Widget; set(p: Partial<Widget>): void }) {
  const st = w.style === "digital24" ? "digital" : w.style ?? "digital", face = st === "analog" || st === "roman";
  return <><Pick label="Design" v={st} set={(style) => set({ style, h24: w.h24 ?? w.style === "digital24" })} of={CLOCKS} />
    {!face && st !== "words" && <Pick label="Format" v={w.h24 ?? w.style === "digital24" ? "24" : "12"} set={(v) => set({ h24: v === "24", style: st })} of={[["12", "12 hour"], ["24", "24 hour"]]} />}
    <Pick label="Time zone" v={w.tz ?? ""} set={(tz) => set({ tz })} of={TZ.map((z) => [z, z ? z.split("/")[1].replace("_", " ") : "This PC"] as const)} />
    <label className="field"><span>Label</span><input value={w.text ?? ""} maxLength={32} placeholder="None" onChange={(e) => set({ text: e.target.value })} /></label>
    {st !== "words" && st !== "kanji" && <Switch label="Show seconds" on={w.seconds ?? (face || st === "orbit")} set={(seconds) => set({ seconds })} />}
    <Switch label="Show the date" on={w.date !== false} set={(date) => set({ date })} />
    <Slide label="Glow" v={w.glow ?? 0} set={(glow) => set({ glow })} /></>;
}
export function Widgets() {
  const { cfg, mons, screen, save, picked, pick, say } = useApp(), [task, setTask] = useState("");
  const w = cfg.widgets.find((x) => x.id === picked), set = (p: Partial<Widget>) => save((c) => { Object.assign(c.widgets.find((x) => x.id === picked)!, p); });
  const add = (type: WidgetType) => { const id = uid("w"); save((c) => { c.widgets.push({ id, type, screen: mons.length > 1 ? screen : "all", x: 0.06, y: Math.min(0.72, 0.12 + (c.widgets.length % 5) * 0.16), scale: 1, color: "#ffffff", style: type === "clock" ? "digital" : STYLES[type]?.[0][0], ...(type === "note" ? { color2: "#ffe08a" } : {}) }); }); pick(id); };
  const photo = async () => {
    const p = await open({ filters: [{ name: "Pictures", extensions: ["jpg", "jpeg", "png", "webp", "avif", "bmp"] }] }); if (typeof p !== "string") return;
    try { await invoke("inspect_paths", { paths: [p] }); const i = await loadImage(url(p)), k = Math.min(1, 1000 / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = i.width * k; c.height = i.height * k; c.getContext("2d")!.drawImage(i, 0, 0, c.width, c.height); set({ image: await invoke<string>("save_asset", { name: uid("f") + "-photo.jpg", data: c.toDataURL("image/jpeg", 0.9).split(",")[1] }) }); } catch (e) { say((e as Error).message); }
  };
  const drop = () => { save((c) => { c.widgets = c.widgets.filter((x) => x.id !== picked); }); pick(""); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!picked || (e.target as HTMLElement).closest("input,select,textarea")) return; const s = e.shiftKey ? 0.02 : 0.004, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
      if (d) { e.preventDefault(); save((c) => { const x = c.widgets.find((q) => q.id === picked)!; x.x = Math.min(0.97, Math.max(0, x.x + d[0])); x.y = Math.min(0.97, Math.max(0, x.y + d[1])); }); } else if (e.key === "Delete") drop();
    }; addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });
  return <>
    <Group title="Add a widget"><div className="kinds">{KINDS.map(([k, n, d]) => <button key={k} onClick={() => add(k)}><b>{n}</b><small>{d}</small></button>)}</div></Group>
    <Group title={w ? KINDS.find((k) => k[0] === w.type)![1] : "On your desktop"} side={w && <button className="quiet" onClick={drop}>Remove</button>}>
      {w ? <>
        {w.type === "clock" && <ClockOptions w={w} set={set} />}
        {(w.type === "hello" || w.type === "countdown" || w.type === "photo") && <label className="field"><span>{w.type === "hello" ? "Your name" : w.type === "photo" ? "Caption" : "Title"}</span><input value={w.text ?? ""} maxLength={48} placeholder={w.type === "countdown" ? "e.g. Semester exams" : ""} onChange={(e) => set({ text: e.target.value })} /></label>}
        {w.type === "countdown" && <label className="field"><span>Date</span><input type="datetime-local" value={w.target ?? ""} onChange={(e) => set({ target: e.target.value })} /></label>}
        {w.type === "note" && <textarea aria-label="Note" rows={3} maxLength={280} placeholder="Write your note" value={w.text ?? ""} onChange={(e) => set({ text: e.target.value })} />}
        {w.type === "photo" && <div className="row"><button onClick={photo}>{w.image ? "Change photo" : "Choose photo"}</button></div>}
        {STYLES[w.type] && <Pick label="Style" v={w.style ?? ""} set={(v) => set({ style: v })} of={STYLES[w.type]!} />}
        <Slide label="Size" v={w.scale} min={0.4} max={2.5} step={0.05} set={(v) => set({ scale: v })} show={Math.round(w.scale * 100) + "%"} />
        {w.type !== "note" && w.type !== "photo" && <Swatches label="Colour" v={w.color} set={(v) => set({ color: v })} of={INK} />}
        {["clock", "note", "calendar", "system"].includes(w.type) && <Swatches label={w.type === "note" ? "Paper" : "Accent"} v={w.color2 ?? "#ffb05c"} set={(v) => set({ color2: v })} of={["#ffb05c", "#ffe08a", "#ff8fb1", "#b9a1ff", "#7cc4ff", "#8fe0b0", "#ffffff"]} />}
        {mons.length > 1 && <Pick label="Show on" v={w.screen} set={(v) => set({ screen: v })} of={[["all", "All screens"], ...mons.map((m, i) => [m.key, `Screen ${i + 1}`] as [string, string])]} />}
        <p className="hint">Drag it in the preview, or nudge with the arrow keys.</p>
      </> : cfg.widgets.length ? <div className="list">{cfg.widgets.map((x) => <button key={x.id} onClick={() => pick(x.id)}>{KINDS.find((k) => k[0] === x.type)![1]}</button>)}</div> : <p className="hint">Nothing here yet. Add a clock to start.</p>}
    </Group>
    <Group title="Tasks">
      <form className="row" onSubmit={(e) => { e.preventDefault(); const t = task.trim(); if (!t) return; save((c) => { c.todos.push({ id: uid("t"), text: t, done: false }); }); setTask(""); }}><input aria-label="New task" placeholder="Add a task" maxLength={120} value={task} onChange={(e) => setTask(e.target.value)} /><button disabled={!task.trim()}>Add</button></form>
      {cfg.todos.map((t) => <div className="task" key={t.id}><label><input type="checkbox" checked={t.done} onChange={() => save((c) => { const x = c.todos.find((q) => q.id === t.id)!; x.done = !x.done; })} /><span className={t.done ? "done" : ""}>{t.text}</span></label><button className="quiet" aria-label={`Delete ${t.text}`} onClick={() => save((c) => { c.todos = c.todos.filter((q) => q.id !== t.id); })}>Delete</button></div>)}
      {cfg.todos.length > 0 && !cfg.widgets.some((x) => x.type === "todo") && <p className="hint">Add the To do widget to see these on your desktop.</p>}
    </Group>
  </>;
}
