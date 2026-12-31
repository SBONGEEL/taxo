// **«رحلاتي المجدولة»** (`/account/bookings`) بمنطق `screens/Bookings.tsx` ونصوصِها حرفاً: بطاقةٌ لكلِّ حجزٍ بموعده وحاله ومساره وفئته وتقديره.
//
// - **جملةُ الحال من حقيقتين**: حالِ الحجز ثمّ حالِ رحلته — لا عمودَ يكرّر ما تقوله الرحلة.
// - **الإلغاءُ من هنا لحجزٍ منتظرٍ وحدَه**: بعد التسليم صارت له رحلةٌ تُلغى من شاشتها وبرسمها — فيُعرض «تفاصيل الرحلة» بدل الإلغاء.
// - **الحجزُ المضمون**: شارةُ «مضمون»، واسمُ كابتنه حين قبله أحد، وأين رسمُه بالمبلغ المجمَّد (محفوظ · دُفع للكابتن · رُدّ إلى محفظتك) — والحالُ من
//   الخلفيّة لا من حسابٍ هنا.
// - **وحجزٌ نسائيٌّ حلّ وقتُه والخدمةُ متوقّفة** (`awaiting_choice`): لم يُطلب، وبطاقتُه تعرض الاختيارَ («اطلبيها بأي كابتن» · «ألغي الحجز» بلا رسم)؛
//   وجوابُ الخلفيّة يُستبدل في مكانه (`lib/bookings.useBookingChoice` المنقولة حرفاً).
//
// **والأجرةُ تقديرٌ لا أجرة** — تُحسب عند التنفيذ. والطلبان هما هما: `GET /me/bookings` و`DELETE /me/bookings/:id`.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, LineIcon, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { cancelBooking, listBookings } from '@/api/endpoints';
import type { Booking } from '@/api/types';
import { requestingSoon, useBookingChoice } from '@/lib/bookings';
import { tr } from '@/lib/i18n';
import { VEHICLE_LABEL } from '@/lib/labels';
import { DISPLAY_LOCALE, digits, formatMoney } from '@/lib/utils';

import { Blank } from './Blank';
import { useCancelFees } from '../cancel-fee';
import { captainsBusy } from '../owner-texts';

type Tone = 'plain' | 'warn' | 'live' | 'danger' | 'ok' | 'women';

/** أوّلُ حقيقةٍ تحكم: الحجزُ ثمّ رحلتُه — لا سردٌ للاثنين. */
function stateOf(booking: Booking): { text: string; tone: Tone } {
  if (booking.status === 'cancelled') return { text: tr('أُلغي'), tone: 'plain' };
  if (booking.status === 'missed') {
    // للحجز النسائيّ طريقٌ ثانٍ إلى `missed` (خدمةٌ متوقّفةٌ بلا اختيار) — فلا علّةَ لما طلب كابتنة، والعلّةُ لما طلب «أي كابتن» وحدَه
    return booking.gender_preference === 'any' ? { text: tr('لم يُنفَّذ — كنتَ في رحلةٍ حينها'), tone: 'warn' } : { text: tr('لم يُنفَّذ'), tone: 'warn' };
  }
  if (booking.awaiting_choice) return { text: tr('تنتظر اختيارك'), tone: 'women' };
  if (booking.status === 'pending') {
    // حلّ وقتُه وتطلبه الدورةُ في دقيقتها — «بانتظار موعده» عن موعدٍ حلّ تقول ما ليس كذلك
    return { text: requestingSoon(booking) ? tr('نطلبها لك خلال دقيقة') : tr('بانتظار موعده'), tone: 'live' };
  }
  // سُلّم للتوزيع: الرحلةُ تقول الباقي
  switch (booking.ride_status) {
    case 'no_driver_found':
      return { text: captainsBusy.title(), tone: 'warn' };
    case 'completed':
      return { text: tr('اكتملت'), tone: 'ok' };
    case 'cancelled_by_rider':
    case 'cancelled_by_driver':
      return { text: tr('أُلغيت الرحلة'), tone: 'plain' };
    case null:
    case undefined:
      return { text: tr('طُلبت الرحلة'), tone: 'ok' };
    default:
      return { text: tr('رحلتك جارية'), tone: 'ok' };
  }
}

