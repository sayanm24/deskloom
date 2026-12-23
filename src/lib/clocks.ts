import type { Widget } from "./types";
export const CLOCKS: [string, string][] = [["digital", "Clean"], ["stack", "Stacked"], ["bold", "Bold"], ["flip", "Flip cards"], ["neon", "Neon"], ["lcd", "LCD"], ["pixel", "Pixel"], ["elegant", "Elegant"], ["script", "Handwritten"], ["words", "In words"], ["kanji", "Kanji"], ["bengali", "Bengali"], ["analog", "Hands"], ["roman", "Roman"], ["orbit", "Rings"], ["bar", "Day bar"]];
export const TZ = ["", "Asia/Kolkata", "Asia/Tokyo", "Asia/Seoul", "Asia/Singapore", "Asia/Dubai", "Europe/London", "Europe/Berlin", "America/New_York", "America/Los_Angeles", "Australia/Sydney"];
interface T { h: number; m: number; s: number; date: string; day: string }
const fmts = new Map<string, Intl.DateTimeFormat>();
function now(tz?: string): T {
  const k = tz || ""; let f = fmts.get(k);
  if (!f) { const o: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", weekday: "long", day: "numeric", month: "long" }; f = new Intl.DateTimeFormat("en-GB", tz ? { ...o, timeZone: tz } : o); fmts.set(k, f); }
  const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value])); return { h: +p.hour, m: +p.minute, s: +p.second, date: `${p.weekday}, ${p.day} ${p.month}`, day: p.weekday };
}
const N = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "quarter", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const num = (n: number) => n <= 20 ? N[n] : "twenty-" + N[n - 20];
export function words(h: number, m: number) { const H = (x: number) => N[x % 12]; if (!m) return h % 12 ? `${H(h)} o'clock` : h ? "noon" : "midnight"; if (m === 30) return `half past ${H(h)}`; const a = m < 30 ? m : 60 - m, t = a === 15 ? "quarter" : num(a) + (a % 5 ? a === 1 ? " minute" : " minutes" : ""); return `${t} ${m < 30 ? "past" : "to"} ${H(m < 30 ? h : h + 1)}`; }
const K = "〇一二三四五六七八九"; export const kanji = (n: number) => n < 10 ? K[n] : (n >= 20 ? K[Math.floor(n / 10)] : "") + "十" + (n % 10 ? K[n % 10] : "");
const bn = (s: string) => s.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[+d]);
const p2 = (n: number) => String(n).padStart(2, "0");
const svg = (s: string, w = 280) => `<svg width="${w}" height="${w}" viewBox="0 0 280 280">${s}</svg>`;
const ROMAN = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

