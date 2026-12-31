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

export const pick = (ar: string, fr: string, vars?: Vars) => fill(language === 'fr' ? fr : ar, vars);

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

/** **العرضُ المختار** (أمرُ المالك ٢٩/١٢، `design/OWNER-2026-12-29-OFFERS-PAGE-ORDER.md`) */
export const chosenOffer = {
  upTo: (amount: string) => pick('حتى {0}', 'jusqu’à {0}', { 0: amount }),
  change: () => pick('تغيير', 'Changer'),
  remove: () => pick('إزالة العرض', 'Retirer l’offre'),
  fare: () => pick('السعر', 'Prix'),
  value: () => pick('قيمة العرض', 'Réduction'),
  youPay: () => pick('تدفع أنت', 'Vous payez'),
  onAccept: (full: string) => pick('الخصم حين يقبل كابتن مشارك. وإن قبل غيره تدفع {0}.', 'Réduction si un chauffeur participant accepte. Sinon vous payez {0}.', { 0: full }),
  notHere: () => pick('هذا العرض لا ينطبق على هذه الرحلة', 'Cette offre ne s’applique pas à cette course'),
  without: () => pick('يمكنك أن تطلب بلا هذا العرض، ويبقى لك لرحلة أخرى.', 'Vous pouvez commander sans cette offre ; elle reste à vous.'),
  useOther: (title: string, amount: string) => pick('استعمل «{0}»: خصم {1}', 'Utiliser « {0} » : −{1}', { 0: title, 1: amount }),
  useFree: () => pick('استعمل رحلتك المجانية', 'Utiliser votre course offerte'),
  pickTitle: () => pick('اختر عرضاً لهذه الرحلة', 'Choisir une offre'),
  none: () => pick('بلا عرض', 'Sans offre'),
  retry: () => pick('أعد المحاولة', 'Réessayer'),
  notScheduled: () => pick('هذا العرض للطلب الآن. وللموعد يُطبَّق أكبر خصم متاح وقتها.', 'Cette offre vaut pour une demande immédiate.'),
  intro: () => pick('خصم واحد في المشوار: الذي تختاره. وإن لم تختر فالأكبر.', 'Une seule réduction par course : celle que vous choisissez, sinon la plus grande.'),
  guaranteeFee: (amount: string) => pick('رسم الضمان {0} يُحجز الآن من محفظتك.', 'Frais de garantie {0} retenus maintenant sur votre portefeuille.', { 0: amount }),
  freeWithFee: () => pick('لا شيء عليك في هذه الرحلة غير رسم الضمان', 'Rien à payer hormis les frais de garantie'),
  ridesLeft: (rides: string) => pick('بقيت لك {0} بخصم', 'Encore {0} avec réduction', { 0: rides }),
};

/** **شاشةُ البحث عن كابتن** (أمرُ الجودة ٢٩/١٢، رابعاً) — أكثرُ الإلغاءات في نصف الدقيقة الأولى والشاشةُ لا تقول كم يستمرّ البحث */
export const searching = {
  first: () => pick('نرسل طلبك إلى أقرب كابتن', 'Envoi au chauffeur le plus proche'),
  firstWoman: () => pick('نرسل طلبك إلى أقرب كابتنة', 'Envoi à la conductrice la plus proche'),
  still: () => pick('ننتظر قبول كابتن قريب', 'En attente d’un chauffeur proche'),
  stillWoman: () => pick('ننتظر قبول كابتنة قريبة', 'En attente d’une conductrice proche'),
  late: () => pick('لم يقبل أحد بعد، نواصل البحث', 'Personne n’a encore accepté, on continue'),
  upTo: (time: string) => pick('يستمر البحث حتى {0}', 'La recherche dure jusqu’à {0}', { 0: time }),
  leave: () => pick('يمكنك إغلاق التطبيق، ويصلك إشعار حين يقبل كابتن.', 'Vous pouvez fermer l’application, vous serez averti dès qu’un chauffeur accepte.'),
  left: (time: string) => pick('بقي {0}', 'Reste {0}', { 0: time }),
  cancelTitle: () => pick('إلغاء الطلب؟', 'Annuler la demande ?'),
  cancelText: (time: string) => pick('ما زلنا نبحث لك، وبقي {0}. الإلغاء الآن مجاني.', 'Nous cherchons encore, il reste {0}. Annuler maintenant est gratuit.', { 0: time }),
  keep: () => pick('تابع البحث', 'Continuer la recherche'),
  cancel: () => pick('إلغاء الطلب', 'Annuler la demande'),
};

export const intercityOffer = {
  use: () => pick('استعمل رحلتك المجانية', 'Utiliser votre course offerte'),
  nothing: () => pick('رحلة مجانية علينا، لا شيء عليك', 'Course offerte, rien à payer'),
};

/** **حين لا يُقبل الطلب** (أمرُ المالك ٣١/١٢ الأخير، يحلّ محلَّ «الرسالة الواحدة» ٣٠/١٢) — ومعها زرُّ الإعادة. **ولا يُقال «لا يوجد كباتن» أبداً.**
 *  `busy`: عُرض على كباتن فلم يلحقوه — يقولها الخادم (`captains_were_busy`)، وما لم يقلها فالمعنى العامّ. وبلهجة الأردن في الأردن وحدَها. */
export const captainsBusy = {
  title: (busy = false, jordan = true) =>
    busy ? pick('الكباتن كانوا مشغولين وقت طلبك', 'Les chauffeurs étaient occupés') : pick(jordan ? 'منعتذر منك' : 'نعتذر منك', 'Toutes nos excuses'),
  body: (busy = false, jordan = true) =>
    busy
      ? pick(jordan ? 'منعتذر منك. جرّب مرة ثانية بعد شوي 🧡' : 'نعتذر منك. جرّب مرة أخرى بعد قليل 🧡', 'Toutes nos excuses. Réessayez dans un moment 🧡')
      : pick(
          jordan ? 'ما قدرنا نوصلك بكابتن قريب هالمرة. أسطول الكباتن بكبر كل يوم، وجرّب مرة ثانية بأي وقت 🧡' : 'لم نستطع إيصالك بكابتن قريب هذه المرة. أسطول الكباتن يكبر كل يوم، وجرّب مرة أخرى في أي وقت 🧡',
          'Nous n’avons pas pu trouver un chauffeur proche cette fois. Notre flotte grandit chaque jour, réessayez quand vous voulez 🧡',
        ),
  /** على الرئيسيّة قبل أن يطلب — ولا قريبَ على الخريطة */
  line: () => pick('اطلب، ونبحث لك عن أقرب كابتن', 'Commandez, nous cherchons le chauffeur le plus proche'),
  again: () => pick('اطلب من جديد', 'Commander à nouveau'),
};

/** سطرُ طريقة الوسيط في «شحن الرصيد» — لغير الجزائر (الأصلُ يسمّي الذهبية وCIB لكلِّ سوق) */
export const bankCardOnPage = (gateway: string) =>
  pick('بطاقة بنكية على صفحة {0} الآمنة — يُضاف فورَ تأكيده', 'Carte bancaire sur la page sécurisée de {0} — crédité dès confirmation', { 0: gateway });
