// يجمع قارئَ PDF (`pdfjs-dist`، المكتبةُ نفسُها التي ترسم في اللوحة) في صفحةٍ واحدةٍ نصّاً: `packages/core/pdf/html.ts` — **الوثيقةُ لا تغادر الهاتف**:
// لا شبكةَ في الصفحة (CSP)، والملفُّ يُمرَّر إليها من التطبيق.
//
//   node rn/tools/build-pdf.mjs [مجلّدُ pdfjs-dist]     (الافتراضُ حزمةُ اللوحة — والناتجُ مودَع)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const from = process.argv[2] ?? join(here, '..', '..', 'admin-panel', 'node_modules', 'pdfjs-dist');
const code = (name) => Buffer.from(readFileSync(join(from, 'legacy', 'build', name))).toString('base64');
const version = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8')).version;

const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=5,user-scalable=yes">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:">
<style>html,body{margin:0;background:transparent}canvas{display:block;width:100%;height:auto;margin:0 0 8px;background:#fff;border-radius:6px}</style></head><body><div id="p"></div>
<script>
var say=function(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))};
var parts=[];
var file=function(b){return URL.createObjectURL(new Blob([Uint8Array.from(atob(b),function(c){return c.charCodeAt(0)})],{type:'text/javascript'}))};
window.taxoPart=function(s){parts.push(s)};
window.taxoOpen=async function(){
  try{
    var bytes=Uint8Array.from(atob(parts.join('')),function(c){return c.charCodeAt(0)});parts=[];
    await import(file(document.getElementById('w').textContent));
    var lib=await import(file(document.getElementById('l').textContent));
    var doc=await lib.getDocument({data:bytes,isEvalSupported:false}).promise;
    var box=document.getElementById('p'),many=Math.min(doc.numPages,10);
    for(var i=1;i<=many;i++){
      var page=await doc.getPage(i),one=page.getViewport({scale:1}),wide=Math.min(innerWidth*Math.min(devicePixelRatio||1,2.5),1400),view=page.getViewport({scale:wide/one.width});
      var c=document.createElement('canvas');c.width=Math.floor(view.width);c.height=Math.floor(view.height);box.appendChild(c);
      await page.render({canvasContext:c.getContext('2d',{alpha:false}),viewport:view}).promise;
      if(i===1)say({ok:true,pages:doc.numPages});
    }
  }catch(e){var n=(e&&e.name)||'';say({error:n==='PasswordException'?'password':/InvalidPDF|FormatError|MissingPDF/.test(n)?'broken':'failed',why:String(n||e).slice(0,60)})}
};
</script>
<script type="text/plain" id="w">${code('pdf.worker.min.mjs')}</script><script type="text/plain" id="l">${code('pdf.min.mjs')}</script>
<script>say({up:true})</script></body></html>`;
const target = join(here, '..', 'packages', 'core', 'pdf', 'html.ts');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `// مولَّدٌ من \`tools/build-pdf.mjs\` (pdfjs-dist ${version}، Apache-2.0) — لا يُحرَّر بيد\nexport const PDF_HTML = ${JSON.stringify(html)};\n`);
console.log(`✓ ${(html.length / 1024).toFixed(0)} ك.ب — pdfjs ${version}`);
