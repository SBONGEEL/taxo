// يلتقط صورَ الخريطة للّوحة الخامسة بمتصفّح Edge بلا واجهة (CDP خامّ)، ويكتب الإحداثيّاتِ المُسقَطة لكلِّ صورة في out/data2.json.
// الاستعمال: node shot2.mjs [أسماء…]  — الاسم: theme-view[-k]
import http from "node:http";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, ""));
  if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
}).listen(9488, "127.0.0.1");

const PORT = 9478;
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(root, "prof")}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 60 && !ver; i++) { await sleep(500); try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch {} }
if (!ver) { console.log("no browser"); edge.kill(); process.exit(1); }
const dataFile = path.join(root, "out", "data2.json");
const DATA = existsSync(dataFile) ? JSON.parse(readFileSync(dataFile, "utf8")) : {};

async function shot(name, w, h) {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } if (d.method === "Runtime.consoleAPICalled") console.log("  page:", d.params.args.map((a) => a.value).join(" ")); };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => rej(new Error("timeout " + method)), 45000); });
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: `http://127.0.0.1:9488/map2.html#${name}` });
  let ready = false;
  for (let i = 0; i < 90 && !ready; i++) { await sleep(500); const r = await send("Runtime.evaluate", { expression: "document.title" }); ready = r.result?.result?.value === "READY"; }
  await sleep(1200);
  const d = await send("Runtime.evaluate", { expression: "JSON.stringify(window.DATA||null)", returnByValue: true });
  DATA[name] = JSON.parse(d.result.result.value);
  const img = await send("Page.captureScreenshot", { format: "webp", quality: 82 });
  writeFileSync(path.join(root, "out", `m2-${name}.webp`), Buffer.from(img.result.data, "base64"));
  console.log(name, ready ? "ready" : "TIMEOUT", Math.round(img.result.data.length * 0.75 / 1024) + "KB");
  ws.close();
  await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`);
}
const all = ["light-card", "dark-card", "light-route-0", "dark-route-0", "light-scene-0", "dark-scene-0", "light-scene-1", "dark-scene-1", "light-scene-2", "dark-scene-2"];
const want = process.argv.slice(2).length ? process.argv.slice(2) : all;
try {
  for (const n of want) { const sc = n.includes("scene"); await shot(n, 430, sc ? 540 : 600); }
} catch (e) { console.log("ERR", String(e)); }
writeFileSync(dataFile, JSON.stringify(DATA));
edge.kill();
server.close();
process.exit(0);
