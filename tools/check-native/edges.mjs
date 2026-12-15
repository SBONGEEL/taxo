/**
 * **حوافُّ الشاشة مقيسةً** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثالث) — دالّةٌ تُرسل إلى الصفحة وتعيد ما خالف، يستعملها `check-native.mjs` (CI)
 * و`edges-run.mjs` (اللقطاتُ والمصفوفةُ على الجهاز). **حواشي الأمان تُحاكى** (`Emulation.setSafeAreaInsetsOverride`): متصفّحٌ بلا حوافّ
 * يُرجع صفراً، فيمرّ كلُّ شيءٍ فيه — وهو بعينه كيف مرّ «عروضي» المقصوص في `check:native` قبل هذا الملفّ.
 *
 * تقيس في كلِّ موضعِ تمرير (أعلى · منتصف · آخر):
 *   1. **الشريطُ** (`.t2-edge-top`) موجودٌ، ثابتٌ، بارتفاع شريط الساعة بالضبط، وفوق كلِّ طبقة — فلا يُرسم شيءٌ فوق الساعة.
 *   2. **لا عنصرَ لاصقاً أو ثابتاً في أعلى الشاشة** في صفحةٍ تتمرّر (غيرُ الشريط وشارة «وضع تجريبي» وما يُعلَن عن نفسه).
 *   3. **في أعلى الصفحة لا يبدأ نصٌّ تحت شريط الساعة** — الصفحةُ تحجز مكانَه.
 *   4. **في آخرها لا يختفي شيءٌ تحت الشريط السفليّ** — آخرُ نصٍّ أو زرٍّ أو صورةٍ فوق أعلى ما يُرسم منه؛ **وبلا شريطٍ فوق أزرار النظام**.
 *   5. **لا نصَّ مقطوعاً**: صندوقٌ يقصّ نصّه (أفقيّاً بلا نقاط، أو عموديّاً بلا `line-clamp`).
 *   6. **لا نصَّ متداخلاً**: سطرا نصٍّ من عنصرين مختلفين يتراكبان.
 */

