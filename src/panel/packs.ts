import { invoke } from "../lib/api";
import type { Config, Item } from "../lib/types";

export interface Got { id: string; name: string; group: string | null; key: string; src: string; thumb: string; kind?: "video"; error?: string }
export const folderOf = (i: Item) => i.src.split(/[\\/]/).slice(-2)[0];

/** Puts unpacked living pictures and videos in the library. One that is already here is replaced in place, with its settings kept. */
export function keep(save: (f: (c: Config) => void) => void, good: Got[]): Item | null {
  const old: string[] = []; let last: Item | null = null;
  save((c) => { for (const g of good) { const x = c.library.find((i) => i.kind === (g.kind ?? "living") && g.key && i.opts?.pack === g.key), own = g.kind ? { pack: g.key } : { group: g.group, pack: g.key }; if (x) { old.push(folderOf(x)); Object.assign(x, { name: g.name, src: g.src, thumb: g.thumb, opts: { ...x.opts, ...own } }); last = x; } else c.library.push((last = { id: g.id, name: g.name, kind: g.kind ?? "living", src: g.src, thumb: g.thumb, rot: true, opts: g.kind ? { ...own, quiet: true } : own })); } });
  if (old.length) setTimeout(() => invoke("delete_assets", { names: old }), 4000);
  return last;
}
