// **الصنفُ وخياراتُه** — ما له مجموعةٌ إلزاميّة لا يُضاف حتى تُختار، والسعرُ من الخادم مع كلِّ اختيار.
import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { LineIcon, Press, useUi } from '@taxo/ui';

import { ApiError, sayError } from '@taxo/delivery/api/client';
import type { MenuItem, OptionGroup } from '../api/types';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { amount, isZero } from '@taxo/delivery/kit/format';
import { artOf, Mark } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { BlackBar, Cta, CtaDock, DOCK, PageHeader } from '@taxo/delivery/kit/parts';
import { Cash, N, T } from '@taxo/delivery/kit/text';
import { BigX } from '@taxo/delivery/kit/X';
import { useNav } from '../nav';
import { type HeldStore, useCart } from '../state/cart';
import { usePrice } from '../state/price';
import { useSession } from '../state/place';

/** مجموعةٌ إلزاميّةٌ بخيارٍ واحدٍ متاحٍ لا سؤالَ فيها — تُختار وحدَها */
function initial(item: MenuItem): string[] {
  return item.option_groups.flatMap((group) => {
    const ready = group.options.filter((option) => option.is_available);
    return group.min_select > 0 && ready.length === group.min_select ? ready.map((option) => option.id) : [];
  });
}

function rule(group: OptionGroup): string {
  if (group.min_select === 0) return group.max_select === 1 ? 'اختياري' : `حتى ${group.max_select}`;
  return group.min_select === 1 && group.max_select === 1 ? 'اختر واحداً' : group.min_select === group.max_select ? `اختر ${group.min_select}` : `من ${group.min_select} إلى ${group.max_select}`;
}

