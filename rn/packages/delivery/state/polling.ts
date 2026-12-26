// قراءةٌ دوريّةٌ والتطبيقُ أمام صاحبه، وعدٌّ تنازليٌّ إلى موعد — للتطبيقين.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/** يُنادى الآن ثمّ كلَّ `every` والتطبيقُ ظاهر — ولا يبدأ نداءٌ والذي قبله لم يعد */
export function usePolling(run: () => Promise<unknown>, every: number | null): void {
  const held = useRef(run);
  held.current = run;
  useEffect(() => {
    if (every === null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let running = false;
    const go = async () => {
      if (stopped || running) return;
      clearTimeout(timer);
      running = true;
      await held.current().catch(() => undefined);
      running = false;
      if (!stopped && AppState.currentState === 'active') timer = setTimeout(go, every);
    };
    void go();
    const seen = AppState.addEventListener('change', (state) => {
      if (state === 'active') void go();
      else clearTimeout(timer);
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      seen.remove();
    };
  }, [every]);
}

/** يُنادى حين يعود صاحبُه إلى التطبيق بعد غيابٍ يغيّر الحال — فلا يرى متجراً مفتوحاً وقد أُغلق، ولا مغلقاً وقد فتح */
export function useReturned(run: () => void, away = 10_000): void {
  const held = useRef(run);
  held.current = run;
  useEffect(() => {
    let left = 0;
    const seen = AppState.addEventListener('change', (state) => {
      if (state !== 'active') left ||= Date.now();
      else if (left > 0) {
        const gone = Date.now() - left;
        left = 0;
        if (gone >= away) held.current();
      }
    });
    return () => seen.remove();
  }, [away]);
}

/** ثوانٍ باقيةٌ إلى موعد */
export function useLeft(until: string | null): number {
  const count = useCallback(() => (until === null ? 0 : Math.max(0, Math.ceil((new Date(until).getTime() - Date.now()) / 1000))), [until]);
  const [left, setLeft] = useState(count);
  useEffect(() => {
    setLeft(count());
    if (until === null) return;
    const every = setInterval(() => setLeft(count()), 1000);
    return () => clearInterval(every);
  }, [count, until]);
  return left;
}
