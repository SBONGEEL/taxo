// **خياراتُ الصنف** — مجموعاتٌ يختار الزبونُ منها: واحدٌ إلزاميّ (الحجم) أو ما يشاء (الإضافات). تُحفظ كلُّها معاً.
import { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { fonts } from '@taxo/core';
import { LineIcon, Press, useUi } from '@taxo/ui';

import { useFeedback } from '@taxo/delivery/kit/feedback';
import { Chip } from '@taxo/delivery/kit/fields';
import { FormScroll } from '@taxo/delivery/kit/FormScroll';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Cta, CtaDock, DOCK, PageHeader } from '@taxo/delivery/kit/parts';
import { T } from '@taxo/delivery/kit/text';

import { putOptions } from '../api/endpoints';
import type { GroupDraft, MenuItem } from '../api/types';
import { useNav } from '../nav';
import { useMenu, useStore, useTry } from '../state/store';
import { shown, toMoney, typed } from './price';

interface Choice {
  key: number;
  id?: string;
  name: string;
  /** كما يُكتب، وفارغُه «بلا زيادة» */
  extra: string;
  on: boolean;
}
interface Group {
  key: number;
  id?: string;
  name: string;
  one: boolean;
  /** حدودٌ أدقُّ من «واحد/ما يشاء» كُتبت من قبل — تبقى ما لم يغيّرها صاحبُها هنا */
  kept: [number, number] | null;
  choices: Choice[];
}

