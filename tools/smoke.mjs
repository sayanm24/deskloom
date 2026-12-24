// Looks inside the running app through the port that smoke.ps1 opens, like a browser's developer tools.
// node tools/smoke.mjs PORT FOLDER tour|quit
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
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
  const send = (method, params = {}) => new Promise((ok, no) => { const id = ++n; waiting.set(id, { ok, no, timer: setTimeout(() => { waiting.delete(id); no(new Error(`${p.path}: ${method} took too long`)); }, 60000) }); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (js) => { const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const shot = async (name) => { try { writeFileSync(`${out}/${name}.png`, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64")); } catch (e) { warn(`No picture of ${name}: ${e.message}`); } };
  await send("Runtime.enable"); await send("Log.enable");
  return { run, shot, errors, app: (cmd, args = {}) => run(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`), close: () => ws.close() };
}
const panel = () => until(async () => (await pages()).find((p) => /^\/(index\.html)?$/.test(p.path)), 60);

/** Clicks a wallpaper and "Set as desktop" like a person would, then checks that it soon moves on the desktop. */
async function choose(w, name) {
  const click = (n) => w.run(`[...document.querySelectorAll(".tile .face")].find((b) => b.textContent.startsWith("${n}")).click()`), main = `document.querySelector(".use .main")`, toast = `document.querySelector(".toast")?.textContent ?? ""`;
  const wall = await open((await pages()).find((x) => x.path === "/wall.html")), layers = () => wall.run(`document.querySelectorAll("#stage canvas").length`);
  await w.run(`document.querySelectorAll("nav [role=tab]")[0].click()`); await nap(1); await click(name);
  await w.run(`window.__said = [], new MutationObserver(() => { const t = ${toast}; if (t && window.__said.at(-1)?.[1] !== t) window.__said.push([performance.now(), t]); }).observe(document.body, { subtree: true, childList: true, characterData: true })`);
  const early = await until(async () => (await layers()) > 1, 60); say(early ? `${name} was made ready on the desktop while it was only a preview.` : `${name} was not made ready early.`); await nap(6);
  await w.run(`window.__at = performance.now(), ${main}.click()`); const said = await until(() => w.run(`window.__said.find((x) => x[0] > window.__at && x[1].startsWith("${name}"))?.map((x, i) => (i ? x : (x - window.__at) / 1000))`), 90);
  if (!said) { fail(`${name} never started on the desktop.`); for (const e of wall.errors) fail(e); } else say(`${said[0].toFixed(1)} s after the click: ${said[1]}`);
  await wall.shot("chosen-1"); await nap(8); await wall.shot("chosen-2");
  if (readFileSync(`${out}/chosen-1.png`).equals(readFileSync(`${out}/chosen-2.png`))) fail(`${name} stands still.`); else say(`${name} moves.`);
  await click("Northern ridge"); await nap(3); await w.run(`${main}.click()`); await nap(6); wall.close();
}

async function tour() {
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
  await choose(w, "Lantern festival");
  const all = await pages(); say("Pages: " + all.map((x) => x.path).join(", "));
  if (!all.some((x) => x.path === "/wall.html")) fail("There is no wallpaper window."); if (!all.some((x) => x.path === "/pet.html")) fail("The pet did not open.");
  for (const [i, x] of all.filter((x) => /wall|pet/.test(x.path)).entries()) {
    try { const q = await open(x), name = x.path.slice(1, -5) + "-" + i; say(`${x.path}: ${await q.run(`document.querySelectorAll("canvas,svg,video,img").length + " pictures, text: " + document.body.innerText.trim().slice(0, 160).replace(/\\s+/g, " ")`)}`); await q.shot(name); for (const e of q.errors) warn(`${x.path}: ${e}`); q.close(); } catch (e) { warn(e.message); }
  }
  for (const e of w.errors) warn(`Panel: ${e}`); w.close();
}

if (!globalThis.WebSocket) { warn("Node 22 or newer is needed to look inside the app."); process.exit(0); }
try {
  if (what === "tour") await tour();
  else { const p = await panel(); if (!p) throw new Error("no panel"); const w = await open(p); await Promise.race([w.app("control", { action: "quit" }).catch(() => {}), nap(3)]); }
} catch (e) { fail(`Could not look inside the app: ${e.message}`); }
process.exit(bad);
