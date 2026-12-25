import { url } from "./api";
import { HEAD, MOTION_ID, PARTICLE_ID, PF, PV, SCENE, SHADERS, TAIL } from "./shaders";
import { LIVE } from "./live";
import { begin, breath, drained, settle, type Engine } from "./live/core";
import type { Item, Opts, Track } from "./types";

export interface Env { fit: "cover" | "contain" | "fill"; fps: number; quality: number; volume: number; muted: boolean; preview?: boolean; /** Get everything ready, but do not move yet. */ hold?: boolean; /** Show the still picture until the first frame is there. */ poster?: boolean; track?: Track; place?: { lat: number; lon: number } }
export interface Handle {
  el: HTMLElement;
  pause(p: boolean): void;
  pointer(x: number, y: number): void;
  audio(bands: number[]): void;
  env(e: Env): void;
  opts(o: Opts): void;
  /** JPEG data URL of the current frame. */
  snapshot(w: number, h: number): Promise<string>;
  destroy(): void;
  ready: Promise<void>;
}

const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const sh = gl.createShader(t)!;
    gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader error");
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "shader link error");
  const cache = new Map<string, WebGLUniformLocation | null>();
  return { p, u: (n: string) => { if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n)); return cache.get(n)!; } };
}

export const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i);
  i.onerror = () => no(new Error("This picture could not be opened. It may have been moved or deleted.")); i.src = src;
});

function texture(gl: WebGL2RenderingContext, unit: number, src?: TexImageSource) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  return t;
}

function shoot(src: CanvasImageSource, sw: number, sh: number, w: number, h: number) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const k = Math.max(w / sw, h / sh), dw = sw * k, dh = sh * k;
  c.getContext("2d")!.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
  return c.toDataURL("image/jpeg", 0.86);
}

const css = (o: Opts) => {
  const f = o.filter; if (!f) return "";
  const s = [f.hue ? `hue-rotate(${f.hue}deg)` : "", f.sat != null && f.sat !== 1 ? `saturate(${f.sat})` : "", f.bright != null && f.bright !== 1 ? `brightness(${f.bright})` : "",
    f.contrast != null && f.contrast !== 1 ? `contrast(${f.contrast})` : "", f.blur ? `blur(${f.blur}px)` : ""];
  return s.join(" ").trim();
};

/**
 * Keeps heavy wallpapers smooth. When the graphics card can't keep up it draws fewer pixels, at once by as much as needed,
 * and later tries full size again in case something else was busy. What fits is remembered for the next start.
 */
class Pace {
  scale = 1; private gaps: number[] = []; private tries = 0; private since = 0; private key: string;
  constructor(item: Item, private keep: boolean) { this.key = `pace:${item.kind === "shader" ? item.src : item.id}`; try { const v = JSON.parse(localStorage.getItem(this.key) ?? "0"); if (keep && v.at > Date.now() - 6048e5) this.scale = Math.min(1, Math.max(0.4, +v.scale || 1)); } catch { /* starts at full size */ } }
  private save() { if (this.keep) try { localStorage.setItem(this.key, JSON.stringify({ scale: this.scale, at: Date.now() })); } catch { /* only a hint */ } }
  tick(gap: number, want: number, now: number) {
    const low = this.keep ? 0.4 : 0.5; // the preview is small already
    if (gap > 3000) { this.gaps = []; return; } this.since ||= now; this.gaps.push(gap); want = Math.max(want, 16.7);
    const n = this.gaps.length, mid = () => [...this.gaps].sort((a, b) => a - b)[n >> 1];
    // Very slow shows after a few frames; a little slow needs a longer look.
    if (n >= (gap > 120 ? 6 : 45)) { const m = mid(); this.gaps = []; if (m > want * 1.6 && this.scale > low) { this.scale = Math.max(low, this.scale * Math.max(0.6, Math.sqrt((want * 1.15) / m))); this.since = now; this.save(); return; } }
    if (this.scale < 1 && this.tries < 2 && now - this.since > (this.tries ? 300000 : 20000)) { this.tries++; this.since = now; this.scale = Math.min(1, this.scale * 1.35); this.gaps = []; this.save(); }
  }
}

