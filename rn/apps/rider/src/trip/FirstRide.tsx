// **«رحلتك الأولى علينا»** — «التذكرة» التي أقرّها المالك ٢٣/١٢ (`screens/t2/FirstRideT2.tsx` بنصوصه ومنطقه): على الرئيسيّة، وفي
// تأكيد الطلب (الأجرةُ، وما تدفعه TAXO، وما يدفعه هو)، وحين «الكباتن مشغولون». **ولا مبلغَ يُحسب هنا** (§١٤): من التقدير ومن الرحلة نفسِها.
// والنصُّ على البرتقاليّ داكنٌ في المظهرين. **ولا شيءَ منه في تطبيق الكابتن.**

import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { elevation, fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, Press, Txt, carImage, useUi } from '@taxo/ui';

import { estimateRide } from '@/api/endpoints';
import type { Currency, FirstRideOffer, FirstRideShare, Ride, VehicleCategory } from '@/api/types';
import { busyLines, nothingDue, spokenAmount } from '@/lib/first-ride';
import { tr } from '@/lib/i18n';
import { PAYMENT_METHOD_LABEL } from '@/lib/labels';
import type { PayableMethod } from '@/lib/payment';
import { currencyLabel, formatAmount } from '@/lib/utils';
import { carKey } from '@/taxo2/cars';

import { chosenOffer as words } from '../owner-texts';

const INK = '#14161A';

/** **الرئيسيّة** — تذكرةٌ تُضغط فتفتح «إلى أين؟»، وتحتها ما يُدفع إن زادت الأجرة */
export function FirstRideTicket({ offer, icon, category, onPress }: { offer: FirstRideOffer; icon: string; category: VehicleCategory; onPress: () => void }) {
  const ui = useUi();
  const limit = spokenAmount(offer.max_amount, offer.currency);
  return (
    <View style={styles.block} testID="first-ride-ticket">
      <Press testID="first-ride-go" onPress={onPress} label={`${tr('رحلة مجانية علينا')} — ${tr('حتى {0}', { 0: limit })}`} style={[[styles.ticket, { backgroundColor: ui.c.brand }], { elevation: elevation.card }]}>
        <View style={styles.grow}>
          <Txt color={ui.c.onBrand} style={styles.title}>
            {tr('رحلة مجانية علينا')}
          </Txt>
          <View style={styles.limit}>
            <Txt color="#FFFFFF" style={styles.limitText}>
              {tr('حتى {0}', { 0: limit })}
            </Txt>
          </View>
        </View>
        <Image source={carImage(carKey(icon, category))} style={[styles.car, ui.direction === 'rtl' ? styles.flip : null]} resizeMode="contain" accessibilityIgnoresInvertColors />
      </Press>
      <Txt color={ui.c.muted} style={styles.fine}>
        {`${tr('إذا زادت الأجرة عن {0} تدفع الفرق فقط.', { 0: limit })}${offer.all_services ? ` ${tr('تشمل كل خدمات الرحلات.')}` : ''}`}
      </Txt>
    </View>
  );
}

function Line({ label, amount, currency, minus = false, tone }: { label: string; amount: string; currency: string; minus?: boolean; tone: string }) {
  return (
    <View style={styles.row}>
      <Txt color={tone} style={styles.rowText}>
        {label}
      </Txt>
      <Txt color={tone} style={styles.rowText}>
        {`‪${minus ? '−' : ''}${formatAmount(amount, currency)}‬ ${currencyLabel(currency)}`}
      </Txt>
    </View>
  );
}

