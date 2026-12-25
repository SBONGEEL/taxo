// **السلّة** — ما اختاره، وملاحظته، والحسابُ من الخادم. وزرُّ الدفع لا يعمل إلا والحسابُ معروفٌ والطلبُ مكتمل.
import { type ReactNode, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { fonts } from '@taxo/core';
import { LineIcon, Press, Skeleton, useUi } from '@taxo/ui';

import { ApiError, sayError } from '../api/client';
import type { CartLine } from '../api/types';
import { useAsk } from '../kit/Ask';
import { range } from '../kit/format';
import { artOf, Mark } from '../kit/icons';
import { useTyping } from '../kit/KeyboardRoom';
import { SIZE, useLook } from '../kit/look';
import { Notice } from '../kit/Notice';
import { BlackBar, closedText, Cta, CtaDock, DOCK, PageHeader } from '../kit/parts';
import { Panel, Totals } from '../kit/rows';
import { Cash, N, T } from '../kit/text';
import { Plate } from '../kit/X';
import { useNav } from '../nav';
import { type HeldLine, useCart } from '../state/cart';

/** السطرُ المسعَّر لهذا السطر — الخادمُ يردّ السطورَ بترتيب ما أُرسل */
export function pricedLine(items: CartLine[] | undefined, i: number, line: HeldLine): CartLine | null {
  const row = items?.[i];
  return row && row.item_id === line.item.id ? row : null;
}

export function Cart() {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const cart = useCart();
  const ask = useAsk();
  const empty = async () => {
    if (await ask({ title: 'أفرغ السلة؟', body: 'تُحذف كل الأصناف منها.', yes: 'أفرغها', no: 'ابقَ عليها' })) cart.clear();
  };
  const { store, lines, priced, note } = cart;
  const [writing, setWriting] = useState(false);
  const typing = useTyping();
  // **يُسأل الخادمُ كلّما فُتحت السلّة**: صنفٌ نفد بعد إضافته يُعرف هنا لا عند الإرسال (قِيس على S21، ٢٥/١٢)
  const { reprice } = cart;
  useEffect(reprice, [reprice]);
  if (store === null || lines.length === 0)
    return (
      <View style={styles.grow}>
        <PageHeader title="السلة" onBack={nav.back} />
        <Middle>
          <Notice art="basket" title="سلتك فارغة" body="أضف أول صنف، ويبدأ الطلب." action={{ label: 'تصفّح المتاجر', onPress: () => nav.reset('home') }} />
        </Middle>
      </View>
    );
  const more = () => nav.open({ name: 'store', store: { id: store.id, branch_id: store.branch_id, name: store.name, category: store.category, cover_url: store.cover_url } });
  const short = priced !== null && Number(priced.shortfall) > 0;
  const closed = priced !== null && !priced.is_open_now;
  const refused = cart.priceError;
  const gone = refused instanceof ApiError ? refusedLine(refused, lines) : null;
  return (
    <View style={styles.grow}>
      <PageHeader title="السلة" onBack={nav.back} />
      <BlackBar style={styles.bar}>
        <Plate uri={store.cover_url} art={artOf(store.category)} size={46} />
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {store.name}
          </T>
          <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
            {priced === null
              ? refused !== null
                ? 'عدّل السلة لتكمل'
                : 'لحظة…'
              : closed
                ? 'المتجر مغلق الآن'
                : priced.eta_min !== null && priced.eta_max !== null
                  ? `يصلك خلال ${range(priced.eta_min, priced.eta_max)} د`
                  : closedText({ is_open_now: true, opens_at: null })}
          </T>
        </View>
        <Press label="أضف من المتجر" onPress={more} style={[styles.pill, { backgroundColor: look.barSoft }]}>
          <T as="chip" color={look.onBar}>
            أضف
          </T>
        </Press>
      </BlackBar>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Panel>
          {lines.map((line, i) => {
            const row = pricedLine(priced?.items, i, line);
            const out = gone?.key === line.key;
            return (
              <View key={line.key} style={styles.line}>
                <Plate uri={line.item.image_url} art={line.item.image_url ? artOf(store.category) : 'bag'} size={56} line={ui.c.line} />
                <View style={styles.name}>
                  <T as="item" numberOfLines={2}>
                    {line.item.name}
                  </T>
                  {line.option_names.length > 0 ? (
                    <T as="small" color={ui.c.muted} numberOfLines={2}>
                      {line.option_names.join('، ')}
                    </T>
                  ) : null}
                  {out ? (
                    <T as="small" color={ui.c.danger}>
                      غير متاح الآن
                    </T>
                  ) : row && priced ? (
                    <Cash value={row.line_total} currency={priced.currency} size={13.5} color={ui.c.accentText} />
                  ) : null}
                </View>
                <View style={[styles.stepper, { backgroundColor: ui.c.sunken }]}>
                  <Press label={line.qty > 1 ? `أقل من ${line.item.name}` : `احذف ${line.item.name}`} onPress={() => cart.setQty(line.key, line.qty - 1)} style={styles.step}>
                    {line.qty > 1 ? <Mark name="minus" size={18} /> : <LineIcon name="trash" size={18} color={ui.c.danger} />}
                  </Press>
                  <N size={14} style={styles.qty}>
                    {line.qty}
                  </N>
                  <Press label={`أكثر من ${line.item.name}`} onPress={() => cart.setQty(line.key, line.qty + 1)} style={styles.step}>
                    <LineIcon name="plus" size={18} />
                  </Press>
                </View>
              </View>
            );
          })}
        </Panel>

        {short && priced ? (
          <View style={[styles.min, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
            <View style={styles.minText}>
              <T as="chipOn">بقي</T>
              <Cash value={priced.shortfall} currency={priced.currency} size={15} color={ui.c.accentText} />
              <T as="chipOn">لتكمل الطلب</T>
            </View>
            <View style={[styles.track, { backgroundColor: ui.c.sunken }]}>
              <View style={[styles.fill, { width: `${Math.min(100, (Number(priced.subtotal) / Number(priced.min_order_amount)) * 100)}%`, backgroundColor: ui.c.accent }]} />
            </View>
          </View>
        ) : null}

        <View style={[styles.note, { backgroundColor: ui.c.surface, boxShadow: writing ? `0 0 0 2px ${ui.c.accent}` : look.lowShadow }]}>
          <LineIcon name="note" size={19} color={ui.c.muted} />
          <TextInput
            value={note}
            onChangeText={cart.setNote}
            onFocus={() => setWriting(true)}
            onBlur={() => setWriting(false)}
            maxLength={300}
            multiline
            placeholder="ملاحظة على الطلب"
            placeholderTextColor={ui.c.muted}
            cursorColor={ui.c.accent}
            accessibilityLabel="ملاحظة على الطلب"
            style={[styles.input, { color: ui.c.text }]}
          />
        </View>

        {gone !== null && refused !== null ? (
          <Trouble text={sayError(refused)} action="أزله وأكمل" onPress={() => cart.setQty(gone.key, 0)} />
        ) : refused !== null ? (
          <Trouble text={sayError(refused)} action="أعد المحاولة" onPress={cart.reprice} />
        ) : priced ? (
          <Totals subtotal={priced.subtotal} delivery={priced.delivery_fee} service={priced.service_fee} total={priced.total} currency={priced.currency} />
        ) : (
          <Skeleton height={136} round={28} />
        )}
        <Press label="أفرغ السلة" outerStyle={styles.empty} onPress={empty}>
          <T as="chip" color={ui.c.muted} center>
            أفرغ السلة
          </T>
        </Press>
      </ScrollView>
      {/* وهو يكتب الملاحظة: الزرُّ فوق لوحة المفاتيح كان يغطّي ما يكتبه */}
      {writing && typing ? null : (
        <CtaDock>
          <Cta
            testID="cart-pay"
            label={closed ? 'المتجر مغلق الآن' : 'إلى الدفع'}
            value={priced ? { money: priced.total, currency: priced.currency } : null}
            disabled={priced === null || short || closed}
            onPress={() => nav.open({ name: 'pay' })}
          />
        </CtaDock>
      )}
    </View>
  );
}

/** السطرُ الذي سمّاه الخادمُ في رفضه: `items[2]` أو `items[2].options` */
export function refusedLine(error: ApiError, lines: HeldLine[]): HeldLine | null {
  const at = /^items\[(\d+)\]/.exec(String(error.extra.field ?? ''));
  return at ? (lines[Number(at[1])] ?? null) : null;
}

export function Trouble({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  const ui = useUi();
  return (
    <View style={[styles.trouble, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert">
      <T as="chip" color={ui.c.danger} style={styles.grow}>
        {text}
      </T>
      <Press label={action} onPress={onPress} style={[styles.pill, { backgroundColor: ui.c.surface }]}>
        <T as="chipOn">{action}</T>
      </Press>
    </View>
  );
}

/** حالٌ في وسط ما بقي من الشاشة */
export function Middle({ children, bottom = 40 }: { children: ReactNode; bottom?: number }) {
  return (
    <ScrollView contentContainerStyle={[styles.middle, { paddingBottom: bottom }]} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  middle: { flexGrow: 1, justifyContent: 'center', paddingTop: 24 },
  bar: { paddingStart: 7, paddingEnd: 7 },
  pill: { minHeight: 44, borderRadius: 22, paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, paddingBottom: DOCK, gap: 12 },
  line: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10 },
  name: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 1 },
  stepper: { height: 44, borderRadius: 22, flexDirection: 'row', alignItems: 'center' },
  step: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 20, textAlign: 'center' },
  min: { borderRadius: 28, paddingHorizontal: 18, paddingVertical: 14, gap: 10 },
  minText: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  note: { minHeight: 54, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 },
  input: { flex: 1, minHeight: 48, maxHeight: 110, paddingVertical: 12, fontFamily: fonts.medium, fontSize: 14.5, textAlign: 'right' },
  trouble: { borderRadius: 26, paddingStart: 18, paddingEnd: 8, paddingVertical: 8, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 10 },
  empty: { alignSelf: 'center' },
});
