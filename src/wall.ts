import { invoke, listen } from "./lib/api";
import { mount, type Env, type Handle } from "./lib/wallpaper";
import { WidgetLayer } from "./lib/widgets";
import { itemFor, type Config, type Mon } from "./lib/types";

const stage = document.getElementById("stage")!, overlay = document.getElementById("widgets")!;
let cfg: Config, mon: Mon, all: Mon[], cur: Handle | null = null, sig = "", optSig = "", paused = false, layer: WidgetLayer;
let lockTimer = 0;

const env = (): Env => ({ fit: cfg.fit, fps: cfg.settings.fps, quality: cfg.settings.quality, volume: cfg.settings.volume, muted: cfg.settings.muted || !mon.primary && cfg.span, track: cfg.settings.motion, place: cfg.settings.weather });

/** In span mode every monitor shows its own slice of one big picture. */
function frame() {
  const s = stage.style;
  if (!cfg.span || all.length < 2) { s.cssText = "position:absolute;inset:0;overflow:hidden"; return; }
  const x0 = Math.min(...all.map((m) => m.x)), y0 = Math.min(...all.map((m) => m.y)), x1 = Math.max(...all.map((m) => m.x + m.w)), y1 = Math.max(...all.map((m) => m.y + m.h)), k = mon.scale;
  s.cssText = `position:absolute;overflow:hidden;left:${(x0 - mon.x) / k}px;top:${(y0 - mon.y) / k}px;width:${(x1 - x0) / k}px;height:${(y1 - y0) / k}px`;
}

function show(force = false) {
  frame();
  const item = cfg.span ? itemFor(cfg, all.find((m) => m.primary)?.key ?? mon.key) : itemFor(cfg, mon.key);
  if (!item) return;
  const s = [item.id, item.src, item.opts?.depth].join("|"), os = JSON.stringify(item.opts);
  if (force || s !== sig) {
    const old = cur; sig = s; optSig = os;
    const h = (cur = mount(stage, item, env())); const wrap = h.el.parentElement!;
    wrap.style.opacity = "0"; wrap.style.transition = "opacity .7s";
    const done = () => { if (cur !== h) return; wrap.style.opacity = "1"; h.pause(paused); setTimeout(() => old?.destroy(), 750); };
    h.ready.then(() => { done(); syncLock(h); }, (e: Error) => { done(); const p = document.createElement("p"); p.textContent = `${item.name}: ${e.message}`; p.style.cssText = "position:absolute;inset:auto 0 12%;text-align:center;color:#cdd5e6;font:18px 'Rethink Sans Variable',sans-serif"; wrap.append(p); });
  } else { cur?.env(env()); if (os !== optSig) { optSig = os; cur?.opts(item.opts); } }
}

function syncLock(h: Handle) {
  clearTimeout(lockTimer);
  if (!cfg.settings.lockSync || !mon.primary) return;
  lockTimer = window.setTimeout(async () => { const d = await h.snapshot(mon.w, mon.h).catch(() => ""); if (d && cur === h) invoke("set_lock_image", { data: d.split(",")[1] }).catch(() => {}); }, 1500);
}

(async () => {
  const i = await invoke<{ wall: { mon: Mon; paused: boolean } | null; all: Mon[]; config: Config }>("wall_info");
  if (!i.wall) return;
  cfg = i.config; mon = i.wall.mon; all = i.all.length ? i.all : [mon]; paused = i.wall.paused;
  layer = new WidgetLayer(overlay, mon.key);
  show(); layer.sync(cfg);
  stage.addEventListener("remount", () => setTimeout(() => show(true), 500));
  await listen<Config>("config", (c) => { const lock = c.settings.lockSync && !cfg.settings.lockSync; cfg = c; show(); layer.sync(c); if (lock && cur) syncLock(cur); });
  await listen<Mon[]>("monitors", (m) => { all = m; frame(); });
  await listen<boolean>("paused", (p) => { paused = p; cur?.pause(p); });
  await listen<number[]>("audio", (b) => { cur?.audio(b); layer.audio(b); });
  await listen<{ x: number; y: number; click: boolean; on: boolean }>("cursor", (c) => {
    const t0 = cfg.settings.motion; if (t0.on) { if (t0.desktopOnly && !c.on) cur?.pointer(0.5, 0.5); else cur?.pointer(c.x, c.y); }
    if (!c.click) return;
    const t = (document.elementFromPoint(c.x * innerWidth, c.y * innerHeight) as HTMLElement | null)?.closest<HTMLElement>("[data-act]");
    if (t?.dataset.act === "todo") invoke("toggle_todo", { id: t.dataset.id });
    if (t?.dataset.act === "media") invoke("control", { action: t.dataset.cmd });
    if (t?.dataset.act === "open" && t.dataset.url) invoke("open_url", { url: t.dataset.url });
  });
})();
