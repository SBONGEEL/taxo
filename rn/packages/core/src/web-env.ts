// **ما يأخذه المنقولُ من المتصفّح — يُوفَّر هنا مرّةً، تحته لا فيه** (docs/rn/PLAN.md §٨).
//
// عميلُ الخادم وتوابعُه نُقلت نسخاً مطابقة (`ported/`)، وهي تفترض أشياءَ قليلةً من المتصفّح. React Native 0.88 يوفّر أكثرَها
// (`fetch` و`XMLHttpRequest` و`FormData` و`AbortSignal.timeout/any` و`EventTarget` — قُرئت من مصدره)، **وهذا الملفُّ يوفّر ما بقي**:
//
//   · `localStorage` — من `expo-sqlite` (ملفٌّ في مساحة التطبيق الخاصّة؛ و`allowBackup` مطفأ). **رمزُ التجديد لا يسكنه**:
//     بيتُه المخزنُ الآمن عبر `setRefreshStore` كما في التطبيق الحاليّ — يُحقن في خطوة الدخول.
//   · أحداثُ النافذة (`addEventListener`) — النافذةُ هنا ليست هدفَ أحداث، و`lib/connection` يسجّل `online`/`offline` عند تحميله.
//   · لغةُ الهاتف (`navigator.language(s)`) — `lib/i18n` يحسم بها اللغةَ عند الإقلاع.
//   · إعادةُ التحميل (`location.reload`) — `setLanguage` يعيد تشغيلَ التطبيق بعد تغيير اللغة.
//   · `DOMException` — يرميه الرفعُ عند الإلغاء.
//
// **ما لا يوفّره، بقصد**: `navigator.onLine` (يبقى غيرَ معرَّف ⇒ الانقطاعُ يُقرأ «ضعيفاً» لا «بلا إنترنت» حتى تُضاف قراءةُ حال
// الشبكة بإذنها الموجود أصلاً)، و`document` و`history` (المنقولُ يحرس الأوّل بـ`typeof`، والثاني لا يُنادى إلا من موجِّه الويب).
//
// **يُستورد أوّلَ شيءٍ في `index.ts` لكلِّ تطبيق** — قبل أيِّ ملفٍّ منقول: `lib/i18n` يقرأ `localStorage` لحظةَ تحميله.

import 'expo-sqlite/localStorage/install';

import { reloadAppAsync } from 'expo';
import { getLocales } from 'expo-localization';

type Globals = Record<string, unknown> & {
  navigator?: Record<string, unknown>;
  location?: Record<string, unknown>;
};

const g = globalThis as unknown as Globals;

// ------------------------------------------------------------ أحداثُ النافذة
if (typeof g.addEventListener !== 'function') {
  const target = new EventTarget();
  g.addEventListener = target.addEventListener.bind(target);
  g.removeEventListener = target.removeEventListener.bind(target);
  g.dispatchEvent = target.dispatchEvent.bind(target);
}

// ------------------------------------------------------------ لغةُ الهاتف
const tags = getLocales()
  .map((locale) => locale.languageTag)
  .filter((tag): tag is string => typeof tag === 'string' && tag.length > 0);
if (g.navigator && tags.length > 0 && g.navigator.languages === undefined) {
  Object.defineProperty(g.navigator, 'languages', { value: Object.freeze(tags), configurable: true });
  Object.defineProperty(g.navigator, 'language', { value: tags[0], configurable: true });
}

// ------------------------------------------------------------ إعادةُ التحميل
if (g.location === undefined) {
  g.location = {
    pathname: '/',
    reload: () => {
      void reloadAppAsync();
    },
  };
}

// ------------------------------------------------------------ خطأُ الإلغاء
if (typeof g.DOMException === 'undefined') {
  class TaxoDOMException extends Error {
    constructor(message = '', name = 'Error') {
      super(message);
      this.name = name;
    }
  }
  g.DOMException = TaxoDOMException;
}
