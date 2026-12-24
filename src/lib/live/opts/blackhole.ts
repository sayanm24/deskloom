import type { Spec } from "../spec";
export const specs: Spec[] = [
  { k: "angle", label: "View angle", type: "range", d: 9, min: 4, max: 80, step: 1, show: (v) => `${v}°` },
  { k: "color", label: "Disc colour", type: "choice", d: "real", of: [["real", "Real heat"], ["ember", "Ember"], ["gold", "Gold"], ["blue", "Blue"], ["violet", "Violet"]] },
  { k: "bright", label: "Disc brightness", type: "range", d: 0.5 },
  { k: "size", label: "Size", type: "range", d: 0.5 },
  { k: "speed", label: "Speed", type: "range", d: 1, min: 0.2, max: 3, step: 0.1, show: (v) => `${v}x` },
  { k: "stars", label: "Stars", type: "range", d: 0.6 },
  { k: "doppler", label: "Brighter on one side", type: "switch", d: true, note: "Gas moving towards you shines brighter, as it really would." },
];