function gl2(item: Item, env0: Env, depthSrc?: () => TexImageSource | undefined): Handle {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width:100%;height:100%;display:block";
  const heavy = item.kind === "shader" ? LIVE[item.src] : item.kind === "living" ? () => import("./live/living").then((m) => ({ default: m.living(item.src) })) : undefined;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: heavy ? "high-performance" : "low-power" })!;
  let full = false, env = env0, o = item.opts ?? {}, paused = false, dead = false, raf = 0, last = 0, clock = 0, drawn = false;
  const ptr = [0.5, 0.5], raw = [0.5, 0.5], aim = [0.5, 0.5], aud = [0, 0, 0];
  const bands = new Uint8Array(48);
  let bandsDirty = true;
  let main: ReturnType<typeof program>, parts: ReturnType<typeof program> | null = null, depthTex: WebGLTexture | null = null, size = [1, 1], ok = false;
  let bandTex: WebGLTexture | null = null, eng: Engine | null = null, tag: HTMLElement | null = null, said = "", frames = 0;
  const pace = new Pace(item, !!heavy && !env0.preview);

  const init = async () => {
    if (!gl) throw new Error("Graphics acceleration is turned off on this PC.");
    if (heavy) {
      const alive = () => !dead; resize(); begin(gl); const make = (await heavy()).default; if (dead) return;
      resize(); // only now on the page, so only now its real size, which decides how fine the pictures are
      const e = await make(gl, o as Record<string, unknown>); await settle(gl, alive); if (dead) return;
      // The slow first steps in small bites, so a wallpaper that is already running does not stutter.
      while (e.warm && !dead && !e.warm(frame(6, 0))) { gl.flush(); await breath(); } if (dead) return; eng = e;
    }
    else if (item.kind === "shader") {
      const src = SHADERS[item.src]; if (!src) throw new Error("This wallpaper is not part of this version of DeskLoom.");
      main = program(gl, VS, HEAD + src + TAIL);
      bandTex = texture(gl, 0);
    } else {
      const live = depthSrc?.();
      const [img, dep] = await Promise.all([loadImage(url(item.src)), live ? live : o.depth ? loadImage(url(o.depth)) : undefined]);
      if (dead) return;
      main = program(gl, VS, SCENE); parts = program(gl, PV, PF);
      const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, k = Math.min(1, max / Math.max(img.width, img.height), 4096 / Math.max(img.width, img.height));
      let src: TexImageSource = img;
      if (k < 1) { const c = document.createElement("canvas"); c.width = img.width * k; c.height = img.height * k; c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); src = c; }
      texture(gl, 0, src); size = [img.width, img.height];
      const flat = document.createElement("canvas"); flat.width = flat.height = 2;
      depthTex = texture(gl, 1, dep ?? flat);
    }
    ok = true;
  };
  // Where the camera should drift to, after the user's mouse-movement settings.
  const steer = () => { const t = env.track, on = (!t || t.on) && o.follow !== false; for (const i of [0, 1]) aim[i] = on && (!t || (i ? t.y : t.x)) ? Math.min(1.3, Math.max(-0.3, 0.5 + (raw[i] - 0.5) * (t?.strength ?? 1) * (t?.invert ? -1 : 1))) : 0.5; };
  const resize = () => {
    const q = env.quality * (devicePixelRatio || 1) * (full ? 1 : pace.scale);
    const w = Math.max(2, Math.round(canvas.clientWidth * q)), h = Math.max(2, Math.round(canvas.clientHeight * q));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  };
  const frame = (t: number, dt: number) => ({ t, dt, w: canvas.width, h: canvas.height, x: ptr[0], y: 1 - ptr[1], opts: { ...o, place: env.place } as Record<string, unknown>, now: new Date(), still: full });
  const draw = (dt = 0) => {
    const W = canvas.width, H = canvas.height; frames++;
    if (eng) {
      const f = frame(clock, dt);
      eng.draw(f); drawn = true; const s = eng.label?.(f) ?? "";
      if (s !== said && canvas.parentElement) { said = s; if (!tag) { tag = document.createElement("div"); tag.className = "scene-tag"; canvas.parentElement.append(tag); } tag.innerHTML = s; }
      return;
    }
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.useProgram(main.p);
    gl.uniform2f(main.u("uRes"), W, H); gl.uniform1f(main.u("uTime"), clock); gl.uniform2f(main.u("uPtr"), ptr[0], 1 - ptr[1]); gl.uniform3f(main.u("uAud"), aud[0], aud[1], aud[2]);
    if (item.kind === "shader") {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bandTex);
      if (bandsDirty) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 48, 1, 0, gl.RED, gl.UNSIGNED_BYTE, bands); bandsDirty = false; }
      gl.uniform1i(main.u("uBands"), 0); gl.uniform1i(main.u("uNoise"), 2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      gl.uniform2f(main.u("uImgSize"), size[0], size[1]); gl.uniform1i(main.u("uImg"), 0); gl.uniform1i(main.u("uDepth"), 1);
      gl.uniform1f(main.u("uAmount"), o.amount ?? 0.5); gl.uniform1f(main.u("uFocus"), o.focus ?? 0.4); gl.uniform1f(main.u("uSpeed"), o.speed ?? 1);
      gl.uniform1f(main.u("uBeat"), o.beat ?? 0); gl.uniform1f(main.u("uShimmer"), o.shimmer ?? 0); gl.uniform1i(main.u("uMotion"), MOTION_ID[o.motion ?? "sway"]);
      gl.uniform1f(main.u("uFill"), env.fit === "contain" ? 0 : env.fit === "cover" ? 1 : 2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const kind = PARTICLE_ID[o.particles ?? "none"];
      if (kind && parts) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(parts.p);
        gl.uniform2f(parts.u("uRes"), W, H); gl.uniform2f(parts.u("uPtr"), ptr[0], 1 - ptr[1]); gl.uniform1f(parts.u("uTime"), clock + 40); gl.uniform1f(parts.u("uSpeed"), o.speed ?? 1); gl.uniform1i(parts.u("uKind"), kind);
        gl.drawArrays(gl.POINTS, 0, Math.round((o.density ?? 0.5) * (kind === 2 ? 700 : kind === 5 || kind === 7 ? 110 : 340)));
      }
    }
    drawn = true;
  };
  const loop = (t: number) => {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    const gap = t - last;
    if (gap < 1000 / env.fps - 2) return;
    const dt = Math.min(gap / 1000, 0.1); last = t; clock += dt;
    for (let i = 0; i < 2; i++) ptr[i] += (aim[i] - ptr[i]) * Math.min(1, dt * (1 + 13 * (1 - (env.track?.smooth ?? 0.65)) ** 1.6));
    resize(); draw(dt);
    // If the graphics card can't keep up, draw a little smaller instead of stuttering.
    if (heavy) pace.tick(gap, 1000 / env.fps, t);
  };
  const start = () => { cancelAnimationFrame(raf); if (!paused && !env.hold && ok && !dead) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  // One frame as good as it gets: for saved pictures, and for a wallpaper that stands still.
  const best = () => { full = true; draw(); full = false; };
  const ready = init().then(async () => { if (dead || !ok) return; resize(); clock = 6; if (paused) best(); else draw(); if (heavy) await drained(gl, () => !dead); start(); }, (e) => { if (!dead) throw e; });
  // A driver reset (sleep, GPU update) loses the context; the owner remounts.
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (!dead) canvas.dispatchEvent(new CustomEvent("remount", { bubbles: true })); });

  return {
    el: canvas, ready,
    pause: (p) => { paused = p; start(); if (p) { cancelAnimationFrame(raf); if (ok && eng && frames < 30) best(); } },
    pointer: (x, y) => { raw[0] = Math.min(1, Math.max(0, x)); raw[1] = Math.min(1, Math.max(0, y)); steer(); },
    audio: (b) => {
      const avg = (a: number, z: number) => b.slice(a, z).reduce((s, v) => s + v, 0) / (z - a);
      aud[0] = avg(0, 9) ** 1.6; aud[1] = avg(9, 28); aud[2] = avg(28, 48);
      for (let i = 0; i < 48; i++) bands[i] = (b[i] ?? 0) * 255;
      bandsDirty = true;
    },
    env: (e) => { const held = env.hold; env = e; steer(); if (ok && paused) { resize(); draw(); } else if (held && !e.hold) start(); },
    opts: (n) => {
      o = n; steer(); if (!ok) return;
      const d = depthSrc?.(); if (d && depthTex) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d); }
      if (paused) draw();
    },
    snapshot: async (w, h) => { await ready; full = true; resize(); if (!drawn || !canvas.isConnected) { canvas.width = w; canvas.height = h; } draw(); const s = shoot(canvas, canvas.width, canvas.height, w, h); full = false; return s; },
    destroy: () => { dead = true; cancelAnimationFrame(raf); gl?.getExtension("WEBGL_lose_context")?.loseContext(); canvas.remove(); },
  };
}

