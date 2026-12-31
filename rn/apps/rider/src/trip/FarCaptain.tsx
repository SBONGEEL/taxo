// **«وجدنا كابتناً، لكنه بعيد»** (أمرُ المالك ٣١/١٢، البند ٤) — راكبٌ في عمّان قبله كابتنٌ في مأدبا على 76 دقيقة ولم يُقل له. فالمدّةُ أكبرُ ما في الورقة،
// والقرارُ له: يوافق فتثبت الرحلة، أو يبحث عن أقرب. وإن لم يجب مضى البحثُ وحدَه.

import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Sheet, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { heardFromSystem } from '@/lib/push';
import { play } from '@/lib/sound';
import { digits } from '@/lib/utils';

import { answerFarCaptain, type FarCaptainAsk } from './nearby-told';

/** «دقيقةً» بعد ما فوق العشرة، و«ساعة و16 دقيقة» لما فوقها — 76 دقيقةً تُحسب في الرأس، والساعةُ تُفهم */
function span(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const part = rest === 0 ? '' : rest === 1 ? 'دقيقة' : rest === 2 ? 'دقيقتين' : `${digits(String(rest))} ${rest <= 10 ? 'دقائق' : 'دقيقة'}`;
  if (hours === 0) return part;
  const whole = hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتين' : `${digits(String(hours))} ساعات`;
  return part ? `${whole} و${part}` : whole;
}

export function FarCaptain({ rideId, ask, onSettled, onChanged }: { rideId: string; ask: FarCaptainAsk | null; onSettled: () => void; onChanged: () => void }) {
  const ui = useUi();
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // الورقةُ تُغلق بحركتها وما فيها باقٍ — فلا تفرغ وهي تنزل
  const last = useRef<FarCaptainAsk | null>(ask);
  if (ask) last.current = ask;
  const shown = last.current;

  const open = ask !== null;
  useEffect(() => {
    if (!open) return;
    setError(null);
    if (!heardFromSystem()) play('notify');
  }, [open]);

  const answer = async (accept: boolean) => {
    if (busy) return;
    setBusy(accept ? 'yes' : 'no');
    setError(null);
    try {
      await answerFarCaptain(rideId, accept);
      onSettled();
      onChanged();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        onSettled();
        onChanged();
      } else setError(caught instanceof ApiError ? caught.message : ui.pick('تعذّر الاتصال. حاول مرة أخرى', 'Connexion impossible. Réessayez'));
    } finally {
      setBusy(null);
    }
  };

  const who = shown ? [shown.driver.name, shown.driver.vehicle, shown.driver.rating ? `★ ${Number(shown.driver.rating).toFixed(1)}` : null].filter(Boolean).join(' · ') : '';

  return (
    <Sheet open={open} onClose={() => void answer(false)} title={ui.pick('وجدنا كابتناً، لكنه بعيد', 'Un capitaine trouvé, mais loin')} testID="far-captain" urgent>
      {shown ? (
        <View style={styles.gap}>
          <View style={[styles.time, { backgroundColor: ui.c.sunken }]}>
            <Left until={shown.until} total={shown.total} />
            <Txt color={ui.c.muted} style={styles.small}>
              {ui.pick('يصلك خلال نحو', 'Il arrive dans environ')}
            </Txt>
            <Txt numberOfLines={1} adjustsFontSizeToFit style={styles.big} testID="far-minutes">
              {ui.pick(span(shown.minutes), `${shown.minutes} min`)}
            </Txt>
            <Txt color={ui.c.muted} style={styles.small} testID="far-km">
              {ui.pick(`يبعد عنك ${digits(shown.km.toFixed(0))} كم`, `à ${shown.km.toFixed(0)} km de vous`)}
            </Txt>
          </View>
          {who ? (
            <Txt center style={styles.small} testID="far-who">
              {who}
            </Txt>
          ) : null}
          <Txt color={ui.c.muted} center style={styles.small}>
            {ui.pick('إن لم توافق نكمل البحث عن كابتن أقرب', 'Sinon, nous continuons à chercher plus près')}
          </Txt>
          {error ? (
            <Txt color={ui.c.danger} center style={styles.small} testID="far-error">
              {error}
            </Txt>
          ) : null}
          <Button testID="far-search" label={ui.pick('ابحث عن كابتن أقرب', 'Chercher plus près')} kind="primary" size="lg" busy={busy === 'no'} disabled={busy !== null} onPress={() => void answer(false)} />
          <Button testID="far-agree" label={ui.pick('أوافق، سأنتظره', "D'accord, je l'attends")} kind="soft" size="lg" busy={busy === 'yes'} disabled={busy !== null} onPress={() => void answer(true)} />
        </View>
      ) : null}
    </Sheet>
  );
}

function Left({ until, total }: { until: number; total: number }) {
  const ui = useUi();
  const left = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const remaining = Math.max(0, until - Date.now());
    left.setValue(Math.min(1, remaining / Math.max(1, total * 1000)));
    const run = Animated.timing(left, { toValue: 0, duration: remaining, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [left, until, total]);
  return (
    <View style={[styles.track, { backgroundColor: ui.c.line }]}>
      <Animated.View style={[[styles.fill, { backgroundColor: ui.c.brand }], { transform: [{ scaleX: left }], transformOrigin: ui.direction === 'rtl' ? 'right' : 'left' }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  time: { borderRadius: radius.card, paddingTop: 0, paddingBottom: space.lg, paddingHorizontal: space.lg, alignItems: 'center', gap: 2, overflow: 'hidden' },
  track: { alignSelf: 'stretch', height: 4, marginHorizontal: -space.lg, marginBottom: space.md },
  fill: { height: 4 },
  big: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 42 },
  small: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21 },
});
