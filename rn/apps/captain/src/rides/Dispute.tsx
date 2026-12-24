// **فتح نزاع** — `/rides/:rideId/dispute` في جرد الكابتن. اللوحةُ ج لا ترسمها؛ فبُنيت بلغتها فوق منطق الشاشة الحاليّة نفسِه
// (`screens/Dispute.tsx`) ونصوصِه حرفاً: دفعةُ كليك المعلَّقة على الرحلة، سببٌ من ثلاثة، ملاحظةٌ اختياريّة، ثمّ `POST /payments/{id}/dispute`
// بالسبب (والملاحظةُ بعده، مقصوصاً إلى 255) — والإدارةُ تفصل: مدفوعةٌ أو غيرُ مدفوعة. **النزاعُ على دفعات كليك وحدَها.**

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { disputePayment, getRide, getRidePayments } from '@/api/endpoints';
import type { Payment, Ride } from '@/api/types';
import { refreshAfterConfirm } from '@/lib/attention';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { digits, formatAmount } from '@/lib/utils';
import { startOfToday, whenParts } from '@/screens/t2/when';

const CLIQ_DISPUTE_REASONS = [tr('لم تصلني الحوالة إطلاقاً'), tr('وصلتني حوالة أقل من الأجرة'), tr('المرجع الذي أدخله الراكب لا يطابق أي حوالة وصلتني')];

interface Props {
  rideId: string;
  onBack: () => void;
  /** فُتح النزاع — إلى تفاصيل الرحلة (تحلّ محلَّ هذه الصفحة كما في الأصل) */
  onSent: () => void;
}

export function Dispute({ rideId, onBack, onSent }: Props) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [ride, setRide] = useState<Ride | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [one, paid] = await Promise.all([getRide(rideId), getRidePayments(rideId)]);
    setRide(one);
    setPayment(paid.payments.find((row) => row.method === 'cliq' && row.status === 'pending') ?? null);
  }, [rideId]);

  useEffect(() => {
    load().catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الدفعة')));
  }, [load]);

  async function submit() {
    if (!payment || !reason) return;
    setBusy(true);
    setError(null);
    try {
      const text = note.trim() ? `${reason} — ${note.trim()}` : reason;
      await disputePayment(payment.id, text.slice(0, 255));
      refreshAfterConfirm();
      onSent();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح النزاع'));
    } finally {
      setBusy(false);
    }
  }

  const head = (
    <OrangeHeader testID="dispute-header">
      <View style={styles.head}>
        <IconButton testID="dispute-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
        <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="dispute-title">
          {tr('فتح نزاع')}
        </Txt>
      </View>
    </OrangeHeader>
  );

  const errorNote = (message: string | null, testID: string) =>
    message ? (
      <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID={testID}>
        <LineIcon name="alert" size={18} color={ui.c.danger} />
        <Txt v="label" color={ui.c.text} style={styles.grow}>
          {message}
        </Txt>
      </View>
    ) : null;

  if (!ride) {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-dispute">
        {head}
        <View style={styles.content}>
          {error ? (
            errorNote(error, 'dispute-load-error')
          ) : (
            <View style={styles.stack} testID="dispute-loading">
              <Skeleton height={96} round={radius.card} />
              <Skeleton height={180} round={radius.card} />
            </View>
          )}
        </View>
      </View>
    );
  }

  const currency = CURRENCY_LABEL[ride.currency];
  const when = whenParts(ride.created_at, startOfToday());

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-dispute">
      {head}
      <ScrollView
        style={styles.grow}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Txt v="body" color={ui.c.muted} testID="dispute-lede">
          {tr('افتح نزاعاً إن لم تصلك حوالة الرحلة. تفصله الإدارة: مدفوعة أو غير مدفوعة.')}
        </Txt>

        <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="dispute-card">
          <View style={styles.row}>
            <Txt v="label" color={ui.c.muted} style={styles.grow}>
              {`${digits(when.day)} · ${digits(when.time)}`}
            </Txt>
            <Txt color={ui.c.text} style={styles.amount} testID="dispute-amount">
              {formatAmount(payment?.amount ?? ride.final_fare ?? ride.current_fare, payment?.currency)}
            </Txt>
            <Txt v="label" color={ui.c.muted}>
              {currency}
            </Txt>
          </View>
          {payment?.cliq_reference ? (
            <View style={styles.row}>
              <Txt v="label" color={ui.c.muted} style={styles.grow}>
                {tr('مرجع TAXO')}
              </Txt>
              <Txt color={ui.c.text} style={styles.ref}>
                {payment.cliq_reference}
              </Txt>
            </View>
          ) : null}
          {payment?.cliq_transfer_reference ? (
            <View style={styles.row}>
              <Txt v="label" color={ui.c.muted} style={styles.grow}>
                {tr('المرجع الذي أدخله الراكب')}
              </Txt>
              <Txt color={ui.c.text} style={styles.ref}>
                {payment.cliq_transfer_reference}
              </Txt>
            </View>
          ) : null}
        </View>

        {payment === null ? (
          errorNote(tr('لا دفعة كليك بانتظار تأكيدك على هذه الرحلة. النزاع متاح على دفعات كليك وحدها.'), 'dispute-none')
        ) : (
          <>
            <View style={styles.stack} accessibilityRole="radiogroup" accessibilityLabel={tr('سبب النزاع')}>
              {CLIQ_DISPUTE_REASONS.map((option, index) => {
                const on = reason === option;
                return (
                  <Press
                    key={option}
                    testID={`dispute-reason-${index}`}
                    label={option}
                    role="button"
                    selected={on}
                    onPress={() => setReason(option)}
                    style={[styles.reason, { backgroundColor: ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
                  >
                    <View style={[styles.radio, { borderColor: on ? ui.c.accent : ui.c.muted }]}>{on ? <View style={[styles.radioDot, { backgroundColor: ui.c.accent }]} /> : null}</View>
                    <Txt v="label" color={ui.c.text} style={[styles.grow, on ? styles.strong : null]}>
                      {option}
                    </Txt>
                  </Press>
                );
              })}
            </View>

            <Field testID="dispute-note" label={tr('ملاحظة')} placeholder={tr('أضف تفصيلاً يساعد الإدارة…')} value={note} onChangeText={setNote} maxLength={200} />

            {errorNote(error, 'dispute-error')}

            <Button testID="dispute-send" label={tr('إرسال النزاع')} kind="primary" busy={busy} disabled={reason === null || busy} onPress={() => void submit()} />

            <Txt v="caption" color={ui.c.muted} center testID="dispute-fine">
              {tr('المسار الفعلي مسجَّلٌ مع الرحلة، وتراه الإدارة حين تفصل في النزاع.')}
            </Txt>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.lg },
  stack: { gap: space.md },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  amount: { fontFamily: fonts.num, fontSize: 20, lineHeight: 27 },
  ref: { fontFamily: fonts.num, fontSize: 13, lineHeight: 19 },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  reason: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, borderWidth: 1.5, paddingVertical: space.lg, paddingHorizontal: space.lg },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  strong: { fontFamily: fonts.bold },
});
