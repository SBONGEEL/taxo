// مصوِّرُ اللوحة السابعة: يخدم ملفّات project/*.dc.html محلّيّاً مع مشغِّلها، ويصوّر أوراقاً فيها كلُّ حالةٍ × لغتَين، لكلِّ مقاسٍ ولون.
// الاستعمال: node shoot.mjs <ملفّ|all> [مقاس: s|l|m|all] [لون: light|dark|all] [حالات مفصولة بفاصلة] [--one]
import http from "node:http";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const base = path.resolve(here, "..");
const scratch = path.resolve(base, "..");
const proj = path.join(base, "project");
const shots = path.join(base, "shots");
mkdirSync(shots, { recursive: true });
const blobmap = JSON.parse(readFileSync(path.join(here, "blobmap.json"), "utf8"));
const artDir = path.join(scratch, "claude-0/a/00000000-0000-0000-0000-000000000000/scratchpad/artifact-files/03e5f2da-2b4a-48cd-8b10-01e03cdc20a2");
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".json": "application/json" };

const SIZES = { s: [360, 740], m: [390, 844], l: [430, 932] };
const STATES = {
  Rider: { home: { stage: "home" }, svc: { stage: "home", svcSheet: true }, dest: { stage: "home", sheet: true }, confirm: { stage: "confirm" }, ask: { stage: "confirm", ask: true }, search: { stage: "search" }, found: { stage: "found" } },
  Captain: { off: { stage: "off" }, ask: { stage: "off", ask: true }, on: { stage: "on" }, req: { stage: "req" }, acc: { stage: "acc" } },
};

function blob(id) {
  if (blobmap[id]) { const p = path.isAbsolute(blobmap[id]) ? blobmap[id] : path.join(scratch, blobmap[id]); if (existsSync(p)) return p; }
  for (const ext of [".webp", ".png", ".svg", ".jpg"]) { const p = path.join(artDir, id + ext); if (existsSync(p)) return p; }
  for (const ext of [".webp", ".png", ".svg", ".jpg"]) { const p = path.join(base, "assets", id + ext); if (existsSync(p)) return p; }
  return null;
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (code, type, body) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
  if (u.pathname.startsWith("/_blob/")) {
    const p = blob(u.pathname.slice(7));
    if (!p) { console.log("  ! أصلٌ غائب", u.pathname); return send(404, "text/plain", ""); }
    return send(200, mime[path.extname(p)] || "application/octet-stream", readFileSync(p));
  }
  if (u.pathname === "/p/support.js") return send(200, mime[".js"], readFileSync(path.join(here, "support.js")));
  if (u.pathname.startsWith("/local/")) {
    const p = path.join(base, decodeURIComponent(u.pathname.slice(7)));
    if (!p.startsWith(base) || !existsSync(p)) return send(404, "text/plain", "");
    return send(200, mime[path.extname(p)] || "application/octet-stream", readFileSync(p));
  }
  if (u.pathname.startsWith("/p/")) {
    const p = path.join(proj, decodeURIComponent(u.pathname.slice(3)));
    if (!p.startsWith(proj) || !existsSync(p)) return send(404, "text/plain", "");
    if (!p.endsWith(".dc.html")) return send(200, mime[path.extname(p)] || "application/octet-stream", readFileSync(p));
    let html = readFileSync(p, "utf8");
    const init = u.searchParams.get("s") || "{}";
    html = html.replace(/this\.state = (\{[^\n]*\});/, "this.state = Object.assign($1, window.__t7 || {});");
    // المؤقِّتات تُجمَّد في التصوير كي لا تتبدّل الحالةُ والإعلانُ تحت الكاميرا
    html = html.replace("</head>", `<script>window.__t7=${init};(function(){var si=window.setInterval;window.setInterval=function(f,ms){return ms>=1000?0:si.apply(window,arguments)};var st=window.setTimeout;window.setTimeout=function(f,ms){return ms>=1500?0:st.apply(window,arguments)};})();</script></head>`);
    return send(200, mime[".html"], html);
  }
  if (u.pathname === "/sheet") {
    const file = u.searchParams.get("file"), w = +u.searchParams.get("w"), h = +u.searchParams.get("h"), dark = u.searchParams.get("dark") === "1";
    const kind = file.startsWith("Rider") ? "Rider" : "Captain";
    const only = (u.searchParams.get("states") || "").split(",").filter(Boolean);
    const langs = (u.searchParams.get("langs") || "ar,fr").split(",");
    const extra = JSON.parse(u.searchParams.get("x") || "{}");
    const names = Object.keys(STATES[kind]).filter((n) => !only.length || only.includes(n));
    let cells = "";
    for (const lang of langs) for (const n of names) {
      const st = Object.assign({}, STATES[kind][n], { fr: lang === "fr", dark }, extra);
      cells += `<figure><figcaption>${file.replace(".dc.html", "")} · ${n} · ${lang} · ${w}×${h} · ${dark ? "dark" : "light"}</figcaption><iframe data-n="${n}-${lang}" width="${w}" height="${h}" src="/p/${file}?s=${encodeURIComponent(JSON.stringify(st))}"></iframe></figure>`;
    }
    return send(200, mime[".html"], `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#6b7280;font:12px system-ui;display:grid;grid-template-columns:repeat(${names.length},${w}px);gap:14px;padding:14px;width:max-content}figure{margin:0}figcaption{color:#fff;height:18px;white-space:nowrap;overflow:hidden}iframe{border:0;display:block;background:#000}</style>${cells}`);
  }
  send(404, "text/plain", "");
}).listen(9589, "127.0.0.1");

