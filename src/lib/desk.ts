// The pet's desk, drawn in real perspective. Turned to the pet, the space bar is next to its paws
// and the letters are the right way up for it, so we see them upside down.
export type Desk = "none" | "keyboard" | "laptop" | "gaming";
export const tone = (hex: string, k: number) => { const n = parseInt(hex.slice(1), 16), t = k > 0 ? 255 : 0, a = Math.abs(k); return "#" + [16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - a) + t * a).toString(16).padStart(2, "0")).join(""); };
type Key = [vk: number, label: string, w: number]; type P2 = [number, number];
const L = (s: string): Key[] => [...s].map((c) => [c.charCodeAt(0), c, 1]);
const ROWS: Key[][] = [
  [[27, "esc", 1], ...L("1234567890"), [189, "-", 1], [187, "=", 1], [8, "back", 2]], [[9, "tab", 1.5], ...L("QWERTYUIOP"), [219, "[", 1], [221, "]", 1], [220, "\\", 1.5]],
  [[20, "caps", 1.75], ...L("ASDFGHJKL"), [186, ";", 1], [222, "'", 1], [13, "enter", 2.25]], [[160, "shift", 2.25], ...L("ZXCVBNM"), [188, ",", 1], [190, ".", 1], [191, "/", 1], [161, "shift", 1.75], [38, "↑", 1]],
  [[162, "ctrl", 1.25], [91, "win", 1.25], [164, "alt", 1.25], [32, "", 5.75], [165, "alt", 1.25], [163, "ctrl", 1.25], [37, "←", 1], [40, "↓", 1], [39, "→", 1]],
];
/** Keys a compact board doesn't have light up their nearest relative. */
export const alias = (vk: number) => WHERE.has(vk) ? vk : vk >= 112 && vk <= 121 ? "1234567890".charCodeAt(vk - 112) : vk >= 96 && vk <= 105 ? vk - 48 : ({ 192: 27, 122: 189, 123: 187, 46: 8, 45: 8, 16: 160, 17: 162, 18: 164, 92: 91, 93: 163, 33: 38, 34: 40, 36: 37, 35: 39, 106: 187, 107: 187, 109: 189, 110: 190, 111: 191, 226: 220 } as Record<number, number>)[vk] ?? 32;
const WHERE = new Map<number, [number, number, number]>(); // centre x, row, width
ROWS.forEach((r, j) => { let x = 0; for (const [vk, , w] of r) { WHERE.set(vk, [x + w / 2, j, w]); x += w; } });
/** Desk units to picture: u runs left to right, v from the pet (0) towards us (5). */
export const at = (u: number, v: number): P2 => { const s = 1 / (1 - 0.043 * v); return [u * 12.7 * s, 188 + 10.2 * v * s]; };
/** The laptop is deeper (palm rest, keys, hinge) and starts at the pet's tummy, so its own mapping is flatter. */
const lap = (u: number, v: number): P2 => { const w = (v + 3.1) * 0.72, s = 1 / (1 - 0.043 * w); return [u * 12 * s, 187 + 10.2 * w * s]; };
const on = (d: Desk) => (d === "laptop" ? lap : at);
const place = (vk: number, face: boolean): P2 => { const [x, j] = WHERE.get(vk)!; return face ? [7.5 - x, 4.5 - j] : [x - 7.5, j + 0.5]; };
export const keyAt = (vk: number, face: boolean, desk: Desk) => { const p = place(vk, face); return on(desk)(p[0], p[1]); };
/** A point on the laptop's trackpad, x and y from -1 to 1. */
export const padAt = (x: number, y: number) => lap(x * 1.6, -1.5 + y * 0.5);
const f1 = (n: number) => n.toFixed(1), quad = (a: P2, b: P2, c: P2, d: P2) => `M${[a, b, c, d].map((p) => p.map(f1).join(" ")).join("L")}Z`;
const slab = (u0: number, u1: number, v0: number, v1: number, m = at) => quad(m(u0, v0), m(u1, v0), m(u1, v1), m(u0, v1));

