import type { Spec } from "../spec";
const pct = (v: number) => `${Math.round(v * 100)}%`;
export const specs: Spec[] = [
  { k: "look", label: "Kind of light", type: "choice", d: "film", of: [["film", "Orange and gold"], ["gold", "Gold (171)"], ["fire", "Red-orange (304)"], ["teal", "Teal (131)"], ["violet", "Violet (211)"], ["white", "Natural white"]] },
  { k: "active", label: "Active regions", type: "range", d: 0.6, show: pct },
  { k: "erupt", label: "Eruptions", type: "range", d: 0.5, show: (v) => (v < 0.02 ? "None" : `About every ${Math.round(150 - v * 110)} s`), when: (o) => o.look !== "white" },
  { k: "zoom", label: "Zoom", type: "range", d: 1, min: 0.6, max: 1.8, step: 0.05, show: (v) => `${v}x` },
  { k: "speed", label: "Speed", type: "range", d: 1, min: 0.2, max: 3, step: 0.1, show: (v) => `${v}x` },
  { k: "bright", label: "Brightness", type: "range", d: 1, min: 0.5, max: 1.6, step: 0.05, show: pct },
];
