// **وضعُ الكابتن: ركّابٌ أو توصيل** (قرارُ المالك ٢٦/١٢) — الخادمُ يحفظه، والهاتفُ يتذكّره ليفتح عليه قبل أن يصل الجواب.
//
// · في الركّاب لا يُسأل عن التوصيل إلا كلَّ دقيقة: أيظهر المفتاح؟ · وفي التوصيل تُقرأ الحالُ كلَّ ثوانٍ، فالعرضُ عمرُه ثوانٍ.
// · والمقبسُ والاتّصالُ وموضعُ الكابتن لمزوّد الرحلات كما هي (`@/lib/ride`) — ولا يُنادى منها هنا إلا «اتّصل»، لمن بيده طلب.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError } from '@/api/client';
import { useRide } from '@/lib/ride';
import { CallsProvider } from '@taxo/delivery/call/Calls';
import { AskProvider } from '@taxo/delivery/kit/Ask';
import { FeedbackProvider, useFeedback } from '@taxo/delivery/kit/feedback';
import { usePolling } from '@taxo/delivery/state/polling';

import { useAppState } from '../state';
import * as api from './api';
import type { CaptainOrder, DeliveryState } from './api';

export type Mode = 'rides' | 'delivery';
/** صفحةٌ يفتحها هو فوق ما هو فيه */
export type Page = { name: 'two' | 'fail' | 'history' | 'debt' } | { name: 'old'; order: CaptainOrder };

const RIDES_EVERY = 60_000;
const DELIVERY_EVERY = 4_000;
/** «أيرنّ؟» وبيده طلب: مقبسُ الرحلات لا يعرف مكالمةَ الطلب، ولا يُمسّ من أجلها */
const RINGS_EVERY = 2_500;
const CUT = 'الإنترنت لا يصل. تحقّق منه وأعد المحاولة.';
const sayError = (error: unknown) => (error instanceof ApiError ? error.message : CUT);

interface Man {
  state: DeliveryState | null;
  mode: Mode;
  /** المفتاحُ ظاهر — وبلدٌ أُطفئ فيه التوصيل لا مفتاحَ فيه */
  shown: boolean;
  /** يُبدَّل الآن إلى */
  moving: Mode | null;
  /** آخرُ قراءةٍ لم تصل */
  cut: boolean;
  switchTo: (mode: Mode) => Promise<void>;
  /** فعلٌ يعيد الحالَ كلَّها. `null` = رُفض أو انقطع — وقيل السبب، ما لم يتولَّه `caught` */
  act: (run: () => Promise<DeliveryState>, caught?: (error: ApiError) => boolean) => Promise<DeliveryState | null>;
  refresh: () => Promise<void>;
  /** طلبٌ خرج من يده للتوّ — سُلّم أو أُلغي */
  ended: { order: CaptainOrder; before: CaptainOrder } | null;
  dismissEnded: () => void;
  /** متى ينتهي العرضُ بساعة هذا الهاتف */
  offerEnds: number;
  page: Page | null;
  open: (page: Page | null) => void;
}

const Context = createContext<Man | null>(null);

export function useMan(): Man {
  const held = useContext(Context);
  if (held === null) throw new Error('useMan خارج ManProvider');
  return held;
}

const keyOf = (user: string) => `taxo.man.${user}`;

function held(user: string | null): Mode | null {
  const value = user === null ? null : localStorage.getItem(keyOf(user));
  return value === 'delivery' || value === 'rides' ? value : null;
}

export function ManProvider({ children }: { children: ReactNode }) {
  const user = useAppState().user?.id ?? null;
  return (
    <FeedbackProvider>
      <AskProvider>
        {/* حسابٌ آخر حالٌ أخرى */}
        <Provider key={user ?? 'out'} user={user}>
          {children}
        </Provider>
      </AskProvider>
    </FeedbackProvider>
  );
}

