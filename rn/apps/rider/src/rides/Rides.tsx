// **رحلاتي** — `/rides` في الجرد (تبويبُ الشريط). اللوحةُ ج لا ترسمها؛ فبُنيت بلغتها (الرأسُ البرتقاليّ، بطاقاتُ السطح) فوق منطق الشاشة
// الحاليّة نفسِه (`screens/t2/RidesT2.tsx`): `GET /rides/me` بصفحاتٍ من عشرين و«عرض المزيد»، والتجميعُ بالشهر، والمرشّحاتُ الأربعة
// («مكتملة» و«ملغاة» تصفّيان في الخادم، و«مجدولة» من بابِ الحجوز)، وكلُّ ما في الصفّ: الوقتُ والحالةُ ومن ألغى و«بلا رسوم»، شارةُ
// النزاع و«لم تُدفع/بانتظار التأكيد»، النقطتان، الفئةُ والكابتنُ والمسافةُ والقناة، والأجرة (ولا أجرةَ على رحلةٍ لم تُخدَم).
//
// **لم يُبنَ بعدُ ويقول ذلك**: «رحلات مجدولة» (تفتحها بطاقةُ الحجز) — زرُّها يفتح لوحَ «لم تُبنَ بعد».

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space, useRetry } from '@taxo/core';
import { Button, Chip, LineIcon, NashmiRefreshing, OrangeHeader, Press, Skeleton, StateView, Txt, useBarClearance, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { listBookings, listMyRides } from '@/api/endpoints';
import type { Booking, RideGroup, RideListItem, RideStatus } from '@/api/types';
import { requestingSoon, useBookingChoice, useGuaranteedBooking } from '@/lib/bookings';
import { tr } from '@/lib/i18n';
import { PAYMENT_METHOD_LABEL, RIDE_STATUS_LABEL, VEHICLE_LABEL } from '@/lib/labels';
import { formatDistance, formatMoney } from '@/lib/utils';
import { aheadParts, byMonth, startOfToday, whenParts } from '@/screens/t2/when';

import { useNashmi } from '../nashmi';
import { useCancelFees } from '../cancel-fee';
import { useAppState } from '../state';

const PAGE = 20;

type Filter = 'all' | RideGroup | 'scheduled';

/** المرشّحاتُ كما رُسمت، بترتيبها */
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: tr('الكل') },
  { key: 'completed', label: tr('مكتملة') },
  { key: 'scheduled', label: tr('مجدولة') },
  { key: 'cancelled', label: tr('ملغاة') },
];

const EMPTY: Record<Filter, { title: string; hint?: string }> = {
  all: { title: tr('لا رحلات بعد'), hint: tr('أول رحلة تبدأ من الشاشة الرئيسية.') },
  completed: { title: tr('لا رحلات مكتملة بعد') },
  scheduled: { title: tr('لا رحلات مجدولة') },
  cancelled: { title: tr('لا رحلات ملغاة') },
};

/** ما ينتظر موعدَه وحدَه — ما نُفِّذ صار رحلةً في القائمة، وما فات أو أُلغي في «رحلات مجدولة» */
const upcoming = (bookings: Booking[]) => bookings.filter((booking) => booking.status === 'pending');

/** الحالاتُ التي تُرسم «ملغاة» — ونصُّ كلٍّ منها يبقى نصَّه (من ألغى) */
const ENDED_UNSERVED: RideStatus[] = ['cancelled_by_rider', 'cancelled_by_driver', 'no_driver_found'];

/** نصُّ شارة الحالة ونبرتُها: «مكتملة» بالأخضر، ونصُّ الإلغاء نصُّ السجلّ بالأحمر — ومعه «بلا رسوم» حين لم يُقدَّر رسم، **ولا رقمَ حين
 *  قُدِّر**: الرسمُ قد يُعفى منه بعد التقدير، فالمبلغُ يُقرأ في التفاصيل لا هنا */
function statusChip(item: RideListItem, fees: boolean): { text: string; tone: 'ok' | 'danger' | 'plain' } {
  const { ride } = item;
  if (ride.status === 'completed') return { text: tr('مكتملة'), tone: 'ok' };
  if (ENDED_UNSERVED.includes(ride.status)) {
    const fee = ride.cancellation_fee;
    const free = fee === null || Number(fee) === 0;
    return { text: fees && free ? tr('{0} · بلا رسوم', { 0: RIDE_STATUS_LABEL[ride.status] }) : RIDE_STATUS_LABEL[ride.status], tone: 'danger' };
  }
  return { text: RIDE_STATUS_LABEL[ride.status], tone: 'plain' };
}

