/** منطقُ صفحة `taxo.tajora.ly` — **بهويّة TAXO 2.0، مطابقاً للوحات W01–W09** (SPEC §٦٩).
 *
 * ## والصفحةُ تُقرأ كاملةً بلا JavaScript (§٥٢٫٧)
 *
 * **كلُّ قسمٍ مبنيٌّ في HTML وقتَ البناء** — فهذا الملفُّ يضيف الحركةَ ويحدّث القيم، **ولا يرسم قسماً**. ومن أطفأ JavaScript يقرأ
 * الصفحةَ كلَّها بقيمها المخبوزة؛ والطريقُ وحدَه لا يُرسم له، **وهو زينةٌ لا محتوى**.
 *
 * ## وما يُحدَّث من الباب العام
 *
 * `GET /api/site` يعطي النصوصَ والروابطَ والمفاتيح، و`/api/landing` اسمَ العرض. **والقيمُ المخبوزةُ احتياطٌ لا مصدر**: لا يجيب
 * البابُ ⇒ تبقى المخبوزة، **ولا وميضَ ولا فراغ**. «الفشلُ صامتٌ… وما لا يصل لا يُرسم».
 *
 * ## ولا نسبةَ عمولةٍ هنا ولا في الباب (§٦٩-ب)
 *
 * **كان هذا الملفُّ يكتب النسبةَ في ثلاثة مواضعَ ويعدّ إليها عدّاداً** — والنسبةُ نُزعت من الباب نفسِه لا من الرسم وحدَه، فلا
 * يقرؤها شيءٌ هنا ولا يجدها لو قرأ. و`check:site` يمنع عودتَها بالاسم.
 */

import { isStoreUrl, playBadge, readDoor, trademark } from "./door.js";
import { iphoneCard } from "./iphone.js";
import { track } from "./stats.js";

// **«الإحصاءات»** — زيارةٌ وضغطُ تحميلٍ بلا كوكي ولا معرّف (`stats.js`)
track();

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const desktopMq = window.matchMedia("(min-width: 1024px)");

// **زائرُ الآيفون** — بطاقتُه بعد أوّل قسمٍ مباشرةً، وأزرارُ «حمّل» كلُّها تقود إليها، وبطاقتا أندرويد تُخفيان له وحدَه (أمرُ المالك ٣١/١٢)
const iphone = iphoneCard($$("section")[1], $$(".dl-cards, .to-download, #download .lead"));
if (iphone) {
  for (const link of $$('a[href="#download"], a[href^="/download"]')) {
    const who = link.getAttribute("href").endsWith("#driver") ? "captain" : "rider";
    link.setAttribute("href", "#iphone");
    link.addEventListener("click", () => iphone.pick(who));
  }
}

/* ═══════════════════ القيمُ من الباب ═══════════════════════════════════ */

function setText(sel, value) {
  if (value === undefined || value === null || value === "") return;
  for (const el of $$(sel)) {
    if (el.textContent.trim() !== String(value)) el.textContent = value;
  }
}

/** يخفي ما أعلنته اللوحةُ مخفيّاً — **ولا يرسم مكاناً محجوزاً** (والطريقُ يُعاد بناؤه بلا محطّته). */
/** **شارةُ «جديد»** (§٧١-ج/٨) — على البطاقة المؤشَّرة في اللوحة، **ولا شارةَ على «قريباً»**: الجديدُ ما يُطلب اليوم. */
function markNew(keys) {
  (keys || []).forEach((key) => {
    const card = $(`[data-card="${key}"]`);
    if (!card || card.classList.contains("is-soon")) return;
    const h = $("h3", card);
    if (h && !$(".badge-new", h)) {
      const badge = document.createElement("span");
      badge.className = "badge-new";
      badge.textContent = "جديد";
      h.appendChild(badge);
    }
  });
}

