// **«نتيجة الدفع»** (`/wallet/pay/return`) — العودةُ من صفحة الوسيط، بمنطق `t2/PayReturnT2.tsx` ونصوصه حرفاً.
//
// **العودةُ ليست تأكيداً**: صاحبُ الدفعة يعود في الحالين، **والخادمُ وحدَه يسأل الوسيطَ عن الحقيقة** (`refresh`). فتسأل الشاشةُ حتى
// يُحسم الطلب — عشرَ مرّاتٍ كلَّ ثلاث ثوانٍ، ثمّ للبطاقة المصرفيّة كلَّ عشرين ثانيةً ربعَ ساعة — ثمّ تقف وتعرض زرّاً.
// **والاشتراكُ يُقال اشتراكاً**: دفعتُه شحنٌ ثمّ شراءٌ في معاملةٍ واحدة على الخادم. **ولا حسابَ مالٍ هنا.**
//
// **فرقان عن الحاليّ يُقالان**: احتفالُ النجاح (القصاصات) لم يُبنَ، وسطرُ Digistore24 الذي يشترطه على «صفحة الشكر» يُعرض في الحاليّ حين يحمل
// رابطُ العودة `via=ds24` — والعودةُ هنا بلا رابط، فلا يُعرض.

import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Celebrate, IconButton, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { cancelPaymentRequest, getMySubscription, refreshPaymentRequest } from '@/api/endpoints';
import type { MyPaymentRequest } from '@/api/types';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { digits, formatAmount } from '@/lib/utils';

import { CARD_PAGE_MINUTES, settledReturn } from './checkout';

/** **كم مرّةً تسأل وحدَها** قبل أن تترك السؤالَ لزرّ — ثلاثُ ثوانٍ بينها */
const AUTO_TRIES = 10;
const EVERY_MS = 3000;
/** **ثمّ تسأل أبطأ ربعَ ساعة** (البطاقةُ المصرفية: تأكيدٌ متأخّرٌ يعني «واصل السؤال») — كلَّ عشرين ثانية */
const SLOW_TRIES = 45;
const SLOW_EVERY_MS = 20_000;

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
  onSubscription: () => void;
  /** «حاول مرّةً أخرى» لشحنٍ لم يتمّ — بالمبلغ والطريقةِ نفسِها */
  onRetryTopup: (amount: string, methodId: string | undefined) => void;
  onSupport: () => void;
}

