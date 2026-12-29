// **شريطُ التعليمة التالية وتقدّمُ المحطّات** — من `screens/Home.tsx` (التعليمة) و`components/ActiveRide.tsx` (`StopStrip`) الحاليَّين.
//
// **الشريطُ يختفي فوراً ويعود متأنياً**: قراءةٌ واحدةٌ خارج الخطّ تُخفيه، وثلاثٌ عليه تعيده — وبغيرها يرفّ في يد من يقود. وغيابُه لا
// يُعلَن: لا تعليمةَ ⇐ لا شريط. والأرقامُ وقتٌ ومسافةٌ تُقاس في الجهاز، والمبلغُ من الخادم.

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts } from '@taxo/core';
import { LineIcon, Txt, useUi } from '@taxo/ui';

import type { Coordinates, Ride } from '@/api/types';
import { MINUTES, countOf } from '@/lib/arabic-count';
import { tr } from '@/lib/i18n';
import { BACK_ON_ROUTE_STREAK, type NextInstruction, type RouteStep, nextInstruction } from '@/lib/next-instruction';
import { currencyLabel, digits, formatAmount } from '@/lib/utils';

/** غيابُ التوجيه دون هذا لا يُخفي سطرَه */
const HIDE_AFTER_MS = 6_000;

export function useNextTurn(steps: readonly RouteStep[], position: Coordinates | null, thresholdM: number): NextInstruction | null {
  const backOn = useRef(0);
  const [turn, setTurn] = useState<NextInstruction | null>(null);
  // **السطرُ لا يرمش**: قراءةٌ واحدةٌ شاردةٌ (الموقعُ يهتزّ والسيّارةُ واقفة، أو طريقٌ يُعاد حسابُه) كانت تُخفيه وتعيده، فتتحرّك
  // الأزرارُ تحت إصبع الكابتن — ومنها «نعم، أنهِ» (S21 ٢٧/١٢، 2234). فلا يُخفى إلا وقد طال غيابُه
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const found = position && steps.length > 0 ? nextInstruction(steps, position, thresholdM) : null;
    if (found === null) {
      backOn.current = 0;
      // لا طريقَ أصلاً (تبدّلت مرحلةُ الرحلة) ⇐ يُخفى في الحال: توجيهُ طريقٍ انتهى يُضلّ
      if (steps.length === 0) {
        if (hide.current) clearTimeout(hide.current);
        hide.current = null;
        setTurn(null);
        return;
      }
      hide.current ??= setTimeout(() => {
        hide.current = null;
        setTurn(null);
      }, HIDE_AFTER_MS);
      return;
    }
    backOn.current += 1;
    if (backOn.current < BACK_ON_ROUTE_STREAK) return;
    if (hide.current) clearTimeout(hide.current);
    hide.current = null;
    setTurn(found);
  }, [position, steps, thresholdM]);
  useEffect(
    () => () => {
      if (hide.current) clearTimeout(hide.current);
    },
    [],
  );
  return turn;
}

/** سهمُ المناورة بزاويته — **ومناورةٌ بلا كلمةٍ يقينيّةٍ نصٌّ بلا سهم**. يمينُ الطريق يمينٌ في العربيّة أيضاً، فلا يُقلب. */
const ANGLE: Record<string, number> = {
  straight: 0,
  turn_slight_right: 45,
  turn_right: 90,
  turn_sharp_right: 135,
  u_turn_right: 180,
  turn_slight_left: -45,
  turn_left: -90,
  turn_sharp_left: -135,
  fork_right: 45,
  ramp_right: 45,
  fork_left: -45,
  ramp_left: -45,
  u_turn_left: 180,
};

export function TurnStrip({ turn }: { turn: NextInstruction | null }) {
  const ui = useUi();
  if (turn === null) return null;
  const angle = turn.icon !== null ? ANGLE[turn.icon] : undefined;
  return (
    <View style={[styles.turn, ui.women ? { backgroundColor: '#F3B6D6' } : null]} testID="trip-turn" accessibilityLiveRegion="polite">
      {angle !== undefined ? (
        // سهمُ الملاحة (`nav`) يشير إلى أعلى في أصله فيُدار بزاوية المناورة
        <View style={{ transform: [{ rotate: `${angle}deg` }] }}>
          <LineIcon name="nav" size={26} color="#14161A" filled />
        </View>
      ) : null}
      <Txt color="#14161A" style={styles.meters}>{`${digits(String(turn.meters))} ${tr('م')}`}</Txt>
      <Txt color="#14161A" numberOfLines={2} style={styles.say}>
        {turn.text}
      </Txt>
    </View>
  );
}

/** تقدّمُ المحطّات، وعدّادُ الواقف عندها الآن برسمه من الخادم */
export function StopStrip({ ride }: { ride: Ride }) {
  const ui = useUi();
  const waiting = ride.stops.find((stop) => stop.arrived_at !== null && stop.resumed_at === null);
  const since = waiting?.arrived_at ?? null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, [since]);
  if (ride.stops.length === 0) return null;
  const minutes = since === null ? 0 : Math.max(0, Math.floor((now - Date.parse(since)) / 60_000));
  return (
    <View style={styles.stops} testID="trip-stops">
      {ride.stops.map((stop) => {
        const done = stop.resumed_at !== null;
        const here = stop === waiting;
        return (
          <View key={stop.id} style={styles.stop}>
            <LineIcon name={done ? 'check' : 'pin'} size={15} color={done ? '#2BD07F' : here ? (ui.women ? '#F28CC4' : '#FF8A5C') : 'rgba(255,255,255,0.6)'} />
            <Txt color={done ? 'rgba(255,255,255,0.6)' : '#FFFFFF'} numberOfLines={1} style={styles.stopText}>
              {`${digits(String(stop.sequence))}. ${stop.address ?? tr('محطة {0}', { 0: digits(String(stop.sequence)) })}`}
            </Txt>
          </View>
        );
      })}
      {waiting ? (
        <Txt color="#FFE3D6" style={styles.wait} testID="trip-stop-wait">
          {`${countOf(minutes, MINUTES)}${Number(ride.waiting_charge) > 0 ? ` · ${formatAmount(ride.waiting_charge, ride.currency)} ${currencyLabel(ride.currency)}` : ''}`}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  turn: { marginTop: 10, minHeight: 54, borderRadius: 18, backgroundColor: '#FFB48F', flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 14 },
  meters: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 25 },
  say: { flex: 1, fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 19 },
  stops: { marginTop: 10, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.08)', paddingVertical: 9, paddingHorizontal: 12, gap: 5 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stopText: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19 },
  wait: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 19 },
});