/** **الأسئلةُ الشائعة** (§٧١-ج/٩) — **مطفأٌ يُزال لا يُخفى**، والنصُّ `textContent` لا HTML: ما يكتبه المشرفُ يُقرأ ولا يُنفَّذ. */
function faq(site) {
  const section = $("[data-faq-section]");
  if (!section) return;
  const items = (site.faq || [])
    .filter((row) => row && row.q && row.a)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  if (!site.faq_enabled || !items.length) {
    section.remove();
    return;
  }
  const list = $("[data-faq]", section);
  for (const row of items) {
    const item = document.createElement("details");
    item.className = "faq-item";
    const q = document.createElement("summary");
    q.textContent = row.q;
    const a = document.createElement("p");
    a.textContent = row.a;
    item.append(q, a);
    list.appendChild(item);
  }
  section.removeAttribute("hidden");
}

function applyHidden(list, attr) {
  (list || []).forEach((key) => {
    $$(`[${attr}="${key}"]`).forEach((el) => el.remove());
  });
}

/** يبدّل بطاقةً إلى «قريباً» — **مطفأٌ يُرسم بشارة، ومخفيٌّ لا يُرسم** (§٥٢٫٤). يُقرأ ولا يُنقر. */
function markSoon(card) {
  if (!card || card.classList.contains("is-soon")) return;
  card.classList.add("is-soon");
  card.setAttribute("aria-disabled", "true");
  const h = $("h3", card);
  if (h && !$(".badge-soon", h)) {
    const badge = document.createElement("span");
    badge.className = "badge-soon";
    badge.textContent = "قريباً";
    h.appendChild(badge);
  }
}

/* ═══════════════════ قسمُ التحميل (W08) — يقود إلى `/download` ═══════════ */
//
// **بابٌ واحدٌ للحزمتين** (SPEC §٦٨-ج/٦): البيانُ والإصدارُ والبصمةُ في صفحة التحميل وحدَها، **والزرّان هنا يقودان إليها كما
// خُبزا** — رابطٌ يعمل بلا JavaScript. **وشارةُ المتجر الرسمية تحت الزرّ** برابطٍ من اللوحة؛ فارغُه يُسقط الشارة.
//
// **ووضعُ `play`** (§٥٢٫٥): الشارةُ الرسميةُ **مكانَ الزرّ** (٢٠٠)، وما يخصّ الحزمةَ يذهب، **ولا زرَّ بلا رابطٍ أبداً** — الفارغُ
// شارةٌ معطَّلةٌ بنصِّها. **وسطرُ العلامة التجارية يتبع ما رُسم**: بالشعار حين تُرسم شارةٌ رسمية، وباسمه وحدَه حين تبقى
// المعطَّلةُ وحدَها، ولا سطرَ حين لا يُذكر المتجرُ أصلاً.

function offBadge() {
  const span = document.createElement("span");
  span.className = "badge-off";
  span.setAttribute("aria-disabled", "true");
  span.textContent = "قريباً على Google Play";
  return span;
}

// **ووضعُ `play` ومعه صفحةُ الحزمة** (`apk_page_enabled`، قرارُ ٢٠٢٦-١٠-٢٩): الراكبُ على المتجر والكبتنُ في اختبارٍ مغلق — **فالقرارُ
// لكلِّ بطاقةٍ برابطها**: بطاقةٌ لها رابطُ متجرٍ تأخذ الشارةَ مكانَ الزرّ **ورابطاً صغيراً إلى الملفّ المباشر** لهاتفٍ بلا Google Play
// (Huawei الحديثة، وكثيرةٌ في الجزائر وليبيا)؛ **وبطاقةٌ بلا رابطٍ تُبقي زرَّ الملفّ** بدل شارةٍ معطَّلةٍ لا تُنزل شيئاً.
function fallbackLink(key) {
  const a = document.createElement("a");
  a.className = "apk-fallback";
  a.href = `/download#${key}`;
  a.textContent = "هاتفك بلا Google Play؟ حمّل الملف مباشرةً";
  return a;
}

