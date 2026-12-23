import "@fontsource-variable/rethink-sans";
import "@fontsource-variable/unbounded";
import "@fontsource-variable/caveat";
import "@fontsource-variable/bodoni-moda";
import "@fontsource/silkscreen";
import "@fontsource/share-tech-mono";
import "@fontsource/monoton";
import { clockWidget } from "./clocks";
import "./widgets.css";
import { invoke, url } from "./api";
import type { Config, Widget } from "./types";

type Live = { el: HTMLElement; w: Widget; update(c: Config): void; audio?(b: number[]): void; stop(): void };
const el = (tag: string, cls = "", text = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

const ICON: Record<string, string> = {
  sun: '<circle cx="12" cy="12" r="4.6" fill="#ffc861"/><g stroke="#ffc861" stroke-width="1.7" stroke-linecap="round"><path d="M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.9 1.9M17.2 17.2l1.9 1.9M4.9 19.1l1.9-1.9M17.2 6.8l1.9-1.9"/></g>',
  moon: '<path d="M19 14.5A8 8 0 0 1 9.5 5a8 8 0 1 0 9.500 9.500Z" fill="#dfe6ff"/>',
  part: '<circle cx="8.500" cy="8.500" r="3.800" fill="#ffc861"/><path d="M8 19a4 4 0 0 1-.3-8 5.400 5.400 0 0 1 10.300 1.200A3.500 3.500 0 0 1 17.500 19Z" fill="#eef2fb"/>',
  cloud: '<path d="M7 18.500a4.500 4.500 0 0 1-.4-9 6 6 0 0 1 11.400 1.300A3.900 3.900 0 0 1 17.500 18.500Z" fill="#dbe3f2"/>',
  rain: '<path d="M7 15a4.500 4.500 0 0 1-.4-9 6 6 0 0 1 11.400 1.300A3.900 3.900 0 0 1 17.500 15Z" fill="#cbd6ea"/><path d="M8 17.500l-1 3M12.500 17.500l-1 3M17 17.500l-1 3" stroke="#6fb7ff" stroke-width="1.700" stroke-linecap="round"/>',
  storm: '<path d="M7 14.500a4.500 4.500 0 0 1-.4-9 6 6 0 0 1 11.400 1.300 3.900 3.900 0 0 1-.5 7.700Z" fill="#aebbd4"/><path d="M13 12.500l-3.500 5H12l-1 4.500 4.500-6H13Z" fill="#ffc861"/>',
  snow: '<path d="M7 15a4.500 4.500 0 0 1-.4-9 6 6 0 0 1 11.400 1.300A3.900 3.900 0 0 1 17.500 15Z" fill="#dbe3f2"/><g fill="#fff"><circle cx="8" cy="19" r="1.200"/><circle cx="12.500" cy="20.500" r="1.200"/><circle cx="17" cy="19" r="1.200"/></g>',
  fog: '<g stroke="#dbe3f2" stroke-width="1.900" stroke-linecap="round"><path d="M4 8h13M7 12h13M4 16h11"/></g>',
};
const WMO = (c: number, day: boolean): [string, string] => c === 0 ? [day ? "sun" : "moon", "Clear"] : c <= 2 ? [day ? "part" : "cloud", "Partly cloudy"] : c === 3 ? ["cloud", "Cloudy"]
  : c <= 48 ? ["fog", "Fog"] : c <= 57 ? ["rain", "Drizzle"] : c <= 67 ? ["rain", "Rain"] : c <= 77 ? ["snow", "Snow"] : c <= 82 ? ["rain", "Showers"] : c <= 86 ? ["snow", "Snow showers"] : ["storm", "Thunderstorm"];

// Shared cache so ten widgets still mean one request.
const cache = new Map<string, { at: number; v: Promise<unknown> }>();
function cached<T>(key: string, minutes: number, f: () => Promise<T>): Promise<T> {
  const c = cache.get(key); if (c && Date.now() - c.at < minutes * 60000) return c.v as Promise<T>;
  const v = f(); cache.set(key, { at: Date.now(), v }); v.catch(() => cache.delete(key)); return v;
}
interface Forecast { current: { temperature_2m: number; weather_code: number; is_day: number; relative_humidity_2m: number }; daily: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; weather_code: number[] } }

