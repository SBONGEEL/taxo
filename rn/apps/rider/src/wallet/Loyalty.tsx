// **«نقاطي»** (`/loyalty`) بمنطق `screens/t2/LoyaltyT2.tsx` ونصوصِها حرفاً — رصيدُ النقاط ومستواه وما يبلغ به التالي، وأقربُ انتهاء،
// **واستبدالُها رصيداً في المحفظة**. **لا حسابَ هنا**: قيمةُ الاستبدال والأرقامُ كما وصلت من الخادم.
//
// **والاستبدالُ مالٌ** — ضغطتان نداءٌ واحد (`sending`)، والجوابُ هو الحالُ الجديدة كما كتبها الخادم. والعودةُ تعيد قراءةَ المحفظة.

import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, OrangeHeader, Skeleton, StateView, Txt, useUi } from '@taxo/ui';

import { getMyLoyalty, redeemLoyalty, type MyLoyalty } from '@/api/endpoints';
import { POINTS, countOf } from '@/lib/arabic-count';
import { tr } from '@/lib/i18n';
import { DISPLAY_LOCALE, digits, formatMoney } from '@/lib/utils';

const TIER: Record<MyLoyalty['tier'], string> = { bronze: 'برونزيّ', silver: 'فضّيّ', gold: 'ذهبيّ' };

export function Loyalty({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [data, setData] = useState<MyLoyalty | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    let live = true;
    getMyLoyalty()
      .then((next) => {
        if (live) setData(next);
      })
      .catch((cause: Error) => {
        if (live) setError(cause.message);
      });
    return () => {
      live = false;
    };
  }, []);

  const blocks = data && data.redeem_points ? Math.floor(data.points / data.redeem_points) : 0;
  const redeem = async () => {
    if (sending.current || blocks < 1) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      setData(await redeemLoyalty(blocks));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-loyalty">
      <OrangeHeader testID="loyalty-header">
        <View style={styles.head}>
          <IconButton testID="loyalty-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="loyalty-title">
            {tr('نقاطي')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <Txt v="label" color={ui.c.danger} accessibilityRole="alert" testID="loyalty-error">
            {error}
          </Txt>
        ) : null}

        {data === null && error === null ? <Skeleton height={140} round={radius.card} /> : null}

        {data && data.enabled ? (
          <>
            <View style={card} testID="loyalty-standing">
              <Txt v="label" color={ui.c.muted} testID="loyalty-tier">
                {`${tr('المستوى')}: ${tr(TIER[data.tier])}`}
              </Txt>
              <Txt v="display" color={ui.c.text} style={styles.num} testID="loyalty-points">
                {digits(String(data.points))}
              </Txt>
              <Txt v="caption" color={ui.c.muted} testID="loyalty-next">
                {`${
                  data.next_tier && data.to_next !== null
                    ? tr('ينقصك {0} هذه السنة لتصير {1}', { 0: countOf(data.to_next, POINTS), 1: tr(TIER[data.next_tier]) })
                    : tr('أعلى مستوى')
                }${data.bonus_percent ? ` · ${tr('تكسب {0}٪ زيادة', { 0: digits(String(data.bonus_percent)) })}` : ''}`}
              </Txt>
              {data.expiring_at && data.expiring_points ? (
                <Txt v="caption" color={ui.c.muted} testID="loyalty-expiring">
                  {tr('صلاحيّةُ {0} تنتهي في {1}', {
                    0: countOf(data.expiring_points, POINTS, true),
                    1: new Date(data.expiring_at).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' }),
                  })}
                </Txt>
              ) : null}
            </View>

            {data.redeem_points && data.redeem_value ? (
              <View style={card} testID="loyalty-redeem">
                <Txt v="caption" color={ui.c.muted} testID="loyalty-rate">
                  {`${tr('كلُّ {0} = ', { 0: countOf(data.redeem_points, POINTS, true) })}${formatMoney(data.redeem_value, data.currency)} ${tr('في محفظتك، تدفع به رحلاتك')}`}
                </Txt>
                <Button
                  testID="loyalty-redeem-go"
                  label={`${busy ? '…' : tr('استبدل')} ${formatMoney(data.redeemable_value, data.currency)}`}
                  kind="primary"
                  size="lg"
                  busy={busy}
                  disabled={busy || blocks < 1}
                  onPress={() => void redeem()}
                />
              </View>
            ) : null}
          </>
        ) : data ? (
          <StateView testID="loyalty-off" kind="empty" title={tr('نقاط الولاء غير متاحة في بلدك حالياً.')} action={{ label: tr('رجوع'), onPress: onBack }} />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  num: { fontFamily: fonts.num },
});
