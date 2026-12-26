// How long each live wallpaper needs until it moves, with the shader compiler that Windows uses.
// node tools/start-times.mjs [BROWSER] [scene,scene]   (Vite must run on port 1420)
import { spawn } from "node:child_process"; import { mkdtempSync, existsSync } from "node:fs"; import { tmpdir } from "node:os";
const win = process.platform === "win32", exe = process.argv[2] || ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(existsSync), dir = mkdtempSync(tmpdir() + "/st-"), nap = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
const list = (process.argv[3] || "incursion,peaks,sea,cloudsea,orbit,blackhole,wormhole,galaxy,nebula,saturn,jupiter,sun,pulsar,lantern").split(",");
const b = spawn(exe, ["--headless=new", "--no-first-run", "--no-sandbox", "--ignore-gpu-blocklist", win ? "--use-angle=d3d11-warp" : "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-watchdog", "--remote-debugging-port=9444", "--user-data-dir=" + dir, "about:blank"], { stdio: "ignore" });
const page = async () => { for (let i = 0; i < 60; i++) { try { return await (await fetch("http://127.0.0.1:9444/json/new?http://localhost:1420/tools/start-times.html", { method: "PUT" })).json(); } catch { await nap(0.5); } } };
const p = await page(), ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise((ok) => (ws.onopen = ok)); let n = 0; const w = new Map(); ws.onmessage = ({ data }) => { const m = JSON.parse(data); w.get(m.id)?.(m.result ?? m); };
const run = async (e, s = 240) => { const id = ++n; const r = await Promise.race([new Promise((ok) => { w.set(id, ok); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression: e, awaitPromise: true, returnByValue: true } })); }), nap(s).then(() => ({ result: { value: "too slow" } }))]); return r.exceptionDetails ? r.exceptionDetails.exception?.description : r.result?.value; };
while (!(await run("window.ok"))) await nap(0.5);
console.log(await run("gpu()"));
for (const s of list) for (const again of [0, 1]) { const r = await run(`time("${s}")`); console.log(again ? "  again" : s.padEnd(10), typeof r === "object" ? `moving after ${r.drawn} ms, longest freeze ${r.stall} ms, programs ${r.progs.join(" ")} ${r.err}` : r); if (r === "too slow") break; }
b.kill(); process.exit(0);