export function Options({ item: given }: { item: MenuItem }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const attempt = useTry();
  const { say } = useFeedback();
  const { store } = useStore();
  const { menu, learnItem } = useMenu();
  const item = menu?.items.find((row) => row.id === given.id) ?? given;
  const next = useRef(0);
  const key = () => ++next.current;
  const blank = (): Choice => ({ key: key(), name: '', extra: '', on: true });
  const [groups, setGroups] = useState<Group[]>(() =>
    item.option_groups.map((group) => ({
      key: key(),
      id: group.id,
      name: group.name,
      one: group.max_select === 1 && group.min_select === 1,
      kept: [group.min_select, group.max_select],
      choices: group.options.map((option) => ({ key: key(), id: option.id, name: option.name, extra: shown(option.price_delta), on: option.is_available })),
    })),
  );
  const change = (at: number, edit: (group: Group) => Group) => setGroups((was) => was.map((group) => (group.key === at ? edit(group) : group)));
  const choice = (at: number, of: number, edit: Partial<Choice>) => change(at, (group) => ({ ...group, choices: group.choices.map((row) => (row.key === of ? { ...row, ...edit } : row)) }));

  const draft = (group: Group): GroupDraft => {
    const options = group.choices.filter((row) => row.name.trim() !== '');
    const [min, max] = group.kept ?? (group.one ? [1, 1] : [0, Math.max(1, options.length)]);
    return {
      id: group.id,
      name: group.name.trim(),
      min_select: Math.min(min, options.length),
      max_select: Math.max(1, Math.min(max, options.length)),
      options: options.map((row) => ({ id: row.id, name: row.name.trim(), price_delta: toMoney(row.extra) ?? '0', is_available: row.on })),
    };
  };
  const save = async () => {
    const drafts = groups.map(draft).filter((group) => group.name !== '' || group.options.length > 0);
    const wrong = drafts.find((group) => group.name === '' || group.options.length === 0);
    if (wrong) return say(wrong.name === '' ? 'اكتب اسم المجموعة، مثل: الحجم' : `أضف خياراً واحداً على الأقل إلى «${wrong.name}»`);
    if (await attempt(async () => learnItem(await putOptions(store.id, item.id, drafts)), 'حُفظت الخيارات')) nav.back();
  };
  const add = () => setGroups((was) => [...was, { key: key(), name: '', one: true, kept: null, choices: [blank(), blank()] }]);
  const input = [styles.input, { color: ui.c.text }];
  return (
    <View style={styles.grow}>
      <PageHeader title={`خيارات ${item.name}`} onBack={nav.back} />
      <FormScroll contentContainerStyle={styles.body}>
        {groups.length === 0 ? <T color={ui.c.muted}>مثل الحجم: صغير وكبير. أو الإضافات: جبنة، بيض. ولكل خيار زيادته على السعر.</T> : null}
        {groups.map((group) => (
          <View key={group.key} style={[styles.card, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
            <View style={styles.top}>
              <TextInput
                value={group.name}
                onChangeText={(name) => change(group.key, (was) => ({ ...was, name }))}
                placeholder="اسم المجموعة، مثل: الحجم"
                placeholderTextColor={ui.c.muted}
                accessibilityLabel="اسم المجموعة"
                maxLength={60}
                cursorColor={ui.c.accent}
                maxFontSizeMultiplier={1.25}
                style={[...input, styles.title]}
              />
              <Remove label={`احذف مجموعة ${group.name}`} onPress={() => setGroups((was) => was.filter((row) => row.key !== group.key))} />
            </View>
            <View style={styles.kinds}>
              <Chip text="يختار واحداً" on={group.one} onPress={() => change(group.key, (was) => ({ ...was, one: true, kept: null }))} />
              <Chip text="يختار ما يشاء" on={!group.one} onPress={() => change(group.key, (was) => ({ ...was, one: false, kept: null }))} />
            </View>
            {group.choices.map((row) => (
              <View key={row.key} style={[styles.choice, { borderTopColor: ui.c.line }]}>
                <TextInput
                  value={row.name}
                  onChangeText={(name) => choice(group.key, row.key, { name })}
                  placeholder="الخيار"
                  placeholderTextColor={ui.c.muted}
                  accessibilityLabel="اسم الخيار"
                  maxLength={60}
                  cursorColor={ui.c.accent}
                  maxFontSizeMultiplier={1.25}
                  style={[...input, styles.grow]}
                />
                <View style={[styles.extra, { backgroundColor: ui.c.sunken }]}>
                  <TextInput
                    value={row.extra}
                    onChangeText={(extra) => choice(group.key, row.key, { extra: typed(extra) })}
                    placeholder="بلا زيادة"
                    placeholderTextColor={ui.c.muted}
                    accessibilityLabel={`زيادة ${row.name} على السعر`}
                    keyboardType="decimal-pad"
                    maxLength={8}
                    cursorColor={ui.c.accent}
                    maxFontSizeMultiplier={1.25}
                    style={[...input, row.extra === '' ? styles.none : styles.money]}
                  />
                </View>
                <Remove label={`احذف ${row.name || 'الخيار'}`} onPress={() => change(group.key, (was) => ({ ...was, choices: was.choices.filter((held) => held.key !== row.key) }))} />
              </View>
            ))}
            <Add label="خيار" onPress={() => change(group.key, (was) => ({ ...was, choices: [...was.choices, blank()] }))} />
          </View>
        ))}
        <Add wide label="مجموعة جديدة" onPress={add} />
      </FormScroll>
      <CtaDock>
        <Cta label="احفظ الخيارات" onPress={save} testID="options-save" />
      </CtaDock>
    </View>
  );
}

function Remove({ label, onPress }: { label: string; onPress: () => void }) {
  const ui = useUi();
  return (
    <Press label={label} onPress={onPress} style={styles.remove}>
      <LineIcon name="close" size={18} color={ui.c.muted} />
    </Press>
  );
}

function Add({ label, onPress, wide }: { label: string; onPress: () => void; wide?: boolean }) {
  const ui = useUi();
  const look = useLook();
  return (
    <Press label={`أضف ${label}`} onPress={onPress} style={[styles.add, wide ? [styles.wide, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }] : null]}>
      <LineIcon name="plus" size={18} color={ui.c.accentText} />
      <T as="chipOn" color={ui.c.accentText}>
        {label}
      </T>
    </Press>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 4, paddingBottom: DOCK, gap: 12 },
  card: { borderRadius: 28, paddingStart: 16, paddingEnd: 8, paddingVertical: 10 },
  top: { flexDirection: 'row', alignItems: 'center' },
  input: { minHeight: 48, padding: 0, fontFamily: fonts.semibold, fontSize: 15, textAlign: 'right' },
  title: { flex: 1, fontFamily: fonts.bold, fontSize: 16.5 },
  kinds: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, paddingVertical: 5 },
  extra: { width: 104, borderRadius: 18, paddingHorizontal: 10 },
  money: { fontFamily: fonts.num, textAlign: 'center', writingDirection: 'ltr' },
  none: { textAlign: 'center', fontSize: 13 },
  remove: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  add: { alignSelf: 'flex-start', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingEnd: 12 },
  wide: { alignSelf: 'stretch', borderRadius: 28, minHeight: 58, justifyContent: 'center' },
});
