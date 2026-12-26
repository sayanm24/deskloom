// How a pet looks when it feels something. A feeling is a set of numbers (lids, mouth, tilt, sway), so
// one feeling flows into the next. Only special eyes such as hearts are swapped, hidden behind a blink.
export type Mood = "calm" | "happy" | "love" | "tickle" | "shy" | "curious" | "focus" | "excited" | "proud" | "cheer" | "dance" | "rage" | "chill" | "blue" | "chat" | "scold" | "sing" | "eat" | "wow" | "startled" | "cross" | "tired" | "bored" | "sad"
  | "yawn" | "stretch" | "sleepy" | "sleep" | "dream" | "dizzy" | "hiccup" | "cold" | "fly" | "festive" | "romance" | "devotion" | "hype";
export const INK = "#2b2140";
export const two = (f: (s: 1 | -1) => string) => f(-1) + f(1);
const mix = (a: number, b: number, k: number) => a + (b - a) * k, n1 = (n: number) => (Math.round(n * 10) / 10).toString();

/** Face: u upper lid (0 open, 1 shut), l lower lid, k closed line (1 asleep, -1 smiling), t anger (+) or worry (-), d right eye shuts more,
 *  p pupil, w white of the eye, sc eye size, wet tears welling up, bo by bt brow, bl blush, m* mouth (width, corners, middle, sag, sag, open), to tongue out.
 *  Body: le lean, sq squash, hx hy hr head, el er ears, es ear length, ta tail. Rhythm (times a second, amount): br ba breath, sr sa sway, jr ja bounce, nr na nod, tr tw tail, fr fl wings; sh shiver. */
const CALM = { u: 0.08, l: 0, k: 1, t: 0, d: 0, p: 1, w: 0, sc: 1, wet: 0, bo: 0, by: 0, bt: 0, bl: 0.9, mw: 10, mc: 0, mn: 0, b1: 6.5, b2: 6.5, mh: 0, to: 0, lx: 0, ly: 0,
  le: 0, sq: 0, hx: 0, hy: 0, hr: 0, el: 0, er: 0, es: 1, ta: 0, br: 0.3, ba: 1, sr: 0.13, sa: 0.7, jr: 1, ja: 0, nr: 0.17, na: 0.8, tr: 0.42, tw: 6, fr: 0.5, fl: 4, sh: 0 };
