/** **الافتتاحيّةُ B4 «القطرة» في أوّل إطار** (قرارُ المالك ٢٠٢٦-١٢-١٠: نسخةُ ~4 ث معتمدة، لوحةُ Claude Design v53؛
 *  **والقصيرةُ 3.40 ث لا 1.54** — قرارُ المالك ١٠/١٢ مساءً: «سريعةٌ جداً؛ الحركةُ نفسُها أبطأ وناعمة» ⇐ `slowShort` أدناه).
 *
 * تُحقن في `index.html` عند البناء (`<!--taxo-splash-->`) **فتبدأ مع أوّل رسمٍ للصفحة** لا بعد أن تُحمَّل حزمةُ React — فلا شاشةَ فارغةَ
 * قبلها، **وخلفيّتُها لونُ الصفحة نفسُه** (`--sp-bg` = `--t2-bg`، ومثلُه `launch_background` في أندرويد) **فلا ومضةَ بيضاء**.
 *
 * - **الحركةُ من مولّد اللوحة حرفاً** (`art.json` ← `splashExport` في مولّد لوحة TAXO): المذنّبُ والـX والقطرةُ-القلمُ والحروف،
 *   **إطاراتُ CSS وحدَها** (transform وopacity وclip-path وstroke-dashoffset وoffset-distance)، والألوانُ متغيّراتٌ فيصحّ الفاتحُ والداكن.
 * - **الكاملةُ في أوّل تشغيلٍ بعد التثبيت أو التحديث وحدَه**: رقمُ البناء يُحفظ (`taxo.splash.build`) **حين يُفتح الباب** (`door.ts`)،
 *   وما بعده القصيرة. **و«تقليلُ الحركة» = تلاشٍ بسيط**: العلامةُ ساكنةً ثمّ تذوب.
 * - **«المس الشاشة للتخطّي» في الكاملة وحدَها** (اللوحة v53، BootStates ٦): لمسةٌ تُنهي كلَّ إطاراتها في مكانها وتقدّم موعدَ الباب إلى الآن
 *   (`taxo-splash-skip`)، فيُفتح فورَ اكتمال الإقلاع. والقصيرةُ بلا سطرٍ ولا تخطٍّ.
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
  // **«المس الشاشة للتخطّي»** (اللوحة v53، حالة ٦) — سطرٌ صغيرٌ أسفلَ الكاملة وحدَها، يظهر بعد بدئها ويغيب عند اللمس
  "#boot .sp-skip{position:absolute;left:0;right:0;bottom:calc(34px + env(safe-area-inset-bottom,0px));text-align:center;font:12.5px/1.4 system-ui,sans-serif;color:var(--sp-ink);opacity:0;animation:sp-skip 400ms ease 700ms forwards;pointer-events:none}",
  "@keyframes sp-skip{to{opacity:.55}}",
  "#boot.sp-skipped .sp-skip{animation:none;opacity:0;transition:opacity 160ms ease}",
  // **صمّامُ الافتتاحيّة** (البند ١-هـ) — رسالةٌ وزرٌّ تحت العلامة إن لم يركّب التطبيقُ في تسع ثوانٍ؛ النصُّ على البرتقاليّ داكن
  "#boot .sp-fail{position:absolute;left:24px;right:24px;bottom:calc(72px + env(safe-area-inset-bottom,0px));text-align:center;font:14px/1.5 system-ui,sans-serif;color:var(--sp-ink)}",
  "#boot.sp-failed .sp-skip{display:none}",
  "#boot .sp-fail button{display:inline-block;margin-top:12px;min-height:44px;padding:0 24px;border:0;border-radius:999px;background:var(--sp-acc);color:#14161a;font:600 15px/44px system-ui,sans-serif}",
].join("");

/** يُشغَّل قبل React: يختار النسخةَ ويضعها في المسرح ويكتب `window.__taxoSplash` (يقرؤه `door.ts`). ES5 لأنه يسبق كلَّ شيء. */
function bootScript(data: string, build: string): string {
  return `(function(){var A=${data},B=${JSON.stringify(build)},b=document.getElementById("boot"),I={start:performance.now(),variant:"short",reduced:false,build:B,door:[0,0,0],xc:[195,422],s:1};
try{var s=Math.min(innerWidth/390,innerHeight/844);b.style.setProperty("--sp-s",String(s));I.s=s;
var r=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches),seen=null;
try{seen=localStorage.getItem("taxo.splash.build")}catch(e){}
var v=seen===B?"short":"full",a=A[v],fx=b.querySelector(".sp-fx"),mk=b.querySelector(".sp-mk");I.variant=v;I.reduced=r;
if(r){mk.innerHTML=A.still;b.className="sp-rm";I.door=A.rmDoor}else{fx.innerHTML=a.fx;mk.innerHTML=a.mark;I.door=a.door;I.xc=a.xc;
if(v==="full"){var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){}var k=document.createElement("span");k.className="sp-skip";k.textContent=fr?"Touchez l’écran pour passer":"المس الشاشة للتخطّي";b.appendChild(k);
var go=function(){b.removeEventListener("pointerdown",go);b.className+=" sp-skipped";try{b.getAnimations({subtree:true}).forEach(function(x){x.finish()})}catch(e){}
I.start=Math.min(I.start,performance.now()-I.door[0]);I.skipped=true;try{window.dispatchEvent(new Event("taxo-splash-skip"))}catch(e){}};b.addEventListener("pointerdown",go)}}}catch(e){}
setTimeout(function(){if(window.__taxoUp||!document.getElementById("boot")||b.querySelector(".sp-fail"))return;var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){}
var w=document.createElement("div"),p=document.createElement("p"),u=document.createElement("button");w.className="sp-fail";w.setAttribute("role","alert");
p.textContent=fr?"L’application n’a pas pu s’ouvrir.":"تعذّر فتحُ التطبيق.";u.type="button";u.textContent=fr?"Réessayer":"إعادة المحاولة";
u.addEventListener("click",function(){location.reload()});w.appendChild(p);w.appendChild(u);b.appendChild(w);b.className+=" sp-failed"},9000);
window.__taxoSplash=I})();`;
}

