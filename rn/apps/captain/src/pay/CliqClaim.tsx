// **قسيمةُ مطالبةٍ يدويّةٍ بكليك — بيتٌ واحدٌ لغرضين** (اشتراكٌ ودَين)، بمنطق `components/CliqClaimView.tsx` ونصوصِها حرفاً:
// المبلغ، الرمزُ إن رُفع وإلا سطرٌ يقول ما جرى، الحسابُ وزرُّ نسخه، **المرجعُ بارزاً** وزرُّ نسخه، «تمّ الدفع» يُفتح بعد نسخ المرجع
// (ويقول لماذا هو مغلق)، ثمّ حالُ الطلب ومدّةُ المراجعة من الحقلَين. **والمختلفُ بين الغرضَين جملةُ «مؤكَّد» وحدَها** — تُمرَّر نصّاً.

import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { copyText, fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, Press, Txt, useUi } from '@taxo/ui';

import { API_URL, ApiError } from '@/api/client';
import { declareCliqPaid } from '@/api/endpoints';
import type { Currency } from '@/api/types';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { digits, formatAmount } from '@/lib/utils';

export interface CliqClaimLike {
  id: string;
  cart_id: string;
  amount: string;
  currency: Currency;
  status: 'created' | 'paid' | 'failed' | 'cancelled';
  failure_reason: string | null;
  qr_url: string | null;
  alias: string;
  review_min_minutes: number;
  review_max_minutes: number;
  /** لحظةُ قوله «حوّلتُ» — و`null` تعني «لم يقل بعد» */
  declared_paid_at: string | null;
}

/** نبرةُ الحال — المعلّقةُ كهرمان، والمؤكَّدةُ خضراء، والمرفوضةُ حمراء، والملغاةُ خافتة */
const STATUS_TONE: Record<CliqClaimLike['status'], 'warn' | 'ok' | 'danger' | 'plain'> = {
  created: 'warn',
  paid: 'ok',
  failed: 'danger',
  cancelled: 'plain',
};

