import type { Spec } from "../spec";
const pct = (v: number) => `${Math.round(v * 100)}%`;
export const specs: Spec[] = [
  { k: "spin", label: "Spin speed", type: "range", d: 1, min: 0.25, max: 4, step: 0.25, show: (v) => `${(9 / v).toFixed(v > 1 ? 1 : 0)} s a turn${v > 2 ? ", flashes" : ""}` },
  { k: "calm", label: "Soft beat", type: "switch", d: true, note: "Keeps the picture from flashing as a beam passes. Fast spins without it can bother people sensitive to flashing." },
  { k: "beam", label: "Beam brightness", type: "range", d: 1, min: 0, max: 2, step: 0.05, show: pct },
  { k: "lines", label: "Magnetic field lines", type: "range", d: 0.7, show: (v) => (v < 0.02 ? "Off" : pct(v)) },
  { k: "tint", label: "Nebula colour", type: "choice", d: "crab", of: [["crab", "Orange and teal"], ["rose", "Rose and violet"], ["ember", "Gold and red"], ["ice", "Ice blue"], ["aurora", "Green"]] },
  { k: "neb", label: "Nebula amount", type: "range", d: 0.7, show: pct },
  { k: "zoom", label: "Zoom", type: "range", d: 1, min: 0.6, max: 3, step: 0.05, show: (v) => `${v}x` },
];
