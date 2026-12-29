// **ما يزيد على شاشة المتابعة بحسب نوع الرحلة** — من `ParcelTrackT2` · `HourlyTrackT2` · `ForOtherTrackT2` · `NegotiationTrackT2` ·
// `DestinationChangeT2` · `EmergencyT2` الحاليّة، بنصوصها ونداءاتها. **والرحلةُ تُقرأ من صفّها لا من المفتاح**: ما طُلب يكمل ولو أُطفئ.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Share, StyleSheet, View } from 'react-native';
import { elevation, fonts, radius, space } from '@taxo/core';
import { Button, Field, type LineName, LineIcon, Press, SosPanel, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import {
  acceptCounter,
  changeHourlyPrepay,
  changeOffer,
  confirmDestination,
  createTrackLink,
  declineDestination,
  getNegotiation,
  pressEmergency,
  quoteDestination,
  rejectCounter,
  supportContacts,
} from '@/api/endpoints';
import type { DestinationChange, NegotiationState, Ride } from '@/api/types';
import { MINUTES, countOf } from '@/lib/arabic-count';
import { useBubbleAction } from '@/lib/bubble-actions';
import { DESTINATION_CHANGE_IN_RIDE_FLAG, DESTINATION_CHANGE_SEARCHING_FLAG, canChangeDestination } from '@/lib/destination-change';
import { payerLine, trackUrl } from '@/lib/for-other';
import { hoursLabel, useHourlyClock, clockText } from '@/lib/hourly';
import { tr } from '@/lib/i18n';
import { currencyLabel, digits, formatAmount, formatMoney } from '@/lib/utils';
import { VOICE_FLAG, VOICE_PHRASE_FLAG } from '@/lib/voice-input';

import { deviceFix } from '../home/useHome';
import { PlaceSearchAndMap } from '../order/PlaceSearchAndMap';
import { usePlaces } from '../places';
import { useAppState } from '../state';

/** سطرٌ بأيقونته داخل بطاقة */
function Line({ icon, text, strong }: { icon: LineName; text: string; strong?: boolean }) {
  const ui = useUi();
  return (
    <View style={styles.line}>
      <LineIcon name={icon} size={16} color={strong ? ui.c.accent : ui.c.muted} />
      <Txt color={strong ? undefined : ui.c.muted} style={strong ? styles.strong : styles.text}>
        {text}
      </Txt>
    </View>
  );
}

function Card({ children, testID }: { children: React.ReactNode; testID: string }) {
  const ui = useUi();
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, elevation: elevation.card }]} testID={testID}>
      {children}
    </View>
  );
}

function Failed({ text }: { text: string | null }) {
  const ui = useUi();
  return text ? (
    <Txt color={ui.c.danger} style={styles.text}>
      {text}
    </Txt>
  ) : null;
}

/** `onGrow`: ظهر تحت الشاشة ما يُضغط — صاحبُها يُنزل القائمةَ إليه */
export function TripExtras({ ride, onChanged, onGrow }: { ride: Ride; onChanged: () => void; onGrow?: () => void }) {
  const live = ride.status === 'accepted' || ride.status === 'arrived' || ride.status === 'in_progress' || ride.status === 'at_stop';
  return (
    <>
      <PauseNotice ride={ride} onChanged={onChanged} />
      <Stops ride={ride} onChanged={onChanged} />
      <ServiceInfo ride={ride} onChanged={onChanged} />
      {ride.status === 'searching' || ride.status === 'requested' ? <Negotiation ride={ride} onChanged={onChanged} /> : null}
      <ChangeDestination ride={ride} onChanged={onChanged} onGrow={onGrow} />
      {live ? <Emergency ride={ride} onGrow={onGrow} /> : null}
    </>
  );
}

