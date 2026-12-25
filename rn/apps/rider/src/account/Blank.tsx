// **حالٌ فارغةٌ داخل صفحةٍ لها مخرجُها** (سهمُ الرجوع في رأسها) — أيقونةٌ وعنوانٌ وسطرٌ يدلّ، كـ`BlankT2` في التطبيق الحاليّ.
// (`StateView` من نظام التصميم يوجب زرّاً — وهو للصفحة التي لا مخرجَ لها غيرُه.)

import { StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { LineIcon, type LineName, Txt, useUi } from '@taxo/ui';

export function Blank({ icon, title, hint, testID }: { icon: LineName; title: string; hint?: string; testID?: string }) {
  const ui = useUi();
  return (
    <View style={styles.root} testID={testID}>
      <View style={[styles.medal, { backgroundColor: ui.c.sunken }]}>
        <LineIcon name={icon} size={26} color={ui.c.muted} />
      </View>
      <Txt v="heading" color={ui.c.text} center>
        {title}
      </Txt>
      {hint ? (
        <Txt v="label" color={ui.c.muted} center>
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: space.lg, paddingVertical: space.section, paddingHorizontal: space.xxl },
  medal: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
