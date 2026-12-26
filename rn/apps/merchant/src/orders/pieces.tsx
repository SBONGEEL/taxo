// **قطعُ الطلب** — بطاقتُه وأصنافُه ومن يدفع ومتى يجهز. `big`: على الكاشير، يقرؤه من يقف خلف الطاولة.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LineIcon, Press, useUi } from '@taxo/ui';

import { items, ltr } from '@taxo/delivery/kit/format';
import { type ArtName, Mark } from '@taxo/delivery/kit/icons';
import { useLook } from '@taxo/delivery/kit/look';
import { Go } from '@taxo/delivery/kit/parts';
import { Tick } from '@taxo/delivery/kit/fields';
import { Cash, N, T } from '@taxo/delivery/kit/text';
import { BigX } from '@taxo/delivery/kit/X';
import { useLeft } from '@taxo/delivery/state/polling';

import type { LiveOrder } from '../api/types';
import { type Due, FILL, PREP, WAITING, count, number, pays, stageOf, told } from './stage';

/** الساعةُ كلَّ ثلث دقيقة — «جاهز بعد 6 د» تمشي وحدَها */
export function useNow(every = 20_000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(tick);
  }, [every]);
  return now;
}

/** بطاقةُ طلبٍ جارٍ: الشريطان يقولان أين وصل قبل أن تُقرأ كلمة */
export function OrderCard({ order, uri, art, onPress, big, on, branch }: { order: LiveOrder; uri: string | null; art: ArtName; onPress: () => void; big?: boolean; on?: boolean; branch?: string }) {
  const ui = useUi();
  const look = useLook();
  const now = useNow();
  const stage = stageOf(order);
  const left = useLeft(stage === 'new' ? order.accept_by : null);
  const [store, captain] = FILL[stage];
  const said = told(order, now, left);
  const about = `${items(count(order))}، ${pays(order)}${branch ? `، ${branch}` : ''}`;
  const hot = stage === 'new' || stage === 'here' || (stage === 'way' && order.captain_arrived_at !== null);
  return (
    <Press
      label={`طلب ${order.order_no}، ${said}، ${about}`}
      onPress={onPress}
      selected={on}
      style={[styles.card, big ? styles.cardBig : null, { backgroundColor: ui.c.surface, boxShadow: on ? `0 0 0 3px ${ui.c.accent}, ${look.lowShadow}` : look.cardShadow }]}
    >
      <BigX size={big ? 116 : 108} store={store} captain={captain} waiting={hot ? WAITING[stage] : null} uri={uri} art={art} />
      <View style={styles.grow}>
        <N size={big ? 22 : 19}>{number(order)}</N>
        <T as="small" color={ui.c.muted} numberOfLines={1}>
          {about}
        </T>
        <View style={[styles.told, { backgroundColor: hot ? ui.c.accent : ui.c.sunken }]}>
          <T as="time" color={hot ? ui.c.onAccent : ui.c.text} numberOfLines={2}>
            {said}
          </T>
        </View>
      </View>
      {big ? null : <Go size={40} />}
    </Press>
  );
}