/** **«العدّادُ يعمل ولماذا»** (`components/ride/PauseNotice.tsx`): الوقتُ يمشي هنا والمالُ من الخادم، والمهلةُ تُقال قبل أن تنتهي */
function PauseNotice({ ride, onChanged }: { ride: Ride; onChanged: () => void }) {
  const ui = useUi();
  const pause = ride.open_pause;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!pause) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
    // العدّادُ لوقفةٍ بعينها — والرحلةُ نفسُها تُبثّ في كلِّ إطار
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pause?.id]);
  const seconds = pause ? Math.max(0, Math.floor((now - new Date(pause.started_at).getTime()) / 1000)) : 0;
  const billing = pause ? seconds / 60 >= pause.free_minutes : false;
  // **المبلغُ يُحسب في الخادم حين تُسأل الرحلة** — وبلا سؤالٍ يبقى «0» والكابتنُ يرى رسماً (هاتفان ٢٧/١٢، 2234). فمتى انتهت المهلةُ يُسأل، ثمّ كلَّ نصف دقيقة
  const refresh = useRef(onChanged);
  refresh.current = onChanged;
  useEffect(() => {
    if (!billing) return undefined;
    refresh.current();
    const timer = setInterval(() => refresh.current(), 30_000);
    return () => clearInterval(timer);
  }, [billing, pause?.id]);
  if (!pause) return null;
  const free = pause.free_minutes;
  return (
    <Card testID="trip-pause">
      <Line strong icon="history" text={`${pause.kind === 'arrival' ? tr('الكابتن ينتظرك عند نقطة الانطلاق') : tr('الكابتن واقفٌ بطلبك')} · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`} />
      <Line
        icon="cash"
        text={`${billing ? tr('رسم الانتظار حتى الآن') : tr('أول {0} مجاناً', { 0: countOf(free, MINUTES, true) })} · ${formatAmount(ride.pause_charge, ride.currency)} ${currencyLabel(ride.currency)}`}
      />
      {pause.over_max ? (
        <Txt color={ui.c.warning} style={styles.text}>
          {tr('تجاوز الانتظارُ الحدَّ المسموح — العدّادُ ما زال يعمل، وللكابتن أن يُنهي الرحلة عند هذه النقطة.')}
        </Txt>
      ) : null}
    </Card>
  );
}

/** **محطّاتُه في الطريق** (أمرُ الجودة ٢٩/١٢: كان الراكبُ لا يراها بعد القبول) — ما مرّ وما بقي، والكابتنُ الواقفُ عندها الآن.
 *  الوقتُ يمشي هنا **والرسمُ من الخادم**: متى انتهت المهلةُ المجّانيّة يُسأل، ثمّ كلَّ نصف دقيقة — كعدّاد الوقفة */
function Stops({ ride, onChanged }: { ride: Ride; onChanged: () => void }) {
  const ui = useUi();
  const waiting = ride.stops.find((stop) => stop.arrived_at !== null && stop.resumed_at === null);
  const since = waiting?.arrived_at ?? null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  const seconds = since === null ? 0 : Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  const billing = since !== null && seconds / 60 >= ride.stop_free_minutes;
  const refresh = useRef(onChanged);
  refresh.current = onChanged;
  useEffect(() => {
    if (!billing) return undefined;
    refresh.current();
    const timer = setInterval(() => refresh.current(), 30_000);
    return () => clearInterval(timer);
  }, [billing, since]);
  if (ride.stops.length === 0) return null;
  return (
    <Card testID="trip-stops-progress">
      {ride.stops.map((stop) => {
        const passed = stop.resumed_at !== null;
        const name = stop.address ?? tr('محطة {0}', { 0: digits(String(stop.sequence)) });
        const state = passed ? ui.pick('مررتَ بها', 'passé') : stop === waiting ? ui.pick('أنتم فيها الآن', 'vous y êtes') : null;
        return <Line key={stop.id} strong={stop === waiting} icon={passed ? 'check' : 'pin'} text={`${digits(String(stop.sequence))}. ${name}${state ? ` · ${state}` : ''}`} />;
      })}
      {waiting ? (
        <Line
          icon="cash"
          text={`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} · ${
            billing ? `${tr('رسم الانتظار حتى الآن')} · ${formatAmount(ride.waiting_charge, ride.currency)} ${currencyLabel(ride.currency)}` : tr('أول {0} مجاناً', { 0: countOf(ride.stop_free_minutes, MINUTES, true) })
          }`}
        />
      ) : null}
    </Card>
  );
}

