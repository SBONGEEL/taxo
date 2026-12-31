// **ما يزيد على بطاقة الرحلة بحسب نوعها** — من `screens/t2/ParcelT2` · `ForOtherT2` · `HourlyT2` · `RidePrefsT2` و`EmergencyT2`
// الحاليّة، بنصوصها ونداءاتها: الطرفُ الآخر وزرُّ اتّصاله، تفضيلاتُ الراكب، ساعةُ «بالساعة» ونقدُها، «ارفض الطرد»، والطوارئ.
// **كلُّ مبلغٍ من الخادم كما هو.**

import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { fonts, space } from '@taxo/core';
import { Button, Face, LineIcon, Press, Sheet, SosPanel, Txt, useUi } from '@taxo/ui';

import { ApiError, api } from '@/api/client';
import { confirmPayment, getRidePayments, pressEmergency, reportRiderPhoto, supportContacts } from '@/api/endpoints';
import type { CountryCode, Payment, Ride } from '@/api/types';
import { tr } from '@/lib/i18n';
import { currencyLabel, digits, formatAmount } from '@/lib/utils';

const SOFT = 'rgba(255,255,255,0.74)';

/** تفتحه «طوارئ» من قائمة الزرّ العائم — ولا رحلةَ ⇐ لا صفَّ ولا أثر */
export const EMERGENCY_EVENT = 'taxo:emergency-open';

/** **صورةُ الراكب** (`components/ride/RiderAvatar.tsx`) — من باب الرحلة لكابتنها وحدَه، ولمسُها يكبّرها وفيها بلاغٌ يحجبها فوراً عن
 *  الجميع. **ولا تُعرض في الطرد ولا في رحلةٍ لغير صاحبها**: صورةُ المرسل ليست وجهَ أحدٍ في السيارة */
export function RiderRow({ ride }: { ride: Ride }) {
  const ui = useUi();
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (ride.for_other || ride.ride_type === 'parcel') return null;
  const photo = () => api.blob(`/rides/${ride.id}/rider/photo`);
  const id = `${ride.id}-${round}`;
  const close = () => {
    setOpen(false);
    setAsking(false);
    setError(null);
  };
  const report = async () => {
    setError(null);
    try {
      await reportRiderPhoto(ride.id);
      // البابُ نفسُه يردّ الحرفَ بعد البلاغ — تُسأل ثانيةً ويُعرض ما وصل
      setRound((value) => value + 1);
      close();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسال البلاغ'));
    }
  };
  return (
    <View style={styles.row} testID="trip-rider">
      <Press testID="trip-rider-face" label={tr('صورة الراكب')} onPress={() => setOpen(true)}>
        <Face id={id} load={photo} size={46} background="rgba(255,255,255,0.14)" color="#FFFFFF" />
      </Press>
      <Txt color="#FFFFFF" style={[styles.title, styles.grow]}>
        {tr('راكب TAXO')}
      </Txt>
      <Sheet urgent open={open} onClose={close} title={tr('صورة الراكب')} testID="trip-rider-sheet">
        <View style={styles.sheet}>
          <Face id={`${id}-big`} load={photo} size={170} background={ui.c.sunken} color={ui.c.text} style={styles.bigFace} testID="trip-rider-big" />
          {error ? <Txt color={ui.c.danger}>{error}</Txt> : null}
          {asking ? (
            <>
              <Txt color={ui.c.warning}>{tr('ستُحجب صورةُ هذا الراكب فوراً عن الجميع، ويُعرض البلاغُ على مشرفٍ يفصل فيه. ولا يُلغى البلاغُ بعد إرساله.')}</Txt>
              <Button testID="trip-rider-report-yes" label={tr('تأكيد البلاغ')} kind="danger" size="md" onPress={report} />
              <Button testID="trip-rider-report-no" label={tr('تراجع')} kind="ghost" size="md" onPress={() => setAsking(false)} />
            </>
          ) : (
            <Button testID="trip-rider-report" label={tr('بلّغ عن هذه الصورة')} kind="ghost" size="md" onPress={() => setAsking(true)} />
          )}
        </View>
      </Sheet>
    </View>
  );
}

