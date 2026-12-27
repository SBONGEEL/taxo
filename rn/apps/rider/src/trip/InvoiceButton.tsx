// **«تنزيل الفاتورة PDF»** — نسخةُ صاحب التطبيق لرحلته المنتهية (`components/ride/TripInvoiceButton.tsx` في التطبيق الحاليّ وبنداءاته).
// **يظهر بجواب الخادم وحدَه** (`GET /rides/:id/invoice`): دولةٌ مفعَّلةٌ ورحلةٌ اكتملت بعد يوم البدء — مطفأٌ أو فشلُ السؤال ⇐ لا زرّ.
// والملفُّ من رابطٍ قصيرِ العمر في متصفّح الهاتف: **لا ملفَّ يُكتب في التطبيق ولا إذنَ يُطلب ولا رقمَ يُحسب**.

import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { Button, Txt, useUi } from '@taxo/ui';

import { tripInvoiceLink, tripInvoiceState } from '@/api/endpoints';
import { tr } from '@/lib/i18n';

export function InvoiceButton({ rideId }: { rideId: string }) {
  const ui = useUi();
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setAvailable(false);
    tripInvoiceState(rideId)
      .then((state) => {
        if (live) setAvailable(state.available);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [rideId]);

  if (!available) return null;

  const download = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const { url } = await tripInvoiceLink(rideId);
      await Linking.openURL(url);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <View style={styles.wrap}>
      <Button testID="trip-invoice" label={busy ? tr('جارٍ تجهيز الفاتورة…') : tr('تنزيل الفاتورة PDF')} kind="soft" size="md" disabled={busy} onPress={() => void download()} />
      {failed ? (
        <Txt v="label" color={ui.c.danger} center testID="trip-invoice-error">
          {tr('تعذّر تجهيز الفاتورة — أعد المحاولة')}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: space.sm } });
