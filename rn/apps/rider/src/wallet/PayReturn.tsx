// **«نتيجة الدفع»** (`/wallet/pay/return`) — العودةُ من صفحة الوسيط، بمنطق `t2/PayReturnT2.tsx` في تطبيق الراكب الحاليّ ونصوصه حرفاً.
//
// **العودةُ ليست تأكيداً**: صاحبُ الدفعة يعود في الحالين، **والخادمُ وحدَه يسأل الوسيطَ عن الحقيقة** (`refresh`). فتسأل الشاشةُ حتى
// يُحسم الطلب — عشرَ مرّاتٍ كلَّ ثلاث ثوانٍ — ثمّ تقف وتعرض زرّاً، **ولا تقول «شُحن» قبل أن يقوله الخادم**. **ولا حسابَ مالٍ هنا.**
//
// **فروقٌ عن الحاليّ تُقال**: احتفالُ النجاح (القصاصات) لم يُبنَ؛ والعودةُ هنا بلا رابط (التطبيقُ يذكر الطلبَ الذي فتح صفحتَه)؛
// وما يتبع النجاحَ في الحاليّ من **رحلةٍ تُدفع بالبطاقة** أو **طلبِ رحلةٍ ينتظر هذا الشحن** لم يُبنَ بعد — فالنجاحُ هنا يُعرض ويُعاد إلى المحفظة.