export type Pose = typeof CALM; export type PoseKey = keyof Pose;
export const KEYS = Object.keys(CALM) as PoseKey[];
const grin = (mw: number, mh: number) => ({ mw, mh, mc: 3, mn: 1, b1: 3.5, b2: 1 }), frown = (mw: number, d = 5) => ({ mw, mc: -d, mn: -2, b1: -d, b2: 0 }), ooh = (r: number) => ({ mw: r, mc: 0, mn: -r * 0.9, b1: -r * 0.75, b2: 0, mh: r * 2.1 }), smile = (mw: number, d = 5) => ({ mw, mc: d, mn: d * 0.6, b1: d * 1.3, b2: 0 }), wobble = { mw: 12, mc: -2, mn: 0, b1: -8, b2: 6 };
export type Eyes = "" | "heart" | "spiral" | "squeeze" | "star";
export const LOOKS: Record<Mood, Partial<Pose> & { eyes?: Eyes }> = {
  calm: {},
  happy: { u: 0.5, l: 1, k: -1, ...grin(12, 13), bl: 1.2, hy: -2, el: 5, er: 5, sr: 1.5, sa: 2.2, tr: 1.8, tw: 15, fr: 2, fl: 9 },
  love: { eyes: "heart", ...grin(13, 14), bl: 1.4, hy: -3, sr: 0.7, sa: 3.4, nr: 0.7, na: 3, tr: 1.4, tw: 16, el: 6, er: 6, fr: 2.4, fl: 11 },
  tickle: { eyes: "squeeze", ...grin(14, 17), bl: 1.3, sq: 0.05, hy: 3, sr: 4.2, sa: 3.6, jr: 6, ja: 2, nr: 3.8, na: 3, tr: 3, tw: 14, fr: 4, fl: 14 },
  shy: { u: 0.18, t: -0.3, bo: 0.8, bt: -0.8, by: -2, lx: 7, ly: 4, ...wobble, mw: 8, bl: 1.75, hr: -7, hx: -4, hy: 5, sq: 0.03, el: -12, er: -12, sr: 0.5, sa: 1.8, tr: 0.7, tw: 4 },
  curious: { u: 0, sc: 1.08, bo: 0.7, by: -4, bt: -0.1, d: 0.12, ...ooh(4), hr: 12, hx: 4, hy: -2, el: -7, er: 13, tr: 0.8, tw: 8 },
  focus: { u: 0.3, t: 0.62, bo: 0.95, bt: 0.75, by: 4, ...smile(8, 2), bl: 0.7, le: 0, hy: 4, el: 4, er: 4, es: 1.03, sr: 0.22, sa: 0.6, na: 0.6, tr: 0.8, tw: 5 },
  excited: { eyes: "star", ...grin(15, 18), bl: 1.25, hy: -4, el: 9, er: 9, es: 1.05, jr: 2.2, ja: 12, sr: 1.1, sa: 3, tr: 2.6, tw: 18, fr: 3.6, fl: 18 },
  proud: { u: 0.6, l: 1, k: 1, ...smile(13, 6), bl: 1.15, bo: 0.8, by: -4, hr: -4, hy: -7, le: -1.5, sq: -0.035, el: 5, er: 5, br: 0.45, ba: 2.4, tr: 0.8, tw: 12 },
  cheer: { u: 0.5, l: 1, k: -1, ...grin(15, 18), bl: 1.2, hy: -4, el: 8, er: 8, jr: 1.8, ja: 9, sr: 0.9, sa: 4, tr: 2.2, tw: 18, fr: 3.2, fl: 18 },
  dance: { u: 0.5, l: 1, k: -1, ...smile(12, 5), bl: 1.1, sr: 1, sa: 5.5, jr: 2, ja: 5, nr: 1, na: 6, tr: 2, tw: 17, el: 4, er: 4, fr: 2, fl: 15 },
  rage: { u: 0.34, t: 0.9, bo: 1, bt: 1, by: 4, ...grin(13, 11), bl: 1.1, es: 1.04, tr: 2.4, tw: 20, fr: 3, fl: 16 },
  chill: { u: 0.66, l: 0.35, k: -1, bo: 0.5, by: -3, bt: -0.3, ...smile(10, 5), bl: 1.15, hy: 2, el: -3, er: -3, br: 0.28, ba: 1.6, tr: 0.5, tw: 9, fr: 0.5, fl: 5 },
  blue: { u: 0.24, t: -0.8, wet: 0.85, bo: 1, by: -3, bt: -1.15, ...smile(8, 1.5), bl: 0.95, ly: 4, hr: -4, hy: 6, sq: 0.025, el: -15, er: -15, es: 0.94, br: 0.26, ba: 2, tr: 0.25, tw: 3, fl: 2 },
  scold: { u: 0.24, t: 0.95, bo: 1, bt: 1.05, by: 4, ...frown(10), bl: 1.1, hy: -2, le: 1.5, el: -9, er: -9, nr: 2.2, na: 2.4, br: 1.1, ba: 2, tr: 1.6, tw: 14, fr: 1.4, fl: 9 },
  chat: { u: 0.04, bo: 0.6, by: -3, bt: -0.15, ...smile(9, 4), bl: 1.05, hy: -2, el: 3, er: 3, sr: 0.55, sa: 1.8, nr: 1.1, na: 2.2, tr: 1, tw: 10, fr: 1, fl: 7 },
  sing: { u: 1, k: 1, bo: 0.8, by: -4, bt: -0.4, ...ooh(7), bl: 1.15, hy: -5, hr: 3, sr: 0.5, sa: 3.6, nr: 0.5, na: 4, tr: 1, tw: 12, fr: 1, fl: 8 },
  eat: { u: 0.5, l: 1, k: -1, ...smile(9, 3), bl: 1.2, hy: 4, nr: 3.2, na: 0.7, sr: 0.5, sa: 1.2, tr: 1.6, tw: 13, el: 3, er: 3 },
  wow: { u: 0, sc: 1.2, p: 1.06, bo: 0.9, by: -8, bt: -0.2, ...ooh(8), hy: -8, sq: -0.05, el: 10, er: 10, es: 1.08, ba: 1.6, br: 1.2, ta: 10, tr: 0.6, tw: 3 },
  startled: { u: 0, sc: 1.22, w: 1, p: 0.52, bo: 0.9, by: -8, bt: -0.6, ...ooh(6), bl: 0.3, hy: -10, sq: -0.07, el: 14, er: 14, es: 1.12, sh: 1.4, ta: 16, tw: 2, fr: 5, fl: 20 },
  cross: { u: 0.26, t: 1, bo: 1, bt: 1.1, by: 5, ...frown(11), bl: 1, sq: 0.03, hy: 3, el: -15, er: -15, es: 0.92, sh: 0.9, br: 1.3, ba: 2, tr: 1.3, tw: 13, fr: 1.4, fl: 9 },
  tired: { u: 0.5, t: -0.3, bo: 0.85, by: -2, bt: -0.8, ...wobble, bl: 0.7, sq: 0.05, hy: 8, hr: 2, el: -11, er: -11, es: 0.93, br: 0.62, ba: 3, sr: 0.2, sa: 1.4, nr: 0.3, na: 2, tw: 2, fl: 1 },
  bored: { u: 0.44, d: 0.08, bo: 0.5, by: 1, ...frown(7, 1), mn: 0, hr: 9, hx: 6, hy: 9, sq: 0.03, el: -7, er: -4, br: 0.22, ba: 1.6, nr: 0.1, na: 1.5, tr: 0.35, tw: 3 },
  sad: { u: 0.2, t: -0.9, wet: 1, bo: 1, by: -2, bt: -1.2, ...frown(9, 4), bl: 0.8, ly: 3, hr: -4, hy: 9, sq: 0.05, el: -22, er: -22, es: 0.9, br: 0.4, ba: 1.6, na: 1.4, ta: -12, tw: 1.5, fl: 1 },
  yawn: { u: 1, k: 1, bo: 0.9, by: -5, bt: -0.5, ...ooh(10), mh: 26, bl: 1, hr: -5, hy: -7, sq: -0.04, el: -13, er: -13, br: 0.2, ba: 2, tw: 3 },
  stretch: { eyes: "squeeze", ...smile(11, 4), bl: 1.05, hy: -9, le: 0, sq: -0.09, el: 9, er: 9, es: 1.05, sr: 0.5, sa: 3, nr: 0.5, na: 3, ta: 16, tr: 1.4, tw: 5, fr: 1, fl: 22 },
  sleepy: { u: 0.7, t: -0.1, ...smile(7, 1), bl: 1, hr: 5, hy: 8, sq: 0.03, el: -9, er: -9, br: 0.22, ba: 2, nr: 0.16, na: 5, tr: 0.25, tw: 3, fl: 1 },
  sleep: { u: 1, k: 1, ...ooh(3.6), bl: 1.05, hr: 6, hy: 12, hx: 3, sq: 0.06, el: -12, er: -12, es: 0.95, br: 0.21, ba: 3.4, sa: 0.3, na: 0.5, tr: 0.2, tw: 2, fl: 1 },
  dream: { u: 1, k: 1, ...smile(9, 4), bl: 1.3, hr: 6, hy: 11, hx: 3, sq: 0.055, el: -10, er: -8, es: 0.96, br: 0.21, ba: 3.4, sa: 0.3, na: 0.9, tr: 0.7, tw: 6, fl: 2 },
  dizzy: { eyes: "spiral", ...wobble, mh: 3, bl: 0.6, sr: 0.62, sa: 6, nr: 0.62, na: 9, hy: 3, el: -8, er: -8, tr: 0.6, tw: 9, fl: 6 },
  hiccup: { u: 0, sc: 1.06, bo: 0.7, by: -5, bt: -0.4, ...ooh(3), bl: 1.1, el: 3, er: 3, tw: 4 },
  cold: { u: 0.26, l: 0.12, t: -0.5, bo: 0.9, bt: -0.7, by: 0, ...wobble, mw: 13, b1: -5, b2: 4, bl: 1.6, sq: 0.06, hy: 8, el: -15, er: -15, es: 0.9, sh: 1.1, tw: 2, fl: 1 },
  festive: { u: 0.5, l: 1, k: -1, ...grin(14, 9), bl: 1.3, hy: -3, sr: 1, sa: 3.5, jr: 2, ja: 7, nr: 1, na: 2, tr: 2.2, tw: 19, el: 6, er: 6, fr: 2.4, fl: 18 },
  romance: { u: 0.52, l: 0.3, t: -0.35, bo: 0.6, by: -3, bt: -0.5, ...smile(10, 5), bl: 1.6, hr: -5, hy: 2, el: -5, er: -5, br: 0.28, ba: 2, tr: 0.6, tw: 11, fr: 0.7, fl: 6 },
  devotion: { u: 1, k: 1, bo: 0.6, by: -3, bt: -0.35, ...smile(9, 4), bl: 1.1, hy: 4, sq: 0.01, el: -5, er: -5, br: 0.2, ba: 2.4, tr: 0.3, tw: 5, fr: 0.4, fl: 4 },
  hype: { eyes: "star", ...grin(15, 15), bl: 1.2, hy: -4, jr: 2, ja: 15, sr: 1, sa: 3, tr: 2.8, tw: 20, el: 9, er: 9, es: 1.05, fr: 3.6, fl: 20 },
  fly: { u: 0, sc: 1.12, bo: 0.6, by: -6, ...grin(15, 18), bl: 1.2, hy: -7, sq: -0.08, el: -10, er: -10, es: 1.1, sr: 1.4, sa: 5, tr: 2.4, tw: 16, fr: 5, fl: 26 },
};
export const look = (m: Mood): Pose => ({ ...CALM, ...LOOKS[m] });