const args = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith("--"));
const pos = args.filter((a) => !a.startsWith("--"));
const ALL = ["Rider-V1", "Rider-V2", "Rider-V3", "Captain-V1", "Captain-V2", "Captain-V3"];
const files = !pos[0] || pos[0] === "all" ? ALL : pos[0].split(",");
const sizes = !pos[1] || pos[1] === "all" ? ["s", "l"] : pos[1].split(",");
const themes = !pos[2] || pos[2] === "all" ? ["light", "dark"] : pos[2].split(",");
const states = pos[3] && pos[3] !== "all" ? pos[3] : "";
const langs = pos[4] || "ar,fr";
const xtra = (flags.find((f) => f.startsWith("--x=")) || "").slice(4);
const tag = (flags.find((f) => f.startsWith("--tag=")) || "").slice(6);
const dsf = +((flags.find((f) => f.startsWith("--dsf=")) || "--dsf=1.5").slice(6));

const PORT = 9579;
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(here, "prof")}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 60 && !ver; i++) { await sleep(500); try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch {} }
if (!ver) { console.log("no browser"); edge.kill(); process.exit(1); }

// الفاحصُ الآليّ داخل كلِّ إطار: نصٌّ مقطوع، عنصرٌ خارج الشاشة، وأزرارٌ متداخلة
const CHECK = `(function(){
  var out=[];
  document.querySelectorAll('iframe').forEach(function(f){
    var d=f.contentDocument,w=f.contentWindow,W=f.clientWidth,H=f.clientHeight,name=f.dataset.n,r=[];
    if(!d||!d.body){out.push(name+': لا مستند');return;}
    var root=d.querySelector('.v1,.v2,.v3,.k1');
    if(!root){out.push(name+': لم يُركَّب');return;}
    var vis=function(e){var c=w.getComputedStyle(e);if(c.visibility==='hidden'||c.display==='none'||+c.opacity<0.05)return false;var b=e.getBoundingClientRect();if(b.width<2||b.height<2)return false;
      for(var p=e.parentElement;p&&p!==d.body;p=p.parentElement){var pc=w.getComputedStyle(p);if(+pc.opacity<0.05||pc.visibility==='hidden')return false;var pb=p.getBoundingClientRect();if(pc.overflow!=='visible'&&(pb.height<2||pb.width<2))return false;}return true;};
    var txt=function(e){return (e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,34);};
    var tag=function(e){return e.tagName.toLowerCase()+(e.className&&e.className.baseVal===undefined?'.'+String(e.className).trim().split(/\\s+/).join('.'):'');};
    root.querySelectorAll('*').forEach(function(e){
      if(!vis(e))return;
      var own=false;for(var i=0;i<e.childNodes.length;i++){if(e.childNodes[i].nodeType===3&&e.childNodes[i].textContent.trim())own=true;}
      var c=w.getComputedStyle(e),b=e.getBoundingClientRect();
      if(own&&c.overflow!=='visible'&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2))r.push('مقطوع '+tag(e)+' «'+txt(e)+'» '+e.scrollWidth+'>'+e.clientWidth+' / '+e.scrollHeight+'>'+e.clientHeight);
      if(own&&((b.left<-1&&b.right>4)||(b.right>W+1&&b.left<W-4))&&b.top<H&&b.bottom>0){var clipped=false;for(var p=e.parentElement;p&&p!==root;p=p.parentElement){var pc=w.getComputedStyle(p);if(pc.overflowX!=='visible'){var pb=p.getBoundingClientRect();if(pb.left>=-1&&pb.right<=W+1){clipped=true;break;}}}
        r.push((clipped?'مقصوصٌ بأبيه ':'خارج الشاشة ')+tag(e)+' «'+txt(e)+'» '+Math.round(b.left)+'..'+Math.round(b.right));}
    });
    var bs=[].slice.call(root.querySelectorAll('button,a[href]')).filter(vis).map(function(e){return {e:e,b:e.getBoundingClientRect()};}).filter(function(o){if(!(o.b.top<H&&o.b.bottom>0))return false;var t=d.elementFromPoint(o.b.left+o.b.width/2,o.b.top+o.b.height/2);return !!t&&(o.e===t||o.e.contains(t));});
    for(var i=0;i<bs.length;i++)for(var j=i+1;j<bs.length;j++){var a=bs[i],b=bs[j];if(a.e.contains(b.e)||b.e.contains(a.e))continue;
      var ox=Math.min(a.b.right,b.b.right)-Math.max(a.b.left,b.b.left),oy=Math.min(a.b.bottom,b.b.bottom)-Math.max(a.b.top,b.b.top);
      if(ox>3&&oy>3){var top=d.elementFromPoint(Math.max(a.b.left,b.b.left)+ox/2,Math.max(a.b.top,b.b.top)+oy/2);r.push('تداخل '+tag(a.e)+' «'+txt(a.e)+'» × '+tag(b.e)+' «'+txt(b.e)+'» '+Math.round(ox)+'×'+Math.round(oy));}}
    // نصٌّ مقطوعٌ بثلاث نقاط أو بسطرٍ واحدٍ مخفيِّ الفائض (ولو كان النصُّ في حفيد)
    root.querySelectorAll('*').forEach(function(e){
      var c=w.getComputedStyle(e);if(c.overflowX==='visible'||!vis(e))return;
      if((c.textOverflow==='ellipsis'||c.whiteSpace==='nowrap')&&e.scrollWidth>e.clientWidth+1&&txt(e)&&e.clientWidth<W-8&&!e.querySelector('button,img,svg'))r.push('نقاط/قصّ '+tag(e)+' «'+txt(e)+'» '+e.scrollWidth+'>'+e.clientWidth);
    });
    // نصّان ظاهران يتراكبان
    var ts=[];root.querySelectorAll('*').forEach(function(e){
      if(!vis(e))return;for(var i=0;i<e.childNodes.length;i++){var n=e.childNodes[i];if(n.nodeType!==3||!n.textContent.trim())continue;var rg=d.createRange();rg.selectNodeContents(n);var b=rg.getBoundingClientRect();if(b.width<2||b.height<2||b.bottom<0||b.top>H||b.right<0||b.left>W)continue;
        var t=d.elementFromPoint(b.left+b.width/2,b.top+b.height/2);if(!t||!(t===e||e.contains(t)||t.contains(e)))continue;ts.push({e:e,b:b,s:n.textContent.trim().slice(0,24)});}
    });
    for(var i=0;i<ts.length;i++)for(var j=i+1;j<ts.length;j++){var a=ts[i],b=ts[j];if(a.e===b.e||a.e.contains(b.e)||b.e.contains(a.e))continue;
      var ox=Math.min(a.b.right,b.b.right)-Math.max(a.b.left,b.b.left),oy=Math.min(a.b.bottom,b.b.bottom)-Math.max(a.b.top,b.b.top);
      if(ox>2&&oy>3)r.push('نصّان متراكبان «'+a.s+'» × «'+b.s+'» '+Math.round(ox)+'×'+Math.round(oy));}
    var imgs=[].slice.call(d.images).filter(function(i){return !i.complete||!i.naturalWidth;}).length;if(imgs)r.push('صورٌ لم تُحمَّل: '+imgs);
    out.push(name+(r.length?':\\n    '+r.join('\\n    '):': ✓'));
  });
  return out.join('\\n');
})()`;

