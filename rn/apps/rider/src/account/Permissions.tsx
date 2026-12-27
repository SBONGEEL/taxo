// **«الأذونات»** (`/account/permissions`) بمنطق `screens/Permissions.tsx` ونصوصِها حرفاً — صفٌّ لكلِّ إذنٍ **يعلنه بيانُ هذه الحزمة** بحاله الحيّ
// وسببِه وزرٍّ يطلبه أو يفتح صفحتَه. **الحالُ تُقرأ في كلِّ فتحةٍ وعند كلِّ عودة** — صاحبُ الهاتف يغيّر الإذنَ من إعداداته ولا يمرّ بنا.
// **ولا مانعَ هنا**: الراكبُ يطلب رحلتَه بلا أيٍّ منها (يختار الانطلاقَ بالدبوس)، فالصفوفُ حالٌ لا شرط.
//
// **ما تحتها**: `lib/permissions-center` و`lib/permission-enable` منقولان بايتاً ببايت، وتحتهما مقابلُ ملحق `Permissions` بما في React Native
// وحدَه (`bridge/capacitor/permissions.ts`). **فالصفُّ في هذه النسخة واحد — الموقع**: الإشعاراتُ والميكروفونُ وملءُ الشاشة ليست في بيانها بعد،
// وزرُّ الموقع في الهاتف (GPS) لا يُقرأ بلا وحدةٍ أصليّة فلا صفَّ له («لا نعرف» لا «مطفأ»).

import { useCallback, useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, LineIcon, OrangeHeader, Sheet, Skeleton, Txt, useUi, type LineName } from '@taxo/ui';

import { tr } from '@/lib/i18n';
import { enableLocationServices, enablePermission, hintFor, type Hint } from '@/lib/permission-enable';
import {
  PERMISSION_META,
  centerAvailable,
  ordered,
  readBrand,
  readLocationSignals,
  readPermissions,
  type OpenedAt,
  type PermissionKey,
  type PermissionRow,
  type PermissionState,
} from '@/lib/permissions-center';

/** أيقوناتُ ما يعلنه بيانُ الراكب وحدَه — بالمفتاح لا بالترتيب */
const ROW_ICON: Partial<Record<PermissionKey, LineName>> = {
  location: 'pin',
  location_background: 'locate',
  notifications: 'bell',
  full_screen: 'chevrons',
};

export function Permissions({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [rows, setRows] = useState<PermissionRow[] | null>(null);
  const [openedAt, setOpenedAt] = useState<Partial<Record<PermissionKey, OpenedAt | null>>>({});
  const [gps, setGps] = useState<PermissionState>('unknown');
  const [brandRaw, setBrandRaw] = useState('');
  const [pending, setPending] = useState<{ hint: Hint; key: PermissionKey } | null>(null);
  useEffect(() => {
    void readBrand().then(setBrandRaw);
  }, []);

  const read = useCallback(async () => {
    setRows(ordered(await readPermissions(), 'rider'));
    setGps((await readLocationSignals()).services);
  }, []);

  useEffect(() => {
    void read();
    // تُقرأ ثانيةً عند العودة من إعدادات النظام أو من حواره
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void read();
    });
    return () => sub.remove();
  }, [read]);

  /** **«تفعيل»**: حوارُ النظام أوّلاً، والرفضُ النهائيُّ يفتح صفحةَ التطبيق؛ وما يحتاج اختياراً على صفحة النظام يسبقه تلميح */
  async function grant(key: PermissionKey, skipHint = false) {
    const hint = skipHint ? null : hintFor(key, brandRaw);
    if (hint) {
      setPending({ hint, key });
      return;
    }
    const where = await enablePermission(key);
    const opened: OpenedAt | null = where === 'granted' || where === 'denied' || where === 'dialog' ? null : where;
    setOpenedAt((current) => ({ ...current, [key]: opened }));
    void read();
  }

  const available = centerAvailable();
  const list = rows ?? [];
  const done = list.filter((row) => row.state === 'on').length + (gps === 'on' ? 1 : 0);
  const total = list.length + (gps === 'unknown' ? 0 : 1);
  const ready = total > 0 && done >= total;
  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-permissions">
      <OrangeHeader testID="permissions-header">
        <View style={styles.head}>
          <IconButton testID="permissions-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="permissions-title">
            {tr('الأذونات')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!available ? (
          <View style={[styles.note, { backgroundColor: ui.c.sunken }]} accessibilityRole="summary" testID="permissions-unavailable">
            <LineIcon name="help" size={20} color={ui.c.muted} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {tr('هذه الصفحة تقرأ أذونات الهاتف من التطبيق المثبَّت بإصداره الأحدث — حدّث التطبيق من المتجر ثم افتحها.')}
            </Txt>
          </View>
        ) : null}

        {available && rows === null ? <Skeleton height={120} round={radius.card} /> : null}

        {available && rows ? (
          <View style={card} accessibilityLabel={tr('جاهزية التطبيق')} testID="permissions-ready">
            <View style={styles.line}>
              <LineIcon name={ready ? 'check' : 'lock'} size={20} color={ready ? ui.c.success : ui.c.text} />
              <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                {tr('جاهزية التطبيق')}
              </Txt>
              <Txt v="label" color={ui.c.text} style={styles.num} testID="permissions-ready-count">
                {`${done}/${total}`}
              </Txt>
            </View>
            <View style={[styles.track, { backgroundColor: ui.c.sunken }]}>
              <View style={[styles.fill, { backgroundColor: ready ? ui.c.success : ui.c.accent, width: `${total > 0 ? Math.round((done / total) * 100) : 0}%` }]} />
            </View>
          </View>
        ) : null}

        {gps === 'off' ? (
          <RowCard
            testID="permissions-gps"
            icon="pin"
            on={false}
            label={tr('الموقع في الهاتف مطفأ')}
            why={tr('زرّ الموقع (GPS) في الهاتف مطفأ، فلا نعرف نقطة انطلاقك ولو مُنح الإذن.')}
            action={tr('تفعيل')}
            onAction={() => void enableLocationServices().then(() => read())}
          />
        ) : null}

        {list.map((row) => {
          const meta = PERMISSION_META[row.key];
          const on = row.state === 'on';
          const where = openedAt[row.key];
          return (
            <RowCard
              key={row.key}
              testID={`permissions-${row.key}`}
              icon={ROW_ICON[row.key] ?? 'lock'}
              on={on}
              label={tr(meta.label)}
              why={tr(meta.why.rider)}
              action={on ? undefined : row.state === 'unknown' ? tr('تحقّق') : tr('تفعيل')}
              onAction={() => void grant(row.key)}
              steps={!on && (where === 'details' || where === 'none') ? meta.steps.map((step) => tr(step)) : undefined}
            />
          );
        })}
      </ScrollView>

      <HintSheet
        hint={pending?.hint ?? null}
        onGo={() => {
          const target = pending;
          setPending(null);
          if (target) void grant(target.key, true);
        }}
        onClose={() => setPending(null)}
      />
    </View>
  );
}

