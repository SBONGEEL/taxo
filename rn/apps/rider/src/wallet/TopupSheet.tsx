// **ورقةُ «شحن الرصيد»** — بمنطق `components/wallet/TopupSheet.tsx` في تطبيق الراكب الحاليّ ونصوصِها حرفاً.
//
// **لا تحمل منطقَ القنوات**: تجمع المبلغَ والقناةَ ثمّ تسلّم إلى صفحة القناة — وهي التي تعرف شروطَها. **والقيمُ هي هي**: «10» ابتداءً حيث
// لا نظامَ دفعٍ جديداً (ومعه لا مبالغَ مقترحة إلا ما ضبطه السوق)، والقناةُ معطّلةٌ ما دام المبلغُ صفراً أو غيرَ مضاعفٍ لوحدة التقريب،
// والقناةُ الغائبةُ لا تُرسم. **ولا حسابَ مالٍ هنا.**
//
// وقناتا «بطاقة» و«كليك» القديمتان تُسلَّمان إلى صفحتهما (`WalletTopup.tsx`) بالمبلغ والقناة.

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Field, LineIcon, type LineName, Press, Sheet, Txt, useUi } from '@taxo/ui';

import type { PayMethod } from '@/api/types';
import { tr } from '@/lib/i18n';
import { notMultipleMessage, unitHint } from '@/lib/rounding';
import { currencyDecimals, currencyLabel, formatMoney } from '@/lib/utils';
import { QUICK_TOPUP_AMOUNTS } from '@/lib/wallet';

/** **الخاناتُ والنقطةُ وحدَها، وبخانات العملة** — «150» للجزائريّ بلا كسور */
export function cleanAmount(raw: string, places: number): string {
  const kept = raw.replace(/[^\d.]/g, '');
  const [whole = '', ...rest] = kept.split('.');
  if (places === 0) return whole;
  return rest.length ? `${whole}.${rest.join('').slice(0, places)}` : whole;
}

interface Props {
  open: boolean;
  onClose: () => void;
  currency: string | undefined;
  /** **وحدةُ التقريب مشتعلاً** و`null` مطفأً — المبلغُ مضاعفٌ لها وإلا لا تُفتح قناة */
  unit: string | null;
  cardEnabled: boolean;
  cliqEnabled: boolean;
  /** **طرقُ نظام الدفع الجديد** — تُمرَّر حيث مفتاحُه مشتعلٌ وحدَه، و`undefined` في غيره؛ ومعها لا مبالغَ مقترحة */
  methods?: PayMethod[];
  /** **مبالغُ الشحن عند الوسيط خياراتٌ ثابتة** — تُعرض هنا في الورقة نفسِها */
  choices?: string[];
  /** **«الدفع بالبطاقة»** بمفتاحه في سوقه، و`null` في غيره */
  whopCard?: PayMethod | null;
  cardOnTop?: boolean;
  /** **الشحنُ بالعملات الرقميّة** — باقاتٌ ثابتةٌ تُختار في صفحتها، و`null` حيث مفتاحُه مطفأ */
  cryptoPay?: PayMethod | null;
  cryptoOnTop?: boolean;
  /** مبلغٌ مكتوبٌ سلفاً — من شاشةٍ فتحت الورقةَ لتشحن ناقصاً بعينه */
  startAmount?: string;
  /** صفحةُ الدفع بطرق السوق (`/wallet/pay`) — بالمبلغ والطريقة */
  onPay: (handoff: { amount?: string; methodId: string }) => void;
  /** «شحن ببطاقة TAXO» (`/wallet/card`) */
  onCard: () => void;
  /** القناتان القديمتان (`/wallet/topup`) — بالمبلغ والقناة */
  onChannel: (amount: string, channel: 'card' | 'cliq') => void;
}

