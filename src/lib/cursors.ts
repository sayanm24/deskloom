// Mouse pointers. Every shape is lit pixel by pixel: its distance to the edge becomes a height, the height a surface, the surface gets the finish.
import { DESIGNS, MOTIFS, type Design } from "./cursorart";
import type { PointerLook } from "./types";

export const FINISHES = [["solid", "Solid"], ["fade", "Gradient"], ["split", "Two-tone"], ["glass", "Glass"], ["chrome", "Chrome"], ["glow", "Neon"], ["galaxy", "Galaxy"], ["holo", "Holographic"], ["pixel", "Pixel"], ["outline", "Outline"]] as const;
export type Finish = (typeof FINISHES)[number][0];
export const COLORS = ["#ffffff", "#20263a", "#ff5a5f", "#ff9f6b", "#ffcf4d", "#7fd68a", "#4fd1c5", "#5cc8ff", "#6f8cff", "#9b8cff", "#e07bff", "#ff7096"];
/** id, name, the CSS cursor that shows the same role */
export const ROLES = [["arrow", "Arrow", "default"], ["hand", "Link", "pointer"], ["text", "Text", "text"], ["wait", "Busy", "wait"], ["work", "Working", "progress"], ["help", "Help", "help"], ["cross", "Precision", "crosshair"], ["move", "Move", "move"],
  ["ns", "Height", "ns-resize"], ["we", "Width", "ew-resize"], ["nwse", "Corner", "nwse-resize"], ["nesw", "Other corner", "nesw-resize"], ["no", "Not allowed", "not-allowed"], ["up", "Up", "default"], ["pen", "Pen", "default"]] as const;
export type Role = (typeof ROLES)[number][0];

export type RGB = [number, number, number];
const LIN = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const BYTE = Uint8Array.from({ length: 4097 }, (_, i) => { const v = i / 4096; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); });
const byte = (v: number) => BYTE[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0];
export const rgb = (h: string): RGB => { const n = parseInt(h.slice(1), 16) || 0; return [LIN[(n >> 16) & 255], LIN[(n >> 8) & 255], LIN[n & 255]]; };
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const lum = (c: RGB) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
/** Neon light has no pastels: pull a colour away from white. */
const vivid = (c: RGB): RGB => { const lo = Math.min(...c) * 0.82, hi = Math.max(...c, 0.02) - lo; return hi < 0.12 ? c : [(c[0] - lo) / hi, (c[1] - lo) / hi, (c[2] - lo) / hi]; };
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2, WHITE: RGB = [1, 1, 1], NIGHT = rgb("#12182b"), DEEP: RGB = [0.004, 0.005, 0.02];
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise 0..1. */
export const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p: number, q: number) => hash(p * 1.7 + q * 57.31); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
export const fbm = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3) * 0.15;

export interface Mat {
  f?: Finish; c?: string | RGB; c2?: string | RGB;
  /** stroke width; without it the path is filled */ w?: number; cap?: CanvasLineCap;
  /** how round the edge is, how blurred, how strong */ bevel?: number; soft?: number; str?: number;
  /** leans a flat face, for facets */ tilt?: [number, number]; spec?: number; alpha?: number; drop?: number; nz?: boolean; under?: boolean;
  /** colour at a point of the path's own space, linear light */ tex?: (x: number, y: number, d: number) => RGB | undefined;
}
type Px = { x: number; y: number; d: number; nx: number; ny: number; nz: number; r: number; g: number; b: number; a: number };

const paths = new Map<string, Path2D>(), path = (d: string | Path2D) => { if (typeof d !== "string") return d; let p = paths.get(d); if (!p) paths.set(d, (p = new Path2D(d))); return p; };
const FAR = 1e9;
/** Distance of every marked pixel to the nearest unmarked one (exact, both directions). */
function edt(on: Uint8Array, W: number, x0: number, y0: number, x1: number, y1: number, out: Float32Array) {
  const n = Math.max(x1 - x0, y1 - y0) + 2, f = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  const line = (at: number, step: number, len: number) => {
    for (let i = 0; i < len; i++) f[i] = out[at + i * step];
    let k = 0; v[0] = 0; z[0] = -FAR; z[1] = FAR;
    for (let q = 1; q < len; q++) { let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); while (s <= z[k]) { k--; s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); } v[++k] = q; z[k] = s; z[k + 1] = FAR; }
    k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const d = q - v[k]; out[at + q * step] = d * d + f[v[k]]; }
  };
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out[y * W + x] = on[y * W + x] ? 1e6 : 0;
  for (let x = x0; x < x1; x++) line(y0 * W + x, W, y1 - y0);
  for (let y = y0; y < y1; y++) line(y * W + x0, 1, x1 - x0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out[y * W + x] = Math.sqrt(out[y * W + x]);
}
/** Two box blurs in each direction, close enough to a gaussian. */
function blur(a: Float32Array, W: number, x0: number, y0: number, x1: number, y1: number, r: number) {
  const R = Math.round(r); if (R < 1) return; const t = new Float32Array(Math.max(x1 - x0, y1 - y0)), k = 1 / (2 * R + 1);
  const run = (at: number, step: number, n: number) => { for (let pass = 0; pass < 2; pass++) { let s = 0; for (let i = -R; i <= R; i++) s += i >= 0 && i < n ? a[at + i * step] : 0; for (let i = 0; i < n; i++) { t[i] = s * k; s += (i + R + 1 < n ? a[at + (i + R + 1) * step] : 0) - (i - R >= 0 ? a[at + (i - R) * step] : 0); } for (let i = 0; i < n; i++) a[at + i * step] = t[i]; } };
  for (let y = y0; y < y1; y++) run(y * W + x0, 1, x1 - x0); for (let x = x0; x < x1; x++) run(y0 * W + x, W, y1 - y0);
}
const LX = -0.5, LY = -0.68, LZ = 0.536, HL = Math.hypot(LX, LY, LZ + 1), HX = LX / HL, HY = LY / HL, HZ = (LZ + 1) / HL;