function weather(w: Widget): Live {
  const e = el("div"); let cfg: Config | null = null;
  const load = async () => {
    if (!cfg) return; const { city, lat, lon } = cfg.settings.weather;
    try {
      const r = await cached(`wx${lat},${lon}`, 20, async () => {
        const x = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day,relative_humidity_2m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=5`);
        if (!x.ok) throw new Error(); return (await x.json()) as Forecast;
      });
      const [ic, label] = WMO(r.current.weather_code, !!r.current.is_day);
      const days = el("div", "days");
      r.daily.time.slice(1).forEach((d, i) => { const c = el("span"); c.append(el("b", "", new Date(d + "T12:00").toLocaleDateString(undefined, { weekday: "short" })), `${Math.round(r.daily.temperature_2m_max[i + 1])}° ${Math.round(r.daily.temperature_2m_min[i + 1])}°`); days.append(c); });
      const svg = el("div"); svg.innerHTML = `<svg viewBox="0 0 24 24" fill="none">${ICON[ic]}</svg>`;
      e.replaceChildren(el("div", "n", Math.round(r.current.temperature_2m) + "°"), svg, el("div", "m", `${label} in ${city}, humidity ${r.current.relative_humidity_2m}%`), days);
    } catch { if (!e.childElementCount) e.replaceChildren(el("div", "m", "Weather will appear when you're online.")); }
  };
  const id = setInterval(load, 5 * 60000);
  return { el: e, w, update: (c) => { cfg = c; load(); }, stop: () => clearInterval(id) };
}

function news(w: Widget): Live {
  const e = el("div"); let cfg: Config | null = null, items: { t: string; l: string }[] = [], at = 0;
  const show = () => { const h = el("h4", "", "Headlines"); e.replaceChildren(h, ...[0, 1, 2, 3].slice(0, items.length).map((i) => { const x = items[(at + i) % items.length], p = el("p", "", x.t); p.dataset.act = "open"; p.dataset.url = x.l; return p; })); };
  const load = async () => {
    if (!cfg) return; const u = cfg.settings.newsUrl;
    try {
      const xml = await cached("news" + u, 15, () => invoke<string>("fetch_feed", { url: u }));
      const doc = new DOMParser().parseFromString(xml, "text/xml");
      items = [...doc.querySelectorAll("item, entry")].slice(0, 16).map((i) => ({ t: i.querySelector("title")?.textContent?.trim() ?? "", l: i.querySelector("link")?.textContent?.trim() || i.querySelector("link")?.getAttribute("href") || "" })).filter((i) => i.t);
      if (!items.length) throw new Error(); show();
    } catch { if (!items.length) e.replaceChildren(el("h4", "", "Headlines"), el("p", "", "No headlines yet. Check the news address in Settings.")); }
  };
  const a = setInterval(load, 5 * 60000), b = setInterval(() => { if (items.length > 4) { at = (at + 4) % items.length; show(); } }, 20000);
  return { el: e, w, update: (c) => { cfg = c; load(); }, stop: () => { clearInterval(a); clearInterval(b); } };
}

function todo(w: Widget): Live {
  const e = el("div");
  return { el: e, w, stop() {}, update: (c) => {
    const rows = c.todos.slice(0, 9).map((t) => { const p = el("p", t.done ? "done" : ""); p.dataset.act = "todo"; p.dataset.id = t.id; p.append(el("i"), el("span", "", t.text)); return p; });
    e.replaceChildren(el("h4", "", "To do"), ...(rows.length ? rows : [el("p", "", "Add tasks from the Widgets tab.")]));
  } };
}

function visualizer(w: Widget): Live {
  const e = el("div"), c = document.createElement("canvas"), ring = w.style === "ring";
  c.width = ring ? 760 : 1240; c.height = ring ? 760 : 360; e.append(c); const g = c.getContext("2d")!;
  const draw = (b: number[]) => {
    const { width: W, height: H } = c, n = b.length; g.clearRect(0, 0, W, H); g.fillStyle = g.strokeStyle = w.color; g.lineCap = "round";
    if (ring) { g.save(); g.translate(W / 2, H / 2); const R = 205; for (let i = 0; i < n * 2; i++) { const v = b[i < n ? i : n * 2 - 1 - i], a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2; g.lineWidth = 7; g.beginPath(); g.moveTo(Math.cos(a) * R, Math.sin(a) * R); g.lineTo(Math.cos(a) * (R + 4 + v * 160), Math.sin(a) * (R + 4 + v * 160)); g.stroke(); } g.restore(); }
    else if (w.style === "wave") { g.lineWidth = 7; g.lineJoin = "round"; for (const s of [1, -1]) { g.globalAlpha = s > 0 ? 1 : 0.4; g.beginPath(); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * (W - 20) + 10, y = H / 2 - s * b[i] * H * 0.45; if (!i) g.moveTo(x, y); else { const px = ((i - 1) / (n - 1)) * (W - 20) + 10, py = H / 2 - s * b[i - 1] * H * 0.45; g.bezierCurveTo((px + x) / 2, py, (px + x) / 2, y, x, y); } } g.stroke(); } g.globalAlpha = 1; }
    else { const s = W / n; for (let i = 0; i < n; i++) { const h = Math.max(6, b[i] * H); g.beginPath(); g.roundRect(i * s + s * 0.18, H - h, s * 0.64, h, 6); g.fill(); } }
  };
  draw(Array.from({ length: 48 }, (_, i) => 0.05 + 0.05 * Math.sin(i * 0.6) ** 2));
  return { el: e, w, update() {}, audio: draw, stop() {} };
}

const plain = (w: Widget, draw: (e: HTMLElement, c: Config) => void, every = 0): Live => {
  const e = el("div"); let cfg: Config | null = null; const run = () => { if (cfg) draw(e, cfg); }, id = every ? setInterval(run, every) : 0;
  return { el: e, w, update: (c) => { cfg = c; run(); }, stop: () => clearInterval(id) };
};
const calendar = (w: Widget) => { let day = ""; return plain(w, (e) => {
  const n = new Date(), k = n.toDateString(); if (k === day) return; day = k; const y = n.getFullYear(), m = n.getMonth(), g = el("div", "g"), first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  for (const x of ["M", "T", "W", "T", "F", "S", "S"]) g.append(el("span", "n", x)); for (let i = 0; i < first; i++) g.append(el("span")); for (let i = 1; i <= days; i++) g.append(el("span", i === n.getDate() ? "on" : "", String(i)));
  e.replaceChildren(el("h4", "", n.toLocaleDateString("en-GB", { month: "long", year: "numeric" })), g);
}, 30000); };
const countdown = (w: Widget) => plain(w, (e) => {
  const t = w.target ? new Date(w.target).getTime() : NaN, m = el("div", "m", w.text || "Pick a date in the Widgets tab"), n = el("div", "n"); if (isNaN(t)) return e.replaceChildren(n, m);
  const s = Math.max(0, Math.floor((t - Date.now()) / 1000)), v: [number, string][] = s >= 86400 ? [[Math.floor(s / 86400), "days"], [Math.floor(s / 3600) % 24, "h"], [Math.floor(s / 60) % 60, "m"]] : [[Math.floor(s / 3600), "h"], [Math.floor(s / 60) % 60, "m"], [s % 60, "s"]];
  if (!s) n.textContent = "Today!"; else for (const [a, b] of v) n.append(String(a), el("small", "", b)); e.replaceChildren(n, m);
}, 1000);
const note = (w: Widget) => plain(w, (e) => { e.textContent = w.text || "Write something in the Widgets tab"; });
const photo = (w: Widget) => { let had = ""; return plain(w, (e) => { if (had === "x") return; had = "x"; const i = new Image(); if (w.image) i.src = url(w.image); else { i.width = 260; i.height = 200; i.alt = ""; i.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="260" height="200"><rect width="260" height="200" fill="#d8deee"/></svg>'); } e.replaceChildren(i, el("p", "", w.text || (w.image ? "" : "Choose a photo"))); }); };
const system = (w: Widget) => plain(w, async (e) => {
  const s = await cached("sys", 0.03, () => invoke<{ cpu: number; mem: number; battery: number | null; charging: boolean }>("system_stats")).catch(() => null); if (!s) return;
  const rows: [string, number][] = [["CPU", s.cpu], ["Memory", s.mem]]; if (s.battery != null) rows.push([s.charging ? "Charging" : "Battery", s.battery]);
  if (e.childElementCount !== rows.length) e.replaceChildren(...rows.map(() => { const d = el("div"), u = el("u"); u.append(el("i")); d.append(el("b"), u, el("span")); return d; }));
  rows.forEach(([n, v], i) => { const d = e.children[i]; d.children[0].textContent = n; (d.querySelector("i") as HTMLElement).style.width = v + "%"; d.children[2].textContent = v + "%"; });
}, 2000);
const music = (w: Widget) => { let known = "", art = ""; return plain(w, async (e) => {
  const s = await invoke<{ title: string; artist: string; playing: boolean; art: string | null } | null>("now_playing", { known }).catch(() => null), k = s ? s.title + "|" + s.artist : ""; if (k !== known) { known = k; art = s?.art ?? ""; }
  const a = el("div", "a"); if (art) a.style.backgroundImage = `url("${art}")`; else a.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" opacity=".6"><path d="M9 4l11-2v13.500a3 3 0 1 1-2-2.800V6.500l-7 1.300v9.700a3 3 0 1 1-2-2.800Z"/></svg>';
  const c = el("div", "c"); for (const [cmd, d] of [["track-back", "M6 5h2.500v14H6zM20 5v14L9.500 12z"], ["play", s?.playing ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M7 4.500v15L20 12z"], ["track-next", "M15.500 5H18v14h-2.500zM4 5v14l10.500-7z"]]) { const b = el("div"); b.dataset.act = "media"; b.dataset.cmd = cmd; b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`; c.append(b); }
  e.replaceChildren(a, el("b", "", s?.title || "Nothing playing"), el("span", "", s?.artist || "Play a song in any app"), c);
}, 2000); };
const hello = (w: Widget) => { let last = ""; return plain(w, (e) => { const h = new Date().getHours(), g = h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 22 ? "Good evening" : "Good night", s = w.text ? `${g}, ${w.text}` : g; if (s === last) return; last = s; e.replaceChildren(s, el("small", "", new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }))); }, 20000); };
const clock = (w: Widget): Live => ({ w, update() {}, ...clockWidget(w) });