import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { radius, space } from '@taxo/core';
import { Button, Celebrate, IconButton, LineIcon, type LineName, OrangeHeader, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { refreshPaymentRequest } from '@/api/endpoints';
import type { MyPaymentRequest } from '@/api/types';
import { tr } from '@/lib/i18n';
import { play } from '@/lib/sound';
import { formatMoney } from '@/lib/utils';

import { CARD_PAGE_MINUTES, settledReturn } from './checkout';
import { Note, SupportLine } from './payParts';

/** **كم مرّةً تسأل وحدَها** قبل أن تترك السؤالَ لزرّ — ثلاثُ ثوانٍ بينها */
const AUTO_TRIES = 10;
const EVERY_MS = 3000;

/** **ما بقي من صفحة البطاقة** — من فتح الدفعة، بالدقائق والثواني؛ و`null` حين انقضت */
function useCardPageLeft(createdAt: string | undefined): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!createdAt) return null;
  const left = new Date(createdAt).getTime() + CARD_PAGE_MINUTES * 60_000 - now;
  if (left <= 0) return null;
  const seconds = Math.floor(left / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

interface Props {
  /** الطلبُ الذي فُتحت صفحتُه — و`null` حين لا دفعةَ تُعرض */
  requestId: string | null;
  onBack: () => void;
  onWallet: () => void;
  /** «حاول مرّةً أخرى» — بالمبلغ والطريقةِ نفسَيهما */
  onRetry: (amount: string, methodId: string | undefined) => void;
  onSupport: () => void;
}

export function PayReturn({ requestId, onBack, onWallet, onRetry, onSupport }: Props) {
  const ui = useUi();
  const [request, setRequest] = useState<MyPaymentRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tries = useRef(0);
  const announced = useRef(false);

  const ask = useCallback(async () => {
    if (!requestId) return;
    setBusy(true);
    try {
      const row = await refreshPaymentRequest(requestId);
      setRequest(row);
      setError(null);
      if (row.status === 'approved' && !announced.current) {
        announced.current = true;
        play('topup');
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر السؤال عن الدفعة — أعد المحاولة'));
    } finally {
      setBusy(false);
    }
  }, [requestId]);

  useEffect(() => {
    settledReturn();
    void ask();
  }, [ask]);

  const cardLeft = useCardPageLeft(request?.created_at);
  const pending = request === null || request.status === 'pending';

  useEffect(() => {
    if (!pending || error || tries.current >= AUTO_TRIES) return undefined;
    const timer = setTimeout(() => {
      tries.current += 1;
      void ask();
    }, EVERY_MS);
    return () => clearTimeout(timer);
  }, [pending, error, request, ask]);

  const credited = request ? (request.credited_amount ?? request.amount) : null;
  const failed = request !== null && (request.status === 'cancelled' || request.status === 'rejected' || (request.phase === 'unconfirmed' && tries.current >= AUTO_TRIES));

  const state = (testID: string, icon: LineName, tone: string, soft: string, title: string, lines: (string | null)[]) => (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} accessibilityLiveRegion="polite" testID={testID}>
      <View style={[styles.badge, { backgroundColor: soft }]}>
        <LineIcon name={icon} size={30} color={tone} />
      </View>
      <Txt v="title" color={ui.c.text} style={styles.center} testID="pay-result-title">
        {title}
      </Txt>
      {lines.map((line, index) =>
        line ? (
          <Txt key={index} v="label" color={ui.c.muted} style={styles.center} testID={`pay-result-line-${index}`}>
            {line}
          </Txt>
        ) : null,
      )}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-pay-result">
      <OrangeHeader testID="pay-result-header">
        <View style={styles.head}>
          <IconButton testID="pay-result-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow}>
            {tr('نتيجة الدفع')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!requestId ? (
          <Note danger text={tr('لا دفعةَ في هذا الرابط — افتح المحفظة وانظر طلباتك')} testID="pay-result-none" />
        ) : request && request.status === 'approved' ? (
          state('pay-result-approved', 'check', ui.c.success, ui.c.successSoft, tr('شُحن رصيدك'), [`${tr('أُضيف')} ${formatMoney(credited ?? '0', request.currency)} ${tr('إلى محفظتك.')}`])
        ) : request && request.status === 'cancelled' ? (
          // **الإلغاءُ ليس فشلاً** — إلغاءٌ اختاره صاحبُه لا يُرسم بأيقونة خطأ
          state('pay-result-cancelled', 'close', ui.c.muted, ui.c.sunken, tr('أُلغيت الدفعة'), [`${request.cancel_reason ? `${request.cancel_reason}. ` : ''}${tr('لم يُخصم منك شيء.')}`])
        ) : request && request.status !== 'pending' ? (
          state('pay-result-failed', 'alert', ui.c.danger, ui.c.dangerSoft, tr('لم تتمّ الدفعة'), [
            `${request.rejection_reason ? `${request.rejection_reason}. ` : ''}${tr('لم يُخصم منك شيء — حاول مرّةً أخرى أو اختر طريقةً أخرى.')}`,
          ])
        ) : request === null && !error ? (
          <Skeleton height={190} round={radius.card} />
        ) : (
          // **أطوارُ الانتظار**: «وصل ويُعالَج» لا يُسأل صاحبُه أن يدفع ثانية، و«لم نتأكّد» لا يحجبه
          state('pay-result-pending', 'history', ui.c.warning, ui.c.warningSoft, request?.phase === 'processing' ? tr('وصل دفعُك ويُعالَج') : tr('ننتظر تأكيد الدفع'), [
            request?.phase === 'processing'
              ? tr('يُضاف تلقائياً حين يكتمل — لا تدفع مرّةً أخرى لهذا.')
              : tries.current >= AUTO_TRIES
                ? tr('لم نتأكّد من دفعتك بعد. إن خُصم المبلغ فسيُضاف وحدَه حين يصل التأكيد — ويمكنك أن تدفع من جديد الآن.')
                : tr('نسأل الوسيطَ عن دفعتك — لحظات.'),
            // **ما بقي من صفحة البطاقة** — يُقال لمن لم يصل دفعُه بعد
            request?.phase !== 'processing' && cardLeft ? tr('صفحة البطاقة تنتهي خلال {0} تقريباً — أكمل الدفع هناك، أو ابدأ دفعةً جديدةً بعد انتهائها.', { 0: cardLeft }) : null,
          ])
        )}

        {error ? <Note danger text={error} testID="pay-result-error" /> : null}

        {/* **«حاول مرّةً أخرى» بالمبلغ والطريقة نفسَيهما** */}
        {request && failed ? <Button testID="pay-result-retry" label={tr('حاول مرّةً أخرى')} kind="primary" size="lg" onPress={() => onRetry(request.amount, request.provider_id ?? undefined)} /> : null}

        {pending && requestId ? <Button testID="pay-result-check" label={tr('تحقّق الآن')} kind="soft" size="lg" busy={busy} disabled={busy} onPress={() => void ask()} /> : null}

        <Button testID="pay-result-done" label={tr('إلى المحفظة')} kind={failed ? 'soft' : 'primary'} size="lg" onPress={onWallet} />

        <SupportLine onSupport={onSupport} testID="pay-result-support" />
      </ScrollView>
      {request?.status === 'approved' ? <Celebrate testID="pay-result-celebrate" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  card: { alignItems: 'center', borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