/** One picture being drawn, on a 32 unit grid. Colours are premultiplied linear light until the end. */
export class Kit {
  W: number; k: number; m = [1, 0, 0, 1, 0, 0]; f: Finish; a: RGB; b: RGB; edge: RGB; rim = 1.05; rimA = 0.9; shade = 0.42; glowing = 0;
  private L: Float32Array; private O: Float32Array; private U: Float32Array; private A: Float32Array; private D: Float32Array; private H: Float32Array; private O2: Float32Array; private on: Uint8Array; private g: OffscreenCanvasRenderingContext2D;
  constructor(public px: number, public ss: number, look: { f: Finish; a: string; b: string }, public p: number, public still: boolean) {
    const W = (this.W = px * ss); this.k = W / 32; this.f = look.f; const neon = look.f === "glow" ? vivid : (c: RGB) => c; this.a = neon(rgb(look.a)); this.b = neon(rgb(look.b)); this.edge = lum(this.a) > 0.05 ? NIGHT : WHITE;
    const m = memory(W); this.L = m.f[0].fill(0); this.O = m.f[1].fill(0); this.U = m.f[2].fill(0); this.A = m.f[3]; this.D = m.f[4]; this.H = m.f[5]; this.O2 = m.f[6]; this.on = m.on;
    this.g = m.g; if (look.f === "glow") { this.rimA = 0.62; this.edge = mix(mix(this.a, this.b, 0.5), DEEP, 0.88); this.glowing = 1; this.shade = 0.35; } else if (look.f === "glass") this.rimA = 0.55; else if (look.f === "galaxy" || look.f === "holo") this.edge = NIGHT;
  }
  /** Looping wave: n whole turns per loop, moved by o. */
  wave(n = 1, o = 0) { return Math.sin((this.p * n + o) * TAU); }
  at(x: number, y: number, deg: number, sx: number, sy: number, f: () => void) { const o = this.m, r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), t = [c * sx, s * sx, -s * sy, c * sy, x, y]; this.m = [o[0] * t[0] + o[2] * t[1], o[1] * t[0] + o[3] * t[1], o[0] * t[2] + o[2] * t[3], o[1] * t[2] + o[3] * t[3], o[0] * x + o[2] * y + o[4], o[1] * x + o[3] * y + o[5]]; f(); this.m = o; }
  /** Things drawn pointing up from their tip at 0,0 end up pointing at the click point, top left. */
  tl(f: () => void, x = 3.6, y = 3.6, deg = -45) { this.at(x, y, deg, 1, 1, f); }
  private inv() { const [a, b, c, d, e, f] = this.m, D = a * d - b * c || 1; return (x: number, y: number): [number, number] => [(d * (x - e) - c * (y - f)) / D, (a * (y - f) - b * (x - e)) / D]; }
  private box(pad = 0) { let x0 = this.W, y0 = this.W, x1 = 0, y1 = 0; const { W, A } = this; for (let y = 0; y < W; y++) { const r = y * W; for (let x = 0; x < W; x++) if (A[r + x] > 0) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; y1 = y + 1; } } return x1 ? [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(W, x1 + pad), Math.min(W, y1 + pad)] : null; }
  private mask(d: string | Path2D | CanvasImageSource, o: Mat, w = 0, h = 0) {
    const { g, W, k, m, A } = this; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W); g.setTransform(m[0] * k, m[1] * k, m[2] * k, m[3] * k, m[4] * k, m[5] * k);
    if (w) g.drawImage(d as CanvasImageSource, 0, 0, w, h); else if (o.w) { g.lineWidth = o.w; g.lineCap = o.cap ?? "round"; g.lineJoin = o.cap === "butt" ? "miter" : "round"; g.stroke(path(d as string)); } else g.fill(path(d as string), o.nz ? "nonzero" : "evenodd");
    const px = g.getImageData(0, 0, W, W).data; for (let i = 0, j = 3; i < A.length; i++, j += 4) A[i] = px[j] / 255; return px;
  }
  /** The part in the pointer's own finish and colours. */
  body(d: string | Path2D, o: Mat = {}) { this.part(d, { f: this.f, c: this.a, c2: this.b, ...o }); }
  /** Same finish, second colour first. */
  acc(d: string | Path2D, o: Mat = {}) { this.part(d, { f: this.f, c: this.b, c2: this.a, ...o }); }
  part(d: string | Path2D, o: Mat = {}) {
    this.mask(d, o); const b = this.box(2); if (!b) return; const [x0, y0, x1, y1] = b, { W, k, A, D, H, on } = this, R = o.bevel ?? 2.4, tl = o.tilt ?? [0, 0], str = o.str ?? 1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) on[y * W + x] = A[y * W + x] >= 0.5 ? 1 : 0;
    edt(on, W, x0, y0, x1, y1, D);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; D[i] = Math.max(0, D[i] - 0.5) / k; const t = 1 - Math.min(1, D[i] / R); H[i] = R * Math.sqrt(1 - t * t); }
    blur(H, W, x0, y0, x1, y1, (o.soft ?? 0.45) * k); if (!o.under) this.drop(A, b, o.drop ?? 0.38);
    const q: Px = { x: 0, y: 0, d: 0, nx: 0, ny: 0, nz: 1, r: 0, g: 0, b: 0, a: 1 }, f = finish(this, o), T = o.under ? this.U : this.L, al = o.alpha ?? 1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x, m = A[i]; if (m <= 0) continue;
      const nx = -(H[x + 1 < x1 ? i + 1 : i] - H[x > x0 ? i - 1 : i]) * 0.5 * k * str + tl[0], ny = -(H[y + 1 < y1 ? i + W : i] - H[y > y0 ? i - W : i]) * 0.5 * k * str + tl[1], l = 1 / Math.hypot(nx, ny, 1);
      q.x = (x + 0.5) / k; q.y = (y + 0.5) / k; q.d = D[i]; q.nx = nx * l; q.ny = ny * l; q.nz = l; q.a = 1; f(q); const a = m * q.a * al, j = i * 4, e = 1 - a;
      T[j] = T[j] * e + q.r * a; T[j + 1] = T[j + 1] * e + q.g * a; T[j + 2] = T[j + 2] * e + q.b * a; T[j + 3] = T[j + 3] * e + a; }
  }
  /** A part throws a little shadow on what is already below it. */
  private drop(A: Float32Array, [x0, y0, x1, y1]: number[], s: number) {
    if (s <= 0) return; const { W, k, L } = this, P = Math.ceil(2 * k), X0 = Math.max(0, x0 - P), Y0 = Math.max(0, y0 - P), X1 = Math.min(W, x1 + P), Y1 = Math.min(W, y1 + P), t = this.O2, dx = Math.round(0.35 * k), dy = Math.round(0.6 * k);
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { const u = x - dx, v = y - dy; t[y * W + x] = u >= 0 && v >= 0 ? A[v * W + u] : 0; }
    blur(t, W, X0, Y0, X1, Y1, 0.45 * k); for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { const i = y * W + x, j = i * 4; if (L[j + 3] > 0) { const e = 1 - s * t[i]; L[j] *= e; L[j + 1] *= e; L[j + 2] *= e; } }
  }
  /** Colours from a picture, as they are. */
  image(im: CanvasImageSource, w: number, h: number, sharp = false) { this.g.imageSmoothingEnabled = !sharp; this.g.imageSmoothingQuality = "high"; const px = this.mask(im, {}, w, h), { A, L } = this; for (let i = 0, j = 0; i < A.length; i++, j += 4) { const a = A[i]; if (!a) continue; const e = 1 - a; L[j] = L[j] * e + LIN[px[j]] * a; L[j + 1] = L[j + 1] * e + LIN[px[j + 1]] * a; L[j + 2] = L[j + 2] * e + LIN[px[j + 2]] * a; L[j + 3] = L[j + 3] * e + a; } }
  /** Free drawing: f gets a point in the current space and returns colour and alpha. Under or over the outlined body, or part of it. */
  fog(f: (x: number, y: number) => [number, number, number, number] | undefined, to: "under" | "over" | "body" = "under", box?: [number, number, number, number]) {
    const { W, k, m } = this, inv = this.inv(), T = to === "under" ? this.U : to === "over" ? this.O : this.L; let [x0, y0, x1, y1] = [0, 0, W, W];
    if (box) { const c = [[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]].map(([x, y]) => [(m[0] * x + m[2] * y + m[4]) * k, (m[1] * x + m[3] * y + m[5]) * k]), xs = c.map((q) => q[0]), ys = c.map((q) => q[1]); x0 = Math.max(0, Math.floor(Math.min(...xs))); y0 = Math.max(0, Math.floor(Math.min(...ys))); x1 = Math.min(W, Math.ceil(Math.max(...xs))); y1 = Math.min(W, Math.ceil(Math.max(...ys))); }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const [u, v] = inv((x + 0.5) / k, (y + 0.5) / k), c = f(u, v); if (!c || c[3] <= 0) continue; const j = (y * W + x) * 4, a = Math.min(1, c[3]), e = 1 - a; T[j] = T[j] * e + c[0] * a; T[j + 1] = T[j + 1] * e + c[1] * a; T[j + 2] = T[j + 2] * e + c[2] * a; T[j + 3] = T[j + 3] * e + a; }
  }
  /** Four-pointed sparkle. */
  glint(x: number, y: number, r: number, c: RGB | string, s = 1, deg = 0) {
    if (s <= 0.01 || r <= 0.05) return; const C = typeof c === "string" ? rgb(c) : c, R = r * 1.15;
    this.at(x, y, deg, 1, 1, () => this.fog((u, v) => { const X = Math.abs(u) / r, Y = Math.abs(v) / r, q = Math.sqrt(X) + Math.sqrt(Y), l = Math.hypot(X, Y), core = smooth(1.06, 0.72, q), halo = Math.max(0, 1 - l / 1.1) ** 3 * 0.55, a = (core + halo * (1 - core)) * s; return a > 0.004 ? [C[0] + (1 - C[0]) * core * 0.92, C[1] + (1 - C[1]) * core * 0.92, C[2] + (1 - C[2]) * core * 0.92, a] : undefined; }, "over", [-R, -R, R, R]));
  }
  /** Soft ball of light. */
  halo(x: number, y: number, r: number, c: RGB | string, s = 1, to: "under" | "over" = "over") { const C = typeof c === "string" ? rgb(c) : c; this.at(x, y, 0, 1, 1, () => this.fog((u, v) => { const q = 1 - Math.hypot(u, v) / r; return q > 0 ? [C[0], C[1], C[2], q * q * q * s] : undefined; }, to, [-r, -r, r, r])); }

  finish(): ImageData {
    const { W, k, ss, px, L, O, U, A, D, on, edge, rim, rimA } = this, n = W * W, S = this.H; let any = false;
    for (let i = 0; i < n; i++) { on[i] = L[i * 4 + 3] >= 0.5 ? 0 : 1; if (!on[i]) any = true; }
    if (any) { edt(on, W, 0, 0, W, W, D); for (let i = 0; i < n; i++) D[i] = Math.max(0, D[i] - 0.5) / k; } else D.fill(99);
    // The outline hugs the finished silhouette, so it is even everywhere.
    for (let i = 0; i < n; i++) A[i] = Math.max(L[i * 4 + 3], rimA ? clamp((rim - D[i]) * k + 0.5) * (rimA > 0 ? 1 : 0) : 0);
    const dx = Math.round(0.55 * k), dy = Math.round(1.1 * k); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) S[y * W + x] = x >= dx && y >= dy ? Math.max(A[(y - dy) * W + x - dx], U[((y - dy) * W + x - dx) * 4 + 3] * 0.5) : 0;
    blur(S, W, 0, 0, W, W, 0.85 * k); const out = new ImageData(px, px), o = out.data, s2 = 1 / (ss * ss), G = this.a, GB = this.b;
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { let r = 0, g = 0, b = 0, a = 0;
      for (let v = 0; v < ss; v++) for (let u = 0; u < ss; u++) { const i = (y * ss + v) * W + x * ss + u, j = i * 4; let cr = 0, cg = 0, cb = 0, ca = S[i] * this.shade;
        const over = (R: number, Q: number, B: number, a: number) => { const e = 1 - a; cr = cr * e + R; cg = cg * e + Q; cb = cb * e + B; ca = ca * e + a; };
        over(U[j], U[j + 1], U[j + 2], U[j + 3]);
        if (this.glowing) { const d = D[i], q = (Math.exp(-d / 1.1) * 0.62 + Math.exp(-(d * d) / 14) * 0.4) * this.glowing, t = clamp((x + y) / px - 0.5), X = (x + 0.5) / px, Y = (y + 0.5) / px, e = Math.min(1, q) * smooth(0, 0.1, Math.min(X, Y, 1 - X, 1 - Y)); over((G[0] + (GB[0] - G[0]) * t) * e, (G[1] + (GB[1] - G[1]) * t) * e, (G[2] + (GB[2] - G[2]) * t) * e, e); }
        if (rimA) { const e = clamp((rim - D[i]) * k + 0.5) * rimA; if (e > 0) over(edge[0] * e, edge[1] * e, edge[2] * e, e); }
        over(L[j], L[j + 1], L[j + 2], L[j + 3]); over(O[j], O[j + 1], O[j + 2], O[j + 3]); r += cr; g += cg; b += cb; a += ca; }
      const j = (y * px + x) * 4; if (a > 0.001 * ss * ss) { o[j] = byte(r / a); o[j + 1] = byte(g / a); o[j + 2] = byte(b / a); o[j + 3] = Math.round(clamp(a * s2) * 255); } }
    return out;
  }
}
/** Work space per size, used again for every picture; only one picture is drawn at a time. */
const kept = new Map<number, { f: Float32Array[]; on: Uint8Array; g: OffscreenCanvasRenderingContext2D }>();
const memory = (W: number) => { let m = kept.get(W); if (!m) kept.set(W, (m = { f: [4, 4, 4, 1, 1, 1, 1].map((n) => new Float32Array(W * W * n)), on: new Uint8Array(W * W), g: new OffscreenCanvas(W, W).getContext("2d", { willReadFrequently: true })! })); return m; };

