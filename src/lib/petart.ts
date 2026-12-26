// Every pet is original. They share one skeleton, so all of them can type, use the mouse and show every feeling.
import { alias, at, deskDefs, drawDesk, drawLid, drawMouse, keyAt, MOUSE, padAt, tone, type Desk, type Look } from "./desk";
import { faceArt, faceDefs, FaceRig, INK, KEYS, LOOKS, look, put, two, type Eyes, type Face, type Mood, type Pose, type PoseKey } from "./petface";
import { Mind } from "./petmind";
import { Mane, maneArt } from "./petmane"; import type { Tune } from "./petmind";
export { TRY } from "./petmind"; export type { Mood } from "./petface";

export interface PetCfg { kind: string; color: string; name: string; showName: boolean; desk: Desk; mouse: boolean; left: string; right: string; face: boolean; accent: string; feelings: boolean; patience: number; tired: string; woken: string; nap: number; lively: number; talk: boolean; hair?: boolean; bedtime?: boolean }
export const PETS: { id: string; name: string; what: string; color: string }[] = [
  { id: "owl", name: "Mochi", what: "Owl", color: "#ff9f6b" }, { id: "cat", name: "Miso", what: "Cat", color: "#f6b56c" }, { id: "shiba", name: "Toffee", what: "Shiba", color: "#eba05a" },
  { id: "bunny", name: "Daifuku", what: "Bunny", color: "#f7e6ea" }, { id: "panda", name: "Bao", what: "Panda", color: "#fbf8f4" }, { id: "fox", name: "Maple", what: "Fox", color: "#f38544" },
  { id: "penguin", name: "Pebble", what: "Penguin", color: "#54699c" }, { id: "frog", name: "Pickle", what: "Frog", color: "#93d67e" }, { id: "axolotl", name: "Bubble", what: "Axolotl", color: "#ffb9cd" },
  { id: "hamster", name: "Peanut", what: "Hamster", color: "#f3c588" }, { id: "dragon", name: "Ember", what: "Baby dragon", color: "#8fd0b8" }, { id: "ghost", name: "Boo", what: "Ghost", color: "#eceeff" },
];
export const PET_COLORS = ["#ff9f6b", "#f6b56c", "#8fb7ff", "#b79cff", "#7fd6b2", "#ff8fa8", "#c9b08a", "#8d93a8", "#fbf8f4"];
export const petInfo = (id: string) => PETS.find((p) => p.id === id) ?? PETS[0];

// ---- the characters ----
const CREAM = "#fff7ec", PINK = "#ff9db2", BELLY = "#fff2e0";
/** A head from its right half: curves from the top middle to the chin. The left half is its mirror. */
const head = (y0: number, half: number[][]) => {
  let x = 0, y = y0, r = "", l = ""; for (const [a, b, c, d, e, f] of half) { r += `C${a} ${b} ${c} ${d} ${e} ${f}`; l = `C${-c} ${d} ${-a} ${b} ${-x} ${y}` + l; [x, y] = [e, f]; } return `M0 ${y0}${r}${l}Z`;
};
const ROUND = head(42, [[48, 42, 86, 68, 86, 114], [86, 150, 50, 167, 0, 167]]), WIDE = head(46, [[52, 46, 90, 70, 91, 116], [92, 151, 54, 167, 0, 167]]);
/** Little tufts of fur on the cheeks. */
const FLUFFY = head(42, [[44, 42, 78, 62, 83, 98], [84, 104, 89, 110, 95, 113], [91, 115, 88, 117, 86, 120], [88, 125, 91, 129, 95, 132], [90, 134, 86, 135, 83, 137], [76, 158, 44, 167, 0, 167]]);
const TORSO = "M-44 146C-62 168 -74 204 -64 224Q-58 236 -30 236H30Q58 236 64 224C74 204 62 168 44 146Z", GOWN = "M0 42C54 42 82 78 84 128C85 160 88 196 80 226q-10 13 -23 1q-12 13 -24 1q-12 13 -24 1q-9 9 -18 0q-12 12 -24 -1q-12 12 -24 -1q-13 12 -23 -1C-88 196 -85 160 -84 128C-82 78 -54 42 0 42Z";
type Tips = "toes" | "feather" | "flipper" | "pads" | "claws" | "nub";
interface Art { back?: string; body?: string; neck?: string; ears?: string; head?: string; marks?: string; over?: string; face: Face; arm?: string; paw?: string; dark?: boolean; tips?: Tips; foot?: string; glasses?: boolean; snack: string }
const edge = (c: string) => tone(c, -0.42);
/** Lit from above, with a soft dark edge so the pet stays readable on any wallpaper. */
const shape = (id: string, c: string, d: string) => `<path d="${d}" fill="url(#${id}fur)" stroke="${edge(c)}" stroke-width="2.400" stroke-linejoin="round"/>`;
const ear = (s: number, inner: string, px = 54, py = 68) => `<g class="ear" data-s="${s}" data-p="${s * px} ${py}">${inner}</g>`;
const belly = (c: string) => `<path d="M-38 236C-48 200 -28 172 0 172S48 200 38 236Z" fill="${c}"/>`, nose = (y: number, c = "#ff7f9a") => `<path d="M-6 ${y - 3.5}Q0 ${y - 5} 6 ${y - 3.5}Q6.500 ${y + 1.5} 0 ${y + 4}Q-6.500 ${y + 1.5} -6 ${y - 3.5}Z" fill="${c}"/><ellipse cx="-2" cy="${y - 2}" rx="2" ry="1.100" fill="#fff" opacity=".7"/>`;
/** Short strokes that make an edge look like fur. */
const fuzz = (c: string, d: string) => `<path d="${d}" fill="none" stroke="${tone(c, -0.2)}" stroke-width="2.200" stroke-linecap="round" opacity=".75"/>`;
const star = (r: number) => `M0 ${-r}Q${r * 0.14} ${-r * 0.14} ${r} 0Q${r * 0.14} ${r * 0.14} 0 ${r}Q${-r * 0.14} ${r * 0.14} ${-r} 0Q${-r * 0.14} ${-r * 0.14} 0 ${-r}Z`;
const tail = (c: string, tip: string, d: string, end: string) => `<g class="tail"><path d="${d}" fill="none" stroke="${edge(c)}" stroke-width="24" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${tone(c, -0.05)}" stroke-width="19" stroke-linecap="round"/><path d="${end}" fill="none" stroke="${tip}" stroke-width="19" stroke-linecap="round"/></g>`;

