// **ورقةُ الترحيب** — عند أوّل فتحٍ بعد الاعتماد، مرّةً واحدةً لكلِّ جهاز. أصلُها `driver-app/src/components/WelcomeSheet.tsx`،
// ونصوصُها من `lib/welcome.ts` المنقول كما هو (بيتٌ واحدٌ للنصوص).
//
// **لا تُغلق بلمس الستار** (بخلاف كلِّ لوحٍ آخر): تُعرض مرّةً في عمر الحساب على هذا الجهاز، فلمسةٌ عارضةٌ خارجها تحذفها إلى الأبد.
// **الزرُّ يقود إلى «الاشتراك»** (بلا اشتراكٍ لا تصل طلبات)، **وزرُّ الرجوع يُغلقها ولا يقود** — وكلاهما يَسِمها مقروءة.
// **وتُوسَم عند الإغلاق لا عند العرض**: من فتح التطبيقَ فأُغلق قبل أن يقرأ يراها مرّةً أخرى.
//
// **سطرُ العرض يُقرأ ولا يُكتب**: من `GET /subscriptions/me` — الخادمُ يحسبه لهذا الكابتن، ومن لا ينطبق عليه شيءٌ يرى ورقةً بلا سطر عرض.
// والمبالغُ نصوصٌ كما جاءت من الخادم، لا حسابَ هنا.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { radius, space } from '@taxo/core';
import { Button, LineIcon, Sheet, Txt, useTourWaiting, useUi } from '@taxo/ui';

import { getMySubscription } from '@/api/endpoints';
import { useCountryConfig } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { formatAmount } from '@/lib/utils';
import { WELCOME_CTA, WELCOME_LEAD, WELCOME_SEEN_KEY, WELCOME_TITLE, type WelcomeOffer, pickWelcomeOffer, welcomePoints } from '@/lib/welcome';

function markSeen(): void {
  try {
    localStorage.setItem(WELCOME_SEEN_KEY, '1');
  } catch {
    // تعذّر الحفظ — تُعرض مرّةً أخرى، وهو أهونُ من ألّا تُعرض أبداً
  }
}

/** `hold`: طلبٌ معروضٌ أو رحلةٌ جارية ⇐ تنتظر — من دخل على هاتفٍ جديدٍ واستقبل فوراً لا تُغطّى رحلتُه بورقة ترحيب (قِيس على الحاليّ، هواوي ٢٧/١٢) */
export function WelcomeSheet({ hold, onSubscribe }: { hold: boolean; onSubscribe: () => void }) {
  const ui = useUi();
  // الجولةُ أوّلاً ثمّ هذه — لا نافذتان معاً
  const touring = useTourWaiting();
  const [open, setOpen] = useState(false);
  const [offer, setOffer] = useState<WelcomeOffer | null>(null);
  const { profile } = useDriver();
  const cliqEnabled = useCountryConfig(profile?.user?.country_code)?.features.cliq_enabled === true;

  useEffect(() => {
    try {
      if (!localStorage.getItem(WELCOME_SEEN_KEY)) setOpen(true);
    } catch {
      // لا تخزينَ متاح — لا ورقةَ، ولا عطب
    }
  }, []);

  // الفشلُ صامت: ورقةُ ترحيبٍ لا تُكسر لأن نداءً تعثّر — ولا عرضَ يُعرض وهو الافتراضُ الآمن
  useEffect(() => {
    if (!open) return;
    let alive = true;
    getMySubscription()
      .then((data) => {
        if (alive) setOffer(pickWelcomeOffer(data.plans));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    markSeen();
  };

  return (
    <Sheet open={open && !hold && !touring} onClose={close} veilCloses={false} scroll={false} testID="welcome-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Txt v="title" testID="welcome-title">
          {WELCOME_TITLE}
        </Txt>
        <Txt v="body" color={ui.c.muted}>
          {WELCOME_LEAD}
        </Txt>

        {/* أوّلُ ما تقرؤه العين — ويختفي وحدَه حين لا عرضَ ينطبق على هذا الكابتن */}
        {offer ? (
          <View style={[styles.offer, { backgroundColor: ui.c.successSoft }]} testID="welcome-offer">
            <Txt v="bodyStrong" color={ui.c.text}>
              {offer.free
                ? tr('{0} مجاناً', { 0: offer.planName })
                : tr('{0} بـ{1} {2}', { 0: offer.planName, 1: formatAmount(offer.priceAfter, offer.currency), 2: CURRENCY_LABEL[offer.currency] })}
            </Txt>
            <Txt v="caption" color={ui.c.muted}>
              {offer.name}
              {offer.free ? null : (
                <>
                  {' — '}
                  <Txt v="caption" color={ui.c.muted} style={styles.struck}>
                    {formatAmount(offer.price, offer.currency)} {CURRENCY_LABEL[offer.currency]}
                  </Txt>
                </>
              )}
            </Txt>
          </View>
        ) : null}

        <View style={styles.points}>
          {welcomePoints(cliqEnabled).map((point, index) => (
            <View key={point.title} style={styles.point} testID={`welcome-point-${index}`}>
              <View style={[styles.tick, { backgroundColor: ui.c.successSoft }]}>
                <LineIcon name="check" size={16} color={ui.c.success} />
              </View>
              <View style={styles.pointText}>
                <Txt v="bodyStrong">{point.title}</Txt>
                <Txt v="caption" color={ui.c.muted}>
                  {point.body}
                </Txt>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={styles.foot}>
        <Button
          testID="welcome-go"
          label={WELCOME_CTA}
          onPress={() => {
            close();
            onSubscribe();
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  body: { gap: space.md, paddingHorizontal: space.page, paddingTop: space.md, paddingBottom: space.md },
  offer: { borderRadius: radius.card, padding: space.lg, gap: 2 },
  struck: { textDecorationLine: 'line-through' },
  points: { gap: space.lg, marginTop: space.sm },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  tick: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  pointText: { flex: 1, gap: 2 },
  foot: { paddingHorizontal: space.page, paddingTop: space.md },
});
