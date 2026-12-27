// **التحديثُ الإجباريُّ لا يقطع رحلةً ولا طلباً ولا تحصيلاً** (الأمرُ العاشر ٢٠٢٦-١٢-٢٧، SPEC §43.9) — مقابلُ `useUpdateBusy` في
// `lib/update-gate.tsx` الحاليّ، **وباسم التخزين نفسِه**: من حُدّث تطبيقُه وسط رحلته يعود إليها لا إلى شاشة تحديث.
//
// العلامةُ لحظةٌ لا راية (ستُّ ساعاتٍ تُجدَّد كلَّ خمس دقائق)، وبعد إقلاعٍ وجدها محفوظةً يُسأل الخادمُ أفي رحلةٍ هو — وسقوطُ السؤال ليس «لا».

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

const KEY = 'taxo.update.busy';
const MAX_MS = 6 * 60 * 60 * 1000;
const BEAT_MS = 5 * 60 * 1000;
const ASK_MS = 5_000;
/** **بين نهاية الرحلة وشاشة التحصيل لحظة** (قِيس على S21، بناء 2226): ظهرت النافذةُ فيها فلم تُفتح شاشةُ التحصيل. فالفراغُ يُصدَّق بعد مهلة */
const GRACE_MS = 10_000;

function stored(): boolean {
  const age = Date.now() - Number(localStorage.getItem(KEY) ?? 'NaN');
  return age >= 0 && age < MAX_MS;
}

// ——— شاشةُ قرارٍ لا تُرى من فوقها (التحصيلُ بعد الإنهاء): تقول بنفسها إنها قائمة
let screens = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** تُنادى في شاشةٍ لا يجوز أن يقطعها تحديث — ما دامت مرسومة */
export function useHoldUpdate(): void {
  useEffect(() => {
    screens += 1;
    for (const listener of listeners) listener();
    return () => {
      screens -= 1;
      for (const listener of listeners) listener();
    };
  }, []);
}

/** **أيُؤجَّل التحديثُ الآن؟** — `busy` ما يعرفه التطبيق، و`idle` سؤالُ الخادم «أفرغ حقّاً؟» (`true` = لا رحلة) */
export function useUpdateHold(busy: boolean, idle: () => Promise<boolean>): boolean {
  const deciding = useSyncExternalStore(subscribe, () => screens > 0);
  const now = busy || deciding;
  const [kept, setKept] = useState(stored);
  const was = useRef(false);
  const ask = useRef(idle);
  ask.current = idle;
  useEffect(() => {
    const write = () => localStorage.setItem(KEY, String(Date.now()));
    const clear = () => {
      localStorage.removeItem(KEY);
      setKept(false);
    };
    if (now) {
      was.current = true;
      write();
      setKept(true);
      const beat = setInterval(write, BEAT_MS);
      return () => clearInterval(beat);
    }
    if (was.current) {
      const grace = setTimeout(() => {
        was.current = false;
        clear();
      }, GRACE_MS);
      return () => clearTimeout(grace);
    }
    if (!stored()) {
      setKept(false);
      return undefined;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const settle = () => {
      ask
        .current()
        .catch(() => false)
        .then((free) => {
          if (!alive) return;
          if (free) clear();
          else timer = setTimeout(settle, ASK_MS);
        });
    };
    timer = setTimeout(settle, ASK_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [now]);
  return now || kept;
}
