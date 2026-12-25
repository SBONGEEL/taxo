// عُدّةُ صفحات العمل المجدول («الحجوز المضمونة» · «مشاويرُ ثابتة» · «بين المدن») — أخواتٌ بعُدّةٍ واحدة كما في الأصل (`guarantees.css`):
// الرأس · عنوانُ القسم · بطاقةُ الحجز بنقطتَي مسارها · البلاغ · الفراغ — بالرموز وحدَها.

import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { IconButton, LineIcon, type LineName, OrangeHeader, Skeleton, Txt, useUi } from '@taxo/ui';

import { tr } from '@/lib/i18n';
import { digits } from '@/lib/utils';

/** الصفحة: رأسٌ برتقاليٌّ برجوع، ومحتوًى يُمرَّر */
export function Board({ testID, title, onBack, children }: { testID: string; title: string; onBack: () => void; children: ReactNode }) {
  const ui = useUi();
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID={testID}>
      <OrangeHeader testID={`${testID}-header`}>
        <View style={styles.head}>
          <IconButton testID={`${testID}-back`} icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID={`${testID}-title`}>
            {title}
          </Txt>
        </View>
      </OrangeHeader>
      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}

/** السطرُ التمهيديُّ تحت الرأس — وفيه مقطعٌ مُبرَز */
export function Lede({ before, strong, after }: { before: string; strong: string; after: string }) {
  const ui = useUi();
  return (
    <Txt v="label" color={ui.c.muted} style={styles.lede}>
      {before}{' '}
      <Txt v="label" color={ui.c.text} style={styles.strong}>
        {strong}
      </Txt>
      {after}
    </Txt>
  );
}

export function Section({ title, count }: { title: string; count?: number }) {
  const ui = useUi();
  return (
    <View style={styles.section}>
      <Txt v="heading" style={styles.grow}>
        {title}
      </Txt>
      {count !== undefined ? (
        <Txt v="label" color={ui.c.muted} style={styles.strong}>
          {digits(String(count))}
        </Txt>
      ) : null}
    </View>
  );
}

/** بلاغٌ تحت بطاقةٍ أو في رأس الصفحة: نجاحٌ أو خطر */
export function Note({ tone, text, testID }: { tone: 'ok' | 'danger'; text: string; testID?: string }) {
  const ui = useUi();
  const ok = tone === 'ok';
  return (
    <View
      style={[styles.note, { backgroundColor: ok ? ui.c.successSoft : ui.c.dangerSoft }]}
      accessibilityRole={ok ? 'text' : 'alert'}
      accessibilityLiveRegion={ok ? 'polite' : 'assertive'}
      testID={testID}
    >
      <LineIcon name={ok ? 'check' : 'alert'} size={18} color={ok ? ui.c.success : ui.c.danger} />
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {text}
      </Txt>
    </View>
  );
}

export function Empty({ text, testID }: { text: string; testID?: string }) {
  const ui = useUi();
  return (
    <View style={[styles.empty, { backgroundColor: ui.c.sunken }]} testID={testID}>
      <Txt v="label" color={ui.c.muted} style={styles.center}>
        {text}
      </Txt>
    </View>
  );
}

export function Waiting({ testID }: { testID?: string }) {
  return (
    <View style={styles.wait} testID={testID} accessibilityState={{ busy: true }}>
      <Skeleton height={148} round={radius.card} />
      <Skeleton height={148} round={radius.card} />
    </View>
  );
}

/** تلميحٌ خافتٌ داخل البطاقة */
export function Hint({ text, center }: { text: string; center?: boolean }) {
  const ui = useUi();
  return (
    <Txt v="caption" color={ui.c.muted} style={center ? styles.center : undefined}>
      {text}
    </Txt>
  );
}

/** **بطاقةُ الحجز** — رأسٌ (متى + شارة)، والمسارُ بنقطتيه، وسطرا المال، ثمّ أفعالُها. `lit` بجمرٍ خافت: ما يُسأل عنه الآن أو ما اعتمده */
export function BoardCard({
  testID,
  icon,
  when,
  time,
  chip,
  from,
  to,
  lit,
  children,
}: {
  testID: string;
  icon: LineName;
  when: string;
  /** ساعةٌ بخاناتٍ لاتينيّة تُكتب بعد اليوم */
  time?: string;
  chip?: string;
  from?: string | null;
  to?: string | null;
  lit?: boolean;
  children: ReactNode;
}) {
  const ui = useUi();
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: lit ? ui.c.accent : ui.c.line }]} testID={testID}>
      <View style={styles.top}>
        <View style={styles.when}>
          <LineIcon name={icon} size={18} color={ui.c.accent} />
          <Txt v="bodyStrong" numberOfLines={2} style={styles.grow}>
            {when}
            {time ? ` ${time}` : ''}
          </Txt>
        </View>
        {chip ? (
          <View style={[styles.chip, { backgroundColor: ui.c.sunken }]}>
            <Txt v="caption" color={ui.c.text} style={styles.strong}>
              {chip}
            </Txt>
          </View>
        ) : null}
      </View>
      {from !== undefined || to !== undefined ? (
        <View style={styles.route}>
          <View style={styles.place}>
            <View style={[styles.dot, { borderColor: ui.c.muted }]} />
            <Txt v="label" color={ui.c.muted} numberOfLines={2} style={styles.grow}>
              {from ?? tr('نقطة على الخريطة')}
            </Txt>
          </View>
          <View style={styles.place}>
            <View style={[styles.dot, { borderColor: ui.c.accent, backgroundColor: ui.c.accent }]} />
            <Txt v="label" color={ui.c.text} numberOfLines={2} style={[styles.grow, styles.strong]}>
              {to ?? tr('نقطة على الخريطة')}
            </Txt>
          </View>
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** سطرا المال في البطاقة — **لا يُجمعان ولا يُضربان** (§14): كلٌّ كما وصل */
export function MoneyLines({ first, second }: { first: ReactNode; second: ReactNode }) {
  const ui = useUi();
  return (
    <View style={[styles.money, { borderColor: ui.c.line }]}>
      <Txt v="label" color={ui.c.text}>
        {first}
      </Txt>
      <Txt v="label" color={ui.c.accentText} style={styles.strong}>
        {second}
      </Txt>
    </View>
  );
}

export const boardStyles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: space.md },
  action: { flex: 1 },
  strong: { fontFamily: fonts.bold },
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.lg, paddingBottom: space.section },
  lede: { lineHeight: 22 },
  strong: { fontFamily: fonts.bold },
  center: { textAlign: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, padding: space.lg },
  empty: { borderRadius: radius.card, padding: space.xl },
  wait: { gap: space.lg },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.lg, gap: space.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  when: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md },
  chip: { borderRadius: 999, paddingHorizontal: space.md, paddingVertical: 3 },
  route: { gap: space.md },
  place: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  money: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.md, gap: 2 },
});
