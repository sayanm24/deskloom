// Shared parts of the realistic wallpapers: render passes, 3D noise, a physical sky and film-like colour.
export type GL = WebGL2RenderingContext;
export interface Frame { t: number; dt: number; w: number; h: number; x: number; y: number; opts: Record<string, unknown>; now: Date; still: boolean }
export interface Engine { draw(f: Frame): void; /** Does a part of the slow work before the first picture; true when all is done. */ warm?(f: Frame): boolean; /** Text shown over the picture, if any. */ label?(f: Frame): string }
export type Make = (gl: GL, opts: Record<string, unknown>) => Promise<Engine>;

const VS = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
export const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler3D;in vec2 uv;
#define PI 3.14159265
float h12(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
vec2 h22(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xx+a.yz)*a.zy);}
float sat(float x){return clamp(x,0.,1.);}
`;
export interface Prog { use(): Prog; f(n: string, ...v: number[]): Prog; i(n: string, v: number): Prog; tex(n: string, unit: number, t: Tex): Prog; m3(n: string, m: number[]): Prog; m4(n: string, m: number[]): Prog; p: WebGLProgram }
export interface Tex { t: WebGLTexture; kind: number }
export interface Target { tex: Tex[]; fb: WebGLFramebuffer; w: number; h: number }

// While a wallpaper starts, the graphics driver builds all its programs side by side in the background and nothing waits
// for them, so whatever is already on the screen keeps moving. Drawing that needs a finished program is put off with later().
interface Start { check: { p: WebGLProgram; test(): void }[]; jobs: (() => void)[] }
const starts = new WeakMap<GL, Start>(), COMPLETION = 0x91b1;
export const begin = (gl: GL) => { if (gl.getExtension("KHR_parallel_shader_compile")) starts.set(gl, { check: [], jobs: [] }); };
export const later = (gl: GL, f: () => void) => { const s = starts.get(gl); if (s) s.jobs.push(f); else f(); };
export const breath = (ms = 0) => new Promise<void>((ok) => setTimeout(ok, ms));
/** Waits, without blocking, until everything begun since begin() is built. */
export async function settle(gl: GL, alive: () => boolean) {
  const s = starts.get(gl); if (!s) return;
  for (const { p } of s.check) while (alive() && !gl.isContextLost() && !gl.getProgramParameter(p, COMPLETION)) await breath(6);
  starts.delete(gl); if (!alive()) return; for (const { test } of s.check) test();
  for (const f of s.jobs) { if (!alive()) return; f(); gl.flush(); await breath(); }
}
/** Waits until the graphics card has really drawn what it was given. */
export async function drained(gl: GL, alive: () => boolean, most = 6000) {
  const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!s) return; gl.flush(); const end = performance.now() + most;
  while (alive() && !gl.isContextLost() && performance.now() < end && gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED) await breath(6); gl.deleteSync(s);
}

export function prog(gl: GL, fs: string, vs = VS): Prog {
  const p = gl.createProgram()!, sh = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const).map(([k, s]) => { const x = gl.createShader(k)!; gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; });
  gl.linkProgram(p);
  const test = () => { if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error((sh.map((x) => gl.getShaderInfoLog(x)).join("") || gl.getProgramInfoLog(p) || "shader error").slice(0, 300)); sh.forEach((x) => gl.deleteShader(x)); };
  const st = starts.get(gl); if (st) st.check.push({ p, test }); else test();
  const c = new Map<string, WebGLUniformLocation | null>(), u = (n: string) => { if (!c.has(n)) c.set(n, gl.getUniformLocation(p, n)); return c.get(n)!; };
  const o: Prog = { p, use: () => { gl.useProgram(p); return o; }, i: (n, v) => { gl.uniform1i(u(n), v); return o; }, m3: (n, m) => { gl.uniformMatrix3fv(u(n), false, m); return o; }, m4: (n, m) => { gl.uniformMatrix4fv(u(n), false, m); return o; },
    f: (n, ...v) => { (v.length === 1 ? gl.uniform1f(u(n), v[0]) : v.length === 2 ? gl.uniform2f(u(n), v[0], v[1]) : v.length === 3 ? gl.uniform3f(u(n), v[0], v[1], v[2]) : gl.uniform4f(u(n), v[0], v[1], v[2], v[3])); return o; },
    tex: (n, k, t) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(t.kind, t.t); gl.uniform1i(u(n), k); return o; } };
  return o;
}
export const wrap = (gl: GL, kind: number, s: number, min: number, mag = gl.LINEAR as number) => { for (const [k, v] of [[gl.TEXTURE_WRAP_S, s], [gl.TEXTURE_WRAP_T, s], [gl.TEXTURE_WRAP_R, s], [gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, mag]]) if (k !== gl.TEXTURE_WRAP_R || kind === gl.TEXTURE_3D) gl.texParameteri(kind, k, v); };
export function target(gl: GL, w: number, h: number, o: { n?: number; float?: boolean; byte?: boolean; repeat?: boolean; mip?: boolean; near?: boolean } = {}): Target {
  const fb = gl.createFramebuffer()!, tex: Tex[] = []; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); w = Math.max(1, w | 0); h = Math.max(1, h | 0);
  for (let i = 0; i < (o.n ?? 1); i++) {
    const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, o.mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, o.float ? gl.RGBA32F : o.byte ? gl.RGBA8 : gl.RGBA16F, w, h);
    wrap(gl, gl.TEXTURE_2D, o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE, o.near ? gl.NEAREST : o.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, o.near ? gl.NEAREST : gl.LINEAR);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); tex.push({ t, kind: gl.TEXTURE_2D });
  }
  gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return { tex, fb, w, h };
}
export const drop = (gl: GL, t?: Target | null) => { if (t) { t.tex.forEach((x) => gl.deleteTexture(x.t)); gl.deleteFramebuffer(t.fb); } };
export function pass(gl: GL, to: Target | null, w?: number, h?: number) { gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fb ?? null); gl.viewport(0, 0, to?.w ?? w!, to?.h ?? h!); gl.drawArrays(gl.TRIANGLES, 0, 3); }
export const mips = (gl: GL, t: Tex) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(t.kind, t.t); gl.generateMipmap(t.kind); };
export const floats = (gl: GL) => { if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("This graphics card can't draw this wallpaper."); gl.getExtension("OES_texture_float_linear"); };
/** Size of a PNG or AVIF picture, read from its first bytes. */
function sizeOf(b: ArrayBuffer): [number, number] {
  const d = new DataView(b); if (b.byteLength > 24 && d.getUint32(0) === 0x89504e47) return [d.getUint32(16), d.getUint32(20)];
  let w = 0, h = 0; for (let i = 0, n = Math.min(b.byteLength, 8192) - 16; i < n; i++) if (d.getUint32(i) === 0x69737065) { w = Math.max(w, d.getUint32(i + 8)); h = Math.max(h, d.getUint32(i + 12)); } return [w, h];
}
/** Opens a picture on another thread, ready to hand to the graphics card, smaller if `fit` says so. */
export async function bitmap(src: string, missing: string, fit: (w: number, h: number) => number, o: ImageBitmapOptions): Promise<ImageBitmap> {
  const r = await fetch(src).catch(() => null); if (!r?.ok) throw new Error(missing); const b = await r.arrayBuffer(), [w, h] = sizeOf(b), k = w && h ? Math.min(1, fit(w, h)) : 1;
  return createImageBitmap(new Blob([b], { type: r.headers.get("content-type") || "image/avif" }), { colorSpaceConversion: "none", ...o, ...(k < 1 ? { resizeWidth: Math.max(2, Math.round(w * k)), resizeHeight: Math.max(2, Math.round(h * k)), resizeQuality: "high" as const } : {}) }).catch(() => { throw new Error(missing); });
}
export async function picture(gl: GL, src: string, o: { repeat?: boolean; srgb?: boolean } = {}): Promise<Tex> {
  // A small preview has no use for an 8K map.
  const most = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.canvas.width < 1200 ? 2048 : 8192), px = await bitmap(src, "A picture for this wallpaper is missing. Reinstall DeskLoom to get it back.", (w) => most / w, { imageOrientation: "flipY", premultiplyAlpha: "none" });
  const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, o.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, px); px.close();
  gl.generateMipmap(gl.TEXTURE_2D); wrap(gl, gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR); if (o.repeat) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  const a = gl.getExtension("EXT_texture_filter_anisotropic"); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return { t, kind: gl.TEXTURE_2D };
}

/** Tiling 3D noise. r: puffy (Perlin-Worley), g/b/a: finer and finer cells. */
export function noise3(gl: GL, N: number, base: number): Tex {
  const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, Math.log2(N) + 1, gl.RGBA8, N, N, N); wrap(gl, gl.TEXTURE_3D, gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR);
  const p = prog(gl, HEAD + `uniform float uZ,uB;out vec4 o;
