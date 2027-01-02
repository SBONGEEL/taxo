/**
 * **ما يُرى على الشاشة يُقاس داخل الصفحة** — تُرسل إلى المتصفّح وتعيد ما خالف:
 *   ١ الصفحةُ أعرضُ من الشاشة · ٢ نصٌّ خارج الشاشة · ٣ نصٌّ خارج بطاقته أو زرِّه · ٤ نصٌّ مقطوعٌ بلا نقاط · ٥ زرٌّ أو حقلٌ مغطّى أو خارج الشاشة
 *   · ٦ نصّان متراكبان · ٧ آخرُ الصفحة تحت الشريط السفليّ.
 */
export function findings() {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const out = new Set();
  const name = (el) => {
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
    const text = (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 32);
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}${text ? ` «${text}»` : ""}`;
  };
  const SKIP = ".mapboxgl-map, .maplibregl-map, svg, canvas, .sr-only, [aria-hidden='true'], [role='img'], #boot, .aw, .ad-tabbar, [data-edge-allowed]";
  const shown = (el) => {
    if (el.closest("details:not([open])") && !el.closest("summary")) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const modal = [...document.querySelectorAll('[aria-modal="true"]')].filter(shown).pop();
  const root = modal ?? document.body;
  const chain = (el) => {
    const list = [];
    for (let p = el; p && p !== document.documentElement; p = p.parentElement) list.push(p);
    return list;
  };
  const scrollsX = (el) => chain(el).some((p) => /(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1);
  /** صندوقٌ يُرى: خلفيّةٌ أو حافّة — منه يُقال «خرج النصُّ من بطاقته» */
  const painted = (p) => {
    const s = getComputedStyle(p);
    const border = ["Top", "Right", "Bottom", "Left"].filter((side) => parseFloat(s[`border${side}Width`]) > 0 && !/, 0\)|transparent/.test(s[`border${side}Color`])).length;
    return border >= 3 || (!/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor) && parseFloat(s.borderTopLeftRadius) > 3);
  };

  if (document.documentElement.scrollWidth > vw + 1) out.add(`الصفحةُ أعرضُ من الشاشة (${document.documentElement.scrollWidth}/${vw})`);

  const lines = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || !node.textContent.trim() || el.closest(SKIP) || /^(SCRIPT|STYLE|OPTION|TITLE|NOSCRIPT)$/.test(el.tagName) || !shown(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    if (!rects.length) continue;
    const parents = chain(el);
    // **من يقصّ** — نقاطُ «…» وحدُّ الأسطر قصٌّ مقصود؛ وصندوقُ التمرير يُظهر ما فيه بالسحب
    let clip = null;
    let wanted = false;
    for (const p of parents) {
      const s = getComputedStyle(p);
      if (s.textOverflow === "ellipsis" && s.overflowX !== "visible") wanted = true;
      if (s.webkitLineClamp && s.webkitLineClamp !== "none") wanted = true;
      if (!clip && p !== document.body && p.id !== "root" && /(hidden|clip)/.test(s.overflowX + s.overflowY)) clip = p;
      if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) wanted = true;
      if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1 && p !== document.body) clip = null;
    }
    const box = parents.find((p) => painted(p));
    for (const r of rects) {
      if (wanted) continue;
      if (r.left < -1 || r.right > vw + 1) {
        out.add(`نصٌّ خارج الشاشة — ${name(el)} (${Math.round(r.left)}…${Math.round(r.right)} من ${vw})`);
        break;
      }
      if (clip) {
        const c = clip.getBoundingClientRect();
        if (r.left < c.left - 2 || r.right > c.right + 2 || r.bottom > c.bottom + 4) {
          out.add(`نصٌّ مقطوع — ${name(el)} داخل ${name(clip).slice(0, 40)}`);
          break;
        }
      }
      if (box) {
        const b = box.getBoundingClientRect();
        if (r.left < b.left - 2 || r.right > b.right + 2 || r.bottom > b.bottom + 4 || r.top < b.top - 4) {
          out.add(`نصٌّ خارج بطاقته — ${name(el)} من ${name(box).slice(0, 44)}`);
          break;
        }
      }
    }
    // **ما خرج من نافذة أبيه الذي يقصّ أو يتمرّر لا يُرى** — فلا يُعدّ فوق ما بعده
    const windows = parents.slice(1).filter((p) => p !== document.body && /(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX + getComputedStyle(p).overflowY)).map((p) => p.getBoundingClientRect());
    if (!wanted) for (const raw of rects) {
      const r = { left: Math.max(raw.left, ...windows.map((w) => w.left)), right: Math.min(raw.right, ...windows.map((w) => w.right)), top: Math.max(raw.top, ...windows.map((w) => w.top)), bottom: Math.min(raw.bottom, ...windows.map((w) => w.bottom)) };
      r.height = r.bottom - r.top;
      if (r.right - r.left > 2 && r.height > 2 && r.right > 0 && r.left < vw) lines.push({ el, r });
    }
  }

  // ٦: حروفٌ فوق حروف
  lines.sort((a, b) => a.r.top - b.r.top);
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length && lines[j].r.top < lines[i].r.bottom - 3; j++) {
      const a = lines[i];
      const b = lines[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      const fixed = (el) => chain(el).some((p) => /fixed|sticky/.test(getComputedStyle(p).position));
      if (w > 3 && h > Math.min(a.r.height, b.r.height) * 0.45 && fixed(a.el) === fixed(b.el)) out.add(`نصّان متراكبان — ${name(a.el)} و${name(b.el)}`);
    }
  }

  // ٥: كلُّ ما يُضغط يبلغه الإصبع حين يُمرَّر إليه
  const page = document.scrollingElement;
  const keep = page.scrollTop;
  const TOUCH = "button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox]";
  for (const el of root.querySelectorAll(TOUCH)) {
    if (el.closest(SKIP) || !shown(el) || getComputedStyle(el).pointerEvents === "none") continue;
    if (el.matches("input[type=file]") || scrollsX(el)) continue;
    // **مغطّىً في كلِّ موضعِ تمرير** — شريطٌ لاصقٌ يمرّ فوقه الزرُّ ثمّ يظهر ليس غطاءً
    let over = null;
    for (const block of ["center", "end", "start"]) {
      el.scrollIntoView({ block, inline: "nearest", behavior: "instant" });
      const r = el.getBoundingClientRect();
      if (r.width < 3 || r.height < 3) break;
      if (r.left < -1 || r.right > vw + 1) {
        out.add(`زرٌّ خارج الشاشة — ${name(el)} (${Math.round(r.left)}…${Math.round(r.right)} من ${vw})`);
        over = null;
        break;
      }
      const hit = document.elementFromPoint(r.left + r.width / 2, Math.min(Math.max(r.top + Math.min(r.height / 2, vh / 2), 1), vh - 1));
      const free = !hit || hit === el || el.contains(hit) || hit.contains(el) || hit.closest("label")?.contains(el) || el.closest("label")?.contains(hit);
      over = free ? null : hit;
      if (free) break;
    }
    if (over) out.add(`زرٌّ مغطّى — ${name(el)} تحت ${name(over)}`);
  }

  // ٧: آخرُ الصفحة فوق الشريط السفليّ
  if (!modal) {
    page.scrollTop = page.scrollHeight;
    const bar = [...document.querySelectorAll(".ad-tabbar")].find(shown);
    if (bar) {
      const drawn = [...bar.querySelectorAll("*")].filter(shown).map((e) => e.getBoundingClientRect().top);
      const top = drawn.length ? Math.min(...drawn) : bar.getBoundingClientRect().top;
      let last = null;
      for (const el of root.querySelectorAll(`${TOUCH}, p, span, b, li, td, h2, h3, img`)) {
        if (el.closest(SKIP) || !shown(el) || chain(el).some((p) => getComputedStyle(p).position === "fixed")) continue;
        const r = el.getBoundingClientRect();
        if (!last || r.bottom > last.r.bottom) last = { el, r };
      }
      if (last && last.r.bottom > top + 1) out.add(`آخرُ الصفحة تحت الشريط السفليّ — ${name(last.el)} (${Math.round(last.r.bottom)} والشريطُ من ${Math.round(top)})`);
    }
  }
  page.scrollTop = keep;
  return [...out];
}
