// **الدفعُ بعد الرحلة** — `/rides/:rideId/pay` في الجرد. اللوحةُ لا ترسمها؛ فبُنيت بلغة ج (الرأسُ البرتقاليّ، بطاقةُ الحبر للمبلغ،
// كعبٌ بخطٍّ متقطّع) فوق منطق الشاشة الحاليّة نفسِه (`usePay`). **كلُّ مبلغٍ من الخادم كما هو.**
//
// ما يُعرض، بترتيب الشاشة الحاليّة: المتبقّي وطريقتُه وتفصيلُه ⇐ خطأٌ إن وقع ⇐ «اكتمل الدفع» ⇐ ما ينتظر تأكيدَ الكابتن أو عليه
// نزاع ⇐ لوحُ كليك (اسمُ الكابتن ومرجعُ الحوالة والمبلغُ بزرّ نسخ) ⇐ دفعاتُ الرحلة ⇐ زرُّ الدفع بطريقته و«طريقة أخرى».
//
// **لم يُبنَ بعدُ ويقول ذلك**: الدفعُ بالبطاقة (صفحةُ المزوّد وعودتُها شاشتان في الجرد) — زرُّه يفتح لوحَ «لم تُبنَ بعد»، والقنواتُ
// الأخرى تعمل. ورمزُ QR لكليك لا يُرسم (الشاشةُ الحاليّة نفسُها تحذفه حيث مفتاحُ الدفعات غير المؤكَّدة مشتعل).

import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copyText, elevation, fonts, radius, space, useHoldUpdate } from '@taxo/core';
import { Button, IconButton, InkSurface, LineIcon, type LineName, NashmiFarewell, OrangeHeader, Press, Sheet, Skeleton, Txt, useUi } from '@taxo/ui';

import type { CliqCharge, Payment, PaymentMethod, PaymentStatus } from '@/api/types';
import { tr } from '@/lib/i18n';
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/lib/labels';
import type { PayableMethod } from '@/lib/payment';
import { currencyLabel, currencyName, formatAmount, formatDateTime, formatMoney } from '@/lib/utils';

import { useFarewellOnce, useNashmi } from '../nashmi';
import { useAppState } from '../state';
import { usePay } from './usePay';

/** نصُّ زرّ كلِّ طريقةٍ وسطرُه — من الشاشة الحاليّة حرفاً (`CTA`) */
const CTA: Record<PayableMethod, { label: string; note: string }> = {
  wallet: { label: tr('ادفع من المحفظة'), note: tr('يُخصم المبلغ فوراً من رصيدك، وإيصالك في سجل الرحلات.') },
  card: { label: tr('ادفع بالبطاقة'), note: tr('تُفتح صفحةُ الدفع الآمنة لدى المزوّد ثم تعود إلى هنا.') },
  cliq: { label: tr('ادفع بكليك'), note: tr('تُحوّل على alias الكابتن ثم تُدخل رقم الحوالة — ويؤكد استلامها في تطبيقه.') },
  cash: { label: tr('سأدفع كاشاً'), note: tr('سلّم المبلغ للكابتن — سيؤكد استلامه في تطبيقه.') },
};

const METHOD_ICON: Partial<Record<PaymentMethod, LineName>> = { wallet: 'wallet', card: 'card', cash: 'cash', promo: 'offers', share: 'group' };

interface Props {
  rideId: string;
  /** الرجوعُ إلى الرئيسيّة */
  onHome: () => void;
  /** «قيّم رحلتك» */
  onRate: () => void;
  /** ما لم يُبنَ بعد (الدفعُ بالبطاقة) — يُقال باسمه */
}

