import type { Spec } from "../spec";
const low = (o: Record<string, unknown>) => o.view === "low";
export const specs: Spec[] = [
  { k: "view", label: "View", type: "choice", d: "wide", of: [["wide", "Whole planet"], ["low", "Low over the rings"], ["behind", "Behind the planet"]] },
  { k: "side", label: "Rings seen from", type: "choice", d: "lit", of: [["lit", "Sunlit side"], ["dark", "Shaded side"]] },
  { k: "light", label: "Sun angle", type: "range", d: 0.35 },
  { k: "size", label: "Size", type: "range", d: 0.5 },
  { k: "speed", label: "Speed", type: "range", d: 0.5 },
  { k: "ice", label: "Amount of ice", type: "range", d: 0.6, when: low },
  { k: "moons", label: "Moons", type: "switch", d: true, when: (o) => !low(o) },
  { k: "stars", label: "Stars", type: "range", d: 0.6 },
];
