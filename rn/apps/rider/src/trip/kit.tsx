// قطعٌ صغيرةٌ تتكرّر في أوراق الطلب (الطرد · بالساعة · «لشخص آخر» · الخيارات) — بلغة التذكرة ورموزها.

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { type LineName, LineIcon, Press, Txt, useUi } from '@taxo/ui';

/** عنوانُ قسمٍ داخل ورقة */
export function Head({ text }: { text: string }) {
  return <Txt style={styles.head}>{text}</Txt>;
}

/** سطرٌ هادئٌ بأيقونته — ما يُحفظ وما يُخفى ومن يدفع */
export function Hint({ icon, text, testID }: { icon: LineName; text: string; testID?: string }) {
  const ui = useUi();
  return (
    <View style={styles.hint} testID={testID}>
      <LineIcon name={icon} size={15} color={ui.c.muted} />
      <Txt color={ui.c.muted} style={styles.hintText}>
        {text}
      </Txt>
    </View>
  );
}

/** بطاقةُ اختيارٍ من اختيارَين أو ثلاثة: عنوانٌ ووصفٌ وعلامة */
export function Choice({ on, title, hint, icon, disabled, onPress, testID }: { on: boolean; title: string; hint?: string; icon: LineName; disabled?: boolean; onPress: () => void; testID: string }) {
  const ui = useUi();
  return (
    <Press
      testID={testID}
      role="radio"
      selected={on}
      disabled={disabled}
      onPress={onPress}
      label={hint ? `${title} — ${hint}` : title}
      style={[styles.choice, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : 'transparent', opacity: disabled ? 0.5 : 1 }]}
    >
      <LineIcon name={icon} size={20} color={on ? ui.c.accent : ui.c.muted} />
      <View style={styles.choiceText}>
        <Txt style={styles.choiceTitle}>{title}</Txt>
        {hint ? (
          <Txt color={ui.c.muted} style={styles.hintText}>
            {hint}
          </Txt>
        ) : null}
      </View>
      {on ? <LineIcon name="check" size={19} color={ui.c.accent} /> : null}
    </Press>
  );
}

/** مربّعُ إقرارٍ أو خيارٌ يُشعل ويُطفأ — والمعطَّلُ يقول علّتَه في مكان وصفه */
export function Check({ on, text, body, disabled, onPress, testID, children }: { on: boolean; text: string; body?: string; disabled?: boolean; onPress: () => void; testID: string; children?: ReactNode }) {
  const ui = useUi();
  return (
    <Press
      testID={testID}
      role="checkbox"
      checked={on}
      disabled={disabled}
      onPress={onPress}
      label={body ? `${text} — ${body}` : text}
      style={[styles.choice, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : 'transparent', opacity: disabled ? 0.55 : 1 }]}
    >
      <View style={[styles.box, { borderColor: on ? ui.c.accent : ui.c.muted, backgroundColor: on ? ui.c.accent : 'transparent' }]}>{on ? <LineIcon name="check" size={14} color="#14161A" /> : null}</View>
      <View style={styles.choiceText}>
        <Txt style={styles.choiceTitle}>{text}</Txt>
        {body ? (
          <Txt color={ui.c.muted} style={styles.hintText}>
            {body}
          </Txt>
        ) : null}
        {children}
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  head: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, marginTop: space.sm },
  hint: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, paddingHorizontal: 2 },
  hintText: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  choice: { minHeight: 58, borderRadius: radius.field, borderWidth: 2, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xl, paddingVertical: space.md },
  choiceText: { flex: 1, minWidth: 0, gap: 1 },
  choiceTitle: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
