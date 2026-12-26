import { useEffect, useRef, useState, type ReactNode } from "react";
import { invoke, listen } from "../lib/api";
import { keep, type Got } from "./packs";
import { useApp } from "./store";
import { Group, Switch } from "./ui";

interface Release { version: string; date: string; notes: string; page: string; size: number; sha: string }
export interface Status { phase: "idle" | "checking" | "current" | "found" | "downloading" | "ready" | "installing" | "failed"; here: string; checked: number; done: number; fresh: boolean; show?: boolean; releases: string; next: Release | null; older: Release[]; trouble: { stage: "check" | "get" | "install"; text: string; page: boolean } | null }

export function useUpdates(open: () => void) {
  const [u, set] = useState<Status>();
  useEffect(() => {
    invoke<Status>("update_status").then((s) => { set(s); if (s.show || s.fresh) open(); });
    const un = [listen<Status>("update", set), listen<number>("update-done", (done) => set((x) => x && { ...x, done })), listen("show-updates", open)];
    return () => { un.forEach((x) => x.then((f) => f())); };
  }, []);
  return u;
}
const web = (url: string) => invoke("open_url", { url });
const mb = (n: number) => (n / 1048576).toFixed(1);
const day = (d: string) => { const t = new Date(d); return isNaN(+t) ? "" : t.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: d.length === 10 ? "UTC" : undefined }); };
function when(ms: number) {
  const t = new Date(ms), n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 864e5), at = " at " + t.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return (n === 0 ? "today" : n === 1 ? "yesterday" : "on " + day(t.toISOString())) + at;
}

