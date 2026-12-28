// **«حالُ الدفع بالبطاقة»** للاشتراك — بمنطق `screens/CardReturn.tsx` ونصوصِها حرفاً.
//
// صفحةُ المزوّد تُفتح في متصفّح الهاتف، والعودةُ منها ليست تأكيداً: يُسأل الخادمُ عن الطلب عند كلِّ عودةٍ إلى التطبيق وبالضغط.
// **ولا تخمينَ على غير محسوم** — يبقى معلّقاً بلا نجاحٍ يُفرح ولا فشلٍ يُقلق.

import { useCallback, useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, LineIcon, type LineName, OrangeHeader, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getCardOrder } from '@/api/endpoints';
import type { CardOrder } from '@/api/types';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { formatAmount } from '@/lib/utils';

const SETTLED: Partial<Record<CardOrder['status'], { icon: LineName; tone: 'ok' | 'danger' | 'plain'; title: string; body: string }>> = {
  paid: { icon: 'check', tone: 'ok', title: tr('تم الدفع'), body: tr('فُعّل اشتراكك — تجد تفاصيله في شاشة الاشتراك.') },
  failed: { icon: 'close', tone: 'danger', title: tr('لم يتم الدفع'), body: tr('لم يُخصم من بطاقتك شيء. جرّب مرة أخرى أو ادفع من محفظتك.') },
  cancelled: { icon: 'close', tone: 'plain', title: tr('أُلغيت العملية'), body: tr('لم يُخصم من بطاقتك شيء.') },
  refunded: { icon: 'swap', tone: 'plain', title: tr('استُرجع المبلغ'), body: tr('أعادت الإدارة المبلغ إلى بطاقتك.') },
};

export function CardOrderPage({ opened, onBack }: { opened: CardOrder; onBack: () => void }) {
  const ui = useUi();
  const [order, setOrder] = useState(opened);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setOrder(await getCardOrder(opened.cart_id));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الاستعلام عن حال الدفع'));
    } finally {
      setBusy(false);
    }
  }, [opened.cart_id]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void check();
    });
    return () => sub.remove();
  }, [check]);

  const settled = SETTLED[order.status];
  const ink = !settled ? ui.c.warning : settled.tone === 'ok' ? ui.c.success : settled.tone === 'danger' ? ui.c.danger : ui.c.muted;
  const soft = !settled ? ui.c.warningSoft : settled.tone === 'ok' ? ui.c.successSoft : settled.tone === 'danger' ? ui.c.dangerSoft : ui.c.sunken;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-card-order">
      <OrangeHeader testID="card-order-header">
        <View style={styles.head}>
          <IconButton testID="card-order-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow}>
            {tr('الدفع ببطاقة')}
          </Txt>
        </View>
      </OrangeHeader>
      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.badge, { backgroundColor: soft }]}>
          <LineIcon name={settled?.icon ?? 'history'} size={34} color={ink} />
        </View>
        <Txt v="heading" color={ui.c.text} center testID="card-order-title">
          {settled?.title ?? tr('لم يُحسم بعد')}
        </Txt>
        <Txt v="body" color={ui.c.muted} center>
          {settled?.body ?? tr('لم يصل جواب المزود بعد. لا تدفع مرة أخرى — أعد الاستعلام بعد لحظات.')}
        </Txt>
        <Txt v="title" color={ui.c.text} center style={styles.num}>
          {`${formatAmount(order.amount, order.currency)} ${CURRENCY_LABEL[order.currency]}`}
        </Txt>
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="card-order-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}
        {settled ? (
          <Button testID="card-order-done" kind="primary" size="lg" label={tr('إلى الاشتراك')} onPress={onBack} />
        ) : (
          <Button testID="card-order-ask" kind="primary" size="lg" label={tr('أعد الاستعلام')} busy={busy} disabled={busy} onPress={() => void check()} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingTop: space.section, paddingBottom: space.section },
  badge: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  num: { fontFamily: fonts.num },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, padding: space.lg },
});
