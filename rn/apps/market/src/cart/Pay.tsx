// **تأكيدُ الطلب** — إلى أين، وكيف يدفع، وكم. وطلبٌ أُرسل ولم يُعرف مصيرُه له شاشتُه: يُعاد بالمفتاح نفسِه فلا يصير اثنين.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { LineIcon, Press, Skeleton, useUi } from '@taxo/ui';

import { ApiError, sayError } from '@taxo/delivery/api/client';
import { wallet as fetchWallet } from '../api/endpoints';
import type { PaymentMethod, Wallet } from '../api/types';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { amount, ltr, range, sign } from '@taxo/delivery/kit/format';
import { Mark } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Cta, CtaDock, DOCK, Middle, PageHeader } from '@taxo/delivery/kit/parts';
import { Head, Line, Totals } from '@taxo/delivery/kit/rows';
import { T } from '@taxo/delivery/kit/text';
import { useNav } from '../nav';
import { useCart } from '../state/cart';
import { useSession } from '../state/place';
import { refusedLine, Trouble } from './Cart';

const NAME: Record<PaymentMethod, string> = { cash: 'نقداً', wallet: 'المحفظة' };

export function Pay() {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const cart = useCart();
  const { place } = useSession();
  const { say } = useFeedback();
  const { priced, store, attempt } = cart;
  const [chosen, setChosen] = useState<PaymentMethod | null>(null);
  const [held, setHeld] = useState<Wallet | null>(null);
  // **ومرّةً عند الدفع**: قد ينفد صنفٌ والسلّةُ مفتوحة (قِيس على S21، ٢٦/١٢)
  const { reprice } = cart;
  useEffect(reprice, [reprice]);
  const offered = priced?.payment_methods ?? [];
  const walletOn = offered.includes('wallet');
  useEffect(() => {
    if (!walletOn) return;
    let live = true;
    fetchWallet().then(
      (fresh) => {
        if (live) setHeld(fresh);
      },
      // الرصيدُ للعرض: بلا رصيدٍ معروفٍ يبقى الاختيارُ والخادمُ يحكم
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [walletOn]);

  const settle = (outcome: Awaited<ReturnType<typeof cart.resend>>) => {
    if (outcome.kind === 'placed') nav.reset('home', { name: 'order', id: outcome.order.id, fresh: true });
    else if (outcome.kind === 'refused') {
      say(sayError(outcome.error));
      cart.reprice();
    }
  };

  if (attempt !== null)
    return (
      <View style={styles.grow}>
        <PageHeader title="تأكيد الطلب" onBack={nav.back} />
        <Middle>
          <Notice
            mark="again"
            cut
            title="لم يصل ردّ الخادم"
            body="لا نعرف بعد إن وصل طلبك. أعد المحاولة، ولن يُحسب مرّتين."
            action={{ label: 'أعد المحاولة', onPress: async () => settle(await cart.resend()) }}
            second={{ label: 'طلباتي', onPress: () => nav.reset('orders') }}
          />
        </Middle>
      </View>
    );

  if (store === null)
    return (
      <View style={styles.grow}>
        <PageHeader title="تأكيد الطلب" onBack={nav.back} />
        <Middle>
          <Notice art="basket" title="سلتك فارغة" action={{ label: 'تصفّح المتاجر', onPress: () => nav.reset('home') }} />
        </Middle>
      </View>
    );

  const short = held !== null && priced !== null && Number(held.balance) < Number(priced.total);
  // المختارُ ما اختاره إن بقي متاحاً، وإلا أوّلُ ما يعمل
  const method = chosen !== null && offered.includes(chosen) ? chosen : (offered.find((way) => way !== 'wallet' || !short) ?? offered[0] ?? null);
  const blocked = method === 'wallet' && short;
  const send = async () => {
    if (priced === null || place === null || method === null) return;
    settle(
      await cart.send({
        merchant_id: store.id,
        branch_id: store.branch_id,
        lat: place.lat,
        lng: place.lng,
        items: cart.lines.map((line) => ({ item_id: line.item.id, qty: line.qty, option_ids: line.option_ids })),
        address_text: place.address_text,
        note: cart.note.trim() || null,
        payment_method: method,
        expected_total: priced.total,
      }),
    );
  };
  const under = (way: PaymentMethod) =>
    way === 'cash' ? 'للكابتن عند الباب' : held === null ? 'يُخصم من رصيدك' : short ? `رصيدك ${ltr(amount(held.balance))}، لا يكفي` : `رصيدك ${ltr(amount(held.balance))} ${sign(held.currency)}`;
  return (
    <View style={styles.grow}>
      <PageHeader title="تأكيد الطلب" onBack={nav.back} />
      <BlackBar style={styles.bar}>
        <View style={[styles.disc, { backgroundColor: look.barSoft }]}>
          <LineIcon name="place" size={20} color={look.onBar} />
        </View>
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {place?.label ?? 'اختر عنواناً'}
          </T>
          <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
            {place?.address_text ?? ''}
          </T>
        </View>
        <Press label="غيّر العنوان" onPress={() => nav.open({ name: 'addresses', choose: true })} style={[styles.pill, { backgroundColor: look.barSoft }]}>
          <T as="chip" color={look.onBar}>
            غيّر
          </T>
        </Press>
      </BlackBar>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {priced === null ? (
          cart.priceError !== null ? (
            // صنفٌ نفد: الإعادةُ لا تنفع، وإزالتُه في السلّة
            cart.priceError instanceof ApiError && refusedLine(cart.priceError, cart.lines) !== null ? (
              <Trouble text={sayError(cart.priceError)} action="عدّل السلة" onPress={nav.back} />
            ) : (
              <Trouble text={sayError(cart.priceError)} action="أعد المحاولة" onPress={cart.reprice} />
            )
          ) : (
            <Skeleton height={230} round={28} />
          )
        ) : (
          <>
            {offered.length > 1 ? (
              <>
                <Head>كيف تدفع؟</Head>
                <View style={styles.ways}>
                  {offered.map((way) => {
                    const on = way === method;
                    return (
                      <Press
                        key={way}
                        role="tab"
                        selected={on}
                        label={`${NAME[way]}، ${under(way)}`}
                        onPress={() => setChosen(way)}
                        outerStyle={styles.grow}
                        style={[styles.way, { backgroundColor: ui.c.surface, boxShadow: on ? `0 0 0 2.5px ${ui.c.accent}, 0 8px 18px rgba(240,90,40,0.18)` : look.lowShadow }]}
                      >
                        <LineIcon name={way} size={26} color={on ? ui.c.accentText : ui.c.text} />
                        <T as="sub">{NAME[way]}</T>
                        <T as="small" color={way === 'wallet' && short ? ui.c.danger : ui.c.muted}>
                          {under(way)}
                        </T>
                      </Press>
                    );
                  })}
                </View>
              </>
            ) : method ? (
              <Line alone icon={{ line: method }} title={NAME[method]} note={under(method)} bad={blocked} />
            ) : (
              <Trouble text="لا طريقة دفع متاحة لهذا الطلب الآن" action="أعد المحاولة" onPress={cart.reprice} />
            )}
            <Totals
              subtotal={priced.subtotal}
              delivery={priced.delivery_fee}
              service={priced.service_fee}
              total={priced.total}
              currency={priced.currency}
              label={method === 'wallet' ? 'يُخصم الآن' : 'تدفع للكابتن'}
            />
            <View style={styles.hint}>
              <Mark name="clock" size={17} color={ui.c.muted} />
              <T as="small" color={ui.c.muted} style={styles.grow}>
                {`${priced.eta_min !== null && priced.eta_max !== null ? `يصلك خلال ${range(priced.eta_min, priced.eta_max)} د، و` : ''}الإلغاء مجاني حتى يقبل المتجر`}
              </T>
            </View>
          </>
        )}
      </ScrollView>
      <CtaDock>
        <Cta
          testID="order-send"
          label="أرسل الطلب"
          value={priced ? { money: priced.total, currency: priced.currency } : null}
          disabled={priced === null || place === null || method === null || blocked || !priced.is_open_now || Number(priced.shortfall) > 0}
          onPress={send}
        />
      </CtaDock>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  bar: { paddingStart: 7, paddingEnd: 7 },
  disc: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  pill: { minHeight: 44, borderRadius: 22, paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, paddingBottom: DOCK, gap: 12 },
  ways: { flexDirection: 'row', gap: 12 },
  way: { minHeight: 112, borderRadius: 28, paddingHorizontal: 16, paddingVertical: 14, alignItems: 'flex-start', gap: 3 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
});