/** **الطرفُ الآخر**: مستلمُ الطرد أو مُسلِّمُ الغرض، أو الراكبُ الفعليّ في رحلةٍ لغير صاحبها — باسمه وعنوانه ورقمه من القبول حتى
 *  الانتهاء (الخادمُ لا ينشرها بعده) */
export function PartyRow({ ride }: { ride: Ride }) {
  const ui = useUi();
  const parcel = ride.ride_type === 'parcel' && ride.recipient_name !== null;
  const name = parcel ? ride.recipient_name : ride.for_other ? ride.passenger_name : null;
  if (!name) return null;
  const phone = parcel ? ride.recipient_phone : ride.passenger_phone;
  const label = parcel ? (ride.parcel_fetch ? tr('يسلّمك') : tr('المستلم')) : tr('الراكب:').replace(':', '');
  const call = parcel ? (ride.parcel_fetch ? tr('اتصل بمن يسلّمك الغرض') : tr('اتصل بالمستلم')) : tr('اتصل بالراكب');
  const lines = parcel ? [ride.recipient_address, ride.parcel_fetch ? ride.parcel_item : null].filter((line): line is string => Boolean(line)) : [];
  return (
    <View style={styles.row} testID="trip-party">
      <View style={styles.grow}>
        <Txt color="#FFFFFF" style={styles.title}>{`${label}: ${name}`}</Txt>
        {lines.map((line) => (
          <Txt key={line} color={SOFT} style={styles.line}>
            {line}
          </Txt>
        ))}
      </View>
      {phone ? (
        <Press testID="trip-party-call" onPress={() => void Linking.openURL(`tel:${phone}`).catch(() => undefined)} label={call} style={[styles.call, { backgroundColor: ui.c.brand }]}>
          <LineIcon name="phone" size={19} color={ui.c.onBrand} />
        </Press>
      ) : null}
    </View>
  );
}

/** **تفضيلاتُ الراكب** — لقطةٌ من لحظة الطلب؛ وبلا تفضيلاتٍ لا شيء */
export function PrefsRow({ ride }: { ride: Pick<Ride, 'preferences'> }) {
  const prefs = ride.preferences;
  if (!prefs || (prefs.items.length === 0 && !prefs.note)) return null;
  return (
    <View style={styles.block} testID="trip-prefs">
      <Txt color={SOFT} style={styles.line}>
        {tr('تفضيلاتُ الراكب')}
      </Txt>
      <Txt color="#FFFFFF" style={styles.title}>
        {[...prefs.items.map((item) => tr(item.label)), prefs.note].filter(Boolean).join(' · ')}
      </Txt>
    </View>
  );
}

export function hoursLabel(count: number): string {
  if (count === 1) return tr('ساعة واحدة');
  if (count === 2) return tr('ساعتان');
  if (count <= 10) return tr('{0} ساعات', { 0: digits(count) });
  return tr('{0} ساعة', { 0: digits(count) });
}

