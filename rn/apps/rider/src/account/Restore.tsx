// **«حسابك مجدول للحذف»** — شاشةُ الاستعادة في المهلة، بمنطق `screens/RestoreAccount.tsx` الحاليّة ونصوصها (`lib/deletion-text`):
// تُعرض مكانَ كلِّ شاشةٍ ما دام `deletion_due_at` قائماً. **والاستعادةُ فعلٌ صريحٌ لا أثرٌ جانبيٌّ للدخول**؛ وتقول سببَ التأجيل إن
// حلّ الموعدُ ولم يقع.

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
import { formatDateTime, formatMoney } from '@/lib/utils';

export function Restore({ dueAt }: { dueAt: string }) {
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
      contentContainerStyle={[styles.content, { direction: ui.direction, paddingTop: insets.top + space.section * 2, paddingBottom: Math.max(insets.bottom, space.xxl) }]}
      testID="account-restore"
    >
      <View style={[styles.mark, { backgroundColor: ui.c.warningSoft }]}>
        <LineIcon name="calendar" size={36} color={ui.c.warning} />
      </View>
      <Txt center style={styles.title}>
        {T.restoreTitle}
      </Txt>
      <Txt center color={ui.c.muted} testID="account-restore-due">
        {T.restoreBody(formatDateTime(dueAt))}
      </Txt>
      {state?.forfeit_amount ? (
        <Txt center color={ui.c.muted}>
          {T.confirmForfeit(formatMoney(state.forfeit_amount, state.currency))}
        </Txt>
      ) : null}
      {deferred ? (
        <View style={[styles.card, { backgroundColor: ui.c.warningSoft }]}>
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
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: space.page, gap: space.xl },
  mark: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 34 },
  strong: { fontFamily: fonts.bold },
  card: { borderRadius: radius.card, padding: space.xl, gap: space.md },
});