/** The surface itself: colour of one pixel from its normal, depth and place. */
function finish(K: Kit, o: Mat): (q: Px) => void {
  const f = o.f ?? "solid", A: RGB = typeof o.c === "string" ? rgb(o.c) : o.c ?? K.a, B: RGB = o.c2 === undefined ? mix(A, WHITE, 0.25) : typeof o.c2 === "string" ? rgb(o.c2) : o.c2, spec = o.spec ?? 1, p = K.p, tex = o.tex, inv = tex && (K as unknown as { inv(): (x: number, y: number) => [number, number] }).inv();
  // A band of light runs over shiny surfaces in the first part of the loop.
  const sweep = K.still || tex ? -99 : -12 + p * 150, band = (q: Px) => { const s = (q.x + q.y - sweep) / 3.4; return s > -3 && s < 3 ? Math.exp(-s * s) : 0; };
  const base = (q: Px, c: RGB) => { const t = tex && tex(...inv!(q.x, q.y), q.d); return t ?? c; };
  const lit = (q: Px, c: RGB, s: number, pow: number) => { const dif = Math.max(0, q.nx * LX + q.ny * LY + q.nz * LZ), sky = 0.5 - 0.5 * q.ny, e = 0.34 + 0.36 * sky + 0.8 * dif, h = Math.max(0, q.nx * HX + q.ny * HY + q.nz * HZ) ** pow * s, r = (1 - q.nz) ** 3 * 0.2, w = Math.max(0, 1 - e) * 0.75; q.r = c[0] * e * (1 - w + w * c[0]) + h + r * 0.7; q.g = c[1] * e * (1 - w + w * c[1]) + h + r * 0.8; q.b = c[2] * e * (1 - w + w * c[2]) + h + r; };
  const diag = (q: Px) => smooth(4, 25, (q.x + q.y) / 2);
  switch (f) {
    case "fade": return (q) => { const c = base(q, mix(A, B, diag(q))); lit(q, c, 0.55 * spec, 34); const g = smooth(0.35, 0.1, Math.abs(q.ny + 0.45)) * smooth(0.2, 1.2, q.d) * 0.16 * spec + band(q) * 0.5 * spec; q.r += g * (1 - q.r); q.g += g * (1 - q.g); q.b += g * (1 - q.b); };
    case "split": return (q) => { const right = q.x - 5 > (q.y - 3) * 0.46; lit(q, base(q, right ? A : B), 0.35 * spec, 30); const g = band(q) * 0.3 * spec; q.r += g; q.g += g; q.b += g; };
    case "glass": { const T = mix(A, B, 0.5); return (q) => { const c = base(q, mix(A, B, diag(q))), fr = (1 - q.nz) ** 1.6, in2 = Math.max(0, -(q.nx * LX + q.ny * LY)) ** 1.4, h = Math.max(0, q.nx * HX + q.ny * HY + q.nz * HZ) ** 70 * 1.5 * spec, w = smooth(0.5, 0.05, Math.abs(q.nx * 0.5 + q.ny * 0.9 + 0.5)) * 0.34, l = 0.72 + 0.34 * (0.5 - 0.5 * q.ny) + in2 * 1.6, g = h + w + band(q) * 0.4;
      q.r = c[0] * l + T[0] * in2 * 0.4 + g; q.g = c[1] * l + T[1] * in2 * 0.4 + g; q.b = c[2] * l + T[2] * in2 * 0.4 + g; q.a = clamp(0.5 + fr * 0.55 + in2 * 0.3 + g * 0.8); }; }
    case "chrome": { const t = mix(A, WHITE, 0.1), t2 = mix(B, WHITE, 0.16), sw = K.still ? 0 : K.wave(1) * 0.12; return (q) => {
      const rx = 2 * q.nz * q.nx, ry = 2 * q.nz * q.ny, e = ry * 0.9 + rx * 0.4 + ((q.x + q.y - 32) / 32) * 0.55 + sw; let v = e < 0 ? 0.42 + 0.75 * smooth(-1.1, -0.05, e) ** 1.6 : 0.05 + 0.75 * smooth(0.02, 0.95, e); v = e > -0.06 && e < 0.06 ? 1.17 + (0.06 - 1.17) * smooth(-0.06, 0.06, e) : v;
      const c = base(q, e < 0 ? t : t2), h = Math.max(0, q.nx * HX + q.ny * HY + q.nz * HZ) ** 90 * 1.2 * spec + band(q) * 0.5; q.r = c[0] * v + h; q.g = c[1] * v + h; q.b = c[2] * v + h * 1.04; }; }
    case "glow": return (q) => { const c = base(q, mix(A, B, diag(q))), t = Math.abs(q.d - 1.05) / 1.05, tube = o.w && o.w < 3.4 ? smooth(o.w * 0.62, 0, Math.abs(o.w / 2 - q.d)) : t < 1 ? 1 - t * t : 0, on = K.still ? 1 : 0.94 + 0.06 * K.wave(3), hot = tube ** 3 * 0.92, dim = 0.05 + 0.1 * Math.exp(-q.d / 2.2);
      q.r = c[0] * (tube * on + dim) + hot; q.g = c[1] * (tube * on + dim) + hot; q.b = c[2] * (tube * on + dim) + hot; q.a = clamp(0.62 + tube); };
    case "galaxy": { const w = K.still ? 0.2 : p, ca = Math.cos(w * TAU) * 0.55, sa = Math.sin(w * TAU) * 0.55, deep = mix(A, [0.004, 0.005, 0.03], 0.86); return (q) => { const x = q.x * 0.15, y = q.y * 0.15, wx = fbm(x + ca, y + sa), n1 = fbm(x + wx * 1.7 + 5, y + wx * 1.2 - ca * 0.6), n2 = fbm(x * 1.4 - wx * 1.5 + 9 + sa * 0.6, y * 1.4 + 2), a = smooth(0.42, 0.78, n1), b = smooth(0.46, 0.8, n2) * 0.95, rim = Math.exp(-q.d / 0.8) * 0.75 * (0.6 + 0.4 * Math.max(0, q.nx * LX + q.ny * LY + 0.4));
      q.r = deep[0] + A[0] * a * 0.9 + B[0] * b + a * b * 0.4 + rim * (A[0] * 0.5 + B[0] * 0.5 + 0.2); q.g = deep[1] + A[1] * a * 0.9 + B[1] * b + a * b * 0.4 + rim * (A[1] * 0.5 + B[1] * 0.5 + 0.2); q.b = deep[2] + A[2] * a * 0.9 + B[2] * b + a * b * 0.4 + rim * (A[2] * 0.5 + B[2] * 0.5 + 0.2);
      const cx = Math.floor(q.x / 2.6), cy = Math.floor(q.y / 2.6), h = hash(cx * 7.3 + cy * 131.7); if (h > 0.42) { const sx = (cx + 0.25 + 0.5 * hash(h * 91)) * 2.6, sy = (cy + 0.25 + 0.5 * hash(h * 37)) * 2.6, r = 0.32 + 0.4 * hash(h * 13) ** 3, l = Math.hypot(q.x - sx, q.y - sy), s = Math.max(0, 1 - l / r) * (0.55 + 0.45 * Math.sin((w * (1 + (h * 60) % 3 | 0) + h * 9) * TAU)) * 1.8; q.r += s; q.g += s; q.b += s; }
      const g = Math.max(0, q.nx * HX + q.ny * HY + q.nz * HZ) ** 40 * 0.35 * spec; q.r += g; q.g += g; q.b += g; }; }
    case "holo": { const m = K.still ? 0.1 : p; return (q) => { const h = q.x * 0.034 + q.y * 0.05 + q.nx * 0.42 + q.ny * 0.5 + m, dif = Math.max(0, q.nx * LX + q.ny * LY + q.nz * LZ), e = 0.42 + 0.72 * dif, s = Math.max(0, q.nx * HX + q.ny * HY + q.nz * HZ) ** 46 * 0.9 * spec + band(q) * 0.35, ln = 0.93 + 0.07 * Math.sin((q.x - q.y) * 3.1), c = mix(A, B, 0.5 + 0.5 * Math.cos(h * TAU));
      const i = (o2: number) => (0.5 + 0.5 * Math.cos((h + o2) * TAU)) ** 1.5; q.r = (i(0) * 0.8 + 0.2 + c[0] * 0.25) * e * ln + s; q.g = (i(0.36) * 0.75 + 0.2 + c[1] * 0.25) * e * ln + s; q.b = (i(0.68) * 0.75 + 0.3 + c[2] * 0.25) * e * ln + s; }; }
    case "outline": { const D: RGB = lum(A) > 0.12 ? mix(NIGHT, A, 0.03) : WHITE; return (q) => { const t = o.w && o.w < 3.4 ? 1 : smooth(1.75, 1.45, q.d), c = base(q, mix(A, B, diag(q))), l = 0.9 + 0.12 * (0.5 - 0.5 * q.ny); q.r = (D[0] + (c[0] - D[0]) * t) * l; q.g = (D[1] + (c[1] - D[1]) * t) * l; q.b = (D[2] + (c[2] - D[2]) * t) * l; }; }
    default: return (q) => { lit(q, base(q, A), 0.32 * spec, 26); const g = band(q) * 0.22 * spec; q.r += g; q.g += g; q.b += g; };
  }
}

