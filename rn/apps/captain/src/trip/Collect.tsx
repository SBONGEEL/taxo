// **إنهاءُ الرحلة والتحصيل** — بلغة ج (رأسٌ برتقاليّ، بطاقةُ حبرٍ للمبلغ، قدمٌ بزرّ) لأنّ لوحة ج لا ترسم هذه الشاشة.
// **المنطقُ كلُّه من التطبيق الحاليّ حرفاً** (`screens/Collect.tsx → useCollectScreen` و`collectView`، و`screens/t2/CollectT2.tsx`،
// و`screens/RateRider.tsx → useRateRider`):
//
// **أخطرُ شاشةٍ في التطبيق، والخطرُ فيها التباسٌ واحد**: بين «هذا ما تقبضه بيدك الآن» و«هذا ما دخل محفظتك». فتقول الشاشةُ أين المالُ
// صراحةً في كلِّ حال، ولا تكتفي برقمٍ كبير. **ولا مبلغَ يُحسب هنا**: الأجرةُ والدفعاتُ كما وصلت من الخادم
// (`GET /rides/{id}/payments`، تُعاد كلَّ خمس ثوانٍ حتى يختار الراكبُ قناته).
//
// «تم الاستلام» يؤكّد الدفعةَ التي بيده (`POST /payments/{id}/confirm`) ثمّ يرسل التقييمَ إن اختير (`POST /rides/{id}/ratings`) —
// الطلبان نفسُهما بترتيبهما. و«لم أستلم المبلغ» بلاغٌ للدعم (`POST /support/tickets`) **لا يغيّر مالاً بذاته**.
//
// **لم يُبنَ بعدُ**: «فاتورةُ الرحلة المفصّلة» (`TripInvoiceButton`)، واحتفالُ الإنهاء (`Celebrate`).

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { elevation, fonts, radius, roundEstimate, space, useHoldUpdate } from '@taxo/core';
import { Button, Celebrate, InkSurface, LineIcon, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { InvoiceButton } from './InvoiceButton';

import { confirmPayment, getRidePayments, listWalletTransactions, openTicket, rateRide } from '@/api/endpoints';
import { refreshAfterConfirm } from '@/lib/attention';
import type { Payment, PaymentMethod, Ride, RidePayments, WalletTransaction } from '@/api/types';
import { tr } from '@/lib/i18n';
import { METHOD_LABEL, roundingLine, trimDistance } from '@/lib/rideFormat';
import { play } from '@/lib/sound';
import { DISPLAY_LOCALE, currencyLabel, digits, displayDecimals, formatAmount } from '@/lib/utils';

/** ما لا يمرّ بالمنصّة فيبقى في يد الكابتن (`DIRECTLY_COLLECTED_METHODS`) — وانتظارُ تأكيده حالُه `pending` والقناةُ هي ما يفرّقه */
const IN_HAND: ReadonlySet<PaymentMethod> = new Set(['cash', 'cliq']);

/** **أين المالُ الآن** — `collectView` من `screens/Collect.tsx` حرفاً: ما بيده ينتظر تأكيدَه، وما قُيّد له، وما قبضه وأكّده.
 *  **ولا حسابَ فيه**: كلُّ رقمٍ مبلغُ دفعةٍ أو أجرةٌ من الخادم كما وصل. */
function collectView(state: RidePayments, ride: Ride) {
  const pending: Payment | undefined = state.payments.find((payment) => payment.status === 'pending' && IN_HAND.has(payment.method));
  const credited = state.payments.filter((payment) => payment.status === 'confirmed' && !IN_HAND.has(payment.method));
  const kept = state.payments.filter((payment) => payment.status === 'confirmed' && IN_HAND.has(payment.method));
  const commission = Number(ride.commission_percent_at_ride);
  const mixed = credited.length > 0 && (pending !== undefined || kept.length > 0);
  // الرقمُ الكبير وما يصفه — لا رقمَ بلا وصف
  const headline = pending
    ? { caption: tr('تقبض الآن من الراكب'), amount: pending.amount, hand: true }
    : kept.length > 0
      ? { caption: tr('قبضتَه نقداً'), amount: kept[0].amount, hand: true }
      : credited.length > 0
        ? { caption: tr('أُضيف إلى محفظتك'), amount: credited[0].amount, hand: false }
        : { caption: tr('الأجرة النهائية'), amount: state.final_fare ?? ride.current_fare, hand: false };
  return { pending, credited, kept, commission, mixed, headline };
}

export function Collect({ ride, onDone }: { ride: Ride; onDone: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  // **التحصيلُ لا يقطعه تحديثٌ إجباريّ**
  useHoldUpdate();
  const cur = currencyLabel(ride.currency);

  // ——— الدفعاتُ: تُقرأ وتُعاد كلَّ خمس ثوانٍ — الراكبُ قد يختار قناته بعد أن فُتحت الشاشة، ولا حدثَ لذلك على المقبس
  const [state, setState] = useState<RidePayments | null>(null);
  const [failed, setError] = useState<string | null>(null);
  // خطأُ القراءة وحدَه يزول بقراءةٍ تنجح — كانت «اتصالك ضعيف» تبقى بعد عودة الشبكة وتأكيد المال (٢٨/١٢)
  const [readError, setReadError] = useState<string | null>(null);
  const error = failed ?? readError;
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setState(await getRidePayments(ride.id));
      setReadError(null);
    } catch (caught) {
      setReadError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الدفعة'));
    }
  }, [ride.id]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 5_000);
    return () => clearInterval(timer);
  }, [load]);

  // ——— **رسمُ الحجز المضمون** (الجودة ٢٩/١٢، 43): يُقيَّد في محفظته لحظةَ الإنهاء، والشاشةُ كانت تسكت عنه. يُقرأ القيدُ نفسُه من الدفتر —
  // فلا يُقال وصل إلا وقد وصل (رحلةٌ تأخّر عنها يُردّ رسمُها للراكب)
  const [guarantee, setGuarantee] = useState<WalletTransaction | null>(null);
  useEffect(() => {
    if (ride.scheduled_for == null) return undefined;
    let alive = true;
    void listWalletTransactions(10)
      .then((rows) => {
        if (alive) setGuarantee(rows.find((row) => row.type === 'guarantee_fee' && row.ride_id === ride.id) ?? null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [ride.id, ride.scheduled_for]);

  // ——— التقييمُ اختياريّ: رحلةٌ بلا تقييمٍ رحلةٌ مكتملة؛ ونجمةٌ تُضغط ثانيةً تُلغى
  const [stars, setStars] = useState(0);
  // دفعةٌ أُكّدت لا تُؤكَّد ثانيةً إن سقط التقييمُ بعدها — فالضغطةُ التاليةُ ترسل التقييمَ وحدَه
  const [confirmedId, setConfirmedId] = useState<string | null>(null);
  // بلاغُ «لم أستلم المبلغ» — مغلقٌ ثمّ مفتوحٌ بملاحظةٍ اختياريّة ثمّ مُرسَل
  const [report, setReport] = useState<'closed' | 'open' | 'sent'>('closed');
  const [reportNote, setReportNote] = useState('');

  if (!state) {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-collect">
        <OrangeHeader testID="collect-header">
          <View style={styles.head}>
            <Txt v="title" color={ui.c.onHeader}>
              {tr('اكتملت الرحلة')}
            </Txt>
          </View>
        </OrangeHeader>
        <View style={styles.content}>
          {error ? (
            <Txt color={ui.c.danger} testID="collect-error">
              {error}
            </Txt>
          ) : (
            <Skeleton height={150} />
          )}
        </View>
      </View>
    );
  }

  const { pending, credited, kept, commission, mixed, headline } = collectView(state, ride);
  // قبل النهائيّة عدّادُ الخادم مقرَّباً (`current_fare`) — لا المقدَّرةُ الدقيقة
  const final = state.final_fare ?? ride.current_fare;
  const rounding = roundingLine(ride);
  const rest = pending ?? kept[0];
  const toConfirm = pending !== undefined && pending.id !== confirmedId ? pending : null;

  async function sendRating() {
    setBusy(true);
    try {
      await rateRide(ride.id, stars);
      onDone();
    } catch (caught) {
      // «سبق أن قيّمت» ليست عطلاً يحبس الكابتن على الشاشة
      if (caught instanceof ApiError && caught.code === 'already_rated') {
        onDone();
        return;
      }
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسال التقييم'));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setError(null);
    if (toConfirm) {
      setBusy(true);
      try {
        await confirmPayment(toConfirm.id);
        // تأكيدٌ من بابٍ غير صفحة «ما ينتظر» — فيُسأل الخادمُ ما بقي، ولا يبقى سطرُ الرئيسيّة يقول ما لم يعد قائماً
        refreshAfterConfirm();
        // نغمةُ التحصيل عند وقوعه لا عند فتح الشاشة
        play('collected');
        setConfirmedId(toConfirm.id);
      } catch (caught) {
        setError(caught instanceof ApiError ? caught.message : tr('تعذّر تأكيد الدفعة'));
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    if (stars > 0) await sendRating();
    else onDone();
  }

  async function sendReport() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      const lines = [
        tr('لم أستلم المبلغ'),
        tr('المبلغ: {0} {1} · {2}', { 0: formatAmount(pending.amount, pending.currency), 1: cur, 2: METHOD_LABEL[pending.method] }),
        reportNote.trim(),
      ].filter(Boolean);
      await openTicket({ app: 'driver', kind: 'support', body: lines.join(' · '), ride_id: ride.id }, null);
      setReport('sent');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسال البلاغ'));
    } finally {
      setBusy(false);
    }
  }

  // «سيتي مول · 10:26 ص · 6.8 كم» — الوجهةُ بأوّل مقطعٍ منها، ووقتُ الإنهاء، والمسافةُ الفعليّة حين تُقاس
  const place = (ride.dropoff_address ?? tr('الوجهة')).split('،')[0];
  const time = ride.completed_at ? digits(new Date(ride.completed_at).toLocaleTimeString(DISPLAY_LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })) : null;
  const sub = [place, time, ride.actual_distance_km ? tr('{0} كم', { 0: trimDistance(ride.actual_distance_km) }) : null].filter(Boolean).join(' · ');

  // العنوانُ بالبرتقاليّ حين يكون المالُ بيده — «حصّل» على مالٍ لا يُحصَّل تُقرأ أمراً بقبض ما قُبض
  const inHand = pending !== undefined || headline.hand;
  const commute = ride.commute;
  const caption = commute
    ? tr('مدفوعة من اشتراك الراكب — لا تستلم شيئاً')
    : pending
      ? ride.payer === 'recipient_cash'
        ? tr('استلم من المستلم')
        : tr('حصّل من الراكب {0}', { 0: METHOD_LABEL[pending.method] })
      : headline.caption;
  const creditedFirst = credited[0];
  const split =
    mixed && creditedFirst && rest
      ? creditedFirst.method === 'wallet'
        ? tr('دفع الراكب {0} {1} من محفظته، وقُيّدت في محفظتك. والباقي {2}.', { 0: formatAmount(creditedFirst.amount, creditedFirst.currency), 1: cur, 2: METHOD_LABEL[rest.method] })
        : tr('دُفع {0} {1} ({2}) وقُيّد في محفظتك. والباقي {3}.', {
            0: formatAmount(creditedFirst.amount, creditedFirst.currency),
            1: cur,
            2: METHOD_LABEL[creditedFirst.method],
            3: METHOD_LABEL[rest.method],
          })
      : null;

  // رحلةٌ لغيره يدفعها صاحبُ الطلب من تطبيقه — لا مالَ يُقبض هنا أبداً
  const byRequester = ride.for_other && ride.payer === 'requester' && !pending && !headline.hand && credited.length === 0;

  // سطرُ «أين المال» بنصّه من الشاشة الحاليّة
  const note =
    (commute
      ? credited.length > 0
        ? tr('سعرُها المجمَّد دُفع من اشتراك الراكب وقُيّد في محفظتك — لا نقدَ ولا قناة.')
        : tr('سعرُها المجمَّد يُدفع من اشتراك الراكب ويُقيَّد في محفظتك — ستظهر الدفعةُ هنا وفي سجل رحلاتك.')
      : byRequester
        ? tr('يدفعها صاحبُ الطلب من تطبيقه — لا تستلم شيئاً.')
        : pending
          ? tr('هذا المبلغ يبقى معك ولا يمر بمحفظتك. وتأكيدك هو ما يُثبّته — إن لم يصلك فافتح نزاعاً من تفاصيل الرحلة.')
          : headline.hand
            ? tr('هذا المبلغ بقي معك ولم يمر بمحفظتك.')
            : credited.length > 0
              ? tr('المال وصل قبل إنهائك الرحلة — قيدُ أرباحك في المحفظة تلقائي.')
              : tr('لم يختر الراكب طريقة الدفع بعد — ستظهر الدفعة هنا وفي سجل رحلاتك.')) + (commission > 0 ? tr(' والعمولة تُخصم من رصيد محفظتك، لا من هذا المبلغ.') : '');

  const rows: { key: string; label: string; value: string; tone?: 'strong' | 'ok' }[] = [];
  // المقدَّرُ حين يخالف النهائيَّ وحدَه — والمساويه سطرٌ يكرّر رقماً
  if (ride.estimated_fare !== final) rows.push({ key: 'estimated', label: tr('السعر المقدّر'), value: formatAmount(roundEstimate(ride.estimated_fare, displayDecimals(ride.currency)), ride.currency) });
  if (rounding !== null) rows.push({ key: 'rounding', label: tr('تقريب'), value: rounding });
  rows.push({ key: 'final', label: tr('الأجرة النهائية'), value: formatAmount(final, ride.currency) });
  if (mixed) {
    for (const payment of credited) {
      rows.push({ key: payment.id, label: payment.method === 'wallet' ? tr('من محفظة الراكب') : METHOD_LABEL[payment.method], value: `−${formatAmount(payment.amount, payment.currency)}` });
    }
    if (rest) rows.push({ key: 'rest', label: tr('المتبقي {0}', { 0: METHOD_LABEL[rest.method] }), value: formatAmount(rest.amount, rest.currency), tone: 'strong' });
  } else if (creditedFirst) {
    rows.push({ key: 'credited', label: tr('قُيّد في محفظتك'), value: formatAmount(creditedFirst.amount, creditedFirst.currency), tone: 'ok' });
  }
  if (guarantee) rows.push({ key: 'guarantee', label: ui.pick('رسم الضمان — وصل محفظتك', 'Frais de garantie — dans votre portefeuille'), value: formatAmount(guarantee.amount, ride.currency), tone: 'ok' });

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-collect">
      <OrangeHeader testID="collect-header">
        <View style={styles.head}>
          <View style={[styles.check, { backgroundColor: ui.c.headerInk }]}>
            <LineIcon name="check" size={22} color={ui.women ? '#F28CC4' : '#FF7A45'} />
          </View>
          <View style={styles.grow}>
            <Txt v="title" color={ui.c.onHeader} numberOfLines={1} testID="collect-title">
              {tr('اكتملت الرحلة')}
            </Txt>
            <Txt color={ui.c.onHeader} numberOfLines={1} style={styles.headSub}>
              {sub}
            </Txt>
          </View>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={[styles.due, { elevation: elevation.raised, borderColor: ui.c.inkBorder }]} testID="collect-due">
          <InkSurface id="taxo-collect" />
          <Txt color={inHand ? (ui.women ? '#F28CC4' : '#FF8A5C') : 'rgba(255,255,255,0.75)'} style={styles.caption} testID="collect-caption">
            {caption}
          </Txt>
          <View style={styles.amountRow}>
            <Txt color="#FFFFFF" style={styles.amount} testID="collect-amount">
              {formatAmount(headline.amount, ride.currency)}
            </Txt>
            <Txt color="rgba(255,255,255,0.8)" style={styles.amountCur}>
              {cur}
            </Txt>
          </View>
          {split ? (
            <Txt color="rgba(255,255,255,0.78)" style={styles.split}>
              {split}
            </Txt>
          ) : null}
          <View style={styles.line} />
          <View style={styles.rows}>
            {rows.map((row) => (
              <View key={row.key} style={styles.row}>
                <Txt color="rgba(255,255,255,0.7)" style={styles.rowLabel}>
                  {row.label}
                </Txt>
                <Txt color={row.tone === 'ok' ? '#2BD07F' : '#FFFFFF'} style={row.tone === 'strong' ? styles.rowStrong : styles.rowValue}>
                  {row.value}
                </Txt>
              </View>
            ))}
            {/* «عمولة أقل بكثير من السوق» — بلا نسبةٍ ولا رقم */}
            <View style={styles.row}>
              <Txt color="rgba(255,255,255,0.7)" style={styles.rowLabel}>
                {tr('عمولة')}
              </Txt>
              <View style={styles.pill}>
                <Txt color="#FFFFFF" style={styles.pillText}>
                  {tr('أقل بكثير من السوق')}
                </Txt>
              </View>
            </View>
          </View>
        </View>

        <View style={[styles.note, { backgroundColor: byRequester ? ui.c.warningSoft : ui.c.sunken }]} testID="collect-note">
          <LineIcon name="note" size={18} color={byRequester ? ui.c.warning : ui.c.muted} />
          <Txt color={ui.c.text} style={styles.noteText}>
            {note}
          </Txt>
        </View>

        <InvoiceButton rideId={ride.id} />

        {/* التقييمُ اختياريّ — ونجمةٌ تُضغط ثانيةً تُلغى */}
        <View style={[styles.rate, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="collect-rate">
          <Txt style={styles.rateTitle}>{tr('قيّم الراكب')}</Txt>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((value) => (
              <Press
                key={value}
                testID={`collect-star-${value}`}
                selected={value <= stars}
                onPress={() => setStars(value === stars ? 0 : value)}
                label={tr('{0} نجوم', { 0: value })}
                style={styles.star}
              >
                <LineIcon name="star" size={30} color={value <= stars ? ui.c.accent : ui.c.line} filled={value <= stars} />
              </Press>
            ))}
          </View>
        </View>

        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} testID="collect-error" accessibilityRole="alert">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt color={ui.c.text} style={styles.noteText}>
              {error}
            </Txt>
          </View>
        ) : null}

        {/* «لم أستلم المبلغ» — بلاغٌ للدعم لا يغيّر مالاً، والتأكيدُ يبقى متاحاً إن وصل المالُ بعده */}
        {toConfirm ? (
          report === 'sent' ? (
            <View style={[styles.note, { backgroundColor: ui.c.sunken }]} testID="collect-report-sent">
              <LineIcon name="help" size={18} color={ui.c.muted} />
              <Txt color={ui.c.text} style={styles.noteText}>
                {tr('أرسلنا بلاغك لفريق TAXO وسيتواصل معك. وإن وصلك المبلغ بعدُ فاضغط «تم الاستلام».')}
              </Txt>
            </View>
          ) : report === 'open' ? (
            <View style={styles.report}>
              <TextInput
                testID="collect-report-note"
                value={reportNote}
                onChangeText={setReportNote}
                maxLength={500}
                multiline
                placeholder={tr('ملاحظة للدعم (اختياري)')}
                placeholderTextColor={ui.c.muted}
                style={[styles.input, { color: ui.c.text, backgroundColor: ui.c.sunken, borderColor: ui.c.line, textAlign: ui.direction === 'rtl' ? 'right' : 'left' }]}
              />
              <Button testID="collect-report-send" label={tr('أرسل البلاغ للدعم')} kind="soft" size="md" busy={busy} onPress={sendReport} />
            </View>
          ) : (
            <Press testID="collect-report" disabled={busy} onPress={() => setReport('open')} label={tr('لم أستلم المبلغ')} style={styles.link}>
              <Txt color={ui.c.muted} style={styles.linkText}>
                {tr('لم أستلم المبلغ')}
              </Txt>
            </Press>
          )
        ) : null}
      </ScrollView>

      <View style={[styles.foot, { paddingBottom: insets.bottom + space.xl, backgroundColor: ui.c.ground }]}>
        <Button testID="collect-done" label={toConfirm ? tr('تم الاستلام') : stars > 0 ? tr('إرسال التقييم') : tr('إنهاء')} kind="primary" busy={busy} onPress={finish} />
      </View>
      <Celebrate testID="collect-celebrate" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  check: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  headSub: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  due: { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', padding: 16 },
  caption: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
  amount: { fontFamily: fonts.num, fontSize: 38, lineHeight: 50 },
  amountCur: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  split: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 19, marginTop: 4 },
  line: { height: 1, backgroundColor: 'rgba(255,255,255,0.18)', marginVertical: 12 },
  rows: { gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  rowLabel: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18, flexShrink: 1 },
  rowValue: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  rowStrong: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  pill: { height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 16 },
  note: { borderRadius: radius.field, paddingVertical: space.lg, paddingHorizontal: space.xl, flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  noteText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 20 },
  rate: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xxl, gap: space.md, alignItems: 'center' },
  rateTitle: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 21 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  star: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center' },
  report: { gap: space.md },
  input: { minHeight: 64, borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.xl, paddingVertical: space.lg, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, textAlignVertical: 'top' },
  link: { height: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 19 },
  foot: { paddingHorizontal: space.page, paddingTop: space.lg },
});
