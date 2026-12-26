// The long hair a pet lets down for loud music. Each lock is a small rope that hangs from the head,
// so a headbang throws it and it falls back by itself.
import { put } from "./petface";
type P = [number, number];
/** x, y on the head, length, width, how far it stands out, and whether it hangs in front of the face. */
const LOCKS: [number, number, number, number, number, boolean][] = [
  [-46, 60, 150, 30, -34, false], [46, 60, 150, 30, 34, false], [-20, 50, 160, 34, -16, false], [20, 50, 160, 34, 16, false], [-66, 76, 132, 26, -30, false], [66, 76, 132, 26, 30, false],
  [4, 43, 104, 25, -76, true], [-4, 43, 104, 25, 76, true], [5, 41, 132, 25, -92, true], [-5, 41, 132, 25, 92, true], [-3, 42, 60, 18, -46, true], [4, 42, 54, 17, 40, true],
];
const N = 6, STEP = 1 / 120, HAIR = ["#2a2036", "#372a49", "#1d1628"];
export const maneArt = (front: boolean, accent: string) => LOCKS.map((l, i) => (l[5] !== front ? "" : `<path class="lock" data-l="${i}" fill="${i % 5 === 3 ? accent : HAIR[i % 2]}" stroke="${HAIR[2]}" stroke-width="2" stroke-linejoin="round"/>`)).join("");
const f = (n: number) => n.toFixed(1);

export class Mane {
  private ropes: { p: P[]; o: P[]; rest: P[] }[]; private left = 0; private was: [number, number, number] | null = null;
  private paths: Element[];
  constructor(root: Element) {
    this.paths = LOCKS.map((_, i) => root.querySelector(`[data-l="${i}"]`)!);
    // At rest a lock leaves the parting, arches over the head and hangs down.
    this.ropes = LOCKS.map(([x, y, len, , out, front]) => { const rest = Array.from({ length: N }, (_, k): P => { const t = k / (N - 1); return front ? [x + out * Math.sin(Math.min(1, t * 1.5) * 1.57), y + len * t ** 1.55] : [x + out * Math.sin(t * 1.57), y + len * t]; }); return { p: rest.map((q) => [...q] as P), o: rest.map((q) => [...q] as P), rest }; });
  }
  /** hx, hy, hr: where the head is now, as in its transform. */
  step(dt: number, hx: number, hy: number, hr: number) {
    const was = this.was ?? [hx, hy, hr]; this.left = Math.min(this.left + dt, 0.06); const n = Math.floor(this.left / STEP); if (!n) return; this.left -= n * STEP; this.was = [hx, hy, hr];
    for (let s = 1; s <= n; s++) {
      const k = s / n, X = was[0] + (hx - was[0]) * k, Y = was[1] + (hy - was[1]) * k, a = ((was[2] + (hr - was[2]) * k) * Math.PI) / 180, c = Math.cos(a), z = Math.sin(a), on = ([x, y]: P): P => [X + x * c - (y - 164) * z, Y + 164 + x * z + (y - 164) * c];
      for (const { p, o, rest } of this.ropes) {
        p[0] = on(rest[0]);
        for (let i = 1; i < N; i++) {
          const w = on(rest[i]), t = i / (N - 1), hold = 0.034 * (1 - t) ** 1.4 + 0.0028; // stiff at the root, free at the tip
          for (let j = 0; j < 2; j++) { const v = (p[i][j] - o[i][j]) * 0.982; o[i][j] = p[i][j]; p[i][j] += v + (w[j] - p[i][j]) * hold + (j ? 0.035 : 0); }
        }
        for (let q = 0; q < 3; q++) for (let i = 1; i < N; i++) {
          const L = Math.hypot(rest[i][0] - rest[i - 1][0], rest[i][1] - rest[i - 1][1]), dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], d = Math.hypot(dx, dy) || 1, e = (d - L) / d, m = i === 1 ? 1 : 0.5;
          p[i][0] -= dx * e * m; p[i][1] -= dy * e * m; if (i > 1) { p[i - 1][0] += dx * e * 0.5; p[i - 1][1] += dy * e * 0.5; }
        }
      }
    }
    this.ropes.forEach(({ p }, i) => put(this.paths[i], "d", ribbon(p, LOCKS[i][3])));
  }
}
/** A tapered shape around a rope. */
function ribbon(p: P[], w: number) {
  const a: P[] = [], b: P[] = []; p.forEach(([x, y], i) => { const q = p[Math.min(N - 1, i + 1)], r = p[Math.max(0, i - 1)], dx = q[0] - r[0], dy = q[1] - r[1], d = Math.hypot(dx, dy) || 1, t = i / (N - 1), h = (w / 2) * (0.62 + 0.5 * Math.sin(Math.min(1, t * 1.9) * 1.57)) * (1 - t ** 2.6); a.push([x - (dy / d) * h, y + (dx / d) * h]); b.unshift([x + (dy / d) * h, y - (dx / d) * h]); });
  // Through the middles between points, with the points as handles.
  const run = (l: P[]) => l.slice(1, -1).map((q, i) => { const n = l[i + 2], end = i === l.length - 3; return `Q${f(q[0])} ${f(q[1])} ${f(end ? n[0] : (q[0] + n[0]) / 2)} ${f(end ? n[1] : (q[1] + n[1]) / 2)}`; }).join("");
  return `M${f(a[0][0])} ${f(a[0][1])}${run(a)}L${f(b[0][0])} ${f(b[0][1])}${run(b)}Z`;
}
