import type { Spec } from "../spec";
export const specs: Spec[] = [
  { k: "view", label: "View", type: "choice", d: "whole", of: [["whole", "Whole planet"], ["close", "Close over the storms"], ["night", "Night side"]] },
  { k: "speed", label: "Speed", type: "range", d: 0.5 },
  { k: "light", label: "Sun angle", type: "range", d: 0.35 },
  { k: "size", label: "Size", type: "range", d: 0.5 },
  { k: "rich", label: "Colour strength", type: "range", d: 0.5 },
  { k: "moons", label: "Moons", type: "switch", d: true },
  { k: "storms", label: "Lightning and polar lights", type: "switch", d: true },
];