export function ItemView({ store, item }: { store: HeldStore; item: MenuItem }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const cart = useCart();
  const { say } = useFeedback();
  const { place } = useSession();
  const [chosen, setChosen] = useState<string[]>(() => initial(item));
  const [qty, setQty] = useState(1);
  const scroll = useRef<ScrollViewInstance>(null);
  const spots = useRef<Record<string, number>>({});

  const missing = item.option_groups.find((group) => group.options.filter((option) => chosen.includes(option.id)).length < group.min_select) ?? null;
  const ask = useMemo(
    () =>
      place && missing === null
        ? { merchant_id: store.id, branch_id: store.branch_id, lat: place.lat, lng: place.lng, items: [{ item_id: item.id, qty, option_ids: chosen }] }
        : null,
    [chosen, item.id, missing, place, qty, store.branch_id, store.id],
  );
  const price = usePrice(ask);
  // رفضُ الصنف وحدَه يمنع الإضافة؛ وعطلٌ عابرٌ في الخادم (5xx) لا يمنعها، والسلّةُ تسأل عن السعر من جديد
  const refused = price.error instanceof ApiError && price.error.status < 500 ? price.error : null;

  const toggle = (group: OptionGroup, id: string) => {
    const mine = group.options.map((option) => option.id);
    const picked = chosen.filter((held) => mine.includes(held));
    if (picked.includes(id)) {
      // خيارٌ واحدٌ إلزاميٌّ لا يُترك فارغاً بضغطةٍ ثانية
      if (group.min_select === 1 && group.max_select === 1) return;
      setChosen(chosen.filter((held) => held !== id));
    } else if (group.max_select === 1) setChosen([...chosen.filter((held) => !mine.includes(held)), id]);
    else if (picked.length < group.max_select) setChosen([...chosen, id]);
    else say(`يمكنك اختيار ${group.max_select} من «${group.name}»`);
  };
  const submit = () => {
    if (missing) {
      say(`اختر من «${missing.name}» أوّلاً`);
      scroll.current?.scrollTo({ y: Math.max(0, (spots.current[missing.id] ?? 0) - 12), animated: true });
      return;
    }
    // من متجرٍ آخر: يُسأل، وتُغلق هذه الصفحةُ بعد جوابه
    cart.add({ store, item, option_ids: chosen, qty }, () => {
      nav.back();
      say(`أُضيف ${item.name}`);
    });
  };
  const money = price.cart ? { money: price.cart.subtotal, currency: price.cart.currency } : null;
  return (
    <View style={styles.grow}>
      <PageHeader onBack={nav.back} tall>
        <View style={styles.hero}>
          <View style={styles.text}>
            <T as={item.name.length > 22 ? 'heroLong' : 'hero'} color={ui.c.onHeader} numberOfLines={3}>
              {item.name}
            </T>
            <View style={[styles.chip, { backgroundColor: ui.c.headerInk }]}>
              <T as="small" color="#FFFFFF" numberOfLines={1}>
                {store.name}
              </T>
            </View>
          </View>
          <BigX store={1} captain={1} uri={item.image_url} art={item.image_url ? artOf(store.category) : 'bag'} />
        </View>
      </PageHeader>
      <BlackBar style={styles.bar}>
        <Step icon="minus" label="أقل" onPress={() => setQty((n) => Math.max(1, n - 1))} off={qty === 1} />
        <N size={18} color={look.onBar} style={styles.qty} accessibilityLabel={`العدد ${qty}`}>
          {qty}
        </N>
        <Step icon="plus" label="أكثر" onPress={() => setQty((n) => Math.min(50, n + 1))} />
        <View style={styles.grow} />
        {money ? <Cash value={money.money} currency={money.currency} size={20} color={look.onBar} /> : <Cash value={item.base_price} currency="JOD" size={20} color={look.onBarSoft} />}
      </BlackBar>
      <ScrollView ref={scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {item.description ? (
          <T color={ui.c.muted} style={styles.about}>
            {item.description}
          </T>
        ) : null}
        {item.option_groups.map((group) => (
          <View
            key={group.id}
            onLayout={(event) => {
              spots.current[group.id] = event.nativeEvent.layout.y;
            }}
          >
            <View style={styles.head}>
              <T as="sub" accessibilityRole="header" style={styles.shrink}>
                {group.name}
              </T>
              <T as="small" color={group === missing ? ui.c.accentText : ui.c.muted}>
                {rule(group)}
              </T>
            </View>
            <View style={styles.options}>
              {group.options.map((option) => {
                const on = chosen.includes(option.id);
                return (
                  <Press
                    key={option.id}
                    role="tab"
                    selected={on}
                    disabled={!option.is_available}
                    label={option.is_available ? option.name : `${option.name}، غير متوفر`}
                    onPress={() => toggle(group, option.id)}
                    outerStyle={group.options.length <= 3 ? styles.grow : null}
                    style={[styles.option, { backgroundColor: ui.c.surface, boxShadow: on ? `0 0 0 2.5px ${ui.c.accent}, 0 8px 18px rgba(240,90,40,0.18)` : look.lowShadow }]}
                  >
                    <T as={on ? 'chipOn' : 'chip'} center>
                      {option.name}
                    </T>
                    {!option.is_available ? (
                      <T as="tiny" color={ui.c.muted}>
                        نفد
                      </T>
                    ) : isZero(option.price_delta) ? null : (
                      <N size={11} color={ui.c.accentText}>{`${option.price_delta.startsWith('-') ? '' : '+'}${amount(option.price_delta)}`}</N>
                    )}
                  </Press>
                );
              })}
            </View>
          </View>
        ))}
        {refused ? (
          <View style={[styles.refused, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert">
            <LineIcon name="alert" size={20} color={ui.c.danger} />
            <T as="chip" color={ui.c.danger} style={styles.shrink}>
              {sayError(refused)}
            </T>
          </View>
        ) : null}
      </ScrollView>
      <CtaDock>
        <Cta label={missing ? `اختر من «${missing.name}»` : 'أضف إلى السلة'} value={money} disabled={refused !== null} onPress={submit} testID="item-add" />
      </CtaDock>
    </View>
  );
}

function Step({ icon, label, onPress, off }: { icon: 'minus' | 'plus'; label: string; onPress: () => void; off?: boolean }) {
  const look = useLook();
  return (
    <Press label={label} onPress={onPress} disabled={off} style={[styles.step, { backgroundColor: look.barSoft }]}>
      {icon === 'minus' ? <Mark name="minus" size={20} color={look.onBar} /> : <LineIcon name="plus" size={20} color={look.onBar} />}
    </Press>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
  hero: { height: 168, marginHorizontal: 16 },
  text: { position: 'absolute', start: 0, top: 6, width: '56%', alignItems: 'flex-start', gap: 8, zIndex: 3 },
  chip: { maxWidth: '100%', height: 27, borderRadius: 14, paddingHorizontal: 12, justifyContent: 'center' },
  bar: { paddingStart: 7, paddingEnd: 22, gap: 4 },
  step: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 38, textAlign: 'center' },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, paddingBottom: DOCK },
  about: { marginHorizontal: 4, marginBottom: 4 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 14, marginBottom: 10, marginHorizontal: 4 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  option: { minHeight: 58, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 7, alignItems: 'center', justifyContent: 'center' },
  refused: { marginTop: 18, borderRadius: 22, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
});
