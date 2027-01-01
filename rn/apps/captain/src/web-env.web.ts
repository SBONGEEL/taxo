// **نسخةُ المتصفّح** (رابطُ الآيفون للكابتن): الموقعُ والإذنُ والسؤالُ من المتصفّح نفسِه — ويُزاد **ثباتُ الموقع** (`steady-fix`) كما في الهاتف،
// و**السكونُ حين يُخرجه الخادمُ لغيابه**.

import { steady } from './steady-fix';

const geo = navigator.geolocation;
if (geo) {
  const watch = geo.watchPosition.bind(geo);
  const once = geo.getCurrentPosition.bind(geo);
  const held = (next: PositionCallback): PositionCallback => (position) => {
    const { coords } = position;
    next(
      steady({
        coords: {
          latitude: coords.latitude,
          longitude: coords.longitude,
          // «بلا اتّجاه» أصدقُ من صفرٍ يعني شمالاً
          heading: typeof coords.heading === 'number' && coords.heading >= 0 ? coords.heading : Number.NaN,
          speed: coords.speed,
          accuracy: coords.accuracy,
          altitude: coords.altitude,
          altitudeAccuracy: null,
        },
        timestamp: position.timestamp,
      } as never) as unknown as GeolocationPosition,
    );
  };
  geo.watchPosition = (next, fail, options) => watch(held(next), fail, options);
  geo.getCurrentPosition = (next, fail, options) => once(held(next), fail, options);
}

// ------------------------------------------------------------ أُخرج لأن الصفحةَ غابت
// الخادمُ يُغلق مقبسَ آيفونٍ غاب صاحبُه نصفَ دقيقة (`1012`، `ws/routes.py → _iphone_watch`) — والمتصفّحُ قد يبقى يعمل لحظاتٍ فيعيد الوصلَ وهو في الجيب،
// فيُحسب متّصلاً ولا أحدَ أمامه. **فلا مقبسَ ولا بثَّ حتى يعود، ثمّ يُوصل في لحظتها.**
let parked = false;
const Native = window.WebSocket;
const waiting = new Set<Waiting>();

/** مقبسٌ لا يُفتح — يُغلَق حين يعود صاحبُه فيعيد المقبسُ الحقيقيُّ وصلَ نفسِه */
class Waiting {
  readyState = 0;
  onopen: unknown = null;
  onmessage: unknown = null;
  onerror: unknown = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;
  constructor() {
    waiting.add(this);
  }
  send(): void {
    // لم يُفتح
  }
  close(): void {
    waiting.delete(this);
  }
}

class Watched extends Native {
  constructor(url: string | URL, protocols?: string | string[]) {
    super(url, protocols);
    this.addEventListener('close', (event) => {
      if (event.code === 1012 && document.hidden) parked = true;
    });
  }
}

window.WebSocket = new Proxy(Native, {
  construct: (_target, args: [string | URL, (string | string[])?]) => (parked ? (new Waiting() as unknown as WebSocket) : new Watched(...args)),
});

const ask = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (parked && /\/drivers\/me\/(online|location)\b/.test(url)) return Promise.reject(new TypeError('hidden'));
  return ask(input, init);
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !parked) return;
  parked = false;
  for (const each of [...waiting]) {
    waiting.delete(each);
    each.onclose?.({ code: 1006, reason: '' });
  }
  // «عادت الشبكة» — فلا ينتظر مهلةَ الإعادة
  setTimeout(() => window.dispatchEvent(new Event('online')), 50);
});
