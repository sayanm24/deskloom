import type { Spec } from "../spec";
export const specs: Spec[] = [
  { k: "colour", label: "Colour", type: "choice", d: "natural", of: [["natural", "Natural"], ["blue", "Deep blue"], ["gold", "Gold"]] },
  { k: "tilt", label: "Tilt", type: "range", d: 56, min: 0, max: 78, step: 1, show: (v) => `${Math.round(v)}°` },
  { k: "zoom", label: "Zoom", type: "range", d: 0.4 },
  { k: "speed", label: "Turning speed", type: "range", d: 0.5 },
  { k: "dust", label: "Dust", type: "range", d: 0.5 },
  { k: "stars", label: "Stars", type: "range", d: 0.5 },
  { k: "nova", label: "Supernovae", type: "switch", d: true, note: "Now and then a star explodes in one of the arms" },
];