function video(item: Item, env0: Env): Handle {
  const v = document.createElement("video"); let env = env0, paused = false, quiet = item.opts?.quiet;
  v.crossOrigin = "anonymous"; v.loop = true; v.playsInline = true; v.disablePictureInPicture = true;
  v.style.cssText = "width:100%;height:100%;display:block";
  const set = () => { v.style.objectFit = env.fit; v.muted = env.preview || env.muted || !!quiet; v.volume = env.volume; };
  const go = () => { if (paused || env.hold) v.pause(); else v.play().catch(() => {}); };
  set(); v.playbackRate = v.defaultPlaybackRate = item.opts?.rate ?? 1;
  const ready = new Promise<void>((ok, no) => {
    v.addEventListener("loadeddata", () => ok(), { once: true });
    v.addEventListener("error", () => no(new Error("This video could not be played. MP4 (H.264) and WebM work everywhere.")), { once: true });
  });
  v.preload = "auto"; v.src = url(item.src); go();
  return {
    el: v, ready, pointer() {}, audio() {},
    pause: (p) => { paused = p; go(); },
    env: (e) => { const held = env.hold; env = e; set(); if (held && !e.hold) go(); },
    opts: (o) => { v.playbackRate = o.rate ?? 1; quiet = o.quiet; set(); go(); },
    snapshot: async (w, h) => { await ready; return shoot(v, v.videoWidth, v.videoHeight, w, h); },
    destroy: () => { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); },
  };
}

