// **إقرارُ «شريك TAXO للإطلاق»** — بمنطق `screens/t2/LaunchT2.tsx` ونصوصِه حرفاً (أمرُ المالك ٢٤/١١ السادس، SPEC §١١٤-ج/د).
//
// شرطُ أن يعرف الكابتنُ **قبل أوّل رحلةٍ** أنه يتحمّل خصومَ عروض الركّاب في فترته المجّانيّة. والنصُّ من الخادم (`partner_notice`) كما هو،
// ولا يُطلب إلا ومفتاحُ قاعدته مشتعل (`ack_required`). و«إغلاق» يُخفيه في هذه الجلسة ويعود في التالية ما دام لم يُوافَق.
// **ولا فوق طلبٍ ولا رحلة** (`calm`): وصل عرضٌ وهو مفتوحٌ يُطوى في الحال ويعود بعده.

import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { Button, Sheet, Txt, useUi } from '@taxo/ui';

import { type MyLaunchCampaign, acknowledgeLaunchPartner, getMyLaunchCampaign } from '@/api/endpoints';
import { ApiError } from '@/api/client';
import { tr } from '@/lib/i18n';

export function LaunchPartner({ calm }: { calm: boolean }) {
  const ui = useUi();
  const [data, setData] = useState<MyLaunchCampaign | null>(null);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      getMyLaunchCampaign()
        .then(setData)
        .catch(() => undefined),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const ack = async () => {
    setBusy(true);
    setError(null);
    try {
      await acknowledgeLaunchPartner();
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الحفظ — حاول مرّةً أخرى'));
    } finally {
      setBusy(false);
    }
  };

  const asking = data !== null && data.enabled && data.ack_required && !dismissed;
  return (
    <Sheet open={asking && calm} onClose={() => setDismissed(true)} title={tr('شريك TAXO للإطلاق')} testID="launch-ack" scroll>
      <View style={styles.body}>
        <Txt v="body" color={ui.c.text} testID="launch-ack-text">
          {data?.partner_notice ?? ''}
        </Txt>
        {error ? (
          <Txt v="label" color={ui.c.danger} accessibilityRole="alert">
            {error}
          </Txt>
        ) : null}
        <Button testID="launch-ack-yes" size="lg" label={tr('قرأتُ وأوافق')} busy={busy} disabled={busy} onPress={() => void ack()} />
        <Button testID="launch-ack-close" size="md" kind="ghost" label={tr('إغلاق')} onPress={() => setDismissed(true)} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.xl },
});
