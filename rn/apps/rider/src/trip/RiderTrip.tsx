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

import { ApiError } from '@/api/client';
import { getRouteLine, requestRide } from '@/api/endpoints';
import type { Ride, RideEstimate } from '@/api/types';
import { noDestination } from '@/lib/hourly';
import { tr } from '@/lib/i18n';
import { buildOpenStyle } from '@/lib/open-map-style';
import { UNCONFIRMED_FLAG } from '@/lib/payment';
import { isFirstRide, useFirstRide } from '@/lib/first-ride';
import { useRide } from '@/lib/ride';
import { formatDistance, formatDuration } from '@/lib/utils';
import { carKey } from '@/taxo2/cars';

import { HeadRow } from '../home/HeadRow';
import { useCity } from '../home/useCity';
import { useMapOverlay } from '../map-overlay';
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
  /** اسمُ الوجهة كما اختارها حين طلب، **لتلك الرحلة وتلك النقطة وحدَهما**: عُدّلت الوجهةُ أو جاءت رحلةٌ أخرى ⇐ عنوانُ الخادم. و`null` لرحلةٍ وُجدت عند الفتح */
  rideName: RideName | null;
  unread: number;
  /** أُرسل الطلبُ وقَبِله الخادم — المسوّدةُ انتهت، والرحلةُ في `useRide` */
  onRequested: (name: RideName) => void;
  /** «الانتقال إلى الدفع» بعد رحلةٍ اكتملت */
  onPay: (rideId: string) => void;
  /** رحلةٌ لا شيءَ فيها يُدفع — إلى تقييمها */
  onRate: (rideId: string) => void;
  /** الرجوعُ من التذكرة إلى الرئيسيّة */
  onBack: () => void;
  /** «تعديل» الوجهة — يفتح لوحَ البحث */
  onEdit: () => void;
  onDraft: (next: TripDraft) => void;
  onAddStop: () => void;
  onEditPickup: () => void;
  onBooked: () => void;
  /** «اطلب من جديد» بعد خاتمةٍ بلا رحلة — بالنقطتين نفسِهما */
  onRetry: (draft: TripDraft) => void;
  /** «العب وأنت تنتظر» — في شاشة البحث، حيث مفتاحُ اللعبة مشتعل */
  onPlay?: () => void;
  /** طُويت الخاتمة — إلى الرئيسيّة */
  onClosed: () => void;
  onBell: () => void;
  onMe: () => void;
  /** يغيب حيث لا مكالمة: المفتاحُ مطفأ، أو لا وصلة، أو خارج الرحلة */
  onCall?: () => void;
  onMessage: () => void;
  /** رسائلُ الكابتن التي لم تُقرأ — تُعرض عدّاداً على زرّ «رسالة» */
  unreadMessages?: number;
}

/** الاسمُ الذي اختاره الراكب، ولأيِّ رحلةٍ وأيِّ نقطة */
export interface RideName {
  rideId: string;
  lat: number;
  lng: number;
  name: string;
}

/** بضعةُ أمتار — الخادمُ يقرّب الإحداثيَّ حين يكتبه */
const SAME_POINT = 0.0001;

function chosenName(name: RideName | null, ride: Ride): string | null {
  if (name === null || name.rideId !== ride.id) return null;
  const near = Math.abs(Number(ride.dropoff.lat) - name.lat) < SAME_POINT && Math.abs(Number(ride.dropoff.lng) - name.lng) < SAME_POINT;
  return near ? name.name : null;
}

