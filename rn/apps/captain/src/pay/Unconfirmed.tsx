// **ركّابٌ ينتظرون تأكيدك** — `/payments/unconfirmed` في جرد الكابتن، وسطرُها في الرئيسيّة. اللوحةُ ج لا ترسمها؛ فبُنيت بلغتها فوق
// منطق `screens/t2/UnconfirmedT2.tsx` نفسِه ونصوصِه حرفاً، وفوق مخزنه المنقول كما هو (`lib/attention.ts`): ما ينتظر تأكيدَه **الأقدمُ أوّلاً**
// من `GET /drivers/me/payments/unconfirmed`، و`blocked` شرطُ التوزيع نفسُه — فلا يُحسب هنا عددٌ ولا عمر.
//
// لكلِّ بطاقة: «استلمت المبلغ / وصلتني» (البابُ القائمُ نفسُه)، «لم يدفع / لم تصلني» (نزاعٌ بسببٍ مكتوب)، وما أُتمّ آليّاً: «لم أستلم هذا
// المبلغ» (اعتراضٌ خلال نافذته). وبعد كلِّ فعلٍ يُسأل الخادمُ ما بقي؛ وحين لا يبقى شيءٌ تعود الرئيسيّة.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, LineIcon, OrangeHeader, Press, Sheet, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import type { CaptainUnconfirmed, CaptainUnconfirmedItem } from '@/api/types';
import {
  UNCONFIRMED_FLAG,
  confirmUnconfirmed,
  disputeUnconfirmed,
  objectUnconfirmed,
  refreshCaptainUnconfirmed,
  useCaptainUnconfirmed,
  useCaptainUnconfirmedError,
} from '@/lib/attention';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL, METHOD_LABEL } from '@/lib/rideFormat';
import { digits, formatAmount } from '@/lib/utils';
import { aheadParts, startOfToday, whenParts } from '@/screens/t2/when';

import { useAppState } from '../state';

const LIMIT_TEXT = tr('لا تصلك طلباتٌ جديدةٌ حتى تؤكّد ما سبق — أكّد أو اعترض، وتعود الطلباتُ فوراً');

const CASH_DISPUTE_REASONS = [tr('لم يدفع إطلاقاً'), tr('دفع أقلَّ من الأجرة'), tr('نزل وغادر دون أن يدفع')];
/** أسبابُ نزاع كليك — نصوصُ `screens/Dispute.tsx` نفسُها */
const CLIQ_DISPUTE_REASONS = [tr('لم تصلني الحوالة إطلاقاً'), tr('وصلتني حوالة أقل من الأجرة'), tr('المرجع الذي أدخله الراكب لا يطابق أي حوالة وصلتني')];

const isCash = (item: CaptainUnconfirmedItem) => item.method === 'cash';

function when(iso: string, today: number): string {
  const at = whenParts(iso, today);
  return `${digits(at.day)} ${digits(at.time)}`;
}

function ahead(iso: string, today: number): string {
  const at = aheadParts(iso, today);
  return `${digits(at.time)} ${at.half} ${digits(at.day)}`;
}

function countOf(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  return n <= 10 ? `${digits(String(n))} ${few}` : `${digits(String(n))} ${many}`;
}

function limitLine(data: CaptainUnconfirmed): string {
  const count = countOf(data.block_count, tr('معلَّقةٍ واحدة'), tr('معلَّقتين'), tr('معلَّقات'), tr('معلَّقةً'));
  const hours = countOf(data.block_hours, tr('ساعة'), tr('ساعتين'), tr('ساعات'), tr('ساعة'));
  return tr('تتوقّف الطلباتُ الجديدةُ عند {0}، أو حين يمضي على أقدمها {1} — وتعود فورَ أن تؤكّد أو تعترض.', { 0: count, 1: hours });
}

/** ما ينتظر الكابتنَ من الخادم — `null` حتى يصل، وحيث المفتاحُ مطفأٌ لا نداءَ أصلاً. `active`: يُسأل من جديد كلّما عادت الرئيسيّة */
export function useCaptainWaiting(active: boolean): CaptainUnconfirmed | null {
  const app = useAppState();
  return useCaptainUnconfirmed(app.feature(UNCONFIRMED_FLAG), active);
}

