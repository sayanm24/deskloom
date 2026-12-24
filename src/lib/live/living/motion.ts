// What moves a living picture: wind with gusts, strands that swing with weight, blinks, glances, breathing and flickering light.
import { clamp, mix, smooth } from "../core";
import type { Body, Light, Pack } from "./pack";

export const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const vn = (x: number) => { const i = Math.floor(x), f = x - i; return mix(rnd(i), rnd(i + 1), f * f * (3 - 2 * f)); };
/** Smooth noise, -1..1. */
export const sn = (x: number, s = 0) => vn(x + s * 97.3) * 2 - 1;

/** Wind crosses the picture as moving fronts, so what stands to the left moves first. */
export class Wind {
  push = 0; dir: [number, number]; steady: number; gusts: number; mean: number; travelled = 0;
  constructor(p: Pack) { const w = p.wind ?? {}; this.dir = w.dir ?? [1, -0.05]; this.steady = w.steady ?? 0.42; this.gusts = w.gusts ?? 0.75; this.mean = w.mean ?? 0.62; }
  force(x: number, t: number) {
    const q = t - x * 0.55 * Math.sign(this.dir[0] || 1); let g = this.steady * (0.55 + 0.9 * vn(q * 0.21 + 4));
    for (let i = Math.floor(q / 6.5), k = 0; k < 2; k++, i--) { const s = q - i * 6.5 - rnd(i * 3.1) * 3.6; if (s > 0) g += this.gusts * (0.35 + 0.65 * rnd(i * 7.7)) * smooth(0, 1.3, s) * Math.exp(-Math.max(0, s - 0.9) * 0.75); }
    return g;
  }
}

const N = 12, OUT = 32, HIST = 96, H = 1 / 90;
interface Chain { a0: number[]; seg: number[]; pts: [number, number][]; q: number[]; v: number[]; old: Float32Array; px: Float32Array; py: Float32Array; f: number; ph: number; amp: number; wave: number; late: number; mid: number; parent: number; ps: number }
/** Every lock swings like a weight on a string, with a second, quicker bend. The tip repeats what the root did a moment ago, so
 *  a gust runs down the lock and the end swings past before it settles. */
