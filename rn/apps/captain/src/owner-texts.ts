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

/** سطرُ طريقة الوسيط في «شحن الرصيد» و«دفع الاشتراك» — لغير الجزائر */
export const bankCardOnPage = (gateway: string, activates: boolean) =>
  activates
    ? pick('بطاقة بنكية على صفحة {0} الآمنة — يُفعَّل فورَ تأكيده', 'Carte bancaire sur la page sécurisée de {0} — activé dès confirmation', { 0: gateway })
    : pick('بطاقة بنكية على صفحة {0} الآمنة — يُضاف فورَ تأكيده', 'Carte bancaire sur la page sécurisée de {0} — crédité dès confirmation', { 0: gateway });

/** سطرُ «الدفع ببطاقة» في ورقة تأكيد الاشتراك — لغير الجزائر */
export const bankCardVia = (gateway: string) =>
  pick('بطاقة بنكية عبر {0} — يُفعَّل اشتراكُك فورَ تأكيده.', 'Carte bancaire via {0} — votre abonnement est activé dès sa confirmation.', { 0: gateway });

/** المستحقّات، سوقُ الدفع الموحّد — لغير الجزائر (الأصلُ يسمّي الذهبية وCIB وBaridiMob) */
export const debtPayHow = () =>
  pick('سدّده من «سدّد الآن» ببطاقة بنكية أو بإحدى طرق الدفع في سوقك.', 'Réglez-le via « Régler maintenant » par carte bancaire ou par l’un des moyens de paiement de votre marché.');

export const debtPayPage = () =>
  pick(
    'تُفتح صفحة الدفع بطرق سوقك (بطاقة بنكية أو غيرها). يُخصم المبلغ من مستحقّاتك فور تأكيد الدفع، ويعود استقبال الطلبات حين تبلغ صفراً.',
    'La page de paiement s’ouvre avec les moyens de votre marché (carte bancaire ou autre). Le montant est déduit de vos dus dès confirmation du paiement, et la réception des demandes reprend lorsqu’ils atteignent zéro.',
  );
