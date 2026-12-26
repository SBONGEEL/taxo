// **أوقاتُ العمل** — سبعةُ أيّامٍ بمفاتيحها؛ والمفتوحُ يُعدَّل وقتُه ويُنسخ إلى باقي الأيّام.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Press, Toggle, useUi } from '@taxo/ui';

import { Hint, Pick } from '@taxo/delivery/kit/fields';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Cta, CtaDock, DOCK, PageHeader } from '@taxo/delivery/kit/parts';
import { T } from '@taxo/delivery/kit/text';

import { updateBranch } from '../api/endpoints';
import type { DayKey, Hours as Week } from '../api/types';
import { useNav } from '../nav';
import { useStore, useTry } from '../state/store';
import { STANDARD, WEEK, dayText, hourText } from './hours';
import { TimeSheet } from './TimeSheet';

export function Hours() {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const attempt = useTry();
  const { store, branch, learnBranch } = useStore();
  const [week, setWeek] = useState<Week>(branch.opening_hours);
  const [open, setOpen] = useState<DayKey | null>(null);
  const [asking, setAsking] = useState<0 | 1 | null>(null);
  const first = open === null ? undefined : week[open]?.[0];
  const flip = (day: DayKey, on: boolean) => {
    setWeek((was) => {
      const next = { ...was };
      if (on) next[day] = branch.opening_hours[day]?.length ? branch.opening_hours[day] : [STANDARD];
      else delete next[day];
      return next;
    });
    setOpen(on ? day : null);
  };
  const set = (time: string) => {
    if (open === null || asking === null) return;
    setWeek((was) => {
      const [span = STANDARD, ...rest] = was[open] ?? [];
      return { ...was, [open]: [asking === 0 ? [time, span[1]] : [span[0], time], ...rest] };
    });
  };
  const copy = () => {
    const spans = open === null ? undefined : week[open];
    if (!spans) return;
    setWeek(Object.fromEntries(WEEK.map(({ key }) => [key, spans])) as Week);
    setOpen(null);
  };
  const save = async () => {
    if (await attempt(async () => learnBranch(await updateBranch(store.id, branch.id, { opening_hours: week })), 'حُفظت الأوقات')) nav.back();
  };
  return (
    <View style={styles.grow}>
      <PageHeader title="أوقات العمل" onBack={nav.back} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
          {WEEK.map(({ key, name }, i) => {
            const spans = week[key];
            const on = (spans?.length ?? 0) > 0;
            return (
              <View key={key} style={i > 0 ? { borderTopWidth: 1, borderTopColor: ui.c.line } : null}>
                <View style={styles.day}>
                  <Press label={`${name}، ${dayText(spans)}`} disabled={!on} onPress={() => setOpen(open === key ? null : key)} outerStyle={styles.grow} style={styles.name}>
                    <T as="row">{name}</T>
                    <T as="small" color={open === key ? ui.c.accentText : ui.c.muted} numberOfLines={2}>
                      {dayText(spans)}
                    </T>
                  </Press>
                  <Toggle value={on} onChange={(next) => flip(key, next)} label={name} />
                </View>
                {open === key && first ? (
                  <View style={styles.edit}>
                    <View style={styles.two}>
                      <View style={styles.grow}>
                        <Pick label="يفتح" value={hourText(first[0])} onPress={() => setAsking(0)} />
                      </View>
                      <View style={styles.grow}>
                        <Pick label="يغلق" value={hourText(first[1])} onPress={() => setAsking(1)} />
                      </View>
                    </View>
                    <Press label={`كل الأيام مثل ${name}`} onPress={copy} style={[styles.copy, { backgroundColor: ui.c.sunken }]}>
                      <T as="chipOn">كل الأيام مثله</T>
                    </Press>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
        <Hint icon={{ mark: 'clock' }}>خارج هذه الأوقات يراك الزبون «مغلق الآن». ولمن يعمل طول اليوم: اختر 12:00 صباحاً في الوقتين.</Hint>
      </ScrollView>
      <CtaDock>
        <Cta label="احفظ الأوقات" onPress={save} testID="hours-save" />
      </CtaDock>
      <TimeSheet title={asking === 0 ? 'يفتح' : asking === 1 ? 'يغلق' : null} value={(asking === 1 ? first?.[1] : first?.[0]) ?? ''} onPick={set} onClose={() => setAsking(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 4, paddingBottom: DOCK, gap: 12 },
  card: { borderRadius: 28, paddingHorizontal: 16, paddingVertical: 4 },
  day: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { minHeight: 60, justifyContent: 'center', alignItems: 'flex-start' },
  edit: { gap: 10, paddingBottom: 14 },
  two: { flexDirection: 'row', gap: 10 },
  copy: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
