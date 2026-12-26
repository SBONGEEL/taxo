// **حذفُ الحساب** (`/account/delete`) بمنطق `screens/DeleteAccount.tsx` حرفاً — **طلبٌ ثمّ مهلةُ 30 يوماً ثمّ حذفٌ حقيقيّ**:
// الخطواتُ الثلاث (البيان ⇐ الرصيدُ إن وُجد ⇐ التأكيد) وشروطُ تعطيلها، والموانعُ قائمةٌ لا أوّلُ سبب، والإقرارُ بالمبلغ كتابةً (والخادمُ
// يقارنه تحت القفل)، ثمّ النداءُ فالخروج. **والنصوصُ كلُّها من `lib/deletion-text.ts`** (نسخةٌ حرفيّة)، والفعلُ أحمرُ لأنه يمضي إلى حذف.
//
// **ما لم يُبنَ بعدُ ويُقال**: «تحويل الرصيد» يفتح شاشةَ التحويل — وهي لم تُبنَ بعد، فزرُّه يقول ذلك.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, type LineName, OrangeHeader, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getDeletionState, requestDeletion } from '@/api/endpoints';
import type { DeletionState } from '@/api/types';
import { DELETION_TEXT as T, GRACE_DAYS, normalizeAmount } from '@/lib/deletion-text';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { formatDateTime, formatMoney } from '@/lib/utils';

type Step = 'intro' | 'balance' | 'confirm';

export interface DeleteAccountProps {
  onBack: () => void;
  /** «حوّل رصيدك» — صفحةُ التحويل نفسُها */
  onTransfer: () => void;
}

