// **«شحن الرصيد» بقنواته الثلاث** (`/wallet/topup`) — بمنطق `screens/WalletTopup.tsx` في الحاليّ ونصوصِها حرفاً.
//
// ثلاثُ قنواتٍ وثلاثةُ ردود: البطاقةُ تعيد رابطَ صفحة الدفع · كليك الآليُّ رمزٌ يُمسح وحسابُ التاجر يشهد · والحوالةُ اليدويّةُ طلبٌ ينتظر
// الإدارة، **ولا رصيدَ قبله**. وسوقٌ بنظام الدفع الموحّد لا يصل هنا: يحوّله `Shell` إلى «الدفع بطرق السوق» (`/wallet/pay`).
//
// **العودةُ من صفحة البطاقة ليست تأكيداً**: صفحةُ المزوّد تُفتح في متصفّح الهاتف، وحين يعود صاحبُها يُسأل الخادمُ عن الطلب
// (`getCardOrder`) — وغيرُ المحسوم يبقى معلّقاً بلا نجاحٍ يُفرح ولا فشلٍ يُقلق.

import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, type LineName, OrangeHeader, Press, Qr, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { checkCliqTopup, createCardTopup, createCliqTopup, createTopupRequest, getCardOrder } from '@/api/endpoints';
import type { CardOrder, CliqTopup } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { notMultipleMessage, roundingUnit, unitHint } from '@/lib/rounding';
import { useSession } from '@/lib/session';
import { play } from '@/lib/sound';
import { currencyDecimals, currencyLabel, formatMoney } from '@/lib/utils';
import { QUICK_TOPUP_AMOUNTS } from '@/lib/wallet';

import { cleanAmount } from './TopupSheet';

export type TopupChannel = 'card' | 'cliq' | 'manual';

export interface TopupHandoff {
  amount?: string;
  channel?: TopupChannel;
}

interface Props {
  handoff: TopupHandoff | null;
  onBack: () => void;
  onWallet: () => void;
}

