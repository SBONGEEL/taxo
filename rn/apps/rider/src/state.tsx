// **حالُ التطبيق** — الإعداداتُ (`GET /config`) والجلسةُ (`GET /auth/me`) لكلِّ شاشة.
//
// **مؤقّتٌ بحدٍّ مُعلَن**: يحمل ما تحتاجه الرئيسيّةُ اليوم بنداءاتٍ مباشرةٍ لأبواب الخادم المنقولة. والأصلُ في التطبيق الحاليّ
// `lib/config.tsx` و`lib/session.tsx` (إعادةُ المحاولة المتباعدة، تسجيلُ الجهاز للإشعارات، الدخولُ بالبصمة، الخروجُ من كلِّ الأجهزة)
// — **يُنقلان كما هما مع شاشات الدخول**، فيحلّان محلَّ هذا الملفّ ولا يُعاد كتابةُ منطقهما هنا.
//
// وما يفعله هذا الملفُّ عند وصول الإعدادات هو ما يفعله الأصلُ حرفاً: تسميةُ الفئات ثمّ تسجيلُ العملات **قبل أن يُرسم مبلغ**.

import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, hydrateTokens, setSessionLostHandler, tokens } from '@/api/client';
import { getConfig, getMe, logout } from '@/api/endpoints';
import type { AppConfig, CountryConfig, User } from '@/api/types';
import { registerCategoryFaces } from '@/lib/labels';
import { registerCurrencies } from '@/lib/utils';

export type Phase = 'boot' | 'out' | 'in';

/** لماذا لم تصل الإعدادات — **انقطاعٌ** (لا جوابَ أصلاً) أو **عطبٌ** (أجاب الخادمُ بخطأ)؛ نصّان لا نصٌّ واحد */
export type Trouble = 'offline' | 'failed' | null;

export interface AppState {
  phase: Phase;
  config: AppConfig | null;
  user: User | null;
  /** إعداداتُ دولة المستخدم — و`null` حتى يصل الاثنان */
  country: CountryConfig | null;
  trouble: Trouble;
  /** «هل هذه الميزةُ مفعّلةٌ في دولته؟» — **والغيابُ معطَّلٌ دائماً** (كما في `useFeature` الحاليّ) */
  feature: (key: string) => boolean;
  /** يعيد قراءةَ الإعدادات والجلسة — بعد الدخول، وزرُّ «أعد المحاولة» */
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
}

const StateContext = createContext<AppState | null>(null);

function troubleOf(error: unknown): Trouble {
  if (error instanceof ApiError && error.status !== 0) return 'failed';
  return 'offline';
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('boot');
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [trouble, setTrouble] = useState<Trouble>(null);
  const alive = useRef(true);

  const reload = useCallback(async () => {
    setTrouble(null);
    try {
      const value = await getConfig();
      // **الفئاتُ الجديدةُ تُسمّى قبل أن تُرسم أيُّ شاشة، والعملاتُ كذلك** — ترتيبُ `ConfigProvider` الحاليّ
      registerCategoryFaces(value.countries.flatMap((country) => country.ride_categories ?? []));
      registerCurrencies(value.countries);
      if (alive.current) setConfig(value);
    } catch (error) {
      if (alive.current) setTrouble(troubleOf(error));
    }

    await hydrateTokens();
    if (tokens.access() === null && tokens.refresh() === null) {
      if (alive.current) {
        setUser(null);
        setPhase('out');
      }
      return;
    }
    try {
      const me = await getMe();
      if (alive.current) {
        setUser(me);
        setPhase('in');
      }
    } catch (error) {
      if (!alive.current) return;
      // **عطبٌ عابرٌ لا حكمٌ على الجلسة**: شبكةٌ أو خادمٌ ساقط ⇒ لا يُخرَج أحد؛ وما عداه قاله الخادمُ عن الحساب
      const transient = !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
      if (transient) {
        setTrouble(troubleOf(error));
        setPhase((current) => (current === 'boot' ? 'out' : current));
      } else {
        setUser(null);
        setPhase('out');
      }
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    // رمزٌ رفضه الخادمُ نهائيّاً ⇒ خارج، بلا شاشةٍ معلّقة
    setSessionLostHandler(() => {
      if (!alive.current) return;
      setUser(null);
      setPhase('out');
    });
    void reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);

  const signOut = useCallback(async () => {
    const refresh = tokens.refresh();
    try {
      // **الإبطالُ على الخادم قبل المحو** — رمزٌ يُمحى من الهاتف وحدَه يبقى صالحاً عند من نسخه
      if (refresh) await logout(refresh);
    } catch {
      // الخروجُ من الهاتف لا ينتظر الشبكة
    } finally {
      tokens.clear();
      if (alive.current) {
        setUser(null);
        setPhase('out');
      }
    }
  }, []);

  const value = useMemo<AppState>(() => {
    const country = config && user ? (config.countries.find((entry) => entry.country_code === user.country_code) ?? null) : null;
    return {
      phase,
      config,
      user,
      country,
      trouble,
      feature: (key) => country?.features[key] === true,
      reload,
      signOut,
    };
  }, [phase, config, user, trouble, reload, signOut]);

  return <StateContext.Provider value={value}>{children}</StateContext.Provider>;
}

export function useAppState(): AppState {
  const state = useContext(StateContext);
  if (state === null) throw new Error('useAppState خارج AppStateProvider');
  return state;
}
