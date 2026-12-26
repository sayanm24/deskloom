// Midtown Manhattan as it stands: real footprints and heights (made by tools/bake/city). Metres, y up, uptown is +z, the origin is One Times Square.
export interface City { solid: ArrayBuffer; count: number; index: Uint32Array<ArrayBuffer>; boards: Float32Array; lanes: Float32Array }
/** How wide one window bay is in each facade, so walls end between windows and not through them. */
const BAY = [5.5, 3.7, 3.7, 5.5, 3.7, 3.7, 3.7, 3.7, 3.7, 3.7, 3.7, 2.1, 2.3, 0, 0, 0];
export const STRIDE = 20;
export async function city(): Promise<City> {
  const r = await fetch("/scenes/incursion/city.bin").catch(() => null); if (!r?.ok) throw new Error("A file for this wallpaper is missing. Reinstall DeskLoom to get it back.");
  const b = await r.arrayBuffer(), d = new DataView(b), n = d.getUint32(4, true), nb = d.getUint32(8, true), nl = d.getUint32(12, true); let cap = 1 << 19, out = new ArrayBuffer(cap * STRIDE), v = new DataView(out), k = 0; const ix: number[] = [];
  let T = [0, 0, 0], S = 0, B = 0;
  const put = (x: number, y: number, z: number, u: number, nx: number, ny: number, nz: number, m: number) => {
    if (k === cap) { const o = new Uint8Array(out); cap *= 2; out = new ArrayBuffer(cap * STRIDE); new Uint8Array(out).set(o); v = new DataView(out); }
    const q = k * STRIDE; v.setInt16(q, x, true); v.setInt16(q + 2, y, true); v.setInt16(q + 4, z, true); v.setInt16(q + 6, u * 10, true); v.setInt8(q + 8, nx * 127); v.setInt8(q + 9, ny * 127); v.setInt8(q + 10, nz * 127); v.setUint8(q + 11, m); v.setUint8(q + 12, T[0]); v.setUint8(q + 13, T[1]); v.setUint8(q + 14, T[2]); v.setUint8(q + 15, S); v.setInt16(q + 16, B, true); return k++;
  };
  const wall = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number, nx: number, nz: number, m: number, u0: number, u1: number, tx = ax, tz = az, sx = bx, sz = bz, ny = 0) => { const a = put(ax, y0, az, u0, nx, ny, nz, m); put(bx, y0, bz, u1, nx, ny, nz, m); put(sx, y1, sz, u1, nx, ny, nz, m); put(tx, y1, tz, u0, nx, ny, nz, m); ix.push(a, a + 1, a + 2, a, a + 2, a + 3); };
  let p = 20; for (let i = 0; i < n; i++) {
    const c = d.getUint8(p), t = d.getUint8(p + 1), m = d.getUint8(p + 2), f = d.getUint8(p + 3); T = [d.getUint8(p + 4), d.getUint8(p + 5), d.getUint8(p + 6)]; S = d.getUint8(p + 7); B = d.getInt16(p + 8, true); const top = d.getInt16(p + 10, true); p += 14;
    const X: number[] = [], Z: number[] = []; for (let j = 0; j < c; j++) { X.push(d.getInt16(p, true)); Z.push(d.getInt16(p + 2, true)); p += 4; } const W = new Uint8Array(b, p, c); p += c; const tri = new Uint8Array(b, p, t * 3); p += t * 3; if (p & 1) p++;
    const N: [number, number][] = X.map((_, j) => { const e = (j + 1) % c, dx = X[e] - X[j], dz = Z[e] - Z[j], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; });
    if (f & 2) { const cx = X.reduce((s, x) => s + x, 0) / c, cz = Z.reduce((s, x) => s + x, 0) / c; for (let j = 0; j < c; j++) { const e = (j + 1) % c; wall(X[j], Z[j], X[e], Z[e], B, top, N[j][0] * 0.8, N[j][1] * 0.8, m, 0, 2, cx, cz, cx, cz, 0.6); } continue; }
    const rim = f & 1 ? 11 : 0; let u = (S & 7) * 3.7;
    for (let j = 0; j < c; j++) { const e = (j + 1) % c, l = Math.hypot(X[e] - X[j], Z[e] - Z[j]) / 10, blank = W[j] && m < 13, mm = blank ? 13 : m, by = blank ? 0 : BAY[m], w = by ? Math.max(1, Math.round(l / by)) * by : l; wall(X[j], Z[j], X[e], Z[e], B, top + rim, N[j][0], N[j][1], mm, u, u + w); u += w; if (u > 1500) u = 0; }
    if (rim) { // the low wall around a roof
      const I = X.map((x, j) => { const a = N[(j + c - 1) % c], q = N[j], h = 1 + a[0] * q[0] + a[1] * q[1], s = Math.min(3.5, 3.5 / Math.max(h, 0.25)); return [x - (a[0] + q[0]) * s, Z[j] - (a[1] + q[1]) * s]; });
      for (let j = 0; j < c; j++) { const e = (j + 1) % c; wall(I[j][0], I[j][1], I[e][0], I[e][1], top, top + rim, -N[j][0], -N[j][1], 14, 0, 3); const a = put(X[j], top + rim, Z[j], 0, 0, 1, 0, 14); put(X[e], top + rim, Z[e], 0, 0, 1, 0, 14); put(I[e][0], top + rim, I[e][1], 0, 0, 1, 0, 14); put(I[j][0], top + rim, I[j][1], 0, 0, 1, 0, 14); ix.push(a, a + 1, a + 2, a, a + 2, a + 3); }
    }
    if (!(f & 4)) { const a = k; for (let j = 0; j < c; j++) put(X[j], top, Z[j], 0, 0, 1, 0, 15); for (let j = 0; j < t * 3; j++) ix.push(a + tri[j]); }
  }
  p = (p + 3) & ~3; const boards = new Float32Array(b.slice(p, p + nb * 28)); p += nb * 28; return { solid: out, count: k, index: new Uint32Array(ix), boards, lanes: new Float32Array(b.slice(p, p + nl * 32)) };
}
