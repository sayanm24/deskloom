import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useApp } from "./store";
import { inTauri } from "../lib/api";
import { COLORS, design, FINISHES, getOwn, lookOf, ROLES, type Role } from "../lib/cursors";
import { DESIGNS, GROUPS } from "../lib/cursorart";
import { drawn, keepPicture, loadPicture, makeSet, openPicture, useOwn as giveOwn } from "../lib/pointerset";
import { CLICKS, Trails, TRAILS } from "../lib/trails";
import type { PointerLook } from "../lib/types";
import { Group, Pick, Slide, Swatches, Switch } from "./ui";

const calm = matchMedia("(prefers-reduced-motion:reduce)"), dpr = () => Math.min(2, devicePixelRatio || 1), LOOP = 1.6;
/** Calls f every frame while the element is on screen. */
function useFrames(box: RefObject<HTMLElement | null>, f: (t: number) => void) {
  const g = useRef(f); g.current = f;
  useEffect(() => { let raf = 0; const run = (t: number) => { g.current(t / 1000); raf = requestAnimationFrame(run); }, o = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) raf = requestAnimationFrame(run); }); o.observe(box.current!); return () => { o.disconnect(); cancelAnimationFrame(raf); }; }, [box]);
}
interface Sheet { c: HTMLCanvasElement; n: number; px: number; hx: number; hy: number }
/** All moments of one role side by side on one canvas; the still one first, the rest when they are ready. */
function useSheet(role: Role, look: PointerLook, px: number, n: number, soon = false) {
  const s = useRef<Sheet | null>(null), key = JSON.stringify([role, look, px, n]);
  useEffect(() => {
    const stop = new AbortController(), sheet = (k: number) => { const c = document.createElement("canvas"); c.width = px * k; c.height = px; return c; };
    drawn(role, look, px, [undefined], stop.signal, true).then(async (d) => {
      if (!d || stop.signal.aborted) return; const c = sheet(1); c.getContext("2d")!.putImageData(new ImageData(d.px as never, px, px), 0, 0); s.current = { c, n: 1, px, hx: d.hx, hy: d.hy };
      if (n < 2 || calm.matches || !(look.anim || role === "wait")) return; const all = sheet(n), g = all.getContext("2d")!, jobs: Promise<unknown>[] = [];
      for (let i = 0; i < n; i += 6) { const ps = Array.from({ length: Math.min(6, n - i) }, (_, j) => (i + j) / n); jobs.push(drawn(role, look, px, ps, stop.signal, soon).then((r) => { if (!r) throw 0; ps.forEach((_, j) => g.putImageData(new ImageData(r.px.slice(j * px * px * 4, (j + 1) * px * px * 4) as never, px, px), (i + j) * px, 0)); })); }
      await Promise.all(jobs); if (!stop.signal.aborted) s.current = { c: all, n, px, hx: d.hx, hy: d.hy };
    }).catch(() => {});
    return () => stop.abort();
  }, [key]); // eslint-disable-line
  return s;
}
const paint = (g: CanvasRenderingContext2D, s: Sheet, x: number, y: number, t: number) => g.drawImage(s.c, Math.floor((t / LOOP) * s.n) % s.n * s.px, 0, s.px, s.px, Math.round(x), Math.round(y), s.px, s.px);

/** A pointer gliding in its own small space, so its movement shows before it is chosen. */
function Glide({ look, w = 104, h = 92, size = 64, soon = false }: { look: PointerLook; w?: number; h?: number; size?: number; soon?: boolean }) {
  const r = useRef<HTMLCanvasElement>(null), d = dpr(), s = useSheet("arrow", look, Math.round(size * d), 32, soon), from = useRef(Math.random() * 20);
  useFrames(r, (t) => { const g = r.current!.getContext("2d")!, k = s.current; g.clearRect(0, 0, w * d, h * d); if (!k) return; const a = calm.matches ? 0 : 1, u = t * 0.9 + from.current; paint(g, k, ((w - size) / 2 + Math.sin(u) * 9 * a) * d, ((h - size) / 2 + Math.sin(u * 2) * 5 * a) * d, t); });
  return <canvas ref={r} width={w * d} height={h * d} style={{ width: w, height: h }} />;
}
function RolePic({ role, look }: { role: Role; look: PointerLook }) {
  const r = useRef<HTMLCanvasElement>(null), d = dpr(), px = Math.round(44 * d), s = useSheet(role, look, px, role === "wait" || role === "work" ? 32 : 1);
  useFrames(r, (t) => { const g = r.current!.getContext("2d")!; if (s.current) { g.clearRect(0, 0, px, px); paint(g, s.current, 0, 0, t); } }); return <canvas ref={r} width={px} height={px} style={{ width: 44, height: 44 }} />;
}

