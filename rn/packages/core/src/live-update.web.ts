// **نسخةُ الآيفون تتجدّد وحدَها** (أمرُ المالك ١/١/٢٠٢٧) — الوجهُ نفسُه (`live-update.ts`) للمتصفّح: `version.json` على موقعنا يقول أحدثَ رقم،
// ومن بقيت الصفحةُ مفتوحةً عنده (أيقونةٌ على الشاشة لا تُغلق أيّاماً) تُعاد له **حين يعود إليها والرئيسيّةُ وحدَها أمامه** — لا في طلبٍ ولا رحلةٍ ولا دفع.
// والفتحُ الباردُ لا يحتاج هذا: الصفحةُ تُطلب من الشبكة أوّلاً (`apps/rider/web/sw.js`). والجلسةُ في مخزن المتصفّح فلا يخرج أحدٌ من حسابه.

import { useEffect, useRef } from 'react';

export const BAD_BOOTS = 3;
interface Boot {
  id: string;
  n: number;
}
export function nextBoot(kept: Boot | null, id: string): Boot {
  return { id, n: kept?.id === id ? kept.n + 1 : 1 };
}
export const liveUpdateId = (): string | null => null;
export async function guardLiveBoot(): Promise<void> {
  // الصفحةُ من الشبكة: نسخةٌ معطوبةٌ يبدّلها النشرُ التالي أو الرجوعُ على الخادم
}

const AWAY_MS = 20_000;
const SETTLE_MS = 2_500;
const EVERY_MS = 10 * 60_000;
const own = Number(process.env.EXPO_PUBLIC_TAXO_VERSION_CODE ?? '0');

let keep = true;
export function useKeepApp(on: boolean): void {
  useEffect(() => {
    keep = on;
    return () => {
      keep = true;
    };
  }, [on]);
}

interface Options {
  hold: boolean;
  onRunning?: (update: string | null, bundle: number) => Promise<unknown>;
}

async function newest(): Promise<number | null> {
  try {
    const answer = await fetch(`${process.env.EXPO_PUBLIC_TAXO_WEB_BASE ?? ''}/version.json?t=${Date.now()}`, { cache: 'no-store' });
    const { build } = (await answer.json()) as { build?: number };
    return typeof build === 'number' ? build : null;
  } catch {
    return null;
  }
}

export function useLiveUpdate({ hold }: Options): void {
  const now = useRef(hold);
  now.current = hold;
  useEffect(() => {
    if (!own) return undefined;
    let ready = false;
    let left = 0;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      const latest = await newest();
      // **يختلف لا «أكبر»**: رجوعٌ على الخادم يصل كما يصل الجديد
      if (latest !== null) ready = latest !== own;
    };
    const change = () => {
      if (document.hidden) {
        left = Date.now();
        clearTimeout(settle);
        return;
      }
      const away = left === 0 ? 0 : Date.now() - left;
      left = 0;
      void ask().then(() => {
        if (!ready || away < AWAY_MS) return;
        clearTimeout(settle);
        settle = setTimeout(() => {
          if (!document.hidden && !now.current && !keep) location.reload();
        }, SETTLE_MS);
      });
    };
    document.addEventListener('visibilitychange', change);
    const every = setInterval(() => void ask(), EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', change);
      clearInterval(every);
      clearTimeout(settle);
    };
  }, []);
}