export function TopupSheet({ open, onClose, currency, unit, cardEnabled, cliqEnabled, methods, choices = [], whopCard = null, cardOnTop = false, cryptoPay = null, cryptoOnTop = false, startAmount, onPay, onCard, onChannel }: Props) {
  const ui = useUi();
  // المبلغُ الذي جاءت به شاشةٌ أخرى («اشحن الفرق» في «باقاتي») يُكتب أوّلاً — كما يحمله `state.amount` في الأصل
  const fresh = startAmount ?? (methods ? '' : '10');
  const [amount, setAmount] = useState(fresh);
  // كلُّ فتحٍ ورقةٌ جديدة — كما يُركَّب الأصلُ عند كلِّ فتح
  useEffect(() => {
    if (open) setAmount(fresh);
  }, [open, fresh]);

  const unitError = notMultipleMessage(amount, unit, currency);
  const valid = Number(amount) > 0 && unitError === null;
  const gatewayChoices = methods?.some((method) => method.gateway) && choices.length > 0 ? choices : null;
  const chosenAllowed = gatewayChoices === null || gatewayChoices.includes(amount);
  const quick: readonly string[] | null = methods ? gatewayChoices : QUICK_TOPUP_AMOUNTS;

  const row = (key: string, icon: LineName, title: string, body: string, disabled: boolean, onPress: () => void) => (
    <Press
      key={key}
      testID={`topup-row-${key}`}
      label={title}
      disabled={disabled}
      onPress={onPress}
      style={[styles.row, { backgroundColor: ui.c.surface, borderColor: ui.c.line }, disabled ? styles.off : null]}
    >
      <LineIcon name={icon} size={22} color={ui.c.accentText} />
      <View style={styles.grow}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {title}
        </Txt>
        <Txt v="caption" color={ui.c.muted}>
          {body}
        </Txt>
      </View>
      <LineIcon name="forward" size={18} color={ui.c.muted} />
    </Press>
  );

  const whopRow = whopCard
    ? row('whop', 'card', tr('الدفع بالبطاقة'), cardOnTop ? tr('مقترحة — ببطاقتك البنكيّة، يُضاف فورَ تأكيد الدفع') : tr('ببطاقتك البنكيّة — يُضاف فورَ تأكيد الدفع'), !valid, () =>
        onPay({ amount, methodId: whopCard.id }),
      )
    : null;

  const cryptoRow = cryptoPay
    ? row(
        'crypto',
        'wallet',
        tr('الشحن بالعملات الرقمية'),
        tr('من محفظتك الرقميّة بباقاتٍ ثابتة: {0} — تُضاف فورَ تأكيد الدفع', { 0: (cryptoPay.packages ?? []).map((value) => formatMoney(value, currency)).join(' · ') }),
        false,
        () => onPay({ methodId: cryptoPay.id }),
      )
    : null;

  return (
    <Sheet open={open} onClose={onClose} title={tr('شحن الرصيد')} testID="topup-sheet" scroll>
      <View style={styles.body}>
        <Txt v="label" color={ui.c.muted} testID="topup-sub">
          {tr('اختر المبلغ ثم طريقة الشحن.')}
        </Txt>

        <Field
          testID="topup-amount"
          label={`${tr('المبلغ')} (${currencyLabel(currency)})`}
          keyboardType="decimal-pad"
          value={amount}
          onChangeText={(text) => setAmount(cleanAmount(text, currencyDecimals(currency)))}
          error={unitError ?? undefined}
          hint={unitError === null ? (unitHint(unit, currency) ?? undefined) : undefined}
        />
        {quick ? (
          <View style={styles.tiles} testID="topup-quick">
            {quick.map((value) => {
              const on = amount === value;
              return (
                <Press
                  key={value}
                  testID={`topup-quick-${value}`}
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
        ) : null}

        {cryptoOnTop ? cryptoRow : null}
        {cardOnTop ? whopRow : null}

        {/* **القنواتُ صفوفٌ**: لكلٍّ سطرُ شرحٍ يقول ما يقع بعد الضغط — «فوريّ» أم «بعد المراجعة». والقناةُ الغائبةُ لا تُرسم معطّلة */}
        {(methods ?? []).map((method, index) =>
          method.kind === 'purchase_code'
            ? // **بطاقةُ TAXO لا تحتاج مبلغاً** — قيمتُها مطبوعةٌ عليها؛ وتُدخل برمزها في صفحتها
              row(`method-${index}`, 'note', method.name, tr('أدخل رمز البطاقة — يُضاف فوراً'), false, onCard)
            : row(
                `method-${index}`,
                method.gateway ? 'card' : method.kind === 'cash' ? 'cash' : method.kind === 'phone_number' ? 'phone' : 'wallet',
                method.name,
                method.gateway
                  ? chosenAllowed
                    ? tr('ادفع بالبطاقة عبر {0} — يُضاف فورَ تأكيده', { 0: method.gateway_name ?? 'Chargily' })
                    : tr('اختر أحد المبالغ أعلاه للدفع عبر {0}', { 0: method.gateway_name ?? 'Chargily' })
                  : method.requires_receipt
                    ? tr('حوّل ثمّ أرفق الإيصال — يُضاف بعد المراجعة')
                    : tr('ادفع ثمّ يُضاف بعد المراجعة'),
                !valid || (method.gateway && !chosenAllowed),
                () => onPay({ amount, methodId: method.id }),
              ),
        )}

        {cardEnabled ? row('old-card', 'card', tr('بطاقة'), tr('شحن فوري عبر صفحة الدفع الآمنة'), !valid, () => onChannel(amount, 'card')) : null}
        {cliqEnabled ? row('old-cliq', 'phone', tr('كليك'), tr('حوّل ثم يُضاف بعد التأكد'), !valid, () => onChannel(amount, 'cliq')) : null}
        {cardOnTop ? null : whopRow}
        {cryptoOnTop ? null : cryptoRow}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  body: { gap: space.lg, paddingBottom: space.md },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.xl, paddingVertical: space.md },
  off: { opacity: 0.45 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: { minWidth: 88, flexGrow: 1, alignItems: 'center', borderRadius: radius.field, borderWidth: 1.5, paddingVertical: space.lg, paddingHorizontal: space.md },
  tileNum: { fontFamily: fonts.num, fontSize: 16 },
  strong: { fontFamily: fonts.bold },
});
