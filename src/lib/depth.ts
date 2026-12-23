// Quick depth estimate: things lower in the frame and different from the border sit closer.
// Edges are then snapped to the picture (guided filter) so layers separate cleanly. The brush fixes the rest.
const box = (a: Float32Array, w: number, h: number, r: number) => {
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { s += a[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[y * w + x - r - 1]; n--; } if (x >= 0) t[y * w + x] = s / n; } }
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; n--; } if (y >= 0) o[y * w + x] = s / n; } }
  return o;
};
const mul = (a: Float32Array, b: Float32Array) => a.map((v, i) => v * b[i]);

export function autoDepth(img: HTMLImageElement): HTMLCanvasElement {
  const k = 512 / Math.max(img.width, img.height), w = Math.max(8, Math.round(img.width * k)), h = Math.max(8, Math.round(img.height * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h), px = d.data, N = w * h, lum = new Float32Array(N), raw = new Float32Array(N);
  // Average colour of the top and upper sides stands in for "background".
  const bg = [0, 0, 0]; let n = 0;
  for (let y = 0; y < h * 0.7; y += 2) for (let x = 0; x < w; x += 2) if (y < h * 0.12 || x < w * 0.06 || x > w * 0.94) { const i = (y * w + x) * 4; bg[0] += px[i]; bg[1] += px[i + 1]; bg[2] += px[i + 2]; n++; }
  for (let i = 0; i < 3; i++) bg[i] /= n || 1;
  for (let i = 0; i < N; i++) {
    const r = px[i * 4], G = px[i * 4 + 1], b = px[i * 4 + 2], x = (i % w) / w, y = ((i / w) | 0) / h;
    lum[i] = (0.3 * r + 0.59 * G + 0.11 * b) / 255;
    const diff = Math.min(1, Math.hypot(r - bg[0], G - bg[1], b - bg[2]) / 190), mid = Math.exp(-(((x - 0.5) / 0.34) ** 2));
    raw[i] = 0.55 * y ** 1.3 + 0.45 * diff * (0.35 + 0.65 * mid);
  }
  const R = Math.round(w / 22), eps = 0.0016, mI = box(lum, w, h, R), mP = box(raw, w, h, R), cII = box(mul(lum, lum), w, h, R), cIP = box(mul(lum, raw), w, h, R);
  const A = new Float32Array(N), B = new Float32Array(N);
  for (let i = 0; i < N; i++) { A[i] = (cIP[i] - mI[i] * mP[i]) / (cII[i] - mI[i] ** 2 + eps); B[i] = mP[i] - A[i] * mI[i]; }
  const mA = box(A, w, h, R), mB = box(B, w, h, R); let lo = 9, hi = -9;
  for (let i = 0; i < N; i++) { raw[i] = mA[i] * lum[i] + mB[i]; lo = Math.min(lo, raw[i]); hi = Math.max(hi, raw[i]); }
  for (let i = 0; i < N; i++) { const v = ((raw[i] - lo) / (hi - lo || 1)) * 255; px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; px[i * 4 + 3] = 255; }
  g.putImageData(d, 0, 0); return c;
}

export function depthFrom(img: HTMLImageElement, like: HTMLImageElement) {
  const k = 512 / Math.max(like.width, like.height), c = document.createElement("canvas"); c.width = like.width * k; c.height = like.height * k;
  const g = c.getContext("2d")!; g.filter = "grayscale(1)"; g.drawImage(img, 0, 0, c.width, c.height); return c;
}

/** near: 1 pulls closer, 0 pushes back. u,v are 0..1 from the top left. */
export function brush(c: HTMLCanvasElement, u: number, v: number, radius: number, near: number) {
  const g = c.getContext("2d")!, x = u * c.width, y = v * c.height, r = Math.max(2, radius * c.width), s = near * 255;
  const q = g.createRadialGradient(x, y, r * 0.35, x, y, r); q.addColorStop(0, `rgba(${s},${s},${s},.3)`); q.addColorStop(1, `rgba(${s},${s},${s},0)`);
  g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}
