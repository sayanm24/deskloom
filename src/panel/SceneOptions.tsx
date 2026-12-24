import { useEffect, useState } from "react";
import type { Item } from "../lib/types";
import { PLACES, placeKey } from "../lib/places";
import { SPECS } from "../lib/live/opts";
import { readPack } from "../lib/live/living/pack";
import type { Spec } from "../lib/live/spec";
import { Slide, Switch } from "./ui";

const WAVE = ["Morning glass", "Silk ripples", "Long swell", "Crossing swells", "Sea breeze", "Trade wind", "Groundswell lines", "Whitecaps", "Gale", "After the storm"];
type O = [string, string];
const TIME: Record<string, O[]> = {
  peaks: [["dawn", "Dawn"], ["morning", "Morning"], ["noon", "Noon"], ["evening", "Evening"], ["dusk", "Dusk"], ["night", "Moonlight"]],
  sea: [["sunrise", "Sunrise"], ["golden", "Golden hour"], ["noon", "Noon"], ["evening", "Evening"], ["sunset", "Sunset"], ["night", "Moonlight"]],
};
TIME.cloudsea = TIME.sea;
const COUNTRIES = PLACES.map((p): O => [placeKey(p), `${p[0]}, ${p[1]}`]).sort((a, b) => a[1].localeCompare(b[1]));
const WEATHER: Record<string, string> = { lantern: "Petals and sky lanterns", moonhair: "Petals", citynight: "Drifting lights", rainwalk: "Rain" };
const pct = (v: number) => Math.round(v * 100) + "%";

/** Settings that belong to one built-in scene. */
export function SceneOptions({ item, edit }: { item: Item; edit(g: (i: Item) => void): void }) {
  // A living picture brings its own list of settings.
  const [packed, setPacked] = useState<Spec[]>([]), living = item.kind === "living" ? item.src : "";
  useEffect(() => { let on = true; setPacked([]); if (living) readPack(living).then((p) => on && setPacked(p.settings), () => {}); return () => { on = false; }; }, [living]);
  const id = item.src, specs = living ? packed : SPECS[id], o = (item.opts ?? {}) as Record<string, unknown>; if (living ? !packed.length : item.kind !== "shader" || !(id in TIME || id === "orbit" || id in WEATHER || SPECS[id]?.length)) return null;
  const set = (k: string, v: unknown) => edit((i) => { (i.opts as Record<string, unknown>)[k] = v; });
  const num = (label: string, k: string, d: number, min = 0, max = 1, step = 0.01, show: (v: number) => string = pct) => <Slide label={label} v={Number(o[k] ?? d)} min={min} max={max} step={step} set={(v) => set(k, v)} show={show(Number(o[k] ?? d))} />;
  const choose = (label: string, k: string, d: string, of: O[]) => <label className="field"><span>{label}</span><select value={String(o[k] ?? d)} onChange={(e) => set(k, e.target.value)}>{of.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>;
  const yes = (label: string, k: string, note?: string, d = true) => <Switch label={label} note={note} on={(o[k] ?? d) as boolean} set={(v) => set(k, v)} />;
  const mins = (v: number) => (v < 1 ? `${Math.round(v * 60)} s` : `${v} min`);
  if (specs) return <div className="scene-opts">{specs.filter((s) => !s.when || s.when(o)).map((s) => <div key={s.k}>{s.type === "range" ? num(s.label, s.k, s.d, s.min, s.max, s.step, s.show) : s.type === "choice" ? choose(s.label, s.k, s.d, s.of) : yes(s.label, s.k, s.note, s.d)}</div>)}</div>;
  const time = id in TIME && <>{choose("Time of day", "time", "cycle", [["cycle", "Whole day, sped up"], ["live", "Same as my clock"], ...TIME[id]])}{(o.time ?? "cycle") === "cycle" && num("One day lasts", "day", 8, 1, 60, 1, mins)}</>;
  return <div className="scene-opts">
    {id === "sea" && <>{choose("Waves", "wave", "loop", [["loop", "All ten, one after another"], ...WAVE.map((n, i): O => [String(i), n])])}{(o.wave ?? "loop") === "loop" && num("Each pattern lasts", "hold", 45, 15, 600, 15, (v) => (v < 60 ? v + " s" : +(v / 60).toFixed(1) + " min"))}</>}
    {id === "orbit" && <>{choose("View", "view", "turn", [["turn", "Turn slowly"], ["home", "Stay on my country"], ["day", "A day, sped up"], ["year", "A year, sped up"]])}{choose("My country", "country", COUNTRIES.find(([k]) => k.startsWith("Kolkata"))![0], COUNTRIES)}{(o.view ?? "turn") !== "home" && num("One turn takes", "turn", 6, 1, 60, 1, mins)}</>}
    {time}
    {id !== "orbit" && !(id in WEATHER) && (id === "cloudsea" ? num("Tall clouds", "towers", 0.7) : num("Clouds", "clouds", 0.5))}
    {id === "peaks" && <>{num("Mist", "mist", 0.6)}{num("Wind on the ridge", "wind", 0.7)}{num("Ripples", "ripple", 0.5)}{num("Snowfall", "snow", 0)}</>}
    {id === "cloudsea" && <>{num("Flight speed", "flight", 0.5)}{yes("Birds", "birds")}{yes("Airliner", "plane")}</>}
    {id === "sea" && yes("Show the pattern's name", "waveName", undefined, false)}
    {id === "orbit" && <>{num("Size", "size", 0.5)}{num("City lights", "lights", 0.6)}{num("Clouds", "clouds", 0.9)}{yes("Northern lights", "aurora")}{yes("Show the country and its time", "label")}{yes("Show where the Earth is around the Sun", "orbit")}</>}
    {id in WEATHER && <>{num("Wind", "wind", 0.55)}{num(WEATHER[id], "weather", 0.5)}{num("Depth", "amount", 0.4)}</>}
  </div>;
}
