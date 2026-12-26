import type { Spec } from "../spec";
export const specs: Spec[] = [
  { k: "every", label: "Time until they touch", type: "range", d: 6, min: 1, max: 30, step: 1, show: (v) => `${v} min` },
  { k: "tone", label: "Colour of the fire", type: "choice", d: "fire", of: [["fire", "Fire"], ["crimson", "Crimson"], ["storm", "Blue"], ["violet", "Violet"]] },
  { k: "glow", label: "Fire between the cities", type: "range", d: 0.6 },
  { k: "clouds", label: "Clouds", type: "range", d: 0.6 },
  { k: "screens", label: "Light of the big screens", type: "range", d: 0.6 },
  { k: "rocks", label: "Floating rocks", type: "range", d: 0.5 },
  { k: "bolts", label: "Lightning", type: "range", d: 0.5 },
  { k: "shake", label: "Shaking near the end", type: "range", d: 0.3 },
];
