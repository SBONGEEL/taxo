/** **موضوعٌ واحدٌ في الشاشة** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثاني، البند ١ — SPEC §١٤١).
 *
 * صفحاتٌ تراكمت أقسامُها حتى صارت «الإعداداتُ» ثمانيةَ عشرَ قسماً في عمودٍ واحدٍ يبلغ ٣٥ ألفَ نقطةٍ على الهاتف، و«الموقعُ» عشرة.
 * **فالقسمُ الواحدُ يُعرض وحدَه، وفوقه شريطُ أقسامٍ** يُنتقل به — والمختارُ في الرابط (`?topic=`) فيُشارك ويُعاد إليه.
 *
 * ## ولمَ يُقرأ من الشجرة المرسومة لا من خاصّيّةٍ تكتبها كلُّ شاشة
 *
 * **الأقسامُ مكتوبةٌ في الشاشات قائمةً سلفاً** (`<section>` بعنوانه، أو بطاقةٌ بعنوانها)، وإعادةُ كتابة كلِّ شاشةٍ لتسرد أقسامَها
 * **قائمةٌ ثانيةٌ تُنسى أوّلَ قسمٍ يُضاف** — وهو الشكلُ الثامن بعينه. فيُقرأ ما رُسم: حاويةٌ فيها **خمسةُ أقسامٍ فأكثر** لكلٍّ عنوانُه.
 *
 * ## والقسمُ المخفيُّ **يبقى مركَّباً** (`hidden` لا إزالة)
 *
 * ما كُتب في قسمٍ ثم انتُقل عنه **لا يضيع**، وزرُّ «احفظ» المشتركُ خارج الأقسام يحفظ الكلَّ كما كان. **فلا يتغيّر منطقُ أيِّ شاشة**:
 * هذا عرضٌ لا بنية.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";

import { Icon } from "@/taxo2";

/** أقلُّ عددٍ يُجعل به الأقسامُ موضوعات — **أربعةٌ تُقرأ في الصفحة بلا عناء** */
const MIN_TOPICS = 5;
/** **وأقسامٌ أعلنت نفسَها** (`data-topic-icon` على كلٍّ منها — رئيسيّةُ المشرف) تُجعل موضوعاتٍ من اثنين: قِيس أن إخفاءَ «دفع الخادم» عن النظير
 *  الكامل (أمرُ ١٦/١٢، ٣أ) أنزل رئيسيّتَه إلى أربعة أقسامٍ فاختفى الشريطُ كلُّه وعادت الأقسامُ عموداً — وهو ما أمر المالكُ بإزالته */
const MIN_DECLARED = 2;
/** **بطاقةٌ بعنوان**: `<section>` أو بطاقةٌ بصنفها أو بزواياها المدوّرة — **وعنوانُها أوّلُ عنوانٍ فيها** (لا عنوانُ قسمٍ داخليٍّ فيها) */
function isTopic(node: Element): HTMLElement | null {
  if (!(node instanceof HTMLElement)) return null;
  const cardLike =
    node.tagName === "SECTION" ||
    /\b(card|ad-card)\b/.test(node.className) ||
    parseFloat(getComputedStyle(node).borderTopLeftRadius) >= 10;
  if (!cardLike) return null;
  const heading = node.querySelector<HTMLElement>("h2, h3");
  return heading && !heading.closest(".ad-table") ? heading : null;
}

/** الحاويةُ التي فيها أكثرُ الأقسام — **ولا يُنظر داخل جدولٍ ولا نموذجٍ ولا حوار** (صفوفُها ليست أقساماً) */
type Found = { sections: HTMLElement[]; labels: string[]; icons: (string | null)[] };