const ENDED: ReadonlySet<string> = new Set(['completed', 'cancelled_by_rider', 'cancelled_by_driver', 'no_driver_found']);

/** **أين رسمُ الضمان** — نصُّ كلِّ حال */
const GUARANTEE_FEE: Record<NonNullable<Booking['guarantee_state']>, string> = {
  held: tr('محفوظ'),
  paid: tr('دُفع للكابتن'),
  refunded: tr('رُدّ إلى محفظتك'),
};

/** سطرُ الكابتن: اسمُه حين قبله أحد، و«نبحث…» ما دام الحجزُ ينتظر — ولا «نبحث» عن حجزٍ ينتظر اختيارَها أو رُدّ رسمُه. */
function captainLine(booking: Booking): string | null {
  if (booking.awaiting_choice || booking.guarantee_state === 'refunded') return null;
  if (booking.captain_name) return tr('كابتنُك: {0}', { 0: booking.captain_name });
  return booking.status === 'pending' ? tr('نبحث عن كابتنٍ يضمن حجزك') : null;
}

/** ما طال عن هذا لا يقف بجانب التاريخ */
const LONG_STATE = 14;

function StateChip({ id, text, bg, ink }: { id: string; text: string; bg: string; ink: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Txt v="caption" color={ink} style={styles.strong} testID={`booking-${id}-state`}>
        {text}
      </Txt>
    </View>
  );
}