/** تُرسل إلى الصفحة: `page.evaluate(edgeFindings, { top, bottom, where })` — `where`: top | mid | end. */
export function edgeFindings({ top, bottom, where }) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out = [];
  const name = (el) => {
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
    const text = (el.getAttribute?.("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24);
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}${text ? ` «${text}»` : ""}`;
  };
  // **وما في `<details>` مطويّةٍ لا يُرى** (مساعدةُ اللوحة «؟»، خطواتُ التركيب): Chromium يخفي صناديقَها بـ`content-visibility` فتبدو ظاهرةً لـ`getComputedStyle`
  const folded = (el) => !!el.closest("details:not([open])") && !el.closest("summary");
  const visible = (el, st) => st.visibility !== "hidden" && st.display !== "none" && Number(st.opacity) > 0.05 && !folded(el);
  const inModal = (el) => !!el.closest('[aria-modal="true"]');
  const BAR = ".t2-fb, .t2-nav, [data-tabbar], .ad-tabbar";
  // ما يُعلن أنه طبقةٌ فوق الصفحة بقصد: الشريطُ نفسُه، وشارةُ وضع العرض، والإشعاراتُ المؤقّتة، ولافتةُ الاتّصال، والشريطُ السفليّ
  const ALLOWED_FIXED = '.t2-edge-top, .demo-banner, [role="status"], [role="alert"], [aria-live], .t2-toast, .toast, [data-edge-allowed]';

  // ── ١: الشريط ─────────────────────────────────────────────────────────────────────────────────────
  const shield = document.querySelector(".t2-edge-top");
  if (!shield) out.push("لا شريطَ لشريط الساعة (`ScreenEdges` غيرُ مركَّب)");
  else {
    const st = getComputedStyle(shield);
    const r = shield.getBoundingClientRect();
    if (st.position !== "fixed" || Math.abs(r.top) > 0.5) out.push(`الشريطُ ليس ثابتاً في الأعلى (${st.position} @${Math.round(r.top)})`);
    if (Math.abs(r.height - top) > 1) out.push(`ارتفاعُ الشريط ${Math.round(r.height)} لا ${top} (ارتفاعُ شريط الساعة)`);
    if (st.display === "none" || st.visibility === "hidden") out.push("الشريطُ مخفيّ");
  }

  // صناديقُ التمرير — والمستندُ نفسُه
  const scrollers = [];
  const doc = document.scrollingElement || document.documentElement;
  if (doc.scrollHeight > doc.clientHeight + 1) scrollers.push(doc);
  for (const el of document.body.querySelectorAll("*")) {
    const st = getComputedStyle(el);
    if (/(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 1 && el.clientHeight > vh * 0.4) scrollers.push(el);
  }
  const scrolls = scrollers.length > 0;

  // ── ٢: لاصقٌ أو ثابتٌ في الأعلى ───────────────────────────────────────────────────────────────────
  if (scrolls) {
    for (const el of document.body.querySelectorAll("*")) {
      const st = getComputedStyle(el);
      if (st.position !== "sticky" && st.position !== "fixed") continue;
      if (!visible(el, st) || inModal(el)) continue;
      if (el.matches(ALLOWED_FIXED) || el.closest(ALLOWED_FIXED) || el.closest(BAR)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= vh) continue;
      // طبقةٌ تملأ الشاشة (إطارُ مسارٍ أو خلفيّة) لا شريط: يُعدّ ما كان شريطاً — عرضٌ واسعٌ وارتفاعٌ قصيرٌ في أعلى الشاشة
      if (r.height > vh * 0.6) continue;
      if (st.position === "sticky" && st.top !== "auto" && r.top < top + 140) out.push(`عنصرٌ لاصقٌ في أعلى الشاشة — ${name(el)} @${Math.round(r.top)}`);
      if (st.position === "fixed" && r.top < top + 100 && r.width > vw * 0.5) out.push(`شريطٌ ثابتٌ في أعلى الشاشة — ${name(el)} @${Math.round(r.top)} ارتفاعُه ${Math.round(r.height)}`);
    }
  }

  // عناصرُ النصّ الظاهرة: لها عقدةُ نصٍّ غيرُ فارغة، خارجَ الشريط والنوافذ والطبقات الثابتة
  const fixedAncestor = (el) => {
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const ps = getComputedStyle(p).position;
      if (ps === "fixed") return true;
    }
    return false;
  };
  const clipCache = new Map();
  const ancestorClip = (el) => {
    if (clipCache.has(el)) return clipCache.get(el);
    let box = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (ps.overflowX === "visible" && ps.overflowY === "visible") continue;
      const pr = p.getBoundingClientRect();
      box = { left: Math.max(box.left, pr.left), right: Math.min(box.right, pr.right), top: Math.max(box.top, pr.top), bottom: Math.min(box.bottom, pr.bottom) };
    }
    clipCache.set(el, box);
    return box;
  };
  const behindLayer = (el, x, y) => {
    for (const layer of document.elementsFromPoint(x, y)) {
      if (layer === el || layer.contains(el) || el.contains(layer)) return false;
      const lr = layer.getBoundingClientRect();
      const ls = getComputedStyle(layer);
      const solid = ls.backgroundColor !== "rgba(0, 0, 0, 0)" && ls.backgroundColor !== "transparent";
      if (lr.width * lr.height > vw * vh * 0.5 && solid) return true;
    }
    return false;
  };
  const isIcon = (e) => !!e.closest(".t2-icon");
  const isBadge = (e) => {
    const r = e.getBoundingClientRect();
    return r.width <= 44 && r.height <= 28 && [e, e.parentElement].some((p) => p && getComputedStyle(p).position === "absolute");
  };
  const ancestorsOf = (el) => {
    const chain = [];
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) chain.push(p);
    return chain;
  };
  const texts = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const st = getComputedStyle(el);
    if (!visible(el, st)) continue;
    if (el.closest(BAR) || el.closest(ALLOWED_FIXED) || el.closest("#boot") || el.closest(".mapboxgl-map") || el.closest("svg")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    texts.push({ el, st, r });
  }

  // ── ٠: **لا صفحةَ بعنوانٍ وحده** (`design/TAXO-UI-RULES.md` §٦ — «ولا صفحةَ بيضاءَ بلا شيء») ─────────────────────
  // قِيس على S21 ١٥/١٢: «عروضي» تبلع خطأَ طلبها فتبقى عنواناً فوق فراغ. **فما في الصفحة غيرُ العنوان**: نصٌّ، أو حالٌ معلَنة
  // (`role="status"` — حلقةُ الانتظار بلا نصّ)، أو صورةٌ أو خريطة.
  if (where === "top") {
    const content = texts.filter(({ el }) => !el.closest("h1, .t2-head, .t2-title, .t2-h1, [aria-modal='true']"));
    // **الحالُ المعلَنةُ تُعدّ ولو كانت في `ALLOWED_FIXED`** (`role="alert"` و`role="status"` هما الخطأُ والانتظار بعينهما) — ما يُستثنى الشريطان والشارة
    const shown = [...document.querySelectorAll('[role="status"], [role="alert"], img, canvas, .mapboxgl-map, .maplibregl-map, input, button, a[href]')].some((el) => {
      if (el.closest(BAR) || el.closest(".t2-edge-top, .demo-banner, #boot") || el.closest("h1, .t2-head")) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && visible(el, getComputedStyle(el));
    });
    if (!content.length && !shown) out.push("صفحةٌ بعنوانٍ وحده — لا محتوى ولا «جارٍ التحميل» ولا خطأ ولا «فارغ»");
  }

  // ── ٠ب: **لا تسميةَ شريطٍ ولا عنوانَ مقصوصٌ بنقاط** — قِيس على S21 ١٥/١٢ بخطّ ١٣٠٪ وحجمِ عرضٍ كبير: «عروض…» «الرئيـ…» في الشريط السفليّ،
  // والفحصُ كان يتخطّى الشريطَ كلَّه. **الاسمُ والمكانُ والعنوانُ المكتوبُ بيد المستخدم يُقصّ بقصد** (طولُه لا حدَّ له)؛ أمّا ما كتبناه نحن فيتّسع.
  if (where === "top") {
    for (const el of document.querySelectorAll(".t2-fb-label, .t2-nav-label, h1, .t2-title")) {
      const st = getComputedStyle(el);
      if (st.textOverflow !== "ellipsis" || !visible(el, st)) continue;
      if (el.scrollWidth > el.clientWidth + 1) out.push(`نصٌّ مقصوصٌ بنقاط — ${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} «${(el.textContent || "").trim().slice(0, 30)}»`);
    }
  }

  // ── ٣: نصٌّ يبدأ تحت شريط الساعة والصفحةُ في أعلاها ──────────────────────────────────────────────
  if (where === "top" && top > 0) {
    for (const { el, r } of texts) {
      if (inModal(el) || fixedAncestor(el)) continue;
      if (r.bottom > 0 && r.top < top - 1 && r.left < vw && r.right > 0) {
        out.push(`نصٌّ تحت شريط الساعة في أعلى الصفحة — ${name(el)} @${Math.round(r.top)}`);
        break;
      }
    }
  }

  // ── ٤: آخرُ الصفحة فوق الشريط السفليّ — أو فوق أزرار النظام ─────────────────────────────────────────
  if (where === "end") {
    const bar = [...document.querySelectorAll(BAR)].find((b) => {
      const st = getComputedStyle(b);
      const r = b.getBoundingClientRect();
      return visible(b, st) && r.width > vw * 0.5 && r.bottom >= vh - 2 && st.display !== "none";
    });
    let limit = vh - bottom;
    let against = "أزرار النظام";
    if (bar) {
      const drawn = [...bar.querySelectorAll(".t2-fb-glass, .t2-fb-disc, .t2-nav-band, .t2-nav-row, .ad-tab")]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.height > 0)
        .map((r) => r.top);
      limit = drawn.length ? Math.min(...drawn) : bar.getBoundingClientRect().top;
      against = "الشريط السفليّ";
    }
    let last = null;
    const candidates = [...texts.map((t) => t.el), ...document.body.querySelectorAll("button, a[href], input, select, textarea, img, [role=button]")];
    for (const el of candidates) {
      // **ما على الخريطة** (سيّاراتٌ ودبابيس) يقع حيث يقع على الأرض — الخريطةُ تمتدّ تحت الشريط بقصد، وليست «آخرَ الصفحة»
      if (el.closest(BAR) || el.closest(ALLOWED_FIXED) || inModal(el) || fixedAncestor(el) || el.closest("#boot") || el.closest(".mapboxgl-map, .maplibregl-map")) continue;
      const st = getComputedStyle(el);
      if (!visible(el, st)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.top >= vh || r.bottom <= 0) continue;
      if (!last || r.bottom > last.r.bottom) last = { el, r };
    }
    if (scrolls && last && last.r.bottom > limit + 1) {
      out.push(`آخرُ الصفحة تحت ${against} — ${name(last.el)} أسفلُه ${Math.round(last.r.bottom)} و${against} من ${Math.round(limit)}`);
    }
  }

  // ── ٥: نصٌّ مقطوع ─────────────────────────────────────────────────────────────────────────────────
  let cut = 0;
  for (const { el, st, r } of texts) {
    if (cut >= 3) break;
    if (r.bottom <= top || r.top >= vh) continue;
    // **نصُّ قارئ الشاشة** (`.sr-only`: صندوقٌ ١×١ مقصوصٌ بقصد) لا يُرى أصلاً
    if (r.width <= 2 || r.height <= 2) continue;
    const clipsX = /(hidden|clip)/.test(st.overflowX) && el.scrollWidth > el.clientWidth + 1 && st.textOverflow !== "ellipsis";
    const clamp = st.webkitLineClamp && st.webkitLineClamp !== "none";
    const clipsY = /(hidden|clip)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 2 && !clamp && el.clientHeight > 0;
    if (clipsX || clipsY) {
      out.push(`نصٌّ مقطوع ${clipsX ? "أفقيّاً" : "عموديّاً"} — ${name(el)} (${clipsX ? el.scrollWidth + "/" + el.clientWidth : el.scrollHeight + "/" + el.clientHeight})`);
      cut += 1;
    }
  }

  // ── ٦: نصٌّ مغطّى أو متداخل ──────────────────────────────────────────────────────────────────────
  // **سطورُ النصّ لا صناديقُ العناصر**: صندوقُ عنصرٍ قد يكون أوسعَ من نصّه، والتداخلُ الذي يُرى هو تراكبُ الحروف.
  // **وما يُرى هو ما تعيده `elementFromPoint`**: سطرٌ في وسطه زرٌّ أو بطاقةٌ ليست منه = نصٌّ مغطّى؛ وما تحت طبقةٍ تملأ الشاشة
  // (صفحةٌ خلف نافذة الترحيب) لا يُرى أصلاً فلا يُعدّ. والسطرُ يُقصّ بصندوق عنصره (نقاطُ «…» تُخفي ما بعدها بقصد)
  const lines = [];
  const limitY = vh - bottom;
  const BOTTOM_BAR = [...document.querySelectorAll(BAR)].map((b) => b.getBoundingClientRect()).filter((r) => r.height > 0);
  const barTop = BOTTOM_BAR.length ? Math.min(...BOTTOM_BAR.map((r) => r.top)) : vh;
  for (const { el, r, st } of texts) {
    if (r.bottom <= top || r.top >= vh) continue;
    const clip = /(hidden|clip)/.test(st.overflowX) || /(hidden|clip)/.test(st.overflowY);
    for (const node of el.childNodes) {
      if (node.nodeType !== 3 || !node.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const raw of range.getClientRects()) {
        // **ويُقصّ بكلِّ أبٍ يقصّ** (صندوقُ تمريرٍ داخليٌّ فوق زرٍّ ثابت، `.t2-sub-scroll`): ما خرج من نافذة أبيه لا يُرى، فلا يُعدّ مغطّى
        const v = clip ? { left: Math.max(raw.left, r.left), right: Math.min(raw.right, r.right), top: Math.max(raw.top, r.top), bottom: Math.min(raw.bottom, r.bottom) } : raw;
        const a = ancestorClip(el);
        const box = { left: Math.max(v.left, a.left), right: Math.min(v.right, a.right), top: Math.max(v.top, a.top), bottom: Math.min(v.bottom, a.bottom) };
        // **رقمٌ كبيرٌ بسطرٍ مضغوط** (`line-height: 1`، «صافي اليوم» ٤٦px): صندوقُ المدى يضمّ مكانَ الهوابط والحروفُ أرقامٌ بلا هوابط — فيُقاس
        // بصندوق السطر (وسطُه وسطُ المدى). **ولا يُفعل بالعربيّة**: تشكيلُها وهوابطُها تخرج من سطرٍ مضغوطٍ حقّاً فيبقى صندوقُها كاملاً
        const lh = parseFloat(st.lineHeight);
        if (lh > 0 && lh < raw.height && !/[\u0600-\u06FF]/.test(node.textContent)) {
          const mid = (raw.top + raw.bottom) / 2;
          box.top = Math.max(box.top, mid - lh / 2);
          box.bottom = Math.min(box.bottom, mid + lh / 2);
        }
        box.width = box.right - box.left;
        box.height = box.bottom - box.top;
        if (box.width <= 2 || box.height <= 2) continue;
        const cx = box.left + box.width / 2;
        const cy = box.top + box.height / 2;
        // خارجَ الشاشة أفقيّاً (صفُّ رقائقَ يتمرّر جانبيّاً) لا يُرى بقصد
        if (cx < 0 || cx >= vw) continue;
        if (cy <= top || cy >= Math.min(limitY, barTop)) continue;
        // **أيقونةٌ لا تستقبل اللمس** (`pointer-events: none`: عدسةُ البحث فوق حقله) لا تعيدها `elementFromPoint` — فما تحتها ليس غطاءً لها
        if (st.pointerEvents === "none") {
          lines.push({ el, box });
          continue;
        }
        const hit = document.elementFromPoint(cx, cy);
        if (!hit) continue;
        const own = hit === el || el.contains(hit) || hit.contains(el);
        if (!own) {
          const hr = hit.getBoundingClientRect();
          // طبقةٌ تملأ الشاشة، أو الشريطُ، أو ما يُعلن نفسَه ⇐ ما تحته غيرُ ظاهرٍ بقصد
          if (hr.width * hr.height > vw * vh * 0.5 || hit.closest(BAR) || hit.closest(ALLOWED_FIXED) || hit.closest('[aria-modal="true"]')) continue;
          // **وما تحت طبقةٍ كاملةٍ معتمة** (صفحةُ الدخول خلف نافذة الترحيب): في الكومة فوقه عنصرٌ يملأ الشاشة — ما فوقه زرُّ تلك الطبقة لا غطاءٌ لهذا
          if (behindLayer(el, cx, cy)) continue;
          // غطاءٌ شفّافٌ بلا خلفيّة (زرُّ لمسٍ فوق بطاقة، أو نصٌّ آخرُ فوقه) لا يُخفيه — فيبقى السطرُ في مقارنة التداخل أدناه
          // **والعتمةُ من الغطاء أو آبائه حتى أوّل أبٍ يجمعهما** (شعارُ رأسٍ لاصقٍ شفّافٌ وخلفيّتُه على الرأس)
          const chain = [hit, ...ancestorsOf(hit)].filter((p) => !p.contains(el));
          const opaque = chain.some((p) => {
            const ps = getComputedStyle(p);
            return (ps.backgroundColor !== "rgba(0, 0, 0, 0)" && ps.backgroundColor !== "transparent") || ps.backgroundImage !== "none";
          });
          // **غطاءٌ ثابتٌ يمرّ المحتوى تحته وهو يتمرّر**: في الأسفل (زرُّ «متابعة») لا يُعدّ إلا في آخر التمرير حين لا يبقى ما يُظهره،
          // وفي الأعلى (رأسُ قائمة اللوحة اللاصق) لا يُعدّ إلا في أعلاها — ما تمرّر تحته بعد ذلك مضى بقصد
          const pin = [hit, ...ancestorsOf(hit)].find((p) => /^(fixed|sticky)$/.test(getComputedStyle(p).position));
          const pinTop = pin ? pin.getBoundingClientRect().top < vh / 2 : false;
          const counts = opaque && (!pin || !scrolls || (pinTop ? where === "top" : where === "end"));
          lines.push(counts ? { el, box, coveredBy: hit } : { el, box });
          continue;
        }
        lines.push({ el, box });
      }
    }
  }
  let covered = 0;
  for (const line of lines) {
    if (!line.coveredBy || covered >= 3) continue;
    out.push(`نصٌّ مغطّى — ${name(line.el)} تحت ${name(line.coveredBy)}`);
    covered += 1;
  }
  const seen = lines.filter((line) => !line.coveredBy);
  lines.length = 0;
  lines.push(...seen);
  let overlaps = 0;
  for (let i = 0; i < lines.length && overlaps < 3; i++) {
    for (let j = i + 1; j < lines.length && overlaps < 3; j++) {
      const a = lines[i];
      const b = lines[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      // **شارةُ عددٍ على أيقونتها** (الجرسُ و«١٩») تركبها بقصد
      if ((isIcon(a.el) && isBadge(b.el)) || (isIcon(b.el) && isBadge(a.el))) continue;
      const w = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const h = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (w <= 2 || h <= 2) continue;
      const area = w * h;
      const small = Math.min(a.box.width * a.box.height, b.box.width * b.box.height);
      if (area > small * 0.25) {
        out.push(`نصّان متداخلان — ${name(a.el)} و${name(b.el)}`);
        overlaps += 1;
      }
    }
  }
  return [...new Set(out)];
}

/** يمرّر المستندَ وكلَّ صندوق تمريرٍ ظاهر إلى نسبةٍ من مداه (٠ أعلى · ٠٫٥ منتصف · ١ آخر). */
export function scrollAll(fraction) {
  const all = [document.scrollingElement, ...document.body.querySelectorAll("*")];
  for (const el of all) {
    if (!el) continue;
    if (el !== document.scrollingElement && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) * fraction);
  }
}

/** **تكبيرُ النصّ كـWebView** (`setTextZoom`): كلُّ حجمِ خطٍّ محسوبٍ × النسبة، مرّةً لكلِّ عنصرٍ ولما يُضاف بعده — قراءةٌ قبل كتابة فلا تراكب. */
export function zoomText(percent) {
  const factor = percent / 100;
  // **ما يُضاف بعد التكبير** يرث حجمَ أبيه المكبَّر: ما ساواه وارثٌ لا يُكبَّر ثانيةً، وما خالفه حجمٌ خاصٌّ يُكبَّر
  const apply = (root, later) => {
    const els = [root, ...root.querySelectorAll("*")].filter((el) => el.nodeType === 1 && !el.dataset.tzoom);
    const sizes = els.map((el) => parseFloat(getComputedStyle(el).fontSize));
    const parents = els.map((el) => (el.parentElement ? parseFloat(getComputedStyle(el.parentElement).fontSize) : 0));
    els.forEach((el, i) => {
      if (!sizes[i]) return;
      el.dataset.tzoom = "1";
      if (later && Math.abs(sizes[i] - parents[i]) < 0.01) return;
      el.style.setProperty("font-size", `${(sizes[i] * factor).toFixed(2)}px`, "important");
    });
  };
  apply(document.body, false);
  if (!window.__tzoomObserver) {
    window.__tzoomObserver = new MutationObserver((records) => {
      for (const rec of records) for (const node of rec.addedNodes) if (node.nodeType === 1) apply(node, true);
    });
    window.__tzoomObserver.observe(document.body, { childList: true, subtree: true });
  }
}
