// **«طلبات الدفع»** في محفظة الكابتن — بمنطق `screens/t2/WalletT2.tsx` ونصوصِه حرفاً (SPEC §٧٣-هـ · §٧٦-ع · §٨٨).
//
// كلُّ طلبٍ (شحنٌ أو اشتراك) بحاله، وسببُ رفضه أو إلغائه أو ردِّه كما كتبه الموظّف؛ و«أكمل الدفع» و«إلغاء» للمعلَّق بيد صاحبه، و«الإيصال»
// لما اعتُمد (رابطُه القصيرُ العمر يُفتح في متصفّح الهاتف). **ولا قسمَ يُرسم بلا طلبات**، ولا حيث مفتاحُه مطفأ.

import { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { cancelPaymentRequest, listMyPaymentRequests, receiptLink, resumePaymentCheckout } from '@/api/endpoints';
import type { MyPaymentRequest } from '@/api/types';
import { tr } from '@/lib/i18n';
import { PAYMENT_REQUEST_STATUS_LABEL } from '@/lib/paymentRequests';
import { CURRENCY_LABEL, formatWhen } from '@/lib/rideFormat';
import { formatAmount } from '@/lib/utils';

import { goToCheckout } from './checkout';

/** **طورُ الدفعة كما يراه صاحبُها** — `phaseLabel` في `screens/t2/PayDz.tsx` */
function phaseLabel(row: MyPaymentRequest): string | null {
  if (row.status !== 'pending') return null;
  if (row.phase === 'processing') return tr('قيد المعالجة');
  if (row.phase === 'unconfirmed') return tr('بانتظار الدفع');
  return tr('قيد المراجعة');
}

export function PayRequests({ active }: { active: boolean }) {
  const ui = useUi();
  const [requests, setRequests] = useState<MyPaymentRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [resuming, setResuming] = useState<string | null>(null);

  const load = useCallback(
    () =>
      listMyPaymentRequests()
        .then(setRequests)
        .catch(() => undefined),
    [],
  );
  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  const resume = async (id: string) => {
    setResuming(id);
    setError(null);
    try {
      await goToCheckout(id, (await resumePaymentCheckout(id)).checkout_url);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح صفحة الدفع'));
      void load();
    } finally {
      setResuming(null);
    }
  };
  const cancel = async (id: string) => {
    setError(null);
    try {
      await cancelPaymentRequest(id);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إلغاء الطلب'));
    }
    void load();
  };

  if (requests.length === 0) return null;
  return (
    <View style={styles.stack} testID="wallet-requests">
      {error ? (
        <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert">
          <LineIcon name="alert" size={18} color={ui.c.danger} />
          <Txt v="label" color={ui.c.text} style={styles.grow}>
            {error}
          </Txt>
        </View>
      ) : null}
      <View style={[styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
        {requests.map((request, index) => {
          const reason = request.rejection_reason ?? request.refund_reason ?? request.outcome_note ?? (request.status === 'cancelled' ? request.cancel_reason : null);
          // دفعةُ وسيطٍ معلَّقة لم تُدفع بعد — لا يراجعها أحد؛ و«قيد المعالجة» دُفعت وتُعالَج فلا «أكمل» ولا «إلغاء»
          const processing = request.status === 'pending' && request.phase === 'processing';
          const awaiting = request.status === 'pending' && request.gateway === true && !processing;
          const settled = request.status === 'approved' || request.status === 'refunded';
          const tone = request.status === 'approved' ? ui.c.success : request.status === 'pending' ? ui.c.warning : ui.c.muted;
          const soft = request.status === 'approved' ? ui.c.successSoft : request.status === 'pending' ? ui.c.warningSoft : ui.c.sunken;
          return (
            <View key={request.id} style={[styles.row, index > 0 ? { borderTopWidth: 1, borderTopColor: ui.c.line } : null]} testID={`wallet-request-${index}`}>
              <View style={styles.line}>
                <View style={styles.grow}>
                  <Txt v="label" color={ui.c.text} style={styles.strong} numberOfLines={2}>
                    {`${formatAmount(request.credited_amount ?? request.amount, request.currency)} ${CURRENCY_LABEL[request.currency]} · ${request.provider_name}`}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted}>
                    {/* ومرجعُ دفعة الوسيط معرّفُ صفحته — لا يعني لصاحبها شيئاً */}
                    {`${request.purpose === 'subscription' ? tr('اشتراك') : tr('شحن')} · ${formatWhen(request.created_at)}${request.reference && !request.gateway ? ` · ⁦${request.reference}⁩` : ''}`}
                  </Txt>
                  {reason ? (
                    <Txt v="caption" color={ui.c.text} testID={`wallet-request-${index}-reason`}>
                      {reason}
                    </Txt>
                  ) : null}
                </View>
                <View style={[styles.chip, { backgroundColor: soft }]}>
                  <Txt v="caption" color={tone} style={styles.strong} testID={`wallet-request-${index}-state`}>
                    {phaseLabel(request) ?? PAYMENT_REQUEST_STATUS_LABEL[request.status]}
                  </Txt>
                </View>
              </View>
              {settled || (request.status === 'pending' && !processing) ? (
                <View style={styles.actions}>
                  {settled ? (
                    <Button
                      testID={`wallet-request-${index}-receipt`}
                      label={tr('الإيصال')}
                      kind="ghost"
                      size="sm"
                      onPress={() =>
                        void receiptLink(request.id)
                          .then(({ url }) => Linking.openURL(url))
                          .catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح صفحة الدفع')))
                      }
                    />
                  ) : null}
                  {awaiting ? (
                    <Button
                      testID={`wallet-request-${index}-continue`}
                      label={resuming === request.id ? tr('يُفتح…') : tr('أكمل الدفع')}
                      kind="soft"
                      size="sm"
                      disabled={resuming !== null}
                      onPress={() => void resume(request.id)}
                    />
                  ) : null}
                  {request.status === 'pending' && !processing ? <Button testID={`wallet-request-${index}-cancel`} label={tr('إلغاء')} kind="ghost" size="sm" onPress={() => void cancel(request.id)} /> : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  stack: { gap: space.lg },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, padding: space.lg },
  list: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  row: { gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.lg },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  chip: { borderRadius: 14, paddingHorizontal: space.lg, paddingVertical: space.sm },
  actions: { flexDirection: 'row', gap: space.md },
});
