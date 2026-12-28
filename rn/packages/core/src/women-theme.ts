// **الوضعُ النسائيّ — متى تُرسم ألوانُه** — سلوكُ `lib/brand.tsx` في التطبيقين الحاليَّين حرفاً، **وبمفاتيحه نفسِها** (`taxo.pink` عند الراكب
// و`taxo.driver.pink` عند الكابتن): من أطفأته في التطبيق الحاليّ تجده مطفأً هنا بعد التحديث.
//
// * **يُفعَّل تلقائياً بإقرارها الذاتيّ** (`gender === 'female'`)، ولها إطفاؤه — والاختيارُ على الجهاز لا على الحساب.
// * **عرضٌ بصريٌّ لا يَعِد بخدمة**: لا يُعلَّق على مفتاح الدولة ولا على ختم الإدارة. المطابقةُ واستقبالُ الطلبات على الخادم كما هي.
// * **وأثناء تحميل الجلسة يبقى آخرُ ما حُسب** — فلا ومضةَ برتقاليٍّ بين وردَين، والافتتاحيّةُ تُرسم بلونها من أوّل إطار.
//
// وهو هنا مخزنٌ لا سياق: المظهرُ (`UiProvider`) فوق الجلسة في الشجرة، والجلسةُ تكتب فيه (`account`) من تحت.

import { useSyncExternalStore } from 'react';

export interface WomenTheme {
  /** أتُرسم الألوانُ الآن؟ */
  on: boolean;
  /** ألها أن تختار؟ (**إقرارُها وحده**) */
  available: boolean;
  /** إشعارُ «تم تفعيل الوضع النسائي» — مرّةً في عمر الجهاز */
  notice: boolean;
}

export interface WomenThemeStore {
  use: () => WomenTheme;
  set: (on: boolean) => void;
  dismiss: () => void;
  /** تكتبه الجلسة: أهي تُحمَّل بعد، وما أقرّته صاحبتُها */
  account: (loading: boolean, gender: string | null | undefined) => void;
}

/**
 * **ينتظر تحديثَه** (أمرُ السرعة ٢٨/١٢، أولاً/٣: «الوضع النسائيّ… في تحديثاتٍ بعدها») — مبنيٌّ ومرئيٌّ على هواوي، ومطفأٌ في نسختَي الليلة:
 * لا لونَ ولا مفتاحَ ولا إشعار. ويُشعَل بهذا السطر وحدَه.
 */
export const WOMEN_THEME_ON = false;

export function createWomenTheme(key: string): WomenThemeStore {
  const noticeKey = `${key}.notice`;
  const activeKey = `${key}.active`;
  const listeners = new Set<() => void>();
  let loading = true;
  let available = false;
  let value: WomenTheme | null = null;

  const compute = (): WomenTheme => {
    if (!WOMEN_THEME_ON) return { on: false, available: false, notice: false };
    const raw = localStorage.getItem(key);
    const on = loading ? localStorage.getItem(activeKey) === '1' : available && raw !== 'off';
    return { on, available, notice: !loading && on && raw === null && localStorage.getItem(noticeKey) !== '1' };
  };
  const read = (): WomenTheme => (value ??= compute());
  const publish = () => {
    const next = compute();
    const now = read();
    if (next.on === now.on && next.available === now.available && next.notice === now.notice) return;
    value = next;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    use: () => useSyncExternalStore(subscribe, read, read),
    set: (on) => {
      localStorage.setItem(key, on ? 'on' : 'off');
      // من ضبطته بنفسها تعرف مكانَه — فلا يُعرض عليها التعريفُ به
      localStorage.setItem(noticeKey, '1');
      publish();
      localStorage.setItem(activeKey, read().on ? '1' : '0');
    },
    dismiss: () => {
      localStorage.setItem(noticeKey, '1');
      publish();
    },
    account: (nextLoading, gender) => {
      if (!WOMEN_THEME_ON) return;
      loading = nextLoading;
      available = gender === 'female';
      publish();
      if (!loading) localStorage.setItem(activeKey, read().on ? '1' : '0');
    },
  };
}