const ART: Record<string, (c: string, id: string) => Art> = {
  owl: (c, id) => ({
    ears: two((s) => ear(s, shape(id, c, `M${s * 78} 92C${s * 90} 62 ${s * 90} 36 ${s * 82} 18Q${s * 76} 22 ${s * 72} 28L${s * 66} 24L${s * 60} 34C${s * 48} 42 ${s * 38} 52 ${s * 30} 62Z`))),
    body: belly(BELLY) + `<path d="M-20 188q7 7 14 0m12 0q7 7 14 0M-29 202q7 7 14 0m7.500 0q7 7 14 0m8.500 0q7 7 14 0M-19 216q7 7 14 0m11 0q7 7 14 0" fill="none" stroke="${tone(c, -0.05)}" stroke-width="3.600" stroke-linecap="round"/>`,
    marks: `<path d="M0 132C-10 160 -72 156 -76 118C-78 84 -40 68 0 100C40 68 78 84 76 118C72 156 10 160 0 132Z" fill="${CREAM}"/><path d="M-9 48l9 13 9 -13M-20 57l8 11M20 57l-8 11" fill="none" stroke="${tone(c, -0.22)}" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round"/>` + fuzz(c, "M-78 106l7 3M-79 118l7 1M78 106l-7 3M79 118l-7 1"),
    over: `<path d="M-6 45q-6 -15 4 -20q-1 9 6 10q8 2 4 12Z" fill="${tone(c, 0.18)}" stroke="${edge(c)}" stroke-width="2" stroke-linejoin="round"/>`,
    face: { x: 35, y: 110, r: 17, lid: "#f6e2cd", mouth: "beak", m: 139, blush: 60, blushY: 140, glow: "#ffb347", brow: tone(c, -0.5) }, tips: "feather", foot: "#ffb53d", glasses: true,
    snack: `<circle r="14" fill="#dfa25c" stroke="#8a5626" stroke-width="2.200"/><circle r="10.500" fill="#efbb78"/><circle cx="-5" cy="-4" r="2.600" fill="#6b3f22"/><circle cx="4.500" cy="-6" r="2.200" fill="#6b3f22"/><circle cx="5" cy="4" r="2.800" fill="#6b3f22"/><circle cx="-4" cy="5.500" r="2.200" fill="#6b3f22"/>` }),
  cat: (c, id) => ({
    back: tail(c, CREAM, "M52 218C120 222 126 160 104 138", "M108 145Q106 141 104 138"),
    ears: two((s) => ear(s, shape(id, c, `M${s * 82} 98C${s * 88} 66 ${s * 86} 34 ${s * 78} 20Q${s * 73} 13 ${s * 65} 20C${s * 50} 32 ${s * 34} 46 ${s * 24} 60Z`) + `<path d="M${s * 75} 82C${s * 78} 60 ${s * 77} 44 ${s * 72} 35C${s * 60} 43 ${s * 50} 53 ${s * 43} 62Z" fill="url(#${id}pink)"/>`)),
    body: belly(BELLY), neck: `<path d="M-50 162Q0 188 50 162L48 171Q0 197 -48 171Z" fill="#f0586c" stroke="#a02e44" stroke-width="2" stroke-linejoin="round"/><circle cy="186" r="8.500" fill="#ffd45e" stroke="#a9781c" stroke-width="2"/><path d="M-8 186H8M0 189v4" stroke="#a9781c" stroke-width="2" stroke-linecap="round"/><ellipse cx="-3" cy="182" rx="2.600" ry="1.600" fill="#fff" opacity=".8"/>`,
    marks: `<path d="M0 42v25M-18 44l4 18M18 44l-4 18M-90 112l18 1M-88 127l17 -3M90 112l-18 1M88 127l-17 -3" stroke="${tone(c, -0.26)}" stroke-width="6.500" stroke-linecap="round"/><path d="M0 120C-24 114 -34 132 -28 146C-20 160 -8 160 0 153C8 160 20 160 28 146C34 132 24 114 0 120Z" fill="${CREAM}"/>`,
    over: nose(126) + `<path d="M-64 129l-31 -7M-65 138l-31 2M64 129l31 -7M65 138l31 2" stroke="${INK}" stroke-opacity=".38" stroke-width="2" stroke-linecap="round"/>`,
    face: { x: 40, y: 107, r: 16, lid: tone(c, 0.04), m: 136, blush: 63, blushY: 133, glow: "#9fd46a", brow: tone(c, -0.55) }, paw: CREAM,
    snack: `<path d="M-13 0C-8 -10 6 -10 12 0C6 10 -8 10 -13 0Z" fill="#8cc4f2" stroke="#3d6f9e" stroke-width="2.200"/><path d="M10 0L20 -8Q17 0 20 8Z" fill="#8cc4f2" stroke="#3d6f9e" stroke-width="2.200" stroke-linejoin="round"/><circle cx="-6" cy="-2" r="1.800" fill="${INK}"/><path d="M0 -5q4 5 0 10M5 -4q3 4 0 8" fill="none" stroke="#3d6f9e" stroke-width="1.600" stroke-linecap="round"/>` }),
  shiba: (c, id) => ({
    back: tail(c, CREAM, "M54 214C122 220 134 150 98 146C74 146 76 174 98 171", "M118 158C112 148 104 146 98 146C74 146 76 174 98 171"),
    ears: two((s) => ear(s, shape(id, c, `M${s * 82} 96C${s * 92} 64 ${s * 86} 34 ${s * 73} 25Q${s * 67} 22 ${s * 60} 28C${s * 46} 38 ${s * 36} 48 ${s * 26} 62Z`) + `<path d="M${s * 74} 82C${s * 80} 62 ${s * 77} 45 ${s * 69} 39C${s * 58} 45 ${s * 50} 54 ${s * 43} 64Z" fill="${CREAM}"/>`)),
    body: belly(CREAM), neck: `<path d="M-56 158Q0 190 56 158L54 172Q0 200 -54 172Z" fill="#e8556a" stroke="#9c2f43" stroke-width="2" stroke-linejoin="round"/><path d="M-13 184L0 210L15 183Q0 188 -13 184Z" fill="#e8556a" stroke="#9c2f43" stroke-width="2" stroke-linejoin="round"/><circle cx="-34" cy="177" r="2.400" fill="#fff" opacity=".85"/><circle cx="30" cy="179" r="2.400" fill="#fff" opacity=".85"/><circle cx="1" cy="194" r="2.400" fill="#fff" opacity=".85"/>`,
    marks: `<path d="M0 106C-20 90 -56 100 -74 116C-92 128 -84 170 0 170S92 128 74 116C56 100 20 90 0 106Z" fill="${CREAM}"/>${two((s) => `<ellipse cx="${s * 34}" cy="80" rx="9" ry="5.600" transform="rotate(${s * -12} ${s * 34} 80)" fill="${CREAM}"/>`)}`,
    over: `<ellipse cy="126" rx="9.500" ry="7" fill="${INK}"/><ellipse cx="-3" cy="123.500" rx="3" ry="1.800" fill="#fff" opacity=".75"/>`,
    face: { x: 40, y: 109, r: 15, lid: "#f8dcb6", m: 138, blush: 62, blushY: 138, glow: "#d68b4f", brow: tone(c, -0.6), browY: 5 }, paw: CREAM,
    snack: `<path d="M-9 -4C-20 -14 -24 0 -16 1C-24 6 -16 16 -8 5L8 5C16 16 24 6 16 1C24 0 20 -14 9 -4Z" transform="rotate(-14)" fill="#fffaf0" stroke="#a78d70" stroke-width="2.200" stroke-linejoin="round"/>` }),
  bunny: (c, id) => ({
    back: `<g class="tail"><circle cx="74" cy="212" r="19" fill="#fff" stroke="${edge(c)}" stroke-width="2.400"/></g>`,
    ears: ear(-1, shape(id, c, "M-60 74C-80 22 -80 -34 -55 -38S-14 4 -14 58Z") + `<path d="M-51 62C-65 22 -66 -17 -54 -20S-27 12 -26 56Z" fill="url(#${id}pink)"/>`, 38, 60) + ear(1, shape(id, c, "M16 58C20 8 40 -32 61 -28C76 -24 77 -5 69 8C97 5 106 23 93 34C80 43 66 42 59 72Z") + `<path d="M29 55C33 18 46 -12 58 -12C65 -9 61 9 53 21C47 32 45 46 45 61Z" fill="url(#${id}pink)"/>`, 38, 60),
    body: belly("#fff"), neck: `<g transform="translate(0 174)"><path d="M-3 0C-22 -16 -34 -9 -31 3S-17 16 -3 3ZM3 0C22 -16 34 -9 31 3S17 16 3 3Z" fill="#ff8fa8" stroke="#b24a66" stroke-width="2" stroke-linejoin="round"/><circle r="6.500" cy="1" fill="#ff6f8f" stroke="#b24a66" stroke-width="2"/><path d="M-24 -4q4 0 8 3M24 -4q-4 0 -8 3" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/></g>`,
    over: `<path d="M-14 50Q-17 34 -5 30Q-6 38 0 39Q0 28 11 26Q8 35 15 38Q19 44 12 51Q0 46 -14 50Z" fill="${tone(c, 0.35)}" stroke="${edge(c)}" stroke-width="2" stroke-linejoin="round"/>` + nose(125),
    face: { x: 39, y: 108, r: 16, lid: tone(c, -0.05), m: 134, blush: 62, blushY: 135, glow: "#e58aa6", brow: tone(c, -0.5), teeth: 2 }, glasses: true,
    snack: `<g transform="rotate(38)"><path d="M-7 -7Q0 -11 7 -7Q6 8 0 19Q-6 8 -7 -7Z" fill="#ff9440" stroke="#b3581a" stroke-width="2.200" stroke-linejoin="round"/><path d="M-4 0h4M1 6h3" stroke="#b3581a" stroke-width="1.800" stroke-linecap="round"/><path d="M0 -9C-9 -12 -9 -20 -5 -22C-3 -18 -1 -16 0 -12C1 -17 3 -21 7 -21C9 -16 6 -11 0 -9Z" fill="#6cc46a" stroke="#327a3c" stroke-width="2" stroke-linejoin="round"/></g>` }),
  panda: (c, id) => ({
    ears: two((s) => ear(s, `<circle cx="${s * 63}" cy="54" r="24" fill="#433c58" stroke="#1f1a2c" stroke-width="2.400"/><circle cx="${s * 61}" cy="58" r="13" fill="#6a5f86"/>`)), dark: true,
    body: `<path d="M-42 238C-48 206 -28 190 0 190S48 206 42 238Z" fill="${c}"/>`,
    marks: two((s) => `<path d="M${s * 21} 94C${s * 36} 80 ${s * 64} 92 ${s * 66} 116C${s * 66} 138 ${s * 44} 146 ${s * 30} 138C${s * 14} 130 ${s * 10} 106 ${s * 21} 94Z" fill="#433c58"/>`),
    over: `<ellipse cy="129" rx="8.500" ry="6" fill="${INK}"/><ellipse cx="-2.600" cy="127" rx="2.800" ry="1.600" fill="#fff" opacity=".7"/><path d="M4 45C-3 28 8 18 20 16C20 30 15 42 4 45ZM2 45C-7 33 -18 33 -25 38C-18 47 -7 50 2 45Z" fill="#83d071" stroke="#3f7d38" stroke-width="2" stroke-linejoin="round"/><path d="M4 43Q9 31 17 20M0 44Q-9 38 -20 39" fill="none" stroke="#3f7d38" stroke-width="1.500" stroke-linecap="round"/>`,
    face: { x: 38, y: 112, r: 14.5, lid: "#4d4566", m: 139, blush: 68, blushY: 143, glow: "#b98a6a", brow: "#433c58", browY: 14, line: "#f1ecf8" }, arm: "#433c58", foot: "#433c58", glasses: true,
    snack: `<g transform="rotate(24)"><path d="M-5 -19H5V19H-5Z" fill="#8fd17a" stroke="#3f7d38" stroke-width="2.200" stroke-linejoin="round"/><path d="M-6 -7H6M-6 6H6" stroke="#3f7d38" stroke-width="2.400" stroke-linecap="round"/><path d="M5 -8Q15 -18 20 -12Q15 -5 5 -7Z" fill="#6cbf5a" stroke="#3f7d38" stroke-width="1.800" stroke-linejoin="round"/></g>` }),
  fox: (c, id) => ({
    back: `<g class="tail">${shape(id, c, "M50 228C122 246 152 184 120 126C108 152 60 160 50 194Z")}<path d="M134 168C136 150 130 138 120 126C113 141 102 149 92 156C94 164 100 160 104 168C110 164 112 172 119 170C124 172 128 164 134 168Z" fill="${CREAM}"/></g>`,
    ears: two((s) => ear(s, shape(id, c, `M${s * 83} 98C${s * 97} 62 ${s * 96} 26 ${s * 88} 8Q${s * 83} 2 ${s * 75} 8C${s * 55} 24 ${s * 36} 42 ${s * 22} 62Z`) + `<path d="M${s * 94} 44C${s * 94} 27 ${s * 92} 17 ${s * 88} 8Q${s * 83} 2 ${s * 75} 8L${s * 56} 25Q${s * 70} 28 ${s * 78} 26Q${s * 88} 32 ${s * 94} 44Z" fill="${tone(c, -0.62)}"/><path d="M${s * 79} 82C${s * 86} 60 ${s * 84} 44 ${s * 79} 35C${s * 64} 42 ${s * 52} 53 ${s * 43} 65Z" fill="${CREAM}"/>`)),
    body: belly(CREAM) + `<path d="M-34 178Q-22 172 -14 182Q-6 174 0 184Q6 174 14 182Q22 172 34 178L30 166H-30Z" fill="${CREAM}"/>`,
    marks: `<path d="M-98 112C-66 104 -24 116 0 142C24 116 66 104 98 112C98 150 46 170 0 170S-98 150 -98 112Z" fill="${CREAM}"/>` + fuzz(c, "M-9 50l3 10M0 48v11M9 50l-3 10"),
    over: `<ellipse cy="140" rx="8.500" ry="6.400" fill="${INK}"/><ellipse cx="-2.600" cy="137.800" rx="2.800" ry="1.600" fill="#fff" opacity=".75"/>`,
    face: { x: 41, y: 108, r: 15.5, lid: tone(c, 0.06), m: 150, blush: 64, blushY: 136, glow: "#ffb052", brow: tone(c, -0.62) }, paw: tone(c, -0.6), foot: tone(c, -0.6),
    snack: `<path d="M0 16C-14 8 -16 -6 -8 -9Q0 -12 8 -9C16 -6 14 8 0 16Z" fill="#ff5468" stroke="#a82840" stroke-width="2.200" stroke-linejoin="round"/><path d="M-9 -9Q-4 -16 0 -9Q4 -16 9 -9Q4 -5 0 -6Q-4 -5 -9 -9Z" fill="#6cc46a" stroke="#327a3c" stroke-width="1.800" stroke-linejoin="round"/><path d="M-6 0v1.500M0 -1v1.500M6 0v1.500M-3 6v1.500M3 6v1.500" stroke="#ffe39a" stroke-width="2" stroke-linecap="round"/>` }),
  penguin: (c, id) => ({
    body: `<path d="M-46 238C-56 200 -34 168 0 168S56 200 46 238Z" fill="#fff"/>`, neck: `<path d="M-58 156Q0 190 58 156L57 173Q0 203 -57 173Z" fill="#ff7d6b" stroke="#a93f35" stroke-width="2" stroke-linejoin="round"/><path d="M22 184l24 -7 4 33 -22 4Z" fill="#ff7d6b" stroke="#a93f35" stroke-width="2" stroke-linejoin="round"/><path d="M26 203l22 -4M-40 172l3 11M-20 180l2 11M2 183v11" stroke="#fff" stroke-width="3.400" stroke-linecap="round" opacity=".85"/>`,
    marks: `<path d="M0 82C-20 56 -76 66 -74 116C-72 154 -36 164 0 164S72 154 74 116C76 66 20 56 0 82Z" fill="#fff"/>`,
    over: `<path d="M-7 45q-9 -16 3 -24q0 9 7 10q10 2 6 15Z" fill="${tone(c, 0.12)}" stroke="${edge(c)}" stroke-width="2" stroke-linejoin="round"/>`,
    face: { x: 36, y: 110, r: 15.5, lid: "#e9eef8", mouth: "beak", m: 138, blush: 59, blushY: 138, glow: "#6f9be0", brow: tone(c, -0.35) }, tips: "flipper", foot: "#ffa63d", glasses: true,
    snack: `<path d="M-8 2L0 22L8 2Z" fill="#f0b266" stroke="#9a6226" stroke-width="2.200" stroke-linejoin="round"/><path d="M-4 8L5 9M-2 14L3 14.500" stroke="#9a6226" stroke-width="1.500"/><circle cy="-6" r="11" fill="#ffd3e0" stroke="#b5607c" stroke-width="2.200"/><path d="M-10 0Q-5 6 0 1Q5 6 10 0" fill="#ffd3e0" stroke="#b5607c" stroke-width="2.200" stroke-linecap="round"/><circle cx="3" cy="-17" r="3.600" fill="#ff5468" stroke="#a82840" stroke-width="1.800"/><ellipse cx="-4" cy="-10" rx="3" ry="2" fill="#fff" opacity=".8"/>` }),
  frog: (c, id) => ({
    head: WIDE, ears: two((s) => ear(s, `<circle cx="${s * 48}" cy="70" r="31" fill="url(#${id}fur)" stroke="${edge(c)}" stroke-width="2.400"/>`, 48, 90)), body: belly(tone(c, 0.72)),
    marks: `<path d="M-90 128C-60 150 60 150 90 128V170H-90Z" fill="${tone(c, 0.55)}" opacity=".85"/><circle cx="-14" cy="62" r="4" fill="${tone(c, -0.14)}"/><circle cx="4" cy="70" r="3" fill="${tone(c, -0.14)}"/>`,
    over: `<circle cx="-48" cy="70" r="27.500" fill="${tone(c, 0.14)}"/><circle cx="48" cy="70" r="27.500" fill="${tone(c, 0.14)}"/><path d="M-6 112v2.500M6 112v2.500" stroke="${INK}" stroke-width="3.400" stroke-linecap="round"/><path d="M0 50C-5 30 8 12 32 14C32 34 19 48 0 50Z" fill="#6cc05c" stroke="#2f6b2c" stroke-width="2.200" stroke-linejoin="round"/><path d="M2 47Q15 34 26 20" stroke="#2f6b2c" stroke-width="1.700" fill="none" stroke-linecap="round"/>`,
    face: { x: 48, y: 71, r: 16, R: 22, lid: c, m: 128, mouth: "wide", blush: 66, blushY: 124, glow: "#ffcf5a", brow: tone(c, -0.6), browY: 5 }, tips: "pads", glasses: true,
    snack: `<circle r="14" fill="#f5c179" stroke="#9a6226" stroke-width="2.200"/><path d="M-13 -2C-14 -16 14 -16 13 -2C11 4 7 -1 4 3C1 7 -2 0 -6 4C-9 6 -12 2 -13 -2Z" fill="#ff9fc0" stroke="#b5607c" stroke-width="1.800" stroke-linejoin="round"/><circle r="4.200" cy="-1" fill="#7a4a24"/><path d="M-8 -6l2 -2M7 -8l2 2M-2 -10h3" stroke="#fff" stroke-width="2" stroke-linecap="round"/>` }),
  axolotl: (c, id) => ({
    head: WIDE, body: belly(tone(c, 0.6)), back: `<g class="tail">${shape(id, c, "M48 224C96 236 128 214 132 180C112 186 72 178 56 200Z")}</g>`,
    ears: two((s) => ear(s, [[80, 42, 116], [102, 80, 132], [126, 120, 126]].map(([y, ty, tx], i) => `<g class="gill" data-p="${s * 74} ${y}" data-i="${s * (i + 1)}"><path d="M${s * 62} ${y - 9}Q${s * 94} ${ty - 14} ${s * tx} ${ty - 7}Q${s * (tx + 11)} ${ty + 2} ${s * tx} ${ty + 11}Q${s * 96} ${ty + 18} ${s * 64} ${y + 11}Z" fill="url(#${id}gill)" stroke="#a83558" stroke-width="2.400" stroke-linejoin="round"/>${[0.35, 0.55, 0.75, 0.92].map((k) => `<path d="M${s * (66 + (tx - 66) * k)} ${y + (ty - y) * k - 13 + k * 3}l${s * 5} ${26 - k * 6}" stroke="#ffc0d2" stroke-width="3" stroke-linecap="round" opacity=".9"/>`).join("")}</g>`).join(""), 74, 104)),
    marks: `<circle cx="-16" cy="66" r="3.800" fill="${tone(c, -0.14)}"/><circle cx="1" cy="58" r="2.800" fill="${tone(c, -0.14)}"/><circle cx="17" cy="67" r="3.400" fill="${tone(c, -0.14)}"/>`,
    face: { x: 50, y: 108, r: 13.5, lid: tone(c, -0.04), m: 126, mouth: "wide", blush: 68, blushY: 131, blushC: "#ff6f93", glow: "#a86adf", brow: tone(c, -0.5) }, tips: "pads",
    snack: `<rect x="-14" y="-4" width="28" height="15" rx="6" fill="#fff" stroke="#9aa3b8" stroke-width="2.200"/><path d="M-17 -2C-14 -14 14 -14 17 -2Q8 3 0 1T-17 -2Z" fill="#ff9a6b" stroke="#b3512a" stroke-width="2.200" stroke-linejoin="round"/><path d="M-8 -9l3 8M1 -11l3 9M10 -8l2 6" stroke="#ffe0cd" stroke-width="2" stroke-linecap="round"/><path d="M-4 -11V11H4V-11" fill="#2f4a3c" stroke="#1c2e25" stroke-width="1.500" stroke-linejoin="round"/>` }),
  hamster: (c, id) => ({
    head: WIDE, ears: two((s) => ear(s, `<circle cx="${s * 62}" cy="56" r="21" fill="url(#${id}fur)" stroke="${edge(c)}" stroke-width="2.400"/><circle cx="${s * 61}" cy="59" r="12.500" fill="url(#${id}pink)"/>`)), body: belly(BELLY),
    marks: `<path d="M0 98C-20 92 -88 100 -92 130C-92 158 -40 170 0 170S92 158 92 130C88 100 20 92 0 98Z" fill="${CREAM}"/><path d="M-9 44H9L4 94Q0 98 -4 94Z" fill="${tone(c, -0.24)}" opacity=".85"/>${two((s) => `<path d="M${s * 26} 52Q${s * 34} 66 ${s * 28} 82" fill="none" stroke="${tone(c, -0.2)}" stroke-width="6" stroke-linecap="round" opacity=".7"/>`)}`,
    over: nose(125) + `<path d="M-62 126l-22 -5M-62 133l-23 1M62 126l22 -5M62 133l23 1" stroke="${INK}" stroke-opacity=".28" stroke-width="1.800" stroke-linecap="round"/>`,
    face: { x: 38, y: 107, r: 15.5, lid: "#f6dcb4", m: 134, blush: 66, blushY: 138, glow: "#c98a5a", brow: tone(c, -0.55), teeth: 2 }, paw: "#ffd9cf", glasses: true,
    snack: `<path d="M0 -17C13 -12 14 6 0 17C-14 6 -13 -12 0 -17Z" fill="#6b5a4c" stroke="#3b3029" stroke-width="2.200"/><path d="M0 -12V11M-5 -7Q-8 0 -4 8M5 -7Q8 0 4 8" stroke="#efe3cf" stroke-width="1.900" fill="none" stroke-linecap="round"/>` }),
  dragon: (c, id) => ({
    back: `<g class="tail"><path d="M50 222C120 234 140 184 120 150L137 137L110 121L97 147C106 178 90 196 50 192Z" fill="url(#${id}fur)" stroke="${edge(c)}" stroke-width="2.400" stroke-linejoin="round"/><path d="M84 224l4 -13 9 9M104 212l1 -13 11 6" fill="#ffe0a0" stroke="#b98a3d" stroke-width="2" stroke-linejoin="round"/></g>${two((s) => `<g class="wing" data-s="${s}" data-p="${s * 56} 168"><path d="M${s * 50} 178C${s * 104} 170 ${s * 136} 130 ${s * 134} 94C${s * 119} 104 ${s * 110} 104 ${s * 102} 98C${s * 96} 116 ${s * 84} 118 ${s * 70} 112Z" fill="${tone(c, -0.16)}" stroke="${tone(c, -0.5)}" stroke-width="2.400" stroke-linejoin="round"/><path d="M${s * 62} 166Q${s * 108} 146 ${s * 130} 102M${s * 62} 160Q${s * 88} 140 ${s * 100} 106" fill="none" stroke="${tone(c, -0.42)}" stroke-width="2.200" stroke-linecap="round"/></g>`)}`,
    ears: two((s) => `<path d="M${s * 34} 62Q${s * 57} 38 ${s * 49} 6Q${s * 79} 24 ${s * 72} 78Z" fill="url(#${id}horn)" stroke="#b98a3d" stroke-width="2.400" stroke-linejoin="round"/><path d="M${s * 53} 40Q${s * 60} 42 ${s * 69} 38M${s * 54} 26Q${s * 60} 28 ${s * 66} 25" fill="none" stroke="#b98a3d" stroke-width="2" stroke-linecap="round"/>` + ear(s, `<path d="M${s * 78} 98L${s * 110} 84L${s * 104} 104L${s * 115} 117L${s * 100} 120L${s * 104} 134L${s * 78} 126Z" fill="${tone(c, -0.12)}" stroke="${tone(c, -0.45)}" stroke-width="2.400" stroke-linejoin="round"/><path d="M${s * 84} 106L${s * 102} 97M${s * 84} 113L${s * 104} 115" stroke="${tone(c, -0.4)}" stroke-width="2" stroke-linecap="round"/>`, 80, 112)),
    body: belly("#ffedc4") + `<path d="M-34 192H34M-40 206H40M-42 220H42" stroke="#e6bf78" stroke-width="3" stroke-linecap="round"/>`,
    marks: `<path d="M-90 134C-60 118 -20 122 0 124C20 122 60 118 90 134V170H-90Z" fill="${tone(c, 0.42)}" opacity=".75"/>${two((s) => `<ellipse cx="${s * 66}" cy="84" rx="4.500" ry="3" fill="${tone(c, -0.16)}"/><ellipse cx="${s * 57}" cy="76" rx="3.400" ry="2.400" fill="${tone(c, -0.16)}"/>`)}`,
    over: `<path d="M-11 52Q-3 40 0 26Q3 40 11 52ZM-7 71Q-2 64 0 55Q2 64 7 71Z" fill="url(#${id}horn)" stroke="#b98a3d" stroke-width="2" stroke-linejoin="round"/><path d="M-7 125q1.500 2 3 0M4 125q1.500 2 3 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
    face: { x: 40, y: 106, r: 16, lid: tone(c, 0.05), m: 136, blush: 63, blushY: 132, glow: "#ffb63d", brow: tone(c, -0.6), teeth: 1 }, tips: "claws",
    snack: `<path d="M-14 16L6 -6" stroke="#8a5626" stroke-width="4" stroke-linecap="round"/><rect x="-10" y="-9" width="20" height="17" rx="6" transform="translate(6 -7)rotate(42)" fill="#fffaf2" stroke="#a78d70" stroke-width="2.200"/><path d="M0 -14Q7 -20 14 -13" fill="none" stroke="#d99a5b" stroke-width="4" stroke-linecap="round" opacity=".8"/>` }),
  ghost: (c, id) => ({
    head: GOWN, over: `<g transform="translate(48 50) rotate(18)"><path d="M0 -17L4.800 -5.300L17 -4.300L8 4.300L10.600 16L0 9.600L-10.600 16L-8 4.300L-17 -4.300L-4.800 -5.300Z" fill="#ffd76e" stroke="#b98a2a" stroke-width="2" stroke-linejoin="round"/><path d="M-3 -7l3 -5" stroke="#fff" stroke-width="2.400" stroke-linecap="round" opacity=".9"/></g>`,
    marks: `<path d="M-90 176C-40 200 40 200 90 176V240H-90Z" fill="#b9b2f0" opacity=".28"/>`,
    face: { x: 34, y: 110, r: 16, lid: tone(c, -0.06), m: 138, blush: 58, blushY: 137, blushC: "#b28dff", glow: "#8f8bff", brow: "#6a639c" }, tips: "nub", glasses: true,
    snack: `<path d="M-11 2L-8 16H8L11 2Z" fill="#8f7bd8" stroke="#51408f" stroke-width="2.200" stroke-linejoin="round"/><path d="M-4 4l1 10M4 4l-1 10" stroke="#51408f" stroke-width="1.500"/><path d="M-14 2C-18 -6 -9 -9 -9 -9C-8 -17 8 -17 9 -9C9 -9 18 -6 14 2Q7 6 0 3T-14 2Z" fill="#fff" stroke="#8d93a8" stroke-width="2.200" stroke-linejoin="round"/><circle cy="-16" r="3.800" fill="#ff5468" stroke="#a82840" stroke-width="1.800"/>` }),
};
const defs = (id: string, c: string, F: Face) => `<radialGradient id="${id}fur" cx=".4" cy=".16" r=".98"><stop stop-color="${tone(c, 0.34)}"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${tone(c, -0.17)}"/></radialGradient><radialGradient id="${id}gloss"><stop stop-color="#fff" stop-opacity=".62"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="${id}dusk" cx=".46" cy=".3" r=".72"><stop offset=".68" stop-color="${tone(c, -0.5)}" stop-opacity="0"/><stop offset="1" stop-color="${tone(c, -0.5)}" stop-opacity=".34"/></radialGradient><radialGradient id="${id}neck"><stop stop-color="${tone(c, -0.62)}" stop-opacity=".5"/><stop offset="1" stop-color="${tone(c, -0.62)}" stop-opacity="0"/></radialGradient><linearGradient id="${id}pink" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffc0cd"/><stop offset="1" stop-color="#ff8ba5"/></linearGradient><linearGradient id="${id}gill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff86a6"/><stop offset="1" stop-color="#e4547c"/></linearGradient><linearGradient id="${id}horn" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff3d2"/><stop offset="1" stop-color="#ffcf7a"/></linearGradient>${faceDefs(id, F)}`;
const foot = (a: Art, c: string, s: number) => { const f = a.foot ?? a.paw ?? c, bird = a.tips === "feather" || a.tips === "flipper"; return `<g transform="translate(${s * 34} 227)rotate(${s * 8})"><ellipse rx="21" ry="13" fill="${tone(f, 0.08)}" stroke="${edge(f)}" stroke-width="2.400"/>${bird ? `<path d="M-7 3v9M7 3v9" stroke="${edge(f)}" stroke-width="2.200" stroke-linecap="round"/>` : `<ellipse cy="3" rx="8" ry="5.400" fill="${PINK}"/><circle cx="-9.500" cy="-4" r="3" fill="${PINK}"/><circle cy="-6.500" r="3.200" fill="${PINK}"/><circle cx="9.500" cy="-4" r="3" fill="${PINK}"/>`}</g>`; };
/** The whole character without arms. Moving parts are groups that the skeleton turns. */
function figure(a: Art, c: string, id: string, signs = ["", "", "", "", ""]) {
  const H = a.head ?? ROUND, ghost = H === GOWN, coat = a.dark ? "#433c58" : c;
  return `<g class="all"><g class="body">${a.back ?? ""}${ghost ? "" : `<path d="${TORSO}" fill="${a.dark ? coat : `url(#${id}fur)`}" stroke="${a.dark ? "#1f1a2c" : edge(c)}" stroke-width="2.400" stroke-linejoin="round"/>${a.body ?? ""}<ellipse cy="164" rx="56" ry="15" fill="url(#${id}neck)"/>${a.neck ?? ""}${foot(a, c, -1)}${foot(a, c, 1)}`}${signs[0]}</g>${signs[3] ?? ""}
<g class="head">${a.ears ?? ""}<clipPath id="${id}hc"><path d="${H}"/></clipPath><path d="${H}" fill="url(#${id}fur)"/><g clip-path="url(#${id}hc)">${a.marks ?? ""}<path d="${H}" fill="url(#${id}dusk)"/><ellipse cx="-34" cy="66" rx="40" ry="19" transform="rotate(-26 -34 66)" fill="url(#${id}gloss)"/>${signs[1]}</g><path d="${H}" fill="none" stroke="${edge(c)}" stroke-width="2.400" stroke-linejoin="round"/><g class="face">${a.over ?? ""}${faceArt(id, a.face)}</g>${signs[2]}</g>${signs[4] ?? ""}</g>`;
}
let count = 0;
const make = (kind: string, color: string, id: string) => { const f = kind === "cat" || kind === "shiba" || kind === "fox", a = (ART[kind] ?? ART.owl)(color, id); return f ? { ...a, head: FLUFFY } : a; };
/** Just the character, for the picker. */
export const petFace = (kind: string, color?: string) => { const c = color || petInfo(kind).color, id = "f" + count++, a = make(kind, c, id); return `<svg viewBox="-128 -42 268 252"><defs>${defs(id, c, a.face)}</defs>${figure(a, c, id)}</svg>`; };

// ---- signs, props and small effects ----
export const PET_CSS = `.pet{position:relative}.pet>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}.pet text{font-family:"Rethink Sans Variable",system-ui,sans-serif;font-weight:700;text-anchor:middle}.pet .kb path{stroke-width:1.800;stroke-linejoin:round}
.pet .key{transition:transform .06s}.pet .key path{transition:fill .12s,stroke .12s}.pet .key.on{transform:translateY(2.600px)}.pet .key.on path{fill:#ffc814;stroke:#ffc814}.pet .key.on text{fill:#3a2200}
.pet .hit{animation:hit .13s ease-out}.pet .hit .halo{fill:#ff9d1a;stroke:#ff9d1a;stroke-linejoin:round}.pet .hit .cap{fill:#ffc814;stroke:#fff3b8;stroke-width:2.200;stroke-linejoin:round}.pet .hit text{fill:#3a2200}.pet .hit.off{opacity:0;transition:opacity .22s}@keyframes hit{from{opacity:.4}}.pet .mb{transition:fill .1s}.pet .mb.on{fill:var(--hot)}.pet .pad{transition:transform .06s}.pet .pad:has(.on){transform:translateY(1.500px)}
.pet .sg{opacity:0;visibility:hidden;transform:scale(.3);transform-box:fill-box;transform-origin:50% 60%;transition:opacity .2s,transform .34s cubic-bezier(.3,1.6,.6,1),visibility 0s .34s}.pet .sg.on{opacity:1;visibility:visible;transform:none;transition-delay:0s}
.pet .sg:not(.on) *{animation:none!important}.pet .vein path{animation:throb .5s ease-in-out infinite;transform-origin:62px 50px}.pet .sweat path{animation:sweat 1.900s ease-in infinite}.pet .snot circle{transform-box:fill-box;transform-origin:0 60%;animation:snot 4.760s ease-in-out infinite}.pet .gum circle{transform-box:fill-box;transform-origin:50% 0;animation:gum 3s ease-in infinite}.pet .spin{animation:spin 1.300s linear infinite}.pet .think>g{animation:float 3.400s ease-in-out infinite}.pet .rain path+path{animation:rain .8s linear infinite}
.pet .bubble{opacity:0;transition:opacity .14s,transform .18s;transform:translateY(6px)}.pet .bubble.on{opacity:1;transform:none}.pet .say{opacity:0;transform:translateY(8px) scale(.92);transform-origin:0 -6px;transition:opacity .2s,transform .25s cubic-bezier(.3,1.500,.6,1)}.pet .say.on{opacity:1;transform:none}
@keyframes throb{50%{transform:scale(1.180)}}@keyframes sweat{0%{opacity:0;transform:translateY(-6px)}20%{opacity:1}100%{opacity:0;transform:translateY(22px)}}@keyframes snot{0%,100%{transform:scale(.25)}50%{transform:scale(1)}}@keyframes gum{0%{transform:scale(.1);opacity:1}78%{transform:scale(1)}84%{transform:scale(1.060);opacity:1}88%,100%{transform:scale(1.350);opacity:0}}@keyframes spin{to{transform:rotate(-360deg)}}@keyframes float{50%{transform:translateY(-4px)}}@keyframes rain{to{transform:translateY(9px)}}
@media(prefers-reduced-motion:reduce){.pet .sg *{animation:none!important}}`;
const sg = (n: string, s: string) => `<g class="sg ${n}">${s}</g>`, dash = (d: string, c: string, w: number, o = "#20283f") => `<path d="${d}" fill="none" stroke="${o}" stroke-width="${w + 3.6}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** What a pet can wear or have around it: on the body, on the head under its outline, in front of the head. */
function signs(a: Art, desk: Desk, accent: string): string[] {
  const F = a.face, R = (F.R ?? F.r) * 1.34, bare = desk !== "gaming";
  const vein = "M52 40q8 6 4 14M72 40q-8 6 -4 14M50 62q7 -8 14 -3M75 62q-7 -8 -13 -3";
  const string = Array.from({ length: 15 }, (_, i) => { const u = i / 14, x = -58 + 116 * u, y = 158 + 46 * Math.sin(Math.PI * u); return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})rotate(${i * 37})"><circle r="${i === 7 ? 9.5 : 7.4}" fill="${i % 2 ? "#ffb52e" : "#f27a1a"}" stroke="#a8480f" stroke-width="1.400"/><path d="M-4 0H4M0 -4V4M-3 -3L3 3M-3 3L3 -3" stroke="${i % 2 ? "#f08a1c" : "#ffc24d"}" stroke-width="1.500" stroke-linecap="round"/></g>`; }).join("");
  return [sg("garland", string), a.neck ? "" : sg("scarf", `<path d="M-55 156Q0 190 55 156L54 174Q0 204 -54 174Z" fill="#5f9df0" stroke="#2c5a9c" stroke-width="2" stroke-linejoin="round"/><path d="M20 185l24 -7 5 34 -22 4Z" fill="#5f9df0" stroke="#2c5a9c" stroke-width="2" stroke-linejoin="round"/><path d="M24 204l22 -4M-38 173l3 12M-18 181l2 12M4 183v12" stroke="#fff" stroke-width="3.400" stroke-linecap="round" opacity=".9"/>`),
    a.glasses ? "" : sg("band", `<path d="M-100 92Q0 48 100 92V75Q0 31 -100 75Z" fill="#f25268" stroke="#9c2438" stroke-width="2"/><path d="M-100 84Q0 40 100 84" fill="none" stroke="#fff" stroke-width="3" opacity=".9"/><circle cy="62" r="7.500" fill="#fff"/><circle cy="62" r="4" fill="#f25268"/>`),
    (a.glasses ? sg("specs", `<path d="M${-F.x + R - 1} ${F.y - 2}Q0 ${F.y - 9} ${F.x - R + 1} ${F.y - 2}" fill="none" stroke="#33294d" stroke-width="5.400"/><path d="M${-F.x + R - 1} ${F.y - 2}Q0 ${F.y - 9} ${F.x - R + 1} ${F.y - 2}" fill="none" stroke="${accent}" stroke-width="2.600"/>${two((s) => `<circle cx="${s * F.x}" cy="${F.y}" r="${R}" fill="#eaf6ff" fill-opacity=".14" stroke="#33294d" stroke-width="5.400"/><circle cx="${s * F.x}" cy="${F.y}" r="${R}" fill="none" stroke="${accent}" stroke-width="2.600"/><path d="M${s * F.x - R * 0.62} ${F.y - R * 0.42}L${s * F.x - R * 0.3} ${F.y - R * 0.74}" stroke="#fff" stroke-width="3.400" stroke-linecap="round" opacity=".9"/>`)}`) : sg("band knot", `<path d="M82 72Q104 60 112 72Q104 80 84 80ZM82 80Q104 86 104 100Q92 100 80 84Z" fill="#f25268" stroke="#9c2438" stroke-width="2" stroke-linejoin="round"/><circle cx="83" cy="78" r="5.500" fill="#ff7486" stroke="#9c2438" stroke-width="2"/>`))
    + (bare ? sg("cap", `<path d="M-48 56C-44 18 -10 -6 24 -6C56 -6 80 14 88 44Q80 50 74 47C66 30 54 26 48 40L50 58Q0 30 -48 56Z" fill="#7d8ff5" stroke="#3b478f" stroke-width="2.400" stroke-linejoin="round"/>${[[-20, 24, 5], [10, 12, 4], [36, 12, 5], [62, 22, 3.6], [22, 30, 3.6]].map(([x, y, r]) => `<path d="${star(r)}" transform="translate(${x} ${y})" fill="#ffe9a0"/>`).join("")}<path d="M-50 58Q0 30 52 58" fill="none" stroke="#3b478f" stroke-width="17" stroke-linecap="round"/><path d="M-50 58Q0 30 52 58" fill="none" stroke="#fffaf2" stroke-width="13" stroke-linecap="round"/><circle cx="82" cy="52" r="10" fill="#fffaf2" stroke="#3b478f" stroke-width="2.200"/>`)
      + sg("party", `<g transform="rotate(7 0 48)"><path d="M-25 50Q0 60 25 50L3 -4H-3Z" fill="#ffd45e" stroke="#a8641c" stroke-width="2.400" stroke-linejoin="round"/><path d="M-19 36Q2 46 18 32L14 22Q0 32 -14 24ZM-9 11Q2 17 9 9L6 1Q0 6 -6 2Z" fill="#ff6f91"/><circle cy="-6" r="8" fill="#6fd0ff" stroke="#2f7ba3" stroke-width="2"/></g>`) : "")
    + sg("vein", `<path d="${vein}" fill="none" stroke="#fff" stroke-width="8.500" stroke-linecap="round"/><path d="${vein}" fill="none" stroke="#e8364f" stroke-width="4.600" stroke-linecap="round"/>`) + sg("sweat", `<path d="M74 70C65 84 65 93 74 94S84 84 74 70Z" fill="#8fd0ff" stroke="#fff" stroke-width="2"/>`)
    + sg("snot", `<circle cx="15" cy="${F.m - 6}" r="10" fill="#cfe9ff" fill-opacity=".75" stroke="#fff" stroke-width="1.600"/>`) + sg("gum", `<circle cy="${F.m + 17}" r="16" fill="#ff9fc8" fill-opacity=".92" stroke="#d65c92" stroke-width="2"/>`)];
}
/** In front of everything, not tied to the head. */
const around = (a: Art) => sg("think", `<g><circle cx="58" cy="16" r="4" fill="#fff" stroke="#8d9bc0" stroke-width="1.800"/><circle cx="68" cy="0" r="6.500" fill="#fff" stroke="#8d9bc0" stroke-width="1.800"/><path d="M66 -22C54 -26 54 -44 68 -46C70 -62 92 -66 100 -56C112 -64 130 -54 126 -42C136 -36 132 -20 120 -20C114 -10 100 -12 96 -17C88 -9 70 -10 66 -22Z" fill="#fff" stroke="#8d9bc0" stroke-width="2" stroke-linejoin="round"/><g transform="translate(95 -36)scale(1.05)">${a.snack}</g></g>`)
  + sg("rain", `<path transform="translate(90 6)scale(.8)" d="M-34 -14C-48 -16 -46 -36 -30 -34C-28 -50 -2 -54 6 -42C20 -50 36 -38 30 -28C44 -26 42 -12 30 -13Z" fill="#aab6d3" stroke="#5f6d92" stroke-width="2.200" stroke-linejoin="round"/><path d="M69 2l-2 5M82 5l-2 5M95 2l-2 5M108 5l-2 5" stroke="#8fd0ff" stroke-width="3.400" stroke-linecap="round"/>`) + sg("orbit", `<g>${[0, 1, 2].map(() => `<path d="${star(13)}" fill="#ffe27a" stroke="#c98a1c" stroke-width="1.800" stroke-linejoin="round"/>`).join("")}</g>`);
/** The band runs over the top of the head and the cups sit beside it, so no headphones cover the face. */
const band = (a: Art) => (a.face.y < 90 ? "M-100 106C-102 42 -66 24 0 24S102 42 100 106" : "M-100 106C-99 60 -56 36 0 36S99 60 100 106"); // higher for eyes on top of the head
const phones = (c: string, B: string) => `<path d="${B}" transform="translate(0 2.500)" fill="none" stroke="#20283f" stroke-width="12" stroke-linecap="round"/><path d="${B}" fill="none" stroke="#f4f6ff" stroke-width="7.500" stroke-linecap="round"/>${two((s) => `<rect x="${s * 100 - 13}" y="86" width="26" height="48" rx="12" fill="#f4f6ff" stroke="#20283f" stroke-width="2.400"/><rect x="${s * 103 - 5}" y="95" width="10" height="30" rx="5" fill="${c}"/>`)}`;
/** A small desk microphone, drawn for our right side; its head is at 0, 0 and its arm comes up from under the board. */
const boomArt = (c: string, foot: boolean) => `${foot ? `<ellipse cx="34" cy="86" rx="17" ry="6" fill="#20283f"/>` : ""}<path class="neck" fill="none" stroke="#20283f" stroke-width="7" stroke-linecap="round"/><path class="neck" fill="none" stroke="#8d9bc0" stroke-width="3" stroke-linecap="round"/><g transform="rotate(-52)"><rect x="-10.500" y="-17" width="21" height="35" rx="10.500" fill="#f4f6ff" stroke="#20283f" stroke-width="2.400"/><path d="M-9.500 -7A9.500 9.500 0 0 1 9.500 -7V0H-9.500Z" fill="#59617a"/><path d="M-8 -9H8M-9 -4H9M-4 -15V0M4 -15V0" stroke="#aeb7ca" stroke-width="1.200"/><rect x="-10" y="0" width="20" height="4" fill="${c}"/><circle class="live" cy="10" r="2.600" fill="#ff5268"/></g>`;
const show = (e: Element | null | undefined, on: boolean) => put(e, "display", on ? "inline" : "none");
type Gear = "cans" | "mic"; const GEAR: Gear[] = ["cans", "mic"], SPAN: Record<Gear, number> = { cans: 1.3, mic: 1 };
const HEART = ["0110110", "1121111", "1211111", "1111111", "0111110", "0011100", "0001000"], CONFETTI = ["#ff5d7d", "#ffc23d", "#58d68d", "#5fb7ff", "#b98cff", "#ff9f6b"], NOTE = ["M-3 8V-9L9 -12V5", "M-1 8V-10Q8 -8 8 0"];
const rnd = (a: number, b: number) => a + Math.random() * (b - a), any = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)], wave = (t: number) => Math.sin(t * Math.PI * 2), ramp = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Picture area for a setup, in drawing units: x, y, width, height. The window takes the same shape (pet_box in config.rs). */
export const petBox = (c: Pick<PetCfg, "desk" | "mouse" | "face" | "showName" | "feelings">): [number, number, number, number] => {
  const none = c.desk === "none", lap = c.desk === "laptop", m = c.mouse && !lap, top = c.feelings ? -92 : -44, foot = none ? (m ? 262 : 242) : lap ? 297 : 280, wide = none ? 140 : lap ? 150 : 138, far = none ? 166 : 236;
  const l = m && c.face ? -far : -wide, r = m && !c.face ? far : wide; return [l, top, r - l, foot - top + (c.showName ? 28 : 0)];
};
const LEFT = [81, 87, 69, 82, 84, 65, 83, 68, 70, 71, 90, 88, 67, 86], RIGHT = [89, 85, 73, 79, 80, 72, 74, 75, 76, 78, 77, 66];
const SHOULDER = [54, 175];

/** What changes while a feeling lasts, on top of its still pose. t is in seconds. */
const LIVE: Partial<Record<Mood, (t: number) => Partial<Pose> & { eyes?: Eyes }>> = {
  love: (t) => ({ sc: 1 + 0.1 * Math.abs(wave(t * 0.9)) }), scold: (t) => ({ mh: 2 + 9 * Math.abs(wave(t * 1.9)) }), tickle: (t) => ({ mh: 11 + 7 * Math.abs(wave(t * 1.8)) }), excited: (t) => ({ sc: 1 + 0.08 * wave(t * 1.6) }),
  sing: (t) => ({ mh: 9 + 9 * Math.abs(wave(t * 0.62)) * (0.6 + 0.4 * wave(t * 0.21)), mw: 6.5 + 2.5 * wave(t * 0.37) }), eat: (t) => { const c = 0.5 + 0.5 * wave(t * 2.1); return { mh: 1 + 6 * c, mw: 7 + 3 * c }; },
  shy: (t) => { const peek = t % 2.2 > 1.5; return peek ? { lx: 0, ly: 0, u: 0.42 } : {}; }, bored: (t) => ({ lx: 7 * Math.tanh(3 * wave(t * 0.22)), hr: 9 + 5 * Math.tanh(3 * wave(t * 0.22)), ...(t % 3 < 2.6 ? { mw: 4, mc: 0, mn: 0, b1: 0, b2: 0, mh: 3 } : {}) }),
  yawn: (t) => { const k = ramp(0.1, 0.9, t) * (1 - ramp(2.3, 2.9, t)); return { mh: 2 + 27 * k, mw: 5 + 7 * k, mn: -2 - 9 * k, b1: -8 * k, hy: 4 - 13 * k, sq: 0.03 - 0.09 * k }; },
  stretch: (t) => ({ sq: -0.09 * ramp(0, 0.5, t) * (1 - ramp(2.1, 2.7, t)), ...(t > 2.1 ? { eyes: "" as Eyes, u: 0.2, l: 0 } : {}) }),
  hiccup: (t) => (t % 1.3 < 0.2 ? { mh: 11, mw: 6, mn: -5, b1: -5, hy: -9, sq: -0.05, sc: 1.16, el: 12, er: 12 } : {}), sleepy: (t) => { const k = ramp(0, 2.8, t % 3.6), up = t % 3.6 > 3; return up ? { u: 0.3, hy: 1, hr: 0 } : { u: 0.5 + 0.48 * k, hy: 3 + 13 * k, hr: 2 + 9 * k }; },
  // The drop: one wide-eyed moment, then it goes off.
  hype: (t) => (t < 0.7 ? { eyes: "" as Eyes, u: 0, sc: 1.24, ...{ mw: 8, mc: 0, mn: -7, b1: -6, b2: 0, mh: 17 }, ja: 0, hy: -10, sq: -0.06 } : { sc: 1 + 0.08 * wave(t * 2) }), romance: (t) => (t % 7 > 5.6 ? { u: 1, k: 1 } : {}),
  proud: (t) => (t > 3.3 ? { u: 0.06, l: 0, d: 1 } : {}), cross: (t) => ({ hx: 1.4 * wave(t * 1.4) }), tired: (t) => ({ u: 0.46 + 0.16 * Math.max(0, wave(t * 0.23)) }), dizzy: (t) => ({ hx: 9 * Math.cos(t * 3.9), le: 3 * wave(t * 0.62 + 0.2) }),
};
/** Where the paws go: s is -1 for our left, t seconds. Nothing means the desk. */
const HANDS: Partial<Record<Mood, (s: number, t: number, m: number) => [number, number] | null>> = {
  love: (s, t) => [s * 58, 146 + 2 * wave(t * 1.4)], shy: (s, t) => [s * (t % 2.2 > 1.5 ? 46 : 31), 152], tickle: (s, t) => [s * (22 + 4 * wave(t * 3.6)), 184 + 3 * wave(t * 3.6 + s * 0.2)], excited: (s, t) => [s * (92 + 5 * wave(t * 2.2)), 84 + 16 * wave(t * 2.2 + (s + 1) / 4)], cheer: (s, t) => [s * (96 + 8 * wave(t * 1.8)), 74 + 6 * wave(t * 3.6)],
  // Music counts in beats: one paw throws the horns, the other pumps along.
  rage: (s, t) => { const k = 0.5 + 0.5 * Math.cos(t * 6.2832); return s > 0 ? [98 + 3 * wave(t * 0.5), 66 + 24 * k] : [-94, 104 + 26 * k]; }, blue: (s) => (s > 0 ? [62, 158] : null), scold: (s, t) => (s > 0 ? [88 + 9 * wave(t * 2.2), 104 + 3 * wave(t * 4.4)] : [-62, 196]), chat: (s, t) => { const k = Math.max(0, wave(t * 0.62) + 0.35 * wave(t * 1.45)); return s > 0 ? [66 + 20 * k, 192 - 42 * k] : null; },
  festive: (s, t) => [s * (112 + 6 * wave(t / 2 + (s + 1) / 4)), 92 - 30 * wave(t + (s + 1) / 4)], romance: (s, t) => [s * 17, 170 + 2 * wave(t * 0.5)], devotion: (s, t) => [s * 9, 172 + 1.5 * wave(t * 0.25)], hype: (s, t) => { const k = Math.abs(Math.sin(t * Math.PI)); return [s * (92 + 6 * k), 98 - 44 * k]; },
  proud: (s) => [s * 62, 196], dance: (s, t) => [s * (108 + 5 * wave(t)), 132 - 34 * wave(t + (s + 1) / 4)], sing: (s, t) => s > 0 ? [92 + 4 * wave(t * 0.5), 128 + 10 * wave(t * 0.5)] : [-14, 184], eat: (s, _, m) => [s * 28, m + 27], wow: (s) => [s * 46, 158], startled: (s) => [s * 84, 124],
  cross: (s, t) => [s * 46, 200 - 18 * Math.max(0, wave(t * 1.5 + (s + 1) / 4))], bored: (s) => (s > 0 ? [58, 156] : null), yawn: (s, _, m) => (s > 0 ? [27, m + 17] : null), stretch: (s, t) => [s * (92 + 3 * wave(t * 0.8)), 40 + 90 * (1 - ramp(0, 0.6, t)) + 90 * ramp(2.1, 2.7, t)],
  dizzy: (s, t) => [s * (80 + 5 * wave(t * 0.62)), 150 + 9 * wave(t * 0.62 + s * 0.2)], hiccup: (s, _, m) => (s > 0 ? [18, m + 26] : null), cold: (s, t) => [s * 13 + 1.5 * wave(t * 5), 182], fly: (s, t) => [s * (100 + 4 * wave(t * 2)), 88 + 6 * wave(t * 2.6)],
};
/** Small things a calm pet does by itself: seconds, extra pose, paws, and an effect at the start. */
interface Habit { s: number; pose: (t: number) => Partial<Pose>; paws?: (s: number, t: number, m: number) => [number, number] | null; fx?: (v: PetView) => void }
const flap = (s: number, n = 3): Habit => ({ s, pose: (t) => ({ fr: n, fl: 26, hy: -3, sq: -0.02, ja: 3, jr: n, ...(t > s - 0.3 ? { fl: 6 } : {}) }), paws: (k, t) => [k * 88, 158 - 26 * wave(t * n)] });
const HABITS: Record<string, Habit[]> = {
  owl: [flap(1.5), { s: 2.4, pose: (t) => ({ hr: 26 * Math.sin(Math.min(1, t / 0.4) * 1.57) * (t < 1.9 ? 1 : -0.4), lx: 4 }) }],
  cat: [{ s: 3.4, pose: (t) => ({ hr: 9, hx: 5, hy: 6, u: 0.55, k: -1, l: 0.5, to: t < 3 ? 0.55 + 0.45 * wave(t * 1.7) : 0, mh: 3 }), paws: (s, t, m) => (s > 0 ? [22 + 3 * wave(t * 1.7), m + 19 - 5 * wave(t * 1.7)] : null) }, { s: 1.6, pose: () => ({ tr: 1.6, tw: 22, er: 12, lx: 5 }) }],
  shiba: [{ s: 3, pose: () => ({ to: 1, ...grinny, tr: 2.6, tw: 20, br: 2.2, ba: 2, el: 6, er: 6 }) }, { s: 2, pose: () => ({ hr: -14, hx: -4, er: 12, sc: 1.05 }) }],
  bunny: [{ s: 1.8, pose: (t) => ({ hy: 1.6 * wave(t * 5), mw: 8 + 1.6 * wave(t * 5), er: 16 * wave(t * 1.1) }) }, { s: 2, pose: (t) => ({ el: -18 * Math.sin(t * 1.57), er: 14 * Math.sin(t * 1.57) }) }],
  panda: [{ s: 2.6, pose: (t) => ({ sr: 0.5, sa: 6, nr: 0.5, na: 5, u: 0.4 + 0.1 * wave(t) }) }, { s: 1.6, pose: (t) => ({ el: 12 * wave(t * 2.4), er: 12 * wave(t * 2.4 + 0.5) }) }],
  fox: [{ s: 1.8, pose: () => ({ tr: 1.5, tw: 24, u: 0.36, l: 0.2, hr: 6 }) }, { s: 1.4, pose: (t) => ({ sr: 3.4, sa: 2.6, hy: 8, sq: 0.05, el: 8, er: 8, sc: 1.05 + 0.02 * wave(t) }) }],
  penguin: [flap(1.8, 2.4), { s: 2.2, pose: () => ({ sr: 1.4, sa: 5, nr: 1.4, na: 3 }) }],
  frog: [{ s: 1.8, pose: (t) => ({ sq: 0.05 * Math.abs(wave(t * 0.85)), hy: -5 * Math.abs(wave(t * 0.85)), mw: 13, bl: 1.3 }), fx: (v) => v.word("ribbit", 66, 96) }, { s: 0.7, pose: (t) => ({ to: t < 0.45 ? 2.4 : 0, mh: 5 }) }],
  axolotl: [{ s: 2, pose: () => ({ fr: 2.6, fl: 15, mw: 13, mc: 5 }), fx: (v) => { for (let i = 0; i < 4; i++) v.blow(rnd(-20, 20), 120, i * 220); } }, { s: 1.4, pose: () => ({ hr: 10, u: 0.5, l: 1, k: -1 }) }],
  hamster: [{ s: 2.8, pose: (t) => ({ mw: 8 + 3 * wave(t * 4), mh: 2 + 2 * wave(t * 4), bl: 1.6, sq: 0.03, hy: 3 }), paws: (s, _, m) => [s * 16, m + 26] }, { s: 1.4, pose: () => ({ el: 10, er: 10, hy: -6, sq: -0.04, sc: 1.08 }) }],
  dragon: [flap(1.4, 3.4), { s: 1.6, pose: (t) => (t < 0.6 ? { bl: 1.4, hy: -4, sq: -0.03 } : { mw: 5, mn: -3, b1: -4, b2: 0, mh: 8, hy: 3 }), fx: (v) => { setTimeout(() => v.flame(), 620); } }],
  ghost: [{ s: 2.6, pose: (t) => ({ hy: -14 * Math.sin(t * 1.2), sr: 0.7, sa: 5 }) }, { s: 2, pose: (t) => ({ u: t < 1.3 ? 1 : 0, sc: 1.1, mh: t < 1.3 ? 0 : 12 }), paws: (s, t) => (t < 1.3 ? [s * 33, 112] : [s * 78, 132]), fx: (v) => { setTimeout(() => v.word("boo!", 70, 70), 1350); } }],
};
const grinny = { mw: 11, mh: 8, mc: 3, mn: 1, b1: 3.5, b2: 1 };
/** Effects that keep coming while a feeling lasts: every so many ms. */
const STREAM: Partial<Record<Mood, [number, (v: PetView, n: number) => void]>> = {
  love: [230, (v) => v.heart()], tickle: [380, (v, n) => v.word(n % 2 ? "ha" : "hi", n % 2 ? rnd(62, 92) : rnd(-92, -62), rnd(40, 90))], shy: [900, (v, n) => v.steam(n % 2 ? 66 : -66, 40)], excited: [150, (v) => v.confetti(2)], cheer: [260, (v) => v.confetti(3)], proud: [380, (v) => v.twinkle(rnd(-98, 98), rnd(26, 150))],
  rage: [340, (v, n) => (n % 3 ? v.note(n) : v.bolt(n % 2 ? 1 : -1))], chill: [1100, (v, n) => v.note(n)], blue: [1700, (v, n) => (n % 3 === 2 ? v.heart(0.7, "#7f9be8") : v.note(n, n % 2 ? 1 : -1, "#7f9be8"))], chat: [620, (v, n) => { if (v.talking) v.sound(n); }],
  festive: [210, (v, n) => (n % 5 ? v.petal() : v.note(n, n % 2 ? 1 : -1, "#f08a1c"))], romance: [900, (v, n) => (n % 3 ? v.heart(0.75) : v.note(n, n % 2 ? 1 : -1, "#ff7fa0"))], devotion: [760, (v) => v.twinkle(rnd(-104, 104), rnd(16, 120), 0.8)], hype: [170, (v, n) => (n % 4 ? v.confetti(2) : v.bolt(n % 8 ? 1 : -1))],
  dance: [520, (v, n) => v.note(n)], sing: [430, (v, n) => v.note(n, 1)], eat: [300, (v) => v.crumb()], cross: [560, (v, n) => v.steam(n % 2 ? 84 : -84, 42)], tired: [2300, (v) => v.steam(24, 146, 0.8)], sad: [900, (v, n) => v.tear(n)], sleepy: [2000, (v) => v.zed(0.8)], sleep: [1000, (v, n) => v.zed(0.7 + (n % 3) * 0.24)], dream: [2600, (v) => v.heart(0.7)],
  cold: [260, (v) => v.flake()], focus: [1500, (v) => v.twinkle(rnd(-70, 70), rnd(30, 60), 0.7)], stretch: [500, (v, n) => v.twinkle(n % 2 ? 98 : -98, rnd(20, 50), 0.8)], hiccup: [1300, (v) => v.word("hic!", 58, 84)], fly: [90, (v) => v.speed()], yawn: [1100, (v, n) => { if (n) v.tear(1); }],
};
const SIGNS: Partial<Record<Mood, string>> = { cross: "vein", tired: "sweat", bored: "gum", sleep: "snot cap", dream: "cap think", sleepy: "cap", festive: "garland", focus: "band specs", cheer: "party", excited: "party", cold: "scarf", sad: "rain", dizzy: "orbit", rage: "mane", scold: "vein cap" };

/** The feelings that move to the beat: their own tempo without a song, and above which they take every second beat. */
const MUSIC: Partial<Record<Mood, { bpm: number; max: number }>> = { rage: { bpm: 150, max: 999 }, dance: { bpm: 120, max: 999 }, sing: { bpm: 104, max: 999 }, chill: { bpm: 84, max: 108 }, blue: { bpm: 68, max: 100 }, festive: { bpm: 112, max: 150 }, romance: { bpm: 76, max: 104 }, devotion: { bpm: 66, max: 92 }, hype: { bpm: 128, max: 999 } };

/** Feelings you can have with heavy eyes. */
const WOOZY = new Set<Mood>(["calm", "focus", "chat", "tired", "bored", "curious", "chill", "sad", "sleepy"]);

export class PetView {
  private sig = ""; private cfg!: PetCfg; private art!: Art; private id = "p" + count++; private box: [number, number, number, number] = [0, 0, 1, 1]; private still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  private rig!: FaceRig; private el: Record<string, Element | null> = {}; private many: Record<string, { e: Element; s: number; p: string; i: number }[]> = {}; private limbs: Element[][] = [];
  private arms = [[0, 0], [0, 0]]; private aim = [[0, 0], [0, 0]]; private keyed = [0, 0]; private down = new Set<number>(); private m = [0, 0]; private moused = 0; private pads = [0, 0];
  private now: Pose = look("calm"); private vel = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<PoseKey, number>; private ph = { b: 0, s: 0, j: 0, n: 0, t: 0, f: 0 }; private t0 = 0; private last = 0; private raf = 0; private frame = 0; private kick = 0; private kv = 0;
  private eyes: Eyes = ""; private swap = 0; private blink = -1; private nextBlink = 0; private gaze = [0, 0]; private gazeTo = [0, 0]; private gazed = 0; private twitch = [0, 0]; private nextTwitch = 0; private habit: (Habit & { t: number }) | null = null; private nextHabit = 0; private lean = 0;
  private flow = 0; private flowed = 0; private shown = ""; private timers = new Set<number>(); private bub = 0; private sayT = 0; private tickT: number; private hue = 0; private pulse = 0; private tune = false; private at = [0, 0];
  // Music: beats counted since it started, the tempo, how hard it hits, the singing, and the microphone.
  private woozy = 0; private bt = 0; private bpm = 0; private force = 0.6; private lv = 0; private mic = 0; private heardMic = 0; private mv = { hx: 0, hy: 0, hr: 0, le: 0, sq: 0, ear: 0 }; private vibe = 0; private mane: Mane | null = null; private lit = new Map<number, { e: Element; t: number }>();
  readonly mind: Mind;
  constructor(private host: HTMLElement) {
    host.classList.add("pet"); if (!document.getElementById("pet-css")) { const s = document.createElement("style"); s.id = "pet-css"; s.textContent = PET_CSS; document.head.append(s); }
    this.mind = new Mind((m) => this.feel(m), (s, ms) => this.say(s, ms), () => this.heart());
    this.tickT = window.setInterval(() => { if (this.cfg) this.mind.tick(); }, 250); const f = (t: number) => { this.raf = requestAnimationFrame(f); if (this.cfg) this.step(t); }; this.raf = requestAnimationFrame(f);
  }
  destroy() { clearInterval(this.tickT); cancelAnimationFrame(this.raf); this.timers.forEach(clearTimeout); }
  get mood() { return this.mind.mood; }
  set(c: PetCfg) {
    const sig = JSON.stringify(c); if (sig === this.sig) return; const old = this.cfg; this.sig = sig; this.cfg = c; this.mind.cfg = c;
    const drawn = (x: PetCfg) => JSON.stringify([x.kind, x.color, x.name, x.showName, x.desk, x.mouse, x.face, x.accent, x.feelings, x.hair]); if (old && drawn(old) === drawn(c)) return;
    const id = this.id, color = c.color || petInfo(c.kind).color, a = (this.art = make(c.kind, color, id)), accent = c.accent || "#ff9f6b", k: Look = { desk: c.desk, mouse: c.mouse && c.desk !== "laptop", face: this.facing, accent, id }, box = (this.box = petBox(c)), low = box[1] + box[3] - 22, view = `viewBox="${box.join(" ")}"`;
    this.host.style.setProperty("--hot", c.desk === "gaming" ? "#fff" : "#ffc46b");
    const cans = c.desk === "gaming" ? `<g class="cans"><g class="flip"><path fill="none" stroke="#12141f" stroke-width="4.600" stroke-linecap="round"/><ellipse rx="8" ry="5.500" fill="#262b41" stroke="#12141f" stroke-width="2"/></g><path d="${band(a)}" transform="translate(0 2.500)" fill="none" stroke="#12141f" stroke-width="13" stroke-linecap="round"/><path d="${band(a)}" fill="none" stroke="#343a56" stroke-width="9" stroke-linecap="round"/>${two((s) => `<rect x="${s * 101 - 14}" y="85" width="28" height="50" rx="13" fill="#262b41" stroke="#12141f" stroke-width="2.400"/><rect x="${s * 103 - 5}" y="95" width="10" height="30" rx="5" fill="url(#${id}rgb)"/>`)}</g>` : "";
    const S = signs(a, c.desk, accent), lit = (y: number, w: number, h: number) => (c.desk === "laptop" ? `<ellipse cy="${y}" rx="${w}" ry="${h}" fill="url(#${id}scr)"/>` : ""), fig = figure(a, color, id, [S[0] + lit(196, 62, 34), S[1] + lit(172, 82, 30), (cans || `<g class="worn" display="none">${phones(accent, band(a))}</g>`) + S[2], sg("mane", maneArt(false, accent)), sg("mane", maneArt(true, accent))]);
    const dark = c.desk === "gaming";
    // Three layers, so a breath doesn't make the browser redraw the whole keyboard.
    this.host.innerHTML = `<svg ${view}><defs>${defs(id, color, a.face)}${deskDefs(id)}${this.sleeve(0, a, color)}${this.sleeve(1, a, color)}</defs>${fig}</svg><svg ${view}>${drawDesk(k)}</svg><svg ${view}>${drawMouse(k)}<g class="sg prop"><g></g></g><g class="hold"><g class="arms">${this.arm(0, a, color)}${this.arm(1, a, color)}</g></g><g class="lid">${drawLid(k)}</g><g class="fx"></g>${around(a)}<g class="bubble"><rect rx="11" height="22" fill="#fff" stroke="#20283f" stroke-opacity=".2"/><text font-size="13" fill="#39415f"></text></g><g class="spot"><g class="say"><path class="tip" d="M-9 -17L0 -2L9 -17Z" fill="#fff"/><rect rx="14" fill="#fff"/><text font-size="15" fill="${INK}"></text></g></g>${c.showName ? `<g class="tag"><rect rx="11" height="22" fill="#20283f"/><text font-size="13" fill="#fff"></text></g>` : ""}</svg>`;
    const q = (s: string) => this.host.querySelector(s), list = (s: string) => [...this.host.querySelectorAll<SVGGElement>(s)].map((e) => ({ e, s: +(e.dataset.s ?? 0), p: e.dataset.p ?? "", i: +(e.dataset.i ?? 0) }));
    this.el = Object.fromEntries(["all", "body", "head", "face", "tail", "mouse", "fx", "prop", "orbit", "under", "gear", "board", "boom", "hold", "arms", "lid", "worn", "flip"].map((n) => [n, q("." + n)])); this.many = { ear: list(".ear"), wing: list(".wing"), gill: list(".gill") }; this.limbs = [0, 1].map((i) => [...this.host.querySelectorAll(`.l${i} .arm, .l${i} .paw, #${id}al${i}, #${id}af${i}`)]);
    this.el.prop!.firstElementChild!.innerHTML = `<g class="snack">${a.snack}</g>`; this.rig = new FaceRig(q(".face")!, a.face); if (c.showName) this.label(q(".tag")!, c.name || petInfo(c.kind).name, 0, low);
    this.arms = [this.home(0), this.home(1)].map((p) => [...p]); this.aim = this.arms.map((p) => [...p]); this.shown = ""; this.last = 0; this.lit.clear(); this.mane = new Mane(q(".all")!); this.el.gear!.innerHTML = phones(accent, band(a)); this.el.boom!.innerHTML = dark ? "" : boomArt(accent, c.desk === "none"); this.swing = -1; this.fetch = null; this.up = 0; this.boom = +(!dark && this.held); this.rest(); if (dark) this.slide(); this.feel(this.mind.mood, true);
  }
  // ---- arms: they melt into the shoulder, so there is no seam ----
  private sleeve(i: number, a: Art, c: string) { const f = a.arm ?? c, p = a.paw ?? f, g = (n: string, u: string, v: string) => `<linearGradient id="${this.id}${n}${i}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${u}" stop-opacity="0"/><stop stop-color="${u}"/><stop offset=".62" stop-color="${u}"/><stop offset=".78" stop-color="${v}"/></linearGradient>`; return g("al", edge(f), edge(p)) + g("af", tone(f, 0.03), tone(p, 0.12)); }
  private arm(i: number, a: Art, c: string) {
    const f = a.paw ?? a.arm ?? c, e = edge(f), fill = tone(f, 0.12), id = this.id, t = a.tips ?? "toes", pads = [[-9.5, 9], [0, 12.5], [9.5, 9]], ell = t === "flipper" || t === "feather" ? `<ellipse rx="15" ry="17"/>` : t === "nub" ? `<ellipse rx="14.500" ry="14"/>` : `<ellipse rx="17" ry="14.500"/>`;
    const extra = t === "pads" ? pads.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.600"/>`).join("") : t === "feather" ? `<ellipse cx="-8" cy="11" rx="6.500" ry="8"/><ellipse cy="14" rx="6.500" ry="8"/><ellipse cx="8" cy="11" rx="6.500" ry="8"/>` : "";
    const line = `fill="none" stroke="${e}" stroke-width="2.100" stroke-linecap="round"`, marks = t === "toes" ? `<path class="toes" d="M-5.500 5.500v6.500M5.500 5.500v6.500" ${line}/>` : t === "feather" ? `<path class="toes" d="M-4 11v6M4 11v6" ${line}/>` : t === "claws" ? `<g class="toes">${[-9, 0, 9].map((x) => `<path d="M${x - 3} ${x ? 9 : 12}h6l-3 7Z" fill="#fff6dd" stroke="#b98a3d" stroke-width="1.500" stroke-linejoin="round"/>`).join("")}</g>` : "";
    const palm = t === "toes" || t === "claws" || t === "pads" ? `<g class="palm" opacity="0"><path d="M0 -6.500C6 -6.500 9.500 -2 8 2.500C6 5.500 3 3.500 0 3.500S-6 5.500 -8 2.500C-9.500 -2 -6 -6.500 0 -6.500Z" fill="${PINK}"/><circle cx="-9" cy="7" r="2.900" fill="${PINK}"/><circle cy="9.500" r="3.100" fill="${PINK}"/><circle cx="9" cy="7" r="2.900" fill="${PINK}"/></g>` : "";
    return `<g class="limb l${i}"><path class="arm" fill="none" stroke="url(#${id}al${i})" stroke-width="29" stroke-linecap="round"/><g class="paw"><g fill="${e}" stroke="${e}" stroke-width="4.800">${ell}${extra}</g></g><path class="arm" fill="none" stroke="url(#${id}af${i})" stroke-width="24.500" stroke-linecap="round"/><g class="paw"><g fill="${fill}">${ell}${extra}</g><ellipse cx="-4" cy="-6" rx="8" ry="4.500" fill="#fff" opacity=".28"/>${marks}${palm}</g></g>`;
  }
  private get facing() { return this.cfg.face || this.cfg.desk === "laptop"; }
  /** Which arm holds the mouse: 0 is on our left. */
  private get hand() { return this.facing ? 0 : 1; }
  private get mousing() { return this.cfg.desk === "laptop" ? Date.now() - this.moused < 1100 : this.cfg.mouse; }
  private home(i: number): [number, number] {
    const lap = this.cfg.desk === "laptop"; if (i === this.hand && this.mousing) { if (lap) { const p = padAt(this.m[0], this.m[1]); return [p[0], p[1] - 6]; } const p = MOUSE(this.facing, this.cfg.desk); return [p[0] + this.m[0] * 20, p[1] + this.m[1] * 12 - 12]; }
    // On a laptop the resting paw makes room for the one on the trackpad.
    if (this.cfg.desk === "none") return [i ? 38 : -38, 208]; if (lap) { const p = padAt((i ? 1.65 : -1.65) * (this.mousing ? 1.45 : 1), 5.7); return [p[0], p[1] - 9]; } const p = at(i ? 3 : -3, this.facing ? 1.6 : 1.2); return [p[0], p[1] - 6];
  }
  private pose(dt: number, now: number) {
    const G = HANDS[this.mood], t = this.mood === "rage" || this.mood === "blue" || this.mood === "festive" || this.mood === "hype" ? this.bt : this.mood === "dance" || this.mood === "sing" ? this.bt / 2 : (now - this.t0) / 1000, m = this.art.face.m, slow = this.mood === "tired" || this.mood === "sleepy" ? 7 : 1; let sy = 0;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, busy = Date.now() - this.keyed[i] < 420 || this.down.size > 0 || (i === this.hand && Date.now() - this.moused < 700); let to: number[] | null = null; const pull = this.reach(i, s);
      if (!pull && !busy && (Date.now() - Math.max(...this.keyed) > 600)) to = this.habit?.paws?.(s, (now - this.habit.t) / 1000, m) ?? G?.(s, t, m) ?? null;
      // The paw next to the microphone stays down, so it never covers it.
      if (to && to[1] < 190 && (this.cfg.desk === "gaming" ? s > 0 && this.boom > 0 : this.held && s === this.side)) to = null;
      // Paws at the face move with it.
      const up = !!to && to[1] < 176; if (up) to = [to![0] + this.now.hx * 0.7, to![1] + this.now.hy * 0.8]; if (!busy) this.aim[i] = to ?? this.home(i); else if (!this.down.size && i === this.hand && this.mousing && Date.now() - this.keyed[i] > 200) this.aim[i] = this.home(i);
      if (pull) this.aim[i] = pull; const k = 1 - Math.exp(-dt * (pull ? 20 : busy ? 34 / slow : 13)); for (let j = 0; j < 2; j++) this.arms[i][j] += (this.aim[i][j] - this.arms[i][j]) * k;
      this.pads[i] += ((up && to![1] < 140 ? 1 : 0) - this.pads[i]) * (1 - Math.exp(-dt * 12)); const [x, y] = this.arms[i], sx = s * SHOULDER[0] + this.now.le * 0.5; sy = SHOULDER[1] + this.now.sq * 55;
      const len = Math.hypot(x - sx, y - sy), bend = Math.max(3, 17 - len * 0.12), high = y < 150, cx = high ? s * (Math.max(Math.abs(x), 54) + 19) : (sx + x) / 2 + s * bend, cy = (sy + y) / 2 + (high ? 14 : -3), a = (Math.atan2(y - cy, x - cx) * 180) / Math.PI - 90, tilt = high ? a : Math.max(-38, Math.min(38, a * 0.45)), [o1, p1, o2, p2] = [0, 1, 2, 3].map((n) => this.limbs[i].filter((e) => e.classList.contains("arm") || e.classList.contains("paw"))[n]);
      const d = `M${sx.toFixed(1)} ${sy.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`, pt = `translate(${x.toFixed(1)} ${y.toFixed(1)})rotate(${tilt.toFixed(1)})${this.cfg.desk === "laptop" ? "scale(.92)" : ""}`; put(o1, "d", d); put(o2, "d", d); put(p1, "transform", pt); put(p2, "transform", pt);
      // It is solid again before it leaves the body.
      const dx = (cx - sx) * 0.6 + (x - sx) * 0.4, dy = (cy - sy) * 0.6 + (y - sy) * 0.4, dl = Math.hypot(dx, dy) || 1, ex = dx / dl, ey = dy / dl; for (const g of this.limbs[i]) if (g.tagName === "linearGradient") { put(g, "x1", (sx - ex * 13).toFixed(1)); put(g, "y1", (sy - ey * 13).toFixed(1)); put(g, "x2", (sx + ex * len).toFixed(1)); put(g, "y2", (sy + ey * len).toFixed(1)); put(g.children[1], "offset", (19 / (len + 13)).toFixed(3)); }
      put(p2.querySelector(".palm"), "opacity", this.pads[i].toFixed(2)); put(p2.querySelector(".toes"), "opacity", (1 - this.pads[i]).toFixed(2));
    }
    const e = this.el.mouse as SVGGElement | null; if (e) put(e, "transform", `translate(${(+e.dataset.x! + this.m[0] * 20).toFixed(1)} ${(+e.dataset.y! + this.m[1] * 12 - 24 * this.lift).toFixed(1)})rotate(${(-9 * this.lift).toFixed(1)})`);
  }
  // ---- the skeleton, once per frame ----
  private step(now: number) {
    const mood = this.mood, busy = Date.now() - Math.max(this.moused, ...this.keyed) < 900 || now - this.t0 < 900 || !!this.habit, asleep = mood === "sleep" || mood === "dream", gap = busy ? 0 : asleep ? 48 : MUSIC[mood] || this.mic || this.fetch || (this.boom > 0 && this.boom < 1) ? 0 : LIVE[mood] ? 15 : 30;
    if (!this.last) this.last = now - 16; if (now - this.last < gap) return; const gone = Math.min(0.5, (now - this.last) / 1000), dt = Math.min(0.05, gone); this.last = now; this.frame++;
    const c = this.cfg, L = c.feelings ? c.lively : 0, t = (now - this.t0) / 1000, live = (LIVE[mood]?.(t) ?? {}) as Partial<Pose> & { eyes?: Eyes }, calm = mood === "calm" || mood === "focus", P = this.now, K = c.desk === "gaming";
    if (K && this.frame % 6 === 0) { this.hue = (this.hue + 4) % 380; put(this.host.querySelector(".rgb"), "gradientTransform", `translate(${this.hue} 0)`); }
    if (this.habit && (now - this.habit.t) / 1000 > this.habit.s) this.habit = null; if (this.habit && mood !== "calm") this.habit = null;
    const want = { ...look(mood), ...live, ...(this.habit?.pose((now - this.habit.t) / 1000) ?? {}) }; this.idle(now, L, calm, asleep); this.mouth(want, mood); this.gear(gone, mood, want);
    // Late at night the eyes give up first: heavy lids that droop and jump open, one lower than the other, and a gaze that swims in circles.
    const tired = WOOZY.has(mood) ? Math.max(this.mind.drowsy, mood === "sleepy" ? 1 : 0) : 0; this.woozy += (tired - this.woozy) * (1 - Math.exp(-dt * 1.6)); const D = this.woozy;
    if (D > 0.01) { const s = now / 1000, c = s % 4.6, drop = c < 3.6 ? ramp(0, 3.4, c) : 1 - ramp(3.6, 3.85, c); want.u = Math.max(want.u, D * (0.4 + 0.3 * drop)); want.d += D * 0.13; want.lx += D * 7 * Math.cos(s * 1.7); want.ly += D * 4 * Math.sin(s * 1.7); want.hr += D * 6 * wave(s * 0.13); want.hy += D * 7 * drop; want.el -= D * 8; want.er -= D * 8; want.bo = Math.max(want.bo, D * 0.6); want.bt -= D * 0.35; }
    want.le += this.lean; want.el += this.twitch[0]; want.er += this.twitch[1];
    // Faces settle quickly; the body, ears and head overshoot a little, like something soft.
    // Small steps, or springs blow up when frames are far apart (asleep, or a busy PC).
    const steps = Math.ceil(dt / 0.013), h = dt / steps; for (const k of KEYS) { const soft = k === "hx" || k === "hy" || k === "hr" || k === "el" || k === "er" || k === "le" || k === "sq" || k === "ta" || k === "es", w = soft ? 15 : 19, z = soft ? 0.52 : 1; for (let n = 0; n < steps; n++) { this.vel[k] += ((want[k] - P[k]) * w * w - 2 * z * w * this.vel[k]) * h; P[k] += this.vel[k] * h; } }
    if (this.fast) for (const k of ["mh", "mw"] as const) { P[k] += ((want[k] ?? 0) - P[k]) * (1 - Math.exp(-dt * 26)); this.vel[k] = 0; }
    const go = this.still ? 0 : 1, H = this.ph, M = this.groove(dt, mood, gone); H.b += P.br * dt; H.s += P.sr * dt; H.j += P.jr * dt; H.n += P.nr * dt; H.t += P.tr * dt; H.f += P.fr * dt; if (mood === "dance" || mood === "sing" || mood === "festive" || mood === "hype") { H.j = this.bt; H.s = H.n = this.bt / 2; }
    for (let n = 0; n < steps; n++) { this.kv += (-this.kick * 620 - this.kv * 26) * h; this.kick += this.kv * h; } this.pulse *= Math.exp(-dt * 7);
    const breath = wave(H.b) * P.ba * 0.0075 * go, up = Math.abs(Math.sin(H.j * Math.PI)) * P.ja * go, land = P.ja > 1 ? Math.pow(1 - Math.abs(Math.sin(H.j * Math.PI)), 3) * P.ja * 0.005 * go : 0, sq = P.sq + land - breath + this.kick * 0.01 + this.pulse * 0.02 + M.sq * go, sway = (P.le + wave(H.s) * P.sa * go + M.le * go), sh = Math.sin(now * 0.085) * P.sh * go;
    put(this.el.all, "transform", `translate(${sh.toFixed(2)} ${(-up).toFixed(2)})rotate(${(sway * 0.62).toFixed(2)} 0 234)`); put(this.el.body, "transform", `translate(0 234)scale(${(1 + sq * 0.55).toFixed(4)} ${(1 - sq).toFixed(4)})translate(0 -234)`);
    const nod = wave(H.n) * P.na * go, hr = P.hr + nod * 0.8 + sway * 0.35 + this.gaze[0] * 0.35 + M.hr * go, X = P.hx + this.gaze[0] * 0.25 + M.hx * go, Y = P.hy + sq * 70 + Math.abs(nod) * 0.25 + this.pulse * 3 + M.hy * go; put(this.el.head, "transform", `translate(${X.toFixed(2)} ${Y.toFixed(2)})rotate(${hr.toFixed(2)} 0 164)`); this.hd = [X, Y, hr]; if (this.cfg.hair && mood === "rage" || this.cfg.hair && now - this.t0 < 500) this.mane?.step(dt, X, Y, hr);
    const drag = this.vel.hr * 0.045 + this.vel.hy * 0.03 + M.ear * go; for (const { e, s, p } of this.many.ear) { const a = -s * (s < 0 ? P.el : P.er) - drag - nod * 0.5, [x, y] = p.split(" "); put(e, "transform", `rotate(${a.toFixed(2)} ${p})translate(${x} ${y})scale(1 ${(P.es * (1 + breath * 0.6)).toFixed(3)})translate(${-x} ${-y})`); }
    put(this.el.tail, "transform", `rotate(${(P.ta - 2 + wave(H.t) * P.tw * go).toFixed(2)} 54 214)`); for (const { e, s, p } of this.many.wing) put(e, "transform", `rotate(${(-s * wave(H.f) * P.fl * go).toFixed(2)} ${p})`); for (const { e, p, i } of this.many.gill) put(e, "transform", `rotate(${(-Math.sign(i) * wave(H.f + Math.abs(i) * 0.14) * P.fl * 0.9 * go).toFixed(2)} ${p})`);
    // Eyes: follow the pointer, blink, and change kind only while shut.
    const eyes = live.eyes ?? LOOKS[mood].eyes ?? ""; let shut = 0; if (this.blink >= 0) { this.blink += dt; const b = this.blink / 0.17; shut = b < 0.4 ? b / 0.4 : b < 0.55 ? 1 : Math.max(0, 1 - (b - 0.55) / 0.45); if (b > 1) this.blink = -1; }
    if (eyes !== this.eyes || this.swap > 0) { this.swap += dt / 0.09; if (this.swap >= 1 && eyes !== this.eyes) { this.eyes = eyes; this.swap = 1; } shut = Math.max(shut, this.swap < 1 ? this.swap : Math.max(0, 2 - this.swap)); if (this.swap >= 2) this.swap = 0; }
    const own = Math.abs(P.lx) + Math.abs(P.ly) > 2 ? 0.2 : 1, lx = P.lx * 0.7 + this.gaze[0] * own, ly = P.ly * 0.7 + this.gaze[1] * own; this.rig.draw(P, this.eyes, shut, lx, ly, this.woozy); put(this.el.face, "transform", `translate(${(lx * 0.4).toFixed(1)} ${(ly * 0.35).toFixed(1)})`);
    // Dizzy stars run around the head: small and faint at the back.
    if (mood === "dizzy") [...this.el.orbit!.firstElementChild!.children].forEach((e, i) => { const a = now * 0.0042 + i * 2.0944, z = Math.sin(a); put(e, "transform", `translate(${(Math.cos(a) * 92 + P.hx).toFixed(1)} ${(34 + z * 17 + P.hy).toFixed(1)})rotate(${(a * 57).toFixed(0)})scale(${(0.8 + z * 0.34).toFixed(2)})`); put(e, "opacity", (0.72 + z * 0.28).toFixed(2)); });
    this.pose(dt, now); if (!this.fetch) this.stream(now, L);
  }
  /** Moves that belong to the beat. They are added after the springs, so they land on time. */
  private groove(dt: number, mood: Mood, gone: number) {
    const M = this.mv, how = this.fetch ? undefined : MUSIC[mood]; this.vibe += ((how ? 1 : 0) - this.vibe) * (1 - Math.exp(-dt * 5)); if (!how) { for (const k in M) M[k as "hx"] *= Math.exp(-dt * 9); return M; }
    const bpm = this.bpm || how.bpm, was = Math.floor(this.bt); this.bt += (gone * bpm) / 60; if (Math.floor(this.bt) !== was && mood !== "blue" && mood !== "chill" && mood !== "romance" && mood !== "devotion") this.pulse = Math.max(this.pulse, 0.6);
    // Very fast songs are nodded at half speed, like people do.
    const b = mood === "rage" && bpm < 125 ? this.bt * 2 : this.bt / (bpm > how.max ? 2 : 1), p = b - Math.floor(b), q = p < 0.62 ? (p / 0.62) * 0.5 : 0.5 + ((p - 0.62) / 0.38) * 0.5, hit = (0.5 + 0.5 * Math.cos(q * 6.2832)) ** 1.3, side = Math.sin(b * Math.PI), F = 0.6 + 0.4 * this.force, v = this.vibe, ear = M.hy;
    if (mood === "rage") { M.hy = v * F * (-9 + 36 * hit); const w = this.cfg.hair ? 1 : 0.3; M.hr = v * F * w * (10 * Math.sin(b * Math.PI + 0.9) + 3 * side); M.hx = v * F * w * 9 * side; M.le = v * F * w * 3.4 * side; M.sq = v * F * (0.075 * hit - 0.02); }
    else if (mood === "chill") { M.hy = v * 6.5 * hit; M.hr = v * 4.2 * Math.sin((b * Math.PI) / 2); M.hx = v * 2.5 * Math.sin((b * Math.PI) / 2); M.le = v * 1.7 * Math.sin((b * Math.PI) / 2); M.sq = v * 0.01 * hit; }
    else if (mood === "blue") { const s = Math.sin((b * Math.PI) / 4); M.hy = v * 2.6 * (0.5 - 0.5 * Math.cos((b * Math.PI) / 2)); M.hr = v * 5 * s; M.hx = v * 4 * s; M.le = v * 2.6 * s; M.sq = 0; }
    else if (mood === "festive") { M.hy = v * 9 * hit; M.hr = v * 5 * side; M.hx = v * 4 * side; M.le = v * 5 * side; M.sq = v * 0.03 * hit; }
    else if (mood === "romance" || mood === "devotion") { const k = mood === "romance" ? 1.5 : 0.7, s = Math.sin((b * Math.PI) / 4); M.hy = v * 2 * hit; M.hr = v * 5 * k * s; M.hx = v * 4 * k * s; M.le = v * 2.6 * k * s; M.sq = 0; }
    else if (mood === "hype") { M.hy = v * 15 * hit; M.hr = v * 6 * side; M.hx = v * 4 * side; M.le = v * 2 * side; M.sq = v * 0.05 * hit; }
    else { M.hy = v * 4 * hit; M.hr = M.hx = M.le = M.sq = 0; }
    M.ear += ((M.hy - ear) * 3.2 - M.ear) * (1 - Math.exp(-dt * 16)); return M;
  }
  // ---- headphones and microphone ----
  private worn = false; private held = false; private fetch: { put: boolean; t: number; list: Gear[] } | null = null; private sang = 0; private said = 0; private up = 0; private lift = 0; private boom = 0; private swing = -1; private hd = [0, 0, 0];
  private get side() { return this.hand ? -1 : 1; }
  /** Where the headphones are on their way (up: 0 under the board, 1 on the head): height and size. */
  private way(): [number, number] { const r = this.up, a = ramp(0, 0.36, r), b = ramp(0.36, 0.78, r), c = ramp(0.78, 1, r); return [214 - 72 * a - 114 * b + 52 * c, (0.55 + 0.2 * a + 0.3 * b - 0.05 * c) * (this.cfg.desk === "none" ? ramp(0, 0.25, r) : 1)]; }
  /** Where the microphone is on its way: 0 under the board, 1 beside the mouth, clear of the paw on the keys. */
  private spot(): [number, number, number] { const k = this.boom, x = ramp(0.25, 1, k), y = ramp(0, 0.7, k); return [this.side * (52 + 34 * x), 222 + (Math.min(this.art.face.m + 4, 143) - 222) * y - 9 * Math.sin(Math.PI * ramp(0.5, 1, k)), 0.7 + 0.3 * y]; }
  /** When each thing in the list is pulled out or put back. */
  private from(n: number) { const f = this.fetch!; let t = f.put ? 1.95 : 0; for (let i = 0; i < n; i++) t += SPAN[f.list[i]] + 0.3; return t; }
  /** When music plays or you talk, it looks under the mouse, then under the keyboard, and takes out its headphones, its microphone or both. Later it puts them back. The gaming headset has both built in. */
  private gear(gone: number, mood: Mood, want: Partial<Pose>) {
    const now = Date.now(), c = this.cfg, song = this.tune || !!MUSIC[mood], E = this.el; if (song) this.sang = now; if (mood === "chat" || this.mic > 0) this.said = now;
    if (c.desk === "gaming") { const say = this.said > 0 && now - this.said < 5000; this.boom = this.still ? +say : Math.min(1, Math.max(0, this.boom + (say ? gone / 0.5 : -gone / 0.6))); this.slide(); return; }
    if (!c.feelings) return; const need: Record<Gear, boolean> = { cans: song || (this.sang > 0 && now - this.sang < 6000), mic: this.said > 0 && now - this.said < 15000 }, has: Record<Gear, boolean> = { cans: this.worn, mic: this.held };
    if (this.still) { this.worn = need.cans; this.held = need.mic; this.boom = +need.mic; this.rest(); return; }
    let f = this.fetch; const more = GEAR.filter((g) => need[g] && !has[g]);
    if (!f) {
      const less = GEAR.filter((g) => has[g] && !need[g]), put = more.length > 0; if (!put && !less.length) return; this.habit = null; f = this.fetch = { put, t: 0, list: put ? more : less };
      if (put) { if (!c.mouse || c.desk === "laptop") f.t = c.desk === "none" ? 1.75 : 0.95; } else { if (less.includes("cans")) this.worn = false; if (less.includes("mic")) this.held = false; show(E.worn, this.worn); }
    } else if (f.put) for (const g of more) if (!f.list.includes(g) && f.t < this.from(f.list.length) - 0.4) f.list.push(g); // both at once: one search is enough
    const t = (f.t += Math.min(gone, 0.1)), n = f.list.length, end = this.from(n) - 0.2, last = this.from(n - 1), at = (g: Gear) => { const i = f!.list.indexOf(g); return i < 0 ? -1 : this.from(i); }, a = at("cans"), b = at("mic");
    if (a >= 0) { const was = this.up; this.up = f.put ? ramp(a, a + 1.25, t) : 1 - ramp(a, a + 0.95, t); if (f.put && this.up === 1 && was < 1) { this.worn = true; this.jolt(4); this.twinkle(-110, 78); this.twinkle(110, 78); } }
    if (b >= 0) { this.boom = f.put ? Math.min(1, Math.max(0, (t - b) / 0.95)) : 1 - Math.min(1, Math.max(0, (t - b) / 0.85)); if (f.put && this.boom === 1) this.held = true; }
    this.lift = f.put ? ramp(0.2, 0.42, t) * (1 - ramp(0.78, 0.98, t)) : 0;
    const under = !f.put || t > 1, board = f.put ? ramp(1, 1.2, t) * (1 - ramp(last + 0.3, last + 0.5, t)) : ramp(0.5, 0.7, t) * (1 - ramp(last + 1, last + 1.18, t)), to = under ? E.under! : E.hold!; if (E.arms!.parentNode !== to) to.append(E.arms!);
    const tilt = `translate(0 ${(-9 * board).toFixed(1)})rotate(${(1.5 * wave(t * 2.4) * board).toFixed(2)} 0 215)`; put(E.board, "transform", tilt); put(E.lid, "transform", tilt);
    const [y, z] = this.way(), h = ramp(0.8, 1, this.up), [X, Y, R] = this.hd; put(E.gear, "display", this.up > 0.01 && !this.worn ? "inline" : "none"); put(E.gear, "transform", `translate(${(X * h).toFixed(1)} ${(Y * h).toFixed(1)})rotate(${(R * h).toFixed(2)} 0 164)translate(0 ${y.toFixed(1)})scale(${z.toFixed(3)})translate(0 -80)`); this.rest();
    // It looks where it searches.
    const open = { u: 0.04, l: 0, k: 1, t: 0, wet: 0, bo: 0.7, by: -3, bt: -0.2, ja: 0, sa: 0.6, na: 0.4, le: 0 }, m = -this.side; this.fast &&= this.mic > 0;
    Object.assign(want, open, this.up > 0.3 && !this.worn ? { ly: -4, lx: 0, hy: -2, hr: 0, hx: 0, mw: 11, mh: 5, mc: 3, mn: 1, b1: 3.5, b2: 1 } : this.boom > 0.3 && !this.held ? { lx: this.side * 7, ly: 4, hr: this.side * 3, hx: 0, hy: 0, mw: 10, mh: 4, mc: 2, mn: 1, b1: 3, b2: 1 } : f.put && t < 1 ? { lx: m * 7, ly: 6, hr: m * 7, hx: m * 9, hy: 6, mw: 5, mh: 3, mc: 0, mn: -2, b1: -2, b2: 0 } : { lx: 7 * wave(t * 1.5), ly: 7, hy: 13, hr: 6 * wave(t * 1.5), hx: 5 * wave(t * 1.5), sq: 0.04, to: 0.8, mw: 8, mh: 3 });
    if (t < end) return; this.fetch = null; this.up = this.lift = 0; E.hold!.append(E.arms!); put(E.gear, "display", "none"); put(E.board, "transform", ""); put(E.lid, "transform", "");
  }
  /** Shows what it has on, and the microphone where it is now. */
  private rest() {
    const E = this.el; show(E.worn, this.worn); show(E.boom, this.boom > 0); if (!this.boom) return; const [x, y, z] = this.spot();
    put(E.boom, "transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})scale(${(this.side * z).toFixed(3)} ${z.toFixed(3)})`); const n = Math.max(12, Math.min(this.cfg.desk === "none" ? 84 : 200, (236 - y) / z)), d = `M10 9C${Math.min(30, 10 + n * 0.3).toFixed(1)} ${Math.min(22, n * 0.8).toFixed(1)} 34 ${Math.min(44, n * 0.9).toFixed(1)} 34 ${n.toFixed(1)}`; for (const e of E.boom!.querySelectorAll(".neck")) put(e, "d", d); put(E.boom!.querySelector(".live"), "opacity", this.mic ? 1 : 0.35);
  }
  /** The headset's microphone slides out of the cup and along the jaw, so it never crosses the face. */
  private slide() {
    const k = 0.14 + 0.86 * ramp(0, 1, this.boom); if (k === this.swing) return; this.swing = k; const [line, tip] = this.el.flip!.children, end = [44, Math.min(this.art.face.m + 13, 155)], P = [[103, 126], [103, 166], [78, 176], end], mix = (a: number[], b: number[]) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    const a = mix(P[0], P[1]), m = mix(P[1], P[2]), d = mix(a, m), e = mix(d, mix(m, mix(P[2], P[3]))), n = (p: number[]) => p.map((v) => v.toFixed(1)).join(" "); put(line, "d", `M${n(P[0])}C${n(a)} ${n(d)} ${n(e)}`); put(tip, "transform", `translate(${n(e)})rotate(${(20 + (1 - k) * 60).toFixed(0)})`);
  }
  /** Paws that are busy with the headphones or the microphone. */
  private reach(i: number, s: number): number[] | null {
    const f = this.fetch, [X, Y] = this.hd; if (!f) return null; const t = f.t;
    if (f.put && t < 1) { if (i !== this.hand) return null; const p = MOUSE(this.facing, this.cfg.desk); return [p[0] + this.m[0] * 20, p[1] + this.m[1] * 12 - 12 - 24 * this.lift]; }
    if (this.up > 0.02 && !(f.put && this.worn)) { const [y, z] = this.way(), h = ramp(0.8, 1, this.up); return [s * 98 * z + X * h, y + 28 * z + Y * h]; }
    if (f.list.includes("mic") && this.boom > 0.02 && !(f.put && this.boom === 1)) { const [x, y, z] = this.spot(); return s === this.side ? [x + s * 27 * z, Math.min(228, y + 33 * z)] : [s * 44, 216]; }
    return [s * (40 + 16 * wave(t * 1.7 + s * 0.15)), 216];
  }
  /** The mouth follows your voice, or else the singing in the song. */
  private mouth(want: Partial<Pose>, mood: Mood) {
    if (Date.now() - this.heardMic > 400) this.mic = 0; const quiet = mood === "sleep" || mood === "dream" || mood === "yawn" || mood === "eat", d = performance.now() / 1000, v = this.mic || (mood === "chat" && Date.now() - this.heardMic > 2000 ? Math.max(0, 0.5 * wave(d * 2.3) + 0.35 * wave(d * 3.7)) : 0);
    if (!quiet && v > 0 && (this.cfg.desk === "gaming" ? this.boom > 0.6 : this.held)) { Object.assign(want, { mh: 3 + 16 * v ** 0.7, mw: 7.5 + 4 * v, mn: -2, mc: 1, b1: 2, b2: 1 }); this.fast = true; return; }
    this.fast = !!MUSIC[mood] && this.tune; if (!this.fast) return; const s = this.lv;
    if (mood === "devotion") want.mh = Math.max(0, 5 * s - 1.5); else if (mood === "festive" || mood === "hype") want.mh = 7 + 11 * s; else if (mood === "sing") { want.mh = 2 + 19 * s; want.mw = 6 + 4 * s; } else if (mood === "rage") want.mh = 5 + 15 * s; else if (mood === "dance") want.mh = 9 * s; else want.mh = Math.max(0, 7 * s - 1.2);
  }
  private fast = false;
  get talking() { return this.mic > 0 || !this.heardMic; }
  /** Life between feelings: blinks, glances, ear twitches, shifting weight, and what its kind likes to do. */
  private idle(now: number, L: number, calm: boolean, asleep: boolean) {
    const often = 1.75 - 1.35 * L, ease = 0.14; if (now > this.nextBlink) { if (this.nextBlink && !this.eyes && LOOKS[this.mood].u !== 0) this.blink = 0; this.nextBlink = now + (Math.random() < 0.16 ? 260 : rnd(1900, 5600)); }
    if (now - this.gazed > 3800) { this.gazed = now - rnd(0, 2600); this.gazeTo = Math.random() < 0.55 || !L ? [0, 0] : [rnd(-4, 4), rnd(-2, 2.4)]; if (Math.random() < 0.4 * L) this.lean = rnd(-2.2, 2.2); }
    for (let j = 0; j < 2; j++) { this.gaze[j] += ((asleep ? 0 : this.gazeTo[j]) - this.gaze[j]) * ease; this.twitch[j] *= 0.8; }
    if (now > this.nextTwitch) { if (this.nextTwitch && L) { const i = Math.random() < 0.5 ? 0 : 1; this.twitch[i] = rnd(26, 44) * (Math.random() < 0.7 ? 1 : -1); } this.nextTwitch = now + rnd(2600, 9000) * often; }
    if (now > this.nextHabit) { if (this.nextHabit && L > 0.02 && calm && this.mood === "calm" && Date.now() - Math.max(this.moused, ...this.keyed) > 2500) this.act(); this.nextHabit = now + rnd(9000, 22000) * often; }
  }
  /** One of the things this kind of pet likes to do. */
  act(n = -1) { const h = HABITS[this.cfg.kind] ?? HABITS.owl; this.habit = { ...(h[n] ?? any(h)), t: performance.now() }; this.habit.fx?.(this); }
  private feel(m: Mood, again = false) {
    this.t0 = performance.now(); this.flow = 0; this.flowed = this.t0; if (!this.cfg || (this.shown === m && !again)) return; this.shown = m; this.host.dataset.mood = m; const on = (SIGNS[m] ?? "").split(" ").filter((n) => n !== "mane" || this.cfg.hair); if (m === "eat") on.push("prop");
    if (m === "sleep" || m === "dream") this.host.querySelector(".say")?.classList.remove("on"); this.host.querySelectorAll<SVGGElement>(".sg").forEach((e) => e.classList.toggle("on", on.some((n) => n && e.classList.contains(n))));
    if (again) return; if (m === "startled" || m === "wow") { this.word("!", 0, -4, 26, "#ff5268"); for (let i = 0; i < 8; i++) this.ray(i); } if (m === "curious") this.word("?", 74, 6, 26, "#5b8df0", 1700); if (m === "cheer" || m === "excited") this.confetti(26);
  }
  private stream(now: number, L: number) {
    const s = STREAM[this.mood]; if (this.mood === "eat") { const t = (now - this.t0) / 1000, k = 1.5 * (t < 1.6 ? 1 : t < 3 ? 0.84 : t < 4.5 ? 0.66 : 0.46); put(this.el.prop!.firstElementChild, "transform", `translate(${this.now.hx.toFixed(1)} ${(this.art.face.m + 19 + this.now.hy + wave(t * 2.1)).toFixed(1)})scale(${k.toFixed(2)})`); }
    if (!s || this.still) return; const every = s[0] * (this.mood === "love" || this.mood === "hiccup" ? 1 : 1.5 - 0.8 * L); if (now - this.flowed > every) { this.flowed = now; s[1](this, this.flow++); }
  }
  private wait(ms: number, f: () => void) { const t = window.setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); }
  // ---- small effects ----
  /** Adds a picture that flies from x, y by dx, dy and fades. */
  private pop(art: string, x: number, y: number, o: { dx?: number; dy?: number; r?: number; r0?: number; s?: number; ms?: number; fall?: number; wait?: number; cls?: string }) {
    const g = this.el.fx; if (!g || this.still || g.childElementCount > 70) return; const e = document.createElementNS("http://www.w3.org/2000/svg", "g"), { dx = 0, dy = -30, r = 0, r0 = 0, s = 1, ms = 1200, fall = 0 } = o; e.setAttribute("class", o.cls ?? "bit"); e.innerHTML = art; g.append(e);
    const k = (p: number, z: number, op: number) => ({ offset: p, opacity: op, transform: `translate(${(x + dx * p).toFixed(1)}px,${(y + dy * p + fall * p * p).toFixed(1)}px) rotate(${(r0 + r * p).toFixed(0)}deg) scale(${(s * z).toFixed(2)})` });
    e.animate([k(0, 0.3, 0), k(0.14, 1.12, 1), k(0.3, 1, 1), k(0.5, 1, 1), k(0.72, 1, 0.95), k(1, 0.85, 0)], { duration: ms, delay: o.wait ?? 0, fill: "both", easing: "linear" }).finished.then(() => e.remove(), () => e.remove());
  }
  heart(size = 1, c = any(["#ff5d7d", "#ff7fa0", "#ff4569"])) { const s = rnd(3, 5.2) * size; this.pop(`<g shape-rendering="crispEdges">${HEART.map((r, j) => [...r].map((v, i) => (v === "0" ? "" : `<rect x="${((i - 3.5) * s).toFixed(1)}" y="${((j - 3) * s).toFixed(1)}" width="${(s + 0.3).toFixed(1)}" height="${(s + 0.3).toFixed(1)}" fill="${v === "2" ? "#fff" : c}"/>`)).join("")).join("")}</g>`, rnd(-78, 78), rnd(12, 40), { dx: rnd(-10, 10), dy: rnd(-66, -46), ms: 1500, cls: "bit heart" }); }
  word(s: string, x: number, y: number, size = 17, c = "#fff", ms = 1000) { this.pop(`<text font-size="${size}" fill="${c}" stroke="${c === "#fff" ? INK : "#fff"}" stroke-width="5" stroke-linejoin="round" paint-order="stroke" style="font-weight:800">${s}</text>`, x, y, { dy: -16, r0: rnd(-9, 9), ms }); }
  confetti(n: number) { for (let i = 0; i < n; i++) { const c = any(CONFETTI), a = Math.random(); this.pop(a < 0.4 ? `<rect x="-4" y="-2.500" width="8" height="5" rx="1" fill="${c}"/>` : a < 0.7 ? `<circle r="3.200" fill="${c}"/>` : `<path d="M-6 0q3 -5 6 0t6 0" fill="none" stroke="${c}" stroke-width="2.800" stroke-linecap="round"/>`, rnd(-30, 30), rnd(20, 60), { dx: rnd(-135, 135), dy: rnd(-250, -120), fall: rnd(230, 380), r: rnd(-540, 540), ms: rnd(1500, 2500), wait: n > 6 ? rnd(0, 260) : 0 }); } }
  petal() { const c = any(["#ff9a1f", "#ffb52e", "#f2701d", "#e8433f"]); this.pop(`<path d="M0 -6C5 -5 6 1 0 6C-6 1 -5 -5 0 -6Z" fill="${c}" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>`, rnd(-112, 112), rnd(-12, 24), { dx: rnd(-22, 22), dy: 60, fall: 90, r: rnd(-260, 260), r0: rnd(0, 360), s: rnd(0.8, 1.3), ms: rnd(1500, 2200) }); }
  twinkle(x: number, y: number, s = 1) { this.pop(`<path d="${star(11)}" fill="#ffe27a" stroke="#c98a1c" stroke-width="1.600" stroke-linejoin="round"/>`, x, y, { dy: -6, r: 50, s: s * rnd(0.6, 1.15), ms: 900 }); }
  bolt(s: number) { this.pop(`<path d="M3 -15L-8 3H-1L-4 15L8 -4H1Z" fill="#ffd23c" stroke="#7a2b12" stroke-width="2" stroke-linejoin="round"/>`, s * rnd(84, 112), rnd(20, 70), { dx: s * 12, dy: -18, r0: s * 14, s: rnd(0.9, 1.4), ms: 620 }); }
  /** Little curves next to the mouth while it talks. */
  sound(n: number) { const s = n % 2 ? 1 : -1, y = this.art.face.m; this.pop(dash(`M0 -5Q${4 * s} 0 0 5M${7 * s} -9Q${14 * s} 0 ${7 * s} 9`, "#fff", 2.6), s * 106, y - 8, { dx: s * 14, dy: -3, ms: 520 }); }
  note(n: number, side = n % 2 ? 1 : -1, c = CONFETTI[n % 6]) { const d = NOTE[n % 2]; this.pop(`<g fill="${c}" stroke="#fff" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${dash(d, c, 3.4, "#fff")}<ellipse cx="-6" cy="8" rx="5" ry="3.800" transform="rotate(-18 -6 8)"/>${n % 2 ? "" : `<ellipse cx="6" cy="5" rx="5" ry="3.800" transform="rotate(-18 6 5)"/>`}</g>`, side * rnd(70, 98), rnd(38, 76), { dx: side * rnd(4, 24), dy: rnd(-74, -52), r: rnd(-24, 24), ms: 1700 }); }
  crumb() { this.pop(`<circle r="${rnd(1.6, 3).toFixed(1)}" fill="${any(["#e9b26f", "#c98a4a", "#ffd9a0"])}"/>`, rnd(-12, 12), this.art.face.m + 14, { dx: rnd(-34, 34), dy: -16, fall: 62, ms: 800 }); }
  steam(x: number, y: number, s = 1) { this.pop(`<path d="M-8 6a7 7 0 0 1 1 -13a9 9 0 0 1 16 2a6.500 6.500 0 0 1 -1 11Z" fill="#fff" stroke="#8d93a8" stroke-width="1.800" stroke-linejoin="round"/>`, x, y, { dx: Math.sign(x) * 9, dy: -26, s, ms: 1000 }); }
  tear(n: number) { const F = this.art.face, s = n % 2 ? 1 : -1; this.pop(`<path d="M0 -7C-5 0 -5 5 0 5.500S5 0 0 -7Z" fill="#8fd6ff" stroke="#fff" stroke-width="1.600"/>`, s * (F.x + 7) + this.now.hx, F.y + F.r * 1.1 + this.now.hy, { dx: s * 6, dy: 14, fall: 30, ms: 1500 }); }
  zed(s: number) { this.pop(dash("M-5 -5.500H5L-5 5.500H5", "#fff", 3.4), 72, 34, { dx: 40, dy: -66, s, r: 14, ms: 2700 }); }
  flake() { this.pop(`<path d="M0 -5V5M-4.300 -2.500L4.300 2.500M-4.300 2.500L4.300 -2.500" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/><circle r="6.500" fill="#cfe9ff" opacity=".35"/>`, rnd(-112, 112), rnd(-70, -20), { dx: rnd(-18, 18), dy: rnd(110, 170), r: 180, s: rnd(0.6, 1.1), ms: 2300 }); }
  speed() { const x = rnd(-112, 112); this.pop(`<path d="M0 -13V13" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85"/>`, x, rnd(10, 90), { dy: 70, ms: 420 }); }
  blow(x: number, y: number, wait = 0) { this.pop(`<circle r="${rnd(4, 8).toFixed(1)}" fill="#cfe9ff" fill-opacity=".5" stroke="#fff" stroke-width="1.800"/><circle cx="-2" cy="-2" r="1.500" fill="#fff"/>`, x, y, { dx: rnd(-26, 26), dy: -100, ms: 1900, wait }); }
  flame() { for (let i = 0; i < 6; i++) this.pop(`<path d="M0 -9C6 -2 7 4 0 8C-7 4 -6 -2 0 -9Z" fill="${any(["#ffb347", "#ff8a3d", "#ffd86b"])}"/>`, rnd(-4, 4), this.art.face.m + 8, { dx: rnd(-22, 22), dy: 30, s: rnd(0.6, 1.1), ms: 560, wait: i * 45 }); }
  private ray(i: number) { const a = (i / 8) * 6.2832 + 0.4, x = Math.cos(a), y = Math.sin(a); if (y > 0.6) return; this.pop(`<path d="M0 -8V8" stroke="#ffd45e" stroke-width="4" stroke-linecap="round"/>`, x * 104, 96 + y * 84, { dx: x * 20, dy: y * 18, r0: (a * 180) / Math.PI + 90, ms: 480 }); }
  private jolt(n: number) { this.kv += n * 26; }

  private label(g: Element, s: string, x: number, y: number) { const t = g.querySelector("text")!, r = g.querySelector("rect")!; t.textContent = s.slice(0, 24); const w = Math.max(34, t.getBBox().width + 20), [l, , bw] = this.box; x = Math.min(l + bw - 2 - w / 2, Math.max(l + 2 + w / 2, x)); t.setAttribute("x", String(x)); t.setAttribute("y", String(y + 15.5)); r.setAttribute("x", String(x - w / 2)); r.setAttribute("y", String(y)); r.setAttribute("width", String(w)); }
  say(s: string, ms = 3600) {
    const g = this.host.querySelector<SVGGElement>(".say"); if (!g || !s) return; const t = g.querySelector("text")!, r = g.querySelector("rect")!, words = s.slice(0, 60).split(" "), lines = [""]; for (const w of words) { if ((lines[lines.length - 1] + " " + w).length > 21 && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = (lines[lines.length - 1] + " " + w).trim(); }
    t.replaceChildren(...lines.slice(0, 3).map((l, i) => { const e = document.createElementNS("http://www.w3.org/2000/svg", "tspan"); e.setAttribute("x", "0"); e.setAttribute("y", String(-14 - (Math.min(3, lines.length) - i) * 18 + 9)); e.textContent = l; return e; }));
    const b = t.getBBox(), w = b.width + 26, h = b.height + 14; r.setAttribute("x", String(-w / 2)); r.setAttribute("y", String(-14 - h)); r.setAttribute("width", String(w)); r.setAttribute("height", String(h)); this.host.querySelector(".spot")!.setAttribute("transform", `translate(0 ${Math.max(this.box[1] + h + 16, 26).toFixed(1)})`); g.classList.add("on"); clearTimeout(this.sayT); this.sayT = window.setTimeout(() => g.classList.remove("on"), ms);
  }

  // ---- what happens on the PC ----
  /** `vk` 0 means "some key on this side", used when exact keys are hidden. */
  key(vk: number, left: boolean, down: boolean) {
    if (!this.cfg) return; const real = vk; if (!vk) { if (!down) return; const s = left ? LEFT : RIGHT; vk = s[Math.floor(Math.random() * s.length)]; this.wait(110, () => this.key(vk, left, false)); }
    const k = alias(vk), el = this.host.querySelector(`[data-k="${k}"]`); if (!down) { this.down.delete(k); this.mind.free(real); const l = this.lit.get(k); if (!l) return; this.lit.delete(k);
      // A quick tap still glows long enough to be seen.
      this.wait(Math.max(0, 150 - (Date.now() - l.t)), () => { if (this.lit.has(k)) { l.e.remove(); return; } el?.classList.remove("on"); l.e.classList.add("off"); this.wait(240, () => l.e.remove()); }); return; }
    this.mind.key(real); this.habit = null; this.jolt(1); this.down.add(k); if (el) { el.classList.add("on"); this.glow(k, el); } const p = keyAt(k, this.facing, this.cfg.desk), i = k === 32 ? (left === this.facing ? 1 : 0) : p[0] < 0 ? 0 : 1; this.keyed[i] = Date.now();
    if (this.cfg.desk === "none") { this.arms[i][1] -= 12; this.aim[i] = this.home(i); } else { this.aim[i] = [p[0] + (k === 32 ? (i ? 20 : -20) : 0), p[1] - (this.cfg.desk === "laptop" ? 20 : 23)]; this.arms[i][1] -= 5; } if (this.mood === "focus") this.pop(`<path d="M0 -4V4" stroke="#ffe27a" stroke-width="2.600" stroke-linecap="round"/>`, p[0] + rnd(-9, 9), p[1] - 14, { dx: rnd(-14, 14), dy: -20, r0: rnd(-30, 30), ms: 380 });
  }
  /** Lights the key itself, above its neighbours. */
  private glow(k: number, el: Element) {
    this.lit.get(k)?.e.remove(); const e = document.createElementNS("http://www.w3.org/2000/svg", "g"), d = el.querySelector("path")!.getAttribute("d"); e.setAttribute("class", "hit"); e.innerHTML = `<g transform="translate(0 1.600)"><path class="halo" d="${d}" style="stroke-width:15;opacity:.28"/><path class="halo" d="${d}" style="stroke-width:8;opacity:.6"/><path class="cap" d="${d}"/>${el.querySelector("text")?.outerHTML ?? ""}</g>`;
    this.host.querySelector(".lit")!.append(e); this.lit.set(k, { e, t: Date.now() });
  }
  mouse(b: number, down: boolean) {
    if (!this.cfg) return; this.mind.press(down); this.host.querySelector(".b" + b)?.classList.toggle("on", down); const lap = this.cfg.desk === "laptop"; if (!(this.cfg.mouse || lap)) return; const h = this.hand; this.moused = Date.now(); if (!down) return; this.habit = null; this.jolt(0.7); this.aim[h] = this.home(h); this.arms[h][1] -= lap ? 5 : 4;
    const s = b === 0 ? this.cfg.left : b === 1 ? this.cfg.right : "", g = this.host.querySelector(".bubble"); if (lap) { const [x, y] = padAt(this.m[0], this.m[1]); this.pop(`<ellipse rx="19" ry="8" fill="none" stroke="#ffb14a" stroke-width="2.600"/>`, x, y, { dy: 0, ms: 420, s: 1.2 }); }
    if (!s || !g) return; const side = b ? -1 : 1; this.label(g, s, lap ? side * 62 : MOUSE(this.facing, this.cfg.desk)[0], lap ? 152 : this.box[1] + this.box[3] - 96); g.classList.add("on"); clearTimeout(this.bub); this.bub = window.setTimeout(() => g.classList.remove("on"), 650);
  }
  /** Pointer position on the whole screen, 0 to 1. The pet's right is our left, so its mouse moves the other way. */
  move(x: number, y: number) {
    if (!this.cfg) return; const f = this.facing ? -1 : 1, far = Math.hypot(x - this.at[0], y - this.at[1]); this.at = [x, y]; this.mind.roam(far); if (far) { this.moused = Date.now(); this.m = [(x - 0.5) * 2 * f, (y - 0.5) * 2 * f]; }
  }
  /** Pointer in page pixels. Eyes follow it; stroking the head makes hearts. */
  over(cx: number, cy: number) { const r = this.host.getBoundingClientRect(), [, , bw, bh] = this.box, k = Math.min(r.width / bw, r.height / bh); this.near((cx - r.left - (r.width - bw * k) / 2) / (k * bw), (cy - r.top - (r.height - bh * k) / 2) / (k * bh)); }
  /** The same as parts of the picture (0 to 1 inside it), which also works from outside the window. */
  near(fx: number, fy: number) {
    if (!this.cfg) return; const [l, t, w, h] = this.box, x = l + fx * w, y = t + fy * h, d = Math.hypot(x, y - 112) || 1, far = Math.min(1, d / 120); this.gazeTo = [(x / d) * far * 5, ((y - 112) / d) * far * 4]; this.gazed = performance.now(); this.mind.near(x, y);
  }
  /** Music on this PC, some twenty times a second: its kind, how hard it hits, its tempo, where in the beat we are, and how loud the singing is. */
  music(on: boolean, s?: { nth?: number; feel: Tune; force: number; bpm: number; phase: number; voice: number }) {
    if (!this.cfg) return; if (on || this.tune) this.mind.music(on, s?.feel, s?.nth); this.tune = on; if (!on || !s) { this.bpm = this.lv = 0; this.force = 0.6; return; }
    this.bpm = s.bpm; this.force = s.force; this.lv = Math.min(1, s.voice * 1.5); const off = s.phase - (this.bt - Math.floor(this.bt)), d = off - Math.round(off); this.bt += d * (Math.abs(d) > 0.3 ? 0.5 : 0.25);
  }
  /** How loud the person talks into the microphone, 0 to 1. */
  voice(v: number) { if (!this.cfg?.feelings) return; if (v > 0) { this.mic = v; this.heardMic = Date.now(); this.mind.voice(); } else this.mic = 0; }
}
