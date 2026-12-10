/** **الافتتاحيّةُ B4 «القطرة» في أوّل إطار** (قرارُ المالك ٢٠٢٦-١٢-١٠: نسخةُ ~4 ث والقصيرةُ 1.54 ث معتمدتان، لوحةُ Claude Design v53).
 *
 * تُحقن في `index.html` عند البناء (`<!--taxo-splash-->`) **فتبدأ مع أوّل رسمٍ للصفحة** لا بعد أن تُحمَّل حزمةُ React — فلا شاشةَ فارغةَ
 * قبلها، **وخلفيّتُها لونُ الصفحة نفسُه** (`--sp-bg` = `--t2-bg`، ومثلُه `launch_background` في أندرويد) **فلا ومضةَ بيضاء**.
 *
 * - **الحركةُ من مولّد اللوحة حرفاً** (`art.json` ← `splashExport` في مولّد لوحة TAXO): المذنّبُ والـX والقطرةُ-القلمُ والحروف،
 *   **إطاراتُ CSS وحدَها** (transform وopacity وclip-path وstroke-dashoffset وoffset-distance)، والألوانُ متغيّراتٌ فيصحّ الفاتحُ والداكن.
 * - **الكاملةُ في أوّل تشغيلٍ بعد التثبيت أو التحديث وحدَه**: رقمُ البناء يُحفظ (`taxo.splash.build`) **حين يُفتح الباب** (`door.ts`)،
 *   وما بعده القصيرة. **و«تقليلُ الحركة» = تلاشٍ بسيط**: العلامةُ ساكنةً ثمّ تذوب.
 * - **والبابُ** (إلى W1 أو إلى الرئيسيّة) يفتحه `door.ts` حين يكتمل الإقلاع — هذا الملفُّ يرسم وحدَه ولا يقرّر.
 */
import { readFileSync } from "node:fs";

interface Art {
  css: string;
  mark: string;
  fx: string;
  door: number[];
  xc: number[];
}
interface ArtFile {
  full: Art;
  short: Art;
  still: string;
  rmDoor: number[];
}

/** الألوانُ كما في `tokens.css` (والحزمةُ مؤجَّلةٌ فتُنسخ هنا) — والجمرُ البرقوقيُّ لمن فعّلت الخدمةَ النسائيّة كما كان إطارُ الإقلاع. */
const STYLE = [
  "#boot{position:fixed;inset:0;z-index:100;overflow:hidden;--sp-bg:#f4f1ea;--sp-ink:#14161a;--sp-acc:#f05a28;--sp-glow:none}",
  "html.dark #boot{--sp-bg:#191b20;--sp-ink:#f2efe8;--sp-acc:#ff6a33;--sp-glow:drop-shadow(0 0 6px rgba(255,106,51,0.45))}",
  "html.pink #boot{--sp-acc:#9c2c6e}",
  "html.pink.dark #boot{--sp-acc:#f08cc0;--sp-glow:drop-shadow(0 0 6px rgba(240,140,192,0.45))}",
  "#boot .sp-under,#boot .sp-mkw,#boot .sp-bg{position:absolute;inset:0}",
  "#boot .sp-bg{background:var(--sp-bg)}",
  "#boot .sp-stage{position:absolute;left:50%;top:50%;width:390px;height:844px;margin:-422px 0 0 -195px;transform:scale(var(--sp-s,1));pointer-events:none}",
  "#boot .sp-mark{position:absolute;inset:0}",
  "#boot .sp-fi{fill:var(--sp-ink)}#boot .sp-fa{fill:var(--sp-acc)}#boot .sp-sa{stroke:var(--sp-acc)}#boot .sp-si{stroke:var(--sp-ink)}",
  "#boot.sp-rm .sp-mk{animation:sp-in 300ms cubic-bezier(.4,0,.2,1) 80ms both}",
  "@keyframes sp-in{from{opacity:0}to{opacity:1}}",
].join("");

/** يُشغَّل قبل React: يختار النسخةَ ويضعها في المسرح ويكتب `window.__taxoSplash` (يقرؤه `door.ts`). ES5 لأنه يسبق كلَّ شيء. */
function bootScript(data: string, build: string): string {
  return `(function(){var A=${data},B=${JSON.stringify(build)},b=document.getElementById("boot"),I={start:performance.now(),variant:"short",reduced:false,build:B,door:[0,0,0],xc:[195,422],s:1};
try{var s=Math.min(innerWidth/390,innerHeight/844);b.style.setProperty("--sp-s",String(s));I.s=s;
var r=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches),seen=null;
try{seen=localStorage.getItem("taxo.splash.build")}catch(e){}
var v=seen===B?"short":"full",a=A[v],fx=b.querySelector(".sp-fx"),mk=b.querySelector(".sp-mk");I.variant=v;I.reduced=r;
if(r){mk.innerHTML=A.still;b.className="sp-rm";I.door=A.rmDoor}else{fx.innerHTML=a.fx;mk.innerHTML=a.mark;I.door=a.door;I.xc=a.xc}}catch(e){}
window.__taxoSplash=I})();`;
}

export function taxoSplash(): { name: string; transformIndexHtml: (html: string) => string } {
  const art = JSON.parse(readFileSync(new URL("./art.json", import.meta.url), "utf8")) as ArtFile;
  // **رقمُ البناء = «تحديث»**: كلُّ حزمةٍ جديدة (APK أو نشرُ الموقع) تُرى كاملتُها مرّةً واحدة
  const build = String(Date.now());
  const pack = (a: Art) => ({ fx: `<style>${a.css}</style>${a.fx}`, mark: a.mark, door: a.door, xc: a.xc });
  const data = JSON.stringify({ full: pack(art.full), short: pack(art.short), still: art.still, rmDoor: art.rmDoor }).replace(/</g, "\\u003c");
  const block =
    `<style>${STYLE}</style>` +
    `<div id="boot" aria-hidden="true"><div class="sp-under"><div class="sp-bg"></div><div class="sp-stage sp-fx"></div></div>` +
    `<div class="sp-mkw"><div class="sp-stage sp-mk"></div></div></div>` +
    `<script>${bootScript(data, build)}</script>`;
  return {
    name: "taxo-splash",
    transformIndexHtml(html: string) {
      if (!html.includes("<!--taxo-splash-->")) throw new Error("index.html بلا <!--taxo-splash--> — مكانُ الافتتاحيّة");
      return html.replace("<!--taxo-splash-->", () => block);
    },
  };
}
