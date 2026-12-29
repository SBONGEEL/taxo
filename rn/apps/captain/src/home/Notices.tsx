// **تنبيهاتُ الرئيسيّة التي تُرى بلا أن يُبحث عنها** — بمنطق `components/PermissionNotice.tsx` و`components/t2/CliqAliasCard.tsx` ونصوصِهما حرفاً.
//
// **الأذونات**: كابتنٌ أُطفئت قناةُ طلباته يرى صمتاً يقرؤه «لا طلبات اليوم». فما بلا يقف العملُ أحمرُ («لا تصلك طلبات الآن»)، وما يُضعفه تنبيهٌ
// تحته — من السجلِّ الواحد (`lib/permission-rows`). **ولا تُفتح شاشةُ نظامٍ من تلقائها**: الزرُّ يفتحها بالضغط وحدَه. **والحالُ تُقرأ في كلِّ
// عودةٍ إلى التطبيق ولا تُخزَّن**. ومن لم يُقرأ حالُه لا يُرسم له تحذير.
//
// **وعنوانُ كليك**: الراكبُ لا يرى «ادفع بكليك» إلا لكابتنٍ له عنوان — بطاقةٌ هادئةٌ تقول ذلك وتفتح الإعدادات، و«ليس الآن» يُخفيها أسبوعاً.

import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, LineIcon, Txt, useUi } from '@taxo/ui';

import type { CountryCode } from '@/api/types';
import { useFeature } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { type PermissionStatus, alertsAvailable, permissionStatus } from '@/lib/offer-alert';
import { ROWS, type Row } from '@/lib/permission-rows';
import { usePermissionsReport } from '@/lib/permissions-report';

export function PermissionNotice({ country }: { country: CountryCode | undefined }) {
  const ui = useUi();
  const [state, setState] = useState<PermissionStatus | null>(null);
  // بلاغُ المطفأ إلى اللوحة — خلف `permissions_center`، ويُكتب حين تتغيّر الحالُ وحدَها
  usePermissionsReport(country, state);
  const read = useCallback(async () => setState(await permissionStatus()), []);
  useEffect(() => {
    void read();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void read();
    });
    return () => sub.remove();
  }, [read]);
  if (!alertsAvailable() || state === null) return null;
  const missing = ROWS.filter((row) => !row.read(state));
  const block = (severity: Row['severity'], title: string) => {
    const rows = missing.filter((row) => row.severity === severity);
    if (rows.length === 0) return null;
    const danger = severity === 'blocking';
    return (
      <View style={[styles.box, { backgroundColor: danger ? ui.c.dangerSoft : ui.c.warningSoft }]} accessibilityRole={danger ? 'alert' : undefined} testID={`home-permissions-${severity}`}>
        <View style={styles.head}>
          <LineIcon name="alert" size={20} color={danger ? ui.c.danger : ui.c.warning} />
          <Txt v="bodyStrong" color={ui.c.text} style={styles.grow}>
            {title}
          </Txt>
        </View>
        {rows.map((row) => (
          <View key={row.key} style={styles.row}>
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {row.label}
              </Txt>
              <Txt v="caption" color={ui.c.muted}>
                {row.why}
              </Txt>
            </View>
            {row.open ? <Button testID={`home-permission-${row.key}`} size="sm" kind={danger ? 'primary' : 'soft'} label={tr('افتح الإعداد')} onPress={() => void row.open?.()} /> : null}
          </View>
        ))}
      </View>
    );
  };
  return (
    <>
      {/* بلا الموقع لا يصله شيء؛ وبلا الإشعارات تصله وهو داخل التطبيق — فلا تُكذَّب «تستقبل الطلبات الآن» فوقها (S21 ٢٩/١٢) */}
      {block('blocking', missing.some((row) => row.key === 'location') ? tr('لا تصلك طلبات الآن') : ui.pick('لا تصلك الطلبات وأنت خارج التطبيق', 'Hors de l’application, vous ne recevez pas de demandes'))}
      {block('advisory', tr('ينقص ما يقوّي وصولَ الطلب'))}
    </>
  );
}

const KEY = 'taxo.cliq_card_snooze_until';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function snoozed(): boolean {
  try {
    return Number(localStorage.getItem(KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

export function CliqAliasCard({ country, onSettings }: { country: CountryCode | undefined; onSettings: () => void }) {
  const ui = useUi();
  const cliqOn = useFeature(country, 'cliq_enabled');
  const { profile } = useDriver();
  const [hidden, setHidden] = useState(snoozed);
  if (!cliqOn || profile === null || (profile.driver.cliq_alias ?? '').trim() || hidden) return null;
  const later = () => {
    try {
      localStorage.setItem(KEY, String(Date.now() + WEEK_MS));
    } catch {
      // التخزينُ محجوب: تُخفى في هذه الجلسة وحدَها
    }
    setHidden(true);
  };
  return (
    <View style={[styles.box, styles.cliq, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="home-cliq-card">
      <LineIcon name="phone" size={22} color={ui.c.accentText} />
      <View style={styles.grow}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {tr('أضف عنوان كليك')}
        </Txt>
        <Txt v="caption" color={ui.c.muted}>
          {tr('ليدفع لك الركّابُ بكليك مباشرةً إلى حسابك البنكيّ — يظهر لهم «ادفع بكليك» حين يكون لك عنوان.')}
        </Txt>
      </View>
      <Button testID="home-cliq-add" size="sm" kind="primary" label={tr('أضف')} onPress={onSettings} />
      <IconButton testID="home-cliq-later" icon="close" label={tr('ليس الآن')} onPress={later} />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  box: { borderRadius: radius.card, padding: space.lg, gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  cliq: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
});