function ServiceInfo({ ride, onChanged }: { ride: Ride; onChanged: () => void }) {
  const app = useAppState();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clock = useHourlyClock(ride.ride_type === 'hourly' ? ride.started_at : null, ride.hourly_hours);

  if (ride.ride_type === 'parcel') {
    if (!ride.recipient_name && ride.payer !== 'recipient_cash') return null;
    return (
      <Card testID="trip-parcel-info">
        {ride.recipient_name ? <Line strong icon="account" text={`${ride.parcel_fetch ? tr('من:') : tr('إلى:')} ${ride.recipient_name}`} /> : null}
        {ride.recipient_address ? <Line icon="pin" text={ride.recipient_address} /> : null}
        {ride.parcel_fetch && ride.parcel_item ? <Line icon="empty" text={`${tr('الغرض:')} ${ride.parcel_item}`} /> : null}
        {ride.payer === 'recipient_cash' ? <Line icon="cash" text={payerLine('recipient_cash', null)} /> : null}
      </Card>
    );
  }

  if (ride.ride_type === 'hourly' && ride.hourly_hours !== null) {
    const before = ride.status === 'requested' || ride.status === 'searching' || ride.status === 'accepted' || ride.status === 'arrived';
    const cash = ride.hourly_prepay_method === 'cash';
    const swap = async () => {
      setBusy(true);
      setError(null);
      try {
        await changeHourlyPrepay(ride.id, cash ? 'wallet' : 'cash');
        onChanged();
      } catch (caught) {
        setError(caught instanceof ApiError ? caught.message : tr('تعذّر الحفظ'));
      } finally {
        setBusy(false);
      }
    };
    return (
      <Card testID="trip-hourly-info">
        <Line strong icon="history" text={`${tr('بالساعة')} · ${hoursLabel(ride.hourly_hours)}${ride.hourly_included_km !== null ? tr(' · حتى {0} كم', { 0: ride.hourly_included_km }) : ''}`} />
        {clock ? <Line strong icon="history" text={clock.left > 0 ? `${tr('الوقتُ الباقي')} ${digits(clockText(clock.left))}` : `${tr('وقتٌ زائد')} · ${digits(String(clock.over))} ${tr('د')}`} /> : null}
        {before && ride.hourly_prepay_method ? (
          <>
            <Line icon={cash ? 'cash' : 'wallet'} text={cash ? tr('تدفع الساعاتِ المحجوزة نقداً للكابتن عند البدء') : tr('تُدفع الساعاتُ المحجوزة من محفظتك عند البدء')} />
            <Button testID="trip-hourly-swap" label={cash ? tr('ادفعها من المحفظة بدل النقد') : tr('ادفع الساعاتِ نقداً بدل المحفظة')} kind="ghost" size="md" busy={busy} onPress={swap} />
          </>
        ) : null}
        <Failed text={error} />
      </Card>
    );
  }

  if (ride.for_other) {
    const share = async () => {
      setBusy(true);
      setError(null);
      try {
        const { token } = await createTrackLink(ride.id);
        const url = trackUrl(token);
        if (url !== null) await Share.share({ message: tr('تابع رحلتك مع TAXO: {0}', { 0: url }) });
      } catch (caught) {
        setError(caught instanceof ApiError ? caught.message : tr('تعذّر إنشاء رابط التتبّع'));
      } finally {
        setBusy(false);
      }
    };
    return (
      <Card testID="trip-for-other-info">
        {ride.passenger_name ? <Line strong icon="account" text={`${tr('الراكب:')} ${ride.passenger_name}`} /> : null}
        <Line icon={ride.payer === 'passenger_cash' ? 'cash' : 'wallet'} text={payerLine(ride.payer, app.country)} />
        {trackUrl('x') !== null ? <Button testID="trip-track-link" label={tr('شارك رابط التتبّع')} kind="ghost" size="md" icon="share" busy={busy} onPress={share} /> : null}
        <Failed text={error} />
      </Card>
    );
  }
  return null;
}

