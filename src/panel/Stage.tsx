import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp } from "./store";
import { mount, type Handle } from "../lib/wallpaper";
import { WidgetLayer } from "../lib/widgets";
import { invoke, listen } from "../lib/api";
import { still } from "./Wallpapers";
import { itemFor, type Item, type Mon } from "../lib/types";
import { Slide, Pick, Switch } from "./ui";
import { SceneOptions } from "./SceneOptions";

function Screen({ m, k, active, show, seen }: { m: Mon; k: number; active: boolean; show?: Item; seen?(id: string): void }) {
  const { cfg, setScreen, save, picked, pick } = useApp();
  const wall = useRef<HTMLDivElement>(null), over = useRef<HTMLDivElement>(null), h = useRef<Handle | null>(null), layer = useRef<WidgetLayer | null>(null);
  const item = show ?? (itemFor(cfg, m.key) as Item | undefined), [err, setErr] = useState("");
  const env = { fit: cfg.fit, fps: 30, quality: k, volume: 0, muted: true, preview: true, poster: true, track: cfg.settings.motion, place: cfg.settings.weather };
  const id = item ? item.id + item.src + item.opts?.depth : "", W = m.w / m.scale, H = m.h / m.scale;
  useEffect(() => {
    if (!item || !wall.current) return; setErr("");
    const x = (h.current = mount(wall.current, item, env)); x.ready.then(() => { if (h.current === x) seen?.(item.id); }, (e: Error) => { if (h.current === x) setErr(e.message); });
    const vis = () => x.pause(document.hidden); document.addEventListener("visibilitychange", vis);
    return () => { document.removeEventListener("visibilitychange", vis); x.destroy(); h.current = null; };
  }, [id]);
  useEffect(() => { h.current?.env(env); if (item) h.current?.opts(item.opts ?? {}); });
  useEffect(() => { layer.current = new WidgetLayer(over.current!, m.key); return () => layer.current?.clear(); }, [m.key]);
  useEffect(() => { layer.current?.sync(cfg); layer.current?.live.forEach((l, i) => l.el.classList.toggle("picked", i === picked)); });

  const down = (e: React.PointerEvent) => {
    setScreen(m.key);
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-w]"); if (!t) return pick("");
    const wid = t.dataset.w!, w = cfg.widgets.find((x) => x.id === wid)!, r = over.current!.getBoundingClientRect(), sx = e.clientX, sy = e.clientY; pick(wid); e.preventDefault();
    const move = (p: PointerEvent) => {
      const bw = t.offsetWidth * w.scale / W, bh = t.offsetHeight * w.scale / H;
      let x = w.x + (p.clientX - sx) / r.width, y = w.y + (p.clientY - sy) / r.height;
      if (Math.abs(x + bw / 2 - 0.5) < 0.015) x = 0.5 - bw / 2; if (Math.abs(y + bh / 2 - 0.5) < 0.02) y = 0.5 - bh / 2;
      x = Math.min(Math.max(x, 0), Math.max(0, 1 - bw)); y = Math.min(Math.max(y, 0), Math.max(0, 1 - bh));
      save((c) => { Object.assign(c.widgets.find((q) => q.id === wid)!, { x, y }); });
    };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  };
  return (
    <div className={"screen" + (active ? " on" : "")} style={{ width: W * k, height: H * k }} onPointerDown={down}
      onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); h.current?.pointer((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }}>
      <div style={{ width: W, height: H, transform: `scale(${k})`, transformOrigin: "0 0", position: "relative", overflow: "hidden" }}><div ref={wall} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} /><div ref={over} style={{ position: "absolute", inset: 0 }} /></div>
      {err && <p className="screen-err">{err}</p>}
    </div>
  );
}