function findTopics(root: HTMLElement): Found | null {
  let best: Found | null = null;
  const candidates = [root, ...root.querySelectorAll<HTMLElement>("div, main")];
  for (const box of candidates) {
    // الفحصُ الرخيصُ أوّلاً: أقلُّ من خمسةِ أبناءٍ لا يُقرأ إلا وفيه قسمٌ معلَن — فلا يُحسب نمطُ كلِّ حاويةٍ صغيرةٍ في كلِّ تغيّر
    if (box.childElementCount < MIN_DECLARED) continue;
    if (box.childElementCount < MIN_TOPICS && !box.querySelector(":scope > [data-topic-icon]")) continue;
    if (box.closest(".ad-table, form, dialog, .ad-modal, .ad-sheet")) continue;
    const sections: HTMLElement[] = [];
    const labels: string[] = [];
    const icons: (string | null)[] = [];
    for (const child of box.children) {
      const heading = isTopic(child);
      if (!heading) continue;
      sections.push(child as HTMLElement);
      // **العنوانُ وحدَه** — لا الشارةُ الملصقةُ به («مشتعل» · «٣ تنتظر»)
      const first = [...heading.childNodes].find((n) => n.textContent?.trim());
      labels.push((first?.textContent ?? heading.textContent ?? "").trim().slice(0, 40));
      // **أيقونةُ القسم إن سمّاها** (`data-topic-icon`، موافقةُ المالك ١٦/١٢ على رئيسيّة المشرف) — وقسمٌ لم يسمِّ واحدةً زرُّه كما كان
      icons.push((child as HTMLElement).dataset.topicIcon ?? null);
    }
    // **عناوينُ مكرّرةٌ تعني أن القراءةَ أخطأت** (بطاقاتُ سجلّاتٍ بعنوانٍ واحد) — فلا تُجعل موضوعات
    if (new Set(labels).size !== labels.length) continue;
    const declared = sections.length >= MIN_DECLARED && icons.every(Boolean);
    if ((sections.length >= MIN_TOPICS || declared) && (!best || sections.length > best.sections.length)) best = { sections, labels, icons };
  }
  return best;
}

export function Topics({ children }: { children: ReactNode }) {
  const body = useRef<HTMLDivElement | null>(null);
  const [params, setParams] = useSearchParams();
  const [labels, setLabels] = useState<string[]>([]);
  const [icons, setIcons] = useState<(string | null)[]>([]);
  const raw = Number(params.get("topic") ?? "0");
  const active = Number.isInteger(raw) && raw >= 0 && raw < labels.length ? raw : 0;

  const apply = useCallback(() => {
    const root = body.current;
    if (!root) return;
    const found = findTopics(root);
    const next = found?.labels ?? [];
    setLabels((prev) => (prev.join("\u0001") === next.join("\u0001") ? prev : next));
    const nextIcons = found?.icons ?? [];
    setIcons((prev) => (prev.join("\u0001") === nextIcons.join("\u0001") ? prev : nextIcons));
    found?.sections.forEach((section, index) => {
      section.hidden = index !== active;
    });
  }, [active]);

  useLayoutEffect(apply, [apply]);
  useEffect(() => {
    const root = body.current;
    if (!root) return;
    let frame = 0;
    // **الأقسامُ تصل متأخّرةً** (بياناتٌ تُحمَّل، شاشةٌ كسولة) — فيُعاد القراءةُ عند تغيّر الأبناء لا مرّةً عند التركيب
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [apply]);

  // **المختارُ ظاهرٌ كلُّه في الشريط المنزلق** (موافقةُ المالك ١٦/١٢: «الزر المختار واضح») — قِيس على ٣٦٠ بخطٍّ كبير أن الزرَّ المضغوطَ
  // بقي نصفُه خارج الحافّة؛ فيُمرَّر الشريطُ أفقيّاً إليه وحدَه، لا الصفحة
  const nav = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const strip = nav.current;
    const button = strip?.querySelector<HTMLElement>("button.on");
    if (!strip || !button) return;
    const s = strip.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    if (b.left < s.left) strip.scrollBy({ left: b.left - s.left - 16, behavior: "smooth" });
    else if (b.right > s.right) strip.scrollBy({ left: b.right - s.right + 16, behavior: "smooth" });
  }, [active, labels.length]);

  const choose = (index: number) => {
    const next = new URLSearchParams(params);
    if (index === 0) next.delete("topic");
    else next.set("topic", String(index));
    setParams(next, { replace: true });
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      {labels.length >= MIN_DECLARED ? (
        <nav ref={nav} className="ad-topics" aria-label="أقسام الصفحة">
          {labels.map((label, index) => (
            <button
              key={`${index}-${label}`}
              type="button"
              className={index === active ? "on" : undefined}
              aria-current={index === active ? "true" : undefined}
              onClick={() => choose(index)}
            >
              {icons[index] ? <Icon name={icons[index] as string} /> : null}
              {label}
            </button>
          ))}
        </nav>
      ) : null}
      <div ref={body} className="ad-topics-body">
        {children}
      </div>
    </>
  );
}
