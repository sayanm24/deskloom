// The see-through page over one monitor. pointer.rs tells it where the mouse is; while nothing moves it draws nothing.
import { invoke, listen, type State } from "./lib/api";
import { Trails } from "./lib/trails";
import type { Config } from "./lib/types";

const cv = document.getElementById("c") as HTMLCanvasElement, fx = new Trails(cv), set = (c: Config) => fx.set(c.extras.trail);
const fit = () => { fx.scale = devicePixelRatio; fx.fit(Math.round(innerWidth * devicePixelRatio), Math.round(innerHeight * devicePixelRatio)); };
fit(); addEventListener("resize", fit);
invoke<State>("get_state").then((s) => set(s.config)); listen<Config>("config", set);
// x, y in real pixels of this monitor; b is the mouse button that went down, or -1.
let was = 0; listen<[number, number, number]>("mouse", ([x, y, b]) => { const t = performance.now(); if (t - was > 600) fx.lift(); was = t; fx.move(x, y); if (b >= 0) fx.click(x, y, b); });