function download(site) {
  const isPlay = site.distribution_mode === "play";
  const apkPage = !isPlay || site.apk_page_enabled === true;
  const urls = { rider: site.play_url_rider, driver: site.play_url_driver };
  const labels = { rider: "تطبيق الراكب على Google Play", driver: "تطبيق الكبتن على Google Play" };
  let badges = 0;
  let apkKept = !isPlay;
  for (const card of $$("[data-dl-card]")) {
    const key = card.dataset.dlCard; // rider | driver
    const url = isStoreUrl(urls[key]) ? urls[key] : "";
    const badge = $("[data-play-badge]", card);
    if (isPlay) {
      badge?.remove();
      const cta = $("[data-dl-cta]", card);
      if (url) {
        cta?.replaceWith(playBadge(url, labels[key], 200));
        if (apkPage) card.append(fallbackLink(key));
      } else if (apkPage) {
        apkKept = true; // **الزرُّ المخبوزُ باقٍ** — يقود إلى `/download#<key>` والملفُّ هناك
      } else {
        cta?.replaceWith(offBadge());
      }
    } else if (badge) {
      if (url) badge.href = url;
      else badge.remove();
    }
    if (url) badges += 1;
  }
  if (!apkKept) $$("[data-apk-only]").forEach((el) => el.remove());

  const line = $("[data-trademark]");
  if (badges) trademark(line, true);
  else if (isPlay) trademark(line, false);
  else if (line) line.hidden = true;
}

/* ═══════════════════ سطرُ العرض — بلا رقم ═════════════════════════════ */
//
// **اسمُ العرض كما كتبه المشرف** («أول أسبوع مجاناً»)، **ولا سطرَ بلا عرض**: عرضٌ أُطفئ أو نفد يختفي سطرُه من نفسه. والبابُ لا
// يُخرج سعراً أصلاً (§٥٢٫٣).

async function offer() {
  const slots = $$("[data-offer]");
  if (!slots.length) return;
  try {
    const res = await fetch("/api/landing?country_code=JO", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const name = typeof data?.offer?.name === "string" ? data.offer.name.trim() : "";
    if (!name) return; // **لا سطر** — وهو المطلوب
    for (const slot of slots) {
      const text = $("[data-offer-text]", slot);
      if (text) text.textContent = name;
      slot.removeAttribute("hidden");
    }
    route?.build();
  } catch { /* صامت */ }
}

/* ═══════════════════ الكشفُ عند الظهور ═════════════════════════════════ */
//
// **450ms بارتفاع ١٦، وبين الإخوة ٧٠** (حتى ثمانية). والإخفاءُ قبله بصنف `js` في الرأس — **فلا شيءَ يختفي قبل أن يعمل هذا**،
// والرأسُ يرفع الصنفَ وحدَه إن لم يقلع هذا خلال ثانيتين ونصف.

function reveal() {
  const items = $$("[data-reveal]");
  if (reduced || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-in"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        const el = en.target;
        io.unobserve(el);
        const sibs = [...(el.parentElement?.children ?? [])].filter((n) => n.hasAttribute("data-reveal"));
        el.style.transitionDelay = `${Math.min(Math.max(0, sibs.indexOf(el)), 8) * 70}ms`;
        el.classList.add("is-in");
      }
    },
    { rootMargin: "0px 0px -12% 0px", threshold: 0.15 },
  );
  items.forEach((el) => io.observe(el));
}

/* ═══════════════════ W02 — الطريقُ والسيارة ═════════════════════════════ */
//
// **الهندسةُ من مواضع الأقسام وقتَ التشغيل** (مواصفة المصمّم §٦)، وتُعاد مع كلِّ تغيّرٍ في الحجم — فقسمٌ أخفته اللوحةُ يأخذ
// محطّتَه معه، **ولا فراغَ محجوزٌ في الطريق**.
//
//   · **الهاتف**: حارةٌ واحدةٌ على بُعد ١٤ من الحافّة اليمنى، ودبوسٌ عند عين كلِّ قسم، ثمّ منعطفٌ إلى الوسط فوق «حمّل TAXO».
//   · **الحاسوب**: حارتان في الهامشين — يمينٌ ثمّ يسارٌ بالتناوب — **والعبورُ منحنى S داخل حشوة الـ٢٤٠ بين قسمين**، فلا يقطع
//     محتوى. والأخيرُ إلى الوسط.
//   · **السيارة**: عند `scrollY + 0.58 × ارتفاع الشاشة`، **وتبدأ واقفةً تحت دائرة الانطلاق** ثمّ تلحق الموضعَ خلال أوّل تمرير؛
//     مقدّمتُها مع اتّجاه السير، والمقطوعُ يُرسم خلفها، والدبابيسُ تضيء حين تتجاوزها.
//   · **في مدى الخدمة النسائية** يصير المرسومُ والسيارةُ والدبابيسُ برقوقاً (تدرّجٌ بحدّين قاطعين).
//   · **الوصول** مرّةً لكلِّ زيارة: نبضتان، ثمّ يتكوّن الـX مكانَ مربّع الوجهة.
//   · **«تقليل الحركة»**: الطريقُ مرسومٌ كاملاً، والدبابيسُ مضاءة، والسيارةُ واقفةٌ فوق الوجهة، والـX متكوّن — **ولا شيءَ يتحرّك**.

