import type { Spec } from "../spec";
export const specs: Spec[] = [
  { k: "travel", label: "Travel through", type: "switch", d: false, note: "A slow trip to the other sky and back, again and again." },
  { k: "every", label: "Time for one trip", type: "range", d: 3, min: 1.5, max: 10, step: 0.5, show: (v) => `${v} min`, when: (o) => o.travel === true },
  { k: "sky", label: "Cloud on the other side", type: "choice", d: "amber", of: [["amber", "Amber"], ["rose", "Rose"], ["teal", "Teal"], ["violet", "Violet"]] },
  { k: "size", label: "Size", type: "range", d: 0.5 },
  { k: "speed", label: "Speed", type: "range", d: 1, min: 0.2, max: 3, step: 0.1, show: (v) => `${v}x` },
  { k: "stars", label: "Stars", type: "range", d: 0.6 },
  { k: "rim", label: "Light at the edge", type: "range", d: 0.5 },
];
