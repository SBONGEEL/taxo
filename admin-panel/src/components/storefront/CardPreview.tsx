/** المعاينة — **بالبطاقة نفسِها التي يرسمها التطبيق، لا بتقريبٍ لها**.
 *
 * **ولمَ معاينةٌ أصلاً**: المشرفُ يكتب عنواناً ويختار أيقونةً **ولا يرى ما
 * سيراه صاحبُ الهاتف** حتى يفتح التطبيق — فعنوانٌ يفيض على سطرين، أو أيقونةٌ
 * لا تناسب، **لا يُكتشفان إلا بعد الإشعال**، وقد رآهما الناسُ قبله.
 *
 * ## وثلاثةُ أشياءَ في هذا الملفّ مقصودةٌ ولا تُبسَّط
 *
 * **١) نسخةٌ لا استيراد.** الشبكةُ في التطبيقين تعيش داخل `react-router`
 * (تنادي `useNavigate`) وتقرأ أنواعَ التطبيق — **واستيرادُها هنا يجرّ الموجّه
 * وشجرتَه إلى اللوحة**. فهي منسوخةٌ بأصنافها حرفاً بحرف، **والسلّمُ واحدٌ في
 * الثلاثة** (`tailwind.config.js` نسخةٌ حرفيّةٌ من `DESIGN.md` §6) فالنسخُ
 * يعطي الشكلَ نفسَه لا شبيهاً به.
 *
 * **٢) والنسخةُ تُحرَس لا تُؤتمَن.** نسختان تفترقان أوّلَ تعديل — **فتصير
 * المعاينةُ تَعِد بما لا يقع**، وهو أسوأُ من لا معاينة. `tools/check-storefront-card.mjs`
 * يبصم بطاقتَي التطبيقين ويقابلهما بـ`CARD_FINGERPRINT` أدناه، **فمن غيّر
 * البطاقةَ هناك يقف هنا**.
 *
 * **٣) والصورةُ تُطلب ولا يُسأل عنها بحقل**: بايتاتٌ أو ٤٠٤ — وحقلٌ يقول «لها
 * صورة» بيتٌ ثانٍ للحقيقة يفترق عن الملفّ أوّلَ رفعٍ أو نزع.
 */

import { useEffect, useState } from "react";

import { bannerImageBlob } from "@/api/endpoints";
import type { PromoBannerRow, ServiceTileRow } from "@/api/types";
import { Glyph } from "@/components/storefront/IconPicker";
import { Icon, Wordmark } from "@/taxo2";

