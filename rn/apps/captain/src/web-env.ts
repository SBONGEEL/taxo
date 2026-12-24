// **ما يأخذه منقولُ الكابتن من المتصفّح فوق ما في `@taxo/core/src/web-env`** — للكابتن وحدَه، ويُستورد بعده في `index.ts`
// قبل أيِّ ملفٍّ منقول.
//
// المقبسُ والرحلةُ (`lib/socket` و`lib/ride`) نُقلا نسختَين مطابقتَين، وهما يسألان المتصفّحَ أربعةَ أشياء:
//
//   · **أظاهرٌ التطبيقُ؟** (`document.hidden` وحدثُ `visibilitychange`) — المقبسُ يُبلغ الخادمَ بها، والرحلةُ تقرّر بها
//     من يرنّ للطلب: الواجهةُ أم الحزمةُ الأصليّة. هنا من حال التطبيق في النظام (`AppState`).
//   · **أين الهاتف؟** (`navigator.geolocation`) — من مدير الموقع في مكتبة الخريطة (لا مكتبةَ موقعٍ تُضاف).
//   · **أمُنح إذنُ الموقع؟** (`navigator.permissions.query`) — من النظام.
//   · **سؤالُ نعم/لا** (`window.confirm`) — `maybeAskForOverlay` يسأل به عن «الرسم فوق التطبيقات». لا نافذةَ سؤالٍ
//     متزامنةً هنا، فالجوابُ «لا» — والسؤالُ يُبنى بطاقةً في شاشته (مركزُ الأذونات).
//
// **`document` هنا صغيرٌ عمداً وبلا `createElement`**: مكتباتٌ تعرف المتصفّحَ بوجود `document.createElement`، فلا تظنّ هذا متصفّحاً.

import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { LocationManager } from '@maplibre/maplibre-react-native';

type Globals = Record<string, unknown> & { navigator?: Record<string, unknown> };
const g = globalThis as unknown as Globals;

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

// ------------------------------------------------------------ إذنُ الموقع
async function locationGranted(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    // الدقيقُ أو التقريبيّ — من منح التقريبيَّ وحدَه يُعطى ما منح، ولا يُقال له «مرفوض»
    return (
      (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION)) ||
      (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION))
    );
  } catch {
    return false;
  }
}

if (g.navigator && g.navigator.permissions === undefined) {
  Object.defineProperty(g.navigator, 'permissions', {
    configurable: true,
    value: {
      query: async (what: { name: string }) => {
        if (what.name !== 'geolocation') throw new TypeError(`لا يُسأل هنا عن إذن «${what.name}»`);
        return { state: (await locationGranted()) ? 'granted' : 'prompt' };
      },
    },
  });
}

// ------------------------------------------------------------ أين الهاتف؟
interface NativeFix {
  coords: {
    latitude: number;
    longitude: number;
    heading?: number | null;
    speed?: number | null;
    accuracy?: number | null;
    altitude?: number | null;
  };
  timestamp?: number;
}

/** شكلُ `GeolocationPosition` الذي يقرؤه المنقول: `coords.latitude/longitude/heading/speed/accuracy` و`timestamp`.
 *  **`heading` غيرُ المعروف `NaN`** — المقبسُ يحوّله `null` («بلا اتّجاه» أصدقُ من صفرٍ يعني شمالاً). */
function toPosition(fix: NativeFix) {
  const heading = fix.coords.heading;
  return {
    coords: {
      latitude: fix.coords.latitude,
      longitude: fix.coords.longitude,
      heading: typeof heading === 'number' && heading >= 0 ? heading : Number.NaN,
      speed: typeof fix.coords.speed === 'number' ? fix.coords.speed : null,
      accuracy: typeof fix.coords.accuracy === 'number' ? fix.coords.accuracy : 0,
      altitude: typeof fix.coords.altitude === 'number' ? fix.coords.altitude : null,
      altitudeAccuracy: null,
    },
    timestamp: fix.timestamp ?? Date.now(),
  };
}

const DENIED = { code: 1, message: 'إذنُ الموقع غيرُ ممنوح', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 };
const TIMED_OUT = { ...DENIED, code: 3, message: 'لم يصل موقعٌ في المهلة' };

type OnFix = (position: ReturnType<typeof toPosition>) => void;
type OnFail = (error: typeof DENIED) => void;

if (g.navigator && g.navigator.geolocation === undefined) {
  let nextWatch = 1;
  const watches = new Map<number, (fix: NativeFix) => void>();

  Object.defineProperty(g.navigator, 'geolocation', {
    configurable: true,
    value: {
      /** مراقبةٌ مستمرّة — **بلا طلب إذن**: الإذنُ يُطلب في موضعه («ابدأ الاستقبال»)، وغيرُ الممنوح يُجاب «مرفوض» كالمتصفّح */
      watchPosition(onFix: OnFix, onFail?: OnFail): number {
        const id = nextWatch++;
        const listener = (fix: NativeFix) => onFix(toPosition(fix));
        watches.set(id, listener);
        void locationGranted().then((granted) => {
          if (!watches.has(id)) return;
          if (!granted) {
            watches.delete(id);
            onFail?.(DENIED);
            return;
          }
          LocationManager.addListener(listener);
        });
        return id;
      },
      clearWatch(id: number): void {
        const listener = watches.get(id);
        if (!listener) return;
        watches.delete(id);
        LocationManager.removeListener(listener);
      },
      getCurrentPosition(onFix: OnFix, onFail?: OnFail, options?: { timeout?: number }): void {
        void (async () => {
          if (!(await locationGranted())) {
            onFail?.(DENIED);
            return;
          }
          let done = false;
          const finish = (fix: NativeFix | null) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            LocationManager.removeListener(listener);
            if (fix) onFix(toPosition(fix));
            else onFail?.(TIMED_OUT);
          };
          const listener = (fix: NativeFix) => finish(fix);
          const timer = setTimeout(() => finish(null), options?.timeout ?? 10_000);
          LocationManager.addListener(listener);
          try {
            const last = (await LocationManager.getCurrentPosition()) as NativeFix | null | undefined;
            if (last) finish(last);
          } catch {
            // لا موضعَ محفوظاً — يُنتظر أوّلُ تحديثٍ أو المهلة
          }
        })();
      },
    },
  });
}

// ------------------------------------------------------------ سؤالُ نعم/لا
if (typeof g.confirm !== 'function') {
  g.confirm = () => false;
}