uvec3 pc(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h(vec3 p,float n){return vec3(pc(uvec3(mod(p,n))+uvec3(uint(n)*17u))>>8u)/16777215.;}
float wo(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p);float d=9.;for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec3 c=vec3(x,y,z),r=c+h(i+c,n)-f;d=min(d,dot(r,r));}return 1.-min(1.,sqrt(d));}
float gr(vec3 i,vec3 f,vec3 c,float n){return dot(h(i+c,n)*2.-1.,f-c);}
float pe(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);vec2 e=vec2(0,1);return mix(mix(mix(gr(i,f,e.xxx,n),gr(i,f,e.yxx,n),u.x),mix(gr(i,f,e.xyx,n),gr(i,f,e.yyx,n),u.x),u.y),mix(mix(gr(i,f,e.xxy,n),gr(i,f,e.yxy,n),u.x),mix(gr(i,f,e.xyy,n),gr(i,f,e.yyy,n),u.x),u.y),u.z);}
void main(){vec3 p=vec3(uv,uZ);float s=0.,a=.5,n=uB;for(int i=0;i<4;i++){s+=a*pe(p,n);n*=2.;a*=.5;}s=clamp(s*1.1+.5,0.,1.);
float w1=wo(p,uB),w2=wo(p,uB*2.),w3=wo(p,uB*4.),w=w1*.625+w2*.25+w3*.125;o=vec4(clamp((s-(w-1.))/(2.-w),0.,1.)*.5+w*.5,w1,w2*.6+w3*.4,s);}`);
  later(gl, () => {
  const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, N, N); p.use().f("uB", base);
  for (let z = 0; z < N; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, z); p.f("uZ", (z + 0.5) / N); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.deleteFramebuffer(fb); gl.deleteProgram(p.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.generateMipmap(gl.TEXTURE_3D);
  }); return { t, kind: gl.TEXTURE_3D };
}

/** Real air: blue scatters, sunsets turn red, all from the same few constants. Distances in km. */
const AIR = `
const float RG=6360.,RT=6440.;const vec3 bR=vec3(5.802,13.558,33.1)*1e-3,bO=vec3(.65,1.881,.085)*1e-3;
vec3 dn(float h){h=max(h,0.);return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));}
float rs(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,q=b*b-c;return q<0.?-1.:-b+sqrt(q);}
vec3 od(vec3 o,vec3 d){float l=rs(o,d,RT),s=0.;vec3 a=vec3(0.);for(int i=0;i<12;i++){float n=l*pow((float(i)+1.)/12.,2.),m=(s+n)*.5;a+=dn(length(o+d*m)-RG)*(n-s);s=n;}return a;}
vec3 tr(vec3 a,float mie){return exp(-(bR*a.x+vec3(mie*1.11)*a.y+bO*a.z));}
vec3 sunT(float h,float mu,float mie){vec3 o=vec3(0.,RG+max(h,.002),0.),d=vec3(sqrt(max(0.,1.-mu*mu)),mu,0.);float b=o.y*mu,q=b*b-o.y*o.y+RG*RG;float g=smoothstep(-.02,.005,mu+sqrt(max(0.,1.-RG*RG/(o.y*o.y))));return tr(od(o,d),mie)*g;}`;
const SKYFS = HEAD + AIR + `uniform vec3 uS;uniform float uH,uMie;out vec4 o;
void main(){float az=(uv.x-.5)*2.*PI,v=uv.y*2.-1.,el=sign(v)*v*v*PI*.5;vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)),p=vec3(0.,RG+uH,0.);
float l=rs(p,d,RT);float b=dot(p,d),q=b*b-dot(p,p)+RG*RG;if(d.y<0.&&q>0.)l=-b-sqrt(q);vec3 L=vec3(0.),A=vec3(0.);float s=0.,mu=dot(d,uS),jr=.0597*(1.+mu*mu),g=.8,jm=.1194*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
for(int i=0;i<28;i++){float n=l*pow((float(i)+1.)/28.,1.8),dt=n-s,m=(s+n)*.5;vec3 x=p+d*m;float r=length(x);vec3 e=dn(r-RG);vec3 T=tr(A+e*dt*.5,uMie);float ms=dot(x,uS)/r;vec3 st=sunT(r-RG,ms,uMie);
L+=T*dt*(st*(bR*e.x*jr+uMie*e.y*jm)+(bR*e.x+uMie*e.y)*(.055*smoothstep(-.18,.35,ms))*mix(vec3(.55,.75,1.),vec3(1.),smoothstep(-.1,.4,ms)));A+=e*dt;s=n;}
o=vec4(L*20.,1.);}`;
/** Include in a shader that reads the sky map. */
export const SKY = `uniform sampler2D uSky;
vec3 sky(vec3 d){float a=atan(d.x,-d.z)/(2.*PI)+.5,e=asin(clamp(d.y,-1.,1.))/(PI*.5);return textureLod(uSky,vec2(a,.5+.5*sign(e)*sqrt(abs(e))),0.).rgb;}`;
export class Sky {
  t: Target; private p: Prog; private sig = ""; sun = [1, 1, 1];
  constructor(private gl: GL) { this.t = target(gl, 256, 160); gl.bindTexture(gl.TEXTURE_2D, this.t.tex[0].t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); this.p = prog(gl, SKYFS); }
  /** s: direction to the sun. alt: camera height in km. haze: 1 is a clear day. */
  update(s: number[], alt: number, haze: number) {
    const sig = [...s.map((v) => v.toFixed(4)), alt.toFixed(2), haze.toFixed(2)].join(); if (sig === this.sig) return; this.sig = sig;
    this.p.use().f("uS", s[0], s[1], s[2]).f("uH", Math.max(0.005, alt)).f("uMie", 0.004 * haze); pass(this.gl, this.t); this.sun = sunColour(s[1], alt, 0.004 * haze);
  }
}
/** Sunlight left after crossing the air, worked out on the CPU so every scene can share it. */
export function sunColour(mu: number, alt: number, mie: number): number[] {
  const RG = 6360, RT = 6440, oy = RG + alt, dx = Math.sqrt(Math.max(0, 1 - mu * mu)), b = oy * mu, l = -b + Math.sqrt(b * b - oy * oy + RT * RT); let s = 0; const a = [0, 0, 0];
  for (let i = 0; i < 24; i++) { const n = l * ((i + 1) / 24) ** 2, m = (s + n) / 2, h = Math.max(0, Math.hypot(dx * m, oy + mu * m) - RG), dt = n - s; a[0] += Math.exp(-h / 8) * dt; a[1] += Math.exp(-h / 1.2) * dt; a[2] += Math.max(0, 1 - Math.abs(h - 25) / 15) * dt; s = n; }
  const g = Math.min(1, Math.max(0, (mu + Math.sqrt(1 - (RG / oy) ** 2) + 0.012) / 0.02));
  return [5.802, 13.558, 33.1].map((r, i) => Math.exp(-(r * 1e-3 * a[0] + mie * 1.11 * a[1] + [0.65, 1.881, 0.085][i] * 1e-3 * a[2])) * g);
}
/** Film-like colour (AgX), so bright suns roll off softly instead of clipping. */
export const FILM = `
vec3 film(vec3 c,float punch){c=max(mat3(.842479,.0423283,.0423757,.0784336,.878469,.0784336,.0792237,.0791661,.879143)*c,1e-10);c=clamp((log2(c)+12.47393)/(4.026069+12.47393),0.,1.);
vec3 x=c*c,y=x*x;c=15.5*y*x-40.14*y*c+31.96*y-6.868*x*c+.4298*x+.1191*c-.00232;float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(1.+.32*punch));l=dot(c,vec3(.2126,.7152,.0722));c=max(l+(c-l)*(1.+.42*punch),0.);
c=mat3(1.19688,-.0528969,-.0529716,-.0980209,1.1519,-.0980435,-.0990297,-.0989612,1.15107)*c;return clamp(c,0.,1.);}
vec3 grain(vec3 c,vec2 p){return c+(h12(p)+h12(p+7.7)-1.)/255.;}`;
export const norm = (v: number[]) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

/** Where the sun really is: its latitude and longitude over the Earth, right now. */
export function subsolar(d: Date) {
  const n = d.getTime() / 864e5 - 10957.5, r = Math.PI / 180, L = 280.46 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * r, l = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, e = 23.439 * r;
  const dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), gm = (280.46062 + 360.98564737 * n) * r; let lon = ra - gm; lon = Math.atan2(Math.sin(lon), Math.cos(lon)); return { lat: dec, lon, ecl: l, gmst: gm };
}
/** Sun height above the horizon at a place, in radians, and whether it is morning. */
export function sunAt(d: Date, lat: number, lon: number) { const s = subsolar(d), p = (lat * Math.PI) / 180, h = Math.atan2(Math.sin((lon * Math.PI) / 180 - s.lon), Math.cos((lon * Math.PI) / 180 - s.lon)); return { el: Math.asin(Math.sin(p) * Math.sin(s.lat) + Math.cos(p) * Math.cos(s.lat) * Math.cos(h)), morning: h < 0, noon: Math.asin(Math.cos(p - s.lat)) }; }

/**
 * Time of day for the outdoor scenes, as one number: 0..1 is sunrise to sunset, 1..2 is sunset to sunrise.
 * `time` option: cycle (a whole day in `day` minutes), live (the clock where you are) or a fixed moment.
 */
export function dayPart(f: Frame, fixed: Record<string, number>, first: number): number {
  const o = f.opts, m = String(o.time ?? "cycle"); if (m in fixed) return fixed[m];
  if (m === "live") { const p = (o.place as { lat: number; lon: number } | undefined) ?? { lat: 22.57, lon: 88.36 }, s = sunAt(f.now, p.lat, p.lon), k = Math.asin(clamp(s.el / Math.max(0.2, s.noon), -1, 1)) / Math.PI; if (s.el >= 0) return s.morning ? k : 1 - k; const q = Math.asin(clamp(-s.el / 0.9, 0, 1)) / Math.PI; return s.morning ? 2 - q : 1 + q; }
  // Linger on sunrise and sunset, pass quickly through noon and the night.
  const c = (first + f.t / (60 * Number(o.day ?? 8))) % 1; if (c >= 0.76) return 1 + (c - 0.76) / 0.24; const d = c / 0.76; return mix(d, 0.5 - 0.5 * Math.cos(d * Math.PI), 0.65);
}