// ---------- the fifteen roles ----------
const HAND = "M10.300 5.300a2.250 2.250 0 0 1 4.500 0V13C18.500 12.400 25.800 13 25.800 17.500V21C25.800 25 24.300 26.500 23.800 28.500H12.200C11.600 26.300 10.300 24.500 10.300 22Z";
const THUMB = "M11.600 24.500C9 23.500 7.600 20.800 5.400 18.600 3.500 16.700 5.800 14.300 7.900 15.800L12.500 19.400Z";
const arc = (cx: number, cy: number, R: number, w: number, from: number, len: number) => { // a ring that starts thin and ends round
  const p = new Path2D(), n = 40, pt = (r: number, a: number) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const; for (let i = 0; i <= n; i++) { const a = from + (len * i) / n; p.lineTo(...pt(R, a)); } const e = from + len, h = pt(R - w / 2, e); p.arc(h[0], h[1], w / 2, e, e + Math.PI); for (let i = n; i >= 0; i--) { const t = i / n, a = from + len * t; p.lineTo(...pt(R - w * Math.sqrt(t), a)); } p.closePath(); return p; };
const ring = (cx: number, cy: number, R: number, r: number) => { const p = new Path2D(); p.arc(cx, cy, R, 0, TAU); p.closePath(); p.moveTo(cx + r, cy); p.arc(cx, cy, r, 0, TAU); return p; };
const disc = (cx: number, cy: number, r: number) => { const p = new Path2D(); p.arc(cx, cy, r, 0, TAU); return p; };