function keys(face: boolean, look: { cap: string; mod: string; side: string; ink: string; hot: string; hots: number[]; lift: number }, m2 = at) {
  // Far rows first, so nearer keys overlap them correctly.
  const all = ROWS.flatMap((r) => r).map((k) => ({ k, p: place(k[0], face) })).sort((a, b) => a.p[1] - b.p[1]);
  return all.map(({ k: [vk, l, w], p: [u, v] }) => {
    const h = w / 2 - 0.07, a = m2(u - h, v - 0.42), b = m2(u + h, v - 0.42), c = m2(u + h, v + 0.42), d = m2(u - h, v + 0.42), col = look.hots.includes(vk) ? look.hot : w > 1 && vk !== 32 ? look.mod : look.cap, g = `stroke="${look.side}" fill="${look.side}"`;
    const m = m2(u, v), dx = (m2(u + 0.5, v)[0] - m2(u - 0.5, v)[0]) / 14, sk = (m2(u, v + 0.5)[0] - m2(u, v - 0.5)[0]) / 14, dy = (m2(u, v + 0.5)[1] - m2(u, v - 0.5)[1]) / 14, s = face ? -1 : 1, up = look.lift;
    return `<path d="${quad(a, b, c, d)}" ${g} class="ks"/><g class="key" data-k="${vk}"><path d="${quad([a[0], a[1] - up], [b[0], b[1] - up], [c[0], c[1] - up], [d[0], d[1] - up])}" fill="${col}" stroke="${col}"/>${l ? `<text transform="matrix(${f1(s * dx * 100)} 0 ${f1(s * sk * 100)} ${f1(s * dy * 100)} ${f1(m[0] * 100)} ${f1((m[1] - up) * 100)})scale(.01)" y="${l.length > 1 ? 1.8 : 2.9}" font-size="${l.length > 1 ? 5 : 8.4}" fill="${look.hots.includes(vk) ? "#fff" : look.ink}">${l === "\\" ? "\\" : l}</text>` : ""}</g>`;
  }).join("").replace(/matrix\(([-\d.]+) 0 ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)\)scale\(.01\)/g, (_, a, c, d, e, f) => `matrix(${a / 100} 0 ${c / 100} ${d / 100} ${e / 100} ${f / 100})`);
}
export interface Look { desk: Desk; mouse: boolean; face: boolean; accent: string; id: string }
const OFF = (d: Desk) => (d === "none" ? 7.2 : 11.4);
/** Where the mouse sits: a pet facing us is right-handed, so it is on our left. */
export const MOUSE = (face: boolean, desk: Desk): P2 => { const u = (face ? -1 : 1) * OFF(desk), p = at(u, 2.3); return p; };

