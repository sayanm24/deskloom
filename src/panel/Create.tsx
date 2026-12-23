import { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { inTauri, invoke, url } from "../lib/api";
import { loadImage, mount, type Handle } from "../lib/wallpaper";
import { autoDepth, brush, depthFrom } from "../lib/depth";
import { uid, type Item, type Motion, type Opts, type Particles } from "../lib/types";
import { useApp } from "./store";
import { Group, Pick, Slide } from "./ui";

const START: Opts = { amount: 0.5, focus: 0.35, motion: "sway", speed: 1, particles: "none", density: 0.5, beat: 0, shimmer: 0 };
async function chooseImage(): Promise<{ src: string; name: string } | null> {
  if (inTauri) { const p = await open({ filters: [{ name: "Pictures", extensions: ["jpg", "jpeg", "png", "webp", "avif", "bmp"] }] }); if (typeof p !== "string") return null; const [f] = await invoke<{ path: string; name: string }[]>("inspect_paths", { paths: [p] }); return { src: f.path, name: f.name }; }
  return new Promise((ok) => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => { const f = i.files?.[0]; ok(f ? { src: URL.createObjectURL(f), name: f.name.replace(/\.\w+$/, "") } : null); }; i.click(); });
}

export function Create({ done, from }: { done(): void; from?: Item }) {
  const { save, say, mons, screen, setPreview } = useApp();
  const host = useRef<HTMLDivElement>(null), view = useRef<HTMLCanvasElement>(null), h = useRef<Handle | null>(null), depth = useRef<HTMLCanvasElement | null>(null), undo = useRef<ImageData[]>([]);
  const [img, setImg] = useState<HTMLImageElement | null>(null), [name, setName] = useState(""), [o, setO] = useState<Opts>(START), [tool, setTool] = useState<"off" | "near" | "far">("off"), [size, setSize] = useState(0.08), [busy, setBusy] = useState(false);
  const m = mons.find((x) => x.key === screen) ?? mons[0], ratio = m ? m.w / m.h : 16 / 9, painting = tool !== "off";
  useEffect(() => { if (from) take({ src: from.src, name: from.name + ", moving" }); }, []);
  const load = async () => { const f = await chooseImage(); if (f) take(f); };
  const take = async (f: { src: string; name: string }) => { try { const i = await loadImage(url(f.src)); undo.current = []; depth.current = autoDepth(i); setO(START); setTool("off"); setName(f.name); setImg(i); } catch (e) { say((e as Error).message); } };
  const loadDepth = async () => { const f = await chooseImage(); if (f && img) try { keep(); depth.current = depthFrom(await loadImage(url(f.src)), img); push(); } catch (e) { say((e as Error).message); } };
  useEffect(() => {
    if (!img || !host.current) return;
    const x = (h.current = mount(host.current, { id: "new", name: "", kind: "scene", src: img.src, thumb: "", rot: true, opts: o }, { fit: "cover", fps: 60, quality: 1, volume: 0, muted: true }, () => depth.current ?? undefined));
    x.ready.catch((e: Error) => say(e.message)); return () => { x.destroy(); h.current = null; };
  }, [img]);
  // While painting, hold the camera still so the brush lands where you point.
  const push = () => { h.current?.opts(painting ? { ...o, motion: "none", amount: 0, shimmer: 0, particles: "none" } : o); show(); };
  useEffect(push, [o, tool]);
  const keep = () => { const d = depth.current; if (d) { undo.current.push(d.getContext("2d")!.getImageData(0, 0, d.width, d.height)); if (undo.current.length > 20) undo.current.shift(); } };
  const show = () => { const v = view.current, d = depth.current; if (!v || !d || !img) return; v.width = 640; v.height = Math.round(640 / ratio); const k = Math.max(v.width / img.width, v.height / img.height); v.getContext("2d")!.drawImage(d, (v.width - img.width * k) / 2, (v.height - img.height * k) / 2, img.width * k, img.height * k); };
  const paint = (e: React.PointerEvent) => {
    if (!painting || !depth.current || !img) return; const r = e.currentTarget.getBoundingClientRect(), k = Math.max(r.width / img.width, r.height / img.height);
    brush(depth.current, ((e.clientX - r.left - r.width / 2) / (img.width * k)) + 0.5, ((e.clientY - r.top - r.height / 2) / (img.height * k)) + 0.5, size * r.width / (img.width * k), tool === "near" ? 1 : 0); show();
  };
  const finish = async () => {
    if (!img || !depth.current) return; setBusy(true);
    try {
      const id = uid("s"), k = Math.min(1, 3840 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = img.width * k; c.height = img.height * k; c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const thumb = await h.current!.snapshot(384, 216), b = (s: string) => s.split(",")[1];
      const src = await invoke<string>("save_asset", { name: id + "-picture.jpg", data: b(c.toDataURL("image/jpeg", 0.93)) }), dep = await invoke<string>("save_asset", { name: id + "-depth.jpg", data: b(depth.current.toDataURL("image/jpeg", 0.95)) });
      const item: Item = { id, name: name.trim() || "My wallpaper", kind: "scene", src, thumb, rot: true, opts: { ...o, depth: dep, audio: (o.beat ?? 0) > 0 } };
      save((x) => { x.library.push(item); }); setPreview(id); say(`${item.name} is saved. Choose where to use it.`); done();
    } catch (e) { say(`Could not save: ${e instanceof Error ? e.message : e}`); } finally { setBusy(false); }
  };
  const S = (k: keyof Opts, label: string, max = 1) => <Slide label={label} v={(o[k] as number) ?? 0} max={max} set={(v) => setO({ ...o, [k]: v })} />;
  return <>
    <div className="stage"><div className="desk">
      {img ? <div className={"canvas" + (painting ? " paint" : "")} style={{ aspectRatio: ratio }} onPointerDown={(e) => { if (painting) { e.currentTarget.setPointerCapture(e.pointerId); keep(); paint(e); } }} onPointerUp={() => painting && h.current?.opts({ ...o, motion: "none", amount: 0, particles: "none" })}
        onPointerMove={(e) => { if (painting) { if (e.buttons) paint(e); } else { const r = e.currentTarget.getBoundingClientRect(); h.current?.pointer((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); } }}><div ref={host} style={{ position: "absolute", inset: 0 }} /><canvas ref={view} className="depth" hidden={!painting} /></div>
        : <button className="empty" onClick={load}><b>Choose a picture</b><span>A clear subject in front of a background works best.</span></button>}
    </div>{img && <p className="hint">{painting ? "White is close, black is far. Paint over parts that move the wrong way." : "Move your mouse over the picture to see the depth."}</p>}</div>
    <div className="pane">{!img ? <Group title="Make a picture move"><p className="hint">DeskLoom splits a still picture into near and far, then moves a camera through it. Add snow, petals or embers, and let the music push the zoom. Everything is made on this PC.</p></Group> : <>
      <Group title="Movement" side={<button className="quiet" onClick={load}>Change picture</button>}>
        <Pick<Motion> label="Camera" v={o.motion!} set={(v) => setO({ ...o, motion: v })} of={[["none", "Mouse only"], ["sway", "Sway"], ["orbit", "Orbit"], ["drift", "Drift"], ["breathe", "Breathe"]]} />
        {S("amount", "Depth")}{S("focus", "Still point")}<Slide label="Speed" v={o.speed!} min={0.2} max={2.5} step={0.05} set={(v) => setO({ ...o, speed: v })} show={o.speed + "×"} />{S("shimmer", "Heat haze")}{S("beat", "Music zoom")}
      </Group>
      <Group title="In the air"><Pick<Particles> label="Add" v={o.particles!} set={(v) => setO({ ...o, particles: v })} of={[["none", "Nothing"], ["snow", "Snow"], ["rain", "Rain"], ["petals", "Petals"], ["embers", "Embers"], ["fireflies", "Fireflies"], ["dust", "Dust"], ["bubbles", "Bubbles"]]} />{o.particles !== "none" && S("density", "Amount")}</Group>
      <Group title="Fix the depth">
        <Pick<"off" | "near" | "far"> label="Brush" v={tool} set={setTool} of={[["off", "Off"], ["near", "Bring closer"], ["far", "Push back"]]} />
        {painting && <Slide label="Brush size" v={size} min={0.02} max={0.25} step={0.005} set={setSize} />}
        <div className="row"><button onClick={() => { const u = undo.current.pop(); if (u && depth.current) { depth.current.width = u.width; depth.current.height = u.height; depth.current.getContext("2d")!.putImageData(u, 0, 0); push(); } }}>Undo</button><button onClick={() => { keep(); depth.current = autoDepth(img); push(); }}>Start over</button><button onClick={loadDepth}>Load depth map</button></div>
      </Group>
      <form className="row save" onSubmit={(e) => { e.preventDefault(); finish(); }}><input aria-label="Name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /><button className="main" disabled={busy}>{busy ? "Saving…" : "Save to library"}</button></form>
    </>}</div>
  </>;
}
