// **مسارُ الاقتراب** — الخطُّ الذي تسير عليه سيّارةُ الكابتن نحو الراكب في بطاقتَي لوحة ج: «قبلت الطلب» عند الكابتن و«وُجد الكابتن»
// عند الراكب (`.trk`): خطٌّ رفيع، ما قُطع منه برتقاليّ، سيّارةٌ من فوق عند رأس المقطوع، ونقطةٌ بيضاءُ عند الراكب في آخره.
//
// **التقدّمُ يملكه صاحبُ البطاقة** (قيمةٌ متحرّكة 0..1) — هنا الرسمُ وحدَه. والحركةُ على `transform` فلا تمرّ بخيط الشيفرة.

import { useState } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';

import { type CarKey, carTopImage } from './cars';
import { useUi } from './theme';

const ORANGE = '#F05A28';
const INSET = 8;
const CAR_LONG = 30;
const CAR_WIDE = 15;

interface Props {
  /** ما قُطع من الطريق: 0 عند الانطلاق و1 عند الراكب */
  progress: Animated.Value;
  /** سيّارةُ الكابتن من فوق — وغيابُها خطٌّ بلا سيّارة */
  car?: CarKey | null;
  testID?: string;
}

export function ApproachTrack({ progress, car, testID }: Props) {
  const ui = useUi();
  const rtl = ui.direction === 'rtl';
  const [width, setWidth] = useState(0);
  const span = Math.max(0, width - INSET * 2);
  // السيّارةُ تبدأ عند طرف البداية وتُزاح بقدر ما قُطع — إلى اليسار في العربيّة
  const shift = progress.interpolate({ inputRange: [0, 1], outputRange: [0, rtl ? -span : span] });
  return (
    <View style={styles.wrap} onLayout={(event) => setWidth(event.nativeEvent.layout.width)} testID={testID}>
      <View style={styles.rail}>
        <Animated.View style={[styles.fill, { transform: [{ scaleX: progress }], transformOrigin: rtl ? 'right' : 'left' }]} />
      </View>
      <View style={styles.end} />
      {car && width > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.car, { transform: [{ translateX: shift }] }]}>
          {/* الصورةُ من فوق ومقدّمتُها إلى الأعلى — تُدار ربعَ دورةٍ لتواجه جهةَ السير */}
          <Image source={carTopImage(car)} style={[styles.carImage, { transform: [{ rotate: rtl ? '-90deg' : '90deg' }] }]} resizeMode="contain" accessibilityIgnoresInvertColors />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // `.trk{height:30px;margin-top:10px}` — الخطُّ في وسطه
  wrap: { height: 30, marginTop: 10, justifyContent: 'center' },
  rail: { marginHorizontal: INSET, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: ORANGE },
  end: { position: 'absolute', end: 2, top: 8, width: 14, height: 14, borderRadius: 7, backgroundColor: '#FFFFFF', borderWidth: 3, borderColor: 'rgba(255,255,255,0.4)' },
  // مركزُ السيّارة عند رأس المقطوع: صندوقُها بعرض طولها، يبدأ من طرف البداية ناقصَ نصفِه
  car: { position: 'absolute', start: INSET - CAR_LONG / 2, top: 0, width: CAR_LONG, height: 30, alignItems: 'center', justifyContent: 'center' },
  carImage: { width: CAR_WIDE, height: CAR_LONG },
});
