// **«تم تفعيل الوضع النسائي»** — إشعارُ مرّةٍ واحدةٍ في عمر الجهاز (`components/WomenModeNotice.tsx` بنصّه ومنطقه): الألوانُ تُفعَّل
// تلقائياً، فيقول ما وقع **وأين يُطفأ**. **يبقى حتى تُغلقه هي** — تعريفٌ بمفتاحٍ لا خبرُ حدث. **ولا يُصبغ**: أيقونتُه وحدَها بلون الوضع.
// وموضعُه من صاحب الشاشة: فوق الشريط السفليّ عند الراكبة، وفوق «ابدأ الاستقبال» عند الكابتنة — لا يغطّي زرّاً.

import { StyleSheet, View } from 'react-native';
import { elevation, fonts } from '@taxo/core';

import { LineIcon } from './Icon';
import { Press, Txt } from './primitives';
import { useUi } from './theme';

export function WomenNotice({ text, closeLabel, bottom, onClose }: { text: string; closeLabel: string; bottom: number; onClose: () => void }) {
  const ui = useUi();
  return (
    <View testID="women-notice" accessibilityLiveRegion="polite" style={[styles.box, { bottom, backgroundColor: ui.c.surface, borderColor: ui.c.line, elevation: elevation.floating }]}>
      <View style={[styles.icon, { backgroundColor: ui.c.brandSoft }]}>
        <LineIcon name="group" size={18} color={ui.c.accentText} />
      </View>
      <Txt style={styles.text}>{text}</Txt>
      <Press testID="women-notice-close" label={closeLabel} onPress={onClose} style={styles.close}>
        <LineIcon name="close" size={18} color={ui.c.muted} />
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', start: 14, end: 14, minHeight: 60, borderRadius: 22, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 12, paddingEnd: 4, paddingVertical: 6 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 21 },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