const SVG = "http://www.w3.org/2000/svg";

class Route {
  constructor(root) {
    this.root = root;
    this.svg = $("#taxo-route", root);
    this.track = $("#taxo-track", root);
    this.drawn = $("#taxo-drawn", root);
    this.pins = $("#taxo-pins", root);
    this.start = $("#taxo-start", root);
    this.end = $("#taxo-end", root);
    this.car = $("#taxo-car", root);
    this.carScale = $(".car-scale", this.car);
    this.grad = $("#taxo-grad", root);
    this.arrived = false;
    if (!this.svg || !this.drawn) return;

    this.build();
    this.ro = new ResizeObserver(() => this.schedule());
    this.ro.observe(root);
    window.addEventListener("resize", () => this.schedule(), { passive: true });
    document.fonts?.ready?.then(() => this.build());
    window.addEventListener("load", () => this.build(), { once: true });
    if (!reduced) {
      window.addEventListener("scroll", () => this.tick(), { passive: true });
    }
  }

  schedule() {
    if (this._b) return;
    this._b = requestAnimationFrame(() => {
      this._b = 0;
      this.build();
    });
  }

  tick() {
    if (this._r) return;
    this._r = requestAnimationFrame(() => {
      this._r = 0;
      this.update();
    });
  }

  /** موضعُ عنصرٍ في إحداثيات الجذر — **من `offsetTop` لا من `getBoundingClientRect`**.
   *
   * **قِيس ٢٠٢٦-١٠-٠٩**: الدبوسُ رُسم أسفلَ عين قسمه بستّة عشرَ بكسلاً — العينُ كانت في حركة الكشف (`translateY(16px)`)
   * لحظةَ القياس، **والمستطيلُ يقيس ما يُرسم لا ما تخطّط له الصفحة**. والإزاحةُ لا تمسّ `offsetTop`. */
  box(el) {
    let top = 0;
    for (let n = el; n && n !== this.root; n = n.offsetParent) top += n.offsetTop;
    return { top, height: el.offsetHeight, cy: top + el.offsetHeight / 2 };
  }