async function sheet(file, sz, theme) {
  const [w, h] = SIZES[sz];
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  const kind = file.startsWith("Rider") ? "Rider" : "Captain";
  const n = states ? states.split(",").length : Object.keys(STATES[kind]).length;
  const rows = langs.split(",").length;
  const pw = n * w + (n + 1) * 14, ph = rows * (h + 18) + (rows + 1) * 14;
  await send("Emulation.setDeviceMetricsOverride", { width: pw, height: ph, deviceScaleFactor: dsf, mobile: false });
  const q = `file=${file}.dc.html&w=${w}&h=${h}&dark=${theme === "dark" ? 1 : 0}&states=${states}&langs=${langs}${xtra ? "&x=" + encodeURIComponent(xtra) : ""}`;
  await send("Page.navigate", { url: `http://127.0.0.1:9589/sheet?${q}` });
  for (let i = 0; i < 40; i++) {
    await sleep(400);
    const r = await send("Runtime.evaluate", { expression: `[].slice.call(document.querySelectorAll('iframe')).every(function(f){var d=f.contentDocument;return d&&d.readyState==='complete'&&d.querySelector('.v1,.v2,.v3,.k1')&&[].slice.call(d.images).every(function(i){return i.complete})&&(!d.fonts||d.fonts.status==='loaded')})&&document.querySelectorAll('iframe').length>0`, returnByValue: true });
    if (r.result && r.result.result && r.result.result.value === true) break;
  }
  await sleep(1900);
  const chk = await send("Runtime.evaluate", { expression: CHECK, returnByValue: true });
  const shot = await send("Page.captureScreenshot", { format: "png" });
  const name = `${file}-${sz}-${theme}${tag ? "-" + tag : ""}`;
  writeFileSync(path.join(shots, name + ".png"), Buffer.from(shot.result.data, "base64"));
  const rep = chk.result && chk.result.result ? chk.result.result.value : JSON.stringify(chk);
  console.log(`== ${name} (${pw}×${ph})\n  ` + String(rep).split("\n").join("\n  "));
  ws.close();
  await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`).catch(() => {});
  return `== ${name}\n${rep}\n`;
}

let report = "";
try {
  for (const f of files) for (const sz of sizes) for (const th of themes) report += await sheet(f, sz, th);
  writeFileSync(path.join(shots, `report${tag ? "-" + tag : ""}.txt`), report);
} finally { edge.kill(); server.close(); }
process.exit(0);
