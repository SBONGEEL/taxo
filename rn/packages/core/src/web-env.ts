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
//   · حالُ الشبكة (`navigator.onLine` وحدثا `online`/`offline`) — من `expo-network` بإذن «حالة الشبكة» الموجود في التطبيق
//     الحاليّ أصلاً. `lib/config` و`lib/session` و`lib/connection` يفرّقون بها «بلا إنترنت» عن «ضعيف»، ويعيدون القراءةَ حين تعود.
//     **معنى المتصفّح نفسُه**: `false` = لا شبكةَ أصلاً؛ و`true` = ثمّة شبكة (ولو بلا إنترنت — ذاك يقوله الطلبُ حين يسقط).
//   · `navigator.userAgent` — `lib/crash-reports` يقصّه نصّاً في تقرير العطب.
//   · `sessionStorage` — ذاكرةٌ تعيش ما عاش التطبيقُ مفتوحاً (لا قرص): نتائجُ الرحلات المطويّة ورمزُ العرض المنتظِر.
//
//   · **أظاهرٌ التطبيقُ؟** (`document.hidden` و`visibilityState` وحدثُ `visibilitychange`) — من حال التطبيق في النظام (`AppState`).
//     مقبسُ الرحلة يُبلغ الخادمَ بها، والبلاغاتُ تقرّر بها من يُسمِع: الواجهةُ أم إشعارُ النظام، والدفعاتُ المعلّقة تُعاد قراءتُها عند العودة.
//     **`document` هنا صغيرٌ عمداً وبلا `createElement`**: مكتباتٌ تعرف المتصفّحَ بوجود `document.createElement`، فلا تظنّ هذا متصفّحاً.
//
// **ما لا يوفّره، بقصد**: `history` (لا يُنادى إلا من موجِّه الويب)، وشجرةُ الصفحة (`createElement` وأخواتُها).
//
// **يُستورد أوّلَ شيءٍ في `index.ts` لكلِّ تطبيق** — قبل أيِّ ملفٍّ منقول: `lib/i18n` يقرأ `localStorage` لحظةَ تحميله.

import 'expo-sqlite/localStorage/install';

import { reloadAppAsync } from 'expo';
import { getLocales } from 'expo-localization';
import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { AppState, Platform } from 'react-native';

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

// ------------------------------------------------------------ أظاهرٌ التطبيق؟
if (g.document === undefined) {
  const target = new EventTarget();
  let hidden = AppState.currentState !== 'active';
  AppState.addEventListener('change', (next) => {
    const now = next !== 'active';
    if (now === hidden) return;
    hidden = now;
    target.dispatchEvent(new Event('visibilitychange'));
  });
  g.document = {
    get hidden() {
      return hidden;
    },
    get visibilityState() {
      return hidden ? 'hidden' : 'visible';
    },
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    // `lib/i18n` يكتب لغةَ الصفحة واتّجاهَها هنا؛ والاتّجاهُ الحقيقيّ يضبطه `applyDirection`
    documentElement: { lang: '', dir: '', style: {} },
    body: {},
    getElementById: () => null,
    querySelector: () => null,
  };
}

// ------------------------------------------------------------ ذاكرةُ الجلسة
// `sessionStorage` في المتصفّح يعيش ما عاشت الصفحة — وهنا ما عاش التطبيقُ في الذاكرة: خريطةٌ لا تُكتب على القرص.
// `lib/outcome` يذكر به ما طُوي من نتائج الرحلات، و`lib/promo` الرمزَ الذي ينتظر ورقةَ الطلب.
if (g.sessionStorage === undefined) {
  const kept = new Map<string, string>();
  g.sessionStorage = {
    get length() {
      return kept.size;
    },
    getItem: (key: string) => kept.get(String(key)) ?? null,
    setItem: (key: string, value: string) => {
      kept.set(String(key), String(value));
    },
    removeItem: (key: string) => {
      kept.delete(String(key));
    },
    clear: () => kept.clear(),
    key: (index: number) => Array.from(kept.keys())[index] ?? null,
  };
}

// ------------------------------------------------------------ لغةُ الهاتف
const tags = getLocales()
  .map((locale) => locale.languageTag)
  .filter((tag): tag is string => typeof tag === 'string' && tag.length > 0);
if (g.navigator && tags.length > 0 && g.navigator.languages === undefined) {
  Object.defineProperty(g.navigator, 'languages', { value: Object.freeze(tags), configurable: true });
  Object.defineProperty(g.navigator, 'language', { value: tags[0], configurable: true });
}

// ------------------------------------------------------------ حالُ الشبكة
if (g.navigator && g.navigator.onLine === undefined) {
  // **يبدأ «متّصلاً»** حتى يجيب النظام: القراءةُ الأولى غيرُ متزامنة، وإقلاعٌ يبدأ بـ«بلا إنترنت» كاذبةٍ أسوأُ من طلبٍ يسقط فيقولها
  let online = true;
  Object.defineProperty(g.navigator, 'onLine', { get: () => online, configurable: true });
  const apply = (connected: boolean | undefined): void => {
    const next = connected !== false;
    if (next === online) return;
    online = next;
    if (typeof g.dispatchEvent === 'function' && typeof Event === 'function') {
      (g.dispatchEvent as (event: Event) => boolean)(new Event(next ? 'online' : 'offline'));
    }
  };
  void getNetworkStateAsync()
    .then((state) => apply(state.isConnected))
    .catch(() => undefined);
  addNetworkStateListener((state) => apply(state.isConnected));
}

// ------------------------------------------------------------ وصفُ الجهاز
if (g.navigator && typeof g.navigator.userAgent !== 'string') {
  Object.defineProperty(g.navigator, 'userAgent', {
    value: `TAXO-RN ${Platform.OS} ${String(Platform.Version)}`,
    configurable: true,
  });
}

// ------------------------------------------------------------ إعادةُ التحميل
if (g.location === undefined) {
  // **نطاقُ شاشات الويب** — منه يبني `lib/for-other` رابطَ التتبّع العامّ (`/t/<رمز>`): يُفتح في متصفّح من وصله، لا هنا.
  // وبناءٌ بلا نطاقٍ مخبوزٍ لا رابطَ فيه ولا زرَّه
  const site = process.env.EXPO_PUBLIC_TAXO_LEGACY_ORIGIN ?? '';
  g.location = {
    protocol: site.startsWith('https://') ? 'https:' : 'app:',
    origin: site,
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