/** **أوراقُ الأنماط بعد الافتتاحيّة لا في الرأس** (قرارُ المالك ٢٠٢٦-١٢-١٠، البند ٢: «قصّر انتظارَ التحميل ما أمكن»): `<link rel="stylesheet">`
 *  في `<head>` يحجب الرسمَ كلَّه حتى تصل الورقة — فكانت الافتتاحيّةُ المضمَّنةُ تنتظر رحلةً ثانيةً إلى الخادم بعد الصفحة. **وفي الجسم بعد `#boot`**
 *  يرسم المتصفّحُ ما قبلها فوراً ويُمسك ما بعدها (`#root`)، **والوحدةُ المؤجَّلةُ تنتظرها كما كانت** — فلا يُرسم التطبيقُ بلا أنماطه. */
export function moveStylesAfterSplash(html: string): string {
  const head = html.match(/<head>[\s\S]*?<\/head>/);
  if (!head) return html;
  const links = head[0].match(/<link\b[^>]*\brel="stylesheet"[^>]*>/g) ?? [];
  if (links.length === 0 || !html.includes("<!--/taxo-splash-->")) return html;
  let next = html.replace(head[0], links.reduce((h, l) => h.replace(l, ""), head[0]));
  next = next.replace("<!--/taxo-splash-->", () => links.join(""));
  return next;
}

