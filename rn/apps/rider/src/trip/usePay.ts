// **منطقُ دفع الرحلة** — مأخوذٌ من شاشة الدفع الحاليّة (`customer-app/src/screens/Payment.tsx`) سطراً بسطر: هناك المنطقُ والرسمُ في
// مكوّنٍ واحدٍ فلا يُنقل نسخاً مطابقة؛ فهذا **المنطقُ وحدَه بالترتيب نفسِه**، والرسمُ في `Pay.tsx`.
//
// القواعدُ كما هي: حالُ الدفع من الخادم وحدَه (`GET /rides/{id}/payments`)؛ مفتاحُ منع التكرار **واحدٌ لكلِّ طريقةٍ ما دامت الشاشةُ
// مفتوحة** (ضغطتان لا تفتحان دفعتَين)؛ ما ينتظر تأكيدَ الكابتن يُسأل عنه كلَّ خمس ثوانٍ؛ ومتى لم يبقَ ما يُدفع تُطوى خاتمةُ الرحلة.
// **ولا رقمَ يُحسب هنا** — كلُّ مبلغٍ جاء من الخادم كما هو.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError } from '@/api/client';
import { changePaymentMethod, getCardOrder, getRide, getRidePayments, payRide } from '@/api/endpoints';
import type { Ride, RidePayments } from '@/api/types';
import { roundingRow } from '@/lib/fareLines';
import { payerScope, usePayerPreference } from '@/lib/for-other';
import { tr } from '@/lib/i18n';
import { paymentStillDue } from '@/lib/outcome';
import type { PayableMethod } from '@/lib/payment';
import { useRide } from '@/lib/ride';
import { play } from '@/lib/sound';
import { formatDistance, formatMoney, newIdempotencyKey } from '@/lib/utils';

import { useAppState } from '../state';

export interface PayRow {
  label: string;
  value: string;
  strong: boolean;
}

/** تفصيلُ ما زاد على الأجرة — كما في الشاشة الحاليّة (`stopBreakdown`) */
function stopBreakdown(ride: Ride | null): PayRow[] {
  if (!ride) return [];
  const rows: PayRow[] = [];
  if (Number(ride.stops_charge) > 0) rows.push({ label: tr('رسم المحطات ({0})', { 0: ride.stops.length }), value: formatMoney(ride.stops_charge, ride.currency), strong: false });
  if (Number(ride.waiting_charge) > 0) rows.push({ label: tr('رسم الانتظار عند المحطات'), value: formatMoney(ride.waiting_charge, ride.currency), strong: false });
  if (Number(ride.pause_charge) > 0) rows.push({ label: tr('رسم الوقفات أثناء الرحلة'), value: formatMoney(ride.pause_charge, ride.currency), strong: false });
  const rounding = roundingRow(ride);
  if (rounding) rows.push({ ...rounding, strong: false });
  return rows;
}