export function RiderTrip({ draft, ride, rideName, unread, onRequested, onPay, onRate, onBack, onEdit, onDraft, onAddStop, onEditPickup, onBooked, onRetry, onClosed, onBell, onMe, onCall, onMessage, unreadMessages = 0, onPlay }: Props) {
  const ui = useUi();
  const app = useAppState();
  const overlay = useMapOverlay(true);
  const clearance = useBarClearance();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const { driverPing, refresh, setRide, closeOutcome } = useRide();

  // ——— طلبٌ جديدٌ بعد «لا كابتنة قريبة» — بمنطق الرئيسيّة الحاليّة (`acceptAnyDriver` · `widenSearch`) حرفاً: `no_driver_found`
  // نهائيّ فلا شيءَ يُستأنف، والسعرُ يُعاد حسابُه لأن الرحلة الجديدة رحلةٌ جديدة. **وضغطتان نداءٌ واحد.**
  const unconfirmedOn = app.feature(UNCONFIRMED_FLAG);
  const [retryError, setRetryError] = useState<string | null>(null);
  const resending = useRef(false);
  const resend = async (previous: Ride, widen: boolean) => {
    if (resending.current) return;
    resending.current = true;
    setRetryError(null);
    try {
      const created = await requestRide(
        widen
          ? {
              pickup: previous.pickup,
              dropoff: previous.dropoff,
              vehicle_category: previous.vehicle_category,
              pickup_address: previous.pickup_address,
              dropoff_address: previous.dropoff_address,
              // تفضيلُها هي كما طُلب — والدائرةُ أوسع بين الكابتنات وحدهنّ
              gender_preference: previous.gender_preference,
              stops: previous.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng, address: stop.address })),
              widen_search: true,
              // **ما رأته قبل الطلب هو ما يُعاد به** — الرحلةُ المجّانيّة لا تسقط بإعادة البحث (عيبٌ وُجد ٢٩/١٢: كانت 0 فصارت 2.23)
              first_ride: isFirstRide(previous) || undefined,
            }
          : {
              pickup: previous.pickup,
              dropoff: previous.dropoff,
              vehicle_category: previous.vehicle_category,
              pickup_address: previous.pickup_address,
              dropoff_address: previous.dropoff_address,
              gender_preference: 'any',
              stops: previous.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng, address: stop.address })),
              first_ride: isFirstRide(previous) || undefined,
              // بالطريقة التي أُرسلت مع الأولى — ما اختارته قبل دقائق لا تُسأل عنه ثانيةً، ومطفأً لا شيء
              payment_method: unconfirmedOn ? (previous.payment_method_hint ?? undefined) : undefined,
            },
      );
      closeOutcome(previous.id);
      setRide(created);
    } catch (caught) {
      setRetryError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسال الطلب'));
    } finally {
      resending.current = false;
    }
  };
  // **الرحلةُ الأولى من جديد** (`repeatFirstRide` في الرئيسيّة الحاليّة حرفاً): الطلبُ نفسُه بنقطتيه ومحطّاته وتفضيله — بالعرض، أو مدفوعاً
  // **والعرضُ باقٍ** (تكتبه الخلفية)
  const first = useFirstRide(app.user !== null, ride ? `${ride.id}:${ride.status}` : null).offer;
  const repeatFirst = async (previous: Ride, free: boolean) => {
    if (resending.current) return;
    resending.current = true;
    setRetryError(null);
    try {
      const created = await requestRide({
        pickup: previous.pickup,
        dropoff: previous.dropoff,
        vehicle_category: previous.vehicle_category,
        pickup_address: previous.pickup_address,
        dropoff_address: previous.dropoff_address,
        gender_preference: previous.gender_preference,
        stops: previous.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng, address: stop.address })),
        payment_method: unconfirmedOn ? (previous.payment_method_hint ?? undefined) : undefined,
        first_ride: free ? true : undefined,
      });
      closeOutcome(previous.id);
      setRide(created);
    } catch (caught) {
      setRetryError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسال الطلب'));
    } finally {
      resending.current = false;
    }
  };
  // «نوسّع البحث» للرحلة التي تُعاد بنفسها وحدَها: لا طرد ولا ساعات ولا لشخصٍ آخر، ولا مرّةً ثانية، ولا لمشتركة (موافقتُها لا تُنسخ)
  const canWiden =
    ride !== null && ride.ride_type === 'standard' && !ride.for_other && !ride.search_widened && !(Number(ride.share_discount_percent) > 0 || ride.share_group_id);

  const pickup = ride?.pickup ?? draft?.pickup ?? null;
  const dropoff = ride?.dropoff ?? draft?.dropoff ?? null;
  const city = useCity(app.user?.country_code, pickup, ui.french);

  // ——— التقديرُ الحاضر من التذكرة: المسافةُ والدقائقُ لشريط الوجهة، وخطُّ الطريق إن أرسله الخادم
  const [quote, setQuote] = useState<RideEstimate | null>(null);
  const onQuote = useCallback((estimate: RideEstimate | null) => setQuote(estimate), []);

  // ——— خطُّ طريق الرحلة بعد الطلب — من الخادم مرّةً لكلِّ رحلة (`/rides/{id}/route-line`)؛ ومسارٌ فارغٌ جوابٌ صحيح
  const rideId = ride?.id ?? null;
  // **والوجهةُ جزءٌ من المفتاح**: عُدّلت أثناء البحث أو الرحلة ⇐ خطٌّ جديد، ولا يبقى القديمُ مرسوماً إلى مكانٍ لا يُذهب إليه
  const lineKey = ride ? `${ride.id}:${ride.dropoff.lat},${ride.dropoff.lng}` : null;
  const [line, setLine] = useState<{ id: string; points: Line } | null>(null);
  // **ويُسأل ثانيةً حين يُقبل** (هواوي ٢٩/١٢): الخادمُ يكتب المسارَ مع القبول، فسؤالُه لحظةَ الطلب فارغٌ — وكانت الخريطةُ بلا خطٍّ إلى آخر الرحلة
  const taken = ride?.driver != null;
  useEffect(() => {
    if (rideId === null || lineKey === null) return undefined;
    let cancelled = false;
    getRouteLine(rideId)
      .then((answer) => {
        if (cancelled) return;
        const points = (answer.points ?? []).filter((point) => point.length >= 2).map((point) => [point[0], point[1]] as [number, number]);
        if (points.length >= 2) setLine({ id: lineKey, points });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [lineKey, rideId, taken]);

  const route = useMemo<Line | null>(() => {
    if (rideId !== null) return line !== null && line.id === lineKey ? line.points : null;
    const geometry = quote?.route_geometry ?? null;
    if (!geometry) return null;
    const points = geometry.filter((point) => point.length >= 2).map((point) => [point[0], point[1]] as [number, number]);
    return points.length >= 2 ? points : null;
  }, [line, lineKey, quote, rideId]);

  // ——— سيّارةُ الكابتن بموضعها المبثوث
  const driver = ride?.driver ?? null;
  const cars = useMemo<MapCar[]>(() => {
    if (ride === null || driver === null || driverPing === null) return [];
    return [{ id: driver.id, lat: driverPing.lat, lng: driverPing.lng, heading: driverPing.heading, car: carKey('', driver.vehicle?.category ?? ride.vehicle_category) }];
  }, [driver, driverPing, ride]);

  if (pickup === null || dropoff === null) return null;

  // **ساعاتٌ بلا وجهة**: نقطتان متطابقتان — لا دبّوسَ ولا «إلى»
  const bare = ride !== null ? ride.ride_type === 'hourly' && noDestination(ride) : draft?.noDestination === true;
  const name = (ride !== null ? chosenName(rideName, ride) : draft?.dropoffName) ?? ride?.dropoff_address ?? ui.pick('وجهتك', 'votre destination');
  const km = ride?.distance_km ?? quote?.distance_km ?? null;
  const minutes = ride?.duration_min ?? quote?.duration_min ?? null;
  const hourly = ride !== null ? ride.ride_type === 'hourly' : draft?.service === 'hourly';
  const sub = hourly ? tr('بالساعة') : [ride || draft?.pickupName ? null : ui.pick('من موقعك', 'Depuis votre position'), km !== null ? formatDistance(km) : null, minutes !== null ? formatDuration(minutes) : null].filter(Boolean).join(' · ');
  const searching = ride !== null && (ride.status === 'requested' || ride.status === 'searching');

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-trip">
      <OrangeHeader testID="trip-header">
        <HeadRow city={city} unread={unread} onBell={onBell} onMe={onMe} />
        {/* مكانُ الشريط المتدلّي: نصفُه فوق حافّة الرأس */}
        <View style={styles.underlap} />
      </OrangeHeader>

      <DestinationBar title={bare ? tr('بلا وجهة — تقولها للكابتن') : ui.pick(`إلى ${name}`, `Vers ${name}`)} sub={sub} onBack={ride === null ? onBack : undefined} onEdit={ride === null ? onEdit : undefined} />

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
            pin={bare ? null : { at: [dropoff.lng, dropoff.lat], label: name }}
            overlay={overlay}
            still
          />
        </View>

        {ride === null && draft !== null ? (
          <Confirm
            draft={draft}
            onQuote={onQuote}
            onPayDue={onPay}
            onDraft={onDraft}
            onAddStop={onAddStop}
            onEditPickup={onEditPickup}
            onBooked={onBooked}
            onRequested={(created) => {
              onRequested({ rideId: created.id, lat: Number(created.dropoff.lat), lng: Number(created.dropoff.lng), name: draft.dropoffName });
              setRide(created);
            }}
          />
        ) : ride !== null ? (
          <Tracking
            ride={ride}
            onPlay={onPlay}
            ping={driverPing}
            onChanged={() => {
              void refresh();
            }}
            // سعرُ الوجهة الجديدة وأزرارُ الطوارئ تُرسم تحت الشريط السفليّ — قِيس على S21 (2220): لمسةُ «تأكيد» أصابت «الرئيسية»
            onGrow={() => {
              setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 80);
            }}
            onClose={() => {
              closeOutcome(ride.id);
              onClosed();
            }}
            onRetry={() => {
              closeOutcome(ride.id);
              onRetry({
                pickup: ride.pickup,
                pickupName: ride.pickup_address ?? null,
                dropoff: ride.dropoff,
                dropoffName: name,
                dropoffAddress: ride.dropoff_address ?? null,
                category: ride.vehicle_category,
                // الطردُ والساعاتُ يعودان طرداً وساعاتٍ — بياناتُهما تُكتب من جديد (المستلمُ لا يُنسخ)
                service: ride.parcel_fetch ? 'fetch' : ride.ride_type === 'parcel' ? 'parcel' : ride.ride_type === 'hourly' ? 'hourly' : undefined,
                noDestination: bare,
              });
            }}
            onPay={() => onPay(ride.id)}
            onRate={() => onRate(ride.id)}
            onRepeatFirst={(free) => repeatFirst(ride, free)}
            busyMessage={first?.busy_message ?? null}
            onCall={onCall}
            onMessage={onMessage}
            unreadMessages={unreadMessages}
            // للرحلة العاديّة وحدَها (`Tracking` لا يعرض الخيارَين لطردٍ ولا لساعات)
            onAcceptAnyDriver={() => resend(ride, false)}
            onWidenSearch={canWiden ? () => resend(ride, true) : undefined}
            retryError={retryError}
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