function clock(seconds: number): string {
  const two = (value: number) => String(value).padStart(2, '0');
  const h = Math.floor(seconds / 3600);
  return h > 0 ? `${h}:${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}` : `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}

/** **«بالساعة»** — قبل البدء: الساعاتُ وكيلومتراتُها ومن أين يُدفع المحجوز؛ وأثناءها الباقي ثمّ «وقتٌ زائد» */
export function HourlyStrip({ ride }: { ride: Ride }) {
  const hours = ride.ride_type === 'hourly' ? ride.hourly_hours : null;
  const started = hours !== null && ride.started_at !== null ? Date.parse(ride.started_at) : Number.NaN;
  const running = !Number.isNaN(started);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  if (hours === null) return null;
  const left = running ? Math.round((started + hours * 3_600_000 - now) / 1000) : 0;
  const km = ride.hourly_included_km !== null ? digits(ride.hourly_included_km) : null;
  return (
    <View style={[styles.block, running && left <= 0 ? styles.warn : null]} testID="trip-hourly">
      {running ? (
        <>
          <Txt color="#FFFFFF" style={styles.title}>
            {left > 0 ? `${tr('الوقتُ الباقي')} ${digits(clock(left))} / ${hoursLabel(hours)}` : `${tr('وقتٌ زائد ·')} ${digits(Math.floor(-left / 60))} ${tr('د')}`}
          </Txt>
          {km ? (
            <Txt color={SOFT} style={styles.line}>
              {`${tr('الكيلومترات المشمولة:')} ${km}`}
            </Txt>
          ) : null}
          {left > 0 ? null : (
            <Txt color="#FFD2A8" style={styles.line}>
              {tr('ما زاد على الساعات يُحسب على الراكب بالتعرفة العاديّة عند الإنهاء.')}
            </Txt>
          )}
        </>
      ) : (
        <>
          <Txt color="#FFFFFF" style={styles.title}>
            {`${tr('بالساعة')} · ${hoursLabel(hours)}${km ? tr(' · حتى {0} كم', { 0: km }) : ''}`}
          </Txt>
          <Txt color={SOFT} style={styles.line}>
            {ride.hourly_prepay_method === 'cash' ? tr('تستلم الساعاتِ المحجوزة نقداً عند البدء') : tr('تُدفع الساعاتُ المحجوزة من محفظة الراكب عند البدء')}
          </Txt>
        </>
      )}
    </View>
  );
}

/** **نقدُ الساعات المحجوزة** — دفعةٌ معلَّقةٌ فتحها البدءُ، تُقرأ من دفعات الرحلة وتُؤكَّد بباب الكاش القائم */
export function HourlyCash({ ride }: { ride: Ride }) {
  const ui = useUi();
  const due = ride.ride_type === 'hourly' && ride.hourly_prepay_method === 'cash' && (ride.status === 'in_progress' || ride.status === 'at_stop');
  const [pending, setPending] = useState<Payment | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!due) {
      setPending(null);
      return undefined;
    }
    let live = true;
    getRidePayments(ride.id)
      .then((state) => {
        if (live) setPending(state.payments.find((row) => row.method === 'cash' && row.status === 'pending') ?? null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [due, ride.id]);
  if (!due || !pending) return null;
  const amount = `${formatAmount(pending.amount, pending.currency)} ${currencyLabel(pending.currency)}`;
  return (
    <View style={styles.block} testID="trip-hourly-cash">
      <Txt color="#FFFFFF" style={styles.title}>{`${tr('استلم')} ${amount} ${tr('نقداً — الساعاتُ المحجوزة')}`}</Txt>
      {error ? (
        <Txt color="#FF8A7A" style={styles.line}>
          {error}
        </Txt>
      ) : null}
      <Press
        testID="trip-hourly-cash-got"
        onPress={async () => {
          setError(null);
          try {
            await confirmPayment(pending.id);
            setPending(null);
          } catch (caught) {
            setError(caught instanceof ApiError ? caught.message : tr('تعذّر تأكيد الدفعة'));
          }
        }}
        label={`${tr('استلمتُ')} ${amount}`}
        style={[styles.got, { backgroundColor: ui.c.brand }]}
      >
        <Txt color={ui.c.onBrand} style={styles.gotText}>{`${tr('استلمتُ')} ${amount}`}</Txt>
      </Press>
    </View>
  );
}

/** **«ارفض الطرد»** — في طور «وصل» وحدَه، بتأكيدٍ يقول أثرَه: تُلغى بلا مالٍ على أحد */
export function RefuseParcel({ ride, busy, onRefuse }: { ride: Ride; busy: boolean; onRefuse: () => void }) {
  const ui = useUi();
  const [asking, setAsking] = useState(false);
  if (ride.ride_type !== 'parcel' || ride.status !== 'arrived') return null;
  const label = ride.parcel_fetch ? tr('ارفض الغرض') : tr('ارفض الطرد');
  return (
    <>
      <Press testID="trip-refuse" disabled={busy} onPress={() => setAsking(true)} label={label} style={styles.refuse}>
        <Txt color={SOFT} style={styles.title}>
          {label}
        </Txt>
      </Press>
      <Sheet urgent open={asking} onClose={() => setAsking(false)} title={label} testID="trip-refuse-sheet">
        <View style={styles.sheet}>
          <Txt color={ui.c.muted}>{tr('تُلغى الرحلةُ بلا مالٍ على أحد.')}</Txt>
          <Button
            testID="trip-refuse-yes"
            label={ride.parcel_fetch ? tr('نعم، ارفض الغرض') : tr('نعم، ارفض الطرد')}
            kind="danger"
            size="md"
            busy={busy}
            onPress={() => {
              setAsking(false);
              onRefuse();
            }}
          />
          <Button testID="trip-refuse-no" label={tr('تراجع')} kind="ghost" size="md" onPress={() => setAsking(false)} />
        </View>
      </Sheet>
    </>
  );
}

/** موضعُه الآن بمهلة ثلاث ثوانٍ — وبدونه يأخذ الخادمُ موقعَ السيّارة في الرحلة */
function here(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (spot) => resolve({ lat: spot.coords.latitude, lng: spot.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 3_000, maximumAge: 30_000 },
    );
  });
}

/** `ride` فارغةً: من «حسابي ← الدعم» خارجَ رحلة — بدولة صاحب الحساب */
export function Emergency({ ride, country, onInk = true }: { ride: Ride | null; country?: CountryCode; onInk?: boolean }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  const riding = ride !== null;
  useEffect(() => {
    if (!riding) return undefined;
    const show = () => setOpen(true);
    window.addEventListener(EMERGENCY_EVENT, show);
    return () => window.removeEventListener(EMERGENCY_EVENT, show);
  }, [riding]);
  const at = ride?.country_code ?? country;
  useEffect(() => {
    if (!open || number !== null || !at) return;
    supportContacts(at)
      .then((row) => setNumber(row.emergency_number))
      .catch(() => undefined);
  }, [open, number, at]);
  const alert = async () => {
    setState('sending');
    setError(null);
    try {
      const spot = await here();
      const sent = await pressEmergency({ app: 'driver', ...(ride ? { ride_id: ride.id } : {}), ...(spot ?? {}) });
      if (sent.emergency_number) setNumber(sent.emergency_number);
      setState('sent');
    } catch (caught) {
      setState('idle');
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسال التنبيه — اتّصل بالطوارئ مباشرة'));
    }
  };
  return (
    <SosPanel
      onInk={onInk}
      open={open}
      onToggle={() => setOpen((value) => !value)}
      state={state}
      number={number}
      error={error}
      onAlert={() => void alert()}
      onCall={() => void Linking.openURL(`tel:${number}`).catch(() => undefined)}
      texts={{ title: tr('طوارئ'), alert: tr('نبّه فريق TAXO الآن'), sending: tr('يُرسل…'), sent: ride ? tr('وصل التنبيه — فريق TAXO يتابع رحلتك الآن.') : ui.pick('وصل التنبيه — فريق TAXO يتواصل معك الآن.', 'Alerte reçue — l’équipe TAXO vous contacte.'), call: tr('اتّصل بالطوارئ') }}
    />
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  row: { marginTop: 10, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.08)', paddingVertical: 9, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  block: { marginTop: 10, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.08)', paddingVertical: 9, paddingHorizontal: 12, gap: 3 },
  warn: { backgroundColor: 'rgba(255,170,60,0.2)' },
  title: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 20 },
  line: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  call: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  got: { marginTop: 6, height: 48, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  gotText: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 21 },
  refuse: { marginTop: 6, height: 42, alignItems: 'center', justifyContent: 'center' },
  sheet: { gap: space.md, paddingBottom: space.md },
  bigFace: { alignSelf: 'center' },
});
