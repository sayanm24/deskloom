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
  const { cfg, save } = useApp(), e = cfg.extras, set = (p: Partial<typeof e>) => save((x) => { Object.assign(x.extras, p); }), box = useRef<HTMLDivElement>(null), v = useRef<PetView | null>(null), info = petInfo(e.petKind);
  useEffect(() => { v.current ??= new PetView(box.current!); v.current.set(petCfg(cfg)); });
  useEffect(() => { // try it out: this preview reacts while the panel is open
    const k = (d: boolean) => (x: KeyboardEvent) => { if (!(d && x.repeat)) v.current?.key(x.keyCode === 16 ? (x.location === 2 ? 161 : 160) : x.keyCode, x.keyCode < 78, d); }, m = (d: boolean) => (x: MouseEvent) => v.current?.mouse(x.button === 2 ? 1 : x.button === 1 ? 2 : 0, d), mv = (x: MouseEvent) => v.current?.move(x.clientX / innerWidth, x.clientY / innerHeight);
    const l: [string, (x: never) => void][] = [["keydown", k(true)], ["keyup", k(false)], ["mousedown", m(true)], ["mouseup", m(false)], ["mousemove", mv]]; l.forEach(([n, f]) => addEventListener(n, f as never)); return () => l.forEach(([n, f]) => removeEventListener(n, f as never));
  }, []);
  return <Group title="Typing pet">
    <Switch label="Show the pet on my desktop" note="Drag it anywhere. It falls asleep after a minute." on={e.pet} set={(pet) => set({ pet })} />
    <div ref={box} className="petbox" />
    <div className="pets">{PETS.map((p) => <button key={p.id} aria-pressed={p.id === e.petKind} onClick={() => set({ petKind: p.id, petColor: "" })}><span dangerouslySetInnerHTML={{ __html: petFace(p.id, p.id === e.petKind ? e.petColor : "") }} /><small>{p.what}</small></button>)}</div>
    <Swatches label="Colour" v={e.petColor || info.color} set={(petColor) => set({ petColor })} of={PET_COLORS} />
    <Slide label="Size" v={e.petSize} min={0.4} max={2} step={0.05} set={(petSize) => set({ petSize })} show={Math.round(e.petSize * 100) + "%"} />
    <label className="field"><span>Name</span><input value={e.petName} maxLength={24} placeholder={info.name} onChange={(x) => set({ petName: x.target.value })} /></label>
    <Switch label="Show the name" on={e.petShowName} set={(petShowName) => set({ petShowName })} />
    <Switch label="Keyboard" on={e.petKeyboard} set={(petKeyboard) => set({ petKeyboard })} />
    {e.petKeyboard && <Switch label="Light up the exact keys" note="Turn this off when you share your screen or type a password. Then random keys light up instead. Keys are never saved or sent anywhere." on={e.petExact} set={(petExact) => set({ petExact })} />}
    <Switch label="Mouse" note="Follows your mouse and shows each click." on={e.petMouse} set={(petMouse) => set({ petMouse })} />
    {e.petMouse && <><label className="field"><span>Left click says</span><input value={e.petLeft} maxLength={16} placeholder="Nothing" onChange={(x) => set({ petLeft: x.target.value })} /></label><label className="field"><span>Right click says</span><input value={e.petRight} maxLength={16} placeholder="Nothing" onChange={(x) => set({ petRight: x.target.value })} /></label></>}
  </Group>;
}
export function Extras() {
  const { cfg, save } = useApp(), e = cfg.extras, was = (e.cursor?.label ?? "").split("|");
  const [f, setF] = useState(was[1] || "solid"), [c, setC] = useState(was[2] || "#ff9f6b"), [px, setPx] = useState(was[3] || "32");
  const cur = e.cursor ? was[0] : "", put = (s: string, F = f, C = c, P = px) => save((x) => { x.extras.cursor = cursorSet(s, F, C, +P); });
  return <>
    <Group title="Mouse pointer" side={e.cursor ? <button className="quiet" onClick={() => save((x) => { x.extras.cursor = null; })}>Back to Windows pointer</button> : <span className="count">{COUNT} combinations</span>}>
      <div className="cursors">{SHAPES.map((s) => <button key={s.id} aria-pressed={cur === s.id} onClick={() => put(s.id)}><Pic s={s.id} f={f} c={c} /><small>{s.name}</small></button>)}</div>
      <Pick label="Finish" v={f} set={(v) => { setF(v); if (cur) put(cur, v); }} of={FINISHES} />
      <Swatches label="Colour" v={c} set={(v) => { setC(v); if (cur) put(cur, f, v); }} of={COLORS} />
      <Pick label="Size" v={px} set={(v) => { setPx(v); if (cur) put(cur, f, c, v); }} of={[["32", "Normal"], ["48", "Large"], ["64", "Extra large"]]} />
    </Group>
    <Pet />
    <Group title="Taskbar">
      <Switch label="Scroll on the taskbar to change volume" on={e.taskbarVolume} set={(v) => save((x) => { x.extras.taskbarVolume = v; })} />
      <Switch label="Double-click empty taskbar to hide desktop icons" on={e.taskbarIcons} set={(v) => save((x) => { x.extras.taskbarIcons = v; })} />
      <div className="row"><button onClick={() => invoke("control", { action: "icons" })}>Show or hide icons now</button></div>
    </Group>
  </>;
}
