// يقصّ ورقةً شفّافة الخلفيّة (بعد إزالة الخلفيّة) إلى صورٍ منفصلة بالمكوّنات المتّصلة: كلُّ قطعةٍ للخانة التي فيها مركزُها.
// الاستعمال: node slice3.mjs <sheet.png نسبيّ من c7> <أعمدة> <صفوف> <أسماء,بفواصل> <مجلّد الإخراج نسبيّ من c7> [أقصى ضلع=0 بلا تصغير] [--check=ورقة فحص.png]
import http from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const base = path.resolve(here, "..");
const pos = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const [sheet, cols, rows, names, outDir, maxSide = "0"] = pos;
const NAMES = names.split(",");
mkdirSync(path.join(base, outDir), { recursive: true });
const PAGE = `<!doctype html><meta charset="utf-8"><title>loading</title><script>
const NAMES=${JSON.stringify(NAMES)},C=${+cols},R=${+rows},MAX=${+maxSide};
const img=new Image();img.onload=()=>{
  const W=img.width,H=img.height,c=document.createElement('canvas');c.width=W;c.height=H;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);
  const p=x.getImageData(0,0,W,H).data,N=W*H,lab=new Int32Array(N).fill(-1),cw=W/C,ch=H/R,comps=[];
  const on=(i)=>p[i*4+3]>10;
  for(let s=0;s<N;s++){if(!on(s)||lab[s]>=0)continue;const id=comps.length;let q=[s],sx=0,sy=0,n=0;lab[s]=id;
    while(q.length){const i=q.pop();const X=i%W,Y=(i-X)/W;sx+=X;sy+=Y;n++;
      for(const j of [i-1,i+1,i-W,i+W]){if(j<0||j>=N)continue;if(Math.abs((j%W)-X)>1)continue;if(on(j)&&lab[j]<0){lab[j]=id;q.push(j);}}}
    comps.push({n,cell:Math.min(C-1,Math.floor(sx/n/cw))+C*Math.min(R-1,Math.floor(sy/n/ch))});}
  const out={},rep={};
  for(let k=0;k<C*R&&k<NAMES.length;k++){
    let x0=1e9,y0=1e9,x1=-1,y1=-1;
    for(let i=0;i<N;i++){if(lab[i]>=0&&comps[lab[i]].cell===k&&comps[lab[i]].n>40){const X=i%W,Y=(i-X)/W;if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y;}}
    if(x1<0)continue;x0=Math.max(0,x0-4);y0=Math.max(0,y0-4);x1=Math.min(W-1,x1+4);y1=Math.min(H-1,y1+4);
    const bw=x1-x0+1,bh=y1-y0+1,o=new ImageData(bw,bh),q=o.data;
    for(let Y=0;Y<bh;Y++)for(let X=0;X<bw;X++){const i=(Y+y0)*W+(X+x0),j=(Y*bw+X)*4;if(lab[i]<0||comps[lab[i]].cell!==k||comps[lab[i]].n<=40)continue;q[j]=p[i*4];q[j+1]=p[i*4+1];q[j+2]=p[i*4+2];q[j+3]=p[i*4+3];}
    const t0=document.createElement('canvas');t0.width=bw;t0.height=bh;t0.getContext('2d').putImageData(o,0,0);
    let t=t0;if(MAX&&Math.max(bw,bh)>MAX){const s=MAX/Math.max(bw,bh);t=document.createElement('canvas');t.width=Math.round(bw*s);t.height=Math.round(bh*s);const g=t.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(t0,0,0,t.width,t.height);}
    out[NAMES[k]]=t.toDataURL('image/webp',0.94);rep[NAMES[k]]=[t.width,t.height];
  }
  window.OUT=out;window.REP=rep;document.title='READY';
};img.src='/sheet.png';
</script>`;
const server = http.createServer((req, res) => {
  if (req.url.startsWith("/sheet.png")) { res.writeHead(200, { "content-type": "image/png" }); res.end(readFileSync(path.join(base, sheet))); return; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(PAGE);
}).listen(9593, "127.0.0.1");
const PORT = 9583;
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(here, "prof-slice")}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 60 && !ver; i++) { await sleep(500); try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch {} }
try {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Page.navigate", { url: "http://127.0.0.1:9593/" });
  let ready = false;
  for (let i = 0; i < 120 && !ready; i++) { await sleep(400); const r = await send("Runtime.evaluate", { expression: "document.title", returnByValue: true }); ready = r.result?.result?.value === "READY"; }
  const rep = (await send("Runtime.evaluate", { expression: "JSON.stringify(window.REP)", returnByValue: true })).result.result.value;
  for (const n of NAMES) {
    const r = await send("Runtime.evaluate", { expression: `window.OUT[${JSON.stringify(n)}]||''`, returnByValue: true });
    const v = r.result.result.value; if (!v) { console.log("غائب", n); continue; }
    writeFileSync(path.join(base, outDir, n + ".webp"), Buffer.from(v.split(",")[1], "base64"));
  }
  console.log(rep);
  ws.close();
} finally { edge.kill(); server.close(); }
process.exit(0);