interface Props {
  /** التبويبُ ظاهر — يُقرأ الخادمُ عند كلِّ ظهور */
  active: boolean;
  onOpenRide: (item: RideListItem) => void;
  onHome: () => void;
  /** ما لم يُبنَ بعد — يُقال باسمه */
  /** «رحلات مجدولة» — حيث يُلغى الحجز */
  onBookings: () => void;
}

export function Rides({ active, onOpenRide, onHome, onBookings }: Props) {
  const ui = useUi();
  const clearance = useBarClearance();
  const guarantee = useGuaranteedBooking();
  // علامةُ نشمي في القائمة الفارغة — بمفتاحَي الدولة والفكرة (الأمرُ الخامس ٢٥/١٢، البند ٩)
  const nashmi = useNashmi(useAppState().country);
  const fees = useCancelFees();
  const [filter, setFilter] = useState<Filter>('all');
  const [rides, setRides] = useState<RideListItem[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const latest = useRef(0);
  // السحبُ للتحديث: يعيد قراءةَ الصفحة الأولى بالتصفية القائمة — وعلامةُ نشمي فوق القائمة ما دام جارياً (لمسةُ اللوحة)
  const [refreshing, setRefreshing] = useState(false);
  const replace =useCallback((next: Booking) => setBookings((current) => upcoming(current.map((row) => (row.id === next.id ? next : row)))), []);
  const choice = useBookingChoice(replace);

  const load = useCallback(async (offset: number, which: Filter) => {
    const ticket = ++latest.current;
    try {
      if (which === 'scheduled') {
        const all = await listBookings();
        if (ticket !== latest.current) return;
        setBookings(upcoming(all));
        setRides([]);
        setMore(false);
        return;
      }
      const [page, booked] = await Promise.all([
        listMyRides(PAGE, offset, which === 'all' ? undefined : which),
        which === 'all' && offset === 0 ? listBookings().catch(() => null) : Promise.resolve(null),
      ]);
      if (ticket !== latest.current) return;
      setRides((current) => (offset === 0 ? page : [...current, ...page]));
      if (offset === 0) setBookings(booked ? upcoming(booked) : []);
      setMore(page.length === PAGE);
      setError(null);
    } catch (caught) {
      if (ticket !== latest.current) return;
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة رحلاتك'));
    } finally {
      if (ticket === latest.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  const again = useRetry(active && error !== null && rides.length === 0);
  useEffect(() => {
    if (active) void load(0, filter);
  }, [active, filter, load, again]);

  const refresh = () => {
    setRefreshing(true);
    void load(0, filter).finally(() => setRefreshing(false));
  };

  const choose = (next: Filter) => {
    if (next === filter) return;
    setLoading(true);
    setError(null);
    setRides([]);
    setBookings([]);
    setFilter(next);
  };

  const today = startOfToday();
  const months = byMonth(rides, (item) => item.ride.created_at);
  const empty = rides.length === 0 && bookings.length === 0;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-rides">
      <OrangeHeader testID="rides-header">
        <Txt v="display" color={ui.c.onHeader} numberOfLines={1} testID="rides-title">
          {tr('رحلاتي')}
        </Txt>
      </OrangeHeader>

      <View style={styles.filters} accessibilityRole="tablist" accessibilityLabel={tr('تصفية الرحلات')}>
        {FILTERS.map(({ key, label }) => (
          <Chip key={key} testID={`rides-filter-${key}`} label={label} selected={filter === key} onPress={() => choose(key)} />
        ))}
      </View>

      {loading ? (
        <View style={styles.content} testID="rides-loading">
          <Skeleton height={132} round={radius.card} />
          <Skeleton height={132} round={radius.card} />
          <Skeleton height={132} round={radius.card} />
        </View>
      ) : error && empty ? (
        <View style={[styles.center, { paddingBottom: clearance }]}>
          <StateView kind="error" testID="rides-error" title={error} action={{ label: tr('أعد المحاولة'), onPress: () => { setLoading(true); void load(0, filter); } }} />
        </View>
      ) : empty ? (
        <View style={[styles.center, { paddingBottom: clearance }]}>
          <StateView kind="empty" testID="rides-empty" mark={nashmi.mark} title={EMPTY[filter].title} body={EMPTY[filter].hint} action={{ label: tr('الرئيسية'), onPress: onHome }} />
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={styles.grow}
          contentContainerStyle={[styles.content, { paddingBottom: clearance + space.xl }]}
          showsVerticalScrollIndicator={false}
          // **مع العلامة يُخفى دولابُ النظام**: قِيس على S21 (2163) أنه يقع فوق وجه نشمي في سطر «جارٍ التحديث…» —
          // فالسطرُ نفسُه هو الإشارة؛ ومن لا علامةَ له (ليبيا والجزائر) يبقى له الدولابُ كما كان.
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={nashmi.mark ? 'transparent' : ui.c.accent}
              colors={[nashmi.mark ? 'transparent' : ui.c.accent]}
              progressBackgroundColor={nashmi.mark ? 'transparent' : undefined}
            />
          }
        >
          {refreshing && nashmi.mark ? <NashmiRefreshing testID="rides-refreshing" /> : null}
          {error ? (
            <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} testID="rides-note">
              <LineIcon name="alert" size={18} color={ui.c.danger} />
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {error}
              </Txt>
            </View>
          ) : null}

          {bookings.map((booking) => {
            const at = aheadParts(booking.scheduled_at, today);
            const fare = booking.estimated_fare_at_booking;
            const paused = booking.awaiting_choice;
            const busy = choice.busy === booking.id;
            const failed = choice.errors[booking.id] ?? null;
            const body = (
              <>
                <View style={styles.row}>
                  <LineIcon name="history" size={16} color={ui.c.accentText} />
                  <Txt v="label" color={ui.c.accentText} style={[styles.grow, styles.strong]}>
                    {/* حلّ وقتُه وتطلبه الدورةُ في دقيقتها — كحجزٍ اختارت له «أي كابتن» */}
                    {!paused && requestingSoon(booking) ? tr('نطلبها لك خلال دقيقة') : `${tr('مجدولة ·')} ${at.day} ${at.time} ${at.half}`}
                  </Txt>
                </View>
                <Route from={booking.pickup_address ?? tr('نقطة على الخريطة')} to={booking.dropoff_address ?? tr('وجهة على الخريطة')} />
                <View style={styles.row}>
                  <Txt v="label" color={ui.c.muted} style={styles.grow} numberOfLines={1}>
                    {booking.gender_preference === 'female' ? tr('نسائية') : VEHICLE_LABEL[booking.vehicle_category]}
                    {/* «مضمون» كلمةً هنا — وكابتنُه ورسمُه في «رحلات مجدولة» */}
                    {guarantee && booking.guaranteed ? tr(' · مضمون') : ''}
                  </Txt>
                  {fare !== null ? (
                    <Txt color={ui.c.text} style={styles.fare}>
                      {formatMoney(fare, booking.currency)}{' '}
                      <Txt v="label" color={ui.c.muted}>
                        {tr('تقديرياً')}
                      </Txt>
                    </Txt>
                  ) : null}
                </View>
              </>
            );
            if (paused) {
              // حجزٌ نسائيٌّ حلّ وقتُه والخدمةُ متوقّفة فلم يُطلب — ليس زرّاً (فعلان داخله) بل بطاقةٌ تقول ذلك وتعرض فعلَيها
              return (
                <View key={booking.id} style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`rides-booking-${booking.id}`}>
                  {body}
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {tr('لم نطلب رحلتك — خدمةُ الكابتنات متوقّفةٌ الآن')}
                  </Txt>
                  {failed ? (
                    <Txt v="label" color={ui.c.danger}>
                      {failed}
                    </Txt>
                  ) : null}
                  <View style={styles.pair}>
                    <View style={styles.grow}>
                      <Button label={tr('اطلبيها بأي كابتن')} kind="ink" size="sm" busy={busy} disabled={busy} onPress={() => choice.anyCaptain(booking)} />
                    </View>
                    <View style={styles.grow}>
                      <Button label={tr('ألغي الحجز')} kind="soft" size="sm" disabled={busy} onPress={() => choice.cancel(booking)} />
                    </View>
                  </View>
                  {fees ? (
                    <Txt v="label" color={ui.c.muted}>
                      {tr('الإلغاءُ بلا رسم — لم تُطلب رحلةٌ بعد.')}
                    </Txt>
                  ) : null}
                </View>
              );
            }
            return (
              <Press
                key={booking.id}
                testID={`rides-booking-${booking.id}`}
                label={tr('رحلات مجدولة')}
                onPress={onBookings}
                style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
              >
                {body}
              </Press>
            );
          })}

          {months.map((month) => (
            <View key={month.label} style={styles.month}>
              <Txt v="label" color={ui.c.muted} style={styles.strong}>
                {month.label}
              </Txt>
              {month.items.map((item) => {
                const { ride, has_open_dispute, payment_methods, settlement } = item;
                const at = whenParts(ride.created_at, today);
                const chip = statusChip(item, fees);
                const unserved = ENDED_UNSERVED.includes(ride.status);
                const kind = ride.gender_preference === 'female' ? tr('نسائية') : VEHICLE_LABEL[ride.vehicle_category];
                const meta = [
                  kind,
                  ride.driver?.name,
                  formatDistance(ride.actual_distance_km ?? ride.distance_km),
                  payment_methods.length > 0 ? payment_methods.map((method) => PAYMENT_METHOD_LABEL[method]).join(' + ') : null,
                ].filter(Boolean);
                const tone = chip.tone === 'ok' ? ui.c.success : chip.tone === 'danger' ? ui.c.danger : ui.c.muted;
                const toneBg = chip.tone === 'ok' ? ui.c.successSoft : chip.tone === 'danger' ? ui.c.dangerSoft : ui.c.sunken;
                return (
                  <Press
                    key={ride.id}
                    testID={`rides-item-${rides.indexOf(item)}`}
                    label={`${at.day} ${at.time} · ${chip.text}`}
                    onPress={() => onOpenRide(item)}
                    style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
                  >
                    <View style={styles.row}>
                      <Txt v="label" color={ui.c.muted} style={styles.grow} numberOfLines={1}>
                        {`${at.day} · ${at.time}`}
                      </Txt>
                      {/* شارةُ النزاع وحالُ السداد — والحكمُ يصل محسوباً من الخادم (`settlement`) */}
                      {has_open_dispute ? <Tag text={tr('نزاع')} color={ui.c.danger} background={ui.c.dangerSoft} /> : null}
                      {settlement === 'due' || settlement === 'awaiting' ? (
                        <Tag text={settlement === 'awaiting' ? tr('بانتظار التأكيد') : tr('لم تُدفع')} color={ui.c.warning} background={ui.c.warningSoft} />
                      ) : null}
                      <Tag text={chip.text} color={tone} background={toneBg} />
                    </View>
                    <Route from={ride.pickup_address ?? tr('نقطة على الخريطة')} to={ride.dropoff_address ?? tr('وجهة على الخريطة')} dim={unserved} />
                    <View style={styles.row}>
                      <Txt v="label" color={ui.c.muted} style={styles.grow} numberOfLines={1}>
                        {meta.join(' · ')}
                      </Txt>
                      {/* ولا أجرةَ على رحلةٍ لم تُخدَم */}
                      {unserved ? null : (
                        <Txt color={ui.c.text} style={styles.fare}>
                          {formatMoney(ride.final_fare ?? ride.rider_estimate, ride.currency)}
                        </Txt>
                      )}
                    </View>
                  </Press>
                );
              })}
            </View>
          ))}

          {more ? (
            <Button
              testID="rides-more"
              label={tr('عرض المزيد')}
              kind="soft"
              size="md"
              busy={loadingMore}
              disabled={loadingMore}
              onPress={() => {
                setLoadingMore(true);
                void load(rides.length, filter);
              }}
            />
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

function Tag({ text, color, background }: { text: string; color: string; background: string }) {
  return (
    <View style={[styles.tag, { backgroundColor: background }]}>
      <Txt color={color} style={styles.tagText} numberOfLines={1}>
        {text}
      </Txt>
    </View>
  );
}

/** النقطتان: من أين وإلى أين — خافتتان لرحلةٍ لم تُخدَم */
function Route({ from, to, dim = false }: { from: string; to: string; dim?: boolean }) {
  const ui = useUi();
  const ink = dim ? ui.c.muted : ui.c.text;
  return (
    <View style={styles.route}>
      <View style={styles.row}>
        <View style={[styles.dot, { borderColor: ui.c.muted }]} />
        <Txt v="label" color={ui.c.muted} style={styles.grow} numberOfLines={1}>
          {from}
        </Txt>
      </View>
      <View style={styles.row}>
        <View style={[styles.dot, styles.dotTo, { backgroundColor: dim ? ui.c.muted : ui.c.accent, borderColor: dim ? ui.c.muted : ui.c.accent }]} />
        <Txt v="label" color={ink} style={[styles.grow, styles.strong]} numberOfLines={1}>
          {to}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  filters: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.page, paddingTop: space.lg, paddingBottom: space.sm },
  content: { padding: space.page, gap: space.lg },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xxl },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  month: { gap: space.md },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pair: { flexDirection: 'row', gap: space.md },
  route: { gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  dotTo: { borderRadius: 3 },
  strong: { fontFamily: fonts.bold },
  fare: { fontFamily: fonts.num, fontSize: 16, lineHeight: 22 },
  tag: { height: 24, paddingHorizontal: 9, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tagText: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 16 },
});
