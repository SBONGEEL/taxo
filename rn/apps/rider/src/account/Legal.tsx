// **«الشروط والخصوصية»** (`/account/legal`) بمنطق `screens/t2/LegalT2.tsx` ونصوصِها: صفّان يفتحان صفحتي الموقع — صفحتا دولة الراكب
// ولغتِه من `lib/legal.ts` — في متصفّح الهاتف.

import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { IconButton, LineIcon, OrangeHeader, Press, Txt, useUi } from '@taxo/ui';

import { language, tr } from '@/lib/i18n';
import { legalPages } from '@/lib/legal';
import { useSession } from '@/lib/session';

export function Legal({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const { user } = useSession();
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-legal">
      <OrangeHeader testID="legal-header">
        <View style={styles.head}>
          <IconButton testID="legal-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="legal-title">
            {tr('الشروط والخصوصية')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
          {legalPages(user?.country_code, language).map((page) => {
            const label = page.key === 'privacy' ? tr('سياسة الخصوصية') : tr('شروط الاستخدام');
            return (
              <Press key={page.key} testID={`legal-${page.key}`} label={label} role="link" onPress={() => void Linking.openURL(page.url).catch(() => undefined)} style={styles.row}>
                <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
                  <LineIcon name={page.key === 'privacy' ? 'lock' : 'note'} size={18} color={ui.c.text} />
                </View>
                <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                  {label}
                </Txt>
                <LineIcon name="forward" size={16} color={ui.c.muted} />
              </Press>
            );
          })}
        </View>
        <Txt v="caption" color={ui.c.muted} testID="legal-note">
          {tr('تُفتحان على موقع TAXO — النصُّ المنشورُ نفسُه الذي وافقتَ عليه عند التسجيل.')}
        </Txt>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  strong: { fontFamily: fonts.bold },
  list: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xxl, paddingVertical: space.lg, minHeight: 64 },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
