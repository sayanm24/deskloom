// Turns a chosen look into the full set for Windows, and opens the user's own pictures.
import { getOwn, ROLES, setOwn, type OwnPic, type Role } from "./cursors";
import type { Ask } from "./cursorwork";
import { invoke, url } from "./api";
import type { PointerLook } from "./types";

export interface Drawn { px: Uint8ClampedArray; hx: number; hy: number }
interface Job { ask: Ask & { id: number }; done(d: Drawn | null): void; stop?: AbortSignal; soon: boolean }
let team: { w: Worker; job: Job | null }[] = [], next = 1; const queue: Job[] = [];
const feed = () => { for (const t of team) while (!t.job && queue.length) { const at = Math.max(0, queue.findIndex((j) => j.soon)), j = queue.splice(at, 1)[0]; if (j.stop?.aborted) { j.done(null); continue; } t.job = j; t.w.postMessage(j.ask); } };
const start = () => { team = Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 1)) }, () => { const t: { w: Worker; job: Job | null } = { w: new Worker(new URL("./cursorwork.ts", import.meta.url), { type: "module" }), job: null }; t.w.onmessage = (e) => { const j = t.job; t.job = null; j?.done(e.data); feed(); }; t.w.onerror = () => { const j = t.job; t.job = null; j?.done(null); feed(); }; if (getOwn()) t.w.postMessage({ own: getOwn() }); return t; }); };
/** Pictures of one role, one per moment in ps (0..1; undefined is the still one). Null when stopped. `soon` jumps the queue. */
export function drawn(role: Role, look: PointerLook, px: number, ps: (number | undefined)[], stop?: AbortSignal, soon = false): Promise<Drawn | null> { if (!team.length) start(); return new Promise((done) => { queue.push({ ask: { id: next++, role, look, px, ps }, done, stop, soon }); feed(); }); }
export const useOwn = (p: OwnPic | null) => { setOwn(p); team.forEach((t) => t.w.postMessage({ own: p })); };

/** Which roles move: the ones you rest on. The rest stay calm so text and edges are easy to hit. */
const LIVELY: Role[] = ["arrow", "hand", "wait", "work", "help"];
/** Moments and how long each stays, in 1/60 s. */
export function beats(role: Role, look: PointerLook, px: number): { ps: (number | undefined)[]; ticks: number[] } {
  if (role !== "wait" && (!look.anim || !LIVELY.includes(role))) return { ps: [undefined], ticks: [0] };
  const o = look.shape === "own" && role !== "wait" && role !== "hand" ? getOwn() : null, all = o ? o.ms.reduce((a, b) => a + b, 0) : 1600; if (o && o.frames.length < 2 && role === "arrow") return { ps: [undefined], ticks: [0] };
  const loop = o && o.frames.length < 2 ? 1600 : all, tick = px > 128 || loop > 3200 ? 3 : 2, n = Math.min(120, Math.max(2, Math.round((loop * 60) / 1000 / tick))), t = Math.max(tick, Math.round((loop * 60) / 1000 / n)); return { ps: Array.from({ length: n }, (_, i) => i / n), ticks: Array(n).fill(t) };
}
/** Draws all fifteen roles and hands them to Windows as files. Gives back the name of the set, or null when a newer choice replaced this one. */
export async function makeSet(look: PointerLook, scale: number, stop: AbortSignal): Promise<string | null> {
  const px = Math.min(256, Math.max(16, Math.round(look.px * scale)));
  const parts = await Promise.all(ROLES.map(async ([role]) => { const { ps, ticks } = beats(role, look, px), l: Promise<Drawn | null>[] = []; for (let i = 0; i < ps.length; i += 6) l.push(drawn(role, look, px, ps.slice(i, i + 6), stop, true)); const d = await Promise.all(l); return d.some((x) => !x) ? null : { role, px, hx: d[0]!.hx, hy: d[0]!.hy, ticks, d: d as Drawn[] }; }));
  if (stop.aborted) return null; if (parts.some((p) => !p)) throw "The pointer could not be drawn.";
  const list = parts as NonNullable<(typeof parts)[number]>[], head = new TextEncoder().encode(JSON.stringify(list.map(({ d: _, ...p }) => p))), out = new Uint8Array(4 + head.length + list.reduce((a, p) => a + p.d.reduce((s, x) => s + x.px.length, 0), 0));
  new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4); let at = 4 + head.length; for (const p of list) for (const x of p.d) { out.set(x.px, at); at += x.px.length; }
  return invoke<string>("set_pointer", out as never);
}

const MOST = 256, FRAMES = 120;
/** Opens a PNG, GIF, WebP, JPEG, .cur or .ani. hx, hy (0..1) is where a pointer file says it clicks. */
export async function openPicture(b: Uint8Array): Promise<{ pic: OwnPic; hx: number; hy: number }> {
  const is = (at: number, s: string) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0)), small = async (s: ImageBitmapSource, w: number, h: number) => { const k = Math.min(1, MOST / Math.max(w, h)); return createImageBitmap(s, { resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: "high" }); };
  const type = is(0, "GIF8") ? "image/gif" : is(1, "PNG") ? "image/png" : is(0, "RIFF") && is(8, "WEBP") ? "image/webp" : b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : "", frames: ImageBitmap[] = [], ms: number[] = []; let hx = 0, hy = 0;
  if (!type) { if (!(is(0, "RIFF") || (b[0] === 0 && b[1] === 0))) throw "Choose a PNG, GIF, WebP, JPEG, .cur or .ani file.";
    const r = await invoke<{ frames: { w: number; h: number; hx: number; hy: number; png: boolean; data: string }[]; ms: number[] }>("read_pointer", b as never), f0 = r.frames[0]; hx = f0.hx / f0.w; hy = f0.hy / f0.h;
    for (const f of r.frames.slice(0, FRAMES)) { const d = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0)); frames.push(await small(f.png ? new Blob([d], { type: "image/png" }) : new ImageData(new Uint8ClampedArray(d), f.w, f.h), f.w, f.h)); } ms.push(...r.ms.slice(0, FRAMES)); }
  else { const dec = new ImageDecoder({ data: b, type }); await dec.completed; await dec.tracks.ready; const n = dec.tracks.selectedTrack?.frameCount || 1, step = Math.ceil(n / FRAMES);
    for (let i = 0; i < n; i++) { const { image: f } = await dec.decode({ frameIndex: i }), t = Math.max(20, (f.duration ?? 1e5) / 1000); if (i % step) ms[ms.length - 1] += t; else { frames.push(await small(f, f.displayWidth, f.displayHeight)); ms.push(t); } f.close(); } dec.close(); }
  return { pic: { frames, ms, w: frames[0].width, h: frames[0].height }, hx, hy };
}
/** The picture is kept with the app's own files, so size and click point can be changed later. */
export const keepPicture = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return invoke<string>("save_asset", { name: "pointer-own", data: btoa(s) }); };
export async function loadPicture(look: PointerLook) { if (look.pic && !getOwn()) { const r = await fetch(url(look.pic) + (look.pic.startsWith("data:") ? "" : "?" + Date.now())), o = await openPicture(new Uint8Array(await r.arrayBuffer())); useOwn(o.pic); } return getOwn(); }
