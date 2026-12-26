// **«بيع بطاقات TAXO»** (`/account/sell-cards`) بمنطق `t2/CaptainCardsT2.tsx` ونصوصِها حرفاً: الكابتنُ يشتري دفعةً من محفظته بخصمٍ يضبطه
// المالك، ثمّ يفتح كلَّ بطاقةٍ ليُري الراكبَ رمزَها ويقبض قيمتَها نقداً.
//
// **كلُّ مبلغٍ هنا من الخلفية**: كلفةُ البطاقة وما يُخصم قبل التأكيد ورصيدُه — والواجهةُ تعرض. **ومفتاحُ تكرارٍ واحدٌ لكلِّ تأكيد**: ضغطتان
// أو انقطاعُ شبكةٍ لا يشتريان مرّتين. **والرمزُ يُرسم على الجهاز** من رابط البطاقة (الأصلُ يعرض صورةً من الخادم للرابط نفسِه).

import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, OrangeHeader, Press, Qr, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { buyCaptainCards, getCaptainCardCode, getCaptainSales, listCaptainCards, quoteCaptainCards } from '@/api/endpoints';
import type { CaptainCard, CaptainCardCode, CaptainQuote, CaptainSales } from '@/api/types';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { digits, formatAmount, newIdempotencyKey } from '@/lib/utils';

const newKey = (): string => newIdempotencyKey('captain-cards');

/** **حالُ البطاقة بالترجمة** — حرفيّاتُ `tr` صريحةٌ ليقرأها جردُ النصوص */
function stateLabel(state: CaptainCard['state']): string {
  if (state === 'unused') return tr('لم تُبع بعد');
  if (state === 'redeemed') return tr('شحنها راكب');
  if (state === 'expired') return tr('انتهت');
  if (state === 'cancelled') return tr('ملغاة');
  return tr('لم تبدأ');
}

