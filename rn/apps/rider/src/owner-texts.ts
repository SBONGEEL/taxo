// **نصوصٌ جديدةٌ بقرار المالك — ليست في التطبيق الحاليّ** (فلا يجدها `check-texts`، ولا ترجمةَ لها في `fr.json` المنقول).
//
// كلُّ نصٍّ هنا يحمل **قرارَه وتاريخَه** وصيغتَيه (العربيّة والفرنسيّة). ولا يُضاف هنا نصٌّ بلا قرارٍ مكتوبٍ في `design/` —
// ما عداه يُكتب بـ`tr()` من الأصل حرفاً، ويحرسه `rn/tools/check-texts.mjs`.

import { language } from '@/lib/i18n';

type Vars = Readonly<Record<string | number, unknown>>;

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}

const pick = (ar: string, fr: string, vars?: Vars) => fill(language === 'fr' ? fr : ar, vars);

/** **«الذهبية أو CIB» للجزائر وحدَها** (قرارُ المالك ٢٥/١٢، `design/OWNER-2026-12-25-RN-CLOSE-PENDING.md` البند ٥) — وللأردن وليبيا نصٌّ عامّ «بطاقة بنكية». */
export const isAlgeria = (country: string | null | undefined) => country === 'DZ';

/** سطرُ طريقة الوسيط في «شحن الرصيد» — لغير الجزائر (الأصلُ يسمّي الذهبية وCIB لكلِّ سوق) */
export const bankCardOnPage = (gateway: string) =>
  pick('بطاقة بنكية على صفحة {0} الآمنة — يُضاف فورَ تأكيده', 'Carte bancaire sur la page sécurisée de {0} — crédité dès confirmation', { 0: gateway });