/** **بصمةُ بطاقتَي التطبيقين** — يقرؤها `check:storefront-card` ويقارن.
 *
 * **وحدُّها مكتوب**: هي تُثبت أن **أحداً لم يغيّر البطاقةَ هناك دون أن يقف
 * هنا** — **ولا تُثبت أن الشكلين متطابقان في العين**. التطابقُ البصريُّ يُقاس
 * بفتح الاثنين، والبصمةُ تضمن أن يُفتحا.
 *
 * **وتغيّرت في ٢٠٢٦-٠٩-١٩ ولم يتغيّر وجهُ البطاقة**: أُضيف السحبُ والدورانُ
 * إلى الصندوق، **ووجهُ الشريحة الواحدة هو هو حرفاً** — والمعاينةُ تعرض لافتةً
 * واحدةً ساكنة، **وهي بعينها ما يرسمه التطبيقُ لشريحةٍ واحدة**. فلم يُنقل
 * إليها شيء، **والحركةُ لا تُعايَن هنا بقصد**.
 *
 * **وتغيّرت في ٢٠٢٦-١٠-٠٤ على فرع `redesign` ولم يتغيّر وجهُ البطاقة**: صار للصندوق **جلدٌ اختياريّ**
 * (`PromoSkin`) وللبلاطة **قاعدةُ فتحٍ مصدَّرة** (`tileOpenable`) — كي تلبس رئيسيةُ TAXO 2.0 شكلَها
 * وتقرأ السلوكَ من هنا. **وبلا جلدٍ يُرسم كما كان حرفاً**، فلم يُنقل إلى المعاينة شيء. **ووجهُ TAXO 2.0
 * لا تعاينه اللوحةُ بعد** — مكتوبٌ في `STATE.md` لا مسكوتٌ عنه.
 *
 * **وتغيّرت في ٢٠٢٦-١٠-١١ (SPEC §٧٣-هـ المرحلة ٥) ولم يتغيّر وجهُ البطاقة بالعربيّة**: لُفّت نصوصُها في `tr()` لتُترجم في التطبيقين،
 * و`tr` في العربيّة تعيد النصَّ حرفاً (يحرسه `tools/check-arabic-frozen.mjs`). **والمعاينةُ عربيّةٌ كاللوحة** — فلم يُنقل إليها شيء.
 *
 * **وتغيّرت في ٢٠٢٦-١١-٢٠ (أمرُ المالك الثاني، البند ٣) ولم يتغيّر وجهُ المعاينة**: سعرُ العرض في بطاقة التطبيق صار يُرسم
 * بـ`formatAmount(…, عملته)` (خاناتُ عرض الدولة) لا كما وصل — في التطبيقين معاً. **والمعاينةُ لا ترسم سعراً أصلاً** — فلم يُنقل إليها شيء.
 *
 * **وتغيّرت في ٢٠٢٦-١٢-١٠ (لوحةُ v43، «لك اليوم») وتغيّر وجهُ المعاينة معها**: صار للجلد رأسٌ اختياريٌّ وموضعُ الشريحة، ولبست
 * الرئيسيّتان جلدَ لوحة الإعلانات (`components/home/AdBoard.tsx`) — **فنُقل وجهُه إلى `BannerPreview` أدناه** (البلاطةُ والعنوانُ والنصُّ
 * و«التفاصيل»)، بأصناف `taxo2` نفسِها المنسوخة في اللوحة.
 *
 * **وتغيّرت في ٢٠٢٦-١٢-١٢ (لوحةُ العروض، «تابعنا») ولم يتغيّر وجهُ البطاقة**: الرابطُ الخارجيُّ يُفتح بـ`AppLauncher.openUrl`
 * (يخرج من الغلاف إلى النظام كزرّ «تابعنا») لا بـ`window.open(_blank)` — في التطبيقين معاً. **والمعاينةُ لا تفتح رابطاً** — فلم يُنقل إليها شيء.
 */
export const CARD_FINGERPRINT = "c0ba5364d0cdb11b";

/** ## ولمَ لا معاينةَ لشريحة عرض الاشتراك (2026-09-07)
 *
 * صارت بطاقةُ التطبيق **شريحتين في صندوقٍ واحد**: صفُّ لافتةٍ يكتبه المشرف،
 * **وعرضُ اشتراكٍ يُحسب لكلِّ كبتنٍ على حدة**. والأولى تُعاين هنا، والثانية
 * **لا تُعاين ولا تُبنى لها معاينةٌ بقصد**:
 *
 * **المعاينةُ تحتاج الرقمَ لتكون معاينة** — «25.000 مشطوباً بجانب 20.000» —
 * **واللوحةُ لا تملك حسابَه**: السعرُ بعد الخصم يُحسب في الخلفية وحدَها (§14)،
 * **وحسابُه هنا في المتصفح** يخالف القاعدةَ ويوقفه `check:money-math`.
 * **ومعاينةٌ برقمٍ محسوبٍ في اللوحة تفترق عمّا يراه الكبتنُ أوّلَ سقفِ خصمٍ
 * أو تقريب** — وهي «معاينةٌ تَعِد بشكلٍ لا يقع» التي بُني لها هذا الحارسُ
 * نفسُه.
 *
 * **فالشكلُ الذي يُضمن هنا شكلُ اللافتة**، والعرضُ يُقاس بفتح تطبيق الكبتن.
 * **والبصمةُ تشمل الشريحتين معاً** — فمن غيّر بطاقةَ العرض يقف هنا أيضاً
 * ويقرأ هذا السطر.
 */

// ═══════════════════════════════════ بلاطاتُ الخدمات — نسخةُ `ServiceTiles.tsx`

