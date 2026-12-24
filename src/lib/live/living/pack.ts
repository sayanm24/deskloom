// A living picture pack: pack.json, layer pictures and their meshes. Made by tools/living/build.py, checked by src-tauri/src/pack.rs.
import { url } from "../../api";
import type { GL, Tex } from "../core";
import type { Spec } from "../spec";

type V2 = [number, number]; type V3 = [number, number, number]; type V4 = [number, number, number, number];
/** Places are in picture heights, x to the right and y down. */
export interface Layer { name: string; img: string; mesh: string; box: V4; body: number; shadow: number; rim?: { dir: V2; color: V3; amount: number }; flow?: string; speed?: number; strip?: V2; shine?: number }
export interface Strand { pts?: V2[]; stiff: number; amp: number; wave: number; parent?: V2; pivot?: V2; turn: number; seconds: number; shift: V2; wind: number; phase: number }
export interface Body { pivot: V2; turn: number; shift: number; look: number; rise: number; seconds: number }
export interface Eye { name: string; layer: string; img: string; mesh: string; cells: number; at: V2; ex: V2; len: number; room: V4; lids: V4[]; iris: V4; drawn: number; shade: V3; fold: number; foldat: number; crease: number; glance: V2; wet: number; open: number; tremble: number }
export interface Light { at: V2; color: V3; r: number; power: number; flicker: string; halo: number; h: number; on?: string[] | null; to?: V2 | null; seconds: number; speed: number }
export interface Fx { type: string; count?: number; z?: V2; size?: V2 | number; speed?: number; color?: V3; color2?: V3; alpha?: number; area?: V4; points?: V2[]; at?: V2; to?: V2; radius?: number; life?: number; blur?: number; focus?: number; set?: string; spread?: number; sway?: number; sync?: boolean; seed?: number; body?: number; glow?: number; every?: number }
export interface Pack {
  name: string; group: string; w: number; h: number; view: { focus: V2; zoom: number }; bodies: Body[]; strands: Strand[]; eyes: Eye[]; lights: Light[]; fx: Fx[]; order: { layer?: string; fx?: number }[]; layers: Layer[];
  grade: { exposure?: number; contrast?: number; color?: number; tint?: V3; shadows?: V3; vignette?: number; bloom?: number; over?: number; drift?: number; seconds?: number }; settings: Spec[]; maps?: string; relief?: string; area: V4;
  wind?: { dir?: V2; steady?: number; gusts?: number; mean?: number }; blinks?: { every?: V2; slow?: number; double?: number; hold?: number; rest?: number }; haze?: { area: V4; amount: number };
}

export const at = (src: string, name: string) => url(src.replace(/pack\.json$/, "") + name);
const seen = new Map<string, Promise<Pack>>();
export function readPack(src: string): Promise<Pack> {
  let p = seen.get(src);
  if (!p) { p = fetch(at(src, "pack.json")).then((r) => { if (!r.ok) throw 0; return r.json(); }).catch(() => { seen.delete(src); throw new Error("The files of this wallpaper are missing. Import its pack again."); }); seen.set(src, p); }
  return p;
}

export interface Mesh { vao: WebGLVertexArrayObject; n: number }
export async function readMesh(gl: GL, href: string): Promise<Mesh> {
  const b = await fetch(href).then((r) => { if (!r.ok) throw new Error("A part of this wallpaper is missing. Import its pack again."); return r.arrayBuffer(); }), d = new DataView(b), n = d.getUint32(4, true), m = d.getUint32(8, true), vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b, 12, n * 15), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(b, 12 + n * 60, m), gl.STATIC_DRAW);
  for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 60, i * 12); }
  gl.bindVertexArray(null); return { vao, n: m };
}
/** Loads a picture with premultiplied alpha, top row first. Small previews use a smaller copy. */
export async function readPicture(gl: GL, href: string, small: number, repeat = false): Promise<Tex> {
  const i = new Image(); i.crossOrigin = "anonymous"; i.src = href; await i.decode().catch(() => { throw new Error("A picture of this wallpaper is missing. Import its pack again."); });
  const t = gl.createTexture()!, k = Math.min(1, small, gl.getParameter(gl.MAX_TEXTURE_SIZE) / Math.max(i.width, i.height)); let px: TexImageSource = i;
  if (k < 1) { const c = document.createElement("canvas"); c.width = Math.max(2, Math.round(i.width * k)); c.height = Math.max(2, Math.round(i.height * k)); const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, c.width, c.height); px = c; }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
  for (const [a, b] of [[gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  const a = gl.getExtension("EXT_texture_filter_anisotropic"); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4); return { t, kind: gl.TEXTURE_2D };
}
/** A small table of numbers for a shader. */
export function table(gl: GL, w: number, h: number, data: Float32Array | null): Tex {
  const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data);
  for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return { t, kind: gl.TEXTURE_2D };
}