export class Strands {
  rows: number; data: Float32Array; private c: Chain[] = []; private parts: { i: number; s: Pack["strands"][0] }[] = []; private th = 0; private now = 0; private n = 0;
  constructor(p: Pack) {
    this.rows = Math.max(1, p.strands.length); this.data = new Float32Array(OUT * 2 * this.rows * 4);
    p.strands.forEach((s, i) => {
      if (!s.pts) { this.parts.push({ i, s }); this.c.push(null!); return; }
      const pts = s.pts, a0: number[] = [], seg: number[] = []; let len = 0; for (let j = 1; j < N; j++) { const dx = pts[j][0] - pts[j - 1][0], dy = pts[j][1] - pts[j - 1][1]; a0.push(Math.atan2(dy, dx)); seg.push(Math.hypot(dx, dy)); len += seg[j - 1]; }
      const f = clamp(0.8 * (0.32 / len) ** 0.4, 0.5, 1.5) * Math.sqrt(s.stiff);
      this.c.push({ a0, seg, pts, q: [0, 0], v: [0, 0], old: new Float32Array(HIST * 2), px: new Float32Array(N), py: new Float32Array(N), f, ph: rnd(i * 5.3) * 6.28, amp: s.amp / Math.sqrt(s.stiff), wave: s.wave, late: clamp(0.34 / f, 0.15, 0.75), mid: Math.atan2(pts[N - 1][1] - pts[2][1], pts[N - 1][0] - pts[2][0]), parent: s.parent?.[0] ?? -1, ps: s.parent?.[1] ?? 0 });
      for (let k = 0; k < OUT; k++) { const q = this.at(pts, (k / (OUT - 1)) * (N - 1)), o = (i * OUT * 2 + k) * 4; this.data[o] = q[0]; this.data[o + 1] = q[1]; }
    });
    this.parts.forEach(({ i, s }) => { for (let k = 0; k < OUT; k++) { const o = (i * OUT * 2 + k) * 4; this.data[o] = s.pivot![0]; this.data[o + 1] = s.pivot![1]; } });
  }
  private at(p: ArrayLike<ArrayLike<number>>, x: number): [number, number] { const i = Math.min(N - 2, Math.floor(x)), f = x - i, g = (k: number) => p[clamp(k, 0, N - 1)], c = (m: 0 | 1) => { const a = i ? g(i - 1)[m] : 2 * g(0)[m] - g(1)[m], b = g(i)[m], d = g(i + 1)[m], e = i < N - 2 ? g(i + 2)[m] : 2 * g(N - 1)[m] - g(N - 2)[m]; return 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f); }; return [c(0), c(1)]; }
  reset(t: number) { this.now = t; this.n = 0; for (const c of this.c) if (c) { c.q.fill(0); c.v.fill(0); c.old.fill(0); } }
  /** Moves on to the time t in small equal steps. k: wind strength, 1 is the pack's own. */
  step(w: Wind, t: number, k: number) {
    while (this.now < t) {
      this.now += H; this.n++; this.th += H * (1.7 + 1.2 * w.force(0.9, this.now)); w.push *= Math.exp(-H * 2.2);
      for (const c of this.c) {
        if (!c) continue; const x = c.pts[N - 1][0], raw = w.force(x, this.now), tb = 0.34 * sn(this.now * 0.8, c.ph) + 0.16 * sn(this.now * 1.9, c.ph * 2.3), an = c.mid + c.q[0], cs = Math.cos(an), sj = Math.sin(an);
        const fx = ((raw - w.mean) * w.dir[0] + tb * (0.3 + raw)) * k + w.push * 1.3, fy = ((raw - w.mean) * w.dir[1] + 0.3 * tb * raw) * k, aim = [c.amp * 0.24 * (cs * fy - sj * fx), c.amp * 0.13 * (0.25 + raw) * sn(this.now * 1.35, c.ph + 7) * k];
        for (let m = 0; m < 2; m++) { const om = 6.283 * c.f * (m ? 2.1 : 1); c.v[m] += (om * om * (aim[m] - c.q[m]) - 2 * (m ? 0.4 : 0.27) * om * c.v[m]) * H; c.q[m] += c.v[m] * H; c.old[(this.n % HIST) * 2 + m] = c.q[m]; }
      }
    }
  }
  /** Bend at s (0 root, 1 tip), read from the past. */
  private bend(c: Chain, s: number, t: number, w: number, k: number) {
    const back = clamp((this.now - t + H + s * c.late) / H, 0, HIST - 2), i = Math.floor(back), f = back - i, a = ((this.n - i + HIST * 4) % HIST) * 2, b = ((this.n - i - 1 + HIST * 4) % HIST) * 2, q0 = mix(c.old[a], c.old[b], f), q1 = mix(c.old[a + 1], c.old[b + 1], f);
    const v = q0 * (0.22 + 1.05 * s) + q1 * Math.sin(4.4 * s) + c.amp * c.wave * 0.085 * s * (0.3 + w) * k * Math.sin((this.th + (t - this.now) * 2.3) * (0.86 + 0.28 * rnd(c.ph)) - s * 4.4 + c.ph); return 0.9 * Math.tanh(v / 0.9);
  }
  /** Writes the bent strands into the table the shader reads. */
  write(w: Wind, t: number, k: number) {
    const D = this.data;
    this.c.forEach((c, i) => {
      if (!c) return; let x = c.pts[0][0], y = c.pts[0][1];
      if (c.parent >= 0 && this.c[c.parent]) { const p = this.c[c.parent], n = Math.round(c.ps * (N - 1)); x += p.px[n] - p.pts[n][0]; y += p.py[n] - p.pts[n][1]; }
      const g = Math.min(1.5, w.force(c.pts[N - 1][0], t)), a = c.seg.map((_, j) => this.bend(c, (j + 0.5) / (N - 1), t, g, k)); c.px[0] = x; c.py[0] = y; for (let j = 0; j < N - 1; j++) { x += Math.cos(c.a0[j] + a[j]) * c.seg[j]; y += Math.sin(c.a0[j] + a[j]) * c.seg[j]; c.px[j + 1] = x; c.py[j + 1] = y; }
      const q = Array.from(c.px, (v, j) => [v, c.py[j]]), an = Array.from(c.px, (_, j) => [j ? (a[j - 1] + a[Math.min(N - 2, j)]) / 2 : 0, 0]);
      for (let m = 0; m < OUT; m++) { const u = (m / (OUT - 1)) * (N - 1), p = this.at(q, u), r = this.at(an, u)[0], o = (i * OUT * 2 + OUT + m) * 4; D[o] = p[0]; D[o + 1] = p[1]; D[o + 2] = Math.sin(r); D[o + 3] = Math.cos(r); }
    });
    for (const { i, s } of this.parts) {
      const u = (t / s.seconds) * 2, r = ((0.62 * Math.sin(Math.PI * u + s.phase) + 0.55 * sn(u * 0.9, s.phase + 3)) * s.turn + s.wind * 6 * (w.force(s.pivot![0], t) - w.mean) * k) * 0.01745, a = 0.5 + 0.5 * sn(u * 0.7, s.phase + 9);
      for (let m = 0; m < OUT; m++) { const o = (i * OUT * 2 + OUT + m) * 4; D[o] = s.pivot![0] + s.shift[0] * a; D[o + 1] = s.pivot![1] + s.shift[1] * a; D[o + 2] = Math.sin(r); D[o + 3] = Math.cos(r); }
    }
  }
}

