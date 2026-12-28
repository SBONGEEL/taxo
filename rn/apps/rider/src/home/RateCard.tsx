// **بطاقةُ «تقييمك يهمّنا»** — أصلُها `customer-app/src/components/RateCard.tsx` (لوحةُ W4M9، SPEC §١٦٢/٢) بمنطقه ونصوصه، وأختُها في الكابتن.
//
// **لا نجومَ للاختيار ولا سؤالَ عن الرأي** (سياسةُ Google Play): النجمةُ زينة، والتقييمُ في بطاقة Google وحدَها.
// **متى تظهر قرارُ الخادم** (`GET /rating-prompt/me`)، **واللحظةُ الهادئةُ قرارُ الشاشة** (`calm`): الرئيسيّةُ بلا رحلةٍ ولا لوحٍ مفتوح — وإن
// انقطعت وهي مفتوحةٌ تُغلق فوراً بلا عدّ.

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { Button, LineIcon, Press, Sheet, Txt, useUi } from '@taxo/ui';

import { getRatePrompt } from '@/api/endpoints';
import { useFeature } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { RATE_APP, RATE_FLAG, googleReviewAvailable, rateNow, reportRateEvent, takeLaunchAsk } from '@/lib/rate-prompt';
import { useSession } from '@/lib/session';

/** ثانيتان ونصفٌ بعد أن تهدأ الرئيسيّة */
const SETTLE_MS = 2500;

export function RateCardHost({ calm }: { calm: boolean }) {
  const ui = useUi();
  const { user } = useSession();
  const country = user?.country_code;
  const on = useFeature(country, RATE_FLAG);
  const [card, setCard] = useState<{ offerNever: boolean } | null>(null);
  /** يبقى ما رُسم حتى ينتهي نزولُ اللوح */
  const [offerNever, setOfferNever] = useState(false);

  useEffect(() => {
    if (!on || !calm || !country || !googleReviewAvailable()) return;
    const timer = setTimeout(() => {
      if (!takeLaunchAsk()) return;
      getRatePrompt(RATE_APP)
        .then((status) => {
          if (!status.due) return;
          setOfferNever(status.offer_never);
          setCard({ offerNever: status.offer_never });
          reportRateEvent('shown');
        })
        .catch(() => undefined);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [on, calm, country]);

  // **انقطعت اللحظةُ الهادئة** (طلبٌ أو رحلةٌ أو لوح) — تُغلق بلا عدّ
  useEffect(() => {
    if (!calm) setCard(null);
  }, [calm]);

  const later = () => {
    if (card === null) return;
    setCard(null);
    reportRateEvent('later');
  };

  return (
    <Sheet open={card !== null && calm} onClose={later} testID="rate-card">
      <View style={styles.body}>
        <View style={[styles.badge, { backgroundColor: ui.c.sunken }]}>
          <LineIcon name="star" size={30} color={ui.c.accentText} />
        </View>
        <Txt v="title" center testID="rate-card-title">
          {tr('تقييمك يهمّنا')}
        </Txt>
        <Txt v="body" center color={ui.c.muted} testID="rate-card-body">
          {tr('رأيك بـ TAXO بفرق معنا وبساعدنا نتحسّن. قيّمنا على Google Play من هون، بثواني وبدون ما تطلع من التطبيق.')}
        </Txt>
        <View style={styles.actions}>
          <Button
            testID="rate-now"
            label={tr('قيّم الآن')}
            onPress={() => {
              setCard(null);
              void rateNow('card');
            }}
          />
          <Button testID="rate-later" label={tr('لاحقاً')} kind="soft" onPress={later} />
          {offerNever ? (
            <Press
              testID="rate-never"
              label={tr('لا تُظهرها مجدداً')}
              onPress={() => {
                setCard(null);
                reportRateEvent('never');
              }}
              outerStyle={styles.never}
              style={styles.neverIn}
            >
              <Txt v="label" color={ui.c.muted}>
                {tr('لا تُظهرها مجدداً')}
              </Txt>
            </Press>
          ) : null}
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', gap: space.md, paddingHorizontal: space.page, paddingTop: space.md },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  actions: { alignSelf: 'stretch', gap: space.sm, marginTop: space.md },
  never: { alignSelf: 'center' },
  neverIn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.lg },
});
