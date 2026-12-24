// **خطٌّ متقطّعٌ عموديّ** — فاصلُ كعب التذكرة في لوحة ج (`.stub{border-inline-start:2px dashed}`).
//
// **شرطاتٌ مرسومةٌ لا `borderStyle: 'dashed'`**: قِيس على S21 (2076) أنّ الحافّةَ المتقطّعة على ضلعٍ واحدٍ تُرسم خطّاً متّصلاً
// على أندرويد. فهنا عمودُ شرطاتٍ يملأ طولَ أبيه ويُقصّ عند طرفه.

import { StyleSheet, View } from 'react-native';

interface Props {
  color: string;
  /** عرضُ الخطّ */
  thickness?: number;
  /** طولُ الشرطة والفراغِ بعدها */
  dash?: number;
  gap?: number;
}

// ما يكفي لأطول بطاقة (≈360 نقطة) — الزائدُ يُقصّ ولا يُرسم
const COUNT = 36;

export function Dashes({ color, thickness = 2, dash = 5, gap = 5 }: Props) {
  // **العمودُ لا يُعطي أباه طولاً**: قِيس على S21 (2077) أنّ الشرطاتِ في السياق مدّت التذكرةَ إلى طولها هي (٣٥٥ نقطة). فالحاملُ بعرض
  // الخطّ وحدَه ويأخذ طولَ أبيه، والشرطاتُ مطلقةٌ داخله تُقصّ عند طرفه.
  return (
    <View style={[styles.holder, { width: thickness }]} pointerEvents="none">
      <View style={[styles.column, { gap }]}>
        {Array.from({ length: COUNT }, (_, i) => (
          <View key={i} style={{ width: thickness, height: dash, borderRadius: thickness / 2, backgroundColor: color }} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  holder: { alignSelf: 'stretch', overflow: 'hidden' },
  column: { position: 'absolute', top: 0, left: 0, right: 0 },
});
