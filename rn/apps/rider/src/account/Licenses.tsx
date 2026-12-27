// **«حول التطبيق والتراخيص»** (`/account/licenses`) بمنطق `screens/t2/LicensesT2.tsx` ونصوصِها: إصدارُ التطبيق، ونسبةُ بيانات الخرائط
// كاملةً من `lib/map-credits.ts` — وكلُّ صفٍّ يفتح صفحةَ رخصته خارج التطبيق. (أختُ شاشة الكابتن — النصوصُ نفسُها في التطبيقين.)

import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { App } from '@capacitor/app';
import { fonts, radius, space } from '@taxo/core';
import { IconButton, LineIcon, OrangeHeader, Press, Txt, useUi } from '@taxo/ui';

import { tr } from '@/lib/i18n';
import { MAP_CREDITS } from '@/lib/map-credits';

export function Licenses({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    App.getInfo()
      .then((info) => {
        // اسمُ الإصدار قد يكون فارغاً في الجسر ⇒ «TAXO (2110)» لا «TAXO  (2110)» بفراغَين
        if (live) setVersion(info.version ? `${info.version} (${info.build})` : `(${info.build})`);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-licenses">
      <OrangeHeader testID="licenses-header">
        <View style={styles.head}>
          <IconButton testID="licenses-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="licenses-title">
            {tr('حول التطبيق والتراخيص')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {version ? (
          <Txt v="label" color={ui.c.muted} style={styles.version} testID="licenses-version">
            {`TAXO ${version}`}
          </Txt>
        ) : null}
        <Txt v="label" color={ui.c.muted} style={styles.strong}>
          {tr('بياناتُ الخرائط والبحث')}
        </Txt>
        <View style={[styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
          {MAP_CREDITS.map((credit) => (
            <Press
              key={credit.key}
              testID={`licenses-${credit.key}`}
              label={credit.name}
              role="link"
              onPress={() => void Linking.openURL(credit.url).catch(() => undefined)}
              style={styles.row}
            >
              <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
                <LineIcon name="map" size={18} color={ui.c.text} />
              </View>
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={[styles.strong, styles.ltr]}>
                  {credit.name}
                </Txt>
                <Txt v="caption" color={ui.c.muted}>
                  {tr(credit.what)}
                </Txt>
              </View>
              <LineIcon name="forward" size={16} color={ui.c.muted} />
            </Press>
          ))}
        </View>
        <Txt v="caption" color={ui.c.muted} testID="licenses-note">
          {tr('تظهر هذه النسبةُ مختصرةً على الخريطة نفسِها — المس ⓘ في زاويتها لتراها.')}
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
  version: { fontFamily: fonts.num, textAlign: 'left', writingDirection: 'ltr' },
  strong: { fontFamily: fonts.bold },
  ltr: { writingDirection: 'ltr' },
  list: { borderRadius: radius.card, borderWidth: 1, paddingVertical: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xxl, paddingVertical: space.lg, minHeight: 64 },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
