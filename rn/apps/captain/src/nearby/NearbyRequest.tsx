// **بطاقةُ «طلب قريب»** — ما يفتحه إشعارُ كابتنٍ غيرِ متّصل (أمرُ المالك ٢٩/١٢ ليلاً، ثانياً؛ والنصوصُ بحرفها من
// `design/OWNER-2026-12-29-OFFLINE-CAPTAIN-PUSH-TEXTS.md`).
//
// **الفتحُ لا يقبل**: يُقرأ موقعُه الآن مرّةً — لأنه ضغط — ويُسأل الخادمُ عن حال الطلب، فتُرسم البطاقةُ الحقيقيّة أو جملةٌ تقول لِمَ لم يعد متاحاً.
// **و«اقبل الطلب» يجعله متّصلاً ويأخذه** بمعاملةٍ واحدة في الخادم: سبقه غيرُه ⇐ لا يتغيّر عليه شيء.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import { fonts, radius, roundEstimate, space } from '@taxo/core';
import { Button, InkSurface, LineIcon, Sheet, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import type { Ride } from '@/api/types';
import { useRide } from '@/lib/ride';
import { bookedTime } from '@/lib/rideFormat';
import { currencyLabel, digits, displayDecimals, formatAmount } from '@/lib/utils';

import { type NearbyState, acceptNearby, dismissNearby, openNearby } from './api';

interface Here {
  lat: number;
  lng: number;
}

/** موقعُه الآن — سؤالٌ واحدٌ بمهلة؛ و`null` إن لم يُجب الهاتف */
function readHere(): Promise<Here | null> {
  return new Promise((done) => {
    navigator.geolocation.getCurrentPosition(
      (fix) => done({ lat: fix.coords.latitude, lng: fix.coords.longitude }),
      () => done(null),
      { timeout: 8000 },
    );
  });
}

/** `until`: متى تنتهي بطاقتُه — و`null` خادمٌ أقدمُ لا يعدّ · `lapsed`: انتهت والطلبُ ما زال يدور، فله أن يراها من جديد */
type Shown = { step: 'loading' } | { step: 'open'; ride: Ride; km: number | null; until: number | null; total: number } | { step: 'lapsed' } | { step: 'closed'; state: Exclude<NearbyState, 'open' | 'accepted' | 'mine'> } | { step: 'error'; message: string };

export function NearbyRequest({ alertId, onClose, onAccepted }: { alertId: string | null; onClose: () => void; onAccepted: () => void }) {
  const ui = useUi();
  const { goOnline } = useRide();
  const [view, setView] = useState<Shown>({ step: 'loading' });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  /** قَبِل وهو بعيد — وننتظر موافقةَ الراكب (أمرُ المالك ٣١/١٢، البند ٤) */
  const [waiting, setWaiting] = useState(false);
  const here = useRef<Here | null>(null);
  const current = useRef<string | null>(null);
  current.current = alertId;

  const wrong = useCallback(
    (caught: unknown) => (caught instanceof ApiError ? caught.message : ui.pick('تعذّر الاتصال — حاول مرة أخرى', 'Connexion impossible — réessayez')),
    [ui],
  );

  const read = useCallback(
    async (id: string) => {
      setView({ step: 'loading' });
      setFailed(null);
      setWaiting(false);
      try {
        here.current = await readHere();
        const answer = await openNearby(id, here.current, true);
        if (current.current !== id) return;
        if (answer.state === 'mine' || answer.state === 'accepted') onAccepted();
        else if (answer.state === 'open' && answer.ride) setView({ step: 'open', ride: answer.ride, km: answer.distance_to_pickup_km, until: answer.card_seconds ? Date.now() + answer.card_seconds * 1000 : null, total: answer.card_total ?? 20 });
        else setView({ step: 'closed', state: answer.state === 'open' ? 'ended' : answer.state });
      } catch (caught) {
        if (current.current === id) setView({ step: 'error', message: wrong(caught) });
      }
    },
    [onAccepted, wrong],
  );

  useEffect(() => {
    if (alertId) void read(alertId);
  }, [alertId, read]);

  // **وهو مفتوحٌ يُسأل عن حاله** — أُخذ أو أُلغي وهو يقرأ ⇒ الجملةُ بدل بطاقةٍ لا تُقبل
  const openId = view.step === 'open' || view.step === 'lapsed' ? alertId : null;
  // **انتهت مدّتُه ⇒ لا تبقى بطاقةٌ تُضغط** — ومن ضغط «اقبل» قبلها يُنتظر جوابُه
  const until = view.step === 'open' ? view.until : null;
  useEffect(() => {
    if (until === null || busy) return undefined;
    const timer = setTimeout(() => setView(waiting ? { step: 'closed', state: 'nearer' } : { step: 'lapsed' }), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [until, busy, waiting]);
  // **وما زال أمامها والطلبُ يدور ⇒ تعود إليه وحدَها** بعد ثوانٍ كما تعود للمتّصل — والزرُّ لمن لا ينتظر
  const lapsed = view.step === 'lapsed';
  useEffect(() => {
    if (!lapsed || alertId === null) return undefined;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void read(alertId);
    }, 10_000);
    return () => clearInterval(timer);
  }, [lapsed, alertId, read]);
  useEffect(() => {
    if (openId === null) return undefined;
    const timer = setInterval(() => {
      if (busy) return;
      openNearby(openId, here.current)
        .then((answer) => {
          if (current.current !== openId || answer.state === 'open') return;
          if (answer.state === 'mine' || answer.state === 'accepted') onAccepted();
          else setView({ step: 'closed', state: answer.state });
        })
        .catch(() => undefined);
    }, waiting ? 2500 : 5000);
    return () => clearInterval(timer);
  }, [openId, busy, onAccepted, waiting]);

  const accept = async () => {
    if (!alertId || busy) return;
    setBusy(true);
    setFailed(null);
    try {
      const at = (await readHere()) ?? here.current;
      if (at === null) {
        setFailed(ui.pick('لم نصل إلى موقعك — شغّل الموقع في الهاتف ثمّ حاول', 'Position introuvable — activez la localisation puis réessayez'));
        return;
      }
      const answer = await acceptNearby(alertId, at);
      if (answer.state === 'accepted' || answer.state === 'mine') {
        // صار متّصلاً في الخادم — والتطبيقُ يفتح مقبسَه ويقرأ رحلتَه
        goOnline();
        onAccepted();
      } else setView({ step: 'closed', state: answer.state === 'open' ? 'ended' : answer.state });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'awaiting_rider') {
        const seconds = Number(caught.extra.expires_in_seconds) || 45;
        setWaiting(true);
        setView((now) => (now.step === 'open' ? { ...now, until: Date.now() + (seconds + 3) * 1000, total: seconds + 3 } : now));
      } else setFailed(wrong(caught));
    } finally {
      setBusy(false);
    }
  };

  const notNow = () => {
    if (alertId && (view.step === 'open' || view.step === 'lapsed')) void dismissNearby(alertId).catch(() => undefined);
    onClose();
  };
  const start = () => {
    goOnline();
    onClose();
  };

  const why: Record<Exclude<NearbyState, 'open' | 'accepted' | 'mine'>, string> = {
    taken: ui.pick('سبقك كابتن آخر إلى هذا الطلب', 'Un autre capitaine a pris cette demande'),
    cancelled: ui.pick('ألغى الراكب هذا الطلب', 'Le passager a annulé cette demande'),
    far: ui.pick('أنت الآن بعيد عن هذا الطلب', 'Vous êtes maintenant loin de cette demande'),
    ended: ui.pick('انتهى وقت هذا الطلب', 'Cette demande a expiré'),
    nearer: ui.pick('اختار الراكب انتظار كابتن أقرب', 'Le client attend un capitaine plus proche'),
  };
  const title = view.step === 'open' && view.ride.scheduled_for ? ui.pick('رحلة محجوزة قريبة منك', 'Course réservée près de vous') : ui.pick('طلب رحلة قريب منك', 'Demande près de vous');

  return (
    <Sheet open={alertId !== null} onClose={notNow} title={title} testID="nearby-request" urgent>
      {view.step === 'loading' ? (
        <View style={styles.gap} testID="nearby-loading">
          <Skeleton height={150} round={radius.card} />
          <Skeleton height={54} round={27} />
        </View>
      ) : view.step === 'open' ? (
        <View style={styles.gap}>
          <View style={[styles.card, { borderColor: ui.c.inkBorder }]} testID="nearby-card">
            <InkSurface id="taxo-nearby" />
            {view.until !== null ? <Countdown until={view.until} total={view.total} /> : null}
            <View style={styles.fareRow}>
              <Txt color="#FFFFFF" style={styles.fare} testID="nearby-fare">
                {formatAmount(roundEstimate(view.ride.current_fare, displayDecimals(view.ride.currency)), view.ride.currency)}
              </Txt>
              <Txt color="rgba(255,255,255,0.8)" style={styles.unit}>
                {currencyLabel(view.ride.currency)}
              </Txt>
              <View style={styles.grow} />
              {view.km !== null ? (
                <Txt color="rgba(255,255,255,0.8)" style={styles.unit} testID="nearby-distance">
                  {ui.pick(`يبعد عنك ${digits(view.km.toFixed(1))} كم`, `à ${view.km.toFixed(1)} km`)}
                </Txt>
              ) : null}
            </View>
            {view.ride.scheduled_for ? (
              <Txt color="#FFFFFF" style={styles.line} testID="nearby-when">
                {ui.pick(`الساعة ${bookedTime(view.ride.scheduled_for)}`, `À ${bookedTime(view.ride.scheduled_for)}`)}
              </Txt>
            ) : null}
            <Spot icon="locate" text={view.ride.pickup_address ?? ui.pick('نقطة الانطلاق', 'Point de départ')} />
            <Spot icon="pin" text={view.ride.dropoff_address ?? ui.pick('الوجهة', 'Destination')} />
            <Txt color="rgba(255,255,255,0.74)" style={styles.unit}>
              {ui.pick(
                `الرحلة ${digits(Number(view.ride.distance_km).toFixed(1))} كم · ${digits(String(Math.max(1, Math.round(Number(view.ride.duration_min)))))} د`,
                `Course ${Number(view.ride.distance_km).toFixed(1)} km · ${Math.max(1, Math.round(Number(view.ride.duration_min)))} min`,
              )}
            </Txt>
          </View>
          <Txt color={ui.c.muted} center style={styles.note} testID="nearby-note">
            {waiting
              ? ui.pick('الراكب بعيد عنك. أرسلنا له مدة وصولك وننتظر موافقته', 'Le client est loin. Nous attendons son accord')
              : ui.pick('عند القبول ستصبح متصلاً وتستقبل الطلبات', 'En acceptant, vous passez en ligne et recevez les demandes')}
          </Txt>
          {failed ? (
            <Txt color={ui.c.danger} center style={styles.note} testID="nearby-error">
              {failed}
            </Txt>
          ) : null}
          {waiting ? null : <Button testID="nearby-accept" label={ui.pick('اقبل الطلب', 'Accepter la demande')} kind="primary" size="lg" busy={busy} onPress={() => void accept()} />}
          <Button testID="nearby-not-now" label={ui.pick('ليس الآن', 'Pas maintenant')} kind="ghost" size="md" disabled={busy} onPress={notNow} />
        </View>
      ) : view.step === 'lapsed' ? (
        <View style={styles.gap} testID="nearby-lapsed">
          <View style={[styles.mark, { backgroundColor: ui.c.sunken }]}>
            <LineIcon name="note" size={28} color={ui.c.muted} />
          </View>
          <Txt v="heading" center>
            {ui.pick('انتهى وقت البطاقة، وما زال الراكب ينتظر', 'Le temps est écoulé, le passager attend toujours')}
          </Txt>
          <Button testID="nearby-again" label={ui.pick('أرني الطلب من جديد', 'Revoir la demande')} kind="primary" size="lg" onPress={() => (alertId ? void read(alertId) : undefined)} />
          <Button testID="nearby-not-now" label={ui.pick('ليس الآن', 'Pas maintenant')} kind="ghost" size="md" onPress={notNow} />
        </View>
      ) : view.step === 'closed' ? (
        <View style={styles.gap} testID={`nearby-${view.state}`}>
          <View style={[styles.mark, { backgroundColor: ui.c.sunken }]}>
            <LineIcon name="note" size={28} color={ui.c.muted} />
          </View>
          <Txt v="heading" center>
            {why[view.state]}
          </Txt>
          <Button testID="nearby-start" label={ui.pick('ابدأ الاستقبال لتصلك الطلبات القادمة', 'Passez en ligne pour les prochaines demandes')} kind="primary" size="lg" onPress={start} />
          <Button testID="nearby-not-now" label={ui.pick('ليس الآن', 'Pas maintenant')} kind="ghost" size="md" onPress={onClose} />
        </View>
      ) : (
        <View style={styles.gap}>
          <Txt color={ui.c.danger} center style={styles.note} testID="nearby-error">
            {view.message}
          </Txt>
          <Button testID="nearby-retry" label={ui.pick('أعد المحاولة', 'Réessayer')} kind="ink" size="lg" icon="retry" onPress={() => (alertId ? void read(alertId) : undefined)} />
          <Button testID="nearby-not-now" label={ui.pick('ليس الآن', 'Pas maintenant')} kind="ghost" size="md" onPress={onClose} />
        </View>
      )}
    </Sheet>
  );
}

