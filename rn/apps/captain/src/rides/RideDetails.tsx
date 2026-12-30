// **تفاصيل الرحلة** — `/rides/:rideId` في جرد الكابتن. اللوحةُ ج لا ترسمها؛ فبُنيت بلغتها فوق منطق الشاشة الحاليّة نفسِه
// (`screens/RideDetails.tsx`) ونصوصِه حرفاً: الرحلةُ ودفعاتُها وتقييماتُها من الخادم، والمسارُ المسجَّل لرحلةٍ اكتملت.
//
// من الأعلى: شريطُ الخريطة ⇐ الوقتُ والحالة ⇐ الأجرةُ كبيرة ⇐ من/إلى ⇐ «تفصيل السعر» (قيمٌ تُقرأ لا تُحسب، وصفرٌ لا يُرسم، والتقريبُ
// من `fare_lines`، والعمولةُ كما جُمّدت يومَ الرحلة) ⇐ الدفعاتُ بحالها وتقييمُه للراكب ⇐ مهلةُ كليك / فصلُ الإدارة / النزاعُ المفتوح ⇐
// «شكوى على هذه الرحلة» ⇐ وفي القدم: «استلمت المبلغ كاش» أو «لم تصلني / وصلتني».
//
// «شكوى على هذه الرحلة» تفتح صفحةَ البلاغ (`support/Support.tsx`)، و«لم تصلني» تفتح صفحةَ «فتح نزاع» (`Dispute.tsx`).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { elevation, fonts, radius, roundEstimate, space } from '@taxo/core';
import { Button, IconButton, LineIcon, LiveMap, OrangeHeader, Press, Skeleton, StateView, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { confirmPayment, getRecordedRoute, getRide, getRidePayments, listRideRatings } from '@/api/endpoints';
import type { Payment, PaymentStatus, Rating, Ride, RidePayments, RideStatus } from '@/api/types';
import { refreshAfterConfirm } from '@/lib/attention';
import { countOf, MINUTES } from '@/lib/arabic-count';
import { tr } from '@/lib/i18n';
import { buildOpenStyle } from '@/lib/open-map-style';
import { CURRENCY_LABEL, METHOD_LABEL, RIDE_STATUS_LABEL, formatWhen, roundingLine, statusTone, trimDistance } from '@/lib/rideFormat';
import { digits, displayDecimals, formatAmount } from '@/lib/utils';
import { startOfToday, whenParts } from '@/screens/t2/when';

import { useMapOverlay } from '../map-overlay';

const RESOLUTION_LABEL: Record<'paid' | 'unpaid', string> = {
  paid: tr('فصلت الإدارة: المبلغ وصلك'),
  unpaid: tr('فصلت الإدارة: المبلغ لم يصلك'),
};

const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: tr('بانتظار الدفع'),
  confirmed: tr('مؤكدة'),
  failed: tr('فاشلة'),
  refunded: tr('مستردّة'),
  disputed: tr('في نزاع'),
  voided: tr('بُدِّلت طريقتُها'),
};

function paymentStatusLabel(payment: Payment): string {
  if (payment.status === 'pending') return payment.method === 'cash' || payment.method === 'cliq' ? tr('بانتظار تأكيدك') : tr('بانتظار الدفع');
  return PAYMENT_STATUS_LABEL[payment.status];
}

function toneOf(status: RideStatus): 'ok' | 'warn' | 'danger' {
  const tone = statusTone(status);
  return tone === 'text-ok' ? 'ok' : tone === 'text-danger' ? 'danger' : 'warn';
}

/** تقريبٌ يُري النقطتين والمسارَ معاً في شريط الخريطة — من أوسع امتدادٍ بينها */
function frameOf(ride: Ride, route: number[][] | null): { center: [number, number]; zoom: number } {
  const lats = [ride.pickup.lat, ride.dropoff.lat, ...(route ?? []).map((point) => point[1] ?? ride.pickup.lat)];
  const lngs = [ride.pickup.lng, ride.dropoff.lng, ...(route ?? []).map((point) => point[0] ?? ride.pickup.lng)];
  const south = Math.min(...lats);
  const north = Math.max(...lats);
  const west = Math.min(...lngs);
  const east = Math.max(...lngs);
  const span = Math.max(east - west, (north - south) * 2.2, 0.002);
  const zoom = Math.min(16, Math.max(8, Math.log2(232 / (span * 1.7))));
  return { center: [(west + east) / 2, (south + north) / 2], zoom };
}

