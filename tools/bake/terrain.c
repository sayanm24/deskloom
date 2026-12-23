// Grows a mountain range the way rivers and rockfall do, then saves it as raw floats (metres).
// gcc -O3 -march=native -ffast-math -fopenmp terrain.c -o terrain -lm && ./terrain height.f32
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define SPAN 14000.f
typedef float f;
static unsigned hs(int x, int y, int s) { unsigned h = x * 374761393u + y * 668265263u + s * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
static f h2(int x, int y, int s) { return (hs(x, y, s) & 0xffffff) / 16777215.f; }
static f nz(f x, f y, int s) { int i = floorf(x), j = floorf(y); f u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); return (h2(i, j, s) * (1 - u) + h2(i + 1, j, s) * u) * (1 - v) + (h2(i, j + 1, s) * (1 - u) + h2(i + 1, j + 1, s) * u) * v; }
static f fbm(f x, f y, int o, int s) { f a = .5f, r = 0; for (int i = 0; i < o; i++) { r += a * nz(x, y, s + i); f t = 1.6f * x + 1.2f * y; y = -1.2f * x + 1.6f * y; x = t; a *= .5f; } return r; }
static f ss(f a, f b, f x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
static f seg(f x, f z, f ax, f az, f bx, f bz) { f dx = bx - ax, dz = bz - az, t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t; return hypotf(x - ax - dx * t, z - az - dz * t); }
/** How fast the ground is pushed up. x is left/right of the camera, z is away from it. */
static f uplift(f x, f z) {
  f wx = x + 1300 * (fbm(x / 2600, z / 2600, 4, 11) - .47f), wz = z + 1300 * (fbm(x / 2600 + 9, z / 2600, 4, 23) - .47f);
  struct { f x, z, r, a; } P[] = {{-500, 7600, 1750, 1.32f}, {-1900, 8100, 1500, .74f}, {900, 7900, 1300, .78f}, {3300, 7300, 1900, .92f}, {-4300, 7600, 1900, .86f}, {5200, 9000, 2200, .8f}, {-6200, 9200, 2300, .8f}, {1900, 10600, 2600, .72f}, {-2600, 11200, 2600, .74f}};
  f u = 0;
  for (int i = 0; i < 9; i++) { f d = hypotf(wx - P[i].x, wz - P[i].z) / P[i].r; f b = P[i].a * expf(-d * 1.15f) * 1.25f; u = u > b ? u + b * .16f : b + u * .16f; }
  f lf = seg(wx, wz, -2300, 3900, -5600, 6300), rf = seg(wx, wz, 2500, 3500, 5600, 6000);
  u += .42f * expf(-lf * lf / 1.7e6f) + .38f * expf(-rf * rf / 1.6e6f);
  f lake = hypotf((x - 150) / 2900, (z - 700) / (2150 + 420 * (fbm(x / 900, 3, 3, 5) - .5f)));
  return u * ss(.98f, 1.45f, lake) * (.72f + .56f * fbm(x / 700, z / 700, 4, 41));
}
/** Fills pits so every raindrop finds its way out; without this the range never forms valleys. */
static void flood(const f *h, f *w, int n, const f *U) {
  int N = n * n, m = 0, *q = malloc(4L * (N + 1)); char *done = calloc(N, 1);
#define PUSH(c) { int k = m++; while (k) { int p = (k - 1) >> 1; if (w[q[p]] <= w[c]) break; q[k] = q[p]; k = p; } q[k] = c; }
  for (int c = 0; c < N; c++) { int i = c % n, j = c / n; if (U[c] <= 1e-4f || !i || !j || i == n - 1 || j == n - 1) { w[c] = h[c]; done[c] = 1; PUSH(c) } }
  while (m) { int c = q[0], l = q[--m], k = 0; for (;;) { int a = 2 * k + 1; if (a >= m) break; if (a + 1 < m && w[q[a + 1]] < w[q[a]]) a++; if (w[q[a]] >= w[l]) break; q[k] = q[a]; k = a; } q[k] = l;
    int i = c % n, j = c / n; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) if ((x || y) && i + x >= 0 && j + y >= 0 && i + x < n && j + y < n) { int e = c + y * n + x; if (done[e]) continue; done[e] = 1; w[e] = fmaxf(h[e], w[c] + .02f + .03f * h2(e, 7, 1)); PUSH(e) } }
  free(q); free(done);
}
static void evolve(f *h, int n, int it, f dt, f K, f talus) {
  int N = n * n, *rc = malloc(4 * N), *nd = calloc(N + 1, 4), *di = malloc(4 * N), *st = malloc(4 * N), *don = malloc(4 * N); f *A = malloc(4 * N), dx = SPAN / n, *U = malloc(4 * N), *hk = malloc(4 * N), *w = malloc(4 * N);
#pragma omp parallel for
  for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) { f x = (i + .5f) * dx - SPAN / 2, z = (j + .5f) * dx; U[j * n + i] = uplift(x, z); f q = fbm(x / 420 + 7, z / 420, 5, 77); hk[j * n + i] = .55f + 1.1f * q * q * 2; }
  for (int k = 0; k < it; k++) {
    flood(h, w, n, U);
#pragma omp parallel for
    for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) {
      int c = j * n + i, b = c; f best = 0; if (U[c] > 1e-4f && i && j && i < n - 1 && j < n - 1) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) if (x || y) { int q = c + y * n + x; f s = (w[c] - w[q]) / (x && y ? 1.41421f : 1) * (.93f + .14f * h2(i * 3 + x, j * 3 + y, k & 7)); if (s > best) best = s, b = q; } rc[c] = b; }
    memset(nd, 0, 4 * (N + 1)); for (int c = 0; c < N; c++) nd[rc[c]]++; int s = 0; for (int c = 0; c < N; c++) { di[c] = s; s += nd[c]; nd[c] = 0; } for (int c = 0; c < N; c++) { int r = rc[c]; don[di[r] + nd[r]++] = c; }
    int m = 0; for (int c = 0; c < N; c++) if (rc[c] == c) { int p = m; st[m++] = c; while (p < m) { int q = st[p++]; for (int e = 0; e < nd[q]; e++) { int w = don[di[q] + e]; if (w != q) st[m++] = w; } } }
    for (int c = 0; c < N; c++) A[c] = dx * dx; for (int p = m - 1; p >= 0; p--) if (rc[st[p]] != st[p]) A[rc[st[p]]] += A[st[p]];
    for (int p = 0; p < m; p++) { int c = st[p], r = rc[c]; if (r == c) { if (U[c] <= 1e-4f) h[c] = h[c] * .9f; continue; } f L = (abs(c - r) == 1 || abs(c - r) == n) ? dx : dx * 1.41421f; f F = K * hk[c] * powf(A[c], .46f) * dt / L; h[c] = (h[c] + U[c] * dt + F * h[r]) / (1 + F); f mx = h[r] + talus * (1.1f - .35f * hk[c]) * L; if (h[c] > mx) h[c] = mx; }
  }
  free(rc); free(nd); free(di); free(st); free(don); free(A); free(U); free(hk); free(w);
}
static f cub(f a, f b, f c, f d, f t) { return b + .5f * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }
static f *up(f *h, int n, int m) { f *o = malloc(4L * m * m);
#pragma omp parallel for
  for (int j = 0; j < m; j++) for (int i = 0; i < m; i++) { f x = (i + .5f) * n / m - .5f, y = (j + .5f) * n / m - .5f; int a = floorf(x), b = floorf(y); f r[4]; for (int k = -1; k < 3; k++) { int yy = b + k; yy = yy < 0 ? 0 : yy >= n ? n - 1 : yy; f q[4]; for (int l = -1; l < 3; l++) { int xx = a + l; xx = xx < 0 ? 0 : xx >= n ? n - 1 : xx; q[l + 1] = h[yy * n + xx]; } r[k + 1] = cub(q[0], q[1], q[2], q[3], x - a); } o[(long)j * m + i] = cub(r[0], r[1], r[2], r[3], y - b); }
  free(h); return o; }
