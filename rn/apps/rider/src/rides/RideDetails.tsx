// **تفاصيل الرحلة** — `/rides/:rideId` في الجرد. اللوحةُ ج لا ترسمها؛ فبُنيت بلغتها فوق منطق الشاشة الحاليّة نفسِه (`screens/RideDetails.tsx`):
// الرحلةُ ودفعاتُها وتقييماتُها من الخادم، والمسارُ المسجَّل لرحلةٍ اكتملت (ولا خطَّ مستقيماً من عندنا: خطٌّ بين نقطتين يوهم بمسارٍ لم يقله أحد).
//
// من الأعلى، بترتيب الأصل: الحالةُ والوقت ⇐ شريطُ الخريطة ⇐ **الأجرةُ أوّلاً وكبيرة** بسطورها من الخادم ⇐ من/إلى ⇐ الأرقام ⇐ سببُ الإلغاء ⇐
// الكابتنُ ومركبتُه ولوحتُها ⇐ دفعاتُ الرحلة ⇐ «إكمال الدفع» أو «قيّم هذه الرحلة» ⇐ «أعد الطلب» ⇐ «نسيت شيئاً» و«شكوى».

import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { elevation, fonts, radius, roundEstimate, space } from '@taxo/core';
import { Button, Face, IconButton, InkSurface, LineIcon, LiveMap, OrangeHeader, Press, Skeleton, StateView, Txt, useUi } from '@taxo/ui';

import { ApiError, api } from '@/api/client';
import { getRecordedRoute, getRide, getRidePayments, listRideRatings } from '@/api/endpoints';
import type { Rating, Ride, RidePayments, RideStatus } from '@/api/types';
import { fareLineRows } from '@/lib/fareLines';
import { tr } from '@/lib/i18n';
import { RIDE_STATUS_LABEL, VEHICLE_LABEL } from '@/lib/labels';
import { buildOpenStyle } from '@/lib/open-map-style';
import { currencyLabel, displayDecimals, formatAmount, formatDateTime, formatDistance, formatDuration, formatMoney } from '@/lib/utils';

import { useCancelFees } from '../cancel-fee';
import { useMapOverlay } from '../map-overlay';
import { PaymentsList } from '../trip/Pay';

const UNSERVED: RideStatus[] = ['cancelled_by_rider', 'cancelled_by_driver', 'no_driver_found'];

interface Props {
  rideId: string;
  onBack: () => void;
  /** «إكمال الدفع» */
  onPay: (rideId: string) => void;
  /** «قيّم هذه الرحلة» */
  onRate: (rideId: string) => void;
  /** «أعد الطلب» — النقطتان وعنواناهما وحدَها تُنسخ (كما في الأصل: المحطّاتُ لا تُنسخ) */
  onAgain: (ride: Ride) => void;
  /** «نسيت شيئاً في السيارة» و«شكوى على هذه الرحلة» — صفحةُ البلاغ */
  onReport: (rideId: string, kind: 'lost_item' | 'complaint') => void;
}

/** تقريبٌ يُري النقطتين والمسارَ معاً في شريطٍ عرضُه نحو 330 — من أوسع امتدادٍ بينها (لا `fitBounds` في لبنة الخريطة) */
function frameOf(ride: Ride, route: number[][] | null): { center: [number, number]; zoom: number } {
  const lats = [ride.pickup.lat, ride.dropoff.lat, ...(route ?? []).map((point) => point[1] ?? ride.pickup.lat)];
  const lngs = [ride.pickup.lng, ride.dropoff.lng, ...(route ?? []).map((point) => point[0] ?? ride.pickup.lng)];
  const south = Math.min(...lats);
  const north = Math.max(...lats);
  const west = Math.min(...lngs);
  const east = Math.max(...lngs);
  // الشريطُ أعرضُ من ارتفاعه مرّتين تقريباً — فالامتدادُ الرأسيُّ يُحسب مضاعَفاً
  const span = Math.max(east - west, (north - south) * 2.2, 0.002);
  const zoom = Math.min(16, Math.max(8, Math.log2(232 / (span * 1.7))));
  return { center: [(west + east) / 2, (south + north) / 2], zoom };
}