const ZONES: [Role, string][] = [["hand", "A link"], ["text", "Some text"], ["wait", "Busy"], ["work", "Working"], ["help", "Help"], ["cross", "Precision"], ["move", "Move"], ["we", "Width"], ["nwse", "Corner"], ["no", "Not allowed"]];
/** A place to try everything. Left alone, it plays by itself. In the app the real Windows pointer is used over it; in a browser it is drawn. */
function Try({ look }: { look: PointerLook }) {
  const { cfg, mons } = useApp(), trail = cfg.extras.trail, box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null), fx = useRef<Trails | null>(null), d = devicePixelRatio || 1;
  const [role, setRole] = useState<Role>("arrow"), mouse = useRef<{ x: number; y: number } | null>(null), size = Math.round(look.px * (inTauri ? (mons[0]?.scale ?? 1) : d)), s = useSheet(role, look, Math.min(256, size), 48, true), demo = useRef({ t: 0, hit: 0 });
  useEffect(() => { try { fx.current ??= new Trails(cv.current!, d); } catch { fx.current = null; } }, [d]);
  useEffect(() => { fx.current?.set(trail); }, [trail]);
  useFrames(box, (t) => {
    const b = box.current!, W = Math.round(b.clientWidth * d), H = Math.round(b.clientHeight * d), c = top.current!; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } fx.current?.fit(W, H);
    const g = c.getContext("2d")!; g.clearRect(0, 0, W, H); let m = mouse.current; const dm = demo.current, real = !!m && inTauri; if (dm.t && t - dm.t > 0.2) fx.current?.lift();
    if (!m) { const u = t * 0.62; m = { x: W * (0.5 + 0.37 * Math.sin(u)), y: H * (0.36 + 0.2 * Math.sin(u * 2.3 + 0.6)) }; if (calm.matches) m = { x: W / 2, y: H / 3 }; else if (t - dm.hit > 2.4) { dm.hit = t; fx.current?.click(m.x, m.y); } }
    dm.t = t; if (real) return; // over the app's own window the real pointer and the real trail are there
    if (!calm.matches || mouse.current) fx.current?.move(m.x, m.y); const k = s.current; if (k) paint(g, k, m.x - k.hx, m.y - k.hy, t);
  });
  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) * d, y: (e.clientY - r.top) * d }; };
  return <div ref={box} className={"try" + (inTauri ? "" : " fake")} onPointerMove={(e) => { mouse.current = at(e); setRole(((e.target as HTMLElement).closest<HTMLElement>("[data-role]")?.dataset.role as Role) ?? "arrow"); }} onPointerLeave={() => { mouse.current = null; setRole("arrow"); fx.current?.lift(); }} onPointerDown={(e) => { const p = at(e); if (!inTauri) fx.current?.click(p.x, p.y, e.button === 2 ? 1 : 0); }} onContextMenu={(e) => e.preventDefault()}>
    <canvas ref={cv} /><canvas ref={top} /><div>{ZONES.map(([r, n]) => <span key={r} data-role={r} style={{ cursor: ROLES.find((x) => x[0] === r)![2] }}>{n}</span>)}</div>
  </div>;
}