function RowCard({
  testID,
  icon,
  on,
  label,
  why,
  action,
  onAction,
  steps,
}: {
  testID: string;
  icon: LineName;
  on: boolean;
  label: string;
  why: string;
  action?: string;
  onAction: () => void;
  steps?: readonly string[];
}) {
  const ui = useUi();
  const soft = on ? ui.c.successSoft : ui.c.dangerSoft;
  const ink = on ? ui.c.success : ui.c.danger;
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={testID}>
      <View style={styles.line}>
        <View style={[styles.tile, { backgroundColor: soft }]}>
          <LineIcon name={icon} size={18} color={ink} />
        </View>
        <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
          {label}
        </Txt>
        {on ? (
          <View style={[styles.chip, { backgroundColor: soft }]} testID={`${testID}-state`}>
            <Txt v="caption" color={ink} style={styles.strong}>
              {tr('مفعّل')}
            </Txt>
          </View>
        ) : null}
      </View>
      {why ? (
        <Txt v="caption" color={ui.c.muted}>
          {why}
        </Txt>
      ) : null}
      {steps ? (
        <View style={styles.steps}>
          {steps.map((item, index) => (
            <View key={item} style={styles.step}>
              <Txt v="caption" color={ui.c.muted} style={styles.num}>
                {`${index + 1}.`}
              </Txt>
              <Txt v="caption" color={ui.c.muted} style={styles.grow}>
                {item}
              </Txt>
            </View>
          ))}
        </View>
      ) : null}
      {action ? <Button testID={`${testID}-open`} label={action} kind="soft" size="md" onPress={onAction} /> : null}
    </View>
  );
}

/** **التلميحُ المرئيُّ قبل صفحة النظام** — رسمٌ صغيرٌ لما سيظهر والمطلوبُ لمسُه مميَّز، ثمّ «متابعة» */
function HintSheet({ hint, onGo, onClose }: { hint: Hint | null; onGo: () => void; onClose: () => void }) {
  const ui = useUi();
  return (
    <Sheet open={hint !== null} onClose={onClose} title={hint ? tr(hint.title) : ''} testID="permissions-hint">
      {hint ? (
        <View style={styles.hint}>
          <View style={[styles.mock, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]} accessible={false} importantForAccessibility="no-hide-descendants">
            <Txt v="caption" color={ui.c.muted} style={styles.num}>
              TAXO
            </Txt>
            {hint.kind === 'dialog' ? (
              <View style={styles.line}>
                {hint.items.map((item, index) => (
                  <View key={item} style={[styles.mockBtn, { backgroundColor: index === hint.pick ? ui.c.accent : ui.c.surface, borderColor: ui.c.line }]}>
                    <Txt v="label" color={index === hint.pick ? ui.c.onAccent : ui.c.text} center style={styles.strong}>
                      {tr(item)}
                    </Txt>
                  </View>
                ))}
              </View>
            ) : (
              hint.items.map((item, index) => {
                const picked = hint.kind === 'toggle' || index === hint.pick;
                return (
                  <View key={item} style={[styles.mockRow, { backgroundColor: ui.c.surface, borderColor: picked ? ui.c.accent : ui.c.line }]}>
                    <View style={[hint.kind === 'toggle' ? styles.mockSwitch : styles.mockRadio, { borderColor: picked ? ui.c.accent : ui.c.muted, backgroundColor: picked ? ui.c.accent : 'transparent' }]} />
                    <Txt v="label" color={ui.c.text} style={[styles.grow, picked ? styles.strong : null]}>
                      {tr(item)}
                    </Txt>
                  </View>
                );
              })
            )}
          </View>
          {hint.note ? (
            <Txt v="caption" color={ui.c.muted}>
              {tr(hint.note)}
            </Txt>
          ) : null}
          <Button testID="permissions-hint-go" label={tr('متابعة')} onPress={onGo} />
          <Button testID="permissions-hint-later" label={tr('ليس الآن')} kind="ghost" onPress={onClose} />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chip: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  steps: { gap: space.md },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  hint: { gap: space.lg },
  mock: { borderRadius: radius.field, borderWidth: 1, padding: space.lg, gap: space.md },
  mockRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: 12, borderWidth: 1, padding: space.lg },
  mockRadio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
  mockSwitch: { width: 34, height: 18, borderRadius: 9, borderWidth: 2 },
  mockBtn: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: space.lg },
});
