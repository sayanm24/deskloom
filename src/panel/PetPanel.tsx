import { useEffect, useRef, useState } from "react";
import { useApp } from "./store";
import { petFace, petInfo, PETS, PET_COLORS, PetView, TRY } from "../lib/petart";
import { petCfg } from "../lib/types";
import { invoke } from "../lib/api";
import { Group, Pick, Slide, Swatches, Switch } from "./ui";

const SIZES: [string, number][] = [["Small", 0.5], ["Medium", 0.8], ["Large", 1.25], ["Huge", 2], ["Streamer", 3]];
export function Pet() {
  const { cfg, save, say } = useApp(), e = cfg.extras, set = (p: Partial<typeof e>) => save((x) => { Object.assign(x.extras, p); }), box = useRef<HTMLDivElement>(null), v = useRef<PetView | null>(null), info = petInfo(e.petKind);
  useEffect(() => { v.current ??= new PetView(box.current!); v.current.set(petCfg(cfg)); });
  useEffect(() => { // try it out: this preview reacts while the panel is open
    const k = (d: boolean) => (x: KeyboardEvent) => { if (!(d && x.repeat)) v.current?.key(x.keyCode === 16 ? (x.location === 2 ? 161 : 160) : x.keyCode, x.keyCode < 78, d); }, m = (d: boolean) => (x: MouseEvent) => v.current?.mouse(x.button === 2 ? 1 : x.button === 1 ? 2 : 0, d), mv = (x: MouseEvent) => { v.current?.over(x.clientX, x.clientY); v.current?.move(x.clientX / innerWidth, x.clientY / innerHeight); };
    const l: [string, (x: never) => void][] = [["keydown", k(true)], ["keyup", k(false)], ["mousedown", m(true)], ["mouseup", m(false)], ["mousemove", mv]]; l.forEach(([n, f]) => addEventListener(n, f as never)); return () => { l.forEach(([n, f]) => removeEventListener(n, f as never)); v.current?.destroy(); v.current = null; };
  }, []);
  const [link, setLink] = useState(""), [bg, setBg] = useState(""), key = e.petDesk !== "none", lap = e.petDesk === "laptop";
  useEffect(() => { if (e.petStream) invoke<string>("stream_link").then(setLink).catch(() => setLink("")); }, [e.petStream]);
  const [tried, setTried] = useState(-1);
  const text = (label: string, k: "petName" | "petLeft" | "petRight" | "petTired" | "petWoken", hint: string, max = 16) => <label className="field"><span>{label}</span><input value={e[k]} maxLength={max} placeholder={hint} onChange={(x) => set({ [k]: x.target.value })} /></label>;
  return <>
    <Group title="Desk pet">
      <Switch label="Show the pet on my desktop" note="Drag it anywhere. Scroll over it to resize it." on={e.pet} set={(pet) => set({ pet })} />
      <div ref={box} className="petbox" />
      {e.petFeelings && <div className="tries" role="group" aria-label="Try a feeling">{TRY.map(([m, n, when], i) => <button key={m} title={when} onClick={() => { setTried(i); v.current?.mind.show(m); }}>{n}</button>)}</div>}
      {e.petFeelings && <p className="hint">{tried < 0 ? "Press a feeling to see it, and when it happens by itself." : `${TRY[tried][1]}: ${TRY[tried][2]}`}</p>}
      <div className="pets">{PETS.map((p) => <button key={p.id} aria-pressed={p.id === e.petKind} onClick={() => set({ petKind: p.id, petColor: "" })}><span dangerouslySetInnerHTML={{ __html: petFace(p.id, p.id === e.petKind ? e.petColor : "") }} /><small>{p.what}</small></button>)}</div>
      <Swatches label="Colour" v={e.petColor || info.color} set={(petColor) => set({ petColor })} of={PET_COLORS} />
      <Pick label="Size" v={(SIZES.find(([, s]) => Math.abs(s - e.petSize) < 0.01)?.[0] ?? "") as string} set={(n) => set({ petSize: SIZES.find(([k]) => k === n)![1] })} of={SIZES.map(([n]) => [n, n] as const)} />
      <Slide label="Exact size" v={e.petSize} min={0.35} max={4} step={0.05} set={(petSize) => set({ petSize })} show={Math.round(e.petSize * 100) + "%"} />
      {text("Name", "petName", info.name, 24)}
      <Switch label="Show the name" on={e.petShowName} set={(petShowName) => set({ petShowName })} />
    </Group>
    <Group title="Its desk">
      <Pick label="Desk" v={e.petDesk} set={(petDesk) => set({ petDesk })} of={[["keyboard", "Keyboard"], ["laptop", "Laptop"], ["gaming", "Gaming"], ["none", "Nothing"]]} />
      {(key || e.petMouse) && !lap && <Pick label="Turned towards" v={e.petFace ? "pet" : "me"} set={(x) => set({ petFace: x === "pet" })} of={[["pet", "The pet"], ["me", "Me"]]} />}
      <Swatches label="Desk colour" v={e.petAccent || "#ff9f6b"} set={(petAccent) => set({ petAccent })} of={PET_COLORS} />
      {key && <Switch label="Light up the exact keys" note="Turn this off when you share your screen or type a password. Then random keys light up instead. Keys are never saved or sent anywhere." on={e.petExact} set={(petExact) => set({ petExact })} />}
      {!lap && <Switch label="Mouse" note="Follows your mouse and shows each click." on={e.petMouse} set={(petMouse) => set({ petMouse })} />}
      {(e.petMouse || lap) && <>{text("Left click says", "petLeft", "Nothing")}{text("Right click says", "petRight", "Nothing")}</>}
    </Group>
    <Group title="Feelings">
      <Switch label="Let the pet react" note="Stroke its head, tickle its tummy, circle it with the pointer. Type too long and it wants a break. Wake it with typing and it gets cross. It counts words but never reads them, and only knows save, search and delete by their keys." on={e.petFeelings} set={(petFeelings) => set({ petFeelings })} />
      {e.petFeelings && <><Slide label="How lively" v={e.petLively} set={(petLively) => set({ petLively })} />
        <Switch label="Let it talk" on={e.petTalk} set={(petTalk) => set({ petTalk })} />
        <Switch label="Give your pet a heart" note="It feels your music: headbangs to rage, dances to pop, celebrates with dhak and dhol, jumps when the beat drops, nods to calm songs, goes soft with sad ones, and sings along. When you talk on the microphone, it talks too. DeskLoom never opens your microphone, it only sees how loud it is while another app uses it. Nothing is recorded." on={e.petMusic} set={(petMusic) => set({ petMusic })} />
        {e.petMusic && <Switch label="Long hair for rage music" on={e.petHair} set={(petHair) => set({ petHair })} />}
        <Switch label="Bedtime reminders" note="By this PC's clock: heavy, swimming eyes from 11 at night, a reminder after 12, asleep from 1, and a scolding from 2 till 5." on={e.petBedtime} set={(petBedtime) => set({ petBedtime })} />
        <Slide label="Patience" v={e.petPatience} min={20} max={400} step={10} set={(petPatience) => set({ petPatience })} show={`${e.petPatience} words`} />
        {e.petTalk && <>{text("When it needs a break", "petTired", "Stop writing! I need some rest.", 60)}{text("When you wake it", "petWoken", "Hey! I was sleeping!", 60)}</>}</>}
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