/** **القصيرةُ أبطأ بالحركة نفسِها** (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً): مولّدُ اللوحة يُخرجها 1.54 ث، والمعتمدُ 3.40 ث.
 *  فيُمدّ زمنُها هنا لا في `art.json` (يبقى إخراجَ المولّد حرفاً): **كلُّ إطارٍ مفتاحيٍّ في مكانه من حركته** ويتغيّر الزمنُ وحده — المذنّبُ
 *  والقطرةُ والحروفُ والبابُ بترتيبها ومنحنياتها، أبطأ لا مقطوعة.
 *
 *  **وأوّلُ ٢٢٠ م.ث لا تُمدّ**: فيها تظهر نقاطُ المسار الأربع وتبلغ شفافيّتَها (٠٫٣٢) — **وهي لحظةُ تسليم النقاط الأصليّة** في أندرويد
 *  (`SplashDots.HANDOFF_AT_MS` = ٢٩٦ م.ث، في حزمة Play لا هنا). مدُّها كان يُبقي نقاطَ الصفحة أخفتَ من الأصليّة لحظةَ التسليم فتومض.
 *  فالزمنُ t يصير t قبل ٢٢٠ و`220 + (t − 220) × k` بعدها، ويُحسب لكلِّ حركةٍ بدؤها ونهايتُها بهذا ويُعاد طولُها منهما. */
const SHORT_MS = 3_400;
const SHORT_KEEP_MS = 220;
function slowShort(a: Art): Art {
  const end = a.door[2];
  if (!(end > SHORT_KEEP_MS) || end >= SHORT_MS) return a;
  const k = (SHORT_MS - SHORT_KEEP_MS) / (end - SHORT_KEEP_MS);
  const at = (t: number) => (t <= SHORT_KEEP_MS ? t : SHORT_KEEP_MS + (t - SHORT_KEEP_MS) * k);
  // `tsps12 96ms linear 1025ms` — الاسمُ والطولُ والمنحنى والتأخير، كما يكتبها المولّد في `style` كلِّ عنصر
  const time = (html: string) =>
    html.replace(/(\btsp\w+) (\d+(?:\.\d+)?)ms (\w+) (\d+(?:\.\d+)?)ms/g, (_m, name: string, dur: string, ease: string, delay: string) => {
      const from = at(Number(delay));
      const to = at(Number(delay) + Number(dur));
      return `${name} ${Math.round(to - from)}ms ${ease} ${Math.round(from)}ms`;
    });
  return { ...a, mark: time(a.mark), fx: time(a.fx), css: time(a.css), door: a.door.map((t) => Math.round(at(t))) };
}

export function taxoSplash(): {
  name: string;
  transformIndexHtml: { order: "post"; handler: (html: string) => string };
} {
  const art = JSON.parse(readFileSync(new URL("./art.json", import.meta.url), "utf8")) as ArtFile;
  // **رقمُ البناء = «تحديث»**: كلُّ حزمةٍ جديدة (APK أو نشرُ الموقع) تُرى كاملتُها مرّةً واحدة
  const build = String(Date.now());
  const pack = (a: Art) => ({ fx: `<style>${a.css}</style>${a.fx}`, mark: a.mark, door: a.door, xc: a.xc });
  const data = JSON.stringify({ full: pack(art.full), short: pack(slowShort(art.short)), still: art.still, rmDoor: art.rmDoor }).replace(/</g, "\\u003c");
  const block =
    `<style>${STYLE}</style>` +
    `<div id="boot" aria-hidden="true"><div class="sp-under"><div class="sp-bg"></div><div class="sp-stage sp-fx"></div></div>` +
    `<div class="sp-mkw"><div class="sp-stage sp-mk"></div></div></div>` +
    `<script>${bootScript(data, build)}</script><!--/taxo-splash-->`;
  return {
    name: "taxo-splash",
    // **`post`**: بعد أن يحقن Vite ورقةَ الأنماط في الرأس — فتُنقل إلى ما بعد الافتتاحيّة (`moveStylesAfterSplash`)
    transformIndexHtml: {
      order: "post",
      handler(html: string) {
        if (!html.includes("<!--taxo-splash-->")) throw new Error("index.html بلا <!--taxo-splash--> — مكانُ الافتتاحيّة");
        return moveStylesAfterSplash(html.replace("<!--taxo-splash-->", () => block));
      },
    },
  };
}
