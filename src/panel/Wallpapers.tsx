import { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { inTauri, invoke, url } from "../lib/api";
import { loadImage, mount } from "../lib/wallpaper";
import { groupOf, itemFor, uid, type Item, type Kind } from "../lib/types";
import { useApp } from "./store";
import { Group, Pick, Switch } from "./ui";

const TW = 384, TH = 216;
/** The library folder that holds an imported pack. */
const folderOf = (i: Item) => i.src.split(/[\\/]/).slice(-2)[0];
/** Renders one frame off screen: small for the library, full size for the lock screen. */
export const thumb = (item: Item) => still(item, TW, TH);
export async function still(item: Item, w: number, hh: number): Promise<string> {
  const d = document.createElement("div"); d.style.cssText = `position:fixed;left:-9999px;top:0;width:${w}px;height:${hh}px`; document.body.append(d);
  const h = mount(d, item, { fit: "cover", fps: 1, quality: 1 / devicePixelRatio, volume: 0, muted: true, preview: true });
  try {
    await Promise.race([h.ready, new Promise((_, no) => setTimeout(() => no(new Error("This file took too long to open.")), 15000))]);
    if (h.el instanceof HTMLVideoElement && h.el.duration > 2) { const v = h.el; v.pause(); await new Promise<void>((ok) => { v.onseeked = () => ok(); v.currentTime = Math.min(v.duration * 0.2, 5); setTimeout(ok, 2500); }); }
    return await h.snapshot(w, hh);
  } finally { h.destroy(); d.remove(); }
}

const ours = (p: Waiting) => /[\\/]DeskLoom[^\\/]*\.zip$/i.test(p.path);
const added = (): string[] => { try { return JSON.parse(localStorage.getItem("packs-added") ?? "[]"); } catch { return []; } };
interface Waiting { rev?: string; path: string; folder: string; inside: { key: string; name: string }[] }
export function Wallpapers() {
  const { cfg, mons, screen, save, say, preview, setPreview } = useApp(), [tab, setTab] = useState<"all" | "real" | "space" | "anime" | "art" | "mine">("all"), [site, setSite] = useState(""), [busy, setBusy] = useState(0), [over, setOver] = useState(false);
  const current = itemFor(cfg, screen)?.id, n = cfg.library.filter((i) => i.rot).length;
  const shown = preview && cfg.library.some((i) => i.id === preview) ? preview : current, list = cfg.library.filter((i) => tab === "all" || groupOf(i) === tab);

  useEffect(() => { // first start: draw pictures for the built-in wallpapers, one at a time
    let stop = false;
    (async () => { for (const i of cfg.library.filter((x) => !x.thumb && x.kind !== "web")) { if (stop) return; const t = await thumb(i).catch(() => ""); if (t && !stop) save((c) => { const x = c.library.find((y) => y.id === i.id); if (x) x.thumb = t; }); } })();
    return () => { stop = true; };
  }, []);

  /** A zip with living pictures. One that is already here is updated in place, with its settings kept. */
  const unpack = async (path: string): Promise<[string, "anime" | "mine"] | null> => {
    setBusy((b) => b + 1);
    try {
      const got = await invoke<{ id: string; name: string; group: string | null; key: string; src: string; thumb: string; error?: string }[]>("import_pack", { path }), good = got.filter((g) => !g.error), old: string[] = []; let last: Item | null = null;
      save((c) => { for (const g of good) { const x = c.library.find((i) => i.kind === "living" && g.key && i.opts.pack === g.key), own = { group: g.group, pack: g.key }; if (x) { old.push(folderOf(x)); Object.assign(x, { name: g.name, src: g.src, thumb: g.thumb, opts: { ...x.opts, ...own } }); last = x; } else c.library.push((last = { id: g.id, name: g.name, kind: "living", src: g.src, thumb: g.thumb, rot: true, opts: own })); } });
      if (old.length) setTimeout(() => invoke("delete_assets", { names: old }), 4000);
      say(got.find((g) => g.error)?.error ?? (good.length > 1 ? `${good.length} living pictures are in your library.` : `${good[0].name} is in your library.`));
      return last && [(last as Item).id, groupOf(last) === "anime" ? "anime" : "mine"];
    } catch (e) { say(e instanceof Error ? e.message : String(e)); return null; } finally { setBusy((b) => b - 1); }
  };
  const add = async (paths: string[]) => {
    const found = await invoke<{ path: string; kind: Kind | "pack" | ""; name: string }[]>("inspect_paths", { paths }); let last = "";
    const bad = found.filter((f) => !f.kind); if (bad.length) say(`Skipped ${bad.length} file${bad.length > 1 ? "s" : ""}. DeskLoom plays MP4, WebM, MOV, pictures, GIFs, HTML pages and wallpaper packs.`);
    for (const f of found) {
      if (f.kind === "pack") { const id = await unpack(f.path); if (id) { setPreview(id[0]); setTab(id[1]); } continue; }
      if (!f.kind || cfg.library.some((i) => i.src === f.path)) continue; setBusy((b) => b + 1);
      const item: Item = { id: uid("i"), name: f.name, kind: f.kind, src: f.path, thumb: "", rot: true, opts: {} };
      try { if (f.kind !== "web") item.thumb = await thumb(item); save((c) => { c.library.push(item); }); last = item.id; } catch (e) { say(`${f.name}: ${(e as Error).message}`); }
      setBusy((b) => b - 1);
    }
    if (last) { setPreview(last); setTab("mine"); }
  };
  useEffect(() => {
    if (!inTauri) return;
    const u = getCurrentWebview().onDragDropEvent((e) => { const t = e.payload.type; setOver(t === "enter" || t === "over"); if (e.payload.type === "drop") add(e.payload.paths); });
    return () => { u.then((f) => f()); };
  });
  // A pack that was just downloaded is offered here, so nobody has to look for the file.
  const [packs, setPacks] = useState<Waiting[]>([]), [no, setNo] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("packs-no") ?? "[]"); } catch { return []; } });
  useEffect(() => { const f = () => invoke<Waiting[]>("find_packs").then((p) => setPacks(p ?? []), () => {}); f(); addEventListener("focus", f); return () => removeEventListener("focus", f); }, []);
  const have = new Set(cfg.library.map((i) => i.opts?.pack).filter(Boolean)), offers = packs.map((p) => ({ ...p, inside: p.inside.filter((x) => !have.has(x.key)) })).filter((p) => p.inside.length && !no.includes(p.path)).sort((a, b) => b.inside.length - a.inside.length), offer = offers.find((p) => !ours(p) || added().includes(p.path + "|" + p.rev));
  const later = () => { const n = [...no, ...offers.map((p) => p.path)]; setNo(n); try { localStorage.setItem("packs-no", JSON.stringify(n.slice(-40))); } catch { /* asked again next time */ } };
  // Packs made for DeskLoom ("DeskLoom ….zip") are added by themselves: once per file, so a wallpaper the user removes stays away. A newer file updates the wallpapers in place.
  const adding = useRef(false), auto = packs.find((p) => ours(p) && !no.includes(p.path) && !added().includes(p.path + "|" + p.rev));
  useEffect(() => {
    if (!auto || adding.current) return;
    adding.current = true;
    try { localStorage.setItem("packs-added", JSON.stringify([...added(), auto.path + "|" + auto.rev].slice(-200))); } catch { adding.current = false; return; }
    unpack(auto.path).then((id) => { if (id) setTab(id[1]); }).finally(() => { adding.current = false; setPacks((p) => [...p]); });
  }, [auto?.path, auto?.rev, packs]);
  const browse = async () => { const p = await open({ multiple: true, filters: [{ name: "Wallpapers", extensions: ["mp4", "webm", "mov", "m4v", "gif", "jpg", "jpeg", "png", "webp", "avif", "bmp", "html", "htm", "zip"] }] }); if (p) add(Array.isArray(p) ? p : [p]); };
  const folder = async () => { const p = await open({ directory: true }); if (typeof p === "string") { const f = await invoke<string[]>("list_folder", { path: p }); f.length ? add(f) : say("No pictures or videos were found in that folder."); } };
  useEffect(() => { // Ctrl+V: a picture copied in a browser lands straight in the library
    const f = async (e: ClipboardEvent) => {
      const b = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/")); if (!b || (e.target as HTMLElement).closest?.("input")) return; e.preventDefault(); setBusy((n) => n + 1);
      try { const id = uid("p"), i = await loadImage(URL.createObjectURL(b)), c = document.createElement("canvas"); c.width = i.width; c.height = i.height; c.getContext("2d")!.drawImage(i, 0, 0); const src = await invoke<string>("save_asset", { name: id + "-picture.jpg", data: c.toDataURL("image/jpeg", 0.95).split(",")[1] }), item: Item = { id, name: "Pasted picture", kind: "image", src, thumb: "", rot: true, opts: {} }; item.thumb = await thumb(item); save((x) => { x.library.push(item); }); setPreview(id); setTab("mine"); if (i.width < 1200) say(`This picture is only ${i.width} pixels wide, so it may look soft. Open the full-size version before copying.`); } catch (x) { say((x as Error).message); } finally { setBusy((n) => n - 1); }
    }; addEventListener("paste", f); return () => removeEventListener("paste", f);
  });
  const addSite = () => {
    let u = site.trim(); if (!u) return; if (!/^https?:\/\//.test(u)) u = "https://" + u;
    try { const h = new URL(u).hostname.replace(/^www\./, ""), id = uid("i"); save((c) => { c.library.push({ id, name: h, kind: "web", src: u, thumb: "", rot: true, opts: {} }); }); setPreview(id); setTab("mine"); setSite(""); } catch { say("That web address doesn't look right."); }
  };
  const remove = (i: Item) => {
    save((c) => { c.library = c.library.filter((x) => x.id !== i.id); for (const k in c.screens) if (c.screens[k] === i.id) delete c.screens[k]; });
    const own = [i.src, i.opts?.depth ?? ""].map((p) => p.split(/[\\/]/).pop()!).filter((n) => n.startsWith(i.id + "-")); if (i.kind === "living") own.push(folderOf(i)); if (own.length) invoke("delete_assets", { names: own });
  };
  return <>
    <Group title="Your wallpapers" side={<div className="side"><button className="quiet" onClick={folder}>Add folder</button><button className="main" onClick={browse}>Add files</button></div>}>
      <Pick<"all" | "real" | "space" | "anime" | "art" | "mine"> label="Show" v={tab} set={setTab} of={[["all", "All"], ["real", "Realistic"], ["space", "Space"], ["anime", "Anime"], ["art", "Abstract"], ["mine", "Yours"]]} />
      {offer && <div className="found" role="status"><div><b>{offer.inside.length > 1 ? `${offer.inside.length} living pictures are waiting` : `${offer.inside[0].name} is waiting`}</b><p>{offer.folder ? `Found in your ${offer.folder} folder` : "Found on this PC"}{offer.inside.length > 1 && `: ${offer.inside.slice(0, 3).map((x) => x.name).join(", ")}${offer.inside.length > 3 ? ` and ${offer.inside.length - 3} more` : ""}`}</p></div><button className="quiet" onClick={later}>Not now</button><button className="main" disabled={busy > 0} onClick={() => add([offer.path])}>{busy > 0 ? "Adding…" : offer.inside.length > 1 ? "Add them" : "Add it"}</button></div>}
      <div className={"grid" + (over ? " drop" : "")}>
        {list.map((i) => <div key={i.id} className={"tile" + (i.id === shown ? " on" : "")}>
          <button className="face" onClick={() => setPreview(i.id)} aria-pressed={i.id === shown} style={i.thumb ? { backgroundImage: `url("${url(i.thumb)}")` } : undefined}>{!i.thumb && <em>{i.kind === "web" ? "Web page" : ""}</em>}<span>{i.name}{(i.id === current || i.id === cfg.lock) && <small>{[i.id === current && "Desktop", i.id === cfg.lock && "Lock screen"].filter(Boolean).join(" and ")}</small>}</span></button>
          <div className="acts"><button aria-pressed={i.rot} title={i.rot ? "In rotation" : "Not in rotation"} aria-label={`Rotate ${i.name}`} onClick={() => save((c) => { const x = c.library.find((y) => y.id === i.id)!; x.rot = !x.rot; })}><svg viewBox="0 0 16 16"><path d="M3 6.500A5 5 0 0 1 12.500 5M13 2v3.500H9.500M13 9.500A5 5 0 0 1 3.500 11M3 14v-3.500h3.500" /></svg></button>
            <button title="Remove from library" aria-label={`Remove ${i.name}`} disabled={cfg.library.length < 2} onClick={() => remove(i)}><svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" /></svg></button></div>
        </div>)}
        {busy > 0 && <div className="tile wait">Adding {busy}…</div>}
      </div>
      {tab === "mine" && !list.length && !busy && <p className="hint">Nothing of yours yet. Add files, or copy a picture in your browser and press Ctrl+V here.</p>}
      <p className="hint">Click one to preview it, then choose where it goes. From Pinterest: open the pin, copy the image, and press Ctrl+V here. A zip with living pictures can be added or dropped here too. Your original files are never moved or deleted.</p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); addSite(); }}><input aria-label="Web address" placeholder="Use a website, e.g. example.com" value={site} onChange={(e) => setSite(e.target.value)} /><button disabled={!site.trim()}>Add website</button></form>
    </Group>
    <Group title="Rotation">
      <Switch label="Change wallpaper automatically" note={`${n} in rotation`} on={cfg.playlist.on} set={(v) => save((c) => { c.playlist.on = v; })} />
      {cfg.playlist.on && <><Pick label="Every" v={String(cfg.playlist.minutes)} set={(v) => save((c) => { c.playlist.minutes = +v; })} of={[["5", "5 min"], ["15", "15 min"], ["30", "30 min"], ["60", "1 hour"], ["360", "6 hours"], ["1440", "Day"]]} />
        <Switch label="Shuffle" on={cfg.playlist.shuffle} set={(v) => save((c) => { c.playlist.shuffle = v; })} /></>}
      {mons.length > 1 && <Switch label="Stretch one wallpaper across all screens" on={cfg.span} set={(v) => save((c) => { c.span = v; })} />}
    </Group>
  </>;
}
