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

/** **ثلجُ الحروف** (قرارُ المالك ٢٠٢٦-١٢-١١): أبيضُ في أعلاه ومزرقٌّ خفيفٌ في أسفله، وحدٌّ رقيقٌ يُبينه على الكريميّ في الفاتح ويفصله عن الحرف
 *  الكريميّ في الداكن؛ والندفُ الهابطةُ عليه من صنف الوسطى (`sn-d m`)، واللمعاتُ نقاطٌ بهالةٍ باردة. كلُّها تحويلٌ وشفافيّة. */
const CAP_STYLE = [
  "#boot{--cap-hi:#fff;--cap-lo:#d0dce8;--cap-e:rgba(84,114,146,.6);--cap-gl:rgba(104,146,192,.75)}",
  "html.dark #boot{--cap-lo:#bfcfe0;--cap-e:rgba(84,112,142,.5);--cap-gl:rgba(255,255,255,.85)}",
  "#boot .sn-cp,#boot .sn-xw,#boot .sn-lf{position:absolute;left:0;top:0;width:0;height:0}",
  "#boot .sn-cs{position:absolute;overflow:visible}",
  "#boot .sn-cs path{fill:url(#sn-cg);stroke:var(--cap-e);stroke-width:.45px;stroke-linejoin:round}",
  "#boot .sn-gl{position:absolute;width:2px;height:2px;margin:-1px 0 0 -1px;border-radius:50%;background:#fff;box-shadow:0 0 2px 1px var(--cap-gl)}",
  "@keyframes sn-cin{from{opacity:0}to{opacity:1}}",
  "@keyframes sn-land{0%{transform:translate(var(--x0),var(--f));opacity:0}14%{opacity:.95}36%{transform:translate(var(--x1),calc(var(--f) * .62))}66%{transform:translate(var(--x2),calc(var(--f) * .3))}93%{transform:translate(0,0);opacity:.95}100%{transform:translate(0,.4px) scale(.55);opacity:0}}",
  "@keyframes sn-tw{0%,100%{opacity:0;transform:scale(.3)}50%{opacity:1;transform:scale(1)}}",
];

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
  // **وضعُ الثلج** (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً، الافتتاحيّةُ C «ثلجٌ بعمق» من الكانفس): ثلاثُ طبقات عمق — بعيدةٌ دقيقةٌ خلف العلامة،
  // ووسطى حادّةٌ وقريبةٌ ناعمةٌ أمامها — تحملها هبّاتُ ريح، **وتحويلٌ وشفافيّةٌ وحدَهما** على عناصرَ معدودة. يُرسم حين يكون مفتاحُ اللوحة مشتعلاً
  "#boot{--sn:#fff;--sn-far:#aebfd0;--sn-soft:rgba(255,255,255,.9);--sn-ring:rgba(104,134,164,.34)}",
  "html.dark #boot{--sn-far:#c9d5e0;--sn-soft:rgba(255,255,255,.34)}",
  "#boot .sn-l{position:absolute;inset:0;overflow:hidden;pointer-events:none}",
  "#boot .sn-g{position:absolute;inset:-40px;animation:sn-g 4200ms ease-in-out infinite;will-change:transform}",
  "#boot .sn-g.n{animation-name:sn-gn}#boot .sn-g.f{animation-name:sn-gf}",
  "#boot .sn-f{position:absolute;top:-30px;animation:sn-fall linear infinite;will-change:transform}",
  "#boot .sn-w{display:block;animation:sn-sw ease-in-out infinite alternate}",
  "#boot .sn-d{display:block;border-radius:50%;background:var(--sn)}#boot .sn-d.f{background:var(--sn-far)}",
  "html:not(.dark) #boot .sn-d.m{box-shadow:0 0 0 .8px var(--sn-ring),0 1px 2px rgba(70,100,130,.18)}",
  "#boot .sn-d.s{background:radial-gradient(circle,var(--sn-soft) 0,var(--sn-soft) 28%,transparent 70%)}",
  "html:not(.dark) #boot .sn-d.s{background:radial-gradient(circle,rgba(255,255,255,.95) 0,rgba(255,255,255,.8) 30%,rgba(140,165,190,.1) 52%,transparent 70%)}",
  "#boot .sn-o,#boot .sn-or,#boot .sn-od{position:absolute;left:0;top:0;width:0;height:0}#boot .sn-od{width:auto;height:auto}",
  "@keyframes sn-fall{from{transform:translateY(0)}to{transform:translateY(calc(100vh + 100px))}}",
  "@keyframes sn-sw{from{transform:translateX(calc(var(--sw) * -.5))}to{transform:translateX(calc(var(--sw) * .5))}}",
  "@keyframes sn-g{0%,100%{transform:translateX(0)}30%{transform:translateX(-18px)}55%{transform:translateX(6px)}78%{transform:translateX(-8px)}}",
  "@keyframes sn-gn{0%,100%{transform:translateX(0)}30%{transform:translateX(-30px)}55%{transform:translateX(10px)}78%{transform:translateX(-14px)}}",
  "@keyframes sn-gf{0%,100%{transform:translateX(0)}30%{transform:translateX(-8px)}55%{transform:translateX(3px)}78%{transform:translateX(-4px)}}",
  "@keyframes sn-out{to{opacity:0}}",
  "@keyframes sn-rot{from{transform:rotate(var(--a0))}to{transform:rotate(var(--a1))}}",
  "@keyframes sn-rad{0%{transform:translateX(var(--r0));opacity:0}12%{opacity:1}100%{transform:translateX(var(--r1));opacity:1}}",
  "@keyframes sn-set{from{transform:translateY(0);opacity:1}to{transform:translateY(var(--fall));opacity:0}}",
  ...CAP_STYLE,
].join("");

