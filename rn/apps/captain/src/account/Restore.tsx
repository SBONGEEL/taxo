// **«حسابك مجدول للحذف»** — شاشةُ الاستعادة في المهلة، بمنطق `screens/RestoreAccount.tsx` الحاليّة ونصوصها (`lib/deletion-text`):
// تُعرض مكانَ كلِّ شاشةٍ ما دام `deletion_due_at` قائماً، **إلا المحفظة** — المهلةُ وقتُ سحب رصيده. والاستعادةُ فعلٌ صريح.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getDeletionState, restoreAccount } from '@/api/endpoints';
import type { DeletionState } from '@/api/types';
import { DELETION_TEXT as T } from '@/lib/deletion-text';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { DISPLAY_LOCALE, currencyLabel, digits, formatAmount } from '@/lib/utils';

const DATE = new Intl.DateTimeFormat(DISPLAY_LOCALE, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' });
const money = (amount: string, currency: string) => `${formatAmount(amount, currency)} ${currencyLabel(currency)}`;

export function Restore({ dueAt, bottom, onWithdraw }: { dueAt: string; bottom: number; onWithdraw: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { refreshUser, signOut } = useSession();
  const [state, setState] = useState<DeletionState | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getDeletionState()
      .then(setState)
      .catch(() => undefined);
  }, []);

  const restore = async () => {
    setError(null);
    try {
      await restoreAccount();
      await refreshUser();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر التنفيذ'));
    }
  };

  const deferred = state?.deferred_reason;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.grow}
      contentContainerStyle={[styles.content, { direction: ui.direction, paddingTop: insets.top + space.section * 2, paddingBottom: bottom }]}
      testID="account-restore"
    >
      <View style={[styles.mark, { backgroundColor: ui.c.warningSoft }]}>
        <LineIcon name="calendar" size={36} color={ui.c.warning} />
      </View>
      <Txt center style={styles.title}>
        {T.restoreTitle}
      </Txt>
      <Txt center color={ui.c.muted} testID="account-restore-due">
        {T.restoreBody(digits(DATE.format(new Date(dueAt))))}
      </Txt>
      {state?.forfeit_amount ? (
        <Txt center color={ui.c.muted}>
          {T.confirmForfeit(money(state.forfeit_amount, state.currency))}
        </Txt>
      ) : null}
      {state && Number(state.driver_balance) > 0 ? (
        <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="account-restore-balance">
          <Txt>{T.restoreDriverBalance(money(state.driver_balance, state.currency))}</Txt>
          <Button testID="account-restore-withdraw" label={T.withdrawButton} kind="ink" size="md" onPress={onWithdraw} />
        </View>
      ) : null}
      {deferred ? (
        <View style={[styles.card, { backgroundColor: ui.c.warningSoft, borderColor: 'transparent' }]}>
          <Txt style={styles.strong}>{T.deferredTitle}</Txt>
          <Txt>{T.deferred[deferred] ?? deferred}</Txt>
        </View>
      ) : null}
      {error ? (
        <Txt center color={ui.c.danger} testID="account-restore-error">
          {error}
        </Txt>
      ) : null}
      <Button testID="account-restore-go" label={T.restoreButton} kind="primary" size="lg" onPress={restore} />
      <Button testID="account-restore-out" label={T.signOutButton} kind="ghost" size="md" onPress={signOut} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: space.page, gap: space.xl },
  mark: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 34 },
  strong: { fontFamily: fonts.bold },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xl, gap: space.md },
});