  build() {
    const root = this.root;
    const W = root.clientWidth;
    const H = root.scrollHeight;
    const desktop = desktopMq.matches;
    const rootTop = root.getBoundingClientRect().top + window.scrollY;
    const sections = $$("[data-route]", root).map((el) => {
      const b = this.box(el);
      return { el, key: el.dataset.route, lane: el.dataset.lane || "right", top: b.top, bottom: b.top + b.height };
    });
    const hero = sections.find((s) => s.key === "hero");
    const startEl = hero && $("[data-pin]", hero.el);
    if (!hero || !startEl || sections.length < 2) return;

    // **الحارتان في نصف الهامش**: ٦٠ من كلِّ حافّةٍ على 1440 (الهامشُ ١٢٠)
    const margin = Math.max(48, (W - 1200) / 2);
    const inset = desktop ? margin / 2 : 14;
    const laneX = (s) => {
      if (!desktop) return W - inset;
      if (s.lane === "center") return W / 2;
      return s.lane === "left" ? inset : W - inset;
    };
    const band = 120;
    const startY = this.box(startEl).cy;
    const last = sections[sections.length - 1];
    const destEl = $("[data-dest]", last.el);
    // **الوجهةُ فوق «حمّل TAXO»** (هاتف ١٠٤ من رأس القسم، حاسوب ١٥٠) — ومن العنوان نفسِه، فتتبعه أينما انزاح
    let destY = destEl ? this.box(destEl).top - (desktop ? 50 : 36) : last.bottom - (desktop ? band : 72);
    let destX = destEl ? W / 2 : laneX(last);

    let d;
    const fx = (n) => n.toFixed(1);
    if (desktop) {
      let prev = hero;
      d = `M${fx(laneX(hero))} ${fx(startY)}`;
      for (const s of sections.slice(1)) {
        const x1 = laneX(prev);
        const x2 = destEl && s === last ? W / 2 : laneX(s);
        const B = s.top;
        d += ` L${fx(x1)} ${fx(B - band)} C${fx(x1)} ${fx(B)} ${fx(x2)} ${fx(B)} ${fx(x2)} ${fx(B + band)}`;
        prev = s;
      }
      if (!destEl) destX = laneX(last);
      d += ` L${fx(destX)} ${fx(destY)}`;
    } else {
      const x = W - inset;
      if (destEl) {
        // **ذيلٌ عموديٌّ فوق الـX** (٦٦) — فتقف السيارةُ عند `endY` قائمةً فوقه كما في W02، لا مائلةً على المنحنى.
        // ونقاطُ التحكّم تُبقي الصادَ متزايداً على المنحنى كلِّه، و`lenAt` يبحث بالتنصيف فيشترطه.
        d =
          `M${fx(x)} ${fx(startY)} L${fx(x)} ${fx(destY - 150)} ` +
          `C${fx(x)} ${fx(destY - 96)} ${fx(W / 2)} ${fx(destY - 120)} ${fx(W / 2)} ${fx(destY - 66)} ` +
          `L${fx(W / 2)} ${fx(destY)}`;
      } else {
        destX = x;
        d = `M${fx(x)} ${fx(startY)} L${fx(x)} ${fx(destY)}`;
      }
    }

    this.svg.setAttribute("width", String(W));
    this.svg.setAttribute("height", String(H));
    this.svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    this.track.setAttribute("d", d);
    this.drawn.setAttribute("d", d);
    this.len = this.drawn.getTotalLength();
    this.drawn.style.strokeDasharray = `${this.len} ${this.len}`;
    this.drawn.style.strokeWidth = desktop ? "3" : "2.5";

    // **برقوقٌ في مدى الخدمة النسائية** — تدرّجٌ بإحداثيات الصفحة وحدّين قاطعين
    const women = sections.find((s) => s.key === "women");
    this.grad.setAttribute("y2", String(H));
    const stops = Object.fromEntries($$("stop[data-w]", this.grad).map((s) => [s.dataset.w, s]));
    const a = women ? women.top / H : 1;
    const b = women ? women.bottom / H : 1;
    stops.a.setAttribute("offset", String(a));
    stops.b.setAttribute("offset", String(a));
    stops.c.setAttribute("offset", String(b));
    stops.d.setAttribute("offset", String(b));
    this.women = women ? [women.top, women.bottom] : null;

    // دائرةُ الانطلاق
    this.start.setAttribute("cx", fx(desktop ? laneX(hero) : W - inset));
    this.start.setAttribute("cy", fx(startY));
    this.start.setAttribute("r", desktop ? "11" : "8");
    this.start.style.strokeWidth = desktop ? "5" : "3.5";

    // الدبابيس — عند عين كلِّ قسم، على حارته
    const pins = [];
    this.pins.replaceChildren();
    for (const s of sections.slice(1)) {
      const anchor = $("[data-pin]", s.el);
      if (!anchor) continue;
      const y = this.box(anchor).cy;
      const c = document.createElementNS(SVG, "circle");
      c.setAttribute("class", `route-pin${s.key === "women" ? " is-women" : ""}`);
      c.setAttribute("cx", fx(desktop ? laneX(s) : W - inset));
      c.setAttribute("cy", fx(y));
      c.setAttribute("r", desktop ? "8" : "6");
      this.pins.appendChild(c);
      pins.push({ el: c, y });
    }
    this.pinList = pins;

    // الوجهة — مربّعٌ ٢٢ على الهاتف و٢٦ على الحاسوب، والـX بقضيبين ٣٨ و٥٢ (المقاسُ على الأب، والحركةُ على الأبناء)
    this.end.setAttribute("transform", `translate(${fx(destX)} ${fx(destY)})`);
    $(".end-scale", this.end).setAttribute("transform", desktop ? "scale(1.2)" : "");
    this.destY = destY;

    // السيارة: ٢٠×٣٨ على الحاسوب و١٤×٢٦ على الهاتف — **تقف تحت دائرة الانطلاق** وفوق الوجهة
    this.carScale.setAttribute("transform", desktop ? "scale(1.43)" : "");
    this.parkY = startY + (desktop ? 55 : 38);
    this.endY = destY - (desktop ? 50 : 44);
    this.lenAt = (y) => {
      let lo = 0;
      let hi = this.len;
      for (let i = 0; i < 24; i++) {
        const m = (lo + hi) / 2;
        if (this.drawn.getPointAtLength(m).y < y) lo = m;
        else hi = m;
      }
      return lo;
    };
    this.rootTop = rootTop;
    this.update();
  }

