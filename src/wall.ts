import { invoke, listen } from "./lib/api";
import { mount, type Env, type Handle } from "./lib/wallpaper";
import { WidgetLayer } from "./lib/widgets";
import { itemFor, type Config, type Item, type Mon } from "./lib/types";

const stage = document.getElementById("stage")!, overlay = document.getElementById("widgets")!;
let cfg: Config, mon: Mon, all: Mon[], cur: Handle | null = null, shown: Handle | null = null, sig = "", optSig = "", paused = false, layer: WidgetLayer;
let lockTimer = 0;
/** The wallpaper that is being looked at in the panel, made ready here so that it starts at once when it is chosen. */
let next: { sig: string; h: Handle; timer: number } | null = null;

const env = (): Env => ({ fit: cfg.fit, fps: cfg.settings.fps, quality: cfg.settings.quality, volume: cfg.settings.volume, muted: cfg.settings.muted || !mon.primary && cfg.span, track: cfg.settings.motion, place: cfg.settings.weather });

/** In span mode every monitor shows its own slice of one big picture. */
function frame() {
  const s = stage.style;
  if (!cfg.span || all.length < 2) { s.cssText = "position:absolute;inset:0;overflow:hidden"; return; }
  const x0 = Math.min(...all.map((m) => m.x)), y0 = Math.min(...all.map((m) => m.y)), x1 = Math.max(...all.map((m) => m.x + m.w)), y1 = Math.max(...all.map((m) => m.y + m.h)), k = mon.scale;
  s.cssText = `position:absolute;overflow:hidden;left:${(x0 - mon.x) / k}px;top:${(y0 - mon.y) / k}px;width:${(x1 - x0) / k}px;height:${(y1 - y0) / k}px`;
}

const sigOf = (i: Item) => [i.id, i.src, i.opts?.depth].join("|");
function prepare(id: string | null) {
  const item = id && cfg.library.find((i) => i.id === id), s = item ? sigOf(item) : ""; if (next && next.sig === s) return;
  if (next) { clearTimeout(next.timer); next.h.destroy(); next = null; }
  if (!item || item.kind === "web" || s === sig || paused) return;
  const h = mount(stage, item, { ...env(), hold: true }); h.el.parentElement!.style.opacity = "0"; h.ready.catch(() => { if (next?.h === h) prepare(null); });
  next = { sig: s, h, timer: window.setTimeout(() => prepare(null), 180000) };
}

function show(force = false) {
  frame();
  const item = cfg.span ? itemFor(cfg, all.find((m) => m.primary)?.key ?? mon.key) : itemFor(cfg, mon.key);
  if (!item) return;
  const s = sigOf(item), os = JSON.stringify(item.opts);
  if (force || s !== sig) {
    // One that is replaced before it could appear goes away at once; the one on the screen stays until the new one is there.
    if (cur !== shown) cur?.destroy();
    const old = shown; sig = s; optSig = os;
    const got = !force && next?.sig === s ? next : null; if (got) { clearTimeout(got.timer); next = null; } else prepare(null);
    const h = (cur = got?.h ?? mount(stage, item, { ...env(), poster: !old })), wrap = h.el.parentElement!; if (got) { h.opts(item.opts); h.env(env()); stage.append(wrap); }
    wrap.style.opacity = old ? "0" : "1"; wrap.style.transition = "opacity .5s";
    const done = () => { if (cur !== h) return; wrap.style.opacity = "1"; h.pause(paused); shown = h; if (old !== h) setTimeout(() => old?.destroy(), 550); };
    const tell = (error: string | null) => { if (cur === h) invoke("wall_ready", { id: item.id, key: mon.key, error }).catch(() => {}); };
    h.ready.then(() => { done(); tell(null); syncLock(h); }, (e: Error) => { done(); tell(e.message); const p = document.createElement("p"); p.textContent = `${item.name}: ${e.message}`; p.style.cssText = "position:absolute;inset:auto 0 12%;text-align:center;color:#cdd5e6;font:18px 'Rethink Sans Variable',sans-serif"; wrap.append(p); });
  } else { cur?.env(env()); if (os !== optSig) { optSig = os; cur?.opts(item.opts); } }
}

function syncLock(h: Handle) {
  clearTimeout(lockTimer);
  if (!cfg.settings.lockSync || !mon.primary) return;
  lockTimer = window.setTimeout(async () => { const d = await h.snapshot(mon.w, mon.h).catch(() => ""); if (d && cur === h) invoke("set_lock_image", { data: d.split(",")[1] }).catch(() => {}); }, 1500);
}

(async () => {
  // Listen first: a message that comes while the first wallpaper starts must not get lost.
  let on = false, stop: boolean | null = null, fresh: Config | null = null;
  await Promise.all([
    listen<Config>("config", (c) => { if (!on) { fresh = c; return; } const lock = c.settings.lockSync && !cfg.settings.lockSync; cfg = c; show(); layer.sync(c); if (lock && cur) syncLock(cur); }),
    listen<Mon[]>("monitors", (m) => { all = m; if (on) frame(); }),
    listen<boolean>("paused", (p) => { stop = p; if (on) { paused = p; if (p) prepare(null); cur?.pause(p); } }),
    listen<{ id: string | null; keys: string[] }>("prepare", (p) => { if (on) prepare(p.keys.includes(mon.key) ? p.id : null); }),
  ]);
  const i = await invoke<{ wall: { mon: Mon; paused: boolean } | null; all: Mon[]; config: Config }>("wall_info");
  if (!i.wall) return;
  cfg = fresh ?? i.config; mon = i.wall.mon; all = i.all.length ? i.all : [mon]; paused = stop ?? i.wall.paused; on = true;
  layer = new WidgetLayer(overlay, mon.key);
  show(); layer.sync(cfg);
  stage.addEventListener("remount", () => setTimeout(() => show(true), 500));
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
