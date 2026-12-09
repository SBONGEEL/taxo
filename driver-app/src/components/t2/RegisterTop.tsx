/** رأسُ «إنشاء حساب كبتن» وخطواتُه الثلاث — **C02 كما رُسمت** (Claude Design «TAXO 2.0 - Captain»): رجوعٌ دائريٌّ والعنوان،
 * ثمّ «الحساب · المركبة · الوثائق» — **المنتهيةُ خضراءُ بعلامة، والحاليّةُ برقمها على الجمر**، والتي لم تُبلَغ (لم تُرسم)
 * بحلقة «خطوةٍ لم تُبلَغ» من C03. وتخطيطُها في `captain-auth.css`.
 *
 * **والرجوعُ يُرسم حيث له وجهةٌ وحدَها**: «المركبة» بعد فتح الحساب لا خطوةَ قبلها تُعاد — وزرٌّ لا يفعل شيئاً أسوأُ من غيابه.
 */
import { Icon } from "@/taxo2"; import { tr } from "@/lib/i18n";

const STEPS = ["الحساب", "المركبة", "الوثائق"] as const;

export function RegisterTop({ step, onBack }: { step?: 1 | 2 | 3; onBack?: () => void }) {
  // **كالصورة المرجعيّة** (الأمرُ الثالثَ عشر، SPEC §١٦١): شيفرونُ الرجوع وحدَه أعلى الشاشة — والعنوانُ يقوله `AuthTitle` تحته.
  // **والخطوةُ تُقال لقارئ الشاشة** لا تُرسم: المرجعُ بلا مسار خطوات
  return (
    <div className="t2-auth-top">
      {onBack ? (
        <button type="button" className="t2-auth-back" onClick={onBack} aria-label={tr("رجوع")}>
          <Icon name="chevron_right" />
        </button>
      ) : null}
      {step ? (
        <span className="t2-auth-sr">
          {tr("إنشاء حساب كابتن — الخطوة {0} من {1}: {2}", { 0: step, 1: STEPS.length, 2: tr(STEPS[step - 1]) })}
        </span>
      ) : null}
    </div>
  );
}
