// **شاشةُ بيان البناء** — ما تعرضه الحزمةُ التجريبيّة في المرحلة 0: أيُّ تطبيقٍ هي، ومن أيِّ إيداعٍ بُنيت.
// **ليست تصميماً**: الشاشاتُ الحقيقيّة تُبنى بعد أن يقول المالك «معتمد» للّوحة (CLAUDE.md: لوحةٌ ⇐ موافقة ⇐ شيفرة).

import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import { type AppKind, buildInfo, palette } from '@taxo/core';

const LABEL: Record<AppKind, string> = {
  rider: 'الراكب',
  captain: 'الكابتن',
};

/** `lines`: سطورُ قياسٍ يمرّرها التطبيق (اللغةُ، الخادم…) — تُقرأ من الهاتف بدل أن تُفترض. */
export function BuildScreen({ app, lines = [] }: { app: AppKind; lines?: readonly string[] }) {
  const p = palette(useColorScheme());
  const info = buildInfo(app);
  return (
    <View style={[styles.root, { backgroundColor: p.bg }]}>
      <View style={[styles.card, { backgroundColor: p.surface }]}>
        <Text style={[styles.brand, { color: p.text }]} accessibilityLabel="TAXO">
          TA<Text style={{ color: p.accent }}>X</Text>O
        </Text>
        <View style={[styles.pill, { backgroundColor: p.accent }]}>
          <Text style={[styles.pillText, { color: p.onAccent }]}>{LABEL[app]}</Text>
        </View>
        <Text style={[styles.note, { color: p.text }]}>نسخة تجريبيّة — الأساس</Text>
        <Text style={[styles.meta, { color: p.muted }]}>
          {`البناء ${info.versionCode} · ${info.commit}`}
        </Text>
        {lines.map((line) => (
          <Text key={line} style={[styles.meta, { color: p.muted }]}>
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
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
  note: { fontSize: 17, fontWeight: '600', writingDirection: 'rtl' },
  meta: { fontSize: 13, writingDirection: 'rtl' },
});