export function drawDesk(k: Look) {
  const { desk, face, accent: A, id } = k, dark = desk === "gaming"; let s = "";
  const mx = k.mouse ? MOUSE(face, desk) : null, sg = face ? -1 : 1;
  if (dark) { const a = face && k.mouse ? -14.2 : -8.9, b = !face && k.mouse ? 14.2 : 8.9; s += `<path d="${slab(a, b, -1, 6.1)}" transform="translate(0 4)" fill="#0c0e18" stroke="#0c0e18" stroke-width="8" stroke-linejoin="round"/><path d="${slab(a, b, -1, 6.1)}" fill="#1a1d2d" stroke="#1a1d2d" stroke-width="8" stroke-linejoin="round"/><path d="${slab(a, b, -1, 6.1)}" fill="none" stroke="url(#${id}rgb)" stroke-width="2" stroke-linejoin="round" opacity=".9"/>`; }
  else if (mx) { const c = OFF(desk), a = sg * c - 2.35, b = sg * c + 2.35; s += `<path d="${slab(a, b, -0.5, 5.4)}" transform="translate(0 4)" fill="${tone(A, -0.5)}" stroke="${tone(A, -0.5)}" stroke-width="10" stroke-linejoin="round"/><path d="${slab(a, b, -0.5, 5.4)}" fill="${tone(A, 0.42)}" stroke="${tone(A, 0.42)}" stroke-width="10" stroke-linejoin="round"/><path d="${slab(a + 0.1, b - 0.1, -0.35, 5.25)}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.2" stroke-dasharray="3 3"/>`; }
  s += `<g class="under"><g class="boom" display="none"></g><g class="gear" display="none"></g></g><g class="board">`; // paws can reach below the board
  if (desk === "keyboard" || dark) {
    const c = dark ? ["#10121d", "#262a3f"] : ["#2a3150", "#56618c"], base = slab(-7.75, 7.75, -0.35, 5.35);
    s += `<path d="M${f1(at(0, 5.3)[0])} ${f1(at(0, 5.3)[1])}c3 8-12 10-8 26" fill="none" stroke="${c[0]}" stroke-width="3.6" stroke-linecap="round"/>`;
    if (dark) s += `<path d="${base}" transform="translate(0 6)" fill="none" stroke="url(#${id}rgb)" stroke-width="13" stroke-linejoin="round" opacity=".34"/><path d="${base}" transform="translate(0 5)" fill="none" stroke="url(#${id}rgb)" stroke-width="8" stroke-linejoin="round" opacity=".8"/>`;
    s += `<path d="${base}" transform="translate(0 5)" fill="${c[0]}" stroke="${c[0]}" stroke-width="7" stroke-linejoin="round"/><path d="${base}" fill="${c[1]}" stroke="${c[1]}" stroke-width="7" stroke-linejoin="round"/>`;
    if (dark) s += `<path d="${slab(-7.55, 7.55, -0.1, 5.1)}" fill="url(#${id}rgb)" opacity=".85"/>`;
    s += `<g class="kb">${keys(face, dark ? { cap: "#2d3148", mod: "#23273b", side: "#14161f", ink: "#dfe6ff", hot: A, hots: [87, 65, 83, 68, 27], lift: 3.6 } : { cap: "#f4f6ff", mod: "#c3cce6", side: "#8a95ba", ink: "#4a5478", hot: A, hots: [27, 13], lift: 3.4 })}</g>`;
  }
  if (desk === "laptop") {
    const M = "#d3d9e6", base = slab(-8.3, 8.3, -2.9, 5.5, lap), pad = (a: number, b: number) => slab(a, b, -2.62, -0.62, lap);
    s += `<path d="${base}" transform="translate(0 5)" fill="#8b94aa" stroke="#8b94aa" stroke-width="7" stroke-linejoin="round"/><path d="${base}" fill="url(#${id}alu)" stroke="${M}" stroke-width="7" stroke-linejoin="round"/><path d="${slab(-7.6, 7.6, -0.12, 5.1, lap)}" fill="#59617a" stroke="#59617a" stroke-width="3" stroke-linejoin="round"/>`;
    // The pet sits across from us, so its left half is on our right.
    s += `<path d="${pad(-3.3, 3.3)}" fill="#8f99b0" stroke="#8f99b0" stroke-width="4" stroke-linejoin="round"/><g class="pad"><path d="${pad(-3.3, 3.3)}" fill="#dfe4ee" stroke="#dfe4ee" stroke-width="2.600" stroke-linejoin="round"/><path class="mb b0" d="${pad(0.05, 3.25)}" fill="#dfe4ee"/><path class="mb b1" d="${pad(-3.25, -0.05)}" fill="#dfe4ee"/><path class="mb b2" d="${pad(-1.1, 1.1)}" fill="#dfe4ee"/><path d="M${lap(0, -1.15).map(f1).join(" ")}L${lap(0, -0.66).map(f1).join(" ")}" stroke="#aeb7ca" stroke-width="1.2"/></g><g class="kb">${keys(true, { cap: "#30364a", mod: "#30364a", side: "#1d2130", ink: "#e6ebfb", hot: A, hots: [], lift: 1.6 }, lap)}</g>`;
  }
  return s + `<g class="lit"></g></g>`;
}
/** The laptop's lid stands between us and the keys, so it is drawn after the paws. */
export function drawLid(k: Look) {
  if (k.desk !== "laptop") return ""; const [a, y0] = lap(-8.45, 5.6), [b] = lap(8.45, 5.6), y = y0 + 13, t = y - 18, /* low enough to see the number row */ w = 3, d = `M${f1(a)} ${f1(y)}L${f1(a - w)} ${f1(t)}L${f1(b + w)} ${f1(t)}L${f1(b)} ${f1(y)}Z`;
  return `<path d="${d}" transform="translate(0 2.500)" fill="#7d869d" stroke="#7d869d" stroke-width="9" stroke-linejoin="round"/><path d="${d}" fill="url(#${k.id}lid)" stroke="url(#${k.id}lid)" stroke-width="8" stroke-linejoin="round"/><path d="M${f1(a - w)} ${f1(t - 3.2)}H${f1(b + w)}" stroke="#fff" stroke-width="1.600" stroke-linecap="round" opacity=".8"/><g transform="translate(0 ${f1(y - 8.5)})scale(.72)" fill="${k.accent}"><ellipse cy="4" rx="8" ry="6.200"/><circle cx="-9.500" cy="-3" r="3.300"/><circle cx="-3.500" cy="-7.500" r="3.500"/><circle cx="3.500" cy="-7.500" r="3.500"/><circle cx="9.500" cy="-3" r="3.300"/></g>`;
}
/** Drawn on its own so it can slide. Its buttons point away from the pet. */
export function drawMouse(k: Look) {
  if (!k.mouse) return ""; const [x, y] = MOUSE(k.face, k.desk), g = k.desk === "gaming", c = g ? "#2b3047" : "#f3f6ff", e = g ? "#12141f" : "#97a2c4", r = k.face ? 1 : -1, L0 = k.face ? 1 : -1;
  const half = (s: number, n: number) => `<path class="mb b${n}" d="M${s * 0.9} ${r * 3}V${r * 23.5}C${s * 9} ${r * 23.5} ${s * 15.4} ${r * 18} ${s * 15.6} ${r * 6}Q${s * 9} ${r * 3} ${s * 0.9} ${r * 3}Z" fill="${c}"/>`;
  return `<g class="mouse" data-x="${f1(x)}" data-y="${f1(y)}"><path d="M0 ${r * 22}C3 ${r * 36} ${-10} ${r * 34} -5 ${r * 52}" fill="none" stroke="${e}" stroke-width="3" stroke-linecap="round"/><path d="M-17 -5C-17 -19 -10 -24 0 -24S17 -19 17 -5V7C17 20 10 26 0 26S-17 20 -17 7Z" transform="translate(0 5)${k.face ? "" : "scale(1 -1)"}" fill="${e}"/><path d="M-17 -5C-17 -19 -10 -24 0 -24S17 -19 17 -5V7C17 20 10 26 0 26S-17 20 -17 7Z"${k.face ? "" : ` transform="scale(1 -1)"`} fill="${g ? "#20243a" : "#dfe5f6"}"/>${half(L0, 0)}${half(-L0, 1)}<rect class="mb b2" x="-2.900" y="${k.face ? 6 : -18}" width="5.800" height="12" rx="2.900" fill="${k.accent}"/>${g ? `<path d="M-11 -11Q0 -19 11 -11" fill="none" stroke="url(#${k.id}rgb)" stroke-width="3" stroke-linecap="round"/>` : ""}</g>`;
}
export const deskDefs = (id: string) => `<linearGradient id="${id}rgb" gradientUnits="userSpaceOnUse" x1="-190" y1="0" x2="190" y2="60" spreadMethod="repeat" class="rgb">${["#ff4d8d", "#ffb347", "#6df08a", "#46c8ff", "#9a6bff", "#ff4d8d"].map((c, i) => `<stop offset="${i / 5}" stop-color="${c}"/>`).join("")}</linearGradient><linearGradient id="${id}alu" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e9edf6"/><stop offset="1" stop-color="#c5ccdb"/></linearGradient><linearGradient id="${id}lid" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#eef1f8"/><stop offset="1" stop-color="#b7bfd1"/></linearGradient><radialGradient id="${id}scr"><stop stop-color="#cfe8ff" stop-opacity=".5"/><stop offset="1" stop-color="#cfe8ff" stop-opacity="0"/></radialGradient>`;
