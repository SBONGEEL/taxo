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

/**
 * **«بطاقات نشمي»** — نصوصُ اللوحة المعتمدة (`design/rn-road-nashmi-family-2026-12-25`) والأماكنُ الاثنا عشر المعتمدة
 * (`design/OWNER-2026-12-26-RN-SIXTH-ORDER.md`، قرار ١). بلا نقاطٍ ولا قيمةٍ ماليّة — وتقولها الشاشة.
 */
export const placeCards = {
  title: () => pick('بطاقات نشمي', 'Cartes de Nashmi'),
  collected: (got: number, all: number) => pick('جمعتَ {0} من {1}', '{0} sur {1}', { 0: got, 1: all }),
  how: () => pick('بطاقةٌ من كلِّ مدينةٍ أو معلمٍ تصله برحلةٍ مكتملة', 'Une carte pour chaque ville ou site atteint lors d’une course terminée'),
  locked: () => pick('تُفتح برحلةٍ إليها', 'S’ouvre avec une course'),
  fresh: () => pick('جديدة', 'Nouvelle'),
  note: () => pick('للمتعة فقط — بلا نقاطٍ ولا قيمةٍ ماليّة.', 'Pour le plaisir — sans points ni valeur monétaire.'),
};

const PLACE_NAMES: Readonly<Record<string, readonly [string, string]>> = {
  amman_theatre: ['المدرّج الرومانيّ', 'Théâtre romain'],
  citadel: ['جبل القلعة', 'Citadelle d’Amman'],
  jerash: ['جرش', 'Jerash'],
  ajloun: ['قلعة عجلون', 'Château d’Ajloun'],
  salt: ['السلط', 'As-Salt'],
  madaba: ['مادبا', 'Madaba'],
  dead_sea: ['البحر الميت', 'Mer Morte'],
  karak: ['قلعة الكرك', 'Château de Kerak'],
  petra: ['البترا', 'Pétra'],
  wadi_rum: ['وادي رم', 'Wadi Rum'],
  aqaba: ['العقبة', 'Aqaba'],
  umm_qais: ['أم قيس', 'Umm Qais'],
};

/** اسمُ المكان — و`null` لمفتاحٍ أضافه الخادمُ ولا يعرفه هذا البناء (فلا يُعرض مفتاحٌ خامّ) */
export const placeName = (key: string): string | null => {
  const names = PLACE_NAMES[key];
  return names ? pick(names[0], names[1]) : null;
};

/** سطرُ طريقة الوسيط في «شحن الرصيد» — لغير الجزائر (الأصلُ يسمّي الذهبية وCIB لكلِّ سوق) */
export const bankCardOnPage = (gateway: string) =>
  pick('بطاقة بنكية على صفحة {0} الآمنة — يُضاف فورَ تأكيده', 'Carte bancaire sur la page sécurisée de {0} — crédité dès confirmation', { 0: gateway });
