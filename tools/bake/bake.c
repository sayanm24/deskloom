// Photographs the terrain once from the lake shore and saves what the live shader needs to relight it.
// gcc -O3 -march=native -ffast-math -fopenmp bake.c -o bake -lm && ./bake height.f32 out 4096 2304 2
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define N 4096
#define SPAN 14000.f
#define CELL (SPAN / N)
typedef float f;
static unsigned hs(int x, int y, int s) { unsigned h = x * 374761393u + y * 668265263u + s * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
static f h2(int x, int y, int s) { return (hs(x, y, s) & 0xffffff) / 16777215.f; }
static f T[256 * 256];
static inline f tt(int x, int y) { return T[((y & 255) << 8) | (x & 255)]; }
static inline f nz(f x, f y) { f i = floorf(x), j = floorf(y); int a = i, b = j; f u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (tt(a, b) * (1 - u) + tt(a + 1, b) * u) * (1 - v) + (tt(a, b + 1) * (1 - u) + tt(a + 1, b + 1) * u) * v; }
static inline f fbm(f x, f y, int o) { f a = .5f, r = 0; for (int i = 0; i < o; i++) { r += a * nz(x, y); f t = 1.6f * x + 1.2f * y + 3.7f; y = -1.2f * x + 1.6f * y + 1.3f; x = t; a *= .5f; } return r; }
static inline f rdg(f x, f y, int o) { f a = .5f, r = 0, w = 1; for (int i = 0; i < o; i++) { f n = 1 - fabsf(2 * nz(x, y) - 1); n *= n; r += a * n * w; w = fminf(1, n * 1.6f); f t = 1.6f * x + 1.2f * y + 5.1f; y = -1.2f * x + 1.6f * y + 2.9f; x = t; a *= .52f; } return r; }
static inline f cl(f x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static inline f ss(f a, f b, f x) { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }
static inline f mx(f a, f b, f t) { return a + (b - a) * t; }
static f *B, *S, *M[9];
static int MN[9];
static inline f smp(const f *h, int n, f x, f z) { f c = SPAN / n, u = (x + SPAN / 2) / c - .5f, v = z / c - .5f; u = u < 0 ? 0 : u > n - 1.01f ? n - 1.01f : u; v = v < 0 ? 0 : v > n - 1.01f ? n - 1.01f : v; int i = u, j = v; u -= i; v -= j; const f *q = h + (long)j * n + i; return (q[0] * (1 - u) + q[1] * u) * (1 - v) + (q[n] * (1 - u) + q[n + 1] * u) * v; }
static f cub(f a, f b, f c, f d, f t) { return b + .5f * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }
static f smc(const f *h, f x, f z) { f u = (x + SPAN / 2) / CELL - .5f, v = z / CELL - .5f; u = u < 1 ? 1 : u > N - 3 ? N - 3 : u; v = v < 1 ? 1 : v > N - 3 ? N - 3 : v; int i = u, j = v; u -= i; v -= j; f r[4]; for (int k = 0; k < 4; k++) { const f *q = h + (long)(j + k - 1) * N + i - 1; r[k] = cub(q[0], q[1], q[2], q[3], u); } return cub(r[0], r[1], r[2], r[3], v); }
static void blur(f *h, int r) { f *t = malloc(4L * N * N); for (int k = 0; k < 2; k++) {
#pragma omp parallel for
    for (int j = 0; j < N; j++) { double s = 0; for (int i = -r; i <= r; i++) s += h[(long)j * N + (i < 0 ? 0 : i)]; for (int i = 0; i < N; i++) { t[(long)j * N + i] = s / (2 * r + 1); int a = i - r, b = i + r + 1; s += h[(long)j * N + (b > N - 1 ? N - 1 : b)] - h[(long)j * N + (a < 0 ? 0 : a)]; } }
#pragma omp parallel for
    for (int i = 0; i < N; i++) { double s = 0; for (int j = -r; j <= r; j++) s += t[(long)(j < 0 ? 0 : j) * N + i]; for (int j = 0; j < N; j++) { h[(long)j * N + i] = s / (2 * r + 1); int a = j - r, b = j + r + 1; s += t[(long)(b > N - 1 ? N - 1 : b) * N + i] - t[(long)(a < 0 ? 0 : a) * N + i]; } }
  } free(t); }
typedef struct { f h; int kind; f k; } Hit; // kind 0 rock, 1 snow, 2 tree
/** Full surface: rock with ledges and cracks, snow lying on it, forest below. */
static inline Hit surf(f x, f z, f px) {
  f b = smc(B, x, z); Hit r = {b, 1, 0}; if (b < .6f) return (Hit){0, 3, 0};
  f s = smc(S, x, z), w1 = nz(x / 160, z / 160), dip = b + x * .16f - z * .09f + 34 * w1;
  f led = dip / 31; led -= floorf(led); led = ss(0, .72f, led) - led; f l2 = dip / 9.3f + w1 * 3; l2 -= floorf(l2); l2 = ss(0, .7f, l2) - l2;
  f wx = x + 9 * (nz(x / 23, z / 23) - .5f), wz = z + 9 * (nz(x / 23 + 7, z / 23) - .5f);
  f d = (rdg(wx / 74, wz / 74, px < 1.2f ? 7 : 6) - .42f) * 27 + led * 9 + l2 * 3.4f; f am = cl(b / 260); f rk = b + d * (.25f + .75f * am);
  f d2 = 0, sn = s + (nz(x / 34, z / 34) - .5f) * 3.6f + (nz(x / 11, z / 13) - .5f) * 1.1f;
  { // runnels down the steep snow, wind ribs on the open slopes, cracks where the glacier bends
    f gx = (smp(M[2], MN[2], x + 14, z) - smp(M[2], MN[2], x - 14, z)) / 28, gz = (smp(M[2], MN[2], x, z + 14) - smp(M[2], MN[2], x, z - 14)) / 28, sl = sqrtf(gx * gx + gz * gz) + 1e-4f, ux = gx / sl, uz = gz / sl, across = -uz * x + ux * z, down = ux * x + uz * z;
    f st = ss(.55f, 1.1f, sl); sn += st * ((rdg(across / 21 + nz(x / 60, z / 60) * 2, down / 190, 3) - .4f) * 7.5f) + (1 - st) * (rdg(x / 19 + z / 60, z / 9 - x / 70, 4) - .35f) * 1.5f;
    f cr = ss(.3f, .5f, sl) * ss(.95f, .7f, sl) * ss(.55f, .68f, nz(x / 210 + 40, z / 210)); if (cr > 0) { f q = b / 9.5f + 1.6f * nz(x / 26, z / 26) + .5f * nz(x / 7, z / 7); q -= floorf(q); sn -= cr * 5.5f * ss(.2f, .06f, fabsf(q - .5f)) * ss(.35f, .55f, nz(x / 44, z / 44 + 7)); }
    d2 = st; }
  rk += (rdg(x / 5.3f + b / 9, z / 5.3f - b / 11, 3) - .42f) * 1.9f * am; (void)d2; if (rk > sn) r = (Hit){rk, 0, cl((rk - sn) / 6)}; else r = (Hit){sn, 1, cl((sn - rk) / 5)};
  f line = 560 + 330 * (nz(x / 520, z / 520) - .5f) + 160 * (nz(x / 90, z / 90) - .5f);
  if (b < line + 60 && b > 2.5f) { f den = cl((line - b) / 200 + .1f) * ss(.32f, .5f, fbm(x / 210, z / 210, 4) + .12f); if (den > 0) { const f C = 6.4f; int ci = floorf(x / C - .5f), cj = floorf(z / C - .5f); for (int q = 0; q < 4; q++) { int i = ci + (q & 1), j = cj + (q >> 1); if (h2(i, j, 5) > den) continue; f cx = (i + .5f + (h2(i, j, 1) - .5f) * .7f) * C, cz = (j + .5f + (h2(i, j, 2) - .5f) * .7f) * C, ht = 8 + 15 * h2(i, j, 3) * (.5f + .5f * den), R = 1.7f + ht * .115f, dd = hypotf(x - cx, z - cz) / R; if (dd > 1) continue; f g = smp(B, N, cx, cz); f an = (nz(x * 1.7f, z * 1.7f) - .5f); f th = g + ht * (1 - powf(dd, .85f)) + an * 1.6f; if (th > r.h) r = (Hit){th, 2, h2(i, j, 4)}; } } }
  return r;
}
typedef struct { f a[3], n[3], z; f cov; } Px;
int main(int c, char **v) {
  int W = atoi(v[3]), H = atoi(v[4]), A = atoi(v[5]); f FOV = 62 * M_PI / 180, F = W / 2 / tanf(FOV / 2), HZ = .30f, cy = 5.5f, cz = 340, cx = 120;
  for (int i = 0; i < 65536; i++) T[i] = h2(i & 255, i >> 8, 77);
  f *h0 = malloc(4L * N * N); B = malloc(4L * N * N); S = malloc(4L * N * N); FILE *q = fopen(v[1], "rb"); if (fread(h0, 4, (long)N * N, q) != (long)N * N) return 1; fclose(q);
  f *tmp = B; B = h0;
#pragma omp parallel for
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { f x = (i + .5f) * CELL - SPAN / 2, z = (j + .5f) * CELL, a = smp(h0, N, x, z), k = cl(a / 60); f wx = x + k * (110 * (fbm(x / 520, z / 520, 3) - .44f) + 34 * (fbm(x / 110, z / 110 + 9, 3) - .44f)), wz = z + k * (110 * (fbm(x / 520 + 31, z / 520, 3) - .44f) + 34 * (fbm(x / 110 + 5, z / 110, 3) - .44f)); f h = smc(h0, wx, wz); h = h < 0 ? 0 : h; f pk = expf(-(powf((x + 500) / 1700, 2) + powf((z - 7600) / 1700, 2))); tmp[(long)j * N + i] = h * (1.34f + .34f * pk) + (h > 1 ? 1.5f * k : 0) - 1.2f; }
  B = tmp; free(h0);
  // Snow lies deep in hollows, thin on steep faces, and slides off cliffs.
  f *b1 = malloc(4L * N * N), *b2 = malloc(4L * N * N); memcpy(b1, B, 4L * N * N); memcpy(b2, B, 4L * N * N); blur(b1, 2); blur(b2, 9);
#pragma omp parallel for
  for (int j = 1; j < N - 1; j++) for (int i = 1; i < N - 1; i++) { long p = (long)j * N + i; f gx = (b1[p + 1] - b1[p - 1]) / (2 * CELL), gz = (b1[p + N] - b1[p - N]) / (2 * CELL), sl = sqrtf(gx * gx + gz * gz), hol = b2[p] - b1[p], alt = B[p]; f x = i * CELL, z = j * CELL; f dep = 13.f - 19.f * ss(.85f, 1.75f, sl) + 9 * cl((alt - 700) / 1300) - 9 * cl((650 - alt) / 650) + fmaxf(-6, fminf(hol, 14)) * .8f + (gx * .7f) * 3.2f + 9 * (fbm(x / 260, z / 260, 4) - .47f); S[p] = b1[p] * .45f + B[p] * .55f + dep; }
  free(b1); free(b2);
  M[0] = B; MN[0] = N; for (int l = 1; l < 9; l++) { int n = MN[l] = MN[l - 1] / 2, m = n * 2; M[l] = malloc(4L * n * n); for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) { f *g = M[l - 1] + (long)2 * j * m + 2 * i; f a = (g[0] + g[1] + g[m] + g[m + 1]) / 4, b = fmaxf(fmaxf(g[0], g[1]), fmaxf(g[m], g[m + 1])); M[l][(long)j * n + i] = a * .55f + b * .45f; } }
  Px *o = calloc((long)W * H, sizeof(Px)); f hy = H * (1 - HZ);
#pragma omp parallel for schedule(dynamic, 8)
  for (int X = 0; X < W; X++) for (int a = 0; a < A; a++) {
    f dx = (X + (a + .5f) / A - W / 2.f) / F, s = 60, top = 1e9f, ps = 0, py = 0; int have = 0; // top: highest row filled so far
    while (s < 13500) {
      f x = cx + dx * s, z = cz + s, px = s / F; if (z > SPAN - 30 || fabsf(x) > SPAN / 2 - 30) break; Hit t = surf(x, z, px); f y = hy - (t.h - cy) / s * F;
      if (!have) { top = y; have = 1; }
      if (y < top) { for (int r = (int)ceilf(top * A - .5f) - 1; r >= 0 && r + .5f >= y * A; r--) { f ry = (r + .5f) / A; if (ry >= top) continue; int R = r / A; if (R >= H) continue; f u = py > y ? cl((py - ry) / (py - y)) : 1; f d = ps + (s - ps) * u, wx = cx + dx * d, wz = cz + d, wy = cy + (hy - ry) / F * d; Hit g = surf(wx, wz, d / F); if (g.kind == 3) continue;
          f e = fmaxf(.35f, d / F * .9f); f gx = (surf(wx + e, wz, d / F).h - surf(wx - e, wz, d / F).h) / (2 * e), gz = (surf(wx, wz + e, d / F).h - surf(wx, wz - e, d / F).h) / (2 * e); f al[3], k = 1;
          if (g.kind == 1) { f gr = .9f + .05f * nz(wx / 3, wz / 3) + .05f * nz(wx / 90, wz / 90); al[0] = .86f * gr; al[1] = .885f * gr; al[2] = .92f * gr; f th = 1 - ss(0, .25f, g.k); for (int i = 0; i < 3; i++) al[i] *= 1 - .3f * th; }
          else if (g.kind == 0) { f y1 = wy + wx * .16f - wz * .09f, n1 = fbm(wx / 37 + wy / 29, wz / 37 - wy / 31, 5), n2 = fbm((wx + wz) / 5.f, wy / 3.2f, 4), band = nz(y1 / 26, 3.3f), b3 = nz(y1 / 5.5f, 8.1f); f n3 = rdg((wx - wz) / 7.f, wy / 6.f + wx / 9, 4); f l = .022f + .10f * n1 * n1 * 2 + .06f * (n2 - .47f) + .04f * (band - .5f) + .03f * (b3 - .5f); l = fmaxf(.012f, l) * (.45f + 1.25f * n3); f wm = cl(band * .8f + n1 * .5f - .3f); al[0] = l * mx(1.f, 1.16f, wm); al[1] = l * mx(1.01f, 1.03f, wm); al[2] = l * mx(1.1f, .88f, wm); f du = .75f * ss(.5f, .66f, n2) * ss(2.4f, .7f, hypotf(gx, gz)); al[0] = mx(al[0], .8f, du); al[1] = mx(al[1], .83f, du); al[2] = mx(al[2], .88f, du); gx += (n2 - nz((wx + wz) / 5.f + .3f, wy / 3.2f)) * .8f; }
          else { f sn = ss(.5f, .85f, nz(wx * 1.1f + 9, wz * 1.1f + wy * .8f)) * (.1f + .5f * g.k) * (.35f + .9f * cl(wy / 700)); al[0] = mx(.016f, .6f, sn); al[1] = mx(.026f, .64f, sn); al[2] = mx(.021f, .7f, sn); k = .55f; }
          f l = 1 / sqrtf(1 + (gx * gx + gz * gz) * k * k); Px *p = o + (long)R * W + X; for (int i = 0; i < 3; i++) p->a[i] += al[i]; p->n[0] -= gx * k * l; p->n[1] += l; p->n[2] -= gz * k * l; p->z += d; p->cov += 1; }
        top = y; }
      ps = s; py = y; s += fmaxf(.5f, s * (W > 2000 ? 5.5e-4f : 1.4e-3f)); if (top < 0) break;
    }
  }
  printf("seen\n"); fflush(stdout);
  // Light: when does the sun reach this spot, when does it leave, and how much sky does it see?
  f *out = calloc((long)W * H * 10, 4); const int SN = 72;
#pragma omp parallel for schedule(dynamic, 4)
  for (int Y = 0; Y < H; Y++) for (int X = 0; X < W; X++) {
    Px *p = o + (long)Y * W + X; f *r = out + ((long)Y * W + X) * 10; if (p->cov < .5f) { r[6] = 1e9f; continue; }
    f k = 1 / p->cov; for (int i = 0; i < 3; i++) r[i] = p->a[i] * k; f l = 1e-6f; for (int i = 0; i < 3; i++) l += p->n[i] * p->n[i]; l = 1 / sqrtf(l); for (int i = 0; i < 3; i++) r[3 + i] = p->n[i] * l; f d = r[6] = p->z * k; r[7] = p->cov / (A * A);
    f x = cx + (X + .5f - W / 2.f) / F * d, z = cz + d, y = cy + (hy - Y - .5f) / F * d + .8f; f nx = r[3], ny = r[4], nz_ = r[5], ao = 0, wt = 0; f jit = h2(X, Y, 9);
    for (int i = 0; i < 14; i++) { f an = (i + jit) * 6.28318f / 14, ca = cosf(an), sa = sinf(an), hz = -(nx * ca + nz_ * sa) / fmaxf(ny, .15f) * .9f; hz = fmaxf(hz, 0); f t = 5 * (1 + jit * .5f); int lv = 0; for (int s = 0; s < 20 && t < 6000; s++) { f e = (smp(M[lv], MN[lv], x + ca * t, z + sa * t) - y) / t; if (e > hz) hz = e; t *= 1.42f; lv = (int)fminf(8, fmaxf(0, log2f(t * .22f / CELL))); } ao += 1 / (1 + hz * hz); wt += 1; }
    r[8] = ao / wt;
    int st = -1, bs = 0, bl = 0; f edge0 = 0, edge1 = 0, be0 = 2, be1 = -1, prev = -1;
    for (int i = 0; i <= SN; i++) { f t = i / (f)SN, az = (62 + t * 236) * M_PI / 180, el = sinf(t * M_PI) * 37 * M_PI / 180, ta = tanf(el), ca = sinf(az), sa = cosf(az); // azimuth 0 looks straight ahead
      f m = 1e9f, tt2 = 3.5f + 2 * jit; int lv = 0; for (int s = 0; s < 64 && tt2 < 9000; s++) { f hh = smp(M[lv], MN[lv], x + ca * tt2, z + sa * tt2), g = (y + ta * tt2 - hh) / tt2; if (g < m) { m = g; if (m < -.03f) break; } if (y + ta * tt2 > 3300) break; tt2 += fmaxf(3.f, tt2 * .11f); lv = tt2 < 120 ? 0 : tt2 < 500 ? 1 : tt2 < 1500 ? 2 : 3; }
      if (m > 0 && st < 0) { st = i; edge0 = i ? (i - m / (m - prev + 1e-6f)) / SN : 0; } if ((m <= 0 || i == SN) && st >= 0) { edge1 = m > 0 ? 1.02f : (i - 1 + prev / (prev - m + 1e-6f)) / SN; if (i - st > bl) { bl = i - st; be0 = edge0; be1 = edge1; } st = -1; } prev = m; }
    (void)bs; r[9] = be0; p->z = be1;
  }
  char nm[300]; snprintf(nm, 300, "%s.f32", v[2]); q = fopen(nm, "wb"); int hd[2] = {W, H}; fwrite(hd, 4, 2, q); for (long i = 0; i < (long)W * H; i++) { fwrite(out + i * 10, 4, 10, q); fwrite(&o[i].z, 4, 1, q); } fclose(q);
}