export function usePay(rideId: string) {
  const app = useAppState();
  const country = app.country;
  const { refresh, closeOutcome } = useRide();

  const [ride, setRideRow] = useState<Ride | null>(null);
  const [state, setState] = useState<RidePayments | null>(null);
  const [busy, setBusy] = useState<PayableMethod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [picking, setPicking] = useState(false);
  const keys = useRef(new Map<string, string>());

  const payer = ride ? payerScope(ride) : null;
  const passengerCash = payer === 'passenger_cash';
  const recipientCash = payer === 'recipient_cash';
  const cashByOther = passengerCash || recipientCash;
  const commute = ride?.commute === true;
  const { available: countryChannels, resolved: preferred, choose } = usePayerPreference(country, payer);
  // كليك يذهب إلى اسم الكابتن نفسِه — ومن لا يقبله لا تُعرض قناتُه
  const driverCliq = ride?.driver?.accepts_cliq;
  const available = driverCliq === false ? countryChannels.filter((channel) => channel.method !== 'cliq') : countryChannels;
  const resolved = preferred && available.includes(preferred) ? preferred : (available[0] ?? null);
  const cliqOffer = driverCliq === true ? (available.find((channel) => channel.method === 'cliq') ?? null) : null;

  const load = useCallback(async () => {
    const [row, payments] = await Promise.all([getRide(rideId), getRidePayments(rideId)]);
    setRideRow(row);
    setState(payments);
    return payments;
  }, [rideId]);

  useEffect(() => {
    load()
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة حال الدفع')))
      .finally(() => setLoading(false));
  }, [load]);

  const settlement = state?.settlement ?? 'not_due';
  const awaiting = (state?.payments ?? []).filter((row) => row.status === 'pending');
  const otherDue = cashByOther ? awaiting.find((row) => row.method === 'cash') : undefined;
  const settled = settlement === 'settled';
  const nothingToStart = settlement === 'awaiting' || settlement === 'disputed';

  // ما ينتظر تأكيدَ الكابتن: يُسأل الخادمُ كلَّ خمس ثوانٍ حتى يتأكّد
  const waitingCount = awaiting.length;
  useEffect(() => {
    if (waitingCount === 0) return undefined;
    const timer = setInterval(() => {
      void load().catch(() => undefined);
    }, 5_000);
    return () => clearInterval(timer);
  }, [waitingCount, load]);

  // نغمةُ «دُفع» مرّةً — حين تنتقل الحالُ إلى «مكتمل» والشاشةُ مفتوحة، لا عند فتحها على رحلةٍ مدفوعة
  const wasSettled = useRef<boolean | null>(null);
  useEffect(() => {
    if (state === null) return;
    if (wasSettled.current === false && settled) play('paid');
    wasSettled.current = settled;
  }, [state, settled]);

  const rows = useMemo<PayRow[]>(
    () =>
      [
        state?.final_fare ? { label: tr('الأجرة النهائية'), value: formatMoney(state.final_fare, state.currency), strong: true } : null,
        ride?.actual_distance_km ? { label: tr('المسافة الفعلية'), value: formatDistance(ride.actual_distance_km), strong: false } : null,
        Number(state?.cancellation_debt ?? 0) > 0 ? { label: tr('رسمُ إلغاءٍ سابق'), value: formatMoney(state?.cancellation_debt, state?.currency), strong: false } : null,
        ...stopBreakdown(ride),
      ].filter((row): row is PayRow => row !== null),
    [state, ride],
  );

  // **ما يُسلَّم للكابتن بيده** (كاش وكليك) — دفعتُه المعلَّقةُ إن فُتحت، والطريقةُ التي تقف عليها الشاشةُ الآن:
  // ما اختاره الراكبُ في هذه الشاشة ⇐ وإلا طريقةُ الدفعة المعلَّقة ⇐ وإلا تفضيلُه المحفوظ.
  const hand = awaiting.find((row) => row.method === 'cash' || row.method === 'cliq') ?? null;
  const [picked, setPicked] = useState<PayableMethod | null>(null);
  const current =
    (picked ? available.find((channel) => channel.method === picked) : undefined) ??
    (hand ? available.find((channel) => channel.method === hand.method) : undefined) ??
    resolved;
  /** فُتحت الدفعةُ بطريقتها ولم يبقَ على الراكب فعلٌ في التطبيق: يسلّم أو يحوّل، **والكابتنُ وحدَه يضغط «تم الاستلام»** */
  const handed = hand !== null && current?.method === hand.method;

  /** يفتح دفعةً بطريقتها — والخادمُ يردّ بحال الدفع كلِّه. يعيد رابطَ صفحة البطاقة إن وُجد (تفتحه الشاشة).
   *  **وإن كانت دفعةُ كاشٍ أو كليك معلَّقةً فهو «غيّر طريقة الدفع»**: تُلغى وتُفتح الجديدةُ في معاملةٍ واحدة، وسقوطُ الجديدة يُبقي القديمة. */
  async function pay(method: PayableMethod, extras: { save_card?: boolean; saved_card_id?: string } = {}): Promise<string | null> {
    setBusy(method);
    setError(null);
    try {
      // **دفعةٌ سقطت لا يُعاد مفتاحُها**: عددُ الساقط بهذه الطريقة في المفتاح — وإلا ردّ الخادمُ بالساقطة نفسِها فصار «ادفع بالبطاقة» بلا أثر
      // حين عُرف الرفضُ من قراءة الحال لا من سؤال الأمر (هواوي ٢٧/١٢، 2234)
      const fallen = (state?.payments ?? []).filter((row) => row.method === method && row.status !== 'pending').length;
      const slot = `${method}:${hand?.id ?? 'new'}:${fallen}`;
      const key = keys.current.get(slot) ?? newIdempotencyKey(`pay-${method}-${rideId.slice(0, 8)}`);
      keys.current.set(slot, key);
      const result = hand ? await changePaymentMethod(hand.id, method, key, extras) : await payRide(rideId, method, key, extras);
      setState(result);
      void refresh();
      if (method !== 'card') return null;
      cart.current = result.card_order?.cart_id ?? null;
      setCardPage(result.card_order?.redirect_url ?? null);
      return result.card_order?.redirect_url ?? null;
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر تنفيذ الدفع'));
      return null;
    } finally {
      setBusy(null);
    }
  }

  // **العودةُ من صفحة البطاقة ليست تأكيداً** (كما في `CardReturn` الحاليّ): الخادمُ يسأل الوسيطَ عن الأمر، ثمّ تُقرأ حالُ الدفع منه.
  // والصفحةُ تُفتح في متصفّح الهاتف، فعودةُ التطبيق إلى الظهور هي العودة — وتُعاد حتى يُحسم الأمر.
  const cart = useRef<string | null>(null);
  /** رابطُ صفحة المزوّد للدفعة المفتوحة — من أغلقها بلا دفعٍ يفتحها ثانيةً، لا يبقى أمام «بانتظار التأكيد» بلا باب */
  const [cardPage, setCardPage] = useState<string | null>(null);
  useEffect(() => {
    let again: ReturnType<typeof setTimeout> | undefined;
    let left = 10;
    const ask = () => {
      const id = cart.current;
      if (document.hidden || id === null) return;
      getCardOrder(id)
        .then((order) => {
          // لم يحسمها المزوّدُ بعد — لا تُعدّ مدفوعةً ولا ساقطة، ويُعاد السؤال
          if (order.status === 'created') {
            left -= 1;
            if (left > 0) again = setTimeout(ask, 3_000);
            return undefined;
          }
          cart.current = null;
          // دفعةٌ سقطت لا يُعاد مفتاحُها: المحاولةُ التالية أمرٌ جديد
          if (order.status !== 'paid') {
            for (const slot of [...keys.current.keys()]) if (slot.startsWith('card:')) keys.current.delete(slot);
            setError(`${tr('لم تكتمل العملية')} — ${order.failure_reason ?? tr('يمكنك المحاولة بقناة أخرى.')}`);
          }
          return load();
        })
        .catch(() => undefined);
    };
    const shown = () => {
      clearTimeout(again);
      left = 10;
      ask();
    };
    document.addEventListener('visibilitychange', shown);
    return () => {
      clearTimeout(again);
      document.removeEventListener('visibilitychange', shown);
    };
  }, [load]);

  // **الكاشُ وكليك بلا زرٍّ عند الراكب** (قرارُ المالك ٢٥/١٢، الأمرُ الخامس): الطلبُ نفسُه الذي كان يرسله زرُّ «سأدفع كاشاً» أو
  // «ادفع بكليك» تفتحه الشاشةُ وحدَها — مرّةً لكلِّ طريقة — فيرى الراكبُ ما يسلّمه أو بياناتِ حساب الكابتن، والكابتنُ وحدَه يؤكّد
  // الاستلام. **ولا شيءَ يُفتح للمحفظة والبطاقة**: تلك دفعٌ يفعله الراكبُ بزرِّه. وإن سقط الفتحُ عاد الزرُّ ليُعاد به.
  const tried = useRef(new Set<string>());
  const inHand = current?.method === 'cash' || current?.method === 'cliq';
  const autoTag = inHand && current ? `${hand?.id ?? 'new'}:${current.method}` : null;
  const canOpen = !loading && state !== null && ride !== null && busy === null && !commute && !cashByOther && (settlement === 'due' || (hand !== null && !handed));
  useEffect(() => {
    if (!canOpen || autoTag === null || !current || handed || tried.current.has(autoTag)) return;
    tried.current.add(autoTag);
    void pay(current.method);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canOpen, autoTag, handed]);
  /** الفتحُ التلقائيُّ جرى لهذه الطريقة وسقط — فالزرُّ يعود */
  const autoFailed = autoTag !== null && tried.current.has(autoTag) && !handed && busy === null && error !== null;

  // لم يبقَ ما يُدفع ⇒ تُطوى خاتمةُ الرحلة (فلا تعود نافذتُها عند الرجوع إلى الرئيسيّة)
  const nothingDue = state !== null && !paymentStillDue(state);
  useEffect(() => {
    if (nothingDue && rideId) closeOutcome(rideId);
  }, [nothingDue, rideId, closeOutcome]);

  return {
    ride,
    state,
    busy,
    error,
    loading,
    picking,
    setPicking,
    available,
    resolved,
    choose,
    cliqOffer,
    cashByOther,
    recipientCash,
    commute,
    awaiting,
    cardPage: awaiting.some((row) => row.method === 'card') ? cardPage : null,
    otherDue,
    settlement,
    settled,
    nothingToStart,
    nothingDue,
    rows,
    hand,
    handed,
    current,
    inHand,
    autoFailed,
    pick: setPicked,
    pay,
    reload: load,
  };
}