function image(item: Item, env0: Env): Handle {
  const box = document.createElement("div"); box.style.cssText = "width:100%;height:100%;position:relative";
  const img = new Image(); img.crossOrigin = "anonymous"; img.style.cssText = "position:absolute;inset:0;width:100%;height:100%"; img.style.objectFit = env0.fit; box.append(img);
  let still: HTMLCanvasElement | null = null;
  const ready = new Promise<void>((ok, no) => { img.onload = () => ok(); img.onerror = () => no(new Error("This picture could not be opened. It may have been moved or deleted.")); });
  img.src = url(item.src);
  return {
    el: box, ready, pointer() {}, audio() {}, opts() {},
    // Browsers can't pause a GIF, so swap in a still frame.
    pause: (p) => {
      if (!/\.gif$/i.test(item.src)) return;
      still?.remove(); still = null; img.style.visibility = p ? "hidden" : "";
      if (p && img.naturalWidth) { still = document.createElement("canvas"); still.width = img.naturalWidth; still.height = img.naturalHeight; still.getContext("2d")!.drawImage(img, 0, 0); still.style.cssText = `position:absolute;inset:0;width:100%;height:100%;object-fit:${img.style.objectFit}`; box.append(still); }
    },
    env: (e) => { img.style.objectFit = e.fit; },
    snapshot: async (w, h) => { await ready; return shoot(img, img.naturalWidth, img.naturalHeight, w, h); },
    destroy: () => { img.src = ""; box.remove(); },
  };
}

function web(item: Item): Handle {
  const f = document.createElement("iframe"); const remote = /^https?:/.test(item.src);
  f.style.cssText = "width:100%;height:100%;border:0;display:block;background:#0a0c14";
  // Local pages get an isolated origin; neither kind can reach DeskLoom itself.
  f.setAttribute("sandbox", remote ? "allow-scripts allow-same-origin" : "allow-scripts"); f.referrerPolicy = "no-referrer"; f.src = url(item.src);
  const send = (m: unknown) => f.contentWindow?.postMessage(m, "*");
  let paused = false;
  return {
    el: f, ready: new Promise((ok) => { f.onload = () => ok(); }),
    pause: (p) => { paused = p; f.style.display = p ? "none" : "block"; send({ type: "deskloom:paused", value: p }); },
    pointer: (x, y) => { if (!paused) send({ type: "deskloom:pointer", x, y }); }, audio: (b) => send({ type: "deskloom:audio", bands: b }),
    env() {}, opts() {}, snapshot: async () => "", destroy: () => { f.src = "about:blank"; f.remove(); },
  };
}

export function mount(host: HTMLElement, item: Item, env: Env, depth?: () => TexImageSource | undefined): Handle {
  const h = item.kind === "video" ? video(item, env) : item.kind === "image" ? image(item, env) : item.kind === "web" ? web(item) : gl2(item, env, depth);
  const wrap = document.createElement("div"); wrap.style.cssText = "position:absolute;inset:0"; wrap.style.filter = css(item.opts ?? {}); wrap.append(h.el);
  if (env.poster && item.thumb && (item.kind === "shader" || item.kind === "living" || item.kind === "video")) { // the still picture first, then the moving one over it
    wrap.style.background = `center/cover url("${url(item.thumb)}")`; h.el.style.opacity = "0"; h.ready.then(() => { h.el.style.transition = "opacity .5s"; h.el.style.opacity = "1"; }, () => {});
  }
  host.append(wrap);
  const { opts, destroy, snapshot } = h; let look = item.opts ?? {};
  // Saved stills keep the brightness, colour and blur the user chose.
  h.snapshot = async (w, hh) => { const u = await snapshot(w, hh), f = css(look); if (!u || !f) return u; const i = await loadImage(u), c = document.createElement("canvas"); c.width = w; c.height = hh; const g = c.getContext("2d")!; g.filter = f; g.drawImage(i, 0, 0); return c.toDataURL("image/jpeg", 0.92); };
  h.opts = (o) => { look = o; wrap.style.filter = css(o); opts(o); };
  h.destroy = () => { destroy(); wrap.remove(); };
  return h;
}