/** x, y, r: eye place and half width. R: half width of the whole eyeball when the white always shows (frog). */
export interface Face { x: number; y: number; r: number; R?: number; lid: string; m: number; mouth?: "w" | "wide" | "beak" | "o"; blush: number; blushY: number; blushC?: string; glow: string; brow: string; browY?: number; line?: string; teeth?: 1 | 2 }
const ry = (F: Face) => F.r * 1.2;

/** Lid shapes for one eye. X counts outwards from the nose, so both eyes share the numbers. */
function lids(F: Face, P: Pose, s: 1 | -1, shut: number) {
  const r = F.R ?? F.r, q = F.R ?? ry(F), u = Math.min(1, Math.max(P.u + (s > 0 ? P.d : 0), shut)), l = Math.max(0, P.l), k = shut > 0.9 && P.l < 0.5 ? 1 : P.k, up = k < 0 ? 0.24 * q * Math.max(u, l) : 0;
  const W = mix(0.93, 1.04, u), a = mix(-0.4, 0.06, u) * q + P.t * 0.6 * q * (1 - u * 0.75) + up, b = mix(-0.36, 0.1, u) * q - P.t * 0.3 * q + up, close = Math.max(u, l * 0.98), c = mix(-1.6, k > 0 ? 0.8 : -1.05, close) * q + P.t * 0.3 * q * (1 - close), X = (x: number) => n1(s * x);
  const y0 = mix(1.15 * q, a, l), y1 = mix(1.15 * q, b, l), y2 = mix(2.3 * q, c, l), edge = `${X(-r * W)} ${n1(a)}Q${X(r * 0.05)} ${n1(c)} ${X(r * (W + 0.05))} ${n1(b)}`, far = r * 1.6;
  return { shut: close > 0.92, line: `M${edge}q${X(1.4)} -.2 ${X(2.8)} ${n1(-2.2 * (1 - close * 0.6))}`, top: `M${X(-far)} ${n1(-q * 2)}V${n1(a)}L${edge}L${X(far)} ${n1(b)}V${n1(-q * 2)}Z`, low: `M${X(-far)} ${n1(q * 2)}V${n1(y0)}L${X(-r * W)} ${n1(y0)}Q${X(r * 0.05)} ${n1(y2)} ${X(r * (W + 0.05))} ${n1(y1)}L${X(far)} ${n1(y1)}V${n1(q * 2)}Z` };
}
const mouthD = (F: Face, P: Pose) => {
  const wide = F.mouth === "wide" ? 1.45 : 1, w = P.mw * wide, y = -P.mc, m = P.mn, h = P.mh, o = Math.min(1, h / 4), A = y + P.b1, B = m + P.b2, low = m + h;
  return `M${n1(-w)} ${n1(y)}C${n1(-w * 0.72)} ${n1(A)} ${n1(-w * 0.36)} ${n1(B)} 0 ${n1(m)}C${n1(w * 0.36)} ${n1(B)} ${n1(w * 0.72)} ${n1(A)} ${n1(w)} ${n1(y)}C${n1(w * mix(0.72, 1.02, o))} ${n1(mix(A, y + h * 0.62, o))} ${n1(w * mix(0.36, 0.6, o))} ${n1(mix(B, low, o))} 0 ${n1(low)}C${n1(-w * mix(0.36, 0.6, o))} ${n1(mix(B, low, o))} ${n1(-w * mix(0.72, 1.02, o))} ${n1(mix(A, y + h * 0.62, o))} ${n1(-w)} ${n1(y)}Z`;
};
const HEART_D = "M0 .98C-1.55 -.05 -1 -1.12 0 -.5C1 -1.12 1.55 -.05 0 .98Z", STAR_D = "M0 -1.15Q.16 -.2 1.1 0Q.16 .2 0 1.15Q-.16 .2 -1.1 0Q-.16 -.2 0 -1.15Z";
const SPIRAL_D = "M" + Array.from({ length: 31 }, (_, i) => { const a = i * 0.46, r = 0.06 + i * 0.031; return `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r * 1.08).toFixed(2)}`; }).join("L");