export function RideDetails({ rideId, onBack, onPay, onRate, onAgain, onReport }: Props) {
  const ui = useUi();
  const fees = useCancelFees();
  // الأماكنُ والأسماءُ وحدَها — رحلةٌ مضت لا ازدحامَ لها
  const overlay = useMapOverlay(false);
  const insets = useSafeAreaInsets();
  const [ride, setRide] = useState<Ride | null>(null);
  const [payments, setPayments] = useState<RidePayments | null>(null);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    Promise.all([getRide(rideId), getRidePayments(rideId).catch(() => null), listRideRatings(rideId).catch(() => [] as Rating[])])
      .then(([row, state, entries]) => {
        if (!live) return;
        setRide(row);
        setPayments(state);
        setRatings(entries);
      })
      .catch((caught: unknown) => {
        if (live) setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الرحلة'));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [rideId, turn]);

  // المسارُ المسجَّل لرحلةٍ اكتملت وحدَها — وفارغٌ جوابٌ صحيح: الدبّوسان وحدَهما
  const [route, setRoute] = useState<number[][] | null>(null);
  const completed = ride?.status === 'completed';
  useEffect(() => {
    if (!completed) return undefined;
    let live = true;
    getRecordedRoute(rideId)
      .then((recorded) => {
        if (live) setRoute(recorded.points.length >= 2 ? recorded.points : null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [rideId, completed]);

  const frame = useMemo(() => (ride ? frameOf(ride, route) : null), [ride, route]);
  const line = useMemo(() => (route ? route.map((point) => [point[0] ?? 0, point[1] ?? 0] as [number, number]) : null), [route]);

  const head = (chip: { text: string; color: string; background: string } | null) => (
    <OrangeHeader testID="details-header">
      <View style={styles.head}>
        <IconButton testID="details-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
        <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="details-title">
          {tr('تفاصيل الرحلة')}
        </Txt>
        {chip ? (
          <View style={[styles.chip, { backgroundColor: chip.background }]}>
            <Txt color={chip.color} style={styles.chipText} numberOfLines={1} testID="details-status">
              {chip.text}
            </Txt>
          </View>
        ) : null}
      </View>
    </OrangeHeader>
  );

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-ride-details">
        {head(null)}
        <View style={styles.content} testID="details-loading">
          <Skeleton height={150} round={radius.card} />
          <Skeleton height={170} round={28} />
          <Skeleton height={96} round={radius.card} />
        </View>
      </View>
    );
  }

  if (!ride || !frame) {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-ride-details">
        {head(null)}
        <View style={styles.center}>
          <StateView
            kind="error"
            testID="details-error"
            title={error ?? tr('الرحلة غير موجودة')}
            action={{ label: tr('أعد المحاولة'), onPress: () => setTurn((value) => value + 1) }}
            secondary={{ label: tr('رجوع'), onPress: onBack }}
          />
        </View>
      </View>
    );
  }

  const owing = payments !== null && Number(payments.outstanding) > 0;
  const rated = ratings.some((entry) => entry.rater_type === 'rider');
  const unserved = UNSERVED.includes(ride.status);
  const chip =
    ride.status === 'completed'
      ? { text: RIDE_STATUS_LABEL[ride.status], color: ui.c.success, background: ui.c.successSoft }
      : unserved
        ? { text: RIDE_STATUS_LABEL[ride.status], color: ui.c.danger, background: ui.c.dangerSoft }
        : { text: RIDE_STATUS_LABEL[ride.status], color: ui.c.text, background: ui.c.surface };

  // سطورُ الأجرة: ما أرسله الخادمُ حرفاً إن أرسله؛ وإلا الرسومُ المعروفة — وتحتها ما ليس من الأجرة (التقديرُ ورسمُ الإلغاء)
  const lines = fareLineRows(ride);
  const rows: { label: string; value: string }[] = lines ?? [];
  const extras: { label: string; value: string }[] = [];
  const after = lines ? extras : rows;
  if (ride.final_fare && !ride.negotiated_fare) after.push({ label: tr('السعر المقدّر'), value: formatMoney(roundEstimate(ride.estimated_fare, displayDecimals(ride.currency)), ride.currency) });
  if (!lines && Number(ride.stops_charge) > 0) rows.push({ label: tr('رسم المحطات ({0})', { 0: ride.stops.length }), value: formatMoney(ride.stops_charge, ride.currency) });
  if (!lines && Number(ride.waiting_charge) > 0) rows.push({ label: tr('رسم الانتظار عند المحطات'), value: formatMoney(ride.waiting_charge, ride.currency) });
  if (!lines && Number(ride.pause_charge) > 0) rows.push({ label: tr('رسم الوقفات أثناء الرحلة'), value: formatMoney(ride.pause_charge, ride.currency) });
  if (fees && Number(ride.cancellation_fee ?? 0) > 0) after.push({ label: tr('رسوم الإلغاء'), value: formatMoney(ride.cancellation_fee, ride.currency) });

  const stats = [
    { label: tr('المسافة المقدّرة'), value: formatDistance(ride.distance_km) },
    ...(ride.actual_distance_km ? [{ label: tr('المسافة الفعلية'), value: formatDistance(ride.actual_distance_km) }] : []),
    { label: tr('المدة المقدّرة'), value: formatDuration(ride.duration_min) },
    { label: tr('فئة المركبة'), value: VEHICLE_LABEL[ride.vehicle_category] },
  ];

  const vehicle = ride.driver?.vehicle ?? null;
  const reportable = ride.status === 'completed' || ride.status === 'cancelled_by_rider' || ride.status === 'cancelled_by_driver';

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-ride-details">
      {head(chip)}
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl }]} showsVerticalScrollIndicator={false}>
        <Txt v="label" color={ui.c.muted} testID="details-when">
          {formatDateTime(ride.created_at)}
        </Txt>

        {/* شريطُ الخريطة: دبّوسُ الوجهة ونقطةُ الانطلاق، والخطُّ ما سجّله بثُّ الكابتن حين يوجد */}
        <View style={[styles.map, { backgroundColor: ui.c.sunken, elevation: elevation.card }]} testID="details-map">
          <LiveMap
            buildStyle={buildOpenStyle}
            center={frame.center}
            zoom={frame.zoom}
            cars={[]}
            me={[ride.pickup.lng, ride.pickup.lat]}
            route={line}
            pin={{ at: [ride.dropoff.lng, ride.dropoff.lat], label: tr('الوجهة') }}
            overlay={overlay}
            still
          />
        </View>

        {/* الأجرةُ أوّلاً وكبيرة: الرقمُ هو ما يُفتح له هذا السجلُّ أصلاً */}
        <View style={[styles.fareCard, { elevation: elevation.raised, borderColor: ui.c.inkBorder }]} testID="details-fare">
          <InkSurface id="taxo-details" />
          <Txt color="rgba(255,255,255,0.74)" style={styles.fareLabel} testID="details-fare-label">
            {ride.final_fare ? tr('الأجرة النهائية') : tr('السعر المقدّر')}
          </Txt>
          <View style={styles.amountRow}>
            <Txt color="#FFFFFF" style={styles.amount} testID="details-amount">
              {formatAmount(ride.final_fare ?? ride.rider_estimate, ride.currency)}
            </Txt>
            <Txt color="rgba(255,255,255,0.8)" style={styles.amountCur}>
              {currencyLabel(ride.currency)}
            </Txt>
          </View>
          {[rows, extras].map((group, index) =>
            group.length > 0 ? (
              <View key={index}>
                <View style={styles.fareLine} />
                {group.map((row) => (
                  <View key={row.label} style={styles.fareRow}>
                    <Txt color="rgba(255,255,255,0.74)" style={[styles.grow, styles.fareRowText]} numberOfLines={1}>
                      {row.label}
                    </Txt>
                    <Txt color="#FFFFFF" style={styles.fareRowValue}>
                      {row.value}
                    </Txt>
                  </View>
                ))}
              </View>
            ) : null,
          )}
        </View>

        <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="details-route">
          <View style={styles.place}>
            <View style={[styles.dot, { borderColor: ui.c.muted }]} />
            <View style={styles.grow}>
              <Txt v="caption" color={ui.c.muted}>
                {tr('من')}
              </Txt>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {ride.pickup_address ?? tr('نقطة على الخريطة')}
              </Txt>
            </View>
          </View>
          <View style={styles.place}>
            <View style={[styles.dot, styles.dotTo, { backgroundColor: ui.c.accent, borderColor: ui.c.accent }]} />
            <View style={styles.grow}>
              <Txt v="caption" color={ui.c.muted}>
                {tr('إلى')}
              </Txt>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {ride.dropoff_address ?? tr('نقطة على الخريطة')}
              </Txt>
            </View>
          </View>
        </View>

        <View style={styles.stats} testID="details-stats">
          {stats.map((stat) => (
            <View key={stat.label} style={[styles.stat, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
              <Txt color={ui.c.text} style={styles.statValue} numberOfLines={1}>
                {stat.value}
              </Txt>
              <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                {stat.label}
              </Txt>
            </View>
          ))}
        </View>

        {ride.cancelled_reason ? (
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="details-reason">
            <Txt v="caption" color={ui.c.muted}>
              {tr('سبب الإلغاء')}
            </Txt>
            <Txt v="label" color={ui.c.text}>
              {ride.cancelled_reason}
            </Txt>
          </View>
        ) : null}

        {ride.driver ? (
          <View style={[styles.card, styles.driver, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="details-driver">
            <Face id={ride.id} load={() => api.blob(`/rides/${ride.id}/driver/photo`)} name={ride.driver.name} size={46} background={ui.c.sunken} color={ui.c.text} />
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong} numberOfLines={1}>
                {ride.driver.name}
              </Txt>
              {Number(ride.driver.rating_avg) > 0 ? (
                <View style={styles.rating}>
                  <LineIcon name="star" size={14} color={ui.c.accent} />
                  <Txt v="caption" color={ui.c.text} style={styles.strong}>
                    {Number(ride.driver.rating_avg).toFixed(1)}
                  </Txt>
                </View>
              ) : null}
              {vehicle ? (
                <Txt v="caption" color={ui.c.muted} numberOfLines={2}>
                  {`${vehicle.make} ${vehicle.model} · ${vehicle.color}`}
                </Txt>
              ) : null}
            </View>
            {vehicle ? (
              <View style={[styles.plate, { borderColor: ui.c.line, backgroundColor: ui.c.sunken }]}>
                <Txt v="caption" color={ui.c.muted}>
                  {ride.country_code}
                </Txt>
                <Txt color={ui.c.text} style={styles.plateNo}>
                  {vehicle.plate_number}
                </Txt>
              </View>
            ) : null}
          </View>
        ) : null}

        {payments && payments.payments.length > 0 ? <PaymentsList payments={payments.payments} /> : null}

        <View style={styles.actions}>
          {owing && payments ? (
            <Button testID="details-pay" label={`${tr('إكمال الدفع')} · ${formatMoney(payments.outstanding, payments.currency)}`} kind="primary" onPress={() => onPay(ride.id)} />
          ) : ride.status === 'completed' && !rated ? (
            <Button testID="details-rate" label={tr('قيّم هذه الرحلة')} kind="ink" onPress={() => onRate(ride.id)} />
          ) : null}
          {/* «أعد الطلب» — لا يظهر إلا على رحلةٍ انتهت */}
          {ride.status === 'completed' ? <Button testID="details-again" label={tr('أعد الطلب')} kind="soft" size="md" onPress={() => onAgain(ride)} /> : null}
          {ride.status === 'completed' && ride.driver ? (
            <Press testID="details-lost" label={tr('نسيت شيئاً في السيارة')} onPress={() => onReport(ride.id, 'lost_item')} style={styles.link}>
              <Txt v="label" color={ui.c.accentText} style={styles.linkText}>
                {tr('نسيت شيئاً في السيارة')}
              </Txt>
            </Press>
          ) : null}
          {reportable ? (
            <Press testID="details-complaint" label={tr('شكوى على هذه الرحلة')} onPress={() => onReport(ride.id, 'complaint')} style={styles.link}>
              <Txt v="label" color={ui.c.accentText} style={styles.linkText}>
                {tr('شكوى على هذه الرحلة')}
              </Txt>
            </Press>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  chip: { height: 28, paddingHorizontal: 11, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17 },
  content: { padding: space.page, gap: space.lg },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xxl },
  map: { height: 168, borderRadius: radius.card, overflow: 'hidden' },
  fareCard: { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', padding: 16 },
  fareLabel: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
  amount: { fontFamily: fonts.num, fontSize: 34, lineHeight: 44 },
  amountCur: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  fareLine: { height: 1, backgroundColor: 'rgba(255,255,255,0.18)', marginVertical: 10 },
  fareRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 3 },
  fareRowText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  fareRowValue: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.md },
  place: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  dotTo: { borderRadius: 3 },
  strong: { fontFamily: fonts.bold },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  stat: { flexGrow: 1, flexBasis: '45%', borderRadius: radius.field, borderWidth: StyleSheet.hairlineWidth, paddingVertical: space.lg, paddingHorizontal: space.lg, gap: 2 },
  statValue: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  driver: { flexDirection: 'row', alignItems: 'center' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  plate: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 4, paddingHorizontal: 10, alignItems: 'center' },
  plateNo: { fontFamily: fonts.num, fontSize: 15, lineHeight: 20 },
  actions: { gap: space.md, marginTop: space.sm },
  link: { alignSelf: 'center', paddingVertical: space.md, paddingHorizontal: space.lg },
  linkText: { fontFamily: fonts.semibold },
});
