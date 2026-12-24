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
  return (
    <View style={[styles.column, { width: thickness, gap }]} pointerEvents="none">
      {Array.from({ length: COUNT }, (_, i) => (
        <View key={i} style={{ width: thickness, height: dash, borderRadius: thickness / 2, backgroundColor: color }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { alignSelf: 'stretch', overflow: 'hidden' },
});