export function WalletTopup({ handoff, onBack, onWallet }: Props) {
  const ui = useUi();
  const { user } = useSession();
  const country = useCountryConfig(user?.country_code);
  const cardEnabled = country?.features.card_enabled === true;
  const cliqEnabled = country?.features.cliq_enabled === true;
  const currency = country?.currency;

  const [amount, setAmount] = useState(handoff?.amount ?? '10');
  const [channel, setChannel] = useState<TopupChannel>(handoff?.channel ?? 'cliq');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [cliq, setCliq] = useState<CliqTopup | null>(null);
  /** طلبُ بطاقةٍ فُتحت صفحتُه — يُسأل عنه الخادمُ عند كلِّ عودةٍ إلى التطبيق */
  const [order, setOrder] = useState<CardOrder | null>(null);

  const unit = roundingUnit(country);
  const unitError = notMultipleMessage(amount, unit, currency);

  const submit = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      if (channel === 'card') {
        const opened = await createCardTopup(amount);
        if (opened.redirect_url) {
          setOrder(opened);
          await Linking.openURL(opened.redirect_url);
          return;
        }
        setDone(tr('تمت العملية — سيظهر الرصيد خلال لحظات.'));
        return;
      }
      if (channel === 'cliq') {
        setCliq(await createCliqTopup(amount));
        return;
      }
      await createTopupRequest(amount, reference.trim());
      setDone(tr('سجّلنا طلبك — يظهر الرصيد بعد أن تؤكده الإدارة.'));
      setReference('');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إتمام الشحن'));
    } finally {
      setBusy(false);
    }
  };

  /** يسأل حسابَ التاجر — الدفترُ لا يتحرّك إلا بجوابه للخلفيّة. والنغمةُ مع «شُحن» لا قبله */
  const recheck = async () => {
    if (!cliq) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await checkCliqTopup(cliq.cart_id);
      setCliq(updated);
      if (updated.status === 'paid') {
        setDone(tr('وصلت الحوالة — شُحن رصيدك.'));
        play('topup');
      }
      if (updated.status === 'created') setError(tr('لم تصل الحوالة بعد — أعد المحاولة بعد لحظات.'));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الاستعلام'));
    } finally {
      setBusy(false);
    }
  };

  const cartId = order?.cart_id ?? null;
  const askOrder = useCallback(async () => {
    if (!cartId) return;
    setBusy(true);
    setError(null);
    try {
      setOrder(await getCardOrder(cartId));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الاستعلام عن حال الدفع'));
    } finally {
      setBusy(false);
    }
  }, [cartId]);
  useEffect(() => {
    if (!cartId) return undefined;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void askOrder();
    });
    return () => sub.remove();
  }, [askOrder, cartId]);

  const box = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  const note = (tone: 'danger' | 'success', text: string, testID: string) => (
    <View style={[styles.note, { backgroundColor: tone === 'danger' ? ui.c.dangerSoft : ui.c.successSoft }]} accessibilityRole="alert" testID={testID}>
      <LineIcon name={tone === 'danger' ? 'alert' : 'check'} size={18} color={tone === 'danger' ? ui.c.danger : ui.c.success} />
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {text}
      </Txt>
    </View>
  );

  const option = (value: TopupChannel, icon: LineName, title: string, hint: string) => {
    const on = channel === value;
    return (
      <Press
        key={value}
        testID={`wtopup-channel-${value}`}
        label={title}
        role="radio"
        selected={on}
        onPress={() => setChannel(value)}
        style={[styles.option, { backgroundColor: ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
      >
        <LineIcon name={icon} size={22} color={ui.c.accentText} />
        <View style={styles.grow}>
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {title}
          </Txt>
          <Txt v="caption" color={ui.c.muted}>
            {hint}
          </Txt>
        </View>
      </Press>
    );
  };

  const settled = order ? SETTLED[order.status] : undefined;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-wallet-topup">
      <OrangeHeader testID="wtopup-header">
        <View style={styles.head}>
          <IconButton testID="wtopup-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow}>
            {tr('شحن الرصيد')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {order ? (
          <View style={[box, styles.center]} testID="wtopup-order">
            <Txt v="heading" color={ui.c.text} center>
              {settled?.title ?? tr('العملية قيد المعالجة')}
            </Txt>
            <Txt v="body" color={ui.c.muted} center>
              {settled?.body ?? tr('لم يحسمها المزود بعد. لا نعدّها مدفوعةً ولا ساقطة — أعد الاستعلام بعد لحظات.')}
            </Txt>
            <Txt v="title" color={ui.c.text} center style={styles.num}>
              {formatMoney(order.amount, order.currency)}
            </Txt>
            {error ? note('danger', error, 'wtopup-error') : null}
            {settled ? (
              <Button testID="wtopup-wallet" kind="primary" size="lg" label={tr('العودة للمحفظة')} onPress={onWallet} />
            ) : (
              <Button testID="wtopup-ask" kind="primary" size="lg" label={tr('أعد الاستعلام')} busy={busy} disabled={busy} onPress={() => void askOrder()} />
            )}
          </View>
        ) : cliq ? (
          <View style={[box, styles.center]} testID="wtopup-cliq">
            <Txt v="heading" color={ui.c.text} center>
              {tr('حوّل عبر كليك')}
            </Txt>
            <Txt v="body" color={ui.c.muted} center>
              {`${tr('امسح الرمز من تطبيق بنكك بمبلغ')} ${formatMoney(cliq.amount, cliq.currency)}.`}
            </Txt>
            {cliq.qr_payload ? <View style={styles.qr}><Qr value={cliq.qr_payload} size={220} label={tr('حوّل عبر كليك')} testID="wtopup-qr" /></View> : null}
            {cliq.deep_link ? (
              <Button testID="wtopup-bank" kind="soft" size="lg" label={tr('افتح تطبيق البنك')} onPress={() => void Linking.openURL(cliq.deep_link ?? '').catch(() => setError(tr('تعذّر إتمام الشحن')))} />
            ) : null}
            {error ? note('danger', error, 'wtopup-error') : null}
            {done ? note('success', done, 'wtopup-done') : null}
            {cliq.status === 'paid' ? (
              <Button testID="wtopup-wallet" kind="primary" size="lg" label={tr('العودة للمحفظة')} onPress={onWallet} />
            ) : (
              <Button testID="wtopup-recheck" kind="primary" size="lg" label={tr('حوّلتُ — تحقّق الآن')} busy={busy} disabled={busy} onPress={() => void recheck()} />
            )}
            <Button
              testID="wtopup-cliq-back"
              kind="ghost"
              size="md"
              label={tr('رجوع')}
              onPress={() => {
                setCliq(null);
                setError(null);
                setDone(null);
              }}
            />
          </View>
        ) : (
          <>
            <Field
              testID="wtopup-amount"
              label={`${tr('المبلغ')} (${currencyLabel(currency)})`}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={(text) => setAmount(cleanAmount(text, currencyDecimals(currency)))}
              error={unitError ?? undefined}
              hint={unitError === null ? (unitHint(unit, currency) ?? undefined) : undefined}
            />
            <View style={styles.tiles}>
              {QUICK_TOPUP_AMOUNTS.map((value) => {
                const on = amount === value;
                return (
                  <Press
                    key={value}
                    testID={`wtopup-quick-${value}`}
                    label={formatMoney(value, currency)}
                    selected={on}
                    onPress={() => setAmount(value)}
                    style={[styles.tile, { backgroundColor: on ? ui.c.accent : ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
                  >
                    <Txt style={[styles.tileNum, { color: on ? ui.c.onAccent : ui.c.text }]}>{formatMoney(value, currency)}</Txt>
                  </Press>
                );
              })}
            </View>

            <Txt v="bodyStrong" color={ui.c.text}>
              {tr('طريقة الشحن')}
            </Txt>
            {cliqEnabled ? option('cliq', 'phone', tr('كليك — رمز فوري'), tr('امسح الرمز من تطبيق بنكك ويُشحن رصيدك آلياً')) : null}
            {cardEnabled ? option('card', 'card', tr('بطاقة'), tr('شحنٌ فوري عبر صفحة دفع آمنة')) : null}
            {option('manual', 'wallet', tr('حوالة يدوية'), tr('حوّل ثم أدخل المرجع — تؤكده الإدارة'))}
            {channel === 'manual' ? (
              <Field
                testID="wtopup-reference"
                label={tr('مرجع الحوالة')}
                hint={tr('رقم الحوالة كما يظهر في تطبيق بنكك')}
                value={reference}
                onChangeText={setReference}
                autoCorrect={false}
              />
            ) : null}

            {error ? note('danger', error, 'wtopup-error') : null}
            {done ? note('success', done, 'wtopup-done') : null}
            <Button
              testID="wtopup-submit"
              kind="primary"
              size="lg"
              label={tr('متابعة')}
              busy={busy}
              disabled={busy || Number(amount) <= 0 || unitError !== null || (channel === 'manual' && reference.trim().length < 3)}
              onPress={() => void submit()}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** ما حُسم — بنصوص `CardReturn` الحاليّة */
const SETTLED: Partial<Record<string, { title: string; body: string }>> = {
  paid: { title: tr('تم الدفع'), body: tr('تمت العملية — سيظهر الرصيد خلال لحظات.') },
  failed: { title: tr('لم تكتمل العملية'), body: tr('يمكنك المحاولة بقناة أخرى.') },
  cancelled: { title: tr('لم تكتمل العملية'), body: tr('يمكنك المحاولة بقناة أخرى.') },
  refunded: { title: tr('لم تكتمل العملية'), body: tr('يمكنك المحاولة بقناة أخرى.') },
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.section * 2 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: space.lg },
  center: { alignItems: 'stretch' },
  qr: { alignSelf: 'center' },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: { flex: 1, borderWidth: 1, borderRadius: radius.field, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm },
  tileNum: { fontFamily: fonts.num, fontSize: 14 },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: 1.5, borderRadius: radius.field, padding: space.lg, minHeight: 64 },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.field, padding: space.md },
});