/** Click on the picture to say which spot does the clicking. */
function Spot({ look, set }: { look: PointerLook; set(p: Partial<PointerLook>): void }) {
  const r = useRef<HTMLCanvasElement>(null), S = 220, d = dpr(), t0 = useRef(0);
  useFrames(r, (t) => { const o = getOwn(), g = r.current!.getContext("2d")!; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, S, S); if (!o) return; const k = S / Math.max(o.w, o.h), w = o.w * k, h = o.h * k, all = o.ms.reduce((a, b) => a + b, 0); let m = look.anim ? ((t - t0.current) * 1000) % all : 0, i = 0; while (i < o.ms.length - 1 && m >= o.ms[i]) m -= o.ms[i++];
    g.imageSmoothingEnabled = !look.sharp; g.imageSmoothingQuality = "high"; g.drawImage(o.frames[i], (S - w) / 2, (S - h) / 2, w, h); const x = (look.hx ?? 0) * S, y = (look.hy ?? 0) * S; for (const [c, l] of [["rgb(10 14 28/.75)", 4], ["#fff", 1.6]] as const) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.arc(x, y, 7, 0, 7); g.moveTo(x - 14, y); g.lineTo(x - 3, y); g.moveTo(x + 3, y); g.lineTo(x + 14, y); g.moveTo(x, y - 14); g.lineTo(x, y - 3); g.moveTo(x, y + 3); g.lineTo(x, y + 14); g.stroke(); } });
  return <canvas ref={r} className="clickspot" width={S * d} height={S * d} style={{ width: S, height: S }} role="img" aria-label="Your picture. Click to set the click point." onPointerDown={(e) => { const b = e.currentTarget.getBoundingClientRect(), v = (n: number) => Math.min(0.999, Math.max(0, n)); set({ hx: v((e.clientX - b.left) / b.width), hy: v((e.clientY - b.top) / b.height) }); }} />;
}

