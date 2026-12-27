// **«الخدمة النسائية»** (`/account/settings/women`) بمنطق `screens/t2/WomenModeT2.tsx` ونصوصِها حرفاً — **بمفتاحها وحالتها كما هي، بلا إبراز**
// (أمرُ المالك): لا تُرى إلا للكابتنة حيث الخدمةُ مشتعلةٌ في سوقها، وصفُّها في «الإعدادات» يفتحها؛ وغيرُها يرى التفضيلَ الثلاثيَّ هناك كما كان.
//
// **بسلوك اليوم حرفاً**: التفضيلُ ثلاثيٌّ ويُطابَق في الاتجاهين، **والحفظُ بلمسة الاختيار** (`PATCH /drivers/me`)، **والمعروضُ من الملفّ لا من حالٍ
// محلّيّة**. و«الشروط» حالٌ تُقرأ من الملفّ ولا تُكتب: ختمُ المشرف لجنسها، واعتمادُ حسابها. فلا شيءَ هنا يغيّر مطابقة.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { IconButton, LineIcon, OrangeHeader, Press, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { updateDriver } from '@/api/endpoints';
import type { GenderPreference } from '@/api/types';
import { useFeature } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';

/** **الخياراتُ الثلاثةُ القائمة** بترتيب اللوحة («راكبات فقط» أوّلاً) — وكلُّ سطرٍ يصف المطابقةَ كما تقع */
const OPTIONS: { value: GenderPreference; title: string; sub: string }[] = [
  { value: 'female', title: tr('الراكبات فقط'), sub: tr('لا تصلك إلا طلبات الراكبات.') },
  { value: 'any', title: tr('الجميع'), sub: tr('يصلك كل راكبٍ يقبل تفضيلُه كابتنة.') },
  { value: 'male', title: tr('الرجال فقط'), sub: tr('لا يصلك إلا الركّاب الرجال.') },
];

/** شرطٌ بحاله — مستوفىً بعلامة النجاح، أو منتظَرٌ بعلامة التنبيه وسطرٍ يقول ما ينتظره */
function Condition({ ok, title, wait, testID }: { ok: boolean; title: string; wait: string; testID: string }) {
  const ui = useUi();
  return (
    <View style={styles.cond} testID={testID}>
      <View style={[styles.mark, { backgroundColor: ok ? ui.c.successSoft : ui.c.warningSoft }]}>
        <LineIcon name={ok ? 'check' : 'alert'} size={16} color={ok ? ui.c.success : ui.c.warning} />
      </View>
      <View style={styles.grow}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {title}
        </Txt>
        {ok ? null : (
          <Txt v="caption" color={ui.c.muted}>
            {wait}
          </Txt>
        )}
      </View>
    </View>
  );
}

export function WomenMode({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const { profile, refresh } = useDriver();
  const { user } = useSession();
  const womenService = useFeature(user?.country_code, 'women_service_enabled');
  const available = user?.gender === 'female';
  const preference: GenderPreference = profile?.driver.gender_preference ?? 'any';
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // **لا يُرى منها شيءٌ حيث الخدمةُ مطفأة، ولا لغير الكابتنة** — رجوعٌ إلى «الإعدادات»
  const shown = womenService && available;
  useEffect(() => {
    if (!shown) onBack();
  }, [shown, onBack]);
  if (!shown) return null;

  const stamped = user?.gender === 'female' && user.gender_verified_at !== null;

  /** الحفظُ بلمسة الاختيار — وعند الفشل يبقى المعروضُ ما في الملفّ */
  async function savePreference(next: GenderPreference) {
    setSaving(true);
    setError(null);
    setDone(null);
    try {
      await updateDriver({ gender_preference: next });
      await refresh();
      setDone(tr('حُفظ ✓'));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الحفظ'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-women">
      <OrangeHeader testID="women-header">
        <View style={styles.head}>
          <IconButton testID="women-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="women-title">
            {tr('الخدمة النسائية')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="women-hero">
          <Txt v="title" color={ui.c.text}>
            {tr('استقبلي راكبات فقط.')}
          </Txt>
          <Txt v="label" color={ui.c.muted}>
            {tr('حين تختارين «الراكبات فقط» لا تصلك إلا طلبات الراكبات.')}
          </Txt>
        </View>

        <Txt v="label" color={ui.c.muted} style={styles.strong}>
          {tr('الشروط')}
        </Txt>
        <View style={[styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
          <Condition testID="women-cond-identity" ok={stamped} title={tr('هويتك موثّقة')} wait={tr('يثبّته المشرف من هويتك — وقبله لا تصلك طلبات من طلبت كابتنة.')} />
          {profile ? (
            <Condition testID="women-cond-account" ok={profile.driver.status === 'approved'} title={tr('حسابك ووثائقك معتمدة')} wait={tr('تصلك الطلبات بعد اعتماد حسابك.')} />
          ) : null}
        </View>

        <Txt v="label" color={ui.c.muted} style={styles.strong}>
          {tr('ما الطلبات التي تصلك؟')}
        </Txt>
        {/* **الحفظُ بلمسة الاختيار** — ولا حفظان معاً: الخياراتُ معطّلةٌ ما دام الحفظُ جارياً */}
        <View style={styles.stack} accessibilityLabel={tr('ما الطلبات التي تصلك؟')}>
          {OPTIONS.map((option) => {
            const on = preference === option.value;
            return (
              <Press
                key={option.value}
                testID={`women-option-${option.value}`}
                label={option.title}
                disabled={saving}
                onPress={() => {
                  if (!on) void savePreference(option.value);
                }}
                style={[styles.option, { backgroundColor: ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line, borderWidth: on ? 2 : 1 }]}
              >
                <View style={[styles.radio, { borderColor: on ? ui.c.accent : ui.c.muted }]}>{on ? <View style={[styles.dot, { backgroundColor: ui.c.accent }]} /> : null}</View>
                <View style={styles.grow}>
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {option.title}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted}>
                    {option.sub}
                  </Txt>
                </View>
              </Press>
            );
          })}
        </View>

        {/* **شرحُ المطابقة** — يجيب «لماذا قلّت طلباتي؟» (نصُّ «الإعدادات» حرفاً) */}
        <View style={[styles.card, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]} testID="women-explain">
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {tr('كيف تعمل المطابقة')}
          </Txt>
          <Txt v="label" color={ui.c.muted}>
            {tr('تصلك الرحلة فقط إذا قبِل تفضيلُ الراكب جنسَك، وقبِل تفضيلُك جنسَه — الاتجاهان معاً. فراكبٌ اختار «الجميع» لن تصله رحلتُك إن كان تفضيلُك «النساء فقط».')}
          </Txt>
        </View>

        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="women-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}
        {done ? (
          <View style={[styles.note, { backgroundColor: ui.c.successSoft }]} testID="women-done">
            <LineIcon name="check" size={18} color={ui.c.success} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {done}
            </Txt>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  stack: { gap: space.md },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  list: { borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space.xxl, paddingVertical: space.md },
  cond: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.md },
  mark: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, padding: space.xl },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  strong: { fontFamily: fonts.bold },
});