function when(iso: string): string {
  const date = new Date(iso);
  return digits(date.toLocaleString(DISPLAY_LOCALE, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
}

export function Bookings({ onBack, onOpenRide, onAgain }: { onBack: () => void; onOpenRide: (rideId: string) => void; /** «اطلب من جديد» لموعدٍ لم يجد كابتناً — التذكرةُ بنقطتيه */ onAgain: (booking: Booking) => void }) {
  const ui = useUi();
  const fees = useCancelFees();
  const [rows, setRows] = useState<Booking[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    // **القادمُ أوّلاً** (كان تحت القديم الملغى): ما ينتظر أو يجري بأقربها موعداً، ثمّ ما مضى بأحدثه
    const at = (row: Booking) => Date.parse(row.scheduled_at);
    const open = (row: Booking) => row.status === 'pending' || (row.ride_id !== null && !ENDED.has(row.ride_status ?? ''));
    setRows([...(await listBookings())].sort((a, b) => (open(a) !== open(b) ? (open(a) ? -1 : 1) : open(a) ? at(a) - at(b) : at(b) - at(a))));
  }, []);

  // **حجزٌ حلّ موعدُه والصفحةُ مفتوحة** — تُقرأ حالُه وحدَها ما دام فيها ما ينتظر (كانت تبقى «بانتظار موعده» والرحلةُ بدأت، ٢٩/١٢)
  const waiting = (rows ?? []).some((row) => row.status === 'pending' || (row.ride_id !== null && !ENDED.has(row.ride_status ?? '')));
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setInterval(() => void load().catch(() => undefined), 15_000);
    return () => clearInterval(timer);
  }, [waiting, load]);

  useEffect(() => {
    load().catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الحجوزات')));
  }, [load]);

  async function drop(bookingId: string) {
    setBusy(bookingId);
    setError(null);
    try {
      await cancelBooking(bookingId);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الإلغاء'));
    } finally {
      setBusy(null);
    }
  }

  // فعلا الحجز الذي ينتظر اختيارَها — جوابُ الخلفيّة يُستبدل في مكانه، وسببُ التعثّر تحت بطاقته
  const replace = useCallback((next: Booking) => setRows((current) => (current ?? []).map((row) => (row.id === next.id ? next : row))), []);
  const choice = useBookingChoice(replace);

  const chipOf = (tone: Tone): { bg: string; ink: string } =>
    tone === 'ok'
      ? { bg: ui.c.successSoft, ink: ui.c.success }
      : tone === 'warn'
        ? { bg: ui.c.warningSoft, ink: ui.c.warning }
        : tone === 'danger'
          ? { bg: ui.c.dangerSoft, ink: ui.c.danger }
          : tone === 'live'
            ? { bg: ui.c.ink, ink: ui.c.onInk }
            : { bg: ui.c.sunken, ink: ui.c.muted };

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-bookings">
      <OrangeHeader testID="bookings-header">
        <View style={styles.head}>
          <IconButton testID="bookings-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="bookings-title">
            {tr('رحلاتي المجدولة')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="bookings-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}
        {rows === null && !error ? (
          <View style={styles.stack} testID="bookings-loading">
            <Skeleton height={168} round={radius.card} />
            <Skeleton height={168} round={radius.card} />
          </View>
        ) : null}
        {rows?.length === 0 ? <Blank testID="bookings-none" icon="calendar" title={tr('لا حجوزَ بعد')} hint={tr('حدّد موعداً من شاشة تأكيد الرحلة.')} /> : null}

        {(rows ?? []).map((booking) => {
          const state = stateOf(booking);
          const chip = chipOf(state.tone);
          const awaiting = booking.awaiting_choice;
          // وما ينتظر اختيارَها لا يُلغى من الرابط — فعلاه في كتلته تحت البطاقة
          const pending = booking.status === 'pending' && !awaiting;
          // «نسائية» مكانَ الفئة — وصفٌ للطلب لا لصاحبته
          const kind = booking.gender_preference === 'female' ? tr('نسائية') : VEHICLE_LABEL[booking.vehicle_category];
          const captain = captainLine(booking);
          const fee = booking.guarantee_state ? GUARANTEE_FEE[booking.guarantee_state] : null;
          const rideId = booking.ride_id;
          return (
            <View key={booking.id} style={[styles.card, { backgroundColor: ui.c.surface, borderColor: pending ? ui.c.accent : ui.c.line }]} testID={`booking-${booking.id}`}>
              <View style={styles.top}>
                <LineIcon name="calendar" size={18} color={ui.c.text} />
                <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]} testID={`booking-${booking.id}-when`}>
                  {when(booking.scheduled_at)}
                </Txt>
                {state.text.length <= LONG_STATE ? <StateChip id={booking.id} text={state.text} bg={chip.bg} ink={chip.ink} /> : null}
              </View>
              {/* كلمةُ حالٍ طويلةٌ تنزل سطراً وحدَها — بجانب التاريخ كانت تكسره ثلاثةَ أسطر */}
              {state.text.length > LONG_STATE ? <StateChip id={booking.id} text={state.text} bg={chip.bg} ink={chip.ink} /> : null}

              <View style={styles.route}>
                <View style={styles.stop}>
                  <View style={[styles.dot, { borderColor: ui.c.muted }]} />
                  <Txt v="label" color={ui.c.muted} style={styles.grow} numberOfLines={1}>
                    {booking.pickup_address ?? tr('نقطة على الخريطة')}
                  </Txt>
                </View>
                <View style={styles.stop}>
                  <View style={[styles.dot, { borderColor: ui.c.accent, backgroundColor: ui.c.accent }]} />
                  <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]} numberOfLines={1}>
                    {booking.dropoff_address ?? tr('نقطة على الخريطة')}
                  </Txt>
                </View>
              </View>

              {/* حجزٌ مضمونٌ يُرى ضمانُه ولو أُطفئت الخدمةُ بعده — رسمُه محفوظٌ في محفظة صاحبه، فحالُ مالِه تُقال */}
              {booking.guaranteed ? (
                <View style={[styles.guarantee, { backgroundColor: ui.c.sunken }]} testID={`booking-${booking.id}-guarantee`}>
                  <View style={styles.top}>
                    <LineIcon name="lock" size={16} color={ui.c.text} />
                    <Txt v="caption" color={ui.c.text} style={styles.strong}>
                      {tr('مضمون')}
                    </Txt>
                    {captain ? (
                      <Txt v="caption" color={booking.captain_name ? ui.c.text : ui.c.muted} style={styles.grow}>
                        {captain}
                      </Txt>
                    ) : null}
                  </View>
                  {fee ? (
                    <Txt v="caption" color={booking.guarantee_state === 'refunded' ? ui.c.success : ui.c.muted}>
                      {`${tr('رسمُ الضمان')} ${booking.guarantee_fee ? `${formatMoney(booking.guarantee_fee, booking.currency)} ` : ''}${fee}`}
                    </Txt>
                  ) : null}
                </View>
              ) : null}

              {/* **العرضُ محجوزٌ لهذا الموعد** — وما يبقى عليه من التقدير */}
              {booking.first_ride ? (
                <View style={[styles.guarantee, { backgroundColor: ui.c.brandSoft }]} testID={`booking-${booking.id}-first-ride`}>
                  <Txt v="caption" color={ui.c.text} style={styles.strong}>
                    {`${tr('رحلة مجانية علينا')} · ${tr('تدفع أنت')} ${formatMoney(booking.first_ride.due_amount, booking.currency)}`}
                  </Txt>
                </View>
              ) : null}

              <View style={styles.foot}>
                {/* تقديرٌ لا أجرة — والسعرُ يُحسب عند التنفيذ */}
                <Txt v="caption" color={ui.c.muted} style={styles.grow}>
                  {`${kind} · ${booking.estimated_fare_at_booking ? tr('تقديراً {0}', { 0: formatMoney(booking.estimated_fare_at_booking, booking.currency) }) : tr('بلا تقدير')}`}
                </Txt>
                {pending ? (
                  <Press testID={`booking-${booking.id}-cancel`} label={tr('ألغِ الحجز')} disabled={busy === booking.id} onPress={() => void drop(booking.id)} style={styles.link}>
                    <Txt v="label" color={ui.c.text} style={styles.strong}>
                      {tr('ألغِ الحجز')}
                    </Txt>
                  </Press>
                ) : rideId ? (
                  <Press testID={`booking-${booking.id}-ride`} label={tr('تفاصيل الرحلة')} role="link" onPress={() => onOpenRide(rideId)} style={styles.link}>
                    <Txt v="label" color={ui.c.text} style={styles.strong}>
                      {tr('تفاصيل الرحلة')}
                    </Txt>
                  </Press>
                ) : null}
              </View>

              {booking.ride_status === 'no_driver_found' ? (
                <View style={[styles.guarantee, { backgroundColor: ui.c.sunken }]} testID={`booking-${booking.id}-busy`}>
                  <Txt v="label" color={ui.c.text}>
                    {captainsBusy.body()}
                  </Txt>
                  <Button testID={`booking-${booking.id}-again`} kind="primary" size="md" label={captainsBusy.again()} onPress={() => onAgain(booking)} />
                </View>
              ) : null}

              {awaiting ? (
                <View style={[styles.guarantee, { backgroundColor: ui.c.sunken }]} testID={`booking-${booking.id}-choice`}>
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {tr('لم نطلب رحلتك — خدمةُ الكابتنات متوقّفةٌ الآن')}
                  </Txt>
                  <View style={styles.pair}>
                    <View style={styles.grow}>
                      <Button
                        testID={`booking-${booking.id}-any`}
                        kind="ink"
                        size="md"
                        label={tr('اطلبيها بأي كابتن')}
                        disabled={choice.busy === booking.id}
                        onPress={() => choice.anyCaptain(booking)}
                      />
                    </View>
                    <View style={styles.grow}>
                      <Button
                        testID={`booking-${booking.id}-drop`}
                        kind="soft"
                        size="md"
                        label={tr('ألغي الحجز')}
                        disabled={choice.busy === booking.id}
                        onPress={() => choice.cancel(booking)}
                      />
                    </View>
                  </View>
                  {fees ? (
                    <Txt v="caption" color={ui.c.muted}>
                      {tr('الإلغاءُ بلا رسم — لم تُطلب رحلةٌ بعد.')}
                    </Txt>
                  ) : null}
                  {choice.errors[booking.id] ? (
                    <Txt v="caption" color={ui.c.danger} testID={`booking-${booking.id}-choice-error`}>
                      {choice.errors[booking.id]}
                    </Txt>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  stack: { gap: space.xl },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  chip: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  route: { gap: space.md },
  stop: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  guarantee: { borderRadius: radius.field, padding: space.lg, gap: space.md },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pair: { flexDirection: 'row', gap: space.md },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
  strong: { fontFamily: fonts.bold },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
});
