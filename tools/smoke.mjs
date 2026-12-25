// Looks inside the running app through the port that smoke.ps1 opens, like a browser's developer tools.
// node tools/smoke.mjs PORT FOLDER tour|quit
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
const [port, out, what] = process.argv.slice(2), nap = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
let bad = 0;
const say = (t) => { console.log(t); appendFileSync(`${out}/log.txt`, `  ${t}\n`); }, warn = (t) => { say(t); console.log("::warning::" + t); }, fail = (t) => { bad = 1; say(t); console.log("::error::" + t); };
const pages = async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((p) => p.type === "page" && /^https?:/.test(p.url)).map((p) => ({ ...p, path: new URL(p.url).pathname }));
async function until(f, seconds) { for (let i = 0; i < seconds * 2; i++) { const v = await f().catch(() => null); if (v) return v; await nap(0.5); } return null; }

async function open(p) {
  const ws = new WebSocket(p.webSocketDebuggerUrl), waiting = new Map(), errors = new Set(); let n = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("no connection to " + p.path)); });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data), w = waiting.get(m.id);
    if (w) { waiting.delete(m.id); clearTimeout(w.timer); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
    if (m.method === "Runtime.exceptionThrown") errors.add(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.add(m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.add(m.params.entry.text + " " + (m.params.entry.url ?? ""));
  };
  // Without a graphics card a page can be very slow, so be patient but never wait forever.
  const send = (method, params = {}) => new Promise((ok, no) => { const id = ++n; waiting.set(id, { ok, no, timer: setTimeout(() => { waiting.delete(id); no(new Error(`${p.path}: ${method} took too long`)); }, 150000) }); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (js) => { const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const shot = async (name) => { try { writeFileSync(`${out}/${name}.png`, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64")); } catch (e) { warn(`No picture of ${name}: ${e.message}`); } };
  await send("Runtime.enable"); await send("Log.enable");
  return { run, shot, errors, app: (cmd, args = {}) => run(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`), close: () => ws.close() };
}
const panel = () => until(async () => (await pages()).find((p) => /^\/(index\.html)?$/.test(p.path)), 60);

/** Our own GitHub: the real list of releases, with a sample video and a sample zip added to the newest one. */
async function feed() {
  const at = "http://127.0.0.1:9477", here = (n) => readFileSync(new URL(n, import.meta.url)), files = { "blue-hour.wallpaper.mp4": here("sample.mp4"), "samples.wallpaper.zip": here("sample.zip"), "broken.wallpaper.mp4": Buffer.from("not a video") };
  const list = await (await fetch("https://api.github.com/repos/sayanm24/deskloom/releases?per_page=30", { headers: process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {} })).json();
  if (!Array.isArray(list)) throw new Error("GitHub gave no list of releases");
  for (const r of list) r.assets = r.assets.filter((a) => !a.name.includes(".wallpaper."));
  list[0].assets.push(...Object.entries(files).map(([name, b]) => ({ name, size: b.length, browser_download_url: `${at}/${name}`, digest: "sha256:" + createHash("sha256").update(b).digest("hex"), updated_at: "2026-12-26T00:00:00Z" })));
  const s = createServer((q, a) => { const b = q.url === "/api" ? JSON.stringify(list) : files[q.url.slice(1)]; a.writeHead(b ? 200 : 404).end(b); });
  await new Promise((ok) => s.listen(9477, "127.0.0.1", ok)); return s;
}
/** One click on "Update wallpapers" has to bring the video and the zip, play the video without sound, and never bring back a removed one. */
async function fetched(w) {
  const click = async () => { await w.run(`[...document.querySelectorAll("nav [role=tab]")].find((t) => t.textContent.startsWith("Updates")).click(), new Promise((ok) => setTimeout(ok, 1500))`); await w.run(`[...document.querySelectorAll("button")].find((b) => b.textContent === "Update wallpapers").click()`); await nap(1); return until(() => w.run(`[...document.querySelectorAll("button")].some((b) => b.textContent === "Update wallpapers" && !b.disabled) && [...document.querySelectorAll("p.hint[role=status]")].map((p) => p.textContent).find((t) => /library now|newest ones|broken|could not/i.test(t))`), 120); };
  const said = await click(); say(`Update wallpapers: ${said}`); await w.shot("updates-wallpapers"); await nap(2);
  let c = (await w.app("get_state")).config; const got = c.library.filter((i) => i.kind === "video" && i.opts?.pack);
  if (got.map((i) => i.name).sort().join() !== "Blue Hour,Slow Colours") return fail(`The published wallpapers did not arrive: ${got.map((i) => i.name).join() || "none"}`);
  if (!/broken\.wallpaper\.mp4/.test(said)) fail("It did not say that a file is broken.");
  const one = got.find((i) => i.name === "Blue Hour"), before = { ...c.screens }; for (const m of (await w.app("get_state")).monitors) c.screens[m.key] = one.id; await w.app("save_config", { config: c });
  const q = await open((await pages()).find((x) => x.path === "/wall.html")), look = `(() => { const v = [...document.querySelectorAll("video")].pop(); return v && v.readyState > 1 ? { t: v.currentTime, muted: v.muted, w: v.videoWidth } : null; })()`, a = await until(() => q.run(look), 60); await nap(1.3); const b = await q.run(look);
  if (!a || !b || a.t === b.t) fail("The fetched video does not play on the desktop."); else say(`The fetched video plays, ${b.w} wide, ${b.muted ? "without sound" : "WITH SOUND"}`); if (b && !b.muted) fail("A fetched video starts with sound."); q.close();
  c = (await w.app("get_state")).config; c.library = c.library.filter((i) => i.id !== one.id); c.screens = before; await w.app("save_config", { config: c }); await nap(2);
  const again = await click(); say(`Again: ${again}`); if ((await w.app("get_state")).config.library.some((i) => i.name === "Blue Hour")) fail("A removed wallpaper came back.");
}

/** Counts what a page draws. A picture would need more time than a PC without a graphics card has. */
const count = `(() => { if (window.__drawn !== undefined) { window.__drawn = 0; return; } window.__drawn = 0; for (const k of ["drawArrays", "drawArraysInstanced", "drawElements"]) { const f = WebGL2RenderingContext.prototype[k]; WebGL2RenderingContext.prototype[k] = function (...a) { window.__drawn++; return f.apply(this, a); }; } })()`;

/** Turns a trail and a click effect on, moves and clicks the real mouse, and looks whether something is drawn. */
async function trail(w) {
  const s = await w.app("get_state"); Object.assign(s.config.extras.trail, { kind: "comet", click: "ripple" }); await w.app("save_config", { config: s.config });
  const at = await until(async () => (await pages()).find((x) => x.path === "/trail.html"), 40), note = await w.run(`document.querySelector(".toast")?.textContent ?? ""`);
  if (!at) return fail(`The trail window never opened. ${note}`);
  const t = await open(at); await nap(4); await until(() => t.run(`document.readyState === "complete" && !!document.getElementById("c")`), 60); await t.run(count);
  const ps = `Add-Type -Name M -Namespace U -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, int e);'; 'moving'; $i = 0; $end = (Get-Date).AddSeconds(300); while ((Get-Date) -lt $end) { $i++; $s = if (($i % 80) -lt 40) { 14 } else { -14 }; [U.M]::mouse_event(1, $s, [int]($s / 2), 0, 0); if ($i % 30 -eq 0) { [U.M]::mouse_event(32, 0, 0, 0, 0); [U.M]::mouse_event(64, 0, 0, 0, 0) }; Start-Sleep -Milliseconds 12 }`;
  await w.app("control", { action: "pause" }); // PowerShell needs a minute to start while everything is drawn without a graphics card
  const p = spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], { windowsHide: true }), told = []; for (const o of [p.stdout, p.stderr]) o.on("data", (d) => told.push(String(d).trim())); p.on("exit", (c) => told.push(`ended ${c}`));
  const drawn = await until(async () => (await t.run("window.__drawn")) === undefined ? t.run(count).then(() => false) : t.run("window.__drawn > 60"), 240); await w.app("control", { action: "pause" }); if (!drawn) say(`Mouse helper: ${told.join(" | ").slice(0, 600)}; drawn ${await t.run("window.__drawn")}`); p.kill();
  if (!drawn) fail("The trail draws nothing."); else say("The trail and click effects draw.");
  for (const e of t.errors) fail(`Trail: ${e}`); t.close();
}

/** Clicks a wallpaper and "Set as desktop" like a person would, then checks that it soon moves on the desktop. */
async function choose(w, name) {
  const click = (n) => w.run(`[...document.querySelectorAll(".tile .face")].find((b) => b.textContent.startsWith("${n}")).click()`), main = `document.querySelector(".use .main")`, toast = `document.querySelector(".toast")?.textContent ?? ""`;
  const wall = await open((await pages()).find((x) => x.path === "/wall.html")), layers = () => wall.run(`document.querySelectorAll("#stage canvas").length`);
  await w.run(`document.querySelectorAll("nav [role=tab]")[0].click()`); await nap(1); await click(name);
  await w.run(`window.__said = [], new MutationObserver(() => { const t = ${toast}; if (t && window.__said.at(-1)?.[1] !== t) window.__said.push([performance.now(), t]); }).observe(document.body, { subtree: true, childList: true, characterData: true })`);
  const early = await until(async () => (await layers()) > 1, 60); say(early ? `${name} was made ready on the desktop while it was only a preview.` : `${name} was not made ready early.`); await nap(6);
  await w.run(`window.__at = performance.now(), ${main}.click()`); const said = await until(() => w.run(`window.__said.find((x) => x[0] > window.__at && x[1].startsWith("${name}"))?.map((x, i) => (i ? x : (x - window.__at) / 1000))`), 300);;
  if (!said) { fail(`${name} never started on the desktop.`); for (const e of wall.errors) fail(e); } else say(`${said[0].toFixed(1)} s after the click: ${said[1]}`);
  await wall.run(count); await nap(8); const n = await wall.run("window.__drawn"); if (n > 5) say(`${name} moves (${n} drawing steps in 8 s).`); else fail(`${name} stands still.`);
  await click("Northern ridge"); await nap(3); await w.run(`${main}.click()`); await nap(6); wall.close();
}

async function tour() {
  const server = await feed().catch((e) => (warn(`No test server: ${e.message}`), null));
  const p = await panel(); if (!p) return fail("The panel never opened.");
  const w = await open(p), tabs = await until(() => w.run(`[...document.querySelectorAll("nav [role=tab]")].map((t) => t.firstChild.textContent)`).then((t) => t.length && t), 60);
  if (!tabs) { await w.shot("panel-empty"); fail("The panel opened but stayed empty."); for (const e of w.errors) fail(e); return; }
  for (const [i, t] of tabs.entries()) {
    const size = await w.run(`document.querySelectorAll("nav [role=tab]")[${i}].click(), new Promise((ok) => setTimeout(() => ok(document.querySelector("main")?.innerText.length ?? 0), 4000))`).catch((e) => (warn(e.message), 1));
    if (!size) fail(`The ${t} tab is empty.`); await w.shot(`tab-${i + 1}-${t.toLowerCase()}`); if (t !== "Updates") continue;
    await w.run(`[...document.querySelectorAll(".up-now .use button")].find((b) => b.textContent.startsWith("Check"))?.click()`);
    const said = await until(() => w.run(`document.querySelector(".jump.checking") ? "" : document.querySelector(".up-say").innerText.replace(/\\s+/g, " ")`), 60);
    say(`Update check: ${said}`); await w.shot(`tab-${i + 1}-${t.toLowerCase()}-checked`);
  }
  const s = await w.app("get_state"); writeFileSync(`${out}/state.json`, JSON.stringify({ ...s, config: undefined }, null, 1)); say(`Version ${s.version}, ${s.monitors.length} screen(s), notice: ${s.notice ?? "none"}`); if (s.notice) warn(s.notice);
  // The heavy first wallpaper has been seen; now a light one, with the pet and "Start with Windows" on.
  s.config.extras.pet = s.config.settings.autostart = true; for (const m of s.monitors) s.config.screens[m.key] = "b-aurora"; Object.assign(s.config.settings, { fps: 24, quality: 0.5 }); // no graphics card here
  await w.app("save_config", { config: s.config }); await nap(8);
  if (server) await fetched(w).catch((e) => fail(`Update wallpapers: ${e.message}`));
  await choose(w, "Spiral galaxy");
  await trail(w);
  const all = await pages(); say("Pages: " + all.map((x) => x.path).join(", "));
  if (!all.some((x) => x.path === "/wall.html")) fail("There is no wallpaper window."); if (!all.some((x) => x.path === "/pet.html")) fail("The pet did not open.");
  for (const [i, x] of all.filter((x) => /wall|pet/.test(x.path)).entries()) {
    try { const q = await open(x), name = x.path.slice(1, -5) + "-" + i; say(`${x.path}: ${await q.run(`document.querySelectorAll("canvas,svg,video,img").length + " pictures, text: " + document.body.innerText.trim().slice(0, 160).replace(/\\s+/g, " ")`)}`); await q.shot(name); for (const e of q.errors) warn(`${x.path}: ${e}`); q.close(); } catch (e) { warn(e.message); }
  }
  for (const e of w.errors) warn(`Panel: ${e}`); w.close(); server?.closeAllConnections(); server?.close();
}

if (!globalThis.WebSocket) { warn("Node 22 or newer is needed to look inside the app."); process.exit(0); }
try {
  if (what === "tour") await tour();
  else if (what === "trail") await trail(await open(await panel()));
  else { const p = await panel(); if (!p) throw new Error("no panel"); const w = await open(p); await Promise.race([w.app("control", { action: "quit" }).catch(() => {}), nap(3)]); }
} catch (e) { fail(`Could not look inside the app: ${e.message}`); }
process.exit(bad);
