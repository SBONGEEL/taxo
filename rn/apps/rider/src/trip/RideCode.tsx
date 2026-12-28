// **«رمز الرحلة»** لرحلةٍ نسائيّة — بمنطق `RideCodeCardT2` في `screens/t2/WomenRideT2.tsx` ونصوصِه حرفاً (SPEC §٦٢-ج/٥).
//
// الكابتنةُ تطلبه قبل البدء ولا تبدأ الرحلةُ بغيره. **ويُقرأ من بابه لا من الرحلة** (`GET /rides/:id/start-code`): تمثيلُ الرحلة يصل الكابتنةَ
// أيضاً، ففيه «أهو مطلوب» وحدَه. **ولا بطاقةَ قبل وصول الرمز**: بطاقةٌ بلا أرقامٍ تُقرأ عطباً.
// ويُعاد السؤالُ إن تعثّر — فالرحلةُ لا تبدأ بلا الرمز، وشبكةٌ ضعفت لحظةَ القبول لا تُبقيه غائباً.

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { elevation, fonts, radius, space } from '@taxo/core';
import { Txt, useUi } from '@taxo/ui';

import { getStartCode } from '@/api/endpoints';
import type { Ride } from '@/api/types';
import { tr } from '@/lib/i18n';

const RETRY_MS = 5000;

export function RideCode({ ride }: { ride: Ride }) {
  const ui = useUi();
  const [code, setCode] = useState<string | null>(null);
  const wanted = ride.start_code_required && (ride.status === 'accepted' || ride.status === 'arrived');
  useEffect(() => {
    setCode(null);
    if (!wanted) return undefined;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      getStartCode(ride.id)
        .then((answer) => {
          if (live) setCode(answer.code);
        })
        .catch(() => {
          if (live) timer = setTimeout(ask, RETRY_MS);
        });
    };
    ask();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ride.id, wanted]);
  if (!wanted || !code) return null;
  return (
    <View
      style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.accent, elevation: elevation.card }]}
      accessible
      accessibilityLabel={tr('رمز الرحلة {0}', { 0: code.split('').join(' ') })}
      testID="trip-start-code"
    >
      <View style={styles.grow}>
        <Txt v="bodyStrong" color={ui.c.text}>
          {tr('رمز الرحلة')}
        </Txt>
        <Txt v="caption" color={ui.c.muted}>
          {tr('تطلبه منك الكابتنة قبل أن تركبي')}
        </Txt>
      </View>
      <Txt color={ui.c.accentText} style={styles.code} testID="trip-start-code-value">
        {code}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  card: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: 1.5, paddingHorizontal: space.xl, paddingVertical: space.lg },
  code: { fontFamily: fonts.num, fontSize: 28, lineHeight: 36, letterSpacing: 4, writingDirection: 'ltr' },
});
