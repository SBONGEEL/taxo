// **التحديثُ المباشر** (أمرُ المالك ٣١/١٢/٢٠٢٦ الرابع) — شاشاتٌ وأزرارٌ ونصوصٌ وصورٌ واللعبةُ وإصلاحُ أخطاءٍ تصل بلا متجر.
//
// `expo-updates` من خادمنا (`GET /app-updates/<التطبيق>/manifest`)، **وكلُّ تحديثٍ موقَّعٌ بمفتاحنا** وشهادتُه في الحزمة: ما ليس منّا يرفضه الهاتفُ
// نفسُه قبل أن يُشغَّل، ولو خُدع عنوانُ الخادم. والمتجرُ يبقى لما هو أصليّ (إذنٌ، مكتبة، أيقونة) — و`runtimeVersion` يمنع أن يصل شيفرةٌ إلى حزمةٍ
// لا تحملها.
//
// ## متى يُنزَّل، ومتى يُركَّب
//
// يُنزَّل في الخلفيّة بعد أن تهدأ أوّلُ دقيقة، **بتأخيرٍ عشوائيٍّ** فلا يسأل الناسُ الخادمَ معاً، ولا يُسأل أثناء رحلةٍ أو طلبٍ أو دفع. **ويُركَّب وحدَه
// عند الفتح التالي**؛ ومن لا يُغلق تطبيقَه: حين يعود إليه بعد غيابٍ والرئيسيّةُ أمامه ولا شيءَ يجري — والكابتنُ غيرُ مستقبل. فلا يُقطع شيءٌ أبداً.
//
// ## إن كان فيه عطل
//
// * سقط قبل أن يرسم شيئاً ⇐ المكتبةُ نفسُها تعود إلى السابق في الحال وتعلّمه «فاشلاً» فلا يعود.
// * وسقط بعد الرسم مرّاتٍ متتالية ⇐ الحارسُ هنا (`guardLiveBoot`) يطلب الرجوعَ ويعود إلى ما قبله.

import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';

import { IS_TRIAL } from './trial';

const BOOT = 'taxo.live.boot';
const SEEN = 'taxo.live.seen';
/** كم مرّةً يسقط بعد الفتح قبل أن يُعاد السابق */
export const BAD_BOOTS = 3;
const HEALTHY_MS = 20_000;
const FIRST_MS = 25_000;
const SPREAD_MS = 60_000;
const EVERY_MS = 60 * 60 * 1000;
const RETURN_MS = 20 * 60 * 1000;
const SETTLE_MS = 2_500;
const AWAY_MS = IS_TRIAL ? 10_000 : 3 * 60 * 1000;

interface Boot {
  id: string;
  n: number;
}

/** عدُّ الإقلاع: تحديثٌ جديدٌ يبدأ من واحد — حسابٌ وحدَه */
export function nextBoot(kept: Boot | null, id: string): Boot {
  return kept?.id === id ? { id, n: kept.n + 1 } : { id, n: 1 };
}

const store = {
  get: (key: string): string | null => {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  set: (key: string, value: string | null) => {
    try {
      if (value === null) globalThis.localStorage?.removeItem(key);
      else globalThis.localStorage?.setItem(key, value);
    } catch {
      // بلا تخزين — لا عدَّ ولا حارس، والمكتبةُ تحرس الإقلاع
    }
  },
};

/** أهذه نسخةٌ وصلت مباشرةً؟ — و`null` ما في الحزمة نفسِها */
export const liveUpdateId = (): string | null => (Updates.isEnabled && !Updates.isEmbeddedLaunch ? Updates.updateId : null);

/** **قبل تحميل التطبيق**: ثالثُ إقلاعٍ لم يكتمل من التحديث نفسِه ⇒ يُطلب الرجوعُ ويُعاد التشغيل. ومن أغلقه بيده لا يُعدّ عليه */
export async function guardLiveBoot(): Promise<void> {
  // حزمةُ تجربةٍ تُنسي الهاتفَ أنه رأى تعريفَ اللعبة — مرّةً لكلِّ رقم
  if (IS_TRIAL && process.env.EXPO_PUBLIC_TAXO_TRIAL_INTRO === '1' && store.get('taxo.trial.intro') !== process.env.EXPO_PUBLIC_TAXO_VERSION_CODE) {
    store.set('taxo.trial.intro', process.env.EXPO_PUBLIC_TAXO_VERSION_CODE ?? '0');
    store.set('taxo.game-intro', null);
    store.set('taxo.drive', null);
  }
  // تجربةُ السقوط على خادم التجربة: حزمةٌ تُبنى بهذا المتغيّر تسقط بعد أن تُرسم
  if (IS_TRIAL && process.env.EXPO_PUBLIC_TAXO_TRIAL_CRASH === '1') setTimeout(() => {
    throw new Error('تجربةُ تحديثٍ معطوب');
  }, 7000);
  const id = liveUpdateId();
  if (id === null) {
    store.set(BOOT, null);
    return;
  }
  let kept: Boot | null = null;
  try {
    kept = JSON.parse(store.get(BOOT) ?? 'null') as Boot | null;
  } catch {
    kept = null;
  }
  const boot = nextBoot(kept, id);
  store.set(BOOT, JSON.stringify(boot));
  const clear = () => {
    clearTimeout(timer);
    sub.remove();
    store.set(BOOT, null);
  };
  const timer = setTimeout(clear, HEALTHY_MS);
  const sub = AppState.addEventListener('change', (next) => {
    if (next !== 'active') clear();
  });
  if (boot.n < BAD_BOOTS) return;
  try {
    // الخادمُ يجيب من يقولها بأمر رجوعٍ موقَّعٍ لا بالتحديث نفسِه
    await Updates.setExtraParamAsync('bad', id);
    const answer = await within(Updates.fetchUpdateAsync(), 8000);
    if (answer && (answer.isNew || answer.isRollBackToEmbedded)) {
      clear();
      await Updates.reloadAsync();
    }
  } catch {
    // بلا شبكة: يُجرَّب في الإقلاع التالي
  }
}

function within<T>(work: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([work, new Promise<null>((done) => setTimeout(() => done(null), ms))]);
}

/** **لا يُعاد التشغيلُ إلا والرئيسيّةُ أمامه وحدَها** — والافتراضُ «لا»: شاشةُ دخولٍ أو تسجيلٍ أو دفعٍ لا يعرفها أحدٌ هنا تبقى آمنة */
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
  /** رحلةٌ أو طلبٌ أو تحصيل — لا يُسأل ولا يُركَّب */
  hold: boolean;
  /** يُبلَّغ الخادمُ مرّةً لكلِّ نسخةٍ عملت فعلاً — «من وصله التحديث» في اللوحة */
  onRunning?: (update: string | null, bundle: number) => Promise<unknown>;
}