/** **مولّدُ الثلج في سطر الإقلاع** (ES5) — من نموذج الكانفس C حرفاً: البذرةُ نفسُها (٧٣) وترتيبُ السحب نفسُه، فيُرى ما اعتُمد.
 *  `F(عدد، أصغر حجم، أكبره، أقصر سقوط، أطوله، أقلّ تمايل، أكثره، أدنى شفافيّة، أعلاها، صنف)`، والحجمُ بمقياس المسرح `s`؛
 *  والأفقيُّ نسبةٌ من عرض الشاشة (لا المسرح) فيعمّ الثلجُ الشاشاتِ العريضةَ أيضاً. **والدورةُ حول الـX** عشرُ ندفٍ تبدأ مع رسم الـX
 *  (`t0`) دورةً واحدةً ثمّ تستقرّ، على المسرح نفسِه (`a.xc`) فتلتفّ حوله بأيِّ مقاس. */
const SNOW_JS = `var Q=73,R=function(){Q=(Q*9301+49297)%233280;return Q/233280},
F=function(n,s0,s1,d0,d1,w0,w1,o0,o1,c){var h="",i,x,z,d,w,o;for(i=0;i<n;i++){x=(R()*400-5)/3.9;z=(s0+R()*(s1-s0))*s;d=Math.round(d0+R()*(d1-d0));w=Math.round(w0+R()*(w1-w0));o=o0+R()*(o1-o0);
h+='<i class="sn-f" style="left:'+x.toFixed(2)+'%;animation-duration:'+d+'ms;animation-delay:-'+Math.round(R()*d)+'ms"><i class="sn-w" style="--sw:'+w+'px;animation-duration:'+Math.round(1800+R()*1600)+'ms"><i class="sn-d '+c+'" style="width:'+z.toFixed(1)+'px;height:'+z.toFixed(1)+'px;opacity:'+o.toFixed(2)+'"></i></i></i>'}return h},
far=F(34,1,1.7,10000,14000,4,8,.45,.75,"f"),mid=F(16,2.4,3.6,6400,8600,10,18,.7,.95,"m"),near=F(6,16,30,3600,5000,18,30,.55,.85,"s"),orb="",t0=A.snow[v],j,a0,r0,r1,oz,fl;
for(j=0;j<10&&t0>=0;j++){a0=Math.round(j*36+R()*20);r0=Math.round(140+R()*50);r1=Math.round(70+R()*50);oz=(2.4+R()*1.8).toFixed(1);fl=Math.round(70+R()*60);
orb+='<i class="sn-o" style="left:'+a.xc[0]+'px;top:'+a.xc[1]+'px;--fall:'+fl+'px;animation:sn-set 900ms cubic-bezier(.4,0,.7,1) '+(t0+1500)+'ms forwards"><i class="sn-or" style="--a0:'+a0+'deg;--a1:'+(a0+360)+'deg;animation:sn-rot 1500ms cubic-bezier(.33,.12,.3,1) '+t0+'ms both"><i class="sn-od" style="--r0:'+r0+'px;--r1:'+r1+'px;animation:sn-rad 1500ms cubic-bezier(.3,.2,.3,1) '+t0+'ms both"><i class="sn-d m" style="width:'+oz+'px;height:'+oz+'px;margin:-'+oz/2+'px 0 0 -'+oz/2+'px;opacity:.92"></i></i></i></i>'}
var L=function(h,an){var e=document.createElement("div");e.className="sn-l";e.style.animation=an;e.innerHTML=h;return e};
b.querySelector(".sp-under").appendChild(L('<div class="sn-g f">'+far+'</div>',"sp-in 500ms ease 60ms both"));
b.appendChild(L('<div class="sn-g">'+mid+'</div><div class="sp-stage">'+orb+'</div><div class="sn-g n">'+near+'</div>',"sp-in 500ms ease 60ms both,sn-out 420ms ease "+a.door[0]+"ms forwards"));
var C=A.cap,ct=C[v];mk.insertAdjacentHTML("beforeend",C.h.replace(/@([0-9]+)/g,function(m,i){return ct[i]}));I.snow=true;`;