/** Blinks and glances of one person. Each has its own random numbers and its own first blink. */
export class Gaze {
  shut = 0; x = 0; y = 0; private n = 0; private next = 1.3; private from = -99; private kind = [0.075, 0.05, 0.2]; private turn = 0; private aim = [0, 0]; private twice = false;
  constructor(private o: NonNullable<Pack["blinks"]>, private who = 0) { this.n = who * 137; }
  reset(t: number) { this.next = t + 1.1 + this.who * 1.7; this.from = -99; this.turn = t + 0.5 + this.who * 0.9; this.shut = 0; this.x = this.y = 0; this.aim = [0, 0]; }
  step(t: number, dt: number, mx: number, my: number, follow: boolean) {
    const o = this.o, ev = o.every ?? [2.4, 6.2];
    if (t > this.turn) { this.n++; const r = rnd(this.n * 3.7), far = r > 0.45; this.aim = far ? [(rnd(this.n * 5.1) - 0.5) * 1.5, (rnd(this.n * 9.2) - 0.55) * 1.1] : [0, 0]; this.turn = t + (far ? 0.7 + 1.5 * rnd(this.n * 2.3) : 1.6 + 3.4 * rnd(this.n * 2.9)); if (far && rnd(this.n * 4.4) > 0.72 && this.next > t + 0.5) this.next = t; }
    // Eyes jump, then rest.
    const k = 1 - Math.exp(-dt / 0.032), tx = clamp(this.aim[0] + (follow ? mx * 1.5 : 0), -1, 1), ty = clamp(this.aim[1] + (follow ? my * 1.3 : 0), -1, 1); this.x += (tx + 0.03 * sn(t * 3, 5) - this.x) * k; this.y += (ty + 0.03 * sn(t * 2.7, 8) - this.y) * k;
    if (t > this.next) { this.n++; const r = rnd(this.n * 6.3), slow = !this.twice && r < (o.slow ?? 0.14); this.from = t; this.kind = slow ? [0.36, (o.hold ?? 0.55) * (0.6 + 1.2 * rnd(this.n * 8.8)), 0.62] : [0.07 + 0.02 * r, 0.04, 0.17 + 0.07 * r]; this.twice = !this.twice && !slow && rnd(this.n * 1.9) < (o.double ?? 0.22); const all = this.kind[0] + this.kind[1] + this.kind[2]; this.next = t + all + (this.twice ? 0.09 : mix(ev[0], ev[1], rnd(this.n * 7.1) ** 1.3)); }
    const s = t - this.from, [a, h, b] = this.kind, z = s - a - h; this.shut = s < 0 || z > b ? 0 : s < a ? (s / a) ** 1.7 : z < 0 ? 1 : (1 - z / b) ** 2 * (1 + 2 * (z / b)) ** 0.6; this.shut = clamp(this.shut);
  }
}
/** Breath, 0..1: in, a short rest, slowly out. */
export const breath = (b: Body, t: number) => { const u = (((t / b.seconds) % 1) + 1) % 1; return u < 0.4 ? smooth(0, 0.4, u) : u < 0.46 ? 1 : 1 - smooth(0.46, 0.96, u); };
export function flicker(l: Light, t: number, i: number): number {
  const q = t * l.speed;
  switch (l.flicker) {
    case "candle": return 1 + 0.2 * sn(q * 1.7, i) + 0.15 * sn(q * 5.1, i + 20) + 0.08 * sn(q * 11, i + 40) - 0.32 * smooth(0.9, 1, vn(q * 0.9 + i * 13));
    case "fire": return 1 + 0.36 * sn(q * 2.6, i) + 0.26 * sn(q * 6.3, i + 20) + 0.12 * sn(q * 13, i + 40);
    case "lamp": return 1 + 0.05 * sn(q * 1.1, i) - 0.4 * smooth(0.955, 0.99, vn(q * 2.2 + i * 31));
    case "sun": return 1 + 0.42 * sn(q * 0.16, i) + 0.16 * sn(q * 0.45, i + 9);
    case "pulse": return 1 + 0.5 * Math.sin((q * 6.283) / l.seconds + i);
    case "pass": { const u = (((q / l.seconds + i * 0.37) % 1) + 1) % 1; return 1 + smooth(0, 0.18, u) * smooth(1, 0.82, u); }
  }
  return 1;
}
