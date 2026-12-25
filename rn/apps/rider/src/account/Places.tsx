// **«الأماكن المحفوظة»** (`/account/places`) بمنطق `screens/Places.tsx` ونصوصِها حرفاً: قائمةٌ بأماكنه، وتعديلُ الاسم والأيقونة في الصفّ نفسِه،
// وحذفٌ بضغطتَين («تأكيد» صراحةً)، وحفظٌ من «وجهاتك الأخيرة» يسأل الاسمَ **قبل** الحفظ لا بعده.
//
// **والإحداثيّاتُ تأتي من الرئيسيّة لا من هنا** (كما في الأصل): لا خريطةَ ثانيةً في هذه الصفحة. والحفظُ والتعديلُ والحذفُ بأبوابها
// (`POST`/`PATCH`/`DELETE /me/places`) ثمّ إعادةُ القراءة من المزوّد الواحد (`places.tsx`) — فتتبدّل الرئيسيّةُ ولوحُ البحث معها.
// **تعذّرت القراءة ⇐ يُقال ذلك** ومعه «أعد المحاولة»، لا «لا أماكن محفوظة».

import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Chip, Field, IconButton, LineIcon, type LineName, NashmiToast, OrangeHeader, Press, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { createPlace, deletePlace, updatePlace } from '@/api/endpoints';
import type { PlaceIcon, SavedPlace } from '@/api/types';
import { tr } from '@/lib/i18n';

import { useNashmi } from '../nashmi';
import { type RecentDestination, usePlaces } from '../places';
import { useAppState } from '../state';
import { Blank } from './Blank';

const ICONS: { value: PlaceIcon; label: string; icon: LineName }[] = [
  { value: 'home', label: tr('المنزل'), icon: 'home' },
  { value: 'work', label: tr('العمل'), icon: 'work' },
  { value: 'star', label: tr('مكان'), icon: 'star' },
];

/** أيقونةُ المكان — و**المجهولُ نجمة** لا فراغ: نوعٌ جديدٌ في الخلفيّة يظهر بشكلٍ محايد بدل أن يختفي الصفّ. */
function markOf(icon: string): LineName {
  return (ICONS.find((option) => option.value === icon) ?? ICONS[2]).icon;
}

