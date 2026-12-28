// **حالُ تطبيق الكابتن** — الإعداداتُ والجلسةُ وملفُّ الكابتن والرحلةُ الحيّة لكلِّ شاشة، **من المنقول كما هو**: `lib/config`
// و`lib/session` و`lib/driver` و`lib/ride` (ومعها المقبسُ `lib/socket`) — نسخٌ مطابقةٌ لأصولها في التطبيق الحاليّ، يحرسها
// `rn/tools/check-ported.mjs`، وتحتها الجسر (`rn/packages/core/bridge`) وما يأخذه المنقولُ من المتصفّح (`./web-env`).
//
// وهذا الملفُّ **وجهٌ رقيقٌ فوقها** لشاشات هذه النسخة: يجمع الإعدادات والجلسة في «مرحلة» واحدة (إقلاع · خارج · داخل) ولا يحمل
// منطقاً. الشاشاتُ تقرأ `useRide()` و`useDriver()` المنقولَين مباشرةً — المصدرُ واحد.

import { type ReactNode, useCallback, useEffect, useMemo } from 'react';

import { tokens } from '@/api/client';
import type { AppConfig, CountryConfig, User } from '@/api/types';
import { ConfigProvider, useConfig } from '@/lib/config';
import { DriverProvider } from '@/lib/driver';
import { GarageProvider } from '@/lib/garage';
import { RideProvider } from '@/lib/ride';
import { SessionProvider, useSession } from '@/lib/session';
import { shellAllows, useShellAllows } from '@/lib/shell-features';
import { type SplashStatus, useSplashStatus } from '@/lib/splash';

import { womenTheme } from './women-theme';

export type Phase = 'boot' | 'out' | 'in';

export interface AppState {
  phase: Phase;
  config: AppConfig | null;
  user: User | null;
  /** إعداداتُ دولة الكابتن — و`null` حتى يصل الاثنان */
  country: CountryConfig | null;
  /** حالُ الوصول إلى الخادم أثناء الإقلاع كما يحسمها المنقول: ضعيف · بلا إنترنت · متوقّف (ومعه رمزٌ فنّيّ) — أو لا شيء */
  splash: { status: SplashStatus; code?: string };
  /** «هل هذه الميزةُ مفعّلةٌ في دولته؟» — حكمُ `useFeature` المنقول نفسُه: **الغيابُ معطَّلٌ دائماً** */
  feature: (key: string) => boolean;
  /** بعد دخولٍ أو خروجٍ من شاشة القياس: تُقرأ الجلسةُ من جديد */
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
}

/** **الرحلةُ والمقبسُ بعد أن تُقرأ الجلسة لا قبلها** — كما ينتظر `Boot` في التطبيق الحاليّ (`useBooted`). كان المزوّدُ يُركَّب والجلسةُ ما
 *  زالت تُحمَّل، فيرى `user = null` فينادي «خرج من حسابه» **فتُمحى نيّةُ الاتصال**، ولا يعود الكابتنُ متّصلاً بعد إغلاق التطبيق وفتحه
 *  (بلاغُ وكيل التوصيل ٢٦/١٢، مقيسٌ على S21). وأثناء التحميل لا يُرسم إلا الإقلاع، وحالُ الرحلة فيه افتراضُ سياقها. */
function LiveRide({ children }: { children: ReactNode }) {
  const { loading } = useSession();
  return loading ? <>{children}</> : <RideProvider>{children}</RideProvider>;
}

/** الجلسةُ تقول للوضع النسائيّ من صاحبةُ الحساب — والمظهرُ فوقها في الشجرة فلا يقرؤها بنفسه */
function WomenAccount() {
  const { user, loading } = useSession();
  const gender = user?.gender;
  useEffect(() => womenTheme.account(loading, gender), [loading, gender]);
  return null;
}

/** الترتيبُ ترتيبُ `App.tsx` في التطبيق الحاليّ: الرحلةُ تقرأ الجلسة، وملفُّ الكابتن يقرؤها كذلك */
export function AppStateProvider({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider>
      <SessionProvider>
        <WomenAccount />
        <DriverProvider>
          <LiveRide>
            <GarageProvider>{children}</GarageProvider>
          </LiveRide>
        </DriverProvider>
      </SessionProvider>
    </ConfigProvider>
  );
}

export function useAppState(): AppState {
  const { config } = useConfig();
  const { user, loading, refreshUser, signOut } = useSession();
  const splash = useSplashStatus();
  // يعيد الرسمَ حين يُعرف رقمُ البناء بعد الإقلاع — `feature` أدناه تقرأ به
  useShellAllows('');

  const reload = useCallback(async () => {
    if (tokens.access() === null && tokens.refresh() === null) {
      // خرج من شاشة القياس: الرموزُ مُحيت هناك، وهنا تُغلق الجلسة في الحال
      await signOut();
      return;
    }
    try {
      await refreshUser();
    } catch {
      // رمزٌ رفضه الخادم ⇒ العميلُ ينادي معالجَ «ضاعت الجلسة» فيُخرَج؛ وعطبٌ عابرٌ لا يغيّر شيئاً
    }
  }, [refreshUser, signOut]);

  return useMemo<AppState>(() => {
    const country = config && user ? (config.countries.find((entry) => entry.country_code === user.country_code) ?? null) : null;
    // داخلٌ بلا إعدادات ⇒ ما زال يُقلع: الشاشاتُ تُرسم بمفاتيح الإدارة، ولا تُرسم قبل وصولها
    const phase: Phase = loading ? 'boot' : user === null ? 'out' : config === null ? 'boot' : 'in';
    return {
      phase,
      config,
      user,
      country,
      splash,
      feature: (key) => country?.features[key] === true && shellAllows(key),
      reload,
      signOut,
    };
  }, [config, user, loading, splash, reload, signOut]);
}