/** **العدّاد** — شريطٌ ينكمش وثوانٍ تُقرأ، من لحظة انتهاء البطاقة نفسِها فلا ينجرف مع إعادة الرسم */
function Countdown({ until, total }: { until: number; total: number }) {
  const ui = useUi();
  const left = useRef(new Animated.Value(1)).current;
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((until - Date.now()) / 1000)));
  useEffect(() => {
    const remaining = Math.max(0, until - Date.now());
    left.setValue(Math.min(1, remaining / (Math.max(1, total) * 1000)));
    Animated.timing(left, { toValue: 0, duration: remaining, easing: Easing.linear, useNativeDriver: true }).start();
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((until - Date.now()) / 1000))), 250);
    return () => {
      clearInterval(timer);
      left.stopAnimation();
    };
  }, [left, until, total]);
  return (
    <View style={styles.count} accessibilityLabel={ui.pick(`بقي ${seconds} ثانية`, `${seconds} s restantes`)}>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { backgroundColor: ui.c.brand, transform: [{ scaleX: left }], transformOrigin: ui.direction === 'rtl' ? 'right' : 'left' }]} />
      </View>
      <Txt color="#FFFFFF" style={styles.unit} testID="nearby-seconds">
        {ui.pick(`${digits(String(seconds))} ث`, `${seconds} s`)}
      </Txt>
    </View>
  );
}

function Spot({ icon, text }: { icon: 'locate' | 'pin'; text: string }) {
  return (
    <View style={styles.spot}>
      <LineIcon name={icon} size={16} color="rgba(255,255,255,0.7)" />
      <Txt color="#FFFFFF" numberOfLines={2} style={styles.line}>
        {text}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.lg },
  grow: { flex: 1 },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', padding: space.xxl, gap: space.md },
  count: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  track: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.16)' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  fareRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  fare: { fontFamily: fonts.brand, fontSize: 34, lineHeight: 44 },
  unit: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20 },
  spot: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { flex: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 22 },
  note: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 21 },
  mark: { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
