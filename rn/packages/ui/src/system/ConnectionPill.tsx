// **شريطُ الاتصال العائم** — شكلُ `components/ConnectionBanner.tsx` في تطبيق الراكب الحاليّ: سطرٌ رفيعٌ لا صندوق (أمرُ المالك
// ١٨/١٢: «سطر صغير أنيق أو شريط رفيع»). النصُّ والحكمُ من التطبيق؛ وهنا الرسمُ وحدَه. لا يأخذ لمسةً ولا يزيح شيئاً تحته.

import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Txt } from './primitives';

export function ConnectionPill({ text, hint, down }: { text: string; hint?: string | null; down: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      testID="connection-banner"
      pointerEvents="none"
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={hint ? `${text} — ${hint}` : text}
      style={[styles.wrap, { top: insets.top + 6 }]}
    >
      <View style={[styles.pill, { backgroundColor: down ? '#7A2E14' : 'rgba(29,34,48,0.92)' }]}>
        <View style={[styles.dot, { backgroundColor: down ? '#FFB4A1' : '#FFB020' }]} />
        <Txt v="label" color="#FFFFFF" numberOfLines={1} style={styles.text}>
          {text}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 1000, elevation: 60 },
  pill: { maxWidth: '100%', minHeight: 28, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  text: { flexShrink: 1 },
});
