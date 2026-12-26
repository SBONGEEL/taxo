// **«اعتذر»** — سببٌ يراه الزبون، وما نفد يختفي من القائمة حتى الغد. ولا يدفع الزبونُ شيئاً.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chip, Choice, Field, Hint } from '@taxo/delivery/kit/fields';
import { FormScroll } from '@taxo/delivery/kit/FormScroll';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { BlackBar, Cta, CtaDock, DOCK, PageHeader } from '@taxo/delivery/kit/parts';
import { Head, Panel } from '@taxo/delivery/kit/rows';
import { T } from '@taxo/delivery/kit/text';

import { refuse } from '../api/endpoints';
import type { LiveOrder, RefuseReason } from '../api/types';
import { useNav } from '../nav';
import { useOrder } from '../state/orders';
import { useStore, useTry } from '../state/store';
import { REASONS, number } from './stage';

/** أصنافُ الطلب التي ما زالت في القائمة — بلا تكرار */
export function goods(order: LiveOrder): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const line of order.items) if (line.item_id !== null) seen.set(line.item_id, line.item_name);
  return [...seen].map(([id, name]) => ({ id, name }));
}

export interface Refusal {
  reason: RefuseReason;
  note: string;
  out: ReadonlySet<string>;
}

/** أيُرسَل؟ — «سبب آخر» يحتاج سطراً، و«نفد صنف» يحتاج صنفاً */
export function complete(it: Refusal, order: LiveOrder): boolean {
  if (it.reason === 'other') return it.note.trim().length >= 3;
  return it.reason !== 'out_of_stock' || goods(order).length === 0 || it.out.size > 0;
}

export function useRefusal(order: LiveOrder | null) {
  const [value, setValue] = useState<Refusal>({ reason: 'out_of_stock', note: '', out: new Set() });
  const only = order ? goods(order) : [];
  // صنفٌ واحدٌ في الطلب هو الذي نفد
  const it: Refusal = value.reason === 'out_of_stock' && value.out.size === 0 && only.length === 1 && only[0] ? { ...value, out: new Set([only[0].id]) } : value;
  return {
    it,
    pick: (reason: RefuseReason) => setValue((was) => ({ ...was, reason })),
    write: (note: string) => setValue((was) => ({ ...was, note })),
    flip: (id: string) =>
      setValue((was) => {
        const out = new Set(was.out);
        if (!out.delete(id)) out.add(id);
        return { ...was, out };
      }),
    sent: () => ({ note: it.reason === 'other' ? it.note.trim() : null, out: it.reason === 'out_of_stock' ? [...it.out] : [] }),
  };
}

export function Refuse({ id }: { id: string }) {
  const look = useLook();
  const nav = useNav();
  const { store } = useStore();
  const { order, set } = useOrder(id);
  const attempt = useTry();
  const form = useRefusal(order);
  if (order === null) return <PageHeader title="اعتذار" onBack={nav.back} />;
  const send = async () => {
    const { note, out } = form.sent();
    if (await attempt(async () => set(await refuse(store.id, id, form.it.reason, note, out)), 'اعتذرت عن الطلب، والزبون يعرف')) nav.reset('orders');
  };
  return (
    <View style={styles.grow}>
      <PageHeader title={`اعتذار عن ${number(order)}`} onBack={nav.back} />
      <BlackBar style={styles.bar}>
        <View style={styles.grow}>
          <T as="store" color={look.onBar}>
            لا يدفع الزبون شيئاً
          </T>
          <T as="tiny" color={look.onBarSoft}>
            ويرى السبب الذي تختاره
          </T>
        </View>
      </BlackBar>
      <FormScroll contentContainerStyle={styles.body}>
        <Panel>
          {REASONS.map((row) => (
            <Choice key={row.key} title={row.title} on={form.it.reason === row.key} onPress={() => form.pick(row.key)} />
          ))}
        </Panel>
        {form.it.reason === 'other' ? <Field label="السبب كما يراه الزبون" value={form.it.note} onChange={form.write} max={200} lines /> : null}
        {form.it.reason === 'out_of_stock' && goods(order).length > 0 ? (
          <>
            <Head>ما الذي نفد؟</Head>
            <View style={styles.chips}>
              {goods(order).map((item) => (
                <Chip key={item.id} text={item.name} on={form.it.out.has(item.id)} onPress={() => form.flip(item.id)} />
              ))}
            </View>
            <Hint icon={{ mark: 'clock' }}>يختفي من قائمتك حتى الغد</Hint>
          </>
        ) : null}
      </FormScroll>
      <CtaDock>
        <Cta label="اعتذر عن الطلب" disabled={!complete(form.it, order)} onPress={send} testID="order-refuse" />
      </CtaDock>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  bar: { paddingHorizontal: 24 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, paddingBottom: DOCK, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