/** Rain drops carry rock downhill: carves gullies and fills their feet. */
static void rain(f *h, int n, long drops) {
  unsigned s = 12345; const int R = 3; f w[49], sum = 0; for (int y = -R; y <= R; y++) for (int x = -R; x <= R; x++) { f d = R + .5f - hypotf(x, y); w[(y + R) * 7 + x + R] = d > 0 ? d : 0; sum += d > 0 ? d : 0; } for (int i = 0; i < 49; i++) w[i] /= sum;
  f cell = SPAN / n;
  for (long d = 0; d < drops; d++) {
    s = s * 1664525u + 1013904223u; f px = 5 + (s >> 8) / 16777216.f * (n - 11); s = s * 1664525u + 1013904223u; f py = 5 + (s >> 8) / 16777216.f * (n - 11), dx = 0, dy = 0, v = 1, wa = 1, sed = 0;
    for (int k = 0; k < 70; k++) {
      int x = px, y = py; f u = px - x, t = py - y; f *q = h + (long)y * n + x, a = q[0], b = q[1], c = q[n], e = q[n + 1]; f gx = (b - a) * (1 - t) + (e - c) * t, gy = (c - a) * (1 - u) + (e - b) * u, h0 = a * (1 - u) * (1 - t) + b * u * (1 - t) + c * (1 - u) * t + e * u * t; if (h0 < 3) break;
      dx = dx * .12f - gx * .88f; dy = dy * .12f - gy * .88f; f l = hypotf(dx, dy); if (l < 1e-5f) break; dx /= l; dy /= l; f nx = px + dx, ny = py + dy; if (nx < 5 || ny < 5 || nx > n - 6 || ny > n - 6) break; int X = nx, Y = ny; f U = nx - X, T = ny - Y; f *Q = h + (long)Y * n + X; f h1 = Q[0] * (1 - U) * (1 - T) + Q[1] * U * (1 - T) + Q[n] * (1 - U) * T + Q[n + 1] * U * T, dh = (h1 - h0) / cell;
      f cap = fmaxf(-dh, .012f) * v * wa * 5.f;
      if (sed > cap || dh > 0) { f m = dh > 0 ? fminf(dh * cell, sed) : (sed - cap) * .25f; sed -= m; q[0] += m * (1 - u) * (1 - t); q[1] += m * u * (1 - t); q[n] += m * (1 - u) * t; q[n + 1] += m * u * t; }
      else { f m = fminf((cap - sed) * .22f, -dh * cell); for (int yy = -R; yy <= R; yy++) for (int xx = -R; xx <= R; xx++) h[(long)(y + yy) * n + x + xx] -= m * w[(yy + R) * 7 + xx + R]; sed += m; }
      v = sqrtf(fmaxf(.01f, v * v - dh * 6)); if (v > 5) v = 5; wa *= .982f; px = nx; py = ny;
    }
  }
}
int main(int c, char **v) {
  const f K = c > 3 ? atof(v[3]) : .0042f; int n = 512; f *h = malloc(4L * n * n); for (int i = 0; i < n * n; i++) h[i] = 4 * h2(i % n, i / n, 3) + 40 * fbm((i % n) / 40.f, (i / n) / 40.f, 4, 9);
  evolve(h, n, 200, 14, K, 1.15f); h = up(h, n, 1024); n = 1024; evolve(h, n, 40, 8, K, 1.3f); h = up(h, n, 2048); n = 2048; evolve(h, n, 14, 5, K, 1.5f);
  h = up(h, n, 4096); n = 4096; rain(h, n, c > 2 ? atol(v[2]) : 2500000);
  f mx = 0; for (long i = 0; i < (long)n * n; i++) mx = h[i] > mx ? h[i] : mx; printf("highest %.0f\n", mx);
  FILE *o = fopen(v[1], "wb"); fwrite(h, 4, (long)n * n, o); fclose(o);
}