export function CliqClaimView({ claim, paidText }: { claim: CliqClaimLike; /** ماذا يعني «مؤكَّد» هنا */ paidText: string }) {
  const ui = useUi();
  const [copied, setCopied] = useState<'ref' | 'alias' | null>(null);
  const [refCopied, setRefCopied] = useState(false);
  const [declaredAt, setDeclaredAt] = useState(claim.declared_paid_at);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrBroken, setQrBroken] = useState(false);

  const declared = declaredAt !== null;

  function copy(value: string, which: 'ref' | 'alias') {
    // ولا يُبتلع الفشلُ صامتاً: زرٌّ لا يفعل شيئاً يُقرأ عطباً
    if (!copyText(value)) {
      setError(tr('تعذّر النسخ — حدّد المرجع بإصبعك وانسخه'));
      return;
    }
    setCopied(which);
    if (which === 'ref') setRefCopied(true);
    setTimeout(() => setCopied(null), 2_000);
  }

  async function declare() {
    setBusy(true);
    setError(null);
    try {
      // الختمُ من الخادم لا من الشاشة — وضغطةٌ ثانيةٌ تُعيد الوقتَ الأوّل ولا تُنشئ ثانياً
      const answer = await declareCliqPaid(claim.cart_id);
      setDeclaredAt(answer.declared_paid_at);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر تسجيل الدفع'));
    } finally {
      setBusy(false);
    }
  }

  const statusText: Record<CliqClaimLike['status'], string> = {
    created: declared ? tr('بانتظار التأكيد') : tr('لم يُسجَّل الدفع بعد'),
    paid: paidText,
    failed: tr('مرفوض'),
    cancelled: tr('مُلغاة'),
  };
  const tone = STATUS_TONE[claim.status];
  const ink = { warn: ui.c.warning, ok: ui.c.success, danger: ui.c.danger, plain: ui.c.muted }[tone];
  const soft = { warn: ui.c.warningSoft, ok: ui.c.successSoft, danger: ui.c.dangerSoft, plain: ui.c.sunken }[tone];

  return (
    <>
      <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="claim-slip">
        <Txt v="caption" color={ui.c.muted}>
          {tr('المبلغ المطلوب')}
        </Txt>
        <Txt style={[styles.amount, { color: ui.c.text }]} testID="claim-amount">
          {`${formatAmount(claim.amount, claim.currency)} ${CURRENCY_LABEL[claim.currency]}`}
        </Txt>

        {/* الرمزُ إن رُفع، وإلا سطرٌ يقول ما جرى — ولا مربّعٌ فارغ */}
        {claim.qr_url && !qrBroken ? (
          <Image
            testID="claim-qr"
            source={{ uri: `${API_URL}${claim.qr_url}` }}
            style={styles.qr}
            resizeMode="contain"
            accessibilityLabel={tr('رمز كليك')}
            onError={() => setQrBroken(true)}
          />
        ) : (
          <Txt v="caption" color={ui.c.muted} testID="claim-noqr">
            {tr('لم يُرفع رمز الاستجابة بعد — حوّل إلى الحساب أدناه يدويّاً من تطبيق بنكك.')}
          </Txt>
        )}

        <Txt v="caption" color={ui.c.muted}>
          {tr('حوّل إلى حساب كليك')}
        </Txt>
        <View style={styles.line}>
          <Txt selectable style={[styles.alias, { color: ui.c.text }]} testID="claim-alias">
            {claim.alias}
          </Txt>
          <Press testID="claim-copy-alias" label={tr('انسخ حساب كليك')} onPress={() => copy(claim.alias, 'alias')} style={[styles.copy, { backgroundColor: ui.c.sunken }]}>
            <LineIcon name={copied === 'alias' ? 'check' : 'note'} size={16} color={copied === 'alias' ? ui.c.success : ui.c.text} />
            <Txt v="caption" color={copied === 'alias' ? ui.c.success : ui.c.text} style={styles.strong}>
              {copied === 'alias' ? tr('نُسخ') : tr('انسخ')}
            </Txt>
          </Press>
        </View>

        {/* المرجعُ هو ما يُطابَق به — ولذلك يكبر ويبرز: بلاه لا يعرف المشرفُ من دفع */}
        <View style={[styles.ref, { backgroundColor: ui.c.warningSoft, borderColor: ui.c.accent }]} testID="claim-ref">
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {tr('اكتب هذا المرجع في خانة الملاحظة عند التحويل')}
          </Txt>
          <Txt selectable style={[styles.refCode, { color: ui.c.text }]} testID="claim-ref-code">
            {claim.cart_id}
          </Txt>
          <Press testID="claim-copy-ref" label={tr('انسخ المرجع')} onPress={() => copy(claim.cart_id, 'ref')} style={[styles.copy, styles.copyWide, { backgroundColor: ui.c.surface }]}>
            <LineIcon name={copied === 'ref' ? 'check' : 'note'} size={16} color={copied === 'ref' ? ui.c.success : ui.c.text} />
            <Txt v="label" color={copied === 'ref' ? ui.c.success : ui.c.text} style={styles.strong}>
              {copied === 'ref' ? tr('نُسخ') : tr('انسخ المرجع')}
            </Txt>
          </Press>
          <Txt v="caption" color={ui.c.muted}>
            {tr('بلا هذا المرجع لا يُعرف أنّ الحوالة منك — فيتأخّر تأكيدها.')}
          </Txt>
        </View>
      </View>

      {/* «تمّ الدفع» — يُفتح بعد النسخ، ولا زرَّ مغلقٌ صامت */}
      {claim.status === 'created' && !declared ? (
        <View style={styles.stack}>
          <Button testID="claim-declare" label={tr('تمّ الدفع')} kind="primary" busy={busy} disabled={!refCopied || busy} onPress={() => void declare()} />
          {!refCopied ? (
            <Txt v="caption" color={ui.c.muted} center testID="claim-why">
              {tr('انسخ المرجع أوّلاً — ثم أخبرنا أنك حوّلت.')}
            </Txt>
          ) : null}
        </View>
      ) : null}

      {error ? (
        <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="claim-error">
          <LineIcon name="alert" size={18} color={ui.c.danger} />
          <Txt v="label" color={ui.c.text} style={styles.grow}>
            {error}
          </Txt>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="claim-status">
        <View style={styles.line}>
          <Txt v="label" color={ui.c.muted} style={styles.grow}>
            {tr('حال الطلب')}
          </Txt>
          <View style={[styles.chip, { backgroundColor: soft }]}>
            <Txt v="caption" color={ink} style={styles.strong} testID="claim-state">
              {statusText[claim.status]}
            </Txt>
          </View>
        </View>

        {/* مدّةُ المراجعة من الحقلَين لا من نصّ — ولا تُقال قبل أن يقول إنه حوّل */}
        {claim.status === 'created' && declared ? (
          <Txt v="label" color={ui.c.text} testID="claim-review">
            {`${tr('سجّلنا دفعك. ستتم المراجعة خلال')} ${digits(String(claim.review_min_minutes))} ${tr('إلى')} ${digits(String(claim.review_max_minutes))} ${tr('دقائق.')}`}
          </Txt>
        ) : null}

        {/* ما ينقص يُقال بعينه */}
        {claim.failure_reason ? (
          <Txt v="label" color={ui.c.warning} testID="claim-failure">
            {claim.failure_reason}
          </Txt>
        ) : null}

        <Txt v="caption" color={ui.c.muted} testID="claim-manual">
          {tr('التحصيل يدويّ: يراجع مشرفٌ وصولَ المبلغ ثم يؤكّده، ولا يُخصم شيءٌ تلقائياً. ولا تعِد التحويل — يكفي واحد، وتجد حال طلبك هنا.')}
        </Txt>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  stack: { gap: space.md },
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  amount: { fontFamily: fonts.num, fontSize: 30, lineHeight: 40 },
  qr: { width: 200, height: 200, alignSelf: 'center' },
  alias: { flex: 1, minWidth: 0, fontFamily: fonts.num, fontSize: 18, lineHeight: 26, writingDirection: 'ltr', textAlign: 'left' },
  copy: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40, paddingHorizontal: space.xl, borderRadius: radius.pill },
  copyWide: { alignSelf: 'flex-start', minHeight: 44 },
  ref: { borderRadius: radius.field, borderWidth: 1.5, padding: space.xl, gap: space.md },
  refCode: { fontFamily: fonts.num, fontSize: 22, lineHeight: 30, writingDirection: 'ltr', textAlign: 'left' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  chip: { height: 26, paddingHorizontal: 10, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