/** أصنافُ الطلب والكميّةُ أوّلاً — و`ticks` يشطب ما جهز (على هذه الشاشة وحدَها) */
export function Lines({ order, ticks, big }: { order: LiveOrder; ticks?: boolean; big?: boolean }) {
  const ui = useUi();
  const look = useLook();
  const [done, setDone] = useState<ReadonlySet<number>>(new Set());
  const flip = (i: number) =>
    setDone((was) => {
      const next = new Set(was);
      if (!next.delete(i)) next.add(i);
      return next;
    });
  return (
    <View style={[styles.lines, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      {order.items.map((line, i) => {
        const options = line.options.map((row) => row.option).join('، ');
        const row = (
          <View style={[styles.line, big ? styles.lineBig : null, i > 0 ? { borderTopWidth: 1, borderTopColor: ui.c.line } : null]}>
            <View style={[styles.qty, big ? styles.qtyBig : null, { backgroundColor: line.qty > 1 ? ui.c.accent : ui.c.sunken }]}>
              <N size={big ? 21 : 16} color={line.qty > 1 ? ui.c.onAccent : ui.c.text}>
                {line.qty}
              </N>
            </View>
            <View style={[styles.grow, done.has(i) ? styles.faded : null]}>
              <T as="row" style={big ? styles.big : null}>
                {line.item_name}
              </T>
              {options ? (
                <T as="chipOn" color={ui.c.accentText} style={big ? styles.mid : null}>
                  {options}
                </T>
              ) : null}
            </View>
            {ticks ? <Tick on={done.has(i)} size={big ? 36 : 28} /> : <Cash value={line.line_total} currency={order.currency} size={big ? 17 : 14} />}
          </View>
        );
        return ticks ? (
          <Press key={i} label={`${line.item_name}، جهز`} selected={done.has(i)} onPress={() => flip(i)}>
            {row}
          </Press>
        ) : (
          <View key={i}>{row}</View>
        );
      })}
      {order.customer_note ? (
        <View style={[styles.note, { backgroundColor: 'rgba(240,90,40,0.14)' }]} accessible accessibilityLabel={`ملاحظة الزبون: ${order.customer_note}`}>
          <Mark name="note" size={big ? 24 : 19} color={ui.c.accentText} />
          <T as="row" style={[styles.grow, big ? styles.mid : null]}>
            {order.customer_note}
          </T>
        </View>
      ) : null}
    </View>
  );
}

/** ما على الشريط الأسود: من يدفع، ومتى، وكم */
export function DueLine({ due, currency, title, note, big }: { due: Due; currency: LiveOrder['currency']; title?: string; note?: string; big?: boolean }) {
  const ui = useUi();
  const look = useLook();
  return (
    <>
      <View style={[styles.disc, big ? styles.discBig : null, { backgroundColor: '#F05A28' }]}>
        <LineIcon name={due.cash ? 'cash' : 'wallet'} size={big ? 26 : 22} color={ui.c.onAccent} />
      </View>
      <View style={styles.grow}>
        <T as="store" color={look.onBar} numberOfLines={1} style={big ? styles.mid : null}>
          {title ?? due.title}
        </T>
        <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
          {note ?? due.note}
        </T>
      </View>
      <Cash value={due.money} currency={currency} size={big ? 25 : 18} color={look.onBar} />
    </>
  );
}

/** «متى يجهز؟» */
export function PrepTimes({ value, onChange, big }: { value: number; onChange: (minutes: number) => void; big?: boolean }) {
  const ui = useUi();
  const look = useLook();
  return (
    <View style={styles.preps}>
      {PREP.map((minutes) => {
        const on = minutes === value;
        return (
          <Press
            key={minutes}
            label={`${minutes} دقيقة`}
            selected={on}
            onPress={() => onChange(minutes)}
            outerStyle={styles.cell}
            style={[styles.prep, big ? styles.prepBig : null, { backgroundColor: on ? ui.c.accent : ui.c.surface, boxShadow: look.lowShadow }]}
          >
            <N size={big ? 26 : 20} color={on ? ui.c.onAccent : ui.c.text}>
              {minutes}
            </N>
            <T as="tiny" color={on ? ui.c.onAccent : ui.c.muted}>
              دقيقة
            </T>
          </Press>
        );
      })}
    </View>
  );
}

/** لوحةُ السيّارة */
export function PlateTag({ text }: { text: string }) {
  const ui = useUi();
  return (
    <View style={[styles.plate, { borderColor: ui.c.line, backgroundColor: ui.c.surface }]}>
      <N size={13}>{ltr(text)}</N>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  card: { minHeight: 124, borderRadius: 32, paddingStart: 8, paddingEnd: 14, flexDirection: 'row', alignItems: 'center', gap: 12, overflow: 'hidden' },
  cardBig: { minHeight: 138 },
  told: { marginTop: 6, minHeight: 27, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 4, justifyContent: 'center' },
  lines: { borderRadius: 28, overflow: 'hidden' },
  line: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, marginHorizontal: 14 },
  lineBig: { minHeight: 78, marginHorizontal: 18 },
  qty: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  qtyBig: { width: 52, height: 52, borderRadius: 18 },
  faded: { opacity: 0.45 },
  big: { fontSize: 20, lineHeight: 30 },
  mid: { fontSize: 17, lineHeight: 26 },
  note: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingVertical: 10 },
  disc: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  discBig: { width: 54, height: 54, borderRadius: 27 },
  cell: { flex: 1 },
  preps: { flexDirection: 'row', gap: 8 },
  prep: { height: 64, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  prepBig: { height: 78, borderRadius: 30 },
  plate: { height: 34, borderRadius: 10, borderWidth: 1.5, paddingHorizontal: 10, justifyContent: 'center', direction: 'ltr' },
});
