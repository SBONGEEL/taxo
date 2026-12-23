// **اتّجاهُ الواجهة يتبع لغةَ التطبيق لا لغةَ الهاتف** — العربيّةُ يمينٌ-لليسار والفرنسيّةُ يسارٌ-لليمين.
//
// طبقتان، لأن واحدةً لا تكفي:
//   · **جذرُ الشاشة** يحمل `direction` صريحاً (`rootDirection`) — يعمل من أوّل رسمٍ، أيّاً كانت لغةُ الهاتف.
//   · **النظام** (`I18nManager`) يُضبط ليطابق — وأثرُه من التشغيل التالي؛ منه تقرأ المكوّناتُ الأصليّةُ اتّجاهَها
//     (التمريرُ الأفقيّ، النوافذ). وتغييرُ اللغة يعيد تشغيلَ التطبيق أصلاً (`setLanguage` المنقول)، فيلتقيان.

import { I18nManager } from 'react-native';

export type Direction = 'rtl' | 'ltr';

export function directionOf(language: 'ar' | 'fr'): Direction {
  return language === 'ar' ? 'rtl' : 'ltr';
}

/** يُنادى مرّةً عند تحميل التطبيق. يعيد: أيطابق النظامُ الآن ما تريده اللغة؟ (للقياس على الهاتف) */
export function applyDirection(language: 'ar' | 'fr'): { wanted: Direction; systemMatches: boolean } {
  const rtl = language === 'ar';
  try {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
  } catch {
    // منصّةٌ بلا هذا الضبط — جذرُ الشاشة يكفي
  }
  return { wanted: rtl ? 'rtl' : 'ltr', systemMatches: I18nManager.isRTL === rtl };
}
