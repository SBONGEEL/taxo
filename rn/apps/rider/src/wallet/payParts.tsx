// **قطعُ صفحات الدفع المشتركة** — من `t2/PayDz.tsx` و`t2/MoneyT2.tsx` في تطبيق الراكب الحاليّ، بنصوصها حرفاً:
// سطرُ «تسميةٌ وقيمةٌ وزرُّ نسخ»، لافتةُ الخبر، حقلُ البريد الذي يطلبه مزوّدُ الدفع مرّةً، وسطرُ الدعم.

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { copyText, fonts, radius, space } from '@taxo/core';
import { Button, Field, LineIcon, Press, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { updateMyEmail } from '@/api/endpoints';
import type { MyPaymentRequest } from '@/api/types';
import { tr } from '@/lib/i18n';

/** **البريدُ شرطُ مزوّد الدفع بالبطاقة** — الخادمُ يردّ `payment_email_required` قبل أن يكتب طلباً */
export function emailRequired(caught: unknown): boolean {
  return caught instanceof ApiError && caught.code === 'payment_email_required';
}

export function gatewayIsDown(caught: unknown): boolean {
  return caught instanceof ApiError && caught.code === 'payment_gateway_down';
}

/** **طورُ الدفعة كما يراه صاحبُها** — `null` لما حُسم (فتُعرض حالُه نفسُها) */
export function phaseLabel(row: MyPaymentRequest): string | null {
  if (row.status !== 'pending') return null;
  if (row.phase === 'processing') return tr('قيد المعالجة');
  if (row.phase === 'unconfirmed') return tr('بانتظار الدفع');
  return tr('قيد المراجعة');
}

export function Line({ label, value, shown, mono, copyLabel }: { label: string; value: string; shown?: string; mono?: boolean; copyLabel?: string }) {
  const ui = useUi();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <View style={styles.line}>
      <Txt v="caption" color={ui.c.muted}>
        {label}
      </Txt>
      <View style={styles.value}>
        <Txt v="label" color={ui.c.text} selectable style={[styles.grow, mono ? styles.mono : styles.strong]}>
          {mono ? `‪${shown ?? value}‬` : (shown ?? value)}
        </Txt>
        {copyLabel ? (
          <Press testID="pay-copy" label={copyLabel} onPress={() => setCopied(copyText(value))} style={[styles.copy, { backgroundColor: ui.c.sunken }]}>
            <LineIcon name={copied ? 'check' : 'note'} size={18} color={copied ? ui.c.success : ui.c.text} />
          </Press>
        ) : null}
      </View>
    </View>
  );
}

export function Note({ text, danger, testID }: { text: string; danger?: boolean; testID?: string }) {
  const ui = useUi();
  return (
    <View style={[styles.note, { backgroundColor: danger ? ui.c.dangerSoft : ui.c.sunken }]} accessibilityRole={danger ? 'alert' : undefined} testID={testID}>
      {danger ? <LineIcon name="alert" size={18} color={ui.c.danger} /> : null}
      <Txt v="label" color={danger ? ui.c.danger : ui.c.muted} style={styles.grow}>
        {text}
      </Txt>
    </View>
  );
}

/** **يُطلب البريدُ مرّةً ويُحفظ في الحساب** — ثمّ يتابع الدفعُ نفسُه؛ ومن في حسابه بريدٌ لا يرى هذا */
export function PaymentEmailNote({ onSaved }: { onSaved: () => void }) {
  const ui = useUi();
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const shaped = /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/.test(email.trim());

  async function save() {
    if (!shaped) {
      setProblem(tr('اكتب بريداً صحيحاً، مثل name@example.com'));
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      await updateMyEmail(email.trim());
      onSaved();
    } catch (caught) {
      setProblem(caught instanceof ApiError ? caught.message : tr('تعذّر حفظ البريد — أعد المحاولة'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} accessibilityLabel={tr('بريدك الإلكتروني')} testID="pay-email">
      <Field
        testID="pay-email-input"
        label={tr('بريدك الإلكتروني')}
        hint={tr('يطلبه مزوّدُ الدفع بالبطاقة. نطلبه مرّةً ونحفظه في حسابك.')}
        error={problem ?? undefined}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        value={email}
        onChangeText={setEmail}
        placeholder="name@example.com"
      />
      <Button testID="pay-email-save" label={tr('احفظ وتابع الدفع')} kind="primary" busy={saving} disabled={saving || !email.trim()} onPress={() => void save()} />
    </View>
  );
}

/** **سطرُ الدعم** — خُصم من البطاقة ولم تظهر الدفعة */
export function SupportLine({ onSupport, testID }: { onSupport: () => void; testID: string }) {
  const ui = useUi();
  return (
    <View style={[styles.support, { backgroundColor: ui.c.sunken }]} testID={testID}>
      <Txt v="caption" color={ui.c.muted} style={styles.grow}>
        {tr('إن خُصم المبلغ من بطاقتك ولم تظهر الدفعة، تواصل مع الدعم.')}
      </Txt>
      <Button testID={`${testID}-go`} label={tr('الدعم')} kind="ghost" size="sm" icon="help" onPress={onSupport} />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xl, gap: space.lg },
  line: { gap: 2 },
  value: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  copy: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  mono: { fontFamily: fonts.num, fontSize: 16 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  support: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, padding: space.lg },
  strong: { fontFamily: fonts.bold },
});
