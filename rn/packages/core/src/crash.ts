// **ما يحتاجه مُبلِّغُ الأعطال المنقول** (`lib/crash-reports`) ولا يوفّره React Native — **يُستورد في `index.ts` قبل أيِّ ملفٍّ منقول**.
//
// المنقولُ يسمع حدثَي المتصفّح `error` و`unhandledrejection`، ويبصم معرّفَ الجهاز بـ`crypto.subtle`، ويمسك التنقّلَ من `history`.
// وثلاثتُها غائبةٌ هنا: **فكان الإبلاغُ مبنيّاً ولا يُرسل شيئاً** (ظهر في جرد ٢٧/١٢) — تطبيقٌ يسقط عند الناس ولا يعلم أحد.
//
//   · خطأٌ لم يُمسك (`ErrorUtils`) ⇐ حدثُ `error`. **ولا يُغلَق التطبيقُ به في النسخة المنشورة**: خطأٌ في ضغطة زرٍّ لا يُسقط صفحةَ الويب
//     اليوم، وسقوطُ الشاشة نفسِها يمسكه حدُّ الخطأ (`ErrorBoundary`) ويقوله لصاحبه.
//   · وعدٌ رُفض بلا ماسك (متتبّعُ Hermes) ⇐ `unhandledrejection`.
//   · والتعطّلُ الأصليُّ يحفظه `NativeCrashPlugin` كما في التطبيق الحاليّ ويُرسل في الفتح التالي (`lib/native-crash`).

import { sha256, sha256Works } from './sha256';

type Handler = (error: unknown, fatal?: boolean) => void;

const g = globalThis as unknown as {
  crypto?: { subtle?: unknown };
  history?: unknown;
  location?: { pathname: string; search?: string; replace?: (path: string) => void };
  dispatchEvent: (event: Event) => boolean;
  ErrorUtils?: { getGlobalHandler: () => Handler | undefined; setGlobalHandler: (handler: Handler) => void };
  HermesInternal?: { enablePromiseRejectionTracker?: (options: { allRejections: boolean; onUnhandled: (id: number, error: unknown) => void; onHandled: () => void }) => void };
};

// ------------------------------------------------------------ بصمةُ الجهاز
if (!g.crypto?.subtle && sha256Works()) {
  const subtle = {
    digest: async (name: string, data: Uint8Array | ArrayBuffer): Promise<ArrayBuffer> => {
      if (name !== 'SHA-256') throw new Error(`خوارزميّةٌ غيرُ مبنيّة: ${name}`);
      return sha256(data instanceof Uint8Array ? data : new Uint8Array(data)).buffer as ArrayBuffer;
    },
  };
  if (g.crypto) Object.defineProperty(g.crypto, 'subtle', { value: subtle, configurable: true });
  else Object.defineProperty(g, 'crypto', { value: { subtle }, configurable: true, writable: true });
}

// ------------------------------------------------------------ التنقّل
/** حدثٌ يقول أين يريد المنقولُ أن يذهب (`location.replace('/register')` في `lib/invite`) — يسمعه جذرُ التطبيق */
export const GO_EVENT = 'taxo:go';

if (g.history === undefined && g.location) {
  const move = (_state: unknown, _title: string, path?: string | null): void => {
    if (path && g.location) g.location.pathname = path;
  };
  g.history = { pushState: move, replaceState: move };
  g.location.search ??= '';
  g.location.replace ??= (path: string) => {
    const event = new Event(GO_EVENT) as Event & { path?: string };
    event.path = path;
    g.dispatchEvent(event);
  };
}

/** **الشاشةُ التي هو فيها الآن** — تُكتب في تقرير العطل قالباً بلا معرّف (`maskPath`)، وفي فتات ما قبله. */
export function noteScreen(path: string): void {
  const base = process.env.EXPO_PUBLIC_TAXO_WEB_BASE;
  if (base !== undefined) {
    // في المتصفّح: يُبدَّل العنوانُ في مكانه — لا صفحةَ تُضاف إلى الرجوع، وإعادةُ التحميل تبقى على هذه النسخة
    history.replaceState(null, '', base + path);
    return;
  }
  (g.history as { pushState?: (state: unknown, title: string, path: string) => void } | undefined)?.pushState?.(null, '', path);
}

// ------------------------------------------------------------ البابان
function tell(type: 'error' | 'unhandledrejection', field: 'error' | 'reason', value: unknown): void {
  try {
    const event = new Event(type);
    Object.defineProperty(event, field, { value });
    g.dispatchEvent(event);
  } catch {
    // مُبلِّغٌ عن الأعطال لا يصير هو العطل
  }
}

/** **خطأُ رسمٍ خارج شاشات التطبيق** (`root.ts`) — من الباب نفسِه، ومعه أين وقع */
export function tellRender(error: unknown, where: string | null): void {
  if (error instanceof Error && where) {
    try {
      error.stack = `${error.stack ?? ''}\n--${where.slice(0, 1500)}`;
    } catch {
      // مكدّسٌ لا يُكتب — يُرسل كما هو
    }
  }
  tell('error', 'error', error);
}

const previous = g.ErrorUtils?.getGlobalHandler();
g.ErrorUtils?.setGlobalHandler((error, fatal) => {
  tell('error', 'error', error);
  // في التطوير تبقى الشاشةُ الحمراء
  if (__DEV__) previous?.(error, fatal);
});

if (!__DEV__) {
  g.HermesInternal?.enablePromiseRejectionTracker?.({
    allRejections: true,
    onUnhandled: (_id, error) => tell('unhandledrejection', 'reason', error),
    onHandled: () => undefined,
  });
}