export function SellCards({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [sales, setSales] = useState<CaptainSales | null>(null);
  const [cards, setCards] = useState<CaptainCard[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [denomination, setDenomination] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [quote, setQuote] = useState<CaptainQuote | null>(null);
  const [key, setKey] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [shown, setShown] = useState<CaptainCardCode | null>(null);
  const buying = useRef(false);

  const load = useCallback(async () => {
    const [state, mine] = await Promise.all([getCaptainSales(), listCaptainCards()]);
    setSales(state);
    setCards(mine);
    setDenomination((current) => current ?? state.denominations[0]?.id ?? null);
  }, []);

  useEffect(() => {
    load().catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر التحميل — أعد المحاولة')));
  }, [load]);

  // زرُّ الرجوع في الهاتف: من البطاقة المفتوحة إلى القائمة أوّلاً — كزرِّ الرأس
  const opened = shown !== null;
  useEffect(() => {
    if (!opened) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setShown(null);
      return true;
    });
    return () => sub.remove();
  }, [opened]);

  const max = Math.max(0, Math.min(sales?.remaining_today ?? 0, 100));
  useEffect(() => {
    setQuote(null);
    if (!sales?.open || !denomination || quantity < 1 || quantity > max) return;
    let alive = true;
    quoteCaptainCards(denomination, quantity)
      .then((row) => {
        if (alive) setQuote(row);
      })
      .catch(() => {
        if (alive) setQuote(null);
      });
    return () => {
      alive = false;
    };
  }, [sales, denomination, quantity, max]);

  async function buy() {
    // **ضغطتان في اللحظة نفسِها نداءٌ واحد** — والمفتاحُ يحرس ما وراءهما
    if (!denomination || buying.current) return;
    buying.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setError(null);
    try {
      const bought = await buyCaptainCards(denomination, quantity, key);
      setDone(
        tr('اشتريتَ {0} بطاقة — خُصم {1} {2}، ورصيدُك الآن {3} {2}.', {
          0: digits(String(bought.quantity)),
          1: formatAmount(bought.cost_amount, bought.currency),
          2: CURRENCY_LABEL[bought.currency],
          3: formatAmount(bought.balance_amount, bought.currency),
        }),
      );
      setKey(newKey());
      setQuantity(1);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الشراء — أعد المحاولة'));
    } finally {
      buying.current = false;
      setBusy(false);
    }
  }

  async function open(card: CaptainCard) {
    setError(null);
    try {
      setShown(await getCaptainCardCode(card.id));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح البطاقة'));
    }
  }

  const label = sales ? CURRENCY_LABEL[sales.currency] : '';
  const unsold = cards.filter((card) => card.state === 'unused');
  const rest = cards.filter((card) => card.state !== 'unused');
  const surface = { backgroundColor: ui.c.surface, borderColor: ui.c.line };

  const face = (card: CaptainCard) => (
    <View style={styles.grow}>
      <Txt v="label" color={ui.c.text} style={styles.num}>
        {`${formatAmount(card.amount, card.currency)} ${CURRENCY_LABEL[card.currency]}`}
      </Txt>
      <Txt v="caption" color={ui.c.muted} style={styles.ltr}>
        {card.serial}
      </Txt>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-sell-cards">
      <OrangeHeader testID="sell-cards-header">
        <View style={styles.head}>
          <IconButton testID="sell-cards-back" icon="back" label={tr('رجوع')} onPress={() => (shown ? setShown(null) : onBack())} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="sell-cards-title">
            {tr('بيع بطاقات TAXO')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {shown ? (
          <View style={[styles.card, styles.center, surface]} testID="sell-cards-shown">
            <Txt v="title" color={ui.c.text} style={styles.num}>
              {`${formatAmount(shown.amount, shown.currency)} ${CURRENCY_LABEL[shown.currency]}`}
            </Txt>
            <Qr value={shown.redeem_url} size={220} label={tr('رمز QR للبطاقة')} testID="sell-cards-qr" />
            <Txt v="title" color={ui.c.text} style={[styles.num, styles.ltr]} testID="sell-cards-code">
              {shown.code}
            </Txt>
            <Txt v="label" color={ui.c.text} style={styles.mid}>
              {tr('يمسح الراكبُ الرمزَ بكاميرا هاتفه أو يكتبه في «شحن ببطاقة TAXO» في محفظته.')}
            </Txt>
            <Txt v="caption" color={ui.c.muted} style={styles.ltr}>
              {shown.serial}
            </Txt>
            <Txt v="label" color={ui.c.muted} style={styles.mid}>
              {tr('خذ قيمتَها نقداً قبل أن تُريه الرمز.')}
            </Txt>
            <View style={styles.wide}>
              <Button testID="sell-cards-done" label={tr('تم')} kind="primary" size="lg" onPress={() => setShown(null)} />
            </View>
          </View>
        ) : (
          <>
            {sales === null && !error ? (
              <View testID="sell-cards-loading" accessibilityLabel={tr('جارٍ التحميل')}>
                <Skeleton height={260} round={radius.card} />
              </View>
            ) : null}

            {sales && !sales.open ? (
              <View style={[styles.card, surface]} testID="sell-cards-closed">
                <Txt v="label" color={ui.c.text}>
                  {tr('بيعُ بطاقات TAXO غيرُ مفتوحٍ في بلدك الآن.')}
                </Txt>
              </View>
            ) : null}

            {sales?.open ? (
              <View style={[styles.card, surface]} testID="sell-cards-buy">
                <Txt v="label" color={ui.c.muted} style={styles.strong}>
                  {tr('الفئة')}
                </Txt>
                <View style={styles.wrap}>
                  {sales.denominations.map((row) => {
                    const on = row.id === denomination;
                    return (
                      <Press
                        key={row.id}
                        testID={`sell-cards-face-${row.id}`}
                        label={`${formatAmount(row.amount, row.currency)} ${label}`}
                        onPress={() => setDenomination(row.id)}
                        selected={on}
                        style={[styles.face, { backgroundColor: on ? ui.c.accent : ui.c.sunken, borderColor: on ? ui.c.accent : ui.c.line }]}
                      >
                        {/* النصُّ على البرتقاليّ داكنٌ دائماً */}
                        <Txt v="label" color={on ? ui.c.onAccent : ui.c.text} style={styles.num}>
                          {`${formatAmount(row.amount, row.currency)} ${label}`}
                        </Txt>
                        <Txt v="caption" color={on ? ui.c.onAccent : ui.c.muted}>
                          {tr('تدفع {0} {1}', { 0: formatAmount(row.unit_cost_amount, row.currency), 1: label })}
                        </Txt>
                      </Press>
                    );
                  })}
                </View>
                <Field
                  testID="sell-cards-quantity"
                  label={tr('العدد')}
                  value={quantity === 0 ? '' : String(quantity)}
                  onChangeText={(text) => setQuantity(Number(text.replace(/[^0-9]/g, '').slice(0, 3) || '0'))}
                  keyboardType="number-pad"
                  editable={!busy}
                  hint={tr('بقي لك اليوم {0} بطاقة · رصيدُ محفظتك {1} {2}', {
                    0: digits(String(sales.remaining_today)),
                    1: formatAmount(sales.balance_amount, sales.currency),
                    2: label,
                  })}
                />
                {quote ? (
                  <Txt v="label" color={ui.c.text} testID="sell-cards-quote">
                    {tr('قيمتُها {0} {2} · يُخصم من محفظتك {1} {2}', {
                      0: formatAmount(quote.face_amount, quote.currency),
                      1: formatAmount(quote.cost_amount, quote.currency),
                      2: label,
                    })}
                  </Txt>
                ) : null}
                <Button
                  testID="sell-cards-go"
                  label={tr('اشترِ البطاقات')}
                  kind="primary"
                  size="lg"
                  busy={busy}
                  disabled={busy || !quote || quantity < 1 || quantity > max}
                  onPress={() => void buy()}
                />
              </View>
            ) : null}

            {done ? (
              <View style={[styles.note, { backgroundColor: ui.c.sunken }]} accessibilityLiveRegion="polite" testID="sell-cards-bought">
                <LineIcon name="check" size={18} color={ui.c.success} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {done}
                </Txt>
              </View>
            ) : null}
            {error ? (
              <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="sell-cards-error">
                <LineIcon name="alert" size={18} color={ui.c.danger} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {error}
                </Txt>
              </View>
            ) : null}

            {unsold.length > 0 ? (
              <View style={styles.stack} testID="sell-cards-unsold">
                <Txt v="label" color={ui.c.muted} style={styles.strong}>
                  {tr('بطاقاتي غيرُ المبيعة')}
                </Txt>
                {unsold.map((card) => (
                  <Press key={card.id} testID={`sell-cards-open-${card.serial}`} label={tr('افتح للبيع')} onPress={() => void open(card)} style={[styles.row, surface]}>
                    {face(card)}
                    <Txt v="label" color={ui.c.text} style={styles.strong}>
                      {tr('افتح للبيع')}
                    </Txt>
                  </Press>
                ))}
              </View>
            ) : null}
            {rest.length > 0 ? (
              <View style={styles.stack} testID="sell-cards-past">
                <Txt v="label" color={ui.c.muted} style={styles.strong}>
                  {tr('السابقة')}
                </Txt>
                {rest.map((card) => (
                  <View key={card.id} style={[styles.row, surface]}>
                    {face(card)}
                    <Txt v="label" color={ui.c.muted}>
                      {stateLabel(card.state)}
                    </Txt>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  center: { alignItems: 'center' },
  mid: { textAlign: 'center' },
  wide: { alignSelf: 'stretch' },
  stack: { gap: space.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  face: { borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.xl, paddingVertical: space.md, minHeight: 48 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: 1, padding: space.xl, minHeight: 56 },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  ltr: { writingDirection: 'ltr' },
});