export function DeleteAccount({ onBack, onTransfer }: DeleteAccountProps) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { signOut } = useSession();
  const [state, setState] = useState<DeletionState | null>(null);
  const [step, setStep] = useState<Step>('intro');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    getDeletionState()
      .then(setState)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر التحميل')));
  }, []);

  useEffect(load, [load]);

  const back = () => (step === 'intro' ? onBack() : setStep('intro'));
  const title = step === 'balance' ? T.balanceTitle : step === 'confirm' ? T.confirmTitle : T.title;

  const hasBalance = state ? Number(state.rider_balance) > 0 : false;
  const balanceText = state ? formatMoney(state.rider_balance, state.currency) : '';
  const acknowledged = state ? normalizeAmount(typed) === state.rider_balance : false;
  const mismatch = Boolean(typed) && !acknowledged;
  const dueDate = formatDateTime(new Date(Date.now() + GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString());
  const blockers = state?.blockers ?? [];

  async function confirm() {
    // ضغطةٌ ثانيةٌ والأولى لم تنتهِ لا تُنفَّذ
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await requestDeletion(hasBalance ? (normalizeAmount(typed) ?? undefined) : undefined);
      // الخادمُ ألغى الجلسات كلَّها — والعودةُ بالدخول إلى شاشة الاستعادة
      await signOut();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر التنفيذ'));
      load();
      setBusy(false);
    }
  }

  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-delete">
      <OrangeHeader testID="delete-header">
        <View style={styles.head}>
          <IconButton testID="delete-back" icon="back" label={tr('رجوع')} onPress={back} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="delete-title">
            {title}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!state && !error ? (
          <View style={styles.stack} testID="delete-loading">
            <Skeleton height={96} round={radius.card} />
            <Skeleton height={160} round={radius.card} />
          </View>
        ) : null}

        {/* **الموانعُ قائمةٌ لا أوّلُ سبب** — من أزال مانعاً ثمّ صُدم بثانٍ يقرأ الرفضَ مماطلة */}
        {blockers.length > 0 ? (
          <View style={[styles.callout, { backgroundColor: ui.c.warningSoft }]} accessibilityRole="alert" testID="delete-blocked">
            <LineIcon name="alert" size={20} color={ui.c.warning} />
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {T.blockedTitle}
              </Txt>
              <Bullets items={blockers.map((code) => T.blockers[code] ?? code)} />
            </View>
          </View>
        ) : null}

        {state && step === 'intro' ? (
          <>
            <View style={card} testID="delete-intro">
              <Txt v="label" color={ui.c.text}>
                {T.intro}
              </Txt>
            </View>
            <Block testID="delete-erased" icon="trash" tone="danger" title={T.erasedTitle} items={T.erased(state.is_driver)} />
            <Block testID="delete-kept" icon="note" tone="plain" title={T.keptTitle} items={T.kept} />
            <Block testID="delete-grace" icon="history" tone="warn" title={T.graceTitle} items={T.grace(state.is_driver)} />
          </>
        ) : null}

        {state && step === 'balance' ? (
          <>
            <Txt v="label" color={ui.c.text} testID="delete-balance-intro">
              {T.balanceIntro(balanceText)}
            </Txt>
            {state.transfer_enabled ? (
              <View style={card} testID="delete-transfer">
                <BlockHead icon="swap" tone="plain" title={T.transferTitle} />
                <Txt v="label" color={ui.c.muted}>
                  {T.transferBody}
                </Txt>
                <Button testID="delete-transfer-go" label={T.transferButton} kind="soft" size="md" onPress={onTransfer} />
              </View>
            ) : null}
            <View style={card} testID="delete-forfeit">
              <BlockHead icon="alert" tone="danger" title={T.forfeitTitle} />
              {/* سببُ الخطأ تحت حقله — والتلميحُ مكانَه حين لا خطأ */}
              <Field
                testID="delete-forfeit-field"
                label={T.forfeitLabel(balanceText)}
                value={typed}
                onChangeText={setTyped}
                keyboardType="decimal-pad"
                placeholder={state.rider_balance}
                error={mismatch ? T.forfeitMismatch : undefined}
                hint={T.forfeitHint}
              />
            </View>
          </>
        ) : null}

        {state && step === 'confirm' ? (
          <View style={[card, styles.center]} testID="delete-confirm">
            <View style={[styles.medal, { backgroundColor: ui.c.dangerSoft }]}>
              <LineIcon name="calendar" size={26} color={ui.c.danger} />
            </View>
            <Txt v="label" color={ui.c.text} center style={styles.strong}>
              {T.confirmBody(dueDate)}
            </Txt>
            {hasBalance ? (
              <Txt v="label" color={ui.c.text} center>
                {T.confirmForfeit(balanceText)}
              </Txt>
            ) : null}
            <Txt v="label" color={ui.c.muted} center>
              {T.confirmSignOut}
            </Txt>
          </View>
        ) : null}

        {error ? (
          <View style={[styles.callout, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="delete-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}
      </ScrollView>

      {state ? (
        <View style={[styles.foot, { backgroundColor: ui.c.surface, borderTopColor: ui.c.line, paddingBottom: Math.max(insets.bottom, space.xl) }]} testID="delete-foot">
          {step === 'intro' ? (
            <Button testID="delete-next" label={T.next} kind="danger" disabled={blockers.length > 0} onPress={() => setStep(hasBalance ? 'balance' : 'confirm')} />
          ) : null}
          {step === 'balance' ? <Button testID="delete-next" label={T.next} kind="danger" disabled={!acknowledged} onPress={() => setStep('confirm')} /> : null}
          {step === 'confirm' ? (
            <>
              <Button testID="delete-confirm-go" label={T.confirmButton} kind="danger" busy={busy} disabled={busy} onPress={() => void confirm()} />
              <Button testID="delete-cancel" label={T.cancelButton} kind="ghost" disabled={busy} onPress={onBack} />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

type Tone = 'danger' | 'warn' | 'plain';

function BlockHead({ icon, tone, title }: { icon: LineName; tone: Tone; title: string }) {
  const ui = useUi();
  const tint = tone === 'danger' ? ui.c.dangerSoft : tone === 'warn' ? ui.c.warningSoft : ui.c.sunken;
  const ink = tone === 'danger' ? ui.c.danger : tone === 'warn' ? ui.c.warning : ui.c.text;
  return (
    <View style={styles.blockHead}>
      <View style={[styles.tile, { backgroundColor: tint }]}>
        <LineIcon name={icon} size={16} color={ink} />
      </View>
      <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
        {title}
      </Txt>
    </View>
  );
}

function Bullets({ items }: { items: readonly string[] }) {
  const ui = useUi();
  return (
    <View style={styles.bullets}>
      {items.map((item) => (
        <View key={item} style={styles.bullet}>
          <View style={[styles.dot, { backgroundColor: ui.c.muted }]} />
          <Txt v="label" color={ui.c.muted} style={styles.grow}>
            {item}
          </Txt>
        </View>
      ))}
    </View>
  );
}

function Block({ testID, icon, tone, title, items }: { testID: string; icon: LineName; tone: Tone; title: string; items: readonly string[] }) {
  const ui = useUi();
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={testID}>
      <BlockHead icon={icon} tone={tone} title={title} />
      <Bullets items={items} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  stack: { gap: space.xl },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  center: { alignItems: 'center' },
  callout: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  strong: { fontFamily: fonts.bold },
  medal: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tile: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  bullets: { gap: space.md },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 9 },
  foot: { borderTopWidth: 1, paddingHorizontal: space.page, paddingTop: space.xl, gap: space.md },
});
