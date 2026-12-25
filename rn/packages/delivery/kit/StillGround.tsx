// **أرضٌ تحت رأسٍ يُطوى** — نقشُها نقشُ الصفحة نفسُه في موضعه: لا خطَّ وصلٍ تحت الأقسام، ولا يتحرّك النقشُ مع الطيّ (قِيس على S21، ٢٦/١٢).
import { Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { PageGround } from '@taxo/ui';

interface Props {
  /** أين تبدأ من أعلى الشاشة */
  top: number;
  /** ما يردّ حركةَ الطيّ */
  unfold: Animated.AnimatedInterpolation<number>;
}

export function StillGround({ top, unfold }: Props) {
  const { height } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={[styles.window, { top }]}>
      {/* النافذةُ قد تُحسب بلا شريطَي النظام، فزيادةٌ تغطّيهما */}
      <Animated.View style={[styles.page, { top: -top, height: height + 160, transform: [{ translateY: unfold }] }]}>
        <PageGround style={styles.fill}>{null}</PageGround>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  window: { position: 'absolute', start: 0, end: 0, bottom: 0, overflow: 'hidden' },
  page: { position: 'absolute', start: 0, end: 0 },
  fill: { flex: 1 },
});