interface ScreenProps {
  /** «لاحقاً» — وحين لا يبقى ما ينتظر */
  onHome: () => void;
}

export function Unconfirmed({ onHome }: ScreenProps) {
  const ui = useUi();
  const app = useAppState();
  const insets = useSafeAreaInsets();
  const owner = app.user?.id ?? '';
  const enabled = app.feature(UNCONFIRMED_FLAG);
  const data = useCaptainUnconfirmed(enabled);
  const loadError = useCaptainUnconfirmedError();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [disputing, setDisputing] = useState<CaptainUnconfirmedItem | null>(null);
  const [objecting, setObjecting] = useState<CaptainUnconfirmedItem | null>(null);
  const today = startOfToday();

  // مطفأً لا صفحة؛ ولا شيءَ ينتظر ⇒ الرئيسيّة
  const settled = !enabled || (data !== null && (data.items ?? []).length === 0);
  useEffect(() => {
    if (settled) onHome();
  }, [settled, onHome]);

  async function act(item: CaptainUnconfirmedItem, run: () => Promise<void>, message: string) {
    setBusy(item.payment_id);
    setError(null);
    setDone(null);
    try {
      await run();
      setDone(message);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر تنفيذ الطلب'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-unconfirmed">
      <OrangeHeader testID="ucd-header">
        <View style={styles.head}>
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="ucd-title">
            {tr('ركّابٌ ينتظرون تأكيدك')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {data === null && loadError ? (
          <View style={styles.stack}>
            <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="ucd-load-error">
              <LineIcon name="alert" size={18} color={ui.c.danger} />
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {loadError}
              </Txt>
            </View>
            <Button
              testID="ucd-retry"
              label={tr('أعد المحاولة')}
              kind="soft"
              size="md"
              onPress={() => {
                if (owner) void refreshCaptainUnconfirmed(owner).catch(() => undefined);
              }}
            />
          </View>
        ) : data === null ? (
          <View style={styles.stack} testID="ucd-loading">
            <Skeleton height={56} round={radius.field} />
            <Skeleton height={190} round={radius.card} />
          </View>
        ) : (
          <>
            {data.blocked ? (
              <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="ucd-limit">
                <LineIcon name="alert" size={20} color={ui.c.danger} />
                <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                  {LIMIT_TEXT}
                </Txt>
              </View>
            ) : (
              <Txt v="label" color={ui.c.muted} testID="ucd-lede">
                {limitLine(data)}
              </Txt>
            )}
            {error ? (
              <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="ucd-error">
                <LineIcon name="alert" size={18} color={ui.c.danger} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {error}
                </Txt>
              </View>
            ) : null}
            {done ? (
              <View style={[styles.note, { backgroundColor: ui.c.successSoft }]} testID="ucd-done">
                <LineIcon name="check" size={18} color={ui.c.success} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {done}
                </Txt>
              </View>
            ) : null}

            {data.items.map((item, index) => (
              <ItemCard
                key={item.payment_id}
                index={index}
                item={item}
                today={today}
                busy={busy === item.payment_id}
                locked={busy !== null}
                onConfirm={() =>
                  void act(
                    item,
                    () => confirmUnconfirmed(owner, item.payment_id),
                    isCash(item) ? tr('أكّدتَ استلام المبلغ — اكتمل دفعُ الرحلة.') : tr('أكّدتَ وصول الحوالة — اكتمل دفعُ الرحلة.'),
                  )
                }
                onDispute={() => {
                  setError(null);
                  setDisputing(item);
                }}
                onObject={() => {
                  setError(null);
                  setObjecting(item);
                }}
              />
            ))}
          </>
        )}
      </ScrollView>

      <View style={[styles.foot, { backgroundColor: ui.c.ground, borderColor: ui.c.line, paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <Button testID="ucd-later" label={data?.blocked ? tr('ابقَ في الرئيسية') : tr('لاحقاً')} kind="soft" onPress={onHome} />
      </View>

      <ReasonSheet
        open={disputing !== null}
        testID="ucd-dispute"
        title={disputing && !isCash(disputing) ? tr('لم تصلني — ما الذي وقع؟') : tr('لم يدفع — ما الذي وقع؟')}
        note={
          disputing && !isCash(disputing)
            ? tr('تفصل فيه الإدارة: مدفوعة أو غير مدفوعة.')
            : tr('يُسأل الراكبُ فوراً: «هل سلّمتَ المبلغ؟»، ويفصل فريقُ TAXO إن اختلفتما — ولا يُحسب عليك شيءٌ حتى الحكم.')
        }
        reasons={disputing && !isCash(disputing) ? CLIQ_DISPUTE_REASONS : CASH_DISPUTE_REASONS}
        submitLabel={tr('إرسال النزاع')}
        onClose={() => setDisputing(null)}
        onSubmit={async (text) => {
          if (!disputing) return;
          await disputeUnconfirmed(owner, disputing.payment_id, text);
          setDisputing(null);
          setDone(tr('أُرسل النزاع — يفصل فيه فريقُ TAXO.'));
        }}
      />

      <ReasonSheet
        open={objecting !== null}
        testID="ucd-object"
        title={tr('لم أستلم هذا المبلغ')}
        note={tr('لا يُعكس شيءٌ الآن — يصل اعتراضُك فريقَ TAXO ويفصل فيه، والمبلغُ كما هو حتى الحكم.')}
        reasons={null}
        submitLabel={tr('أرسل الاعتراض')}
        onClose={() => setObjecting(null)}
        onSubmit={async (text) => {
          if (!objecting) return;
          await objectUnconfirmed(owner, objecting.payment_id, text);
          setObjecting(null);
          setDone(tr('أُرسل اعتراضُك — يفصل فيه فريقُ TAXO.'));
        }}
      />
    </View>
  );
}

interface CardProps {
  index: number;
  item: CaptainUnconfirmedItem;
  today: number;
  busy: boolean;
  locked: boolean;
  onConfirm: () => void;
  onDispute: () => void;
  onObject: () => void;
}

function ItemCard({ index, item, today, busy, locked, onConfirm, onDispute, onObject }: CardProps) {
  const ui = useUi();
  const name = item.rider_first_name ?? tr('الراكب');
  const route = item.pickup_address && item.dropoff_address ? `${item.pickup_address} ← ${item.dropoff_address}` : null;
  const auto = item.state === 'auto_confirmed';
  const id = `ucd-item-${index}`;

  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: auto ? ui.c.warning : ui.c.line }]} testID={id}>
      <Txt v="label" color={ui.c.muted} testID={`${id}-who`}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {name}
        </Txt>
        {` · ${when(item.completed_at, today)}`}
      </Txt>
      {route ? (
        <Txt v="caption" color={ui.c.muted} numberOfLines={2}>
          {route}
        </Txt>
      ) : null}
      <View style={styles.amountRow}>
        <Txt color={ui.c.text} style={styles.amount} testID={`${id}-amount`}>
          {formatAmount(item.amount, item.currency)}
        </Txt>
        <Txt v="label" color={ui.c.muted}>
          {`${CURRENCY_LABEL[item.currency]} ${METHOD_LABEL[item.method]}`}
        </Txt>
      </View>

      {auto ? (
        <>
          <View style={[styles.note, { backgroundColor: ui.c.warningSoft }]} testID={`${id}-auto`}>
            <LineIcon name="note" size={18} color={ui.c.warning} />
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {`${tr('عُدّ مبلغُ رحلة')} ${name} ${tr('مستلَماً بعد إقرارٍ بتسليمه بلا اعتراض')}`}
              </Txt>
              {item.objection_deadline ? (
                <Txt v="caption" color={ui.c.muted}>
                  {`${tr('إن لم تستلمه فاعترض قبل')} ${ahead(item.objection_deadline, today)}`}
                </Txt>
              ) : null}
            </View>
          </View>
          <Button testID={`${id}-object`} label={tr('لم أستلم هذا المبلغ')} kind="soft" size="md" disabled={locked} onPress={onObject} />
        </>
      ) : (
        <>
          {isCash(item) ? (
            item.declared_at ? (
              <View style={styles.line}>
                <LineIcon name="check" size={16} color={ui.c.success} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {`${tr('أُقِرّ بالتسليم')} ${when(item.declared_at, today)}`}
                </Txt>
              </View>
            ) : null
          ) : (
            <>
              <Txt v="label" color={ui.c.text} testID={`${id}-ref`}>
                {`${tr('حوالةٌ بمرجع')} `}
                <Txt v="label" color={ui.c.text} style={styles.ref}>
                  {item.cliq_transfer_reference ?? '—'}
                </Txt>
                {item.cliq_reference_at ? ` · ${when(item.cliq_reference_at, today)}` : ''}
              </Txt>
              {item.cliq_confirmation_expires_at ? (
                <View style={styles.line}>
                  <LineIcon name="history" size={16} color={ui.c.muted} />
                  <Txt v="label" color={ui.c.muted} style={styles.grow}>
                    {`${tr('تصير نزاعاً')} ${ahead(item.cliq_confirmation_expires_at, today)}`}
                  </Txt>
                </View>
              ) : null}
            </>
          )}
          <View style={styles.acts}>
            <View style={styles.grow}>
              <Button testID={`${id}-no`} label={isCash(item) ? tr('لم يدفع') : tr('لم تصلني')} kind="soft" size="md" disabled={locked} onPress={onDispute} />
            </View>
            <View style={styles.grow}>
              <Button testID={`${id}-yes`} label={isCash(item) ? tr('استلمت المبلغ') : tr('وصلتني')} kind="primary" size="md" busy={busy} disabled={locked} onPress={onConfirm} />
            </View>
          </View>
        </>
      )}
    </View>
  );
}

interface ReasonProps {
  open: boolean;
  testID: string;
  title: string;
  note: string;
  reasons: readonly string[] | null;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (text: string) => Promise<void>;
}

/** لوحُ السبب — بأسبابٍ جاهزةٍ وملاحظة (نزاع)، أو بنصٍّ حرٍّ من ثلاثة أحرفٍ فأكثر (اعتراض). المرسَلُ مقصوصٌ إلى 255 كما في الأصل */
function ReasonSheet({ open, testID, title, note, reasons, submitLabel, onClose, onSubmit }: ReasonProps) {
  const ui = useUi();
  const [reason, setReason] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // كلُّ فتحٍ يبدأ فارغاً
  useEffect(() => {
    if (!open) return;
    setReason(null);
    setText('');
    setError(null);
  }, [open]);

  const composed = reasons ? (reason ? (text.trim() ? `${reason} — ${text.trim()}` : reason) : '') : text.trim();
  const ready = reasons ? reason !== null : composed.length >= 3;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(composed.slice(0, 255));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الإرسال'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={busy ? () => undefined : onClose} title={title} testID={`${testID}-sheet`}>
      <View style={styles.sheetBody}>
        <Txt v="label" color={ui.c.muted}>
          {note}
        </Txt>
        {reasons ? (
          <View style={styles.stack} accessibilityRole="radiogroup" accessibilityLabel={tr('السبب')}>
            {reasons.map((option, index) => {
              const on = reason === option;
              return (
                <Press
                  key={option}
                  testID={`${testID}-reason-${index}`}
                  label={option}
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
        ) : null}
        <Field
          testID={`${testID}-text`}
          label={reasons ? tr('ملاحظة') : tr('ما الذي وقع؟')}
          placeholder={reasons ? tr('أضف تفصيلاً يساعد الإدارة…') : tr('اكتب سببَ اعتراضك…')}
          value={text}
          onChangeText={setText}
          maxLength={200}
        />
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID={`${testID}-error`}>
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}
        <Button testID={`${testID}-send`} label={submitLabel} kind="primary" busy={busy} disabled={!ready || busy} onPress={() => void submit()} />
        <Button testID={`${testID}-cancel`} label={tr('تراجع')} kind="ghost" size="md" disabled={busy} onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** **سطرُ الرئيسيّة** — فوق زرّ الاستقبال: الحجبُ أوّلاً (هو ما يجعل الزرَّ بلا طلبات)، ثمّ «تأكيدٌ ينتظرك»، ثمّ ما عُدّ مستلَماً. ولا شيءَ بلا شيءٍ ينتظر */
export function UnconfirmedNote({ data, onOpen }: { data: CaptainUnconfirmed | null; onOpen: () => void }) {
  const ui = useUi();
  if (!data || (data.items ?? []).length === 0) return null;

  if (data.blocked) {
    return (
      <View style={[styles.strip, styles.stripTall, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="home-unconfirmed">
        <LineIcon name="alert" size={20} color={ui.c.danger} />
        <View style={[styles.grow, styles.stripStack]}>
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {LIMIT_TEXT}
          </Txt>
          <Press testID="home-unconfirmed-open" label={tr('افتح ما ينتظر تأكيدك')} onPress={onOpen} style={styles.stripLink}>
            <Txt v="label" color={ui.c.danger} style={styles.linkText}>
              {tr('افتح ما ينتظر تأكيدك')}
            </Txt>
          </Press>
        </View>
      </View>
    );
  }

  const waiting = data.items.filter((item) => item.state === 'awaiting_you');
  const n = waiting.length;
  if (n === 0) {
    const auto = data.items.filter((item) => item.state === 'auto_confirmed');
    const first = auto[0];
    if (!first) return null;
    const title =
      auto.length === 1 ? tr('مبلغٌ عُدّ مستلَماً') : auto.length === 2 ? tr('مبلغان عُدّا مستلَمَين') : countOf(auto.length, '', '', tr('مبالغ عُدّت مستلَمة'), tr('مبلغاً عُدّت مستلَمة'));
    const sub = auto.length === 1 && first.objection_deadline ? `${tr('لك أن تعترض قبل')} ${ahead(first.objection_deadline, startOfToday())}` : tr('لك أن تعترض على كلٍّ قبل مهلته');
    return (
      <Press testID="home-unconfirmed" label={title} onPress={onOpen} style={[styles.strip, { backgroundColor: ui.c.warningSoft }]}>
        <LineIcon name="note" size={20} color={ui.c.warning} />
        <View style={styles.grow}>
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {title}
          </Txt>
          <Txt v="label" color={ui.c.muted}>
            {sub}
          </Txt>
        </View>
        <LineIcon name="forward" size={18} color={ui.c.warning} />
      </Press>
    );
  }

  const who = n === 1 ? tr('راكبٌ ينتظر تأكيدك') : n === 2 ? tr('راكبان ينتظران تأكيدك') : tr('{0} ينتظرون تأكيدك', { 0: countOf(n, '', '', tr('ركّاب'), tr('راكباً')) });
  return (
    <Press testID="home-unconfirmed" label={tr('تأكيدٌ ينتظرك')} onPress={onOpen} style={[styles.strip, { backgroundColor: ui.c.warningSoft }]}>
      <LineIcon name="cash" size={20} color={ui.c.warning} />
      <View style={styles.grow}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {tr('تأكيدٌ ينتظرك')}
        </Txt>
        <Txt v="label" color={ui.c.muted}>
          {who}
        </Txt>
      </View>
      <LineIcon name="forward" size={18} color={ui.c.warning} />
    </Press>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.lg },
  stack: { gap: space.md },
  strong: { fontFamily: fonts.bold },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.md },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  amount: { fontFamily: fonts.num, fontSize: 30, lineHeight: 39 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  ref: { fontFamily: fonts.num },
  acts: { flexDirection: 'row', gap: space.md },
  foot: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.lg, paddingHorizontal: space.page },
  sheetBody: { gap: space.lg, paddingBottom: space.md },
  reason: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, borderWidth: 1.5, paddingVertical: space.lg, paddingHorizontal: space.lg },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  stripTall: { alignItems: 'flex-start' },
  stripStack: { gap: space.sm },
  stripLink: { alignSelf: 'flex-start', paddingVertical: space.xs },
  linkText: { fontFamily: fonts.bold, textDecorationLine: 'underline' },
});