/** **التأكيد** — ثلاثةُ أرقام: الأجرةُ، وما تدفعه TAXO، **وما يدفعه الراكبُ كبيراً** */
export function FirstRideQuote({ quote, fare, currency, method, payer, bare = false, guaranteeFee = null }: { quote: FirstRideShare; fare: string; currency: string; method: PayableMethod | null; payer: 'recipient' | 'passenger' | null; /** الاسمُ فوقه في شريط العرض */ bare?: boolean; /** رسمُ الضمان يُدفع من المحفظة ولا تغطّيه المجّانيّة — فيُقال معها */ guaranteeFee?: string | null }) {
  const ui = useUi();
  const free = nothingDue(quote.due_amount);
  return (
    <View style={[styles.quote, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="first-ride-quote">
      {bare ? null : (
      <View style={[styles.quoteHead, { backgroundColor: ui.c.brand }]}>
        <Txt color={ui.c.onBrand} style={styles.quoteTitle}>
          {quote.max_amount ? tr('رحلة مجانية علينا، حتى {0}', { 0: spokenAmount(quote.max_amount, currency as Currency) }) : tr('رحلة مجانية علينا')}
        </Txt>
      </View>
      )}
      <View style={styles.quoteBody}>
        <Line label={tr('أجرة الرحلة')} amount={fare} currency={currency} tone={ui.c.muted} />
        <Line label={tr('تدفع عنك TAXO')} amount={free ? fare : quote.covered_amount} currency={currency} minus tone={ui.c.success} />
        <View style={[styles.tear, { borderColor: ui.c.line }]} />
        <View style={styles.row}>
          <Txt style={styles.due}>{payer === 'recipient' ? tr('يدفع المستلم') : payer === 'passenger' ? tr('يدفع الراكب') : tr('تدفع أنت')}</Txt>
          <Txt style={styles.dueAmount} testID="first-ride-due">
            {`‪${formatAmount(quote.due_amount, currency)}‬ ${currencyLabel(currency)}`}
          </Txt>
        </View>
        <Txt color={ui.c.muted} style={styles.fine}>
          {free ? (guaranteeFee ? words.freeWithFee() : tr('لا شيء عليك في هذه الرحلة')) : method === 'cash' || method === null || payer !== null ? tr('الفرق فقط، نقداً للكابتن') : tr('الفرق فقط — {0}', { 0: PAYMENT_METHOD_LABEL[method] })}
        </Txt>
      </View>
    </View>
  );
}

/** ما يقوله زرُّ الطلب حين تحمل الرحلةُ العرض */
export function firstRideCta(quote: FirstRideShare, currency: string): string {
  const due = quote.due_amount;
  return nothingDue(due) ? tr('اطلب رحلتك المجانية') : tr('اطلب وادفع {0}', { 0: `${formatAmount(due, currency)} ${currencyLabel(currency)}` });
}

/** **«الكباتن مشغولون حالياً»** — لا «لم نجد كابتناً»: العرضُ باقٍ، وله أن يحاول ثانيةً أو يطلب الآن ويدفع (**ولا يضيع عرضُه بها**) */
export function FirstRideBusy({ ride, message, onRepeat, onClose, error }: { ride: Ride; message: string | null; onRepeat: (free: boolean) => Promise<void>; onClose: () => void; error: string | null }) {
  const ui = useUi();
  const [busy, setBusy] = useState<'free' | 'pay' | null>(null);
  // **سعرُ «الآن وادفع» يُسأل من جديد** — الطلبُ التالي رحلةٌ جديدةٌ بسعرها، ولا يُعرض رقمُ الرحلة التي انتهت
  const [fare, setFare] = useState<{ amount: string; currency: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    estimateRide({ pickup: ride.pickup, dropoff: ride.dropoff, vehicle_category: ride.vehicle_category, stops: ride.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })) })
      .then((next) => {
        if (!cancelled) setFare({ amount: next.estimated_fare, currency: next.currency });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ride.id]);
  const { title, hint } = busyLines(message);
  const run = (kind: 'free' | 'pay') => {
    if (busy !== null) return;
    setBusy(kind);
    void onRepeat(kind === 'free').finally(() => setBusy(null));
  };
  return (
    <View testID="first-ride-busy">
      <View style={[styles.busy, { backgroundColor: ui.c.surface, elevation: elevation.card }]}>
        <View style={[styles.kept, { backgroundColor: ui.c.brand }]}>
          <LineIcon name="check" size={18} color={ui.c.onBrand} />
          <Txt color={ui.c.onBrand} style={styles.limitText}>
            {`${tr('رحلة مجانية علينا')} · ${tr('محفوظة لك')}`}
          </Txt>
        </View>
        <Txt v="title" style={styles.center} testID="first-ride-busy-title">
          {title}
        </Txt>
        <Txt color={ui.c.muted} style={styles.center}>
          {hint ? tr('{0}، وعرضك يبقى كما هو.', { 0: hint }) : tr('عرضك يبقى كما هو.')}
        </Txt>
      </View>
      {error ? (
        <Txt color={ui.c.danger} style={styles.center} testID="first-ride-busy-error">
          {error}
        </Txt>
      ) : null}
      <View style={styles.actions}>
        <Button testID="first-ride-again" label={tr('حاول مرة ثانية')} kind="primary" size="md" busy={busy === 'free'} disabled={busy !== null} onPress={() => run('free')} />
        <Button
          testID="first-ride-pay"
          label={fare ? tr('اطلب الآن وادفع {0}', { 0: `${formatAmount(fare.amount, fare.currency)} ${currencyLabel(fare.currency)}` }) : tr('اطلب الآن وادفع الأجرة')}
          kind="soft"
          size="md"
          busy={busy === 'pay'}
          disabled={busy !== null}
          onPress={() => run('pay')}
        />
        <Button testID="first-ride-close" label={tr('العودة إلى الرئيسية')} kind="ghost" size="md" disabled={busy !== null} onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  block: { gap: space.md },
  ticket: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.card, paddingHorizontal: space.xl, paddingVertical: space.lg, minHeight: 104, overflow: 'hidden' },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 32 },
  limit: { alignSelf: 'flex-start', backgroundColor: INK, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 4, marginTop: 6 },
  limitText: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 21 },
  car: { width: 132, height: 72 },
  flip: { transform: [{ scaleX: -1 }] },
  fine: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20 },
  quote: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden', marginTop: space.lg },
  quoteHead: { paddingHorizontal: space.xl, paddingVertical: 10 },
  quoteTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24 },
  quoteBody: { paddingHorizontal: space.xl, paddingVertical: space.lg, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  rowText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21 },
  tear: { borderTopWidth: 1.5, borderStyle: 'dashed', marginVertical: 6 },
  due: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 26 },
  dueAmount: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 38 },
  busy: { borderRadius: 28, padding: space.section, alignItems: 'center', gap: space.md, marginTop: 6 },
  kept: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8 },
  actions: { gap: space.md, marginTop: 10 },
});