/** يُشغَّل قبل React: يختار النسخةَ ويضعها في المسرح ويكتب `window.__taxoSplash` (يقرؤه `door.ts`). ES5 لأنه يسبق كلَّ شيء. */
function bootScript(data: string, build: string): string {
  return `(function(){var A=${data},B=${JSON.stringify(build)},b=document.getElementById("boot"),I={start:performance.now(),variant:"short",reduced:false,snow:false,build:B,door:[0,0,0],xc:[195,422],s:1};
try{var s=Math.min(innerWidth/390,innerHeight/844);b.style.setProperty("--sp-s",String(s));I.s=s;
var r=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches),seen=null;
try{seen=localStorage.getItem("taxo.splash.build")}catch(e){}
var v=seen===B?"short":"full",sn=null,a,fx=b.querySelector(".sp-fx"),mk=b.querySelector(".sp-mk");I.variant=v;I.reduced=r;
try{sn=JSON.parse(localStorage.getItem("taxo.snow")||"null")}catch(e){}
var t=new Date(),dy=t.getFullYear()+"-"+("0"+(t.getMonth()+1)).slice(-2)+"-"+("0"+t.getDate()).slice(-2);
sn=!r&&!!sn&&sn.enabled===true&&(!sn.starts_on||dy>=sn.starts_on)&&(!sn.ends_on||dy<=sn.ends_on);a=sn&&v==="short"?A.shortSnow:A[v];
if(r){mk.innerHTML=A.still;b.className="sp-rm";I.door=A.rmDoor}else{fx.innerHTML=a.fx;mk.innerHTML=a.mark;I.door=a.door;I.xc=a.xc;
if(sn){try{${SNOW_JS}}catch(e){}}
if(v==="full"){var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){}var k=document.createElement("span");k.className="sp-skip";k.textContent=fr?"Touchez l’écran pour passer":"المس الشاشة للتخطّي";b.appendChild(k);
var go=function(){b.removeEventListener("pointerdown",go);b.className+=" sp-skipped";try{b.getAnimations({subtree:true}).forEach(function(x){try{x.finish()}catch(e){}})}catch(e){}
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
/** **والقصيرةُ بالثلج 3.70 ث** (قرارُ المالك ١٠/١٢ مساءً: «الافتتاحيّةُ C معتمدة — الكاملة 4.15 ث، القصيرة 3.7 ث») — الحركةُ نفسُها أبطأ قليلاً
 *  فتتّسع لدورة الندف حول الـX؛ والكاملةُ كما هي. */
const SHORT_SNOW_MS = 3_700;
const SHORT_KEEP_MS = 220;
function slowShort(a: Art, total = SHORT_MS): Art {
  const end = a.door[2];
  if (!(end > SHORT_KEEP_MS) || end >= total) return a;
  const k = (total - SHORT_KEEP_MS) / (end - SHORT_KEEP_MS);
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

/** **ثلجٌ يستقرّ على الحروف** (قرارُ المالك ٢٠٢٦-١٢-١١، الافتتاحيّةُ C): بعد أن يُرسم كلُّ حرفٍ — A ثمّ T ثمّ O، ثمّ الـX — تهبط عليه ندفٌ
 *  وتتراكم على حوافّه العليا طبقةً رقيقةً غيرَ مستويةٍ تلمع قليلاً، حرفاً حرفاً والثلجُ مستمرٌّ في السقوط.
 *
 *  **يُحسب كلُّه هنا عند البناء** فلا حسابَ في الإطار: خطُّ أعلى كلِّ حرفٍ من مساراته نفسِها (`ic_stat_taxo` بمقياس العلامة في `art.json`)،
 *  وسُمكُ الثلج من ميل السطح (لا يثبت فوق ٦٠°، فيرقّ على أذرع الـX ويتكوّم في الزاوية بين ذراعيه)، وتنعيمٌ يجعل طرفَيه مستديرَين يتدلّيان
 *  قليلاً، وضجيجٌ مبذورٌ وأكوامٌ أولى حيث تهبط أوّلُ الندف. ويُرسم مراحلَ (أربعاً، وللـX ثلاثاً) **كلُّ مرحلةٍ تحوي ما قبلها** وتظهر فوقها
 *  بالشفافيّة — فيتراكم ولا يقفز. والمواقيتُ فتحاتٌ `@n` تُملأ لكلِّ نسخةٍ من نهاية رسم كلِّ حرفٍ فيها (`capTimes`)؛ وثلجُ الـX يرتدّ مع
 *  ارتداده، والطبقةُ كلُّها تذوب مع الباب. */
type Xy = [number, number];
interface CapTimes {
  /** نهايةُ رسم A وT وO (م.ث من أوّل رسم) */
  ends: [number, number, number];
  door: number;
  xOrigin: string;
  xAnim: string;
}
// الحروفُ بوحدات الشعار: A (الحرفُ بلا عارضته — أعلاه وحده يحمل الثلج) وT (عارضتُه) ونصفُ الـO الأعلى (منحنياتُه التربيعيّة)
const CAP_A: Xy[] = [[43.307, 54.25], [52.855, 54.25], [63.271, 77.5], [55.552, 77.5], [47.12, 57.381], [49.073, 57.381], [40.61, 77.5], [32.922, 77.5]];
const CAP_T: Xy[] = [[12.745, 54.25], [37.204, 54.25], [37.204, 60.667], [12.745, 60.667]];
const CAP_O: [Xy, Xy][] = [
  [[92.07, 62.217], [93.821, 59.489]], [[95.573, 56.761], [98.719, 55.242]], [[101.866, 53.723], [106.051, 53.723]],
  [[110.236, 53.723], [113.382, 55.242]], [[116.529, 56.761], [118.28, 59.489]], [[120.032, 62.217], [120.032, 65.875]],
];
const nmin = (a: number, b: number) => (Number.isNaN(a) ? b : Number.isNaN(b) ? a : Math.min(a, b));
/** أعلى المضلّع عند x (أصغرُ y على أضلاعه)، أو NaN إن لم يمرّ به */
function polyTop(poly: Xy[], x: number): number {
  let y = NaN;
  poly.forEach(([ax, ay], i) => {
    const [bx, by] = poly[(i + 1) % poly.length];
    if (ax !== bx && x >= Math.min(ax, bx) && x <= Math.max(ax, bx)) y = nmin(y, ay + ((x - ax) / (bx - ax)) * (by - ay));
  });
  return y;
}
/** أعلى قضيبٍ بطرفين مستديرين (خطُّ الـX بعرض `2r`) عند x */
function capsuleTop([p, q]: [Xy, Xy], r: number, x: number): number {
  let y = NaN;
  for (const [cx, cy] of [p, q]) if (Math.abs(x - cx) <= r) y = nmin(y, cy - Math.sqrt(r * r - (x - cx) ** 2));
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const len = Math.hypot(dx, dy);
  const sg = dx > 0 ? 1 : -1;
  const nx = (sg * dy) / len;
  const ny = (-sg * dx) / len;
  if (dx !== 0) {
    const t = (x - p[0] - nx * r) / dx;
    if (t >= 0 && t <= 1) y = nmin(y, p[1] + ny * r + t * dy);
  }
  return y;
}
/** تبسيطُ خطٍّ (دوغلاس–بوكر): يبقى ما يبعد أكثرَ من `eps` — فيصغر النصُّ المحقون ولا يتغيّر الشكل */
function simplify(pts: Xy[], eps: number): Xy[] {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0];
  const [bx, by] = pts[pts.length - 1];
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let best = -1;
  let bi = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
    const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
    if (d > best) {
      best = d;
      bi = i;
    }
  }
  if (best <= eps) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, bi + 1), eps).slice(0, -1), ...simplify(pts.slice(bi), eps)];
}

function snowCaps(mark: string): { html: string; times: (t: CapTimes) => (number | string)[] } {
  const m = mark.match(/translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\) translate\(([-\d.]+) ([-\d.]+)\)/);
  if (!m) throw new Error("art.json بلا تحويل العلامة — ثلجُ الحروف لا يعرف مكانها");
  const [tx, ty, k, ux, uy] = m.slice(1, 6).map(Number) as [number, number, number, number, number];
  const P = ([x, y]: Xy): Xy => [tx + (x + ux) * k, ty + (y + uy) * k];
  let q = 29;
  const rnd = () => (q = (q * 9301 + 49297) % 233280) / 233280;
  const noise = () => {
    const g = Array.from({ length: 64 }, () => rnd() * 2 - 1);
    return (x: number) => {
      const i = Math.floor(x);
      const f = x - i;
      const a = g[((i % 64) + 64) % 64];
      return a + (g[(((i + 1) % 64) + 64) % 64] - a) * f * f * (3 - 2 * f);
    };
  };
  const o: Xy[] = [[92.07, 65.875]];
  CAP_O.forEach(([c, e]) => {
    const [sx, sy] = o[o.length - 1];
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const u = 1 - t;
      o.push([u * u * sx + 2 * u * t * c[0] + t * t * e[0], u * u * sy + 2 * u * t * c[1] + t * t * e[1]]);
    }
  });
  o.push([120.032, 78.027], [92.07, 78.027]);
  const rot = ([x, y]: Xy, deg: number): Xy => {
    const a = (deg * Math.PI) / 180;
    return [76.516 + (x - 76.516) * Math.cos(a) - (y - 66) * Math.sin(a), 66 + (x - 76.516) * Math.sin(a) + (y - 66) * Math.cos(a)];
  };
  const bars = [50, -50].map((d) => [P(rot([64.516, 66], d)), P(rot([88.516, 66], d))] as [Xy, Xy]);
  const r = 3.5 * k;
  const pa = CAP_A.map(P);
  const pt = CAP_T.map(P);
  const po = o.map(P);
  const xsOf = (pts: Xy[]) => pts.map((p) => p[0]);
  const bx = xsOf(bars.flat());
  const letters = [
    { top: (x: number) => polyTop(pa, x), lo: Math.min(...xsOf(pa)), hi: Math.max(...xsOf(pa)), H: 3.4 },
    { top: (x: number) => polyTop(pt, x), lo: Math.min(...xsOf(pt)), hi: Math.max(...xsOf(pt)), H: 3.8 },
    { top: (x: number) => polyTop(po, x), lo: Math.min(...xsOf(po)), hi: Math.max(...xsOf(po)), H: 3.5 },
    { top: (x: number) => nmin(capsuleTop(bars[0], r, x), capsuleTop(bars[1], r, x)), lo: Math.min(...bx) - r, hi: Math.max(...bx) + r, H: 3 },
  ];
  const DX = 0.25;
  const C60 = Math.cos((60 * Math.PI) / 180);
  const f2 = (n: number) => String(Math.round(n * 100) / 100);
  const slots: ((t: CapTimes) => number | string)[] = [];
  const at = (fn: (t: CapTimes) => number | string) => `@${slots.push(fn) - 1}`;
  let html =
    `<div class="sn-cp" style="animation:sn-out 320ms ease ${at((t) => t.door + 80)}ms forwards">` +
    `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="sn-cg" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset=".3" style="stop-color:var(--cap-hi)"/><stop offset="1" style="stop-color:var(--cap-lo)"/></linearGradient></defs></svg>`;
  letters.forEach((L, li) => {
    const isX = li === 3;
    const x0 = L.lo - 2;
    const xs = Array.from({ length: Math.ceil((L.hi + 2 - x0) / DX) + 1 }, (_, i) => x0 + i * DX);
    const raw = xs.map(L.top);
    // السطحُ يمتدّ ١٫٢ بكسل وراء الحافّة بلا ثلجٍ يسقط عليه — فتتدلّى حافّةُ الثلج قليلاً ولا تُقطع
    const ys = raw.map((y, i) => {
      if (!Number.isNaN(y)) return y;
      for (let d = 1; d * DX <= 1.2; d++) {
        const a = raw[i - d];
        const b = raw[i + d];
        if (a !== undefined && !Number.isNaN(a)) return a;
        if (b !== undefined && !Number.isNaN(b)) return b;
      }
      return NaN;
    });
    // السُّمكُ من الميل: كاملٌ على المستوي ويرقّ حتى لا شيءَ عند ٦٠°
    const hb = raw.map((y, i) => {
      const a = raw[i - 1];
      const b = raw[i + 1];
      if (Number.isNaN(y)) return 0;
      const okA = a !== undefined && !Number.isNaN(a);
      const okB = b !== undefined && !Number.isNaN(b);
      // على طرف الحرف (جارٌ واحد) يُؤخذ الميلُ من جهته وحدَها — لا «مستوٍ» كاذبٌ على جانبٍ قائم
      const s = okA && okB ? (b - a) / (2 * DX) : okA ? (y - a) / DX : okB ? (b - y) / DX : Infinity;
      return L.H * Math.max(0, (1 / Math.sqrt(1 + s * s) - C60) / (1 - C60)) ** 0.7;
    });
    const hs = hb.map((_, i) => {
      let sum = 0;
      let w = 0;
      for (let j = -8; j <= 8; j++) {
        const v = hb[i + j];
        if (v === undefined) continue;
        const g = Math.exp(-((j * DX) ** 2) / 2);
        sum += v * g;
        w += g;
      }
      return sum / w;
    });
    const n1 = noise();
    const n2 = noise();
    const hF = hs.map((h, i) => h * (1 + 0.17 * n1(xs[i] / 5) + 0.08 * n2(xs[i] / 1.6)));
    const ok = hs.map((h, i) => (h > 0.6 * L.H ? i : -1)).filter((i) => i >= 0);
    const nb = isX ? 2 : 3;
    const bumps = Array.from({ length: nb }, (_, j) => {
      const i = ok[Math.floor(((j + 0.2 + rnd() * 0.6) / nb) * (ok.length - 1))];
      return { c: xs[i], a: L.H * (0.45 + rnd() * 0.15), w: 2.4 + rnd() };
    });
    const B = xs.map((x, i) => bumps.reduce((s, b) => s + b.a * Math.max(0, 1 - ((x - b.c) / b.w) ** 2) ** 0.6, 0) * Math.min(1, (hs[i] / L.H) * 1.6));
    // الزاويةُ بين ذراعَي الـX: أخفضُ نقطةٍ في أعلاه قربَ مركزه — يتكوّم فيها الثلجُ مستوىً مقبّباً قليلاً (اتّصالٌ ناعمٌ بما على الذراعين)
    const [cx0] = P([76.516, 66]);
    let vx = cx0;
    let vy = -Infinity;
    xs.forEach((x, i) => {
      if (isX && Math.abs(x - cx0) < r && ys[i] > vy) {
        vy = ys[i];
        vx = x;
      }
    });
    const smin = (a: number, b: number, kk: number) => Math.min(a, b) - kk * Math.log(1 + Math.exp(-Math.abs(a - b) / kk));
    const MUL = isX ? [[0, 0.95, 1.6], [0.6, 0.5, 3], [1, 0.25, 4.2]] : [[0, 0.95], [0.45, 0.55], [0.75, 0.35], [1, 0.22]];
    let prev = xs.map(() => 0);
    const stages = MUL.map(([a, b, hc]) => {
      const h = hF.map((v, i) => {
        const y = ys[i];
        if (Number.isNaN(y)) return 0;
        let s = Math.max(prev[i], a * v + b * B[i]);
        if (hc !== undefined) {
          const d = (xs[i] - vx) / (hc * 1.05 + 0.6);
          s = Math.max(s, y - smin(y - s, vy - hc - 0.35 * hc * Math.max(0, 1 - d * d), 0.5));
        }
        return s;
      });
      prev = h;
      return h;
    });
    const n = stages.length;
    const start = (t: CapTimes) => (isX ? Math.max(...t.ends) + 60 : t.ends[li]);
    const span = (t: CapTimes) => Math.max(300, Math.min(1150, t.door - (isX ? 60 : 90) - start(t)));
    const tau = (t: CapTimes, si: number) => start(t) + 30 + (span(t) * si) / (n - 1);
    if (isX) html += `<div class="sn-xw" style="transform-origin:${at((t) => t.xOrigin)};animation:${at((t) => t.xAnim)}">`;
    stages.forEach((h, si) => {
      const runs: number[][] = [];
      let cur: number[] = [];
      h.forEach((v, i) => {
        if (v > 0.2) cur.push(i); // ذيلٌ أرقُّ من ٠٫٢ بكسل يُقرأ خطّاً لا ثلجاً — فيُقطع
        else if (cur.length) runs.push(cur.splice(0));
      });
      if (cur.length) runs.push(cur);
      const pts: Xy[] = [];
      const d = runs
        .filter((run) => run.length > 2)
        .map((run) => {
          const top = simplify(run.map((i): Xy => [xs[i], ys[i] - h[i]]), 0.07);
          const bot = simplify(run.map((i): Xy => [xs[i], ys[i] + Math.min(0.45, h[i])]).reverse(), 0.07);
          pts.push(...top, ...bot);
          return `M${[...top, ...bot].map(([x, y]) => `${f2(x)} ${f2(y)}`).join("L")}Z`;
        })
        .join("");
      const bx0 = Math.floor(Math.min(...xsOf(pts)) - 1);
      const by0 = Math.floor(Math.min(...pts.map((p) => p[1])) - 1);
      const w = Math.ceil(Math.max(...xsOf(pts)) + 1) - bx0;
      const hh = Math.ceil(Math.max(...pts.map((p) => p[1])) + 1) - by0;
      html += `<svg class="sn-cs" width="${w}" height="${hh}" viewBox="${bx0} ${by0} ${w} ${hh}" style="left:${bx0}px;top:${by0}px;animation:sn-cin 300ms ease-out ${at((t) => Math.round(tau(t, si)))}ms both" aria-hidden="true"><path d="${d}"/></svg>`;
      // ندفٌ تهبط حيث يزيد الثلج: على كلِّ كومةٍ أولى، ثمّ واحدةٌ لكلِّ مرحلة — تلمس ما تراكم قبلها ثمّ تذوب فيه
      const lands = si === 0 ? bumps.map((b, j) => ({ x: b.c, dt: j * 75 - 30 })) : [{ x: xs[ok[Math.floor(rnd() * ok.length)]], dt: -20 }];
      lands.forEach(({ x, dt }) => {
        const i = Math.round((x - x0) / DX);
        const z = 2.4 + rnd();
        const y = ys[i] - (si ? stages[si - 1][i] : 0) - z / 2 + 0.3;
        const fall = 85 + rnd() * 45;
        const dur = Math.round(fall / 0.125);
        const sw = (rnd() < 0.5 ? -1 : 1) * (3 + rnd() * 4);
        html +=
          `<i class="sn-lf" style="left:${f2(x)}px;top:${f2(y)}px;--x0:${f2(sw)}px;--x1:${f2(-sw / 2)}px;--x2:${f2(sw * 0.35)}px;--f:-${Math.round(fall)}px;` +
          `animation:sn-land ${dur}ms linear ${at((t) => Math.round(tau(t, si) + dt - dur * 0.93))}ms both">` +
          `<i class="sn-d m" style="width:${f2(z)}px;height:${f2(z)}px;margin:-${f2(z / 2)}px 0 0 -${f2(z / 2)}px"></i></i>`;
      });
    });
    // لمعاتٌ قليلةٌ على أعلى الطبقة الأخيرة
    const fin = stages[n - 1];
    const picks: number[] = [];
    fin
      .map((v, i) => (v > 0.75 * L.H && i > 0 && i < fin.length - 1 && v >= fin[i - 1] && v >= fin[i + 1] ? i : -1))
      .filter((i) => i >= 0)
      .sort((a, b) => fin[b] - fin[a])
      .forEach((i) => {
        if (picks.length < (li === 1 ? 3 : 2) && picks.every((j) => Math.abs(xs[j] - xs[i]) > 6)) picks.push(i);
      });
    picks.forEach((i, j) => {
      html += `<i class="sn-gl" style="left:${f2(xs[i])}px;top:${f2(ys[i] - fin[i] + 0.6)}px;animation:sn-tw 760ms ease-in-out ${at((t) => Math.round(tau(t, n - 1) + 260 + j * 230))}ms 2 both"></i>`;
    });
    if (isX) html += "</div>";
  });
  return { html: `${html}</div>`, times: (t) => slots.map((fn) => fn(t)) };
}