export function TilesPreview({ tiles }: { tiles: ServiceTileRow[] }) {
  if (tiles.length === 0) return null;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="mb-12 grid grid-cols-3 gap-8">
      {tiles.map((tile) => (
        <div
          key={tile.id}
          className="flex flex-col items-center gap-6 rounded-12 border border-line bg-surface px-5 pb-9 pt-11"
        >
          <Glyph name={tile.icon} className="size-21 text-ink" />
          <span className="text-11.5 font-medium text-ink">{tile.title}</span>
          {tile.status === "soon" ? (
            <span className="rounded-6 border border-line bg-surface-2 px-6 py-2 text-9.5 font-semibold text-warn">
              قريباً
            </span>
          ) : tile.new_until !== null && today <= tile.new_until ? (
            <span className="rounded-6 border border-brand-brd bg-brand-soft px-6 py-2 text-9.5 font-semibold text-brand">
              جديد
            </span>
          ) : tile.subtitle ? (
            <span className="text-9.5 text-muted">{tile.subtitle}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

// ═════════════════════════════════ لافتاتُ المحتوى — نسخةُ `PromoBanners.tsx`

export function BannerPreview({ banner }: { banner: PromoBannerRow }) {
  const [image, setImage] = useState<string | null>(null);
  const [ratio, setRatio] = useState(2.69);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    bannerImageBlob(banner.id)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setImage(url);
      })
      // **٤٠٤ هي الحالُ العادية** — لافتةٌ بلا صورةٍ ترسمها الأيقونة
      .catch(() => undefined);
    return () => {
      cancelled = true;
      // **ومن يفتحها يغلقها** — وإلا بقيت في ذاكرة التبويب
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [banner.id]);

  const opens = banner.link_kind !== "none" && banner.link !== null;
  // **وجهُ «لك اليوم»** (لوحةُ v43) كما يرسمه `components/home/AdBoard.tsx` لشريحةٍ واحدة: البلاطةُ برتقاليّةٌ برقمها،
  // أو حبريّةٌ بشعار TAXO، **وصورةُ المشرف تملؤها**؛ و«التفاصيل» لساناً حين تُفتح
  return (
    <>
      <div className="t2-ad-head">
        <span className="t2-ad-head-title">لك اليوم</span>
      </div>
      <div className="t2-ad">
        {/* **وبصورةٍ: إطارٌ بعرض البطاقة بنسبتها الحقيقيّة** (أمرُ المالك ١٠/١٢، البند ٥) — كما في التطبيقين، لا بلاطةٌ تقصّها */}
        <div className={image ? "t2-ad-body media" : "t2-ad-body"}>
          {image ? (
            <div className="t2-ad-media" style={{ aspectRatio: String(Math.min(Math.max(ratio, 1.2), 3.2)) }}>
              <img src={image} alt="" aria-hidden="true" className="t2-ad-media-bg" />
              <img
                src={image}
                alt=""
                className="t2-ad-media-img"
                onLoad={(event) => {
                  const { naturalWidth: w, naturalHeight: h } = event.currentTarget;
                  if (w > 0 && h > 0) setRatio(w / h);
                }}
              />
            </div>
          ) : (
            <div className={`t2-ad-tile ${banner.headline ? "accent" : "ink"}`} aria-hidden="true">
              {banner.headline ? (
                <span className="t2-ad-tile-big" dir="ltr">
                  {banner.headline}
                </span>
              ) : (
                <Wordmark size={26} cross="var(--t2-accent)" />
              )}
            </div>
          )}
          <div className="t2-ad-text">
            <span className="t2-ad-title">{banner.title}</span>
            {banner.body ? <span className="t2-ad-sub">{banner.body}</span> : null}
          </div>
        </div>
        {opens ? (
          <div className="t2-ad-foot">
            <span className="t2-ad-count" />
            <span className="t2-ad-cta">
              {banner.cta_label || (banner.link_kind === "in_app_review" ? "قيّم الآن" : "التفاصيل")}
              <Icon name="chevron_left" />
            </span>
          </div>
        ) : (
          <div className="t2-ad-end" />
        )}
      </div>
    </>
  );
}

/** إطارٌ بعرض الهاتف — **فالبطاقةُ تُقاس في عرضها لا في عرض الشاشة**.
 *
 * **وعنوانٌ يسع في اللوحة يفيض في الهاتف**: العرضُ جزءٌ من الشكل، ومعاينةٌ
 * بعرض المكتب تُطمئن على ما سيُقطع.
 */
export function PhoneFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-device rounded-20 border border-line bg-surface p-16">
      <p className="mb-10 text-11 text-muted">
        كما تظهر في الهاتف — بعرض الجهاز نفسِه
      </p>
      {children}
    </div>
  );
}