function role(K: Kit, r: Role, d: Design, hero: () => void): [number, number] {
  const motif = (x: number, y: number, s: number, deg = 0, o: Mat = {}) => K.at(x, y, deg, s, s, () => MOTIFS[d.motif](K, { bevel: 0.45, soft: 0.1, ...o })), track: Mat = { f: "solid", c: mix(K.b, NIGHT, 0.72), alpha: 0.8, spec: 0.4 };
  const small = (s: number) => K.at(d.hx * (1 - s), d.hy * (1 - s), 0, s, s, hero), spin = (cx: number, cy: number, R: number, w: number) => { K.part(ring(cx, cy, R, R - w), track); K.body(arc(cx, cy, R, w, K.p * TAU - 2.2, 4.4), { bevel: w / 2, soft: w * 0.12 }); };
  const heads = (deg: number) => K.at(16, 16, deg, 1, 1, () => K.body("M-13.200 0L-6.600 -6.200V-1.700H6.600V-6.200L13.200 0L6.600 6.200V1.700H-6.600V6.200Z", { bevel: 1.7 }));
  switch (r) {
    case "arrow": hero(); return [d.hx, d.hy];
    case "hand": K.body(THUMB, { bevel: 2 }); K.body(HAND, { bevel: 2.6 }); for (const [x, y] of [[22.2, 14.9], [18.4, 13.5], [14.6, 12.8]]) K.body(`M${x} ${y + 1.8}a1.850 1.850 0 0 1 3.700 0v4a1.850 1.850 0 0 1 -3.700 0Z`, { bevel: 1.8, drop: 0.5 }); K.acc("M11.400 26.600H24.600a1.300 1.300 0 0 1 1.300 1.300V29a1.300 1.300 0 0 1 -1.300 1.300H11.400a1.300 1.300 0 0 1 -1.300 -1.300V27.900a1.300 1.300 0 0 1 1.300 -1.300Z", { bevel: 1.4 }); motif(18, 23.3, 2.5); return [12.5, 3.2];
    case "text": K.body("M11.200 4.200C14.400 4.200 16 5.400 16 8.200V23.800C16 26.600 14.400 27.800 11.200 27.800M20.800 4.200C17.600 4.200 16 5.400 16 8.200M16 23.800C16 26.600 17.600 27.800 20.800 27.800", { w: 2.1, bevel: 1.05, soft: 0.15 }); motif(23.2, 20.6, 3); return [16, 16];
    case "wait": spin(16, 16, 13, 3.9); motif(16, 16, 6 + 0.35 * K.wave(2), d.turn ? K.p * 360 / d.turn : 8 * K.wave(1), { bevel: 0.6 }); return [16, 16];
    case "work": small(d.mid ? 0.62 : 0.76); K.at(0, 0, 0, 1, 1, () => spin(24.4, 24.4, 5.6, 2.3)); return [d.hx, d.hy];
    case "help": small(d.mid ? 0.62 : 0.76); K.acc(disc(24, 24, 5.8), { bevel: 2 }); K.part("M22.100 22.600a1.950 1.950 0 1 1 2.900 1.700c-.700.400-1 .8-1 1.500", { f: "solid", c: lum(K.b) > 0.4 && K.f !== "glow" && K.f !== "outline" && K.f !== "galaxy" ? "#1b2136" : "#ffffff", w: 1.45, bevel: 1, drop: 0 }); K.part(disc(24, 27.5, 0.85), { f: "solid", c: lum(K.b) > 0.4 && K.f !== "glow" && K.f !== "outline" && K.f !== "galaxy" ? "#1b2136" : "#ffffff", drop: 0 }); return [d.hx, d.hy];
    case "cross": K.body("M15 2.800H17V11.600H15ZM15 20.400H17V29.200H15ZM2.800 15H11.600V17H2.800ZM20.400 15H29.200V17H20.400Z", { bevel: 1, soft: 0.1 }); K.acc(disc(16, 16, 1.5), { bevel: 1.2 }); return [16, 16];
    case "move": K.body("M16 2.600L21 8.200H17.700V14.300H23.800V11L29.400 16L23.800 21V17.700H17.700V23.800H21L16 29.400L11 23.800H14.300V17.700H8.200V21L2.600 16L8.200 11V14.300H14.300V8.200H11Z", { bevel: 1.7 }); motif(16, 16, 3.5); return [16, 16];
    case "we": heads(0); motif(16, 16, 3.5); return [16, 16];
    case "ns": heads(90); motif(16, 16, 3.5); return [16, 16];
    case "nwse": heads(45); motif(16, 16, 3.5); return [16, 16];
    case "nesw": heads(-45); motif(16, 16, 3.5); return [16, 16];
    case "no": { const s = ring(16, 16, 12.2, 8.3); K.part(s, { f: ["galaxy", "glass", "chrome", "holo"].includes(K.f) ? "fade" : K.f, c: "#ff4259", c2: "#c81e4a", bevel: 1.9 }); K.part("M9.400 9.400L22.600 22.600", { f: ["galaxy", "glass", "chrome", "holo"].includes(K.f) ? "fade" : K.f, c: "#ff4259", c2: "#c81e4a", w: 3.6, bevel: 1.8, drop: 0.2 }); return [16, 16]; }
    case "up": K.body("M16 2.800L25.600 13.400H19.400V24.500a3.400 3.400 0 0 1 -6.800 0V13.400H6.400Z", { bevel: 2.2 }); motif(16, 23.6, 3.1); return [16, 3.2];
    case "pen": K.tl(() => { K.body("M-3.100 8.600H3.100V28.500H-3.100Z", { bevel: 2.4 }); K.acc("M-3.100 28H3.100V31.200a2 2 0 0 1 -2 2H-1.100a2 2 0 0 1 -2 -2Z", { bevel: 1.8 }); K.part("M0 0L3.100 9H-3.100Z", { f: "chrome", c: "#e8edf6", bevel: 1.8 }); K.acc("M-3.100 9.200H3.100V11.200H-3.100Z", { bevel: 1 }); K.part("M0 3.500V8", { c: "#2a3350", w: 0.7, bevel: 0.3, drop: 0 }); }, 3.4, 3.4); return [3.4, 3.4];
  }
}