export function clockWidget(w: Widget) {
  const e = document.createElement("div"), style = w.style === "digital24" ? "digital" : w.style || "digital", h24 = w.h24 ?? w.style === "digital24", a2 = w.color2 || "#ffb05c"; e.classList.add("k-" + style); e.style.setProperty("--c2", a2); e.style.setProperty("--glow", String(w.glow ?? 0));
  const t = document.createElement("div"); t.className = "t"; const d = document.createElement("div"); d.className = "d"; const cap = document.createElement("div"); cap.className = "cap"; if (w.text) { cap.textContent = w.text; e.append(cap); } e.append(t); if (w.date !== false) e.append(d);
  let shown = ""; const face = style === "analog" || style === "roman", hand = (c: string, y1: number, y2: number, wd: number, col: string) => `<line class="${c}" x1="140" y1="${y1}" x2="140" y2="${y2}" stroke="${col}" stroke-width="${wd}" stroke-linecap="round"/>`;
  if (face) t.innerHTML = svg(`<circle cx="140" cy="140" r="134" fill="rgb(12 16 30/.42)"/>${style === "roman" ? `<circle cx="140" cy="140" r="128" fill="none" stroke="currentColor" stroke-width="1.500" opacity=".5"/>` + ROMAN.map((r, i) => `<text x="140" y="38" transform="rotate(${i * 30} 140 140)" text-anchor="middle" font-size="25" fill="currentColor">${r}</text>`).join("") : Array.from({ length: 60 }, (_, i) => `<line x1="140" x2="140" y1="${i % 5 ? 14 : 12}" y2="${i % 5 ? 19 : 29}" stroke="currentColor" stroke-width="${i % 5 ? 1.5 : 4}" opacity="${i % 5 ? 0.5 : 1}" stroke-linecap="round" transform="rotate(${i * 6} 140 140)"/>`).join("")}${hand("h", 148, 80, style === "roman" ? 6 : 8, "currentColor")}${hand("m", 152, style === "roman" ? 52 : 42, style === "roman" ? 4 : 5, "currentColor")}${w.seconds !== false ? hand("s", 162, 36, 2, a2) : ""}<circle cx="140" cy="140" r="6" fill="${a2}"/>`);
  if (style === "orbit") t.innerHTML = svg([[126, "h"], [106, "m"], ...(w.seconds !== false ? [[86, "s"]] : [])].map(([r, c]) => `<circle cx="140" cy="140" r="${r}" fill="none" stroke="currentColor" opacity=".16" stroke-width="11"/><circle class="${c}" cx="140" cy="140" r="${r}" fill="none" stroke="${c === "s" ? a2 : "currentColor"}" stroke-width="11" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 140 140)"/>`).join("") + `<text class="x" x="140" y="155" text-anchor="middle" font-size="42" font-weight="600" fill="currentColor"></text>`);
  if (style === "bar") t.innerHTML = `<div class="x"></div><div class="rail"><i></i></div>`;
  const tick = () => {
    const n = now(w.tz), h = h24 ? n.h : n.h % 12 || 12, hs = h24 ? p2(n.h) : String(h), ms = p2(n.m), ss = p2(n.s), ampm = h24 ? "" : n.h < 12 ? "AM" : "PM", q = (s: string) => t.querySelector(s)!;
    if (face) { for (const [k, a] of [[".h", (n.h % 12) * 30 + n.m / 2], [".m", n.m * 6 + n.s / 10], [".s", n.s * 6]] as const) q(k)?.setAttribute("transform", `rotate(${a} 140 140)`); }
    if (style === "orbit") { for (const [k, v] of [[".h", ((n.h % 12) + n.m / 60) / 12], [".m", (n.m + n.s / 60) / 60], [".s", n.s / 60]] as const) q(k)?.setAttribute("stroke-dasharray", `${v * 100} 100`); }
    const key = [hs, ms, w.seconds || style === "bar" ? ss : "", n.date].join(); if (key === shown) return; shown = key; d.textContent = n.date;
    const sec = w.seconds ? ":" + ss : "", small = (s: string) => { if (!s) return; const x = document.createElement("small"); x.textContent = s; t.append(x); };
    if (face) return; if (style === "orbit") { q(".x").textContent = `${hs}:${ms}`; return; }
    if (style === "stack") { t.textContent = `${p2(h)}\n${ms}${w.seconds ? "\n" + ss : ""}`; return; }
    if (style === "words") { t.textContent = words(n.h, n.m); return; }
    if (style === "kanji") { t.textContent = `${kanji(h)}時${n.m ? kanji(n.m) + "分" : ""}`; const D = new Date(new Date().toLocaleString("en-US", w.tz ? { timeZone: w.tz } : {})); d.textContent = `${kanji(D.getMonth() + 1)}月${kanji(D.getDate())}日 ${"日月火水木金土"[D.getDay()]}曜日`; return; }
    if (style === "bengali") { t.textContent = bn(`${hs}:${ms}${sec}`); d.textContent = new Date().toLocaleDateString("bn-IN", { weekday: "long", day: "numeric", month: "long", ...(w.tz ? { timeZone: w.tz } : {}) }); return; }
    if (style === "bar") { q(".x").textContent = `${hs}:${ms}${sec} ${ampm}`; (q("i") as HTMLElement).style.width = ((n.h * 60 + n.m) / 1440) * 100 + "%"; return; }
    if (style === "flip") {
      const s = p2(h) + ms + (w.seconds ? ss : ""); if (t.childElementCount !== s.length) t.replaceChildren(...[...s].map(() => { const c = document.createElement("span"); c.className = "card"; return c; }));
      [...s].forEach((c, i) => { const x = t.children[i] as HTMLElement; if (x.dataset.v === c) return; x.dataset.v = c; x.textContent = c; if (x.dataset.on) x.animate([{ transform: "rotateX(-88deg)" }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.3,1.4,.6,1)" }); x.dataset.on = "1"; }); return;
    }
    t.textContent = `${hs}:${ms}${sec}`; if (style !== "neon") small(ampm);
  };
  tick(); const id = setInterval(tick, 500); return { el: e, stop: () => clearInterval(id) };
}