export function PayReturn({ requestId, onBack, onWallet, onSubscription, onRetryTopup, onSupport }: Props) {
  const ui = useUi();
  const [ends, setEnds] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [request, setRequest] = useState<MyPaymentRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tries = useRef(0);

  const ask = useCallback(async () => {
    if (!requestId) return;
    setBusy(true);
    try {
      setRequest(await refreshPaymentRequest(requestId));
      setError(null);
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
  const card = request?.gateway_name === 'البطاقة المصرفية';

  useEffect(() => {
    if (!pending || error) return undefined;
    const slow = card && tries.current >= AUTO_TRIES;
    if (tries.current >= AUTO_TRIES + (card ? SLOW_TRIES : 0)) return undefined;
    const timer = setTimeout(
      () => {
        tries.current += 1;
        void ask();
      },
      slow ? SLOW_EVERY_MS : EVERY_MS,
    );
    return () => clearTimeout(timer);
  }, [pending, error, request, ask, card]);

  const subscription = request?.purpose === 'subscription';

  // **تاريخُ انتهاء الاشتراك** على شاشة النجاح — من الخادم كما هو، بأرقامٍ لاتينيّة
  useEffect(() => {
    if (!subscription || request?.status !== 'approved') return undefined;
    let alive = true;
    getMySubscription()
      .then((mine) => {
        if (!alive || !mine.coverage_until) return;
        const at = new Date(mine.coverage_until);
        setEnds(digits(`${at.getFullYear()}/${String(at.getMonth() + 1).padStart(2, '0')}/${String(at.getDate()).padStart(2, '0')}`));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [subscription, request?.status]);

  async function cancelIt() {
    if (!requestId) return;
    setCancelling(true);
    try {
      setRequest(await cancelPaymentRequest(requestId));
      setError(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الإلغاء — أعد المحاولة'));
    } finally {
      setCancelling(false);
    }
  }

  const credited = request ? (request.credited_amount ?? request.amount) : '0';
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
          <Txt key={index} v="label" color={ui.c.muted} style={styles.center}>
            {line}
          </Txt>
        ) : null,
      )}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-pay-result">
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
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="pay-result-none">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.danger} style={styles.grow}>
              {tr('لا دفعةَ في هذا الرابط — افتح المحفظة وانظر طلباتك')}
            </Txt>
          </View>
        ) : request && request.status === 'approved' ? (
          state('pay-result-approved', 'check', ui.c.success, ui.c.successSoft, subscription ? (card ? tr('تم الدفع وتفعيل اشتراكك') : tr('فُعّل اشتراكك')) : tr('شُحن رصيدك'), [
            subscription
              ? tr('دُفع {0} {1} وبدأ اشتراكك.', { 0: formatAmount(credited, request.currency), 1: CURRENCY_LABEL[request.currency] })
              : tr('أُضيف {0} {1} إلى محفظتك.', { 0: formatAmount(credited, request.currency), 1: CURRENCY_LABEL[request.currency] }),
            subscription && ends ? tr('اشتراكك فعّال حتى {0}', { 0: ends }) : null,
          ])
        ) : request && request.status === 'cancelled' ? (
          // **الإلغاءُ ليس فشلاً** — إلغاءٌ اختاره صاحبُه لا يُرسم بأيقونة خطأ
          state('pay-result-cancelled', 'close', ui.c.muted, ui.c.sunken, tr('أُلغيت الدفعة'), [
            `${request.cancel_reason ? `${request.cancel_reason}. ` : ''}${subscription ? tr('لم يُخصم منك شيء ولم يتغيّر اشتراكك.') : tr('لم يُخصم منك شيء.')}`,
          ])
        ) : request && request.status !== 'pending' ? (
          state('pay-result-failed', 'alert', ui.c.danger, ui.c.dangerSoft, tr('لم تتمّ الدفعة'), [
            `${request.rejection_reason ? `${request.rejection_reason}. ` : ''}${tr('لم يُخصم منك شيء — حاول مرّةً أخرى أو اختر طريقةً أخرى.')}`,
          ])
        ) : request === null && !error ? (
          <Skeleton height={190} round={radius.card} />
        ) : (
          // **أطوارُ الانتظار**: «وصل ويُعالَج» لا يُسأل صاحبُه أن يدفع ثانية، و«لم نتأكّد» لا يحجبه
          state(
            'pay-result-pending',
            'history',
            ui.c.warning,
            ui.c.warningSoft,
            request?.phase === 'processing' ? tr('وصل دفعُك ويُعالَج') : card ? tr('جارٍ تأكيد الدفع…') : tr('ننتظر تأكيد الدفع'),
            [
              request?.phase === 'processing'
                ? tr('يُضاف تلقائياً حين يكتمل — لا تدفع مرّةً أخرى لهذا.')
                : tries.current >= AUTO_TRIES
                  ? tr('لم نتأكّد من دفعتك بعد. إن خُصم المبلغ فسيُضاف وحدَه حين يصل التأكيد — ويمكنك أن تدفع من جديد الآن.')
                  : tr('نسأل الوسيطَ عن دفعتك — لحظات.'),
              // **ما بقي من صفحة البطاقة** — يُقال لمن لم يصل دفعُه بعد
              request?.phase !== 'processing' && cardLeft ? tr('صفحة البطاقة تنتهي خلال {0} تقريباً — أكمل الدفع هناك، أو ابدأ دفعةً جديدةً بعد انتهائها.', { 0: cardLeft }) : null,
            ],
          )
        )}

        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="pay-result-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.danger} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        {pending && requestId ? <Button testID="pay-result-check" label={busy ? tr('يُسأل…') : tr('تحقّق الآن')} kind="soft" size="lg" busy={busy} disabled={busy} onPress={() => void ask()} /> : null}

        {/* **«لم أدفع — ألغِ هذه الدفعة»** (البطاقةُ المصرفية) — لمن عاد ولم يدفع: لا شيءَ يُقيَّد، وإن وصل دفعُه بعدُ قُيِّد على الخادم */}
        {pending && card && request && request.phase !== 'processing' ? (
          <Press testID="pay-result-cancel" label={tr('لم أدفع — ألغِ هذه الدفعة')} disabled={cancelling} onPress={() => void cancelIt()} style={styles.link}>
            <Txt v="label" color={ui.c.accentText} style={styles.strong}>
              {cancelling ? tr('جارٍ…') : tr('لم أدفع — ألغِ هذه الدفعة')}
            </Txt>
          </Press>
        ) : null}

        {/* **«حاول مرّةً أخرى» بالخطّة أو المبلغ والطريقةِ نفسِها** */}
        {request && failed ? (
          <Button
            testID="pay-result-retry"
            label={tr('حاول مرّةً أخرى')}
            kind="primary"
            size="lg"
            onPress={() => (subscription ? onSubscription() : onRetryTopup(request.amount, request.provider_id ?? undefined))}
          />
        ) : null}

        {/* **والاشتراكُ يعود إلى الاشتراك في كلِّ حال** */}
        <Button
          testID="pay-result-done"
          label={subscription ? tr('إلى اشتراكي') : tr('إلى المحفظة')}
          kind={failed ? 'soft' : 'primary'}
          size="lg"
          onPress={subscription ? onSubscription : onWallet}
        />

        {/* **سطرُ الدعم** — ولا قناةَ دعمٍ في نتيجة الدفع غيرُ «أرسل ملاحظة» */}
        <View style={[styles.support, { backgroundColor: ui.c.sunken }]} testID="pay-result-support">
          <Txt v="caption" color={ui.c.muted} style={styles.grow}>
            {tr('إن خُصم المبلغ من بطاقتك ولم تظهر الدفعة، تواصل مع الدعم.')}
          </Txt>
          <Button testID="pay-result-support-go" label={tr('الدعم')} kind="ghost" size="sm" icon="help" onPress={onSupport} />
        </View>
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
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  support: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, padding: space.lg },
  strong: { fontFamily: fonts.bold },
});
