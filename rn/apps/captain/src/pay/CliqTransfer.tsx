// **«حوالة كليك بانتظار تأكيدك»** — تصل من المقبس (`useRide().transfer`) فوق الشاشة، بمنطق `components/CliqTransferSheet.tsx` ونصوصه:
// «وصلتني» تُثبّت الدفعة، و«لم تصلني» تفتح صفحةَ النزاع (السببُ نصٌّ يقرؤه إنسان)، و«لاحقاً» تُبقيها في تفاصيل الرحلة.
// **المهلةُ من الخادم** (موعدٌ مجمَّدٌ على الصفّ) وتُحدَّث كلَّ دقيقة. **ولا يُغلقها لمسُ الستار. والمرجعُ كما أدخله الراكب.**

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Sheet, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { confirmPayment } from '@/api/endpoints';
import { HOURS, MINUTES, countOf } from '@/lib/arabic-count';
import { tr } from '@/lib/i18n';
import { useRide } from '@/lib/ride';
import { currencyLabel, formatAmount } from '@/lib/utils';

function remainingLabel(minutes: number): string {
  if (minutes <= 0) return tr('انقضت المهلة');
  if (minutes < 60) return countOf(minutes, MINUTES);
  return countOf(Math.floor(minutes / 60), HOURS);
}

export function CliqTransfer({ onDispute }: { onDispute: (rideId: string) => void }) {
  const ui = useUi();
  const { transfer, dismissTransfer } = useRide();
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const expiresAt = transfer?.expiresAt ?? null;
  useEffect(() => {
    setError(null);
    if (!expiresAt) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [expiresAt, transfer?.paymentId]);
  if (!transfer) return null;
  const left = expiresAt === null ? null : Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 60_000));

  const confirm = async () => {
    setError(null);
    try {
      await confirmPayment(transfer.paymentId);
      dismissTransfer();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر تأكيد الدفعة'));
    }
  };

  return (
    <Sheet open onClose={dismissTransfer} veilCloses={false} testID="cliq-transfer">
      <View style={styles.body}>
        <Txt v="label" color={ui.c.muted}>
          {tr('حوالة كليك بانتظار تأكيدك')}
        </Txt>
        <View style={styles.amountRow}>
          <Txt style={styles.amount} testID="cliq-transfer-amount">
            {formatAmount(transfer.amount, transfer.currency)}
          </Txt>
          <Txt color={ui.c.muted}>{currencyLabel(transfer.currency)}</Txt>
        </View>
        {left !== null ? (
          <Txt v="label" color={left <= 60 ? ui.c.danger : ui.c.warning}>
            {`${remainingLabel(left)} ${tr('قبل أن تصير نزاعاً')}`}
          </Txt>
        ) : null}
        <View style={[styles.reference, { backgroundColor: ui.c.sunken }]}>
          <Txt v="label" color={ui.c.muted}>
            {tr('مرجع الحوالة كما أدخله الراكب')}
          </Txt>
          <Txt v="bodyStrong" testID="cliq-transfer-reference">
            {transfer.transferReference || '—'}
          </Txt>
          <Txt v="label" color={ui.c.muted}>
            {tr('تأكّد من وصولها إلى حسابك قبل أن تؤكد — تأكيدُك هو ما يُثبّت الدفعة، والمال يبقى معك ولا يمر بمحفظتك.')}
          </Txt>
        </View>
        {error ? (
          <Txt color={ui.c.danger} testID="cliq-transfer-error">
            {error}
          </Txt>
        ) : null}
        <View style={styles.actions}>
          <Button
            testID="cliq-transfer-no"
            label={tr('لم تصلني')}
            kind="ghost"
            size="md"
            style={[styles.action, { borderColor: ui.c.danger }]}
            onPress={() => {
              dismissTransfer();
              onDispute(transfer.rideId);
            }}
          />
          <Button testID="cliq-transfer-yes" label={tr('وصلتني')} kind="primary" size="md" icon="check" style={styles.action} onPress={confirm} />
        </View>
        <Button testID="cliq-transfer-later" label={tr('لاحقاً — تبقى في تفاصيل الرحلة')} kind="ghost" size="sm" onPress={dismissTransfer} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  amount: { fontFamily: fonts.num, fontSize: 34, lineHeight: 46 },
  reference: { borderRadius: radius.field, padding: space.lg, gap: space.xs },
  actions: { flexDirection: 'row', gap: space.md },
  action: { flex: 1 },
});
