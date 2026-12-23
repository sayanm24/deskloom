import { useEffect, useRef, useState } from "react";
import { useApp } from "./store";
import { COLORS, COUNT, cursorSet, drawCursor, FINISHES, SHAPES } from "../lib/cursors";
import { petFace, petInfo, PETS, PET_COLORS, PetView } from "../lib/petart";
import { petCfg } from "../lib/types";
import { invoke } from "../lib/api";
import { Group, Pick, Slide, Swatches, Switch } from "./ui";

function Pic({ s, f, c, px = 40 }: { s: string; f: string; c: string; px?: number }) {
  const r = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const g = r.current!.getContext("2d")!; g.clearRect(0, 0, px * 2, px * 2); g.drawImage(drawCursor(s, f, c, px * 2), 0, 0); }, [s, f, c, px]);
  return <canvas ref={r} width={px * 2} height={px * 2} style={{ width: px, height: px }} />;
}
function Pet() {
  const { cfg, save, say } = useApp(), e = cfg.extras, set = (p: Partial<typeof e>) => save((x) => { Object.assign(x.extras, p); }), box = useRef<HTMLDivElement>(null), v = useRef<PetView | null>(null), info = petInfo(e.petKind);
  useEffect(() => { v.current ??= new PetView(box.current!); v.current.set(petCfg(cfg)); });
  useEffect(() => { // try it out: this preview reacts while the panel is open
    const k = (d: boolean) => (x: KeyboardEvent) => { if (!(d && x.repeat)) v.current?.key(x.keyCode === 16 ? (x.location === 2 ? 161 : 160) : x.keyCode, x.keyCode < 78, d); }, m = (d: boolean) => (x: MouseEvent) => v.current?.mouse(x.button === 2 ? 1 : x.button === 1 ? 2 : 0, d), mv = (x: MouseEvent) => v.current?.move(x.clientX / innerWidth, x.clientY / innerHeight);
    const l: [string, (x: never) => void][] = [["keydown", k(true)], ["keyup", k(false)], ["mousedown", m(true)], ["mouseup", m(false)], ["mousemove", mv]]; l.forEach(([n, f]) => addEventListener(n, f as never)); return () => l.forEach(([n, f]) => removeEventListener(n, f as never));
  }, []);
  const [link, setLink] = useState(""), [bg, setBg] = useState(""), key = !["none"].includes(e.petDesk);
  useEffect(() => { if (e.petStream) invoke<string>("stream_link").then(setLink).catch(() => setLink("")); }, [e.petStream]);
  const text = (label: string, k: "petName" | "petLeft" | "petRight" | "petTired" | "petWoken", hint: string, max = 16) => <label className="field"><span>{label}</span><input value={e[k]} maxLength={max} placeholder={hint} onChange={(x) => set({ [k]: x.target.value })} /></label>;
  return <>
    <Group title="Desk pet">
      <Switch label="Show the pet on my desktop" note="Drag it anywhere. Scroll over it to resize it." on={e.pet} set={(pet) => set({ pet })} />
      <div ref={box} className="petbox" onMouseMove={(x) => v.current?.over(x.clientX, x.clientY)} />
      <div className="pets">{PETS.map((p) => <button key={p.id} aria-pressed={p.id === e.petKind} onClick={() => set({ petKind: p.id, petColor: "" })}><span dangerouslySetInnerHTML={{ __html: petFace(p.id, p.id === e.petKind ? e.petColor : "") }} /><small>{p.what}</small></button>)}</div>
      <Swatches label="Colour" v={e.petColor || info.color} set={(petColor) => set({ petColor })} of={PET_COLORS} />
      <Pick label="Size" v={(SIZES.find(([, s]) => Math.abs(s - e.petSize) < 0.01)?.[0] ?? "") as string} set={(n) => set({ petSize: SIZES.find(([k]) => k === n)![1] })} of={SIZES.map(([n]) => [n, n] as const)} />
      <Slide label="Exact size" v={e.petSize} min={0.35} max={4} step={0.05} set={(petSize) => set({ petSize })} show={Math.round(e.petSize * 100) + "%"} />
      {text("Name", "petName", info.name, 24)}
      <Switch label="Show the name" on={e.petShowName} set={(petShowName) => set({ petShowName })} />
    </Group>
    <Group title="Its desk">
      <Pick label="Desk" v={e.petDesk} set={(petDesk) => set({ petDesk })} of={[["keyboard", "Keyboard"], ["laptop", "Laptop"], ["gaming", "Gaming"], ["none", "Nothing"]]} />
      {(e.petDesk === "keyboard" || e.petDesk === "gaming" || e.petMouse) && e.petDesk !== "laptop" && <Pick label="Turned towards" v={e.petFace ? "pet" : "me"} set={(x) => set({ petFace: x === "pet" })} of={[["pet", "The pet"], ["me", "Me"]]} />}
      <Swatches label="Desk colour" v={e.petAccent || "#ff9f6b"} set={(petAccent) => set({ petAccent })} of={PET_COLORS} />
      {key && <Switch label="Light up the exact keys" note="Turn this off when you share your screen or type a password. Then random keys light up instead. Keys are never saved or sent anywhere." on={e.petExact} set={(petExact) => set({ petExact })} />}
      <Switch label="Mouse" note="Follows your mouse and shows each click." on={e.petMouse} set={(petMouse) => set({ petMouse })} />
      {e.petMouse && <>{text("Left click says", "petLeft", "Nothing")}{text("Right click says", "petRight", "Nothing")}</>}
    </Group>
    <Group title="Feelings">
      <Switch label="Let the pet react" note="Stroke its head and it loves it. Type too long and it wants a break. Wake it with typing and it gets cross." on={e.petFeelings} set={(petFeelings) => set({ petFeelings })} />
      {e.petFeelings && <><Slide label="Patience" v={e.petPatience} min={20} max={400} step={10} set={(petPatience) => set({ petPatience })} show={`${e.petPatience} words`} />
        {text("When it needs a break", "petTired", "Stop writing! I need some rest.", 60)}{text("When you wake it", "petWoken", "Hey! I was sleeping!", 60)}</>}
      <Slide label="Falls asleep after" v={e.petNap} min={20} max={900} step={10} set={(petNap) => set({ petNap })} show={e.petNap < 120 ? `${e.petNap} s` : `${Math.round(e.petNap / 60)} min`} />
    </Group>
    <Group title="For streamers">
      <Switch label="Send the pet to OBS" note="Gives you a link for a Browser source with a see-through background. It works only on this PC, and the pet doesn't need to be on your desktop." on={e.petStream} set={(petStream) => set({ petStream })} />
      {e.petStream && <><Pick label="Background" v={bg} set={setBg} of={[["", "See-through"], ["00ff00", "Green"], ["0000ff", "Blue"]]} />
        <label className="field"><span>Link</span><input readOnly value={link ? link + (bg ? "?bg=" + bg : "") : "Starting…"} onFocus={(x) => x.target.select()} /></label>
        <div className="row"><button disabled={!link} onClick={() => { navigator.clipboard.writeText(link + (bg ? "?bg=" + bg : "")); say("Link copied. In OBS: Sources, +, Browser, paste it, then set 1280 × 1000."); }}>Copy link</button></div>
        <Switch label="Show the real keys on stream" note="Off: viewers see random keys. On: anyone watching can read what you type, passwords too." on={e.petStreamKeys} set={(petStreamKeys) => set({ petStreamKeys })} /></>}
    </Group>
  </>;
}
const SIZES: [string, number][] = [["Small", 0.5], ["Medium", 0.8], ["Large", 1.25], ["Huge", 2], ["Streamer", 3]];
export function Extras() {
  const { cfg, save } = useApp(), e = cfg.extras, was = (e.cursor?.label ?? "").split("|");
  const [f, setF] = useState(was[1] || "solid"), [c, setC] = useState(was[2] || "#ff9f6b"), [px, setPx] = useState(was[3] || "32");
  const cur = e.cursor ? was[0] : "", put = (s: string, F = f, C = c, P = px) => save((x) => { x.extras.cursor = cursorSet(s, F, C, +P); });
  return <>
    <Pet />
    <Group title="Mouse pointer" side={e.cursor ? <button className="quiet" onClick={() => save((x) => { x.extras.cursor = null; })}>Back to Windows pointer</button> : <span className="count">{COUNT} combinations</span>}>
      <div className="cursors">{SHAPES.map((s) => <button key={s.id} aria-pressed={cur === s.id} onClick={() => put(s.id)}><Pic s={s.id} f={f} c={c} /><small>{s.name}</small></button>)}</div>
      <Pick label="Finish" v={f} set={(v) => { setF(v); if (cur) put(cur, v); }} of={FINISHES} />
      <Swatches label="Colour" v={c} set={(v) => { setC(v); if (cur) put(cur, f, v); }} of={COLORS} />
      <Pick label="Size" v={px} set={(v) => { setPx(v); if (cur) put(cur, f, c, v); }} of={[["32", "Normal"], ["48", "Large"], ["64", "Extra large"]]} />
    </Group>
    <Group title="Taskbar">
      <Switch label="Scroll on the taskbar to change volume" on={e.taskbarVolume} set={(v) => save((x) => { x.extras.taskbarVolume = v; })} />
      <Switch label="Double-click empty taskbar to hide desktop icons" on={e.taskbarIcons} set={(v) => save((x) => { x.extras.taskbarIcons = v; })} />
      <div className="row"><button onClick={() => invoke("control", { action: "icons" })}>Show or hide icons now</button></div>
    </Group>
  </>;
}