export function Places({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const { places, recents, refresh, error: loadError, loading } = usePlaces();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<SavedPlace | null>(null);
  const [naming, setNaming] = useState<RecentDestination | null>(null);
  // علامةُ نشمي بعد حفظ مكانٍ جديد (لمسةُ اللوحة) — بمفتاحَي الدولة والفكرة؛ عدّادٌ: كلُّ حفظٍ عرضٌ واحد
  const nashmi = useNashmi(useAppState().country);
  const [saved, setSaved] = useState(0);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
      setEditing(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الحفظ'));
    } finally {
      setBusy(false);
    }
  }

  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-places">
      <OrangeHeader testID="places-header">
        <View style={styles.head}>
          <IconButton testID="places-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="places-title">
            {tr('الأماكن المحفوظة')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="places-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        {places.length === 0 && loadError ? (
          <>
            <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="places-failed">
              <LineIcon name="alert" size={18} color={ui.c.danger} />
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {loadError}
              </Txt>
            </View>
            <Button testID="places-retry" kind="soft" size="md" label={tr('أعد المحاولة')} busy={loading} disabled={loading} onPress={() => void refresh()} />
          </>
        ) : places.length === 0 ? (
          <Blank
            testID="places-none"
            icon="place"
            title={tr('لا أماكن محفوظة بعد')}
            hint={tr('احفظ وجهةً من رحلاتك الأخيرة أدناه، فتصير ضغطةً واحدة في المرة القادمة')}
          />
        ) : (
          <View style={card} testID="places-list">
            {places.map((place) =>
              editing?.id === place.id ? (
                <View key={place.id} style={styles.form} testID={`place-${place.id}-form`}>
                  <PlaceForm
                    prefix={`place-${place.id}`}
                    initial={place}
                    busy={busy}
                    onCancel={() => setEditing(null)}
                    onSave={(label, icon) => void run(() => updatePlace(place.id, { label, icon }))}
                  />
                </View>
              ) : (
                <View key={place.id} style={styles.row} testID={`place-${place.id}`}>
                  <View style={[styles.mark, { backgroundColor: ui.c.sunken }]}>
                    <LineIcon name={markOf(place.icon)} size={18} color={ui.c.accent} />
                  </View>
                  <View style={styles.grow}>
                    <Txt v="label" color={ui.c.text} style={styles.strong} numberOfLines={1}>
                      {place.label}
                    </Txt>
                    <Txt v="caption" color={ui.c.muted} numberOfLines={2}>
                      {place.address ?? tr('نقطة على الخريطة')}
                    </Txt>
                  </View>
                  <Press testID={`place-${place.id}-edit`} label={tr('تعديل')} onPress={() => setEditing(place)} style={styles.link}>
                    <Txt v="label" color={ui.c.text} style={styles.strong}>
                      {tr('تعديل')}
                    </Txt>
                  </Press>
                  <ConfirmDelete prefix={`place-${place.id}`} busy={busy} onConfirm={() => void run(() => deletePlace(place.id))} />
                </View>
              ),
            )}
          </View>
        )}

        {/* الإضافةُ من الوجهات الأخيرة: نقطةٌ سبق أن ذهب إليها — فلا حاجةَ إلى خريطةٍ ثانيةٍ في هذه الصفحة */}
        {recents.length > 0 ? (
          <>
            <Txt v="label" color={ui.c.muted} style={styles.group}>
              {tr('احفظ من وجهاتك الأخيرة')}
            </Txt>
            {naming ? (
              /* الاسمُ يُسأل قبل الحفظ لا بعده: عنوانٌ كاملٌ اسماً لا يُقرأ اختصاراً على الرئيسيّة، وحفظُ مكانَين بلا اسمٍ يصطدم بقيد التفرّد */
              <View style={[card, styles.form]} testID="places-naming">
                <View style={styles.addr}>
                  <LineIcon name="pin" size={18} color={ui.c.muted} />
                  <Txt v="label" color={ui.c.text} style={styles.grow} testID="places-naming-address">
                    {naming.address}
                  </Txt>
                </View>
                <PlaceForm
                  prefix="places-new"
                  initial={{ label: '', icon: 'star' }}
                  busy={busy}
                  onCancel={() => setNaming(null)}
                  onSave={(label, icon) =>
                    void run(async () => {
                      await createPlace({ label, lat: naming.point.lat, lng: naming.point.lng, address: naming.address, icon });
                      setNaming(null);
                      setSaved((count) => count + 1);
                    })
                  }
                />
              </View>
            ) : null}

            {/* المزوّدُ يُخرج المحفوظَ من «الأخيرة» أصلاً — فلا تصفيةَ هنا */}
            <View style={card} testID="places-recents">
              {recents.map((recent, index) => (
                <View key={recent.key} style={styles.row} testID={`recent-${index}`}>
                  <LineIcon name="pin" size={18} color={ui.c.muted} />
                  <Txt v="label" color={ui.c.text} style={styles.grow} numberOfLines={2}>
                    {recent.address}
                  </Txt>
                  <Press testID={`recent-${index}-save`} label={tr('احفظ')} disabled={busy} onPress={() => setNaming(recent)} style={styles.link}>
                    <Txt v="label" color={ui.c.accentText} style={styles.strong}>
                      {tr('احفظ')}
                    </Txt>
                  </Press>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>

      {nashmi.mark ? <NashmiToast testID="places-saved" tick={saved} text={ui.pick('حُفظ المكان', 'Lieu enregistré')} bottom={24} /> : null}
    </View>
  );
}

/** اسمٌ وأيقونةٌ لا غير — النموذجُ نفسُه للتعديل وللتسمية قبل الحفظ. */
function PlaceForm({
  prefix,
  initial,
  busy,
  onSave,
  onCancel,
}: {
  prefix: string;
  initial: { label: string; icon: string };
  busy: boolean;
  onSave: (label: string, icon: PlaceIcon) => void;
  onCancel: () => void;
}) {
  const [label, setLabel] = useState(initial.label);
  const [icon, setIcon] = useState<PlaceIcon>((ICONS.find((option) => option.value === initial.icon)?.value ?? 'star') as PlaceIcon);

  return (
    <View style={styles.stack}>
      <Field testID={`${prefix}-label`} label={tr('اسم المكان')} value={label} maxLength={60} onChangeText={setLabel} />
      {/* الأيقونةُ هي ما يُختار هنا */}
      <View style={styles.chips} accessibilityLabel={tr('أيقونة المكان')}>
        {ICONS.map((option) => (
          <Chip key={option.value} testID={`${prefix}-icon-${option.value}`} label={option.label} selected={option.value === icon} onPress={() => setIcon(option.value)} />
        ))}
      </View>
      <View style={styles.pair}>
        <View style={styles.grow}>
          <Button testID={`${prefix}-save`} kind="ink" size="md" label={tr('حفظ')} busy={busy} disabled={busy || label.trim().length === 0} onPress={() => onSave(label.trim(), icon)} />
        </View>
        <View style={styles.grow}>
          <Button testID={`${prefix}-cancel`} kind="soft" size="md" label={tr('إلغاء')} onPress={onCancel} />
        </View>
      </View>
    </View>
  );
}

/** ضغطتان لا واحدة — والثانيةُ تقول «تأكيد» صراحةً. */
function ConfirmDelete({ prefix, busy, onConfirm }: { prefix: string; busy: boolean; onConfirm: () => void }) {
  const ui = useUi();
  const [armed, setArmed] = useState(false);

  if (!armed) return <IconButton testID={`${prefix}-delete`} icon="trash" label={tr('حذف')} onPress={() => setArmed(true)} />;
  return (
    <View style={styles.confirm}>
      <Press testID={`${prefix}-delete-yes`} label={tr('تأكيد')} disabled={busy} onPress={onConfirm} style={styles.link}>
        <Txt v="label" color={ui.c.danger} style={styles.strong}>
          {tr('تأكيد')}
        </Txt>
      </Press>
      <Press testID={`${prefix}-delete-no`} label={tr('تراجع')} onPress={() => setArmed(false)} style={styles.link}>
        <Txt v="label" color={ui.c.muted} style={styles.strong}>
          {tr('تراجع')}
        </Txt>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.lg, paddingBottom: space.section },
  stack: { gap: space.lg },
  group: { marginTop: space.lg, fontFamily: fonts.bold },
  card: { borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space.xxl, paddingVertical: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 60, paddingVertical: space.md },
  form: { paddingVertical: space.lg, gap: space.lg },
  mark: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  strong: { fontFamily: fonts.bold },
  link: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
  confirm: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  pair: { flexDirection: 'row', gap: space.md },
  addr: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
});