const KIND: Record<string, (w: Widget) => Live> = { clock, weather, news, todo, visualizer, calendar, countdown, note, photo, system, music, hello };
/** Everything except where it sits: a change here means the widget is rebuilt. */
const sign = (w: Widget) => JSON.stringify({ ...w, x: 0, y: 0, scale: 0 });
const make = (w: Widget): Live => {
  const l = (KIND[w.type] ?? note)(w); if (w.color2) l.el.style.setProperty("--c2", w.color2);
  l.el.classList.add("w", "w-" + w.type); if (w.style && w.type === "visualizer") l.el.classList.add(w.style); l.el.dataset.w = w.id; return l;
};

/** Keeps the widgets inside `host` in step with the saved settings. */
export class WidgetLayer {
  live = new Map<string, Live>();
  constructor(private host: HTMLElement, private screen: string) {}
  sync(c: Config) {
    const want = c.widgets.filter((w) => w.screen === "all" || w.screen === this.screen);
    for (const [id, l] of this.live) if (!want.some((w) => w.id === id && sign(w) === sign(l.w))) { l.stop(); l.el.remove(); this.live.delete(id); }
    for (const w of want) {
      let l = this.live.get(w.id); if (!l) { l = make(w); this.live.set(w.id, l); this.host.append(l.el); } l.w = w; l.update(c);
      Object.assign(l.el.style, { left: w.x * 100 + "%", top: w.y * 100 + "%", transform: `scale(${w.scale})` }); l.el.style.setProperty("--c", w.color);
    }
  }
  audio(b: number[]) { for (const l of this.live.values()) l.audio?.(b); }
  clear() { for (const l of this.live.values()) { l.stop(); l.el.remove(); } this.live.clear(); }
}
