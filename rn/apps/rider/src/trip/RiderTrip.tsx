// **شاشةُ الرحلة** — لوحة ج من `confirm` حتى الخاتمة، في مكان الرئيسيّة: صفُّ الرأس نفسُه (والبطلُ مطويّ)، شريطُ الوجهة يتدلّى
// مكانَ «إلى أين؟»، بطاقةُ خريطةٍ **واحدةٌ تبقى مركَّبةً بين الحالات** (الانطلاقُ نقطةً، الوجهةُ دبّوساً باسمه، خطُّ الطريق بعد
// الطلب، وسيّارةُ الكابتن بموضعها الحيّ)، وتحتها لوحُ الحالة: التذكرة ⇐ البحث ⇐ الكابتن ⇐ الخاتمة. **والشريطُ السفليُّ ظاهرٌ
// في كلِّها** كما في اللوحة.
//
// الحالةُ تُشتقّ ولا تُخزَّن: رحلةٌ في `useRide` ⇒ المتابعة (حتى تُطوى خاتمتُها)، وإلا مسوّدةٌ ⇒ التذكرة.

import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { elevation, radius, space } from '@taxo/core';
import { LiveMap, type MapCar, OrangeHeader, useBarClearance, useUi } from '@taxo/ui';

import { getRouteLine } from '@/api/endpoints';
import type { Ride, RideEstimate } from '@/api/types';
import { buildOpenStyle } from '@/lib/open-map-style';
import { useRide } from '@/lib/ride';
import { formatDistance, formatDuration } from '@/lib/utils';
import { carKey } from '@/taxo2/cars';

import { HeadRow } from '../home/HeadRow';
import { useCity } from '../home/useCity';
import { useAppState } from '../state';
import { Confirm } from './Confirm';
import { DestinationBar } from './DestinationBar';
import { Tracking } from './Tracking';
import type { TripDraft } from './types';

type Line = readonly (readonly [number, number])[];

interface Props {
  /** ما اختاره قبل الطلب — و`null` حين الشاشةُ لرحلةٍ قائمةٍ وُجدت عند الفتح */
  draft: TripDraft | null;
  /** الرحلةُ المعروضة (قائمةٌ أو خاتمةٌ لم تُطوَ) — و`null` قبل الطلب */
  ride: Ride | null;
  /** اسمُ الوجهة كما اختارها حين طلب — يبقى عنواناً للرحلة؛ و`null` لرحلةٍ وُجدت عند الفتح (فعنوانُها ما كتبه الخادم) */
  rideName: string | null;
  unread: number;
  /** أُرسل الطلبُ وقَبِله الخادم — المسوّدةُ انتهت، والرحلةُ في `useRide` */
  onRequested: (name: string) => void;
  /** «الانتقال إلى الدفع» بعد رحلةٍ اكتملت */
  onPay: (rideId: string) => void;
  /** الرجوعُ من التذكرة إلى الرئيسيّة */
  onBack: () => void;
  /** «تعديل» الوجهة — يفتح لوحَ البحث */
  onEdit: () => void;
  /** «اطلب من جديد» بعد خاتمةٍ بلا رحلة — بالنقطتين نفسِهما */
  onRetry: (draft: TripDraft) => void;
  /** طُويت الخاتمة — إلى الرئيسيّة */
  onClosed: () => void;
  onBell: () => void;
  onMe: () => void;
  onCall: () => void;
  onMessage: () => void;
}