/** Everything of the face, already in the calm state, so it also works as a still picture. */
export function faceArt(id: string, F: Face) {
  const P = look("calm"), ink = (c: string) => `fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round"`, line = ink(F.line ?? INK), { x, y, r, R, m } = F, q = ry(F), brow = `fill="none" stroke="${F.brow}" stroke-width="4.200" stroke-linecap="round"`;
  const eye = two((s) => {
    const L = lids(F, P, s, 0), c = `${id}e${s > 0 ? 1 : 0}`;
    return `<g class="eye" transform="translate(${s * x} ${y})"><clipPath id="${c}"><ellipse rx="${(R ?? r) + 0.5}" ry="${(R ?? q) + 0.5}"/></clipPath><g class="ball" clip-path="url(#${c})"><ellipse class="white" rx="${R ?? r}" ry="${R ?? q}" fill="#fff" opacity="${R ? 1 : 0}"/>
<g class="iris"><ellipse rx="${r}" ry="${q}" fill="url(#${id}iris)"/><ellipse cy="${q * 0.44}" rx="${r * 0.7}" ry="${q * 0.46}" fill="url(#${id}glow)"/><path d="M${-r * 0.5} ${q * 0.56}Q0 ${q * 0.98} ${r * 0.5} ${q * 0.56}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.800" stroke-linecap="round"/><ellipse cx="${-r * 0.3}" cy="${-q * 0.38}" rx="${r * 0.38}" ry="${r * 0.42}" fill="#fff"/><circle cx="${r * 0.42}" cy="${q * 0.24}" r="${r * 0.2}" fill="#fff"/><circle cx="${r * 0.34}" cy="${-q * 0.5}" r="${r * 0.13}" fill="#fff" opacity=".85"/><g class="woozy" opacity="0"><path d="${SPIRAL_D}" transform="scale(${r * 0.74})" fill="none" stroke="#fff" stroke-width=".2" stroke-linecap="round"/></g></g>
<path class="wet" d="M${-r * 1.2} ${q * 0.3}Q${-r * 0.4} ${q * 0.62} 0 ${q * 0.42}T${r * 1.2} ${q * 0.3}V${q * 1.2}H${-r * 1.2}Z" fill="#bfe6ff" opacity="0"/><path class="top" d="${L.top}" fill="${F.lid}"/><path class="low" d="${L.low}" fill="${F.lid}"/></g>
<path class="bag" d="M${-(R ?? r) * 0.62} ${(R ?? q) + 4.5}Q0 ${(R ?? q) + 10} ${(R ?? r) * 0.62} ${(R ?? q) + 4.5}" fill="none" stroke="#6b5a96" stroke-width="3" stroke-linecap="round" opacity="0"/><ellipse class="rim" rx="${r}" ry="${q}" fill="none" stroke="${INK}" stroke-width="2.600" opacity="0"/><path class="lash" d="${L.line}" ${line} stroke-width="3.300"/>
<g class="ex ex-heart" display="none"><path d="${HEART_D}" transform="scale(${r * 1.12})" fill="#ff4a72" stroke="#c3264d" stroke-width=".13" stroke-linejoin="round"/><ellipse cx="${-r * 0.46}" cy="${-r * 0.32}" rx="${r * 0.24}" ry="${r * 0.17}" transform="rotate(-32 ${-r * 0.46} ${-r * 0.32})" fill="#fff" opacity=".95"/></g>
<g class="ex ex-star" display="none"><ellipse rx="${r}" ry="${q}" fill="url(#${id}iris)"/><path d="${STAR_D}" transform="scale(${r * 0.86})" fill="#ffe27a"/><circle cx="${r * 0.46}" cy="${q * 0.52}" r="${r * 0.16}" fill="#fff"/><circle cx="${-r * 0.5}" cy="${-q * 0.52}" r="${r * 0.13}" fill="#fff"/></g>
<g class="ex ex-spiral" display="none"><circle r="${r * 1.1}" fill="#fff" stroke="${INK}" stroke-width="2.400"/><g class="spin"><path d="${SPIRAL_D}" transform="scale(${r * 0.98})" fill="none" stroke="${INK}" stroke-width=".19" stroke-linecap="round" stroke-linejoin="round"/></g></g>
<path class="ex ex-squeeze" display="none" d="M${s * r * 0.78} ${-q * 0.5}L${-s * r * 0.62} 0L${s * r * 0.78} ${q * 0.5}" ${line} stroke-width="4.400"/></g>`;
  });
  const brows = two((s) => `<path class="brow" data-s="${s}" d="M${-r * 0.55} 1Q0 -3 ${r * 0.55} 1" ${brow} opacity="0"/>`), D = mouthD(F, P);
  const teeth = F.teeth === 2 ? `<path class="teeth" d="M-5.200 0H5.200V7.500Q5.200 9.500 3.200 9.500H-3.200Q-5.200 9.500 -5.200 7.500ZM0 1V9" fill="#fff" stroke="${INK}" stroke-width="1.500" stroke-linejoin="round"/>` : F.teeth ? `<path class="teeth" d="M3.500 3.500L6.500 11L10 2.500Z" fill="#fff" stroke="${INK}" stroke-width="1.400" stroke-linejoin="round"/>` : "";
  const mouth = F.mouth === "beak"
    ? `<g transform="translate(0 ${m})"><path class="jaw" d="M-8 -3Q0 6 8 -3Z" fill="#e8973a" stroke="#b8701c" stroke-width="1.600" stroke-linejoin="round"/><path class="gape" d="M-8.500 -3Q0 2 8.500 -3Z" fill="#8d2f49"/><path d="M-11.500 -4Q-9 -13 0 -13T11.500 -4Q7 1.500 2.500 1.500Q0 4 -2.500 1.500Q-7 1.500 -11.500 -4Z" fill="url(#${id}beak)" stroke="#b8701c" stroke-width="1.800" stroke-linejoin="round"/><path class="crease" d="M-9 -3Q0 1 9 -3" fill="none" stroke="#b8701c" stroke-width="1.600" stroke-linecap="round"/><ellipse cx="-3.500" cy="-9" rx="3.200" ry="1.600" fill="#fff" opacity=".6"/></g>`
    : `<g transform="translate(0 ${m})"><path class="lick" d="M-5 0V8.500a5 5 0 0 0 10 0V0Z" fill="#ff8098" stroke="#b5405f" stroke-width="1.800" display="none"/><clipPath id="${id}mc"><path class="mc" d="${D}"/></clipPath><path class="gape" d="${D}" fill="#8d2f49" stroke="none" display="none"/><g clip-path="url(#${id}mc)"><ellipse class="tongue" rx="7" ry="6" fill="#ff8098" display="none"/></g>${teeth}<path class="lips" d="${D}" ${ink(INK)} stroke-width="3.200"/></g>`;
  return `<g class="blush">${two((s) => `<g transform="translate(${s * F.blush} ${F.blushY})"><ellipse rx="14" ry="9" fill="url(#${id}blush)"/><path d="M-5 2.500l2.500 -5M1 2.500l2.500 -5" stroke="#fff" stroke-opacity=".75" stroke-width="1.600" stroke-linecap="round"/></g>`)}</g>${mouth}<g class="eyes">${eye}</g>${brows}`;
}
export const faceDefs = (id: string, F: Face) => `<linearGradient id="${id}iris" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#1a1228"/><stop offset=".6" stop-color="#2f2042"/><stop offset="1" stop-color="#5a3a58"/></linearGradient><radialGradient id="${id}glow" cx=".5" cy=".78" r=".62"><stop stop-color="${F.glow}"/><stop offset=".55" stop-color="${F.glow}" stop-opacity=".62"/><stop offset="1" stop-color="${F.glow}" stop-opacity="0"/></radialGradient><radialGradient id="${id}blush"><stop stop-color="${F.blushC ?? "#ff8fa8"}" stop-opacity=".8"/><stop offset=".55" stop-color="${F.blushC ?? "#ff8fa8"}" stop-opacity=".5"/><stop offset="1" stop-color="${F.blushC ?? "#ff8fa8"}" stop-opacity="0"/></radialGradient>${F.mouth === "beak" ? `<linearGradient id="${id}beak" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffcf6b"/><stop offset="1" stop-color="#f5a032"/></linearGradient>` : ""}`;