const FRESH: PointerLook = { ...lookOf(DESIGNS[0]), px: 32, anim: true };
export function Pointers() {
  const { cfg, save, say, mons } = useApp(), e = cfg.extras, now = e.cursor;
  // Settings from 0.3 only have a label like "classic|solid|#ffffff|32".
  const [look, setLook] = useState<PointerLook>(() => { if (now?.look) return now.look; const [s, f, c, p] = (now?.label ?? "").split("|"); return s ? { ...lookOf(design(s)), finish: f, a: c, px: +p || 32, anim: false } : FRESH; });
  const on = now ? look.shape : "", [tab, setTab] = useState<string>(() => (now?.look?.shape === "own" ? "own" : now ? design(look.shape).group : "classic")), [busy, setBusy] = useState(false), [own, setOwn] = useState(!!getOwn()), run = useRef<AbortController | null>(null), wait = useRef(0), file = useRef<HTMLInputElement>(null);
  const put = useCallback((l: PointerLook) => { // only the newest choice is finished; a dragged colour makes many
    clearTimeout(wait.current); run.current?.abort(); const stop = (run.current = new AbortController()); setBusy(true);
    wait.current = window.setTimeout(() => makeSet(l, mons[0]?.scale ?? 1, stop.signal).then((stamp) => { if (stamp && !stop.signal.aborted) { save((x) => { x.extras.cursor = { stamp, look: l }; }); setBusy(false); } }).catch((m) => { if (!stop.signal.aborted) { setBusy(false); say(String(m)); } }), 140);
  }, [mons, save, say]);
  useEffect(() => { if (look.shape === "own") loadPicture(look).then((o) => setOwn(!!o)).catch(() => say("Your pointer picture could not be opened. Choose it again.")); return () => { clearTimeout(wait.current); }; }, []); // eslint-disable-line
  const set = (p: Partial<PointerLook>, apply = !!now) => { const l = { ...look, ...p }; setLook(l); if (apply) put(l); };
  const back = () => { clearTimeout(wait.current); run.current?.abort(); setBusy(false); save((x) => { x.extras.cursor = null; }); };
  const load = async (f?: File) => { if (!f) return; if (f.size > 12e6) return say("That file is too big for a pointer. Choose one under 12 MB."); try { const b = new Uint8Array(await f.arrayBuffer()), o = await openPicture(b); giveOwn(o.pic); setOwn(true); set({ shape: "own", pic: await keepPicture(b), hx: o.hx, hy: o.hy, sharp: Math.max(o.pic.w, o.pic.h) <= 48 }, true); } catch (m) { say(typeof m === "string" ? m : "That picture could not be opened."); } };
  const d = design(look.shape), mine = look.shape === "own", plain = !mine && look.finish === d.look[0] && look.a === d.look[1] && look.b === d.look[2], t = e.trail, tr = (p: Partial<typeof t>) => save((x) => { Object.assign(x.extras.trail, p); });
  const shown = DESIGNS.filter((x) => x.group === tab), kind = TRAILS.find((x) => x[0] === t.kind) ?? TRAILS[0];
  return <>
    <Group title="Mouse pointer" side={now ? <button className="quiet" onClick={back}>Back to Windows pointer</button> : <span className="count">{DESIGNS.length} designs</span>}>
      <Try look={look} />
      <div className="tabs" role="tablist" aria-label="Pointer designs">{[...GROUPS, ["own", "My picture"] as const].map(([id, n]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{n}</button>)}</div>
      {tab === "own" ? <div className="ownpic">
        {own ? <Spot look={look} set={(p) => set({ ...p, shape: "own" }, true)} /> : <button className="empty" onClick={() => file.current!.click()}><b>Choose a picture</b><span>PNG, GIF, .cur or .ani</span></button>}
        {own && <div><p className="hint">Click on the picture where the pointer should click.</p><Switch label="Keep pixels sharp" note="For pixel art." on={!!look.sharp} set={(sharp) => set({ sharp, shape: "own" }, true)} /><div className="row"><button onClick={() => file.current!.click()}>Choose another</button>{!(on === "own") && <button className="main" onClick={() => set({ shape: "own" }, true)}>Use it</button>}</div></div>}
        <input ref={file} type="file" hidden accept=".png,.gif,.webp,.jpg,.jpeg,.cur,.ani" onChange={(x) => { load(x.target.files?.[0]); x.target.value = ""; }} />
      </div> : <div className="cursors">{shown.map((s) => { const sel = on === s.id; return <button key={s.id} aria-pressed={sel} onClick={() => set(lookOf(s, look), true)}><Glide look={sel ? { ...look, px: 32 } : lookOf(s, { anim: look.anim })} soon={sel} /><small>{s.name}</small></button>; })}</div>}
      <Pick label="Finish" v={look.finish} set={(finish) => set({ finish })} of={FINISHES} />
      <Swatches label="Colour" v={look.a} set={(a) => set({ a })} of={COLORS} />
      <Swatches label="Second" v={look.b} set={(b) => set({ b })} of={COLORS} />
      <Pick label="Size" v={String(look.px)} set={(v) => set({ px: +v })} of={[["32", "Normal"], ["48", "Large"], ["64", "Extra large"], ["96", "Huge"]]} />
      <Pick label="Motion" v={look.anim ? "on" : "off"} set={(v) => set({ anim: v === "on" })} of={[["off", "Still"], ["on", "Animated"]]} />
      {!plain && !mine && <button className="key" onClick={() => set({ finish: d.look[0], a: d.look[1], b: d.look[2] })}>Back to its own colours</button>}
      <div className="setrow" aria-busy={busy}>{ROLES.map(([r, n]) => <figure key={r}><RolePic role={r} look={look} /><figcaption>{n}</figcaption></figure>)}</div>
      <p className="hint">{busy ? "Drawing the whole set…" : now ? "Every Windows pointer matches. Quitting DeskLoom brings your own pointers back." : "Choose a design and every Windows pointer changes with it."}</p>
    </Group>
    <Group title="Trail and clicks">
      <Pick label="Trail" v={t.kind} set={(k) => { const o = TRAILS.find((x) => x[0] === k)!; tr({ kind: k, ...(o[2] && { color: o[2], color2: o[3] }) }); }} of={TRAILS.map((x) => [x[0] as string, x[1] as string] as const)} />
      <Pick label="Clicks" v={t.click} set={(click) => tr({ click })} of={CLICKS.map((x) => [x[0] as string, x[1] as string] as const)} />
      {(t.kind !== "none" || t.click !== "none") && <>
        {(kind[2] || t.click !== "none") && <><Swatches label="Colour" v={t.color} set={(color) => tr({ color })} of={COLORS} /><Swatches label="Second" v={t.color2} set={(color2) => tr({ color2 })} of={COLORS} /></>}
        {t.kind !== "none" && <Slide label="Length" v={t.length} set={(length) => tr({ length })} />}<Slide label="Size" v={t.size} set={(size) => tr({ size })} /><Slide label="Amount" v={t.amount} set={(amount) => tr({ amount })} />
        <p className="hint">Hidden in games and fullscreen apps, and asleep while the mouse is still.</p></>}
    </Group>
  </>;
}
