// يصوّر صفحةً محلّيّة واحدة (من مجلّد c7 عبر /local/…، أو أيَّ عنوانٍ على الخادم المحلّيّ) بمتصفّح Edge بلا واجهة.
// الاستعمال: node page.mjs <مسار نسبيّ من c7 أو /p/…> <out.png> [عرض] [ارتفاع] [dsf] [--eval=تعبير يُطبع]
import http from "node:http";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const base = path.resolve(here, "..");
const scratch = path.resolve(base, "..");
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".json": "application/json" };
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const ev = (process.argv.find((a) => a.startsWith("--eval=")) || "").slice(7);
const [rel, out, w = "1200", h = "800", dsf = "1"] = args;
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const p = path.join(scratch, decodeURIComponent(u.pathname).replace(/^\/+/, ""));
  if (!p.startsWith(scratch) || !existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": mime[path.extname(p)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(p));
}).listen(9591, "127.0.0.1");
const PORT = 9581;
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(here, "prof-page")}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 60 && !ver; i++) { await sleep(500); try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch {} }
try {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } if (d.method === "Runtime.consoleAPICalled") console.log("  page:", d.params.args.map((a) => a.value).join(" ")); };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: +dsf, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:9591/${rel.replace(/^\/+/, "")}` });
  let ready = false;
  for (let i = 0; i < 120 && !ready; i++) { await sleep(400); const r = await send("Runtime.evaluate", { expression: "document.readyState==='complete'&&[].slice.call(document.images).every(function(i){return i.complete})&&(document.title!=='loading')", returnByValue: true }); ready = r.result?.result?.value === true; }
  await sleep(700);
  if (ev) { const r = await send("Runtime.evaluate", { expression: ev, returnByValue: true, awaitPromise: true }); console.log(typeof r.result?.result?.value === "string" ? r.result.result.value : JSON.stringify(r.result?.result?.value ?? r.result)); }
  if (out && out !== "-") { const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); writeFileSync(path.resolve(out), Buffer.from(shot.result.data, "base64")); console.log("saved", out); }
  ws.close();
} finally { edge.kill(); server.close(); }
process.exit(0);