function Provider({ user, children }: { user: string | null; children: ReactNode }) {
  const { say } = useFeedback();
  const { online, connecting, goOnline } = useRide();
  const [state, setState] = useState<DeliveryState | null>(null);
  const [before] = useState(() => held(user));
  const [moving, setMoving] = useState<Mode | null>(null);
  const [cut, setCut] = useState(false);
  const [ended, setEnded] = useState<Man['ended']>(null);
  const [page, open] = useState<Page | null>(null);
  const [offerEnds, setOfferEnds] = useState(0);
  const last = useRef<DeliveryState | null>(null);
  const offerId = useRef<string | null>(null);
  /** قراءةٌ بدأت قبل فعلٍ وعادت بعده تحمل حالاً قديمة — تُترك */
  const turn = useRef(0);

  const take = useCallback((next: DeliveryState) => {
    const was = last.current;
    last.current = next;
    setState(next);
    setCut(false);
    if (user !== null && (next.available || next.in_mode)) localStorage.setItem(keyOf(user), next.in_mode ? 'delivery' : 'rides');
    else if (user !== null) localStorage.removeItem(keyOf(user));
    const offer = next.offer;
    if (offer === null) offerId.current = null;
    else if (offer.order_id !== offerId.current) {
      offerId.current = offer.order_id;
      setOfferEnds(Date.now() + offer.seconds_left * 1000);
    }
    const gone = was?.orders.find((row) => !next.orders.some((now) => now.id === row.id));
    // ما تركه هو لا يعود في سجلّه — فلا يُعرض عليه نهايةً
    if (gone)
      void api
        .getPast(10)
        .then((rows) => {
          const order = rows.find((row) => row.id === gone.id);
          if (order) setEnded({ order, before: gone });
        })
        .catch(() => undefined);
  }, [user]);

  const refresh = useCallback(async () => {
    const mine = turn.current;
    try {
      const next = await api.getState();
      if (mine === turn.current) take(next);
    } catch (error) {
      if (!(error instanceof ApiError)) setCut(true);
    }
  }, [take]);

  const send = useCallback(
    async (run: () => Promise<DeliveryState>, caught?: (error: ApiError) => boolean) => {
      turn.current += 1;
      try {
        const next = await run();
        turn.current += 1;
        take(next);
        return next;
      } catch (error) {
        turn.current += 1;
        if (error instanceof ApiError) {
          if (!caught?.(error)) say(error.message);
        } else say(CUT);
        // رُفض أو لا نعلم أوصل: الحالُ من الخادم تقول
        void refresh();
        return null;
      }
    },
    [refresh, say, take],
  );

  const switchTo = useCallback(
    async (to: Mode) => {
      setMoving(to);
      const next = await send(to === 'delivery' ? api.enter : api.leave);
      setMoving(null);
      if (next) say(next.in_mode ? 'وضع التوصيل: تصلك طلبات المتاجر وحدها' : 'وضع الركاب: تصلك الرحلات وحدها');
    },
    [say, send],
  );

  const mode: Mode = state ? (state.in_mode ? 'delivery' : 'rides') : (before ?? 'rides');
  const busy = (state?.orders.length ?? 0) > 0 || state?.offer != null;
  usePolling(refresh, user === null ? null : mode === 'delivery' ? (busy ? 3_000 : DELIVERY_EVERY) : RIDES_EVERY);

  // **من بيده طلبٌ يبقى متّصلاً**: أُغلق التطبيقُ وفُتح، والزبونُ يتابعه على الخريطة — مرّةً لكلِّ فتح، فمن رُفض اتّصالُه لا يُعاد في حلقة
  const working = jobsOf(state).length > 0;
  const joined = useRef(false);
  useEffect(() => {
    if (!working || online || connecting || joined.current) return;
    joined.current = true;
    goOnline();
  }, [connecting, goOnline, online, working]);

  // أُطفئ التوصيلُ وهو يحمل طلباً: سلّمه، فيعود إلى الركّاب وحدَه — ولا يعلق في وضعٍ لا مفتاحَ له
  const stranded = state !== null && state.in_mode && !state.available && state.orders.length === 0;
  useEffect(() => {
    if (stranded) void send(api.leave);
  }, [send, stranded]);

  const value = useMemo<Man>(
    () => ({
      state,
      mode,
      shown: state ? state.available || state.in_mode : before !== null,
      moving,
      cut,
      switchTo,
      act: send,
      refresh,
      ended,
      dismissEnded: () => setEnded(null),
      offerEnds,
      page,
      open,
    }),
    [before, cut, ended, mode, moving, offerEnds, page, refresh, send, state, switchTo],
  );
  return (
    <Context.Provider value={value}>
      <CallsProvider door={api.calls} sayError={sayError} watch={(state?.orders.length ?? 0) > 0 ? RINGS_EVERY : null}>
        {children}
      </CallsProvider>
    </Context.Provider>
  );
}

/** ما بيده يعمل عليه الآن — والبلاغُ عند المشرف ليس عملاً ينتظره */
export function jobsOf(state: DeliveryState | null): CaptainOrder[] {
  return (state?.orders ?? []).filter((order) => order.status !== 'pending_review');
}