/** مواقيتُ ثلج الحروف لنسخةٍ (الكاملة أو القصيرة الممدودة): نهايةُ رسم كلِّ حرفٍ وبدءُ الباب وارتدادُ الـX — من حركاتها نفسِها */
function capTimes(a: Art): CapTimes {
  const end = (n: number) => {
    const mm = a.mark.match(new RegExp(`\\btsp[a-z]${n} (\\d+(?:\\.\\d+)?)ms \\w+ (\\d+(?:\\.\\d+)?)ms`));
    if (!mm) throw new Error(`art.json: الحرفُ ${n} بلا حركة رسم — ثلجُ الحروف لا يعرف موعده`);
    return Math.round(Number(mm[1]) + Number(mm[2]));
  };
  const x = a.mark.match(/transform-origin: ([\d.]+px [\d.]+px); animation: (tsp[a-z]18 [^;"]+);/);
  if (!x) throw new Error("art.json: الـX بلا حركة ارتداد — ثلجُ الحروف لا يرتدّ معه");
  return { ends: [end(0), end(1), end(2)], door: a.door[0], xOrigin: x[1], xAnim: x[2] };
}

export function taxoSplash(): {
  name: string;
  transformIndexHtml: { order: "post"; handler: (html: string) => string };
} {
  const art = JSON.parse(readFileSync(new URL("./art.json", import.meta.url), "utf8")) as ArtFile;
  // **رقمُ البناء = «تحديث»**: كلُّ حزمةٍ جديدة (APK أو نشرُ الموقع) تُرى كاملتُها مرّةً واحدة
  const build = String(Date.now());
  const pack = (a: Art) => ({ fx: `<style>${a.css}</style>${a.fx}`, mark: a.mark, door: a.door, xc: a.xc });
  const snowShort = slowShort(art.short, SHORT_SNOW_MS);
  const caps = snowCaps(art.full.mark);
  // **موعدُ دورة الندف**: لحظةُ رسم الـX (`tsp?16` في المولّد) + ٢٠ م.ث — كما في نموذج الكانفس؛ و`-1` = بلا دورةٍ إن تغيّر المولّد
  const orbAt = (a: Art) => {
    const m = (a.mark + a.fx).match(/\btsp[a-z]16 \d+(?:\.\d+)?ms \w+ (\d+(?:\.\d+)?)ms/);
    return m ? Math.round(Number(m[1])) + 20 : -1;
  };
  const data = JSON.stringify({
    full: pack(art.full),
    short: pack(slowShort(art.short)),
    shortSnow: pack(snowShort),
    snow: { full: orbAt(art.full), short: orbAt(snowShort) },
    // **ثلجُ الحروف**: الشكلُ واحدٌ للنسختين والمواقيتُ لكلٍّ منهما (`@n` في النصّ ⇐ `cap.full[n]` أو `cap.short[n]`)
    cap: { h: caps.html, full: caps.times(capTimes(art.full)), short: caps.times(capTimes(snowShort)) },
    still: art.still,
    rmDoor: art.rmDoor,
  }).replace(/</g, "\\u003c");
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
