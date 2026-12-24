// **سطحُ الحبر المتدرّج بتوهّجٍ برتقاليّ** — خلفيّةُ بطاقات لوحة ج الداكنة: بطاقةُ الطلب والقبول عند الكابتن (`.rq`)،
// وتذكرةُ الطلب وبطاقةُ «وُجد الكابتن» عند الراكب (`.tk` · `.fd`). يُمدّ على أبيه كلِّه (أبوه يقصّ بزاويته).
//
// **الأرقامُ في إحداثيّات اللوحة (0..100) لا نسباً**: نسبُ التدرّج الشعاعيّ مع `userSpaceOnUse` تُقرأ بكسلاتٍ على أندرويد
// فيخرج التوهّجُ نقطةً في الزاوية (قِيس على S21) — فالأرقامُ هنا في صندوق الرسم نفسِه.

import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useUi } from './theme';

const ORANGE = '#F05A28';

interface Props {
  /** اسمٌ فريدٌ للبطاقة — معرّفاتُ التدرّج في الرسم تُبنى منه فلا تتصادم بطاقتان على الشاشة */
  id: string;
  /** قوّةُ التوهّج (0..1) — 0.5 في بطاقات اللوحة */
  glow?: number;
}

export function InkSurface({ id, glow = 0.5 }: Props) {
  const ui = useUi();
  const side = ui.direction === 'rtl' ? 8 : 92;
  return (
    <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100" pointerEvents="none">
      <Defs>
        <LinearGradient id={`${id}-ink`} x1="0.15" y1="0" x2="0.85" y2="1">
          <Stop offset="0" stopColor={ui.c.ink} />
          <Stop offset="1" stopColor={ui.c.inkDeep} />
        </LinearGradient>
        <RadialGradient id={`${id}-glow`} cx={side} cy={30} rx={46} ry={80} fx={side} fy={30} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={ORANGE} stopOpacity={glow} />
          <Stop offset="1" stopColor={ORANGE} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}-ink)`} />
      <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}-glow)`} />
    </Svg>
  );
}