export function RiderTrip({ draft, ride, rideName, unread, onRequested, onPay, onBack, onEdit, onRetry, onClosed, onBell, onMe, onCall, onMessage }: Props) {
  const ui = useUi();
  const app = useAppState();
  const clearance = useBarClearance();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const { driverPing, refresh, setRide, closeOutcome } = useRide();

  const pickup = ride?.pickup ?? draft?.pickup ?? null;
  const dropoff = ride?.dropoff ?? draft?.dropoff ?? null;
  const city = useCity(app.user?.country_code, pickup, ui.french);

  // ——— التقديرُ الحاضر من التذكرة: المسافةُ والدقائقُ لشريط الوجهة، وخطُّ الطريق إن أرسله الخادم
  const [quote, setQuote] = useState<RideEstimate | null>(null);
  const onQuote = useCallback((estimate: RideEstimate | null) => setQuote(estimate), []);

  // ——— خطُّ طريق الرحلة بعد الطلب — من الخادم مرّةً لكلِّ رحلة (`/rides/{id}/route-line`)؛ ومسارٌ فارغٌ جوابٌ صحيح
  const rideId = ride?.id ?? null;
  const [line, setLine] = useState<{ id: string; points: Line } | null>(null);
  useEffect(() => {
    if (rideId === null) return undefined;
    let cancelled = false;
    getRouteLine(rideId)
      .then((answer) => {
        if (cancelled) return;
        const points = (answer.points ?? []).filter((point) => point.length >= 2).map((point) => [point[0], point[1]] as [number, number]);
        if (points.length >= 2) setLine({ id: rideId, points });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [rideId]);

  const route = useMemo<Line | null>(() => {
    if (rideId !== null) return line !== null && line.id === rideId ? line.points : null;
    const geometry = quote?.route_geometry ?? null;
    if (!geometry) return null;
    const points = geometry.filter((point) => point.length >= 2).map((point) => [point[0], point[1]] as [number, number]);
    return points.length >= 2 ? points : null;
  }, [line, quote, rideId]);

  // ——— سيّارةُ الكابتن بموضعها المبثوث
  const driver = ride?.driver ?? null;
  const cars = useMemo<MapCar[]>(() => {
    if (ride === null || driver === null || driverPing === null) return [];
    return [{ id: driver.id, lat: driverPing.lat, lng: driverPing.lng, heading: driverPing.heading, car: carKey('', driver.vehicle?.category ?? ride.vehicle_category) }];
  }, [driver, driverPing, ride]);

  if (pickup === null || dropoff === null) return null;

  const name = (ride !== null ? rideName : draft?.dropoffName) ?? ride?.dropoff_address ?? ui.pick('وجهتك', 'votre destination');
  const km = ride?.distance_km ?? quote?.distance_km ?? null;
  const minutes = ride?.duration_min ?? quote?.duration_min ?? null;
  const sub = [ui.pick('من موقعك', 'Depuis votre position'), km !== null ? formatDistance(km) : null, minutes !== null ? formatDuration(minutes) : null].filter(Boolean).join(' · ');
  const searching = ride !== null && (ride.status === 'requested' || ride.status === 'searching');

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-trip">
      <OrangeHeader testID="trip-header">
        <HeadRow city={city} unread={unread} onBell={onBell} onMe={onMe} />
        {/* مكانُ الشريط المتدلّي: نصفُه فوق حافّة الرأس */}
        <View style={styles.underlap} />
      </OrangeHeader>

      <DestinationBar title={ui.pick(`إلى ${name}`, `Vers ${name}`)} sub={sub} onBack={ride === null ? onBack : undefined} onEdit={ride === null ? onEdit : undefined} />

      <ScrollView
        ref={scroller}
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: clearance }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        // التذكرةُ إن طالت (خطأُ الطلب، رمزُ العرض) نزل زرُّ الطلب تحت الشريط — قِيس على S21 (2079). فتُتبع نهايتُها: الزرُّ يبقى ظاهراً
        onContentSizeChange={() => {
          if (ride === null) scroller.current?.scrollToEnd({ animated: true });
        }}
      >
        <View style={[styles.mapCard, { backgroundColor: ui.c.sunken, elevation: elevation.card }]} testID="trip-map">
          <LiveMap
            buildStyle={buildOpenStyle}
            center={[pickup.lng, pickup.lat]}
            cars={cars}
            me={[pickup.lng, pickup.lat]}
            pulse={searching}
            route={route}
            pin={{ at: [dropoff.lng, dropoff.lat], label: name }}
            still
          />
        </View>

        {ride === null && draft !== null ? (
          <Confirm
            draft={draft}
            onQuote={onQuote}
            onPayDue={onPay}
            onRequested={(created) => {
              onRequested(draft.dropoffName);
              setRide(created);
            }}
          />
        ) : ride !== null ? (
          <Tracking
            ride={ride}
            ping={driverPing}
            onChanged={() => {
              void refresh();
            }}
            onClose={() => {
              closeOutcome(ride.id);
              onClosed();
            }}
            onRetry={() => {
              closeOutcome(ride.id);
              onRetry({
                pickup: ride.pickup,
                dropoff: ride.dropoff,
                dropoffName: name,
                dropoffAddress: ride.dropoff_address ?? null,
                category: ride.vehicle_category,
              });
            }}
            onPay={() => onPay(ride.id)}
            onCall={onCall}
            onMessage={onMessage}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // `.wb.sub{margin-top:8px}`: الشريطُ ٨ تحت صفِّ الرأس وحافّةُ الرأس تمرّ بمنتصفه (٣٠) — والرأسُ يحشو أسفلَه ١٦
  underlap: { height: 22 },
  scroll: { flex: 1 },
  // المحتوى يملأ الشاشة: الخريطةُ تأخذ ما بقي (ولا تنزل عن حدِّها)، واللوحُ بمقاسه
  content: { flexGrow: 1, paddingHorizontal: space.page, paddingTop: space.lg },
  mapCard: { flexGrow: 1, flexBasis: 150, minHeight: 150, borderRadius: radius.card, overflow: 'hidden' },
});