/** A loaded picture or animation: frames share one size; ms is how long each stays. */
export interface OwnPic { frames: ImageBitmap[]; ms: number[]; w: number; h: number }
let own: OwnPic | null = null; export const setOwn = (p: OwnPic | null) => { own = p; };
export const getOwn = () => own;

export const design = (id: string) => DESIGNS.find((x) => x.id === id) ?? DESIGNS[0];
export const lookOf = (d: Design, keep?: Partial<PointerLook>): PointerLook => ({ px: 32, anim: true, ...keep, shape: d.id, finish: d.look[0], a: d.look[1], b: d.look[2] });
/** One picture of one role. p runs 0..1 through the loop; without it the pointer holds still. */
export function draw(r: Role, l: PointerLook, px: number, p?: number): { img: ImageData; hx: number; hy: number } {
  const d = design(l.shape), still = p === undefined, f = l.finish as Finish; let P = px, ss = px <= 40 ? 4 : px <= 84 ? 3 : 2;
  const cell = f === "pixel" ? Math.max(2, Math.round(px / 26)) : 0; if (cell) { P = Math.floor(px / cell); ss = 4; }
  const K = new Kit(P, ss, { f: f === "pixel" ? "solid" : f, a: l.a, b: l.b }, p ?? 0.22, still); if (cell) { K.rim = (32 / P) * 0.98; K.shade = 0; K.rimA = 1; K.m = [IN, 0, 0, IN, 16 - 16 * IN, 16 - 16 * IN]; }
  const mine = l.shape === "own" && own; let hx = d.hx, hy = d.hy;
  const hero = () => { if (mine) { const fr = own!.frames[still ? 0 : frameAt(own!, p!)], s = 32 / Math.max(own!.w, own!.h); K.rimA = 0; K.shade = 0; K.at((32 - own!.w * s) / 2, (32 - own!.h * s) / 2, 0, 1, 1, () => K.image(fr, own!.w * s, own!.h * s, !!l.sharp)); } else d.draw(K); };
  const D = mine ? { ...d, hx: (l.hx ?? 0) * 32, hy: (l.hy ?? 0) * 32, mid: false } : d; if (!mine) K.rim *= d.rim ?? 1; [hx, hy] = role(K, r, D, hero);
  let img = K.finish(); if (cell) img = blocks(img, px, cell);
  if (cell) [hx, hy] = [16 + (hx - 16) * IN, 16 + (hy - 16) * IN];
  const k = cell ? (P * cell) / 32 : px / 32, at = (v: number) => Math.min(px - 1, Math.max(0, Math.floor(v * k + 0.01))); return { img, hx: at(hx), hy: at(hy) };
}
const frameAt = (o: OwnPic, p: number) => { const all = o.ms.reduce((a, b) => a + b, 0); let t = (p % 1) * all; for (let i = 0; i < o.ms.length; i++) if ((t -= o.ms[i]) < 0) return i; return 0; };
/** Pixel outlines are fat, so everything inside shrinks a little. */
const IN = 0.92;
/** Hard-edged squares with few colours, like an old game. */
function blocks(s: ImageData, px: number, c: number) { const o = new ImageData(px, px), n = s.width; for (let y = 0; y < n * c; y++) for (let x = 0; x < n * c; x++) { const i = (((y / c) | 0) * n + ((x / c) | 0)) * 4, j = (y * px + x) * 4; if (s.data[i + 3] < 110) continue; for (let q = 0; q < 3; q++) o.data[j + q] = Math.round(s.data[i + q] / 36.4) * 36.4; o.data[j + 3] = 255; } return o; }
