import type { CursorImg } from "./types";
// Drawn on a 32 unit grid; hx,hy is the click point.
export const SHAPES: { id: string; name: string; d: string; hx: number; hy: number }[] = [
  { id: "classic", name: "Classic", d: "M5 3v22l5.500-5 3.800 8.500 4-1.800L14.500 18.500H22Z", hx: 5, hy: 3 },
  { id: "blade", name: "Blade", d: "M4 3l22 10-10 3.500L12 27Z", hx: 4, hy: 3 },
  { id: "round", name: "Round", d: "M7.500 4.200C5.500 3.400 3.600 5.300 4.300 7.300l6.200 17.500c.8 2.200 3.900 2.200 4.700 0l2.400-6.300c.2-.6.7-1 1.300-1.300l6.200-2.400c2.200-.8 2.200-3.900 0-4.700Z", hx: 5, hy: 5 },
  { id: "slim", name: "Slim", d: "M5 3l3.600 23 4.800-9.500L23 13Z", hx: 5, hy: 3 },
  { id: "kite", name: "Kite", d: "M4 3l19.500 7.500-6 6 7.500 7.500-3.500 3.500-7.500-7.500-3.500 3.500Z", hx: 4, hy: 3 },
  { id: "plane", name: "Paper plane", d: "M3 3l26 11-11.500 3.500ZM3 3l14.500 14.500L14 29Z", hx: 3, hy: 3 },
  { id: "pixel", name: "Pixel", d: "M5 3h3v3h3v3h3v3h3v3h3v3h-6v3h3v6h-3v-3h-3v-3H8v3H5Z", hx: 5, hy: 3 },
  { id: "paw", name: "Paw", d: "M9 13a3 4 0 1 0-.1 0ZM16 9.500a3 4 0 1 0-.1 0ZM23 13a3 4 0 1 0-.1 0ZM16 14c5 0 9 5.500 8 9.500-1 3.500-5 2-8 2s-7 1.500-8-2C7 19.500 11 14 16 14Z", hx: 16, hy: 4 },
  { id: "star", name: "Star", d: "M16 3l3.900 8.600 9.300 1-7 6.300 2 9.200L16 23.400l-8.200 4.700 2-9.200-7-6.300 9.300-1Z", hx: 16, hy: 4 },
  { id: "drop", name: "Drop", d: "M5 4c9 0 20 4 20 14a10 10 0 0 1-20 0Z", hx: 5, hy: 4 },
  { id: "ring", name: "Ring", d: "M16 5a11 11 0 1 0 .01 0ZM16 10a6 6 0 1 1-.01 0Z", hx: 16, hy: 16 },
  { id: "cross", name: "Crosshair", d: "M14.500 3h3v9h-3ZM14.500 20h3v9h-3ZM3 14.500h9v3H3ZM20 14.500h9v3h-9ZM16 14.500a1.500 1.500 0 1 0 .01 0Z", hx: 16, hy: 16 },
  { id: "bolt", name: "Bolt", d: "M5 3l15 6-3.500 5.500L26 18 11 28l2.500-8.500L6.500 17Z", hx: 5, hy: 3 },
];
export const FINISHES = [["solid", "Solid"], ["outline", "Outline"], ["fade", "Fade"], ["glow", "Glow"], ["split", "Two-tone"]] as const;
export const COLORS = ["#ffffff", "#20263a", "#ff9f6b", "#ffcf4d", "#7fd68a", "#4fd1c5", "#6fa8ff", "#9b8cff", "#e07bff", "#ff7096"];
export const COUNT = SHAPES.length * FINISHES.length * COLORS.length;

const mix = (hex: string, to: number, k: number) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - k) + to * k)).join()})`; };
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 128; };

export function drawCursor(shape: string, finish: string, color: string, px: number, hand = false): HTMLCanvasElement {
  const s = SHAPES.find((x) => x.id === shape) ?? SHAPES[0], c = document.createElement("canvas"); c.width = c.height = px;
  const g = c.getContext("2d")!, p = new Path2D(s.d), edge = light(color) ? "#1b2136" : "#ffffff"; g.scale(px / 32, px / 32); g.lineJoin = "round";
  if (finish === "glow") { g.shadowColor = color; g.shadowBlur = px * 0.14; g.fillStyle = color; g.fill(p, "evenodd"); g.fill(p, "evenodd"); g.shadowBlur = 0; g.fillStyle = mix(color, 255, 0.72); g.fill(p, "evenodd"); g.strokeStyle = color; g.lineWidth = 1; g.stroke(p); }
  else {
    g.strokeStyle = finish === "outline" ? color : edge; g.lineWidth = finish === "outline" ? 3 : 2.4; g.stroke(p);
    if (finish === "outline") { g.fillStyle = edge; g.fill(p, "evenodd"); }
    else { let f: string | CanvasGradient = color; if (finish === "fade") { const q = g.createLinearGradient(4, 3, 24, 27); q.addColorStop(0, mix(color, 255, 0.55)); q.addColorStop(1, mix(color, 0, 0.25)); f = q; } g.fillStyle = f; g.fill(p, "evenodd");
      if (finish === "split") { g.save(); g.clip(p, "evenodd"); g.fillStyle = light(color) ? mix(color, 0, 0.32) : mix(color, 255, 0.38); g.beginPath(); g.moveTo(0, 0); g.lineTo(32, 32); g.lineTo(0, 32); g.fill(); g.restore(); } }
  }
  // Links get the same pointer with a small badge, so "clickable" still reads.
  if (hand) { const [x, y] = s.hx === 16 ? [26, 6] : [25.5, 25.5]; g.beginPath(); g.arc(x, y, 4.4, 0, 7); g.fillStyle = finish === "outline" ? color : "#ffb05c"; g.fill(); g.lineWidth = 1.8; g.strokeStyle = "#1b2136"; g.stroke(); }
  return c;
}

export function toImg(c: HTMLCanvasElement, hx: number, hy: number): CursorImg {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data; let s = "";
  for (let i = 0; i < d.length; i += 4096) s += String.fromCharCode(...d.subarray(i, i + 4096));
  return { rgba: btoa(s), size: c.width, hx: Math.round(hx), hy: Math.round(hy) };
}
export function cursorSet(shape: string, finish: string, color: string, px: number) {
  const s = SHAPES.find((x) => x.id === shape) ?? SHAPES[0], k = px / 32;
  return { arrow: toImg(drawCursor(shape, finish, color, px), s.hx * k, s.hy * k), hand: toImg(drawCursor(shape, finish, color, px, true), s.hx * k, s.hy * k), label: [shape, finish, color, px].join("|") };
}
