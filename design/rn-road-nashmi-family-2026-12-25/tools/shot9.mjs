// مصوِّرٌ محلّيّ للّوحة التاسعة: يخدم ملفّات project والأصول بمعرّفاتها، ويصوّر كلَّ ورقةٍ بمتصفّح Edge بلا واجهة.
// الاستعمال: node shot9.mjs <ملف.dc.html|all> [مقياس=0.5]
import http from "node:http";
import { readFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", process.env.TAXO_CANVAS || "canvas9");
const proj = path.join(root, "project"), assets = path.join(root, "assets"), shots = path.join(root, "shots");
mkdirSync(shots, { recursive: true });
const blobmap = JSON.parse(readFileSync(path.join(root, "blobmap.json"), "utf8"));
const canvas = JSON.parse(readFileSync(path.join(proj, "canvas.json"), "utf8"));
const mime = { ".html": "text/html; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".js": "text/javascript" };
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (code, type, body) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
  if (u.pathname.startsWith("/_blob/")) {
    const f = blobmap[u.pathname.slice(7)];
    const p = f && path.join(assets, f);
    if (!p || !existsSync(p)) { console.log("  ! أصلٌ غائب", u.pathname); return send(404, "text/plain", ""); }
    return send(200, mime[path.extname(p)], readFileSync(p));
  }
  if (u.pathname.startsWith("/p/")) {
    const p = path.join(proj, decodeURIComponent(u.pathname.slice(3)));
    if (!p.startsWith(proj) || !existsSync(p)) return send(u.pathname.endsWith("support.js") ? 200 : 404, "text/javascript", "");
    return send(200, mime[path.extname(p)] || "application/octet-stream", readFileSync(p));
  }
  send(404, "text/plain", "");
});

const run = (file, scale) =>
  new Promise((resolve) => {
    const b = canvas.boards[file];
    const out = path.join(shots, file.replace(".dc.html", "") + ".png");
    const prof = path.join(root, "prof-" + process.pid + "-" + file.replace(/\W/g, ""));
    const args = ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", `--user-data-dir=${prof}`, `--force-device-scale-factor=${scale}`, `--window-size=${b.w},${b.h}`, "--virtual-time-budget=6000", `--screenshot=${out}`, `http://127.0.0.1:${server.address().port}/p/${file}`];
    const c = spawn(EDGE, args, { stdio: "ignore" });
    const t = setTimeout(() => c.kill(), 60000);
    c.on("exit", () => { clearTimeout(t); try { rmSync(prof, { recursive: true, force: true }); } catch {} console.log(existsSync(out) ? "✓" : "✗", out); resolve(); });
  });

server.listen(0, "127.0.0.1", async () => {
  const want = process.argv[2] || "all";
  const scale = process.argv[3] || "0.5";
  const files = want === "all" ? canvas.order : want.split(",");
  for (const f of files) await run(f, scale);
  server.close();
});
