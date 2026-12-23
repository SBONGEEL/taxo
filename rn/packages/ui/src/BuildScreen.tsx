// **شاشةُ بيان البناء** — ما تعرضه الحزمةُ التجريبيّة في المرحلة 0: أيُّ تطبيقٍ هي، ومن أيِّ إيداعٍ بُنيت.
// **ليست تصميماً**: الشاشاتُ المعتمدة (النسخة ج) تُبنى بعد أن تنجح التجاربُ الثلاث (docs/rn/PLAN.md §٨).

import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { type AppKind, type Direction, buildInfo, palette } from '@taxo/core';

const LABEL: Record<AppKind, { ar: string; fr: string }> = {
  rider: { ar: 'الراكب', fr: 'Passager' },
  captain: { ar: 'الكابتن', fr: 'Chauffeur' },
};

interface Props {
  app: AppKind;
  /** سطورُ قياسٍ يمرّرها التطبيق (اللغةُ، الخادم…) — تُقرأ من الهاتف بدل أن تُفترض. */
  lines?: readonly string[];
  /** اتّجاهُ الواجهة من لغة التطبيق — يُحمل على الجذر صريحاً فلا يتبع لغةَ الهاتف */
  direction?: Direction;
  children?: ReactNode;
}

export function BuildScreen({ app, lines = [], direction = 'rtl', children }: Props) {
  const p = palette(useColorScheme());
  const info = buildInfo(app);
  const fr = direction === 'ltr';
  const text = { writingDirection: direction, textAlign: 'center' } as const;
  return (
    <ScrollView
      style={{ backgroundColor: p.bg }}
      contentContainerStyle={[styles.root, { direction }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.card, { backgroundColor: p.surface }]}>
        <Text style={[styles.brand, { color: p.text }]} accessibilityLabel="TAXO">
          TA<Text style={{ color: p.accent }}>X</Text>O
        </Text>
        <View style={[styles.pill, { backgroundColor: p.accent }]}>
          <Text style={[styles.pillText, { color: p.onAccent }]}>{fr ? LABEL[app].fr : LABEL[app].ar}</Text>
        </View>
        <Text style={[styles.note, text, { color: p.text }]}>
          {fr ? 'Version d’essai — les fondations' : 'نسخة تجريبيّة — الأساس'}
        </Text>
        <Text style={[styles.meta, text, { color: p.muted }]}>
          {fr ? `Build ${info.versionCode} · ${info.commit}` : `البناء ${info.versionCode} · ${info.commit}`}
        </Text>
        {lines.map((line) => (
          <Text key={line} style={[styles.meta, text, { color: p.muted }]}>
            {line}
          </Text>
        ))}
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    alignSelf: 'stretch',
    alignItems: 'center',
    borderRadius: 28,
    paddingVertical: 36,
    paddingHorizontal: 24,
    gap: 14,
  },
  brand: { fontSize: 40, fontWeight: '800', letterSpacing: 1 },
  pill: { borderRadius: 16, paddingHorizontal: 16, paddingVertical: 6 },
  pillText: { fontSize: 16, fontWeight: '700' },
  note: { fontSize: 17, fontWeight: '600' },
  meta: { fontSize: 13 },
});
