export type Kind = "video" | "image" | "web" | "scene" | "shader";
export interface Filter { hue?: number; sat?: number; bright?: number; contrast?: number; blur?: number }
export type Motion = "none" | "sway" | "orbit" | "breathe" | "drift";
export type Particles = "none" | "snow" | "rain" | "petals" | "embers" | "fireflies" | "dust" | "bubbles";
export interface Opts {
  filter?: Filter; rate?: number; audio?: boolean;
  depth?: string; amount?: number; focus?: number; motion?: Motion; speed?: number;
  follow?: boolean; [k: string]: unknown; particles?: Particles; density?: number; beat?: number; shimmer?: number;
}
export interface Item { id: string; name: string; kind: Kind; src: string; thumb: string; rot: boolean; opts: Opts }
export type WidgetType = "clock" | "weather" | "news" | "todo" | "visualizer" | "calendar" | "countdown" | "note" | "photo" | "system" | "music" | "hello";
export interface Widget { id: string; type: WidgetType; screen: string; x: number; y: number; scale: number; color: string; style?: string;
  color2?: string; h24?: boolean; seconds?: boolean; date?: boolean; glow?: number; tz?: string; text?: string; target?: string; image?: string }
export interface Track { on: boolean; strength: number; smooth: number; invert: boolean; x: boolean; y: boolean; desktopOnly: boolean }
export interface Todo { id: string; text: string; done: boolean }
export interface CursorImg { rgba: string; size: number; hx: number; hy: number }
export interface Config {
  library: Item[]; seen: string[]; lock: string; screens: Record<string, string>; span: boolean; fit: "cover" | "contain" | "fill";
  widgets: Widget[]; todos: Todo[];
  playlist: { on: boolean; minutes: number; shuffle: boolean };
  extras: { taskbarVolume: boolean; taskbarIcons: boolean; pet: boolean; petColor: string; petPos: [number, number] | null; petKind: string; petName: string; petShowName: boolean; petDesk: "none" | "keyboard" | "laptop" | "gaming"; petFace: boolean; petAccent: string; petFeelings: boolean; petPatience: number; petTired: string; petWoken: string; petNap: number; petStream: boolean; petStreamKeys: boolean; petMouse: boolean; petExact: boolean; petLeft: string; petRight: string; petSize: number; cursor: { arrow: CursorImg; hand: CursorImg; label: string } | null };
  settings: {
    pause: "maximized" | "fullscreen" | "never"; battery: boolean; muted: boolean; volume: number; fps: number; quality: number;
    autostart: boolean; lockSync: boolean; hotkeys: { next: string; pause: string; mute: string };
    weather: { city: string; lat: number; lon: number }; newsUrl: string; motion: Track;
  };
}
export interface Mon { key: string; x: number; y: number; w: number; h: number; scale: number; primary: boolean }
export const itemFor = (c: Config, key: string) => c.library.find((i) => i.id === c.screens[key]) ?? c.library[0];
export const uid = (p: string) => p + "-" + Math.random().toString(36).slice(2, 9);
export const petCfg = (c: Config) => { const e = c.extras; return { kind: e.petKind, color: e.petColor, name: e.petName, showName: e.petShowName, desk: e.petDesk, face: e.petFace, accent: e.petAccent, feelings: e.petFeelings, patience: e.petPatience, tired: e.petTired, woken: e.petWoken, nap: e.petNap, mouse: e.petMouse, left: e.petLeft, right: e.petRight }; };
const ANIME = ["summer", "crossing", "lanterns", "sakura", "rooftop"], REALISTIC = ["sea", "cloudsea", "orbit", "peaks"];
export const groupOf = (i: Item) => !i.id.startsWith("b-") ? "mine" : ANIME.includes(i.id.slice(2)) || i.id.startsWith("b-art-") ? "anime" : REALISTIC.includes(i.id.slice(2)) ? "real" : "art";