const inline = (s: string) => s.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s<>)]+)/).map((x, i): ReactNode => {
  if (i % 2 === 0) return x; if (x.startsWith("**")) return <b key={i}>{x.slice(2, -2)}</b>; if (x[0] === "`") return <code key={i}>{x.slice(1, -1)}</code>;
  const l = x.match(/^\[(.+)\]\((.+)\)$/), url = l ? l[2] : x; return <button key={i} className="link" onClick={() => web(url)}>{l ? l[1] : x.slice(8)}</button>;
});
/** Headings, lists, bold, code and links become React elements. Everything else, HTML too, stays plain text. */
function Notes({ text }: { text: string }) {
  const out: { k: "h" | "p" | "li"; t: string }[] = []; let open = false;
  for (const l of text.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    if (!l.trim() || /^\W*Full Changelog/i.test(l)) { open = false; continue; }
    const h = l.match(/^\s*#+\s+(.+)/), li = l.match(/^\s*(?:[-*+]|\d+[.)])\s+(.+)/);
    if (h) out.push({ k: "h", t: h[1] }); else if (li) out.push({ k: "li", t: li[1] }); else if (open) out[out.length - 1].t += " " + l.trim(); else out.push({ k: "p", t: l.trim() });
    open = !h;
  }
  const parts: ReactNode[] = [];
  for (let i = 0; i < out.length; i++) {
    const { k, t } = out[i]; if (k !== "li") { parts.push(k === "h" ? <h3 key={i}>{inline(t)}</h3> : <p key={i}>{inline(t)}</p>); continue; }
    const from = i; while (out[i + 1]?.k === "li") i++; parts.push(<ul key={from}>{out.slice(from, i + 1).map((x, n) => <li key={n}>{inline(x.t)}</li>)}</ul>);
  }
  return <div className="notes">{parts.length ? parts : <p>Nothing was written down for this version.</p>}</div>;
}

/** "about 20 seconds left", from the speed since the download began. */
function useLeft(u: Status) {
  const s = useRef({ t: 0, d: 0 }), on = u.phase === "downloading", total = u.next?.size ?? 0;
  if (!on) s.current.t = 0; else if (!s.current.t) s.current = { t: performance.now(), d: u.done };
  const t = (performance.now() - s.current.t) / 1000, left = ((total - u.done) * t) / (u.done - s.current.d);
  if (!on || t < 1.5 || !isFinite(left)) return ""; if (left > 90) return `, about ${Math.round(left / 60)} minutes left`;
  return left < 5 ? ", a few seconds left" : `, about ${Math.ceil(left / 5) * 5} seconds left`;
}

/** New wallpapers don't need a new DeskLoom: from its releases on GitHub, or from a pack that was downloaded. */
function Fresh() {
  const { save } = useApp(), [waiting, setWaiting] = useState<string[]>([]), [said, say] = useState(""), [busy, setBusy] = useState(false), [p, setP] = useState<{ at: number; of: number; done: number; total: number } | null>(null);
  useEffect(() => { const u = listen<typeof p>("wallpapers", setP); return () => { u.then((f) => f()); }; }, []);
  useEffect(() => { invoke<{ waiting: string[] }>("update_wallpapers", { look: true }).then((r) => setWaiting(r.waiting)); }, []);
  const go = async () => {
    setBusy(true); say(""); invoke("update_check"); // new live wallpapers come inside a repaired DeskLoom, shown above
    const { got, trouble } = await invoke<{ got: Got[]; trouble: string }>("update_wallpapers", { look: false }), good = got.filter((g) => !g.error), n = good.length; if (n) keep(save, good); setWaiting([]); setBusy(false); setP(null);
    say([n ? `${good.slice(0, 3).map((g) => g.name).join(", ")}${n > 3 ? ` and ${n - 3} more are` : n > 1 ? " are" : " is"} in your library now.` : trouble ? "" : "All your wallpapers are the newest ones.", trouble, ...got.map((g) => g.error)].filter(Boolean).join(" "));
  };
  return <Group title="Wallpapers">
    <div className="use"><button className={waiting.length ? "main" : ""} disabled={busy} onClick={go}>{busy ? p ? `Getting ${p.at} of ${p.of}, ${Math.min(99, Math.floor(p.done / Math.max(1, p.total) * 100))}% of ${Math.max(1, Math.round(p.total / 1048576))} MB` : "Looking…" : "Update wallpapers"}</button></div>
    <p className="hint" role="status">{said || (waiting.length ? `A newer ${waiting.slice(0, 3).join(", ")} is waiting in your downloads.` : "Gets new and newer wallpapers from GitHub and from packs you downloaded. Your settings stay, and wallpapers you removed don't come back.")}</p>
  </Group>;
}

export function Updates({ u }: { u: Status }) {
  const { cfg, save } = useApp(), { phase, next, here, trouble } = u, s = cfg.settings.updates, left = useLeft(u);
  // Said once: the news stays on this page until it is left, and never comes back by itself.
  const [fresh] = useState(u.fresh); useEffect(() => { if (u.fresh) invoke("update_seen"); }, [u.fresh]);
  const news = fresh && !next && (phase === "idle" || phase === "current"), mine = u.older.find((r) => r.version === here), top = next ?? mine, busy = phase === "checking" || phase === "downloading" || phase === "installing";
  const last = u.checked ? `Last checked ${when(u.checked)}.` : "Not checked yet.", noSum = phase === "found" && !next?.sha;
  const page = <button className="main" onClick={() => web(next?.page ?? u.releases)}>Open the release page</button>, check = (t: string, main = false) => <button className={main ? "main" : ""} disabled={busy} onClick={() => invoke("update_check")}>{t}</button>, get = (t: string, main = true) => <button className={main ? "main" : ""} onClick={() => invoke("update_get")}>{t}</button>;
  const again = (main: boolean) => trouble?.stage === "check" || !next ? check("Check again", main) : get("Download again", main);
  const fix = !!next && next.version === here;
  const [title, line, acts]: [string, ReactNode, ReactNode] =
    phase === "checking" ? ["Looking for a newer version", "Asking GitHub.", check("Checking…")]
    : phase === "found" ? noSum ? ["A new version is here", "GitHub lists no checksum for this version, so DeskLoom can't tell whether the file is intact and won't install it for you. You can get it from the release page.", <>{page}{check("Check now")}</>]
      : [fix ? `${here} has been repaired` : "A new version is here", fix ? `The number is the same, but wallpapers or features in it are newer than yours. ${last}` : `Released ${day(next!.date)}. ${last}`, <>{get(`Download ${mb(next!.size)} MB`)}{check("Check now")}</>]
    : phase === "downloading" ? [`Downloading version ${next!.version}`, <span className="count">{mb(u.done)} of {mb(next!.size)} MB{left}</span>, <button onClick={() => invoke("update_cancel")}>Cancel</button>]
    : phase === "ready" ? [`Version ${next!.version} is ready`, "The file is the same as the one on GitHub. DeskLoom closes, a small window shows the progress, and the new version opens by itself. Your wallpapers and settings stay as they are.", <button className="main" onClick={() => invoke("update_install")}>Install and restart</button>]
    : phase === "installing" ? [`Installing version ${next?.version}`, "DeskLoom closes now. The new version opens by itself.", null]
    : phase === "failed" && trouble ? [{ check: "The check did not work", get: "The download stopped", install: "The update was not installed" }[trouble.stage], trouble.text, trouble.page ? <>{page}{again(false)}</> : again(true)]
    : news ? [`DeskLoom is now ${here}`, "The update is done. Here is what changed.", check("Check now")]
    : phase === "current" ? ["You have the newest version", last, check("Check now")] : [`You have DeskLoom ${here}`, last, check("Check now", true)];
  return <div className="updates">
    <div className="up-now">
      <div className={"jump " + phase} aria-hidden style={{ fontSize: (here + (next?.version ?? "")).length > 12 ? 36 : undefined }}><b>{here}</b>{((next && !fix) || busy) && <i style={{ "--p": phase === "downloading" ? u.done / next!.size : phase === "ready" || phase === "installing" ? 1 : 0 } as never} />}{next && !fix ? <b className="to">{next.version}</b> : null}</div>
      <div className="up-say"><div role="status"><h1>{title}</h1></div><p>{line}</p></div>
      {acts && <div className="use">{acts}</div>}
      <Fresh />
      <Group title="Looking for updates">
        <Switch label="Check automatically" note="Shortly after DeskLoom starts, then once a day." on={s.auto} set={(v) => save((c) => { c.settings.updates.auto = v; })} />
        <Switch label="Tell me on the desktop" note="One Windows message for each new version, and a note on the tray icon." on={s.notify} set={(v) => save((c) => { c.settings.updates.notify = v; })} />
        <p className="hint">The only thing sent is a normal request to GitHub. Nothing is downloaded or installed until you click.</p>
      </Group>
    </div>
    <div className="up-notes">
      {top && <section key={top.version}><header><h2>{next ? fix ? "What's in " : "What's new in " : "What's in "}{top.version}</h2><span>{day(top.date)}</span></header><Notes text={top.notes} /></section>}
      {u.older.length > (next ? 0 : 1) && <><h2>Earlier versions</h2>{u.older.filter((r) => r !== top).map((r) => <details key={r.version}><summary><b>{r.version}</b>{r.version === here && <em>You have this one</em>}<span>{day(r.date)}</span></summary><Notes text={r.notes} /></details>)}</>}
      <button className="link" onClick={() => web(u.releases)}>All versions on GitHub</button>
    </div>
  </div>;
}