interface Props {
  rideId: string;
  onBack: () => void;
  /** «لم تصلني» — بابُ الاعتراض */
  onDispute: (ride: Ride) => void;
  /** «شكوى على هذه الرحلة» */
  onReport: (rideId: string) => void;
}

export function RideDetails({ rideId, onBack, onDispute, onReport }: Props) {
  const ui = useUi();
  // الأماكنُ والأسماءُ وحدَها — رحلةٌ مضت لا ازدحامَ لها
  const overlay = useMapOverlay(false);
  const insets = useSafeAreaInsets();
  const [ride, setRide] = useState<Ride | null>(null);
  const [payments, setPayments] = useState<RidePayments | null>(null);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    const [one, paid, rated] = await Promise.all([getRide(rideId), getRidePayments(rideId).catch(() => null), listRideRatings(rideId).catch(() => [] as Rating[])]);
    setRide(one);
    setPayments(paid);
    setRatings(rated);
  }, [rideId]);

  const read = useCallback(() => {
    setError(null);
    load().catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الرحلة')));
  }, [load]);

  useEffect(() => {
    read();
  }, [read]);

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

  async function confirm(paymentId: string) {
    setConfirming(true);
    setError(null);
    try {
      await confirmPayment(paymentId);
      refreshAfterConfirm();
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر تأكيد الدفعة'));
    } finally {
      setConfirming(false);
    }
  }

  const head = (
    <OrangeHeader testID="details-header">
      <View style={styles.head}>
        <IconButton testID="details-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
        <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="details-title">
          {tr('تفاصيل الرحلة')}
        </Txt>
      </View>
    </OrangeHeader>
  );

  if (!ride || !frame) {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-ride-details">
        {head}
        {error ? (
          <View style={styles.center}>
            <StateView kind="error" testID="details-error" title={error} action={{ label: tr('أعد المحاولة'), onPress: read }} secondary={{ label: tr('رجوع'), onPress: onBack }} />
          </View>
        ) : (
          <View style={styles.content} testID="details-loading">
            <Skeleton height={150} round={radius.card} />
            <Skeleton height={90} round={radius.card} />
            <Skeleton height={220} round={radius.card} />
          </View>
        )}
      </View>
    );
  }

  const currency = CURRENCY_LABEL[ride.currency];
  const rows = payments?.payments ?? [];
  const disputable: Payment | undefined = rows.find((payment) => payment.method === 'cliq' && payment.status === 'pending');
  const collectable: Payment | undefined = rows.find((payment) => payment.method === 'cash' && payment.status === 'pending');
  const disputed = rows.find((payment) => payment.status === 'disputed');
  const resolved = rows.find((payment) => payment.disputed_at !== null && payment.resolution !== null);
  const mine = ratings.find((rating) => rating.rater_type === 'driver');
  const commission = Number(ride.commission_percent_at_ride);
  const rounding = roundingLine(ride);
  const when = whenParts(ride.created_at, startOfToday());
  const deciding = !resolved && !disputed && (collectable ?? disputable);
  const tone = toneOf(ride.status);
  const ink = tone === 'ok' ? ui.c.success : tone === 'danger' ? ui.c.danger : ui.c.warning;
  const inkBg = tone === 'ok' ? ui.c.successSoft : tone === 'danger' ? ui.c.dangerSoft : ui.c.warningSoft;
  const reportable = ride.status === 'completed' || ride.status === 'cancelled_by_rider' || ride.status === 'cancelled_by_driver';

  const errorNote = error ? (
    <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="details-note">
      <LineIcon name="alert" size={18} color={ui.c.danger} />
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {error}
      </Txt>
    </View>
  ) : null;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-ride-details">
      {head}
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingBottom: space.xl }]} showsVerticalScrollIndicator={false}>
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

        <View style={styles.row}>
          <Txt v="label" color={ui.c.muted} style={styles.grow} testID="details-when">
            {`${digits(when.day)} · ${digits(when.time)}`}
          </Txt>
          <View style={[styles.chip, { backgroundColor: inkBg }]}>
            <Txt color={ink} style={styles.chipText} numberOfLines={1} testID="details-status">
              {RIDE_STATUS_LABEL[ride.status]}
            </Txt>
          </View>
        </View>

        <View style={styles.fareRow}>
          <Txt color={ui.c.text} style={styles.fare} testID="details-amount">
            {formatAmount(ride.final_fare ?? ride.current_fare, ride.currency)}
          </Txt>
          <Txt color={ui.c.muted} style={styles.fareCur}>
            {currency}
          </Txt>
        </View>

        <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="details-route">
          <View style={styles.row}>
            <View style={[styles.dot, { borderColor: ui.c.muted }]} />
            <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
              {ride.pickup_address ?? tr('نقطة الانطلاق')}
            </Txt>
          </View>
          <View style={styles.row}>
            <View style={[styles.dot, styles.dotTo, { backgroundColor: ui.c.accent, borderColor: ui.c.accent }]} />
            <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
              {ride.dropoff_address ?? tr('الوجهة')}
            </Txt>
          </View>
        </View>

        <Txt v="heading" color={ui.c.text}>
          {tr('تفصيل السعر')}
        </Txt>
        <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="details-price">
          <Row label={tr('السعر المقدّر')} value={formatAmount(roundEstimate(ride.estimated_fare, displayDecimals(ride.currency)), ride.currency)} />
          <Row
            label={ride.actual_distance_km ? tr('المسافة الفعلية') : tr('المسافة المقدّرة')}
            value={tr('{0} كم', { 0: trimDistance(ride.actual_distance_km ?? ride.distance_km) })}
          />
          <Row label={tr('المدّة المقدّرة')} value={countOf(trimDistance(ride.duration_min), MINUTES)} />
          {/* قيمٌ تُقرأ لا تُحسب، وصفرٌ لا يُرسم */}
          {Number(ride.stops_charge) > 0 ? (
            <Row label={tr('رسم المحطات ({0})', { 0: digits(String((ride.stops ?? []).length)) })} value={formatAmount(ride.stops_charge, ride.currency)} />
          ) : null}
          {Number(ride.waiting_charge) > 0 ? <Row label={tr('رسم الانتظار عند المحطات')} value={formatAmount(ride.waiting_charge, ride.currency)} /> : null}
          {Number(ride.pause_charge) > 0 ? <Row label={tr('رسم الوقفات أثناء الرحلة')} value={formatAmount(ride.pause_charge, ride.currency)} /> : null}
          {rounding !== null ? <Row label={tr('تقريب')} value={rounding} /> : null}
          <Row label={tr('العمولة')} value={commission === 0 ? tr('0٪ حالياً') : tr('{0}٪', { 0: digits(String(commission)) })} tone="ok" />
          <Row label={tr('السعر النهائي')} value={formatAmount(ride.final_fare ?? ride.current_fare, ride.currency)} strong />
        </View>

        {rows.length > 0 || mine ? (
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="details-payments">
            {rows.map((payment) => (
              <Row
                key={payment.id}
                label={`${METHOD_LABEL[payment.method]} · ${paymentStatusLabel(payment)}`}
                value={formatAmount(payment.amount, payment.currency)}
                tone={payment.status === 'confirmed' ? undefined : 'warn'}
              />
            ))}
            {mine ? (
              <View style={styles.row}>
                <Txt v="label" color={ui.c.muted} style={styles.grow}>
                  {tr('تقييمك للراكب')}
                </Txt>
                <LineIcon name="star" size={15} color={ui.c.accent} />
                <Txt color={ui.c.text} style={styles.value}>
                  {digits(String(mine.stars))}
                </Txt>
              </View>
            ) : null}
          </View>
        ) : null}

        {!resolved && !disputed && !collectable && disputable?.cliq_confirmation_expires_at ? (
          <View style={[styles.note, { backgroundColor: ui.c.sunken }]} testID="details-deadline">
            <LineIcon name="history" size={18} color={ui.c.muted} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {`${tr('إن لم تؤكّد أو ترفض حتى')} ${formatWhen(disputable.cliq_confirmation_expires_at)} ${tr('صارت الدفعة نزاعاً تفصل فيه الإدارة.')}`}
            </Txt>
          </View>
        ) : null}

        {resolved ? (
          <View style={[styles.note, { backgroundColor: ui.c.sunken }]} testID="details-resolved">
            <LineIcon name="note" size={18} color={ui.c.muted} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {`${resolved.resolution ? RESOLUTION_LABEL[resolved.resolution] : tr('فُصل النزاع')}${resolved.resolution_note ? ` — ${resolved.resolution_note}` : ''}`}
            </Txt>
          </View>
        ) : disputed ? (
          <View style={[styles.note, { backgroundColor: ui.c.warningSoft }]} testID="details-disputed">
            <LineIcon name="note" size={18} color={ui.c.warning} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {tr('نزاعك مفتوح وبانتظار فصل الإدارة. سيصلك إشعار بالنتيجة.')}
            </Txt>
          </View>
        ) : null}

        {reportable ? (
          <Press testID="details-complaint" label={tr('شكوى على هذه الرحلة')} onPress={() => onReport(ride.id)} style={styles.link}>
            <Txt v="label" color={ui.c.accentText} style={styles.linkText}>
              {tr('شكوى على هذه الرحلة')}
            </Txt>
          </Press>
        ) : null}

        {deciding ? null : errorNote}
      </ScrollView>

      {deciding ? (
        <View style={[styles.foot, { backgroundColor: ui.c.surface, borderColor: ui.c.line, paddingBottom: Math.max(insets.bottom, space.lg) }]} testID="details-foot">
          {errorNote}
          {collectable ? (
            <Button testID="details-cash" label={tr('استلمت المبلغ كاش')} kind="primary" busy={confirming} disabled={confirming} onPress={() => void confirm(collectable.id)} />
          ) : disputable ? (
            <View style={styles.acts}>
              <View style={styles.grow}>
                <Button testID="details-no" label={tr('لم تصلني')} kind="soft" disabled={confirming} onPress={() => onDispute(ride)} />
              </View>
              <View style={styles.grow}>
                <Button testID="details-yes" label={tr('وصلتني')} kind="primary" busy={confirming} disabled={confirming} onPress={() => void confirm(disputable.id)} />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Row({ label, value, tone, strong = false }: { label: string; value: string; tone?: 'ok' | 'warn'; strong?: boolean }) {
  const ui = useUi();
  const color = tone === 'ok' ? ui.c.success : tone === 'warn' ? ui.c.warning : ui.c.text;
  return (
    <View style={styles.row}>
      <Txt v="label" color={strong ? ui.c.text : ui.c.muted} style={[styles.grow, strong ? styles.strong : null]}>
        {label}
      </Txt>
      <Txt color={color} style={[styles.value, strong ? styles.valueStrong : null]}>
        {value}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.lg },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xxl },
  map: { height: 168, borderRadius: radius.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  chip: { height: 28, paddingHorizontal: 11, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17 },
  fareRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  fare: { fontFamily: fonts.num, fontSize: 38, lineHeight: 48 },
  fareCur: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.md },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  dotTo: { borderRadius: 3 },
  strong: { fontFamily: fonts.bold },
  value: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 },
  valueStrong: { fontFamily: fonts.num, fontSize: 15, lineHeight: 21 },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  link: { alignSelf: 'center', paddingVertical: space.md, paddingHorizontal: space.lg },
  linkText: { fontFamily: fonts.semibold },
  foot: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.lg, paddingHorizontal: space.page, gap: space.md },
  acts: { flexDirection: 'row', gap: space.md },
});