export function Stage({ choosing, animate }: { choosing: boolean; animate(i: Item): void }) {
  const { cfg, mons, screen, save, setScreen, preview, say, status, paused } = useApp(), [busy, setBusy] = useState(false), [starting, setStarting] = useState(""), [drawn, setDrawn] = useState("");
  const box = useRef<HTMLDivElement>(null), [size, setSize] = useState([0, 0]);
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setSize([e.contentRect.width, e.contentRect.height])); o.observe(box.current!); return () => o.disconnect(); }, []);
  // Lay monitors out as they sit on the desk, in real proportions.
  const x0 = Math.min(...mons.map((m) => m.x)), y0 = Math.min(...mons.map((m) => m.y)), tw = Math.max(...mons.map((m) => m.x + m.w)) - x0, th = Math.max(...mons.map((m) => m.y + m.h)) - y0;
  const f = Math.min(size[0] / tw, size[1] / th) * 0.97 || 0, ox = (size[0] - tw * f) / 2, oy = (size[1] - th * f) / 2;
  const chosen = choosing ? cfg.library.find((i) => i.id === preview) : undefined, current = itemFor(cfg, screen), item = chosen ?? current, fl = item?.opts?.filter ?? {};
  const edit = (g: (i: Item) => void) => save((c) => { const i = c.library.find((x) => x.id === item.id); if (i) { i.opts ??= {}; g(i); } });
  const filt = (n: string) => (v: number) => edit((i) => { i.opts.filter = { ...i.opts.filter, [n]: v }; });
  const scene = item?.kind === "scene", onDesk = !!item && item.id === current?.id && (!!cfg.screens[screen] || !chosen), web = item?.kind === "web", n = mons.findIndex((m) => m.key === screen) + 1;
  const desk = () => { setStarting(item.id); save((c) => { for (const m of c.span ? mons : mons.filter((m) => m.key === screen)) c.screens[m.key] = item.id; }); };
  // "Nothing" waits a little: a wallpaper that was just chosen must not be thrown away before the screen takes it.
  // The preview is running, so the screen can get the same wallpaper ready and start it the moment it is chosen.
  const keys = (cfg.span ? mons : mons.filter((m) => m.key === screen)).map((m) => m.key).join("\n"), ahead = chosen && !onDesk && !web && drawn === chosen.id ? chosen.id : null;
  useEffect(() => { const t = setTimeout(() => invoke("prepare", { id: ahead, keys: keys.split("\n") }).catch(() => {}), ahead ? 350 : 1500); return () => clearTimeout(t); }, [ahead, keys]);
  useEffect(() => () => { invoke("prepare", { id: null, keys: [] }).catch(() => {}); }, []);
  // The screen answers when the new wallpaper is really there.
  const tell = useRef((_: { id: string; key: string; error: string | null }) => {});
  tell.current = (r) => { if (!starting || r.id !== starting || r.key !== (cfg.span ? mons.find((m) => m.primary)?.key ?? screen : screen)) return; setStarting(""); const x = cfg.library.find((i) => i.id === r.id)?.name ?? "It"; say(r.error ? `${x}: ${r.error}` : paused || status ? `${x} is on your desktop, but it stands still because DeskLoom is paused.` : `${x} is on your desktop.`); };
  useEffect(() => { const u = listen<{ id: string; key: string; error: string | null }>("wall-ready", (r) => tell.current(r)); return () => { u.then((f) => f()); }; }, []);
  useEffect(() => { if (!starting) return; const t = setTimeout(() => { say("This wallpaper is slow to start on this PC. It will appear when it is ready."); }, 30000); return () => clearTimeout(t); }, [starting]);
  const play = () => { if (paused) invoke("control", { action: "pause" }); else save((c) => { c.settings.battery = false; }); };
  const lock = async () => {
    setBusy(true); const m = mons.find((x) => x.primary) ?? mons[0];
    try { const d = await still(item, m.w, m.h); await invoke("set_lock_image", { data: d.split(",")[1] }); save((c) => { c.lock = item.id; c.settings.lockSync = false; }); say(`${item.name} is on your lock screen.`); return true; } catch (e) { say(e instanceof Error ? e.message : String(e)); return false; } finally { setBusy(false); }
  };
  return (
    <div className="stage">
      <div className="desk" ref={box}>{f > 0 && mons.map((m) => <div key={m.key} style={{ position: "absolute", left: ox + (m.x - x0) * f, top: oy + (m.y - y0) * f, padding: mons.length > 1 ? 3 : 0 }}><Screen m={m} k={f * m.scale * (mons.length > 1 ? 0.985 : 1)} active={mons.length > 1 && m.key === screen} show={m.key === screen ? chosen : undefined} seen={m.key === screen ? setDrawn : undefined} /></div>)}</div>
      {item && <div className="look">
        <header><h1>{item.name}</h1>{mons.length > 1 && <label className="inline">Screen <select value={screen} onChange={(e) => setScreen(e.target.value)}>{mons.map((m, i) => <option key={m.key} value={m.key}>{i + 1}{m.primary ? " (main)" : ""}</option>)}</select></label>}
          <button className="quiet" onClick={() => edit((i) => { delete i.opts.filter; delete i.opts.rate; })}>Reset look</button></header>
        {choosing && <div className="use"><button className="main" disabled={onDesk} aria-busy={starting === item.id} onClick={desk}>{starting && starting === item.id ? "Starting…" : onDesk ? "On your desktop" : mons.length > 1 && !cfg.span ? `Set on screen ${n}` : "Set as desktop"}</button>
          <button disabled={web || busy} title={web ? "A website can't be a lock screen" : "Windows shows a still picture here"} onClick={lock}>{busy ? "Setting…" : cfg.lock === item.id ? "Set lock screen again" : "Set as lock screen"}</button><button disabled={web || busy || (onDesk && cfg.lock === item.id)} onClick={async () => { desk(); if (await lock()) say(`${item.name} is on your desktop and lock screen.`); }}>Set both</button>
          {item.kind === "image" && <button onClick={() => animate(item)}>Make it move</button>}</div>}
        {choosing && (paused || status) && <div className="still" role="status"><p>{paused ? "Wallpapers stand still because you paused them." : "Wallpapers stand still because this PC runs on battery."}</p><button onClick={play}>{paused ? "Resume" : "Play on battery too"}</button></div>}
        {item && <SceneOptions item={item} edit={edit} />}
        <div className="cols">
          <Slide label="Brightness" v={fl.bright ?? 1} min={0.3} max={1.5} set={filt("bright")} show={Math.round((fl.bright ?? 1) * 100) + "%"} />
          <Slide label="Colour" v={fl.sat ?? 1} max={2} set={filt("sat")} show={Math.round((fl.sat ?? 1) * 100) + "%"} />
          <Slide label="Hue" v={fl.hue ?? 0} min={-180} max={180} step={1} set={filt("hue")} show={(fl.hue ?? 0) + "°"} />
          <Slide label="Blur" v={fl.blur ?? 0} max={30} step={1} set={filt("blur")} show={fl.blur ? fl.blur + " px" : "Off"} />
          {item.kind === "video" && <Slide label="Speed" v={item.opts?.rate ?? 1} min={0.25} max={2} step={0.05} set={(v) => edit((i) => { i.opts.rate = v; })} show={(item.opts?.rate ?? 1) + "×"} />}
          {scene && <Slide label="Depth" v={item.opts.amount ?? 0.5} set={(v) => edit((i) => { i.opts.amount = v; })} />}
        </div>
        {(item.kind === "shader" || item.kind === "living" || scene || web) && <Switch label="Follow the mouse" note={cfg.settings.motion.on ? "Just for this wallpaper" : "Mouse movement is off in Settings"} on={cfg.settings.motion.on && item.opts?.follow !== false} set={(v) => { if (v && !cfg.settings.motion.on) save((c) => { c.settings.motion.on = true; }); edit((i) => { i.opts.follow = v; }); }} />}
        {item.kind === "video" && <Switch label="Sound" note={cfg.settings.muted ? "All sound is off: Mute is on at the top" : undefined} on={!item.opts?.quiet} set={(v) => edit((i) => { i.opts.quiet = !v; })} />}
        {(item.kind === "video" || item.kind === "image" || scene) && <Pick label="Fit" v={cfg.fit} set={(v) => save((c) => { c.fit = v; })} of={[["cover", "Fill"], ["contain", "Whole picture"], ["fill", "Stretch"]]} />}
      </div>}
    </div>
  );
}
