/**
 * **تأثيراتُ الخريطة الاثنا عشر** (أمرُ المالك ٢٠٢٦-١٢-١٦ الرابع) — رسمٌ واحدٌ للخريطة والمتجر واللوحة.
 *
 * `mountFx` تبني عنصرَ التأثير (الحركةُ كلُّها في `fx.css`)، و`<FxSwatch>` معاينتُه في بطاقة المتجر: حول سيارةٍ أو وحدَه،
 * **ويتوقّف حين تغيب البطاقةُ عن الشاشة** — فاثنا عشر تأثيراً في قائمةٍ لا تحرّك إلا ما يُرى.
 *
 * والمفاتيحُ مرآةُ `MAP_EFFECTS` في الخلفيّة (`models/vehicle_skin.py`) — **والاسمُ هنا للمعاينة وحدَها**: اسمُ التأثير في المتجر
 * يأتي من صفِّه (`name`) كما تأتي أسماءُ المركبات.
 */
import { useEffect, useRef } from "react";

import "./fx.css";

export type FxKey =
  | "pulse" | "ripple" | "orbit"
  | "glow" | "halo" | "prism"
  | "trail" | "sparkle" | "comet"
  | "founder" | "crest" | "dawn"
  // المجموعةُ الثانية (أمرُ المالك ١٧/١٢ السابع)
  | "radar" | "beacon" | "brackets"
  | "aurora" | "neon" | "vortex"
  | "crown" | "meteor" | "spotlight"
  | "starburst" | "laurel" | "fireworks";
export type FxTier = "rare" | "excellent" | "golden" | "founder";

/** الترتيبُ ترتيبُ العرض: الفئاتُ صعوداً، ثمّ المؤسِّس */
export const FX: readonly { key: FxKey; name: string; tier: FxTier }[] = [
  { key: "pulse", name: "نبض السماء", tier: "rare" },
  { key: "ripple", name: "موجة", tier: "rare" },
  { key: "orbit", name: "مدار", tier: "rare" },
  { key: "glow", name: "توهّج", tier: "excellent" },
  { key: "halo", name: "هالة", tier: "excellent" },
  { key: "prism", name: "منشور", tier: "excellent" },
  { key: "trail", name: "أثرٌ ذهبيّ", tier: "golden" },
  { key: "sparkle", name: "شرر", tier: "golden" },
  { key: "comet", name: "مذنّب", tier: "golden" },
  { key: "founder", name: "توهّج المؤسِّس", tier: "founder" },
  { key: "crest", name: "ختم المؤسِّس", tier: "founder" },
  { key: "dawn", name: "فجر", tier: "founder" },
  { key: "radar", name: "رادار", tier: "rare" },
  { key: "beacon", name: "منارة", tier: "rare" },
  { key: "brackets", name: "إطار", tier: "rare" },
  { key: "aurora", name: "شفق", tier: "excellent" },
  { key: "neon", name: "نيون", tier: "excellent" },
  { key: "vortex", name: "دوّامة", tier: "excellent" },
  { key: "crown", name: "تاج", tier: "golden" },
  { key: "meteor", name: "نيازك", tier: "golden" },
  { key: "spotlight", name: "أضواء", tier: "golden" },
  { key: "starburst", name: "نجمة المؤسِّس", tier: "founder" },
  // **للهدايا الخاصّة وحدَها** — لا تُباع (`gift_only`)
  { key: "laurel", name: "إكليل", tier: "golden" },
  { key: "fireworks", name: "ألعاب نارية", tier: "golden" },
];

const KEYS = new Set<string>(FX.map((fx) => fx.key));
/** كم ابناً يحتاج التأثير — والباقي بالعنصرين الزائفين وحدَهما */
const SPANS: Partial<Record<FxKey, number>> = {
  trail: 3, sparkle: 4, orbit: 1,
  beacon: 4, brackets: 4, vortex: 3, crown: 5, meteor: 2, laurel: 2, fireworks: 3,
};

export function isFxKey(value: unknown): value is FxKey {
  return typeof value === "string" && KEYS.has(value);
}

/** **عنصرُ التأثير** حول سيارةٍ مقاسُها `carPx` — `null` لمفتاحٍ لا يُعرف (خلفيّةٌ أحدثُ من التطبيق: لا شيءَ يُرسم بدلَ شكلٍ مكسور). */
export function mountFx(key: string | null | undefined, carPx: number): HTMLElement | null {
  if (!isFxKey(key)) return null;
  const fx = document.createElement("div");
  fx.className = `taxo-fx taxo-fx-${key}`;
  fx.setAttribute("aria-hidden", "true");
  fx.style.setProperty("--fx-size", `${Math.round(carPx * 1.7)}px`);
  for (let i = 0; i < (SPANS[key] ?? 0); i += 1) fx.appendChild(document.createElement("span"));
  return fx;
}

/** **معاينةُ التأثير بحركته** — في بطاقة المتجر واللوحة. `carSrc` صورةُ سيارةٍ من فوق تُرسم في وسطه (أو نقطةٌ بلا صورة). */
export function FxSwatch({ effect, carSrc, size = 72, className }: { effect: string; carSrc?: string | null; size?: number; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = host.current;
    if (!box) return undefined;
    const carPx = Math.round(size / 1.9);
    const fx = mountFx(effect, carPx);
    if (fx) box.prepend(fx);
    // **ما لا يُرى لا يتحرّك** — والمتصفّحاتُ بلا IntersectionObserver تبقى متحرّكة (لا شيءَ يُكسر)
    let observer: IntersectionObserver | null = null;
    if (fx && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(([entry]) => fx.classList.toggle("taxo-fx-paused", !entry?.isIntersecting));
      observer.observe(box);
    }
    return () => {
      observer?.disconnect();
      fx?.remove();
    };
  }, [effect, size]);
  const carPx = Math.round(size / 1.9);
  return (
    <div
      ref={host}
      className={className}
      aria-hidden="true"
      style={{ position: "relative", width: size, height: size, display: "grid", placeItems: "center", flex: "none" }}
    >
      {carSrc ? (
        <img src={carSrc} alt="" width={carPx} height={carPx} style={{ position: "relative", objectFit: "contain", filter: "drop-shadow(0 2px 3px rgb(0 0 0 / 0.35))" }} />
      ) : (
        <span style={{ position: "relative", width: carPx * 0.42, height: carPx * 0.78, borderRadius: carPx * 0.2, background: "var(--t2-ink, #14161a)", opacity: 0.85 }} />
      )}
    </div>
  );
}
