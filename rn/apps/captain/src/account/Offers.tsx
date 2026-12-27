// **«المهامُّ والمكافآت»** (`/account/offers`) بمنطق `screens/t2/OffersT2.tsx` ونصوصِها حرفاً: رصيدُ الأيّام المجّانيّة، وبطاقةٌ لكلِّ عرضٍ فعّالٍ أو
// مجدولٍ بتقدّمه وما ناله منه، وموافقةُ الظهور في «لك اليوم» على عرض «كابتن الأسبوع».
//
// **الأرقامُ من الخادم** (`GET /drivers/me/offers`) — ولا وعدَ بما لم يُشعله المالك: العرضُ المطفأُ لا يصل.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { IconButton, InkSurface, LineIcon, OrangeHeader, Skeleton, Toggle, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getMyCaptainOffers, setSpotlightConsent } from '@/api/endpoints';
import type { CaptainOffers } from '@/api/types';
import { DAYS, countOf } from '@/lib/arabic-count';
import { tr } from '@/lib/i18n';
import { digits } from '@/lib/utils';

export function Offers({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [data, setData] = useState<CaptainOffers | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMyCaptainOffers()
      .then(setData)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة العروض')));
  }, []);

  const consent = (next: boolean) => {
    setSpotlightConsent(next)
      .then(() => setData((d) => (d ? { ...d, spotlight_consent: next } : d)))
      .catch(() => setError(tr('تعذّر الحفظ')));
  };

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-offers">
      <OrangeHeader testID="offers-header">
        <View style={styles.head}>
          <IconButton testID="offers-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="offers-title">
            {tr('المهامُّ والمكافآت')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="offers-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        {data === null ? (
          error ? null : (
            <View style={styles.stack} testID="offers-loading">
              <Skeleton height={132} round={radius.card} />
              <Skeleton height={120} round={radius.card} />
            </View>
          )
        ) : (
          <>
            <View style={[styles.days, { borderColor: ui.c.inkBorder }]} testID="offers-days">
              <InkSurface id="taxo-offers-days" />
              <View style={styles.grow}>
                <Txt v="caption" color={ui.c.onInk}>
                  {tr('رصيدُ أيّامك المجّانيّة')}
                </Txt>
                <Txt v="title" color={ui.c.onInk} testID="offers-days-value">
                  {data.pending_days > 0 ? countOf(data.pending_days, DAYS, true) : tr('لا أيّامَ بعد')}
                </Txt>
                <Txt v="caption" color={ui.c.onInk}>
                  {tr('تُضاف إلى اشتراكك بعد {0}', { 0: digits('31/1/2027') })}
                </Txt>
              </View>
              <View style={[styles.medal, { backgroundColor: ui.c.accent }]}>
                <LineIcon name="offers" size={22} color={ui.c.headerInk} />
              </View>
            </View>

            {data.offers.length === 0 ? (
              <Txt v="label" color={ui.c.muted} testID="offers-none">
                {tr('لا عروضَ الآن.')}
              </Txt>
            ) : null}

            {data.offers.map((offer) => {
              const target = offer.progress?.target ?? null;
              const done = offer.progress?.done ?? null;
              const ratio = target && done !== null ? Math.min(1, done / Math.max(1, target)) : null;
              return (
                <View key={offer.key} style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`offers-${offer.key}`}>
                  <View style={styles.top}>
                    <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
                      <LineIcon name={offer.key === 'captain_of_week' ? 'star' : 'level'} size={18} color={ui.c.text} />
                    </View>
                    <View style={styles.grow}>
                      <View style={styles.line}>
                        <Txt v="label" color={ui.c.text} style={[styles.shrink, styles.strong]}>
                          {offer.title}
                        </Txt>
                        {offer.status !== 'active' ? (
                          <View style={[styles.chip, { backgroundColor: ui.c.sunken }]}>
                            <Txt v="caption" color={ui.c.muted} style={styles.strong}>
                              {offer.status_label}
                            </Txt>
                          </View>
                        ) : null}
                      </View>
                      {offer.rules ? (
                        <Txt v="caption" color={ui.c.muted}>
                          {offer.rules}
                        </Txt>
                      ) : null}
                    </View>
                  </View>
                  {ratio !== null ? (
                    <View style={styles.line} testID={`offers-${offer.key}-progress`}>
                      <View style={[styles.track, { backgroundColor: ui.c.sunken }]}>
                        <View style={[styles.fill, { backgroundColor: ui.c.accent, width: `${Math.round(ratio * 100)}%` }]} />
                      </View>
                      <Txt v="caption" color={ui.c.text} style={styles.num}>
                        {`${digits(String(done))}/${digits(String(target))}`}
                      </Txt>
                    </View>
                  ) : null}
                  {offer.earned.days > 0 ? (
                    <Txt v="caption" color={ui.c.success} style={styles.strong} testID={`offers-${offer.key}-earned`}>
                      {tr('نلتَ من هذا العرض: {0}', { 0: countOf(offer.earned.days, DAYS, true) })}
                    </Txt>
                  ) : null}
                  {offer.key === 'captain_of_week' ? (
                    <View style={[styles.consent, { borderTopColor: ui.c.line }]}>
                      <Txt v="label" color={ui.c.text} style={styles.grow}>
                        {tr('أوافق أن أُعرض في «لك اليوم» إن اختِرت')}
                      </Txt>
                      <Toggle testID="offers-consent" label={tr('أوافق على الظهور في لك اليوم')} value={data.spotlight_consent} onChange={() => consent(!data.spotlight_consent)} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  stack: { gap: space.xxl },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  days: { flexDirection: 'row', alignItems: 'center', gap: space.xxl, borderRadius: radius.card, borderWidth: 1, padding: space.xxl, overflow: 'hidden' },
  medal: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  chip: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  consent: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderTopWidth: 1, paddingTop: space.lg },
});