export function Pay({ rideId, onHome, onRate }: Props) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  // **الدفعُ لا يقطعه تحديثٌ إجباريّ**
  useHoldUpdate();
  const p = usePay(rideId);
  const state = p.state;
  const resolved = p.current;
  const free = p.nothingToStart || p.commute;
  const app = useAppState();
  const nashmi = useNashmi(app.country);
  const farewell = useFarewellOnce(nashmi.arrival, rideId, p.ride?.completed_at);
  // «غيّر طريقة الدفع» على دفعةٍ معلَّقةٍ بابُه مع مفتاح الدفعات غير المؤكَّدة — ومطفأً لا يُعرض رابطٌ يردّه الخادم
  const canSwitch = app.country?.features.unconfirmed_payments_enabled === true;
  // لا فعلَ للراكب هنا: مدفوعةٌ، أو يدفعها غيرُه، أو عليها نزاع، أو سُلّمت للكابتن وهو من يؤكّد
  const resting = p.settled || p.commute || p.cashByOther || p.settlement === 'disputed' || p.handed || (p.nothingToStart && !p.hand);

  const start = (method: PayableMethod) => {
    if (method === 'card') {
      // صفحةُ الوسيط في متصفّح الهاتف: لا تمرّ بياناتُ البطاقة بالتطبيق ولا بخوادم TAXO
      void p.pay('card').then((url) => (url ? Linking.openURL(url) : undefined)).catch(() => undefined);
      return;
    }
    void p.pay(method);
  };

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-pay">
      <OrangeHeader testID="pay-header" art={<NashmiFarewell testID="pay-farewell" play={farewell} />}>
        <View style={styles.head}>
          <IconButton testID="pay-back" icon="back" label={ui.pick('الرئيسيّة', 'Accueil')} onPress={onHome} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow}>
            {tr('الدفع')}
          </Txt>
        </View>
      </OrangeHeader>

      {p.loading ? (
        <View style={styles.loading} testID="pay-loading" accessibilityLabel={tr('نقرأ حال الدفع…')}>
          <Skeleton height={150} round={28} />
          <Skeleton height={64} round={radius.field} />
        </View>
      ) : (
        <>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {/* ——— المبلغ: بطاقةُ الحبر */}
            <View style={[styles.due, { elevation: elevation.raised, borderColor: ui.c.inkBorder }]} testID="pay-due">
              <InkSurface id="taxo-pay" />
              <View style={styles.dueTop}>
                <View style={styles.grow}>
                  <Txt color="rgba(255,255,255,0.74)" style={styles.dueLabel} testID="pay-due-label">
                    {p.commute ? tr('أجرةُ رحلتك من الاشتراك') : p.nothingToStart ? tr('إجمالي الأجرة') : tr('المتبقي على هذه الرحلة')}
                  </Txt>
                  <View style={styles.amountRow}>
                    <Txt color="#FFFFFF" style={styles.amount} testID="pay-amount">
                      {formatAmount(free ? (state?.final_fare ?? null) : (state?.outstanding ?? null), state?.currency)}
                    </Txt>
                    <Txt color="rgba(255,255,255,0.8)" style={styles.amountCur}>
                      {currencyLabel(state?.currency)}
                    </Txt>
                  </View>
                  <Txt color="rgba(255,255,255,0.6)" style={styles.dueName}>
                    {currencyName(state?.currency)}
                  </Txt>
                </View>
                {p.commute ? (
                  <View style={styles.pill}>
                    <Txt color="#FFFFFF" style={styles.pillText}>
                      {PAYMENT_METHOD_LABEL.commute}
                    </Txt>
                  </View>
                ) : p.settlement === 'disputed' || (p.nothingToStart && !p.hand) || !resolved ? null : (
                  <View style={styles.pill} testID="pay-method">
                    <LineIcon name={METHOD_ICON[resolved.method] ?? 'cash'} size={14} color="#FFFFFF" />
                    <Txt color="#FFFFFF" style={styles.pillText}>
                      {PAYMENT_METHOD_LABEL[resolved.method]}
                    </Txt>
                  </View>
                )}
              </View>
              {p.rows.length > 0 ? (
                <>
                  <View style={styles.dueLine} />
                  <View style={styles.rows}>
                    {p.rows.map((row) => (
                      <View key={row.label} style={styles.row}>
                        <Txt color="rgba(255,255,255,0.74)" numberOfLines={1} style={styles.rowLabel}>
                          {row.label}
                        </Txt>
                        <Txt color="#FFFFFF" style={row.strong ? styles.rowStrong : styles.rowValue}>
                          {row.value}
                        </Txt>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}
            </View>

            {p.error ? <Note tone="danger" title={p.error} testID="pay-error" /> : null}
            {p.settled && !p.commute ? <Note tone="ok" title={tr('اكتمل دفع هذه الرحلة — شكراً لك.')} testID="pay-settled" /> : null}
            {p.commute ? (
              <Note tone="plain" title={tr('مدفوعة من اشتراكك')} body={tr('سعرُها المجمَّد دُفع مقدّماً مع اشتراكك في المشوار الثابت — لا شيءَ تدفعه هنا ولا للكابتن.')} />
            ) : null}

            {!p.settled && p.nothingToStart ? (
              <>
                {p.settlement === 'disputed' ? (
                  <Note tone="danger" title={tr('على دفعة هذه الرحلة نزاعٌ مفتوح')} body={tr('تنظر فيه الإدارة، ولا يُطلب منك دفعٌ جديدٌ الآن. يصلك الجوابُ في الإشعارات.')} testID="pay-disputed" />
                ) : null}
                {p.awaiting
                  .filter((row) => !(p.cashByOther && row.method === 'cash'))
                  .map((row) => (
                    <Note
                      key={row.id}
                      tone="warn"
                      testID={`pay-awaiting-${row.method}`}
                      title={
                        row.method === 'cash'
                          ? tr('سلّم {0} كاشاً للكابتن', { 0: formatMoney(row.amount, row.currency) })
                          : tr('{0} بقناة {1} بانتظار التأكيد', { 0: formatMoney(row.amount, row.currency), 1: PAYMENT_METHOD_LABEL[row.method] })
                      }
                      // البطاقةُ يحسمها المزوّدُ لا الكابتن — كان النصُّ يقول «حين يؤكد الكابتن استلامها»
                      body={row.method === 'card' ? tr('لم يحسمها المزود بعد. لا نعدّها مدفوعةً ولا ساقطة — أعد الاستعلام بعد لحظات.') : tr('يكتمل دفعُ الرحلة حين يؤكد الكابتن استلامها في تطبيقه.')}
                    />
                  ))}
              </>
            ) : null}

            {p.cashByOther && !p.settled && p.settlement !== 'disputed' ? (
              <Note
                tone="plain"
                title={p.recipientCash ? tr('يدفعها المستلمُ نقداً للكابتن') : tr('يدفعها الراكبُ نقداً للكابتن')}
                body={`${p.otherDue ? `${formatMoney(p.otherDue.amount, p.otherDue.currency)} — ` : ''}${tr('لا شيءَ تدفعه من تطبيقك، ويكتمل دفعُ الرحلة حين يؤكد الكابتن استلامها.')}`}
              />
            ) : null}

            {state?.cliq_charge ? <CliqPanel charge={state.cliq_charge} /> : null}

            {state && state.payments.length > 0 ? <PaymentsList payments={state.payments} /> : null}
          </ScrollView>

          {/* ——— الأزرار: ثابتةٌ عند القاع */}
          <View style={[styles.foot, { paddingBottom: insets.bottom + space.xl, backgroundColor: ui.c.ground }]}>
            {resting ? (
              <>
                {p.cardPage ? <Button testID="pay-card-again" label={CTA.card.label} kind="soft" size="md" onPress={() => void Linking.openURL(p.cardPage ?? '').catch(() => undefined)} /> : null}
                <Button testID="pay-rate" label={tr('قيّم رحلتك')} kind="primary" onPress={onRate} />
                {/* الكاشُ وكليك: لا زرَّ «تمّ الدفع» للراكب — الكابتنُ وحدَه يؤكّد الاستلام (قرارُ المالك ٢٥/١٢). ويبقى له أن يغيّر طريقتَه */}
                {p.handed && canSwitch && p.available.length > 1 ? (
                  <Press testID="pay-other" onPress={() => p.setPicking(true)} label={tr('طريقة أخرى')} style={styles.link}>
                    <Txt color={ui.c.accentText} style={styles.linkText}>
                      {tr('طريقة أخرى')}
                    </Txt>
                  </Press>
                ) : null}
              </>
            ) : resolved && p.inHand && !p.autoFailed ? (
              // تُفتح الدفعةُ وحدَها (كاش أو كليك) — لحظةٌ ثمّ يحلّ «قيّم رحلتك»
              <Button testID="pay-opening" label={tr('قيّم رحلتك')} kind="primary" busy disabled onPress={onRate} />
            ) : resolved ? (
              <>
                <Button testID="pay-go" label={CTA[resolved.method].label} kind="primary" busy={p.busy === resolved.method} disabled={p.busy !== null} onPress={() => start(resolved.method)} />
                {p.cliqOffer && resolved.method !== 'cliq' ? (
                  <Button
                    testID="pay-cliq"
                    label={CTA.cliq.label}
                    kind="soft"
                    size="md"
                    busy={p.busy === 'cliq'}
                    disabled={p.busy !== null}
                    onPress={() => {
                      p.choose('cliq');
                      p.pick('cliq');
                    }}
                  />
                ) : null}
                {p.available.length > 1 ? (
                  <Press testID="pay-other" onPress={() => p.setPicking(true)} label={tr('طريقة أخرى')} style={styles.link}>
                    <Txt color={ui.c.accentText} style={styles.linkText}>
                      {tr('طريقة أخرى')}
                    </Txt>
                  </Press>
                ) : null}
                <Txt color={ui.c.muted} style={styles.fine} testID="pay-note">
                  {CTA[resolved.method].note}
                </Txt>
              </>
            ) : (
              <Button testID="pay-home" label={ui.pick('الرئيسيّة', 'Accueil')} kind="ink" onPress={onHome} />
            )}
          </View>
        </>
      )}

      <Sheet open={p.picking} onClose={() => p.setPicking(false)} title={ui.pick('طريقة الدفع', 'Mode de paiement')} testID="pay-pick-sheet">
        <View style={styles.sheetList}>
          {p.available.map((channel) => {
            const on = channel.method === resolved?.method;
            return (
              <Press
                key={channel.method}
                testID={`pay-pick-${channel.method}`}
                selected={on}
                onPress={() => {
                  p.choose(channel.method);
                  p.pick(channel.method);
                  p.setPicking(false);
                }}
                label={PAYMENT_METHOD_LABEL[channel.method]}
                style={[styles.sheetRow, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : 'transparent' }]}
              >
                <View style={styles.grow}>
                  <Txt v="title" numberOfLines={1}>
                    {PAYMENT_METHOD_LABEL[channel.method]}
                  </Txt>
                  <Txt v="label" color={ui.c.muted} numberOfLines={2}>
                    {channel.hint}
                  </Txt>
                </View>
                {on ? <LineIcon name="check" size={20} color={ui.c.accent} /> : null}
              </Press>
            );
          })}
        </View>
      </Sheet>
    </View>
  );
}

/** خبرٌ في بطاقةٍ ناعمة — خطأٌ، تنبيهٌ، تمام، أو معلومة */
function Note({ tone, title, body, testID }: { tone: 'danger' | 'warn' | 'ok' | 'plain'; title: string; body?: string; testID?: string }) {
  const ui = useUi();
  const back = tone === 'danger' ? ui.c.dangerSoft : tone === 'warn' ? ui.c.warningSoft : tone === 'ok' ? ui.c.successSoft : ui.c.sunken;
  const ink = tone === 'danger' ? ui.c.danger : tone === 'warn' ? ui.c.warning : tone === 'ok' ? ui.c.success : ui.c.text;
  return (
    <View style={[styles.note, { backgroundColor: back }]} testID={testID} accessibilityRole={tone === 'danger' ? 'alert' : 'text'}>
      <LineIcon name={tone === 'ok' ? 'check' : tone === 'plain' ? 'cash' : 'alert'} size={20} color={ink} />
      <View style={styles.grow}>
        <Txt color={ink} style={styles.noteTitle}>
          {title}
        </Txt>
        {body ? (
          <Txt color={ui.c.muted} style={styles.noteBody}>
            {body}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

/** لوحُ كليك — ما يحتاجه ليحوّل من تطبيق بنكه: اسمُ الكابتن ومرجعُ الحوالة والمبلغُ بالضبط، ثمّ الكابتنُ يؤكّد */
function CliqPanel({ charge }: { charge: CliqCharge }) {
  const ui = useUi();
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (value: string, key: string) => {
    if (!copyText(value)) return;
    setCopied(key);
    setTimeout(() => setCopied((current) => (current === key ? null : current)), 2_000);
  };
  const submitted = charge.transfer_reference !== null;
  return (
    <View style={[styles.panel, { backgroundColor: ui.c.surface, elevation: elevation.card }]} testID="pay-cliq-panel">
      <Txt v="title">{tr('الدفع عبر كليك')}</Txt>
      <Txt color={ui.c.muted} style={styles.noteBody}>
        {tr('حوّل المبلغ من تطبيق بنكك عبر كليك')}
      </Txt>
      <CopyRow label={tr('alias الكابتن')} value={charge.alias} copied={copied === 'alias'} onCopy={() => copy(charge.alias, 'alias')} testID="pay-cliq-alias" />
      <CopyRow label={tr('المرجع (اكتبه في ملاحظة الحوالة)')} value={charge.reference} copied={copied === 'reference'} onCopy={() => copy(charge.reference, 'reference')} testID="pay-cliq-reference" />
      <CopyRow
        label={tr('المبلغ بالضبط ({0})', { 0: formatMoney(charge.amount, charge.currency) })}
        // بخانات العملة كما في العنوان فوقه — كان «1.790» تحت «1.79 د.أ»
        value={formatAmount(charge.amount, charge.currency)}
        copied={copied === 'amount'}
        onCopy={() => copy(formatAmount(charge.amount, charge.currency), 'amount')}
        testID="pay-cliq-amount"
      />
      {charge.captain_name ? (
        <Note tone="plain" title={`${tr('ستظهر في بنكك باسم:')} ${charge.captain_name}`} body={tr('طابِق الاسمَ قبل أن ترسل — اسمٌ غيرُه يعني أن الحوالةَ لا تذهب إلى كابتن رحلتك.')} />
      ) : null}
      <Button
        testID="pay-cliq-open"
        label={tr('افتح تطبيق البنك')}
        kind="soft"
        size="md"
        onPress={() => {
          void Linking.openURL(charge.deep_link).catch(() => undefined);
        }}
      />
      <Note
        tone="warn"
        title={tr('بعد التحويل يؤكّد الكابتنُ الاستلام')}
        body={`${submitted ? `${charge.transfer_reference}\n` : ''}${tr('تُغلق الرحلةُ حين يضغط الكابتنُ «تم الاستلام». وإن لم تصله الحوالةُ يتواصل معك فريقُ TAXO.')}`}
      />
    </View>
  );
}

function CopyRow({ label, value, copied, onCopy, testID }: { label: string; value: string; copied: boolean; onCopy: () => void; testID?: string }) {
  const ui = useUi();
  return (
    <View style={[styles.copy, { backgroundColor: ui.c.sunken }]}>
      <View style={styles.grow}>
        <Txt v="caption" color={ui.c.muted}>
          {label}
        </Txt>
        {/* قابلٌ للتحديد: من لم يعمل عنده زرُّ النسخ ينسخه باليد */}
        <Txt selectable style={styles.copyValue} testID={testID}>
          {value}
        </Txt>
      </View>
      <Press onPress={onCopy} label={tr('نسخ {0}', { 0: label })} style={[styles.copyButton, { backgroundColor: copied ? ui.c.successSoft : ui.c.surface }]}>
        <LineIcon name={copied ? 'check' : 'note'} size={18} color={copied ? ui.c.success : ui.c.text} />
      </Press>
    </View>
  );
}

const STATUS_TONE: Record<PaymentStatus, 'ok' | 'warn' | 'danger' | 'plain'> = {
  confirmed: 'ok',
  pending: 'warn',
  disputed: 'danger',
  failed: 'danger',
  refunded: 'plain',
  voided: 'plain',
};

/** دفعاتُ هذه الرحلة — كلُّ صفٍّ بطريقته ووقته ومبلغه وحاله؛ والخصمُ بإشارته */
export function PaymentsList({ payments }: { payments: Payment[] }) {
  const ui = useUi();
  return (
    <View style={styles.list} testID="pay-list">
      <Txt v="label" color={ui.c.muted}>
        {tr('دفعات هذه الرحلة')}
      </Txt>
      {payments.map((payment) => {
        const tone = STATUS_TONE[payment.status];
        const ink = tone === 'ok' ? ui.c.success : tone === 'warn' ? ui.c.warning : tone === 'danger' ? ui.c.danger : ui.c.muted;
        const discount = payment.method === 'promo';
        return (
          <View key={payment.id} style={[styles.pay, { backgroundColor: ui.c.surface, elevation: elevation.card }]}>
            <View style={[styles.payIcon, { backgroundColor: ui.c.sunken }]}>
              <LineIcon name={METHOD_ICON[payment.method] ?? 'cash'} size={18} color={ui.c.text} />
            </View>
            <View style={styles.grow}>
              <Txt numberOfLines={1} style={styles.payTitle}>
                {PAYMENT_METHOD_LABEL[payment.method]}
              </Txt>
              {discount ? null : (
                <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                  {formatDateTime(payment.confirmed_at ?? payment.created_at)}
                </Txt>
              )}
              {payment.cliq_transfer_reference ? (
                <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                  {`${tr('مرجع الحوالة:')} ${payment.cliq_transfer_reference}`}
                </Txt>
              ) : null}
              {payment.status === 'disputed' && payment.dispute_reason ? (
                <Txt v="caption" color={ui.c.danger}>
                  {`${tr('نزاع:')} ${payment.dispute_reason} ${tr('— تفصل فيه الإدارة.')}`}
                </Txt>
              ) : null}
            </View>
            <View style={styles.payEnd}>
              <Txt style={styles.payAmount}>{`${discount ? '−' : ''}${formatMoney(payment.amount, payment.currency)}`}</Txt>
              {discount ? null : (
                <Txt v="caption" color={ink}>
                  {PAYMENT_STATUS_LABEL[payment.status]}
                </Txt>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  loading: { padding: space.page, gap: space.lg },
  content: { padding: space.page, gap: space.lg, paddingBottom: space.section },
  due: { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', padding: 16 },
  dueTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  dueLabel: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
  amount: { fontFamily: fonts.num, fontSize: 34, lineHeight: 44 },
  amountCur: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  dueName: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 16 },
  pill: { height: 30, paddingHorizontal: 11, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', gap: 5 },
  pillText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17 },
  dueLine: { height: 1, backgroundColor: 'rgba(255,255,255,0.18)', marginVertical: 12 },
  rows: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  rowLabel: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18, flexShrink: 1 },
  rowValue: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  rowStrong: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  note: { borderRadius: radius.field, padding: space.lg, flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  noteTitle: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 20 },
  noteBody: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 19 },
  panel: { borderRadius: radius.card, padding: space.xxl, gap: space.md },
  copy: { borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md },
  copyValue: { fontFamily: fonts.num, fontSize: 15, lineHeight: 22, writingDirection: 'ltr', textAlign: 'left' },
  copyButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  list: { gap: space.md },
  pay: { borderRadius: radius.field, padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md },
  payIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  payTitle: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  payEnd: { alignItems: 'flex-end', gap: 2 },
  payAmount: { fontFamily: fonts.num, fontSize: 13, lineHeight: 19 },
  foot: { paddingHorizontal: space.page, paddingTop: space.lg, gap: space.md },
  link: { height: 40, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 },
  fine: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 17, textAlign: 'center' },
  sheetList: { gap: space.md, paddingBottom: space.md },
  sheetRow: { minHeight: 60, borderRadius: radius.field, borderWidth: 2, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.md },
});
