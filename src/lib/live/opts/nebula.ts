import type { Spec } from "../spec";
export const specs: Spec[] = [
  { k: "colour", label: "Colours", type: "choice", d: "hubble", of: [["hubble", "Teal and gold"], ["webb", "Blue and amber"], ["red", "Natural red"], ["violet", "Violet"]] },
  { k: "pillars", label: "Pillars", type: "range", d: 0.5, show: (v) => (v < 0.25 ? "Few" : v > 0.75 ? "Many" : "Some") },
  { k: "dust", label: "Dust thickness", type: "range", d: 0.5 },
  { k: "speed", label: "Flight speed", type: "range", d: 0.5 },
  { k: "stars", label: "Stars", type: "range", d: 0.5 },
  { k: "rays", label: "Light rays", type: "range", d: 0.5 },
  { k: "bright", label: "Brightness", type: "range", d: 0.5 },
];