export function useLiveUpdate({ hold, onRunning }: Options): void {
  const now = useRef(hold);
  now.current = hold;
  const report = useRef(onRunning);
  report.current = onRunning;
  const signedIn = onRunning !== undefined;

  useEffect(() => {
    if (!signedIn || !Updates.isEnabled) return undefined;
    const bundle = Number(process.env.EXPO_PUBLIC_TAXO_VERSION_CODE ?? '0');
    const mark = `${liveUpdateId() ?? 'store'}:${bundle}`;
    if (store.get(SEEN) === mark) return undefined;
    const timer = setTimeout(() => {
      report
        .current?.(liveUpdateId(), bundle)
        .then(() => store.set(SEEN, mark))
        .catch(() => undefined);
      // **وما في الحزمة نفسِها يُبلَّغ فوراً** (SPEC §١٩٨): من حدّث من المتجر وضغط «ابدأ الاستقبال» قبل البلاغ قيل له «حدّث تطبيقك»
    }, liveUpdateId() === null ? 500 : HEALTHY_MS);
    return () => clearTimeout(timer);
  }, [signedIn]);

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return undefined;
    let ready = false;
    let busy = false;
    let asked = 0;
    let left = 0;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      if (busy || ready || now.current || AppState.currentState !== 'active') return;
      busy = true;
      asked = Date.now();
      try {
        const found = await Updates.checkForUpdateAsync();
        if (found.isAvailable || found.isRollBackToEmbedded) {
          const got = await Updates.fetchUpdateAsync();
          ready = got.isNew || got.isRollBackToEmbedded;
        }
      } catch {
        // بلا شبكةٍ أو انقطع التنزيل: ما في الهاتف يعمل، ويُسأل لاحقاً
      } finally {
        busy = false;
      }
    };
    const first = setTimeout(() => void ask(), FIRST_MS + Math.random() * SPREAD_MS);
    const every = setInterval(() => void ask(), EVERY_MS + Math.random() * SPREAD_MS);
    const trial = () => void ask();
    globalThis.addEventListener?.('taxo-trial-update', trial);
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        if (left === 0) left = Date.now();
        return;
      }
      const away = left === 0 ? 0 : Date.now() - left;
      left = 0;
      // **ولا فورَ العودة**: من عاد بضغطة إشعار (طلبٌ قريب، رحلة) تُفتح شاشتُه بعد لحظة — فيُسأل من جديدٍ بعدها، وإلا ضاع ما ضغطه
      if (ready && away >= AWAY_MS) {
        clearTimeout(settle);
        settle = setTimeout(() => {
          if (AppState.currentState === 'active' && !now.current && !keep) void Updates.reloadAsync().catch(() => undefined);
        }, SETTLE_MS);
        return;
      }
      if (Date.now() - asked > RETURN_MS) setTimeout(() => void ask(), 5000 + Math.random() * SPREAD_MS);
    });
    return () => {
      clearTimeout(first);
      clearTimeout(settle);
      clearInterval(every);
      globalThis.removeEventListener?.('taxo-trial-update', trial);
      sub.remove();
    };
  }, []);
}