  placeCar(L) {
    const p = this.drawn.getPointAtLength(L);
    const q = this.drawn.getPointAtLength(Math.min(this.len, L + 3));
    const back = this.drawn.getPointAtLength(Math.max(0, L - 3));
    const [dx, dy] = q.x === p.x && q.y === p.y ? [p.x - back.x, p.y - back.y] : [q.x - p.x, q.y - p.y];
    // **المقدّمةُ مع اتّجاه السير**: الزاويةُ المماسّة + ٩٠° (مقدّمةُ الرسم نحو الأعلى)
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    this.car.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${ang.toFixed(1)})`);
    this.car.classList.toggle("is-women", !!this.women && p.y >= this.women[0] && p.y <= this.women[1]);
    return p;
  }

  update() {
    if (!this.len) return;
    if (reduced) {
      // **لا شيءَ يتحرّك**: المرسومُ كاملاً، والسيارةُ واقفةٌ فوق الوجهة، والـX متكوّن
      this.drawn.style.strokeDashoffset = "0";
      this.placeCar(this.lenAt(this.endY));
      this.pinList.forEach((pt) => pt.el.classList.add("is-lit"));
      this.svg.classList.add("is-formed");
      return;
    }
    const sy = window.scrollY;
    const vh = window.innerHeight;
    // **تبدأ واقفةً ثمّ تلحق ٥٨٪ من الشاشة** خلال أوّل ٥٨٪ من التمرير — منحدرٌ رتيبٌ لا قفزة
    const parkDoc = this.rootTop + this.parkY;
    const want = sy + 0.58 * vh;
    const lag = Math.max(0, 0.58 * vh - parkDoc);
    const ramp = Math.max(1, 0.58 * vh);
    const ty = Math.max(this.parkY, Math.min(this.endY, want - lag * Math.max(0, 1 - sy / ramp) - this.rootTop));
    const L = this.lenAt(ty);
    const p = this.placeCar(L);
    const atEnd = ty >= this.endY - 1;
    // **واقفةً لا مرسومَ خلفها** — في أعلى الصفحة يظهر المسارُ الباهتُ وحده كما في W01، لا خطٌّ من دائرة الانطلاق إليها
    const parked = ty <= this.parkY + 0.5;
    this.drawn.style.strokeDashoffset = atEnd ? "0" : parked ? String(this.len) : String(this.len - L);
    this.pinList.forEach((pt) => pt.el.classList.toggle("is-lit", pt.y <= p.y + 4));
    if (atEnd && !this.arrived) {
      this.arrived = true;
      this.svg.classList.add("is-arrived");
    }
  }
}

/* ═══════════════════ الواجهةُ على الحاسوب — الهاتفُ يرتفع أبطأ من الصفحة ═══ */

function parallax() {
  const phone = $("[data-parallax]");
  if (!phone || reduced) return;
  let raf = 0;
  const run = () => {
    raf = 0;
    const sy = window.scrollY;
    phone.style.translate = desktopMq.matches && sy < window.innerHeight * 1.5 ? `0 ${(-0.07 * sy).toFixed(1)}px` : "";
  };
  window.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(run); }, { passive: true });
  run();
}

/* ═══════════════════ الإقلاع ═══════════════════════════════════════════ */

let route = null;

(async function boot() {
  window.__taxoMotion = true;
  reveal();
  parallax();
  const root = $("#taxo-root");
  if (root) route = new Route(root);

  const site = await readDoor();
  if (site) {
    setText("[data-site='hero_title']", site.hero_title);
    setText("[data-site='hero_subtitle']", site.hero_subtitle);
    setText("[data-site='hero_note']", site.hero_note);
    setText("[data-site='support_email']", site.support_email);
    setText("[data-site='privacy_email']", site.privacy_email);

    const support = $("a[data-site-href='support_email']");
    if (support && site.support_email) support.href = `mailto:${site.support_email}`;
    const privacy = $("a[data-site-href='privacy_email']");
    if (privacy && site.privacy_email) privacy.href = `mailto:${site.privacy_email}`;

    // **الشريطُ الإعلانيّ** — ثلاثةُ حقول: مفتاحٌ ونصٌّ ورابط. ومطفأٌ لا يُرسم.
    const bar = $("[data-announce]");
    if (bar) {
      if (site.announce_enabled && site.announce_text) {
        $("[data-announce-text]", bar).textContent = site.announce_text;
        const link = $("[data-announce-link]", bar);
        if (site.announce_url) link.href = site.announce_url;
        else {
          link.removeAttribute("href");
          $("[data-announce-arrow]", bar)?.remove();
        }
        bar.removeAttribute("hidden");
      } else bar.remove();
    }

    // **«تابعنا»** (SPEC §١٦٣، أمرُ المالك ١١/١٢): حساباتُ سوق هذه النسخة كما رُتّبت في اللوحة — **ولا قسمَ فوق لا شيء**.
    renderFollow(site.social_links);

    // **السياساتُ خلف مفتاحها** (§٥٢٫٦) — ولا تُعرض على مستخدمٍ قبل المراجعة. وحذفُ الحساب ليس خلفه.
    if (!site.policies_public) $$("[data-policy-link]").forEach((el) => el.remove());

    applyHidden(site.hidden_sections, "data-section");
    applyHidden(site.hidden_cards, "data-card");

    // **خدمةٌ مطفأةٌ في الأردن تُرسم «قريباً»** — ولا تختفي بلا أثر. والمخفيّةُ أُزيلت أعلاه.
    $$("[data-feature]").forEach((el) => {
      if (site.features && site.features[el.dataset.feature] === false) markSoon(el);
    });
    markNew(site.new_cards);
    // **قسمٌ بلا بطاقةٍ لا يُرسم عنوانُه فوق فراغ**
    const services = $("[data-services]");
    if (services && !services.children.length) $$('[data-section="services"]').forEach((el) => el.remove());

    faq(site);
    download(site);
    route?.build();
  }

  await offer();
})();

// ═══ «تابعنا» — أيقوناتُ المنصّات الرسميّة أحاديّةَ اللون (simple-icons، CC0) ══════════════════════════════════════════
const SVG_NS = "http://www.w3.org/2000/svg";
const SOCIAL = {
  facebook: ["فيسبوك", "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"],
  instagram: ["إنستغرام", "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"],
  tiktok: ["تيك توك", "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"],
  x: ["X", "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"],
  youtube: ["يوتيوب", "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"],
};

function renderFollow(list) {
  const row = $("[data-social-row]");
  const line = $("[data-social-line]");
  const links = (Array.isArray(list) ? list : []).filter((l) => SOCIAL[l.network] && /^https:\/\//.test(l.url || ""));
  if (!links.length) {
    row?.remove();
    line?.remove();
    return;
  }
  if (row) {
    for (const link of links) {
      const [name, d] = SOCIAL[link.network];
      const a = document.createElement("a");
      a.href = link.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.setAttribute("aria-label", `TAXO على ${name}`);
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", d);
      path.setAttribute("fill", "currentColor");
      svg.append(path);
      a.append(svg);
      row.append(a);
    }
    row.removeAttribute("hidden");
  }
  if (line) {
    line.append("تابعنا: ");
    links.forEach((link, i) => {
      if (i) line.append(" · ");
      const a = document.createElement("a");
      a.href = link.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = SOCIAL[link.network][0];
      line.append(a);
    });
    line.removeAttribute("hidden");
  }
}
