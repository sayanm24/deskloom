// Living pictures: one picture taken apart into layers (tools/living/build.py) and put back together, moving, for every frame.
// Hair and cloth hang on simulated strands, eyes blink and look around, light flickers, and weather falls between the layers.
import { clamp, drop, floats, pass, prog, target, type Frame, type Make, type Target } from "./core";
import { Effects, type Scene } from "./living/fx";
import { DOWN, EYE_FS, FINAL, LAYER_FS, LAYER_VS, UP } from "./living/glsl";
import { breath, flicker, Gaze, sn, Strands, Wind } from "./living/motion";
import { at, readMesh, readPack, readPicture, table } from "./living/pack";

const LEVELS = 5;
export const living = (src: string): Make => async (gl, first) => {
  floats(gl); const p = await readPack(src), small = gl.canvas.width < 1200 && !first.view ? 0.5 : 1;
  const layer = prog(gl, LAYER_FS, LAYER_VS), eye = p.eyes.length ? prog(gl, EYE_FS, LAYER_VS) : null, down = prog(gl, DOWN), up = prog(gl, UP), final = prog(gl, FINAL), fx = new Effects(gl, p);
  const [layers, eyes, maps, relief] = await Promise.all([
    Promise.all(p.layers.map(async (l) => ({ l, img: await readPicture(gl, at(src, l.img), small, !!l.strip), mesh: await readMesh(gl, at(src, l.mesh)), flow: l.flow ? await readPicture(gl, at(src, l.flow), 1) : null }))),
    Promise.all(p.eyes.map(async (e) => ({ e, img: await readPicture(gl, at(src, e.img), 1), mesh: await readMesh(gl, at(src, e.mesh)), lids: table(gl, e.lids.length, 1, new Float32Array(e.lids.flat())) }))),
    p.maps ? readPicture(gl, at(src, p.maps), 1) : null, p.relief ? readPicture(gl, at(src, p.relief), 1) : null,
  ]);
  const wind = new Wind(p), hair = new Strands(p), gazes = Array.from({ length: Math.max(1, p.bodies.length) }, (_, i) => new Gaze(p.blinks ?? {}, i)), bends = table(gl, 64, hair.rows, hair.data), aspect = p.w / p.h, g = p.grade, named = (n?: string) => layers.find((x) => x.l.name === n);
  let main: Target | null = null, chain: Target[] = [], back: Target[] = [], last = -9, air = 0, mx = 0;
  const std = (o: Record<string, unknown>, k: string) => { const s = p.settings.find((x) => x.k === k), v = o[k] ?? s?.d ?? 0.5; return typeof v === "boolean" ? +v : Number(v); };
  const sway = (i: number, t: number, look: number) => { const b = p.bodies[i], a = (0.0085 * sn(t * 0.17, i) + 0.0042 * sn(t * 0.43, i + 5)) * b.turn; return [b.pivot[0], b.pivot[1], a + look * 0.006 * b.look, (0.0036 * sn(t * 0.14, i + 9) + 0.0012 * sn(t * 0.37, i + 3)) * b.shift + look * 0.0045 * b.look]; };
  const run = (t: number, dt: number, k: number, fx: number, fy: number, follow: boolean) => { hair.step(wind, t, k); air += dt * (0.1 + 0.34 * wind.force(0.9, t)) * wind.dir[0] * (0.25 + 1.5 * k * 0.5); for (const g of gazes) g.step(t, dt, fx, fy, follow); };
  const clear = (t: number) => { hair.reset(t - 4); for (const g of gazes) g.reset(t); wind.push = 0; air = t * 0.2 * wind.dir[0]; };

  return { draw(f: Frame) {
    const o = f.opts, t = f.t, k = std(o, "wind") * 2, amt = std(o, "effects"), glow = std(o, "glow"), deep = std(o, "depth"), fxm = (f.x - 0.5) * 2, fym = (f.y - 0.5) * 2, follow = p.settings.some((s) => s.k === "gaze") ? o.gaze !== false : false;
    // Start from a settled picture, also after a jump in time.
    if (Math.abs(t - last) > 0.4 || last < 0) { clear(t); mx = fxm; for (let q = t - 4; q < t; q += 0.05) run(q, 0.05, k, 0, 0, false); for (const g of gazes) g.reset(t); } else if (t > last) { const v = (fxm - mx) / Math.max(0.008, f.dt); wind.push = clamp(wind.push + clamp(v, -2.4, 2.4) * f.dt * 0.62, -0.55, 0.55); mx = fxm; run(t, t - last, k, fxm, fym, follow); }
    last = t; hair.write(wind, t, k); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bends.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, hair.rows, gl.RGBA, gl.FLOAT, hair.data);
    if (!main || main.w !== f.w || main.h !== f.h) { for (const x of [main, ...chain, ...back]) drop(gl, x); main = target(gl, f.w, f.h); chain = []; back = []; for (let i = 0, w = f.w, h = f.h; i < LEVELS; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); chain.push(target(gl, w, h)); if (i < LEVELS - 1) back.push(target(gl, w, h)); } }
    // Fill the screen, keep the focus point in view. `view` shows one part enlarged, for checking.
    const ar = f.w / f.h, part = o.view as number[] | undefined, zoom = Math.max(ar / aspect, 1) * p.view.zoom; let s = zoom, cx = clamp(p.view.focus[0] * aspect, ar / 2 / s, aspect - ar / 2 / s), cy = clamp(p.view.focus[1], 0.5 / s, 1 - 0.5 / s);
    if (part) { s = 1 / (part[3] - part[1]); cx = (part[0] + part[2]) / 2; cy = (part[1] + part[3]) / 2; }
    const fit = [(s * 2) / ar, s * 2], cam = [-(fxm * 0.8 + 0.3 * sn(t * 0.11, 3)) * deep * 0.044, (fym * 0.55 + 0.25 * sn(t * 0.09, 7)) * deep * 0.03, cx, cy], heads = p.bodies.map((_, i) => sway(i, t, fxm * (follow || !p.eyes.length ? 1 : 0))), bre = p.bodies.map((b, i) => breath(b, t + i * 1.7) * b.rise * 0.05), gust = Math.min(1.6, wind.force(0.9, t)) * k;
    const lights = p.lights.slice(0, 8).map((l, i) => { const q = flicker(l, t, i), u = l.flicker === "pass" ? (((t * l.speed) / l.seconds + i * 0.37) % 1 + 1) % 1 : 0; return { l, d: (q - 1) * l.power * (0.4 + 1.2 * glow), q, at: l.to ? ([l.at[0] + (l.to[0] - l.at[0]) * u, l.at[1] + (l.to[1] - l.at[1]) * u] as [number, number]) : l.at }; });
    const light = (q: typeof layer, name: string) => { const mine = lights.filter(({ l }) => !l.on || l.on.includes(name)); q.i("uNL", mine.length); mine.forEach(({ l, d, at }, i) => q.f(`uL[${i}]`, at[0], at[1], l.r, d).f(`uLc[${i}]`, l.color[0], l.color[1], l.color[2], l.h)); };
    const scene: Scene = { t, air, wind: (0.1 + 0.34 * wind.force(0.9, t)) * wind.dir[0] * (0.25 + 0.75 * k), gust, fit, cam, view: [cx - ar / 2 / s, cy - 0.5 / s, cx + ar / 2 / s, cy + 0.5 / s], heads, px: 1 / (s * f.h), strands: bends, amount: amt, glow, opt: (n) => std(o, n) };
    if (part) { const z = Math.max(ar / aspect, 1) * p.view.zoom; scene.view = [0, 0.5 - 0.5 / z, aspect, 0.5 + 0.5 / z]; }
    const base = (q: typeof layer, b: number) => { const h = b < 0 ? [0, 0, 0, 0] : heads[b] ?? [0, 0, 0, 0]; return q.use().tex("uStr", 7, bends).f("uHead", h[0], h[1], h[2], h[3]).f("uFit", fit[0], fit[1], 0, 0).f("uCam", cam[0], cam[1], cam[2], cam[3]).f("uBre", b < 0 ? 0 : bre[b] ?? 0).f("uArea", p.area[0], p.area[1], p.area[2], p.area[3]).f("uT", t).f("uStrip", 0, 0, 0).f("uOff", 0, 0); };

    gl.bindFramebuffer(gl.FRAMEBUFFER, main.fb); gl.viewport(0, 0, f.w, f.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
    for (const it of p.order) {
      if (it.fx !== undefined) { gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); fx.draw(it.fx, scene); continue; }
      const x = named(it.layer); if (!x) continue; const { l } = x, own = l.body >= 0 || l.shadow > 0;
      const q = base(layer, l.body).tex("uI", 0, x.img).f("uBox", l.box[0], l.box[1], l.box[2], l.box[3]).f("uStrip", l.strip ? (t * l.strip[0]) % l.strip[1] : 0, l.strip?.[1] ?? 0, 0).f("uShine", l.shine ?? 1).f("uHasMaps", maps ? 1 : 0).f("uHasFlow", x.flow ? 1 : 0).f("uFlowS", l.speed ?? 0.05).f("uHasRel", relief && l.body >= 0 ? 1 : 0).f("uShade", 0);
      if (maps) q.tex("uMaps", 1, maps); if (relief) q.tex("uRel", 2, relief); if (x.flow) q.tex("uFlow", 3, x.flow); light(q, l.name);
      const e = lights.reduce((a, b) => a + (b.q - 1) * b.l.power, 0) / Math.max(1, lights.length); q.f("uGl", 1 + (lights.length ? e : 0.12 * sn(t * 1.3)) * (0.4 + 1.2 * glow), fxm, 0, glow).f("uRim", (l.rim?.dir[0] ?? 0) * 0.004 / (l.box[2] - l.box[0]), (l.rim?.dir[1] ?? 0) * 0.004 / (l.box[3] - l.box[1]), l.rim ? l.rim.amount * (0.7 + 0.6 * glow) * (1 + e) : 0, 0); if (l.rim) q.f("uRimC", l.rim.color[0], l.rim.color[1], l.rim.color[2]);
      gl.bindVertexArray(x.mesh.vao);
      if (l.shadow > 0) { // a soft shadow on the figure behind, never on the background
        gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE, gl.ZERO, gl.ONE); q.f("uShade", l.shadow).f("uOff", 0.004, 0.007); gl.drawElements(gl.TRIANGLES, x.mesh.n, gl.UNSIGNED_SHORT, 0); q.f("uShade", 0).f("uOff", 0, 0); gl.blendEquation(gl.FUNC_ADD);
      }
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, own ? gl.ONE : gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.drawElements(gl.TRIANGLES, x.mesh.n, gl.UNSIGNED_SHORT, 0);
      if (l.name === "back") lights.forEach(({ l: c, q: v, at }) => { if (c.halo) fx.halo(at, c.r * 2.2, c.color, c.halo * v * (0.4 + 1.2 * glow), -1, scene); });
      for (const y of eyes) if (y.e.layer === l.name && eye) {
        const e = y.e, gaze = gazes[l.body] ?? gazes[0], wide = clamp(1 - e.open + Math.max(0, -gaze.y) * 0.13 + Math.max(0, gust - 0.75) * 0.1 + (p.blinks?.rest ?? 0), 0, 1), b = o.eyes !== undefined ? Number(o.eyes) : o.blink === false || f.still ? wide : Math.max(gaze.shut, wide), ex = f.still ? fxm * 0.5 : gaze.x, ey = f.still ? fym * 0.4 : gaze.y;
        const r = base(eye, l.body).tex("uI", 0, y.img).tex("uLid", 1, y.lids).f("uBox", 0, 0, 1, 1).f("uAx", e.at[0], e.at[1], e.ex[0], e.ex[1]).f("uLen", e.len).f("uRoom", ...e.room).f("uN", e.cells).f("uB", b).f("uIr", ...e.iris).f("uSh", ...e.shade).f("uK", e.crease, e.fold, e.foldat, 0.018).f("uGz", ex * e.glance[0] * e.ex[0] + ey * e.glance[1] * e.ex[1] * -1, ey * e.glance[1] * e.ex[0] + ex * e.glance[0] * e.ex[1], 0, 0).f("uDrawn", e.drawn).f("uWet", e.wet).f("uTr", e.tremble).f("uHasRel", relief ? 1 : 0); if (relief) r.tex("uRel", 2, relief);
        light(r, l.name); gl.bindVertexArray(y.mesh.vao); gl.drawElements(gl.TRIANGLES, y.mesh.n, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindVertexArray(null);
    }
    gl.disable(gl.BLEND);
    // Bright parts bleed light, from small to wide.
    down.use(); let from = main; chain.forEach((c, i) => { down.tex("uI", 0, from.tex[0]).f("uPx", 1 / from.w, 1 / from.h).f("uCut", i ? 0 : g.over ?? 0.88); pass(gl, c); from = c; });
    up.use(); let low = chain[LEVELS - 1]; for (let i = LEVELS - 2; i >= 0; i--) { up.tex("uI", 0, chain[i].tex[0]).tex("uJ", 1, low.tex[0]).f("uPx", 1 / low.w, 1 / low.h).f("uK", 0.92); pass(gl, back[i]); low = back[i]; }
    // The light changes slowly, as on a real evening.
    const drift = (g.drift ?? 0.5) * sn((t / (g.seconds ?? 40)) * 1.4, 2), tint = g.tint ?? [1, 1, 1], sh = g.shadows ?? [0, 0, 0], hz = p.haze, to = (x: number, y: number) => [((x - cx) * fit[0] + 1) / 2, 1 - ((y - cy) * fit[1] + 1) / 2], a = hz ? to(hz.area[0], hz.area[3]) : [0, 0], b = hz ? to(hz.area[2], hz.area[1]) : [0, 0];
    final.use().tex("uI", 0, main.tex[0]).tex("uBl", 1, low.tex[0]).f("uHz", a[0], a[1], b[0], b[1]).f("uH", hz ? hz.amount * amt * 2 : 0, 0, 0, 0).f("uG", (g.exposure ?? 1) * (1 + 0.035 * drift), g.contrast ?? 1, g.color ?? 1, part ? 0 : g.vignette ?? 0.25).f("uTint", tint[0] * (1 + 0.02 * drift), tint[1], tint[2] * (1 - 0.02 * drift)).f("uSha", sh[0], sh[1], sh[2]).f("uT", t).f("uBloom", (g.bloom ?? 0.5) * glow * 0.2).f("uAsp", ar); pass(gl, null, f.w, f.h);
  } };
};