/** ثوانٍ باقيةٌ من مهلةٍ وصلت من الخادم — وقتٌ يُعدّ لا مالٌ يُحسب */
function useCountdown(seconds: number | null, key: string | null): number | null {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    if (seconds === null) return undefined;
    const started = Date.now();
    const timer = setInterval(() => setLeft(Math.max(0, seconds - Math.floor((Date.now() - started) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [seconds, key]);
  return left;
}

/** **«تفاوض» أثناء البحث** — العرضُ المقابلُ بقبوله ورفضه، وتغييرُ العرض. الحالُ من الخادم: عند الحدث وكلَّ أربع ثوانٍ */
function Negotiation({ ride, onChanged }: { ride: Ride; onChanged: () => void }) {
  const [state, setState] = useState<NegotiationState | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const on = Boolean(ride.negotiated_fare);
  const load = useCallback(() => {
    getNegotiation(ride.id)
      .then(setState)
      .catch(() => undefined);
  }, [ride.id]);
  useEffect(() => {
    if (!on) return undefined;
    load();
    const timer = setInterval(load, 4000);
    window.addEventListener('taxo:fare-counter', load);
    return () => {
      clearInterval(timer);
      window.removeEventListener('taxo:fare-counter', load);
    };
  }, [load, on]);
  const counter = state?.counter ?? null;
  const left = useCountdown(counter?.expires_in_seconds ?? null, counter?.amount ?? null);
  if (!on) return null;
  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
      setEditing(null);
      onChanged();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسال الجواب'));
    }
    load();
  };
  return (
    <Card testID="trip-negotiation">
      {counter && left !== 0 ? (
        <>
          <Line strong icon="offers" text={`${tr('{0} يعرض', { 0: counter.driver.name || tr('كابتن') })} ${formatMoney(counter.amount, ride.currency)}`} />
          <Txt style={styles.text}>
            {[counter.driver.vehicle, counter.driver.color, counter.driver.rating ? `★ ${counter.driver.rating}` : null].filter(Boolean).join(' · ')}
            {left !== null ? tr(' · يبقى {0} ث', { 0: left }) : ''}
          </Txt>
          <Button testID="trip-counter-accept" label={`${tr('اقبل')} ${formatMoney(counter.amount, ride.currency)}`} kind="primary" size="md" onPress={() => run(() => acceptCounter(ride.id))} />
          <Button testID="trip-counter-reject" label={tr('ارفض — كابتنٌ آخر بعرضي')} kind="ghost" size="md" onPress={() => run(() => rejectCounter(ride.id))} />
        </>
      ) : null}
      {editing === null ? (
        <Button testID="trip-offer-change" label={tr('غيّر عرضك')} kind="ghost" size="md" onPress={() => setEditing(state?.offer ?? '')} />
      ) : (
        <>
          <Field testID="trip-offer-input" label={tr('عرضك الجديد — يبدأ البحثُ من جديد')} value={editing} keyboardType="decimal-pad" onChangeText={(text) => setEditing(text.trim())} />
          <Button testID="trip-offer-send" label={tr('أرسل')} kind="primary" size="md" disabled={editing === ''} onPress={() => run(() => changeOffer(ride.id, editing))} />
        </>
      )}
      <Failed text={error} />
    </Card>
  );
}

/** **«تعديل الوجهة»** — السعرُ أوّلاً ولا يتغيّر شيءٌ قبل «تأكيد»؛ والزرُّ حيث يسمح نوعُ الرحلة ومفتاحُ طورها وحدَه */
function ChangeDestination({ ride, onChanged, onGrow }: { ride: Ride; onChanged: () => void; onGrow?: () => void }) {
  const ui = useUi();
  const app = useAppState();
  const { places, recents, refresh } = usePlaces();
  const searchingOn = app.feature(DESTINATION_CHANGE_SEARCHING_FLAG);
  const inRide = app.feature(DESTINATION_CHANGE_IN_RIDE_FLAG);
  const [searching, setSearching] = useState(false);
  const [quote, setQuote] = useState<DestinationChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = useCountdown(quote?.expires_in_seconds ?? null, quote?.id ?? null);
  const allowed = canChangeDestination(ride, { searching: searchingOn, inRide });
  useBubbleAction('edit_destination', () => setSearching(true), allowed && ride.status === 'in_progress');
  useEffect(() => {
    if (!allowed) setQuote(null);
  }, [allowed]);
  if (!allowed) return null;
  const expired = quote !== null && left !== null && left <= 0;
  const money = (amount: string, currency: string) => `${formatAmount(amount, currency)} ${currencyLabel(currency)}`;
  return (
    <Card testID="trip-destination-change">
      {quote ? (
        <>
          <Line strong icon="pin" text={`${tr('الوجهة الجديدة')} · ${quote.new_address ?? tr('نقطة على الخريطة')}`} />
          <Txt style={styles.text}>{`${tr('السعر الحالي')} ${money(quote.old_fare, quote.currency)}`}</Txt>
          <Txt style={styles.strong} testID="trip-destination-fare">{`${tr('السعر الجديد')} ${money(quote.fare, quote.currency)}`}</Txt>
          <Txt color={ui.c.muted} style={styles.text}>
            {expired
              ? tr('انتهت صلاحية السعر — اختر الوجهة مرة أخرى')
              : quote.phase === 'in_ride'
                ? tr('السعر الجديد = ما قطعته حتى الآن + الطريق إلى الوجهة الجديدة. لا يتغيّر شيء حتى تضغط «تأكيد».')
                : tr('لا يتغيّر شيء حتى تضغط «تأكيد».')}
          </Txt>
          <Button
            testID="trip-destination-confirm"
            label={busy ? tr('جارٍ التأكيد…') : tr('تأكيد')}
            kind="primary"
            size="md"
            busy={busy}
            disabled={expired}
            onPress={async () => {
              setBusy(true);
              setError(null);
              try {
                await confirmDestination(ride.id, quote.id);
                setQuote(null);
                onChanged();
              } catch (caught) {
                setError(caught instanceof ApiError ? caught.message : tr('تعذّر التأكيد — تحقّق من الاتصال ثم اضغط «تأكيد» مرة أخرى'));
                if (caught instanceof ApiError && caught.status === 409) setQuote(null);
              } finally {
                setBusy(false);
              }
            }}
          />
          <Button
            testID="trip-destination-cancel"
            label={tr('إلغاء')}
            kind="ghost"
            size="md"
            onPress={() => {
              setQuote(null);
              setError(null);
              void declineDestination(ride.id, quote.id).catch(() => undefined);
            }}
          />
        </>
      ) : (
        <Button testID="trip-destination-edit" label={ui.pick('تعديل الوجهة', 'Modifier la destination')} kind="ghost" size="md" icon="pin" busy={busy} onPress={() => setSearching(true)} />
      )}
      <Failed text={error} />
      <PlaceSearchAndMap
        center={ride.dropoff}
        open={searching}
        onClose={() => setSearching(false)}
        title={tr('إلى أين الآن؟')}
        country={ride.country_code}
        userId={app.user?.id}
        near={ride.dropoff}
        mapToken={app.config?.providers.mapbox?.public_token ?? null}
        ownPlaces={app.feature('map_places_enabled')}
        voice={app.feature(VOICE_FLAG)}
        voicePhrase={app.feature(VOICE_PHRASE_FLAG)}
        places={places}
        recents={recents}
        onPlacesChanged={refresh}
        onPick={(place) => {
          setBusy(true);
          setError(null);
          quoteDestination(ride.id, { lat: place.coordinates.lat, lng: place.coordinates.lng, address: place.address || place.name || null })
            .then((next) => {
              setQuote(next);
              onGrow?.();
            })
            .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر حساب السعر الجديد — حاول مرة أخرى')))
            .finally(() => setBusy(false));
        }}
      />
    </Card>
  );
}

function Emergency({ ride, onGrow }: { ride: Ride; onGrow?: () => void }) {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  useBubbleAction('emergency', () => setOpen(true));
  // أزرارُها تُرسم تحت الشريط السفليّ: تُنزل القائمةُ إليها لحظةَ تُفتح
  const grow = useRef(onGrow);
  grow.current = onGrow;
  useEffect(() => {
    if (open) grow.current?.();
  }, [open]);
  useEffect(() => {
    if (!open || number !== null) return;
    supportContacts(ride.country_code)
      .then((row) => setNumber(row.emergency_number))
      .catch(() => undefined);
  }, [open, number, ride.country_code]);
  const alert = async () => {
    setState('sending');
    setError(null);
    try {
      const spot = await Promise.race([deviceFix(), new Promise<null>((resolve) => setTimeout(() => resolve(null), 3_000))]);
      const sent = await pressEmergency({ app: 'rider', ride_id: ride.id, ...(spot ?? {}) });
      if (sent.emergency_number) setNumber(sent.emergency_number);
      setState('sent');
    } catch (caught) {
      setState('idle');
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسال التنبيه — اتّصل بالطوارئ مباشرة'));
    }
  };
  return (
    <SosPanel
      open={open}
      onToggle={() => setOpen((value) => !value)}
      state={state}
      number={number}
      error={error}
      onAlert={() => void alert()}
      onCall={() => void Linking.openURL(`tel:${number}`).catch(() => undefined)}
      texts={{ title: tr('طوارئ'), alert: tr('نبّه فريق TAXO الآن'), sending: tr('يُرسل…'), sent: tr('وصل التنبيه — فريق TAXO يتابع رحلتك الآن.'), call: tr('اتّصل بالطوارئ') }}
    />
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 10, borderRadius: radius.field, padding: space.xl, gap: space.md },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  strong: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  text: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 19 },
});