/** Writes an attribute only when it changed; most of a calm face stands still. */
export const put = (e: Element | null | undefined, k: string, v: string | number) => { if (!e) return; const c = e as Element & { _?: Record<string, string> }, s = String(v), m = (c._ ??= {}); if (m[k] !== s) { m[k] = s; e.setAttribute(k, s); } };
const show = (e: Element | null | undefined, on: boolean) => put(e, "display", on ? "inline" : "none");

/** Puts numbers on a face that is on the page. */
export class FaceRig {
  private q = (s: string) => [...this.root.querySelectorAll(s)]; private eye; private brow; private one;
  constructor(private root: Element, private F: Face) {
    this.eye = this.q(".eye").map((e) => ({ e, ex: [...e.querySelectorAll(".ex")], p: Object.fromEntries(["ball", "white", "iris", "wet", "top", "low", "rim", "lash", "woozy", "bag"].map((c) => [c, e.querySelector("." + c)])) as Record<string, Element | null> }));
    this.brow = this.q(".brow"); this.one = Object.fromEntries(["blush", "lick", "mc", "gape", "tongue", "teeth", "lips", "jaw", "crease"].map((c) => [c, root.querySelector("." + c)])) as Record<string, Element | null>;
  }
  /** shut: 0 to 1, a blink on top of the feeling. woozy: 0 to 1, too tired to see straight. */
  draw(P: Pose, eyes: Eyes, shut: number, lx: number, ly: number, woozy = 0) {
    const F = this.F, o = this.one;
    this.eye.forEach(({ e, ex, p }, i) => {
      const s = i ? 1 : -1, g = lids(F, P, s, shut), sc = P.sc, sp = !!eyes, z = 1 - shut * 0.9; put(e, "transform", `translate(${n1(s * F.x + (F.R ? 0 : lx))} ${n1(F.y + (F.R ? 0 : ly))})scale(${sc.toFixed(3)} ${(sp ? sc * z : sc).toFixed(3)})`);
      show(p.ball, !sp && !g.shut); show(p.lash, !sp); put(p.bag, "opacity", sp ? 0 : (woozy * 0.55).toFixed(2)); if (woozy > 0.02) put(p.woozy, "transform", `rotate(${((performance.now() * 0.11 * s) % 360).toFixed(0)})`); put(p.woozy, "opacity", (woozy * 0.95).toFixed(2)); for (const x of ex) show(x, sp && x.classList.contains("ex-" + eyes)); if (sp) return;
      put(p.lash, "d", g.line); put(p.lash, "stroke-width", n1(3.3 + (g.shut ? 1 : 0))); put(p.rim, "opacity", F.R || g.shut ? 0 : P.w.toFixed(2)); if (g.shut) return;
      put(p.top, "d", g.top); put(p.low, "d", g.low); put(p.wet, "opacity", (P.wet * 0.7).toFixed(2)); if (!F.R) put(p.white, "opacity", P.w.toFixed(2)); put(p.iris, "transform", `translate(${F.R ? n1(lx * 1.5) + " " + n1(ly * 1.5) : "0 0"})scale(${P.p.toFixed(2)})`);
    });
    this.brow.forEach((b, i) => { const s = i ? 1 : -1; put(b, "opacity", P.bo.toFixed(2)); put(b, "transform", `translate(${n1(s * F.x + lx)} ${n1(F.y - (F.R ?? ry(F)) * P.sc - (F.browY ?? 6) + P.by + ly * 0.6)})rotate(${n1(s * P.bt * -17)})`); });
    put(o.blush, "opacity", Math.min(1, P.bl).toFixed(2)); put(o.blush, "transform", P.bl > 1 ? `translate(0 ${F.blushY})scale(1 ${(1 + (P.bl - 1) * 0.35).toFixed(2)})translate(0 ${-F.blushY})` : "");
    if (F.mouth === "beak") { const h = P.mh * 0.62; put(o.jaw, "d", `M-8.500 -3Q0 ${n1(5 + h * 2.1)} 8.500 -3Z`); put(o.gape, "d", `M-7 -3Q0 ${n1(1 + h * 1.6)} 7 -3Z`); put(o.crease, "d", `M-9 ${n1(-3 - P.mc * 0.35)}Q0 ${n1(1.5 + P.mc * 0.8)} 9 ${n1(-3 - P.mc * 0.35)}`); return; }
    const d = mouthD(F, P), open = P.mh > 0.8; put(o.lips, "d", d); show(o.gape, open); show(o.tongue, P.mh > 7); if (open) { put(o.gape, "d", d); put(o.mc, "d", d); put(o.tongue, "transform", `translate(0 ${n1(P.mn + P.mh * 1.02)})scale(${(P.mw / 11).toFixed(2)} ${(P.mh / 14).toFixed(2)})`); }
    show(o.teeth, P.mw > 6 && P.mc > -1.5); put(o.teeth, "transform", `translate(0 ${n1(P.mn + (F.teeth === 2 ? 1 : 0))})scale(${Math.min(1, P.mw / 10).toFixed(2)})`); show(o.lick, P.to > 0.05); put(o.lick, "transform", `translate(0 ${n1(P.mn + P.mh * 0.55)})scale(1 ${P.to.toFixed(2)})`);
  }
}
