// **«رحلةٌ لم يكتمل دفعها»** — `/payments/unconfirmed` في الجرد، وشريطُها في أعلى الرئيسيّة. اللوحةُ لا ترسمها؛ فبُنيت بلغة ج (الرأسُ
// البرتقاليّ، بطاقاتُ السطح، المبلغُ كبيراً) فوق منطق الشاشة الحاليّة نفسِه (`screens/t2/UnconfirmedT2.tsx` و`lib/payment.ts` المنقول):
// الحالُ والمبلغُ من الخادم كما هما، **وبعد كلِّ فعلٍ يُسأل الخادمُ ثانيةً** — البطاقةُ لا «تتوقّع» ما صار.
//
// **حازمةٌ لا عدوانيّة**: عنوانٌ واحد، والمبلغُ كبيراً، وما يُطلب فعلُه زرّاً — بلا أحمرَ إلا للحدّ.
//
// **لم يُبنَ بعدُ ويقول ذلك**: التبديلُ إلى البطاقة (صفحةُ المزوّد وعودتُها شاشتان في الجرد) — زرُّه يفتح لوحَ «لم تُبنَ بعد».

import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copyText, fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, type LineName, OrangeHeader, Press, Sheet, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import type { RiderUnconfirmed, RiderUnconfirmedItem } from '@/api/types';
import { tr } from '@/lib/i18n';
import { PAYMENT_METHOD_LABEL } from '@/lib/labels';
import {
  UNCONFIRMED_FLAG,
  changeUnconfirmedMethod,
  channelsFor,
  declareCashHandover,
  needsRider,
  refreshUnconfirmed,
  useUnconfirmed,
  useUnconfirmedError,
  type PayableMethod,
} from '@/lib/payment';
import { currencyLabel, formatAmount, formatMoney, newIdempotencyKey } from '@/lib/utils';
import { startOfToday, whenParts } from '@/screens/t2/when';

import { useAppState } from '../state';

/** نصُّ الحدّ كما كتبه التصميم — وهو نصُّ ٤٠٢ `unconfirmed_payment_blocked` نفسُه في الخادم */
const LIMIT_TEXT = tr('لا يمكن طلبُ رحلةٍ جديدةٍ حتى يُحسم دفعُ هذه الرحلة');

const METHOD_ICON: Record<PayableMethod, LineName> = { wallet: 'wallet', card: 'card', cash: 'cash', cliq: 'swap' };

/** «الكابتن زيد» — الاسمُ الأوّل في سطر الرحلة، والكاملُ للوح كليك وحدَه: به يطابق الراكبُ ما يراه في بنكه */
function firstName(name: string | null): string | null {
  const parts = (name ?? '').trim().split(/\s+/);
  return parts[0] ? parts[0] : null;
}

/** تمييزُ العدد بالعربيّة (رحلة · رحلتان · رحلات · رحلةً) لا «3 رحلة» */
function ridesLine(count: number): string {
  if (count === 1) return tr('رحلةٌ لم يكتمل دفعها');
  if (count === 2) return tr('رحلتان لم يكتمل دفعهما');
  if (count <= 10) return tr('{0} رحلاتٍ لم يكتمل دفعها', { 0: count });
  return tr('{0} رحلةً لم يكتمل دفعها', { 0: count });
}

function when(iso: string, today: number, dot = false): string {
  const at = whenParts(iso, today);
  return `${at.day}${dot ? ' · ' : ' '}${at.time}`;
}

/** ما ينتظر الراكبَ من الخادم — `null` حتى يصل، وحيث المفتاحُ مطفأٌ لا نداءَ أصلاً */
export function useRiderUnconfirmed(): RiderUnconfirmed | null {
  const app = useAppState();
  return useUnconfirmed(app.feature(UNCONFIRMED_FLAG));
}

interface ScreenProps {
  /** «لاحقاً» — وحين يُحسم كلُّ ما بيده */
  onHome: () => void;
  /** «ادفع الآن» لأجرةٍ مستحقّةٍ بلا دفعة — شاشةُ الدفع برقم رحلتها */
  onPay: (rideId: string) => void;
  /** ما لم يُبنَ بعد — يُقال باسمه */
}

export function Unconfirmed({ onHome, onPay }: ScreenProps) {
  const ui = useUi();
  const app = useAppState();
  const insets = useSafeAreaInsets();
  const owner = app.user?.id ?? null;
  const enabled = app.feature(UNCONFIRMED_FLAG);
  const data = useUnconfirmed(enabled);
  const loadError = useUnconfirmedError();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [changing, setChanging] = useState<RiderUnconfirmedItem | null>(null);
  const [copying, setCopying] = useState<RiderUnconfirmedItem | null>(null);
  const today = startOfToday();

  const waiting = (data?.items ?? []).filter(needsRider);
  const settled = !enabled || (data !== null && waiting.length === 0);

  // مطفأً لا صفحة؛ وحُسم كلُّ ما بيده ⇒ الرئيسيّة — وما بقي بيد الكابتن يقوله شريطُها («لا يلزمك شيء»)، لا صفحةٌ بلا فعل
  useEffect(() => {
    if (settled) onHome();
  }, [settled, onHome]);

  async function declare(item: RiderUnconfirmedItem) {
    if (!item.payment_id || !owner) return;
    setBusy(item.payment_id);
    setError(null);
    setDone(null);
    try {
      await declareCashHandover(owner, item.payment_id);
      // على النزاع قال الكابتنُ كلمتَه فلا «بانتظار تأكيده» — الإقرارُ روايةٌ تصل فريقَ TAXO مع النزاع
      setDone(item.state === 'disputed' ? tr('سُجّل إقرارُك — يصل فريقَ TAXO مع النزاع.') : tr('سُجّل إقرارُك — بانتظار تأكيد الكابتن، ولا يلزمك شيء.'));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر تسجيل الإقرار'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-unconfirmed">
      {/* عنوانٌ واحدٌ بلا سهم: «لا تُغلق إلى صمت» — مخرجُها «لاحقاً» في القاع */}
      <OrangeHeader testID="uc-header">
        <View style={styles.head}>
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="uc-title">
            {tr('رحلةٌ لم يكتمل دفعها')}
          </Txt>
        </View>
      </OrangeHeader>

      {data === null ? (
        <View style={styles.content}>
          {loadError ? (
            // تعذّرت القراءة ⇐ يُقال ذلك ومعه «أعد المحاولة» و«لاحقاً» — لا انتظارٌ بلا نهاية
            <>
              <Banner tone="danger" text={loadError} testID="uc-load-error" />
              <Button testID="uc-retry" label={tr('أعد المحاولة')} kind="ink" size="md" onPress={() => void (owner && refreshUnconfirmed(owner).catch(() => undefined))} />
              <Button testID="uc-later" label={tr('لاحقاً')} kind="ghost" size="md" onPress={onHome} />
            </>
          ) : (
            <View style={styles.list} testID="uc-loading" accessibilityLabel={tr('نقرأ ما ينتظرك…')}>
              <Skeleton height={190} round={radius.card} />
              <Skeleton height={64} round={radius.field} />
            </View>
          )}
        </View>
      ) : (
        <>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {/* الحدُّ وحدَه بالأحمر — حين صار الطلبُ الجديدُ ممنوعاً فعلاً */}
            {data.blocked ? <Banner tone="danger" text={LIMIT_TEXT} testID="uc-blocked" /> : null}
            {error ? <Banner tone="danger" text={error} testID="uc-error" /> : null}
            {done ? <Banner tone="ok" text={done} testID="uc-done" /> : null}
            <View style={styles.list}>
              {waiting.map((item, index) => (
                <ItemCard
                  key={item.payment_id ?? item.ride_id}
                  index={index}
                  item={item}
                  today={today}
                  busy={busy !== null && busy === item.payment_id}
                  onDeclare={() => void declare(item)}
                  onChange={() => {
                    setError(null);
                    setChanging(item);
                  }}
                  onCopy={() => setCopying(item)}
                  onPay={() => onPay(item.ride_id)}
                />
              ))}
            </View>
          </ScrollView>
          {/* «لاحقاً» لهذه الفتحة وحدَها — وعند الحدّ «ابقَ في الرئيسية»: لا «لاحقاً» لما يمنع الآن */}
          <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
            <Button testID="uc-later" label={data.blocked ? tr('ابقَ في الرئيسية') : tr('لاحقاً')} kind="soft" size="md" onPress={onHome} />
          </View>
        </>
      )}

      {changing ? (
        <ChangeMethodSheet
          item={changing}
          owner={owner}
          onClose={() => setChanging(null)}
          onChanged={(message) => {
            setChanging(null);
            setDone(message);
          }}
          onCard={() => {
            // شاشةُ الدفع نفسُها تفتح صفحةَ البطاقة وتسأل عنها عند العودة
            const ride = changing.ride_id;
            setChanging(null);
            onPay(ride);
          }}
        />
      ) : null}
      {copying ? <CopySheet item={copying} onClose={() => setCopying(null)} /> : null}
    </View>
  );
}

function Banner({ tone, text, testID }: { tone: 'danger' | 'ok'; text: string; testID: string }) {
  const ui = useUi();
  const danger = tone === 'danger';
  return (
    <View style={[styles.banner, { backgroundColor: danger ? ui.c.dangerSoft : ui.c.successSoft }]} testID={testID} accessibilityRole={danger ? 'alert' : undefined}>
      <LineIcon name={danger ? 'alert' : 'check'} size={18} color={danger ? ui.c.danger : ui.c.success} />
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {text}
      </Txt>
    </View>
  );
}

interface CardProps {
  index: number;
  item: RiderUnconfirmedItem;
  today: number;
  busy: boolean;
  onDeclare: () => void;
  onChange: () => void;
  onCopy: () => void;
  onPay: () => void;
}

/** بطاقةُ رحلةٍ واحدة — «أمس · 21:58 · الشميساني ← دابوق · الكابتن زيد» ثمّ «3.364 د.أ · كاش» ثمّ ما يُطلب فعلُه */
function ItemCard({ index, item, today, busy, onDeclare, onChange, onCopy, onPay }: CardProps) {
  const ui = useUi();
  const captain = firstName(item.captain_name);
  const route = item.pickup_address && item.dropoff_address ? `${item.pickup_address} ← ${item.dropoff_address}` : null;
  const trip = `${when(item.completed_at, today, true)}${route ? ` · ${route}` : ''}${captain ? tr(' · الكابتن {0}', { 0: captain }) : ''}`;
  const id = `uc-item-${index}`;

  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={id}>
      <Txt v="label" color={ui.c.muted} testID={`${id}-trip`}>
        {trip}
      </Txt>
      {/* المبلغُ كبيراً — كما أرسله الخادم، والعملةُ من رمزها */}
      <View style={styles.amountRow}>
        <Txt color={ui.c.text} style={styles.amount} testID={`${id}-amount`}>
          {formatAmount(item.amount, item.currency)}
        </Txt>
        <Txt color={ui.c.text} style={styles.amountCur}>
          {currencyLabel(item.currency)}
        </Txt>
        <Txt color={ui.c.muted} style={styles.method} testID={`${id}-method`}>
          · {PAYMENT_METHOD_LABEL[item.method]}
        </Txt>
      </View>

      {item.state === 'payment_due' ? (
        // أجرةٌ مستحقّةٌ ولا دفعةَ عليها — بابُها شاشةُ الدفع
        <>
          <Txt v="body" color={ui.c.muted}>
            {tr('لم يكتمل دفعُ هذه الرحلة — ادفعها بالطريقة التي تناسبك.')}
          </Txt>
          <Button testID={`${id}-pay`} label={tr('ادفع الآن')} kind="primary" size="md" onPress={onPay} />
        </>
      ) : item.state === 'disputed' ? (
        // نزاعُ كاش: «سلّمتُه» روايتُه للمشرف، و«سأدفع الآن» يُلغي المتنازَعَ عليه ويفتح ما يدفع به. والعنوانُ صادقٌ أيّاً كان من فتحه
        // (الكابتنُ أو المشرف) — وسببُ النزاع لا يُرسم البتّة (قد يكون ملاحظةَ موظفٍ لسجلّ التدقيق)
        <>
          <View style={[styles.callout, { backgroundColor: ui.c.warningSoft }]}>
            <LineIcon name="alert" size={18} color={ui.c.warning} />
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('لم يؤكّد الكابتنُ استلامَ المبلغ')}
              </Txt>
              <Txt v="label" color={ui.c.muted}>
                {item.declared_at
                  ? `${tr('أقررتَ بالتسليم')} ${when(item.declared_at, today)} ${tr('— يفصل فريقُ TAXO في النزاع.')}`
                  : tr('الدفعُ في نزاعٍ يفصل فيه فريقُ TAXO — إن سلّمتَه فقل ذلك، أو ادفعه الآن.')}
              </Txt>
            </View>
          </View>
          <View style={styles.pair}>
            {item.declared_at ? null : (
              <View style={styles.grow}>
                <Button testID={`${id}-declare`} label={tr('سلّمتُه')} kind="soft" size="md" busy={busy} disabled={busy} onPress={onDeclare} />
              </View>
            )}
            <View style={styles.grow}>
              <Button testID={`${id}-pay-now`} label={tr('سأدفع الآن')} kind="primary" size="md" disabled={busy} onPress={onChange} />
            </View>
          </View>
        </>
      ) : item.method === 'cliq' ? (
        // كليك: لا مرجعَ يُطلب — الراكبُ يحوّل والكابتنُ وحدَه يؤكّد؛ النسخُ هنا
        <>
          <Txt v="body" color={ui.c.muted}>
            {tr('حوّل المبلغ من تطبيق بنكك عبر كليك — والكابتنُ يؤكّد الاستلام.')}
          </Txt>
          <Button testID={`${id}-copy`} label={tr('انسخ بيانات التحويل')} kind="primary" size="md" onPress={onCopy} />
          <Button testID={`${id}-change`} label={tr('غيّر طريقة الدفع')} kind="soft" size="md" onPress={onChange} />
        </>
      ) : (
        // الكاش: «ادفع للكابتن نقداً» — ولا «سلّمتُ المبلغ»: الكابتنُ وحدَه يؤكّد بـ«تم الاستلام»
        <>
          <Txt v="body" color={ui.c.muted}>
            {tr('ادفع للكابتن نقداً — والكابتنُ يؤكّد الاستلام.')}
          </Txt>
          <Button testID={`${id}-change`} label={tr('غيّر طريقة الدفع')} kind="soft" size="md" disabled={busy} onPress={onChange} />
        </>
      )}
    </View>
  );
}

/** ما يُقال بعد التبديل — بالقناة الجديدة: المحفظةُ تُسوّى لحظتَها، والكاشُ وكليك دفعةٌ معلَّقةٌ جديدةٌ تنتظر خطوتَها */
const CHANGED: Record<PayableMethod, string> = {
  wallet: tr('دُفعت من محفظتك — اكتمل دفعُ الرحلة.'),
  card: tr('دُفعت بالبطاقة — اكتمل دفعُ الرحلة.'),
  cliq: tr('صار الدفعُ عبر كليك — حوّل ثمّ أدخل مرجع الحوالة.'),
  cash: tr('صار الدفعُ كاشاً — سلّم المبلغ للكابتن ثمّ أقِرّ بالتسليم.'),
};

interface ChangeProps {
  item: RiderUnconfirmedItem;
  owner: string | null;
  onClose: () => void;
  onChanged: (message: string) => void;
  onCard: () => void;
}

/** **«غيّر طريقة الدفع» و«سأدفع الآن»** — بابٌ واحد (`POST /payments/{id}/change-method`) بحمل الدفع حرفاً. على معلَّقٍ: الطريقةُ الحاليّةُ لا
 *  تُعرض؛ على نزاع كاش: كلُّ قناة ولو كاشاً ثانيةً. **ومفتاحُ عدم التكرار لكلِّ قناةٍ ما دام اللوح**: إعادةُ المحاولة لا تدفع مرّتين.
 *  وسقوطُ الجديد (رصيدٌ لا يكفي · قناةٌ مطفأة) يُبقي القديمَ كما كان، ورسالتُه هنا كما وصلت. */
function ChangeMethodSheet({ item, owner, onClose, onChanged, onCard }: ChangeProps) {
  const ui = useUi();
  const app = useAppState();
  const keys = useRef(new Map<PayableMethod, string>());
  const [busy, setBusy] = useState<PayableMethod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const payNow = item.state === 'disputed';
  const channels = channelsFor(app.country);
  const options = payNow ? channels : channels.filter((channel) => channel.method !== item.method);

  async function pick(method: PayableMethod) {
    if (!item.payment_id || !owner) return;
    setBusy(method);
    setError(null);
    try {
      const key = keys.current.get(method) ?? newIdempotencyKey(`chg-${method}-${item.payment_id.slice(0, 8)}`);
      keys.current.set(method, key);
      await changeUnconfirmedMethod(owner, item.payment_id, method, key);
      onChanged(CHANGED[method]);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر تبديل طريقة الدفع'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet open onClose={() => (busy ? undefined : onClose())} title={payNow ? tr('سأدفع الآن') : tr('غيّر طريقة الدفع')} testID="uc-change-sheet">
      <View style={styles.sheet}>
        <Txt v="body" color={ui.c.muted} testID="uc-change-sub">
          {`${formatMoney(item.amount, item.currency)} ${
            payNow ? tr('— يُطوى النزاعُ بدفعتك الجديدة.') : tr('— بدل {0}، والطريقةُ الجديدةُ تحلّ محلَّها.', { 0: PAYMENT_METHOD_LABEL[item.method] })
          }`}
        </Txt>
        {error ? <Banner tone="danger" text={error} testID="uc-change-error" /> : null}
        {options.length === 0 ? (
          <Txt v="label" color={ui.c.muted}>
            {tr('لا طريقةَ أخرى متاحةٌ في بلدك الآن.')}
          </Txt>
        ) : (
          options.map(({ method, hint }) => (
            <Press
              key={method}
              testID={`uc-method-${method}`}
              label={PAYMENT_METHOD_LABEL[method]}
              disabled={busy !== null}
              onPress={() => (method === 'card' ? onCard() : void pick(method))}
              style={[styles.option, { backgroundColor: ui.c.sunken, opacity: busy !== null && busy !== method ? 0.5 : 1 }]}
            >
              <LineIcon name={METHOD_ICON[method]} size={20} color={ui.c.text} />
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {PAYMENT_METHOD_LABEL[method]}
                </Txt>
                <Txt v="label" color={ui.c.muted}>
                  {busy === method ? tr('لحظة…') : hint}
                </Txt>
              </View>
              <LineIcon name="forward" size={18} color={ui.c.muted} />
            </Press>
          ))
        )}
      </View>
    </Sheet>
  );
}

/** **«انسخ بيانات التحويل»** — النسخُ لا المسح: ثلاثةُ أسطرٍ بزرِّ نسخٍ لكلٍّ (الاسمُ المستعار · المبلغُ بالضبط · مرجعُ TAXO)، واسمُ الكابتن
 *  كما يراه البنك فيطابقه الراكبُ قبل أن يرسل. ولا «افتح تطبيق بنكي» — لا قائمةَ بنوكٍ في الشيفرة. */
function CopySheet({ item, onClose }: { item: RiderUnconfirmedItem; onClose: () => void }) {
  const ui = useUi();
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = (value: string | null, key: string) => {
    if (!value) return;
    copyText(value);
    setCopied(key);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 2_000);
  };

  const rows: { key: string; label: string; value: string | null }[] = [
    { key: 'alias', label: tr('الاسم المستعار للكابتن'), value: item.cliq_alias },
    { key: 'amount', label: tr('المبلغ بالضبط ({0})', { 0: currencyLabel(item.currency) }), value: item.amount },
    { key: 'reference', label: tr('مرجع TAXO (اكتبه في ملاحظة الحوالة)'), value: item.cliq_reference },
  ];

  return (
    <Sheet open onClose={onClose} title={tr('بيانات التحويل')} testID="uc-copy-sheet">
      <View style={styles.sheet}>
        <Txt v="body" color={ui.c.muted}>
          {tr('انسخ كلَّ سطرٍ ثمّ الصقه في تطبيق بنكك — والمرجعَ في ملاحظة الحوالة.')}
        </Txt>
        {rows.map((row) => (
          <Press
            key={row.key}
            testID={`uc-copy-${row.key}`}
            label={`${tr('نسخ')}: ${row.label}`}
            disabled={!row.value}
            onPress={() => copy(row.value, row.key)}
            style={[styles.option, { backgroundColor: ui.c.sunken }]}
          >
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.muted}>
                {row.label}
              </Txt>
              <Txt color={ui.c.text} style={styles.copyValue}>
                {row.value ?? '—'}
              </Txt>
            </View>
            <Txt v="label" color={copied === row.key ? ui.c.success : ui.c.accentText} style={styles.strong}>
              {copied === row.key ? tr('نُسخ') : tr('نسخ')}
            </Txt>
          </Press>
        ))}
        {/* التحقّقُ الحقيقيُّ اسمُ المستفيد في بنكه — به يعرف أن المالَ يذهب إلى كابتنه */}
        {item.captain_name ? (
          <View style={[styles.callout, { backgroundColor: ui.c.sunken }]}>
            <LineIcon name="check" size={18} color={ui.c.success} />
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {`${tr('ستظهر في بنكك باسم:')} ${item.captain_name}`}
              </Txt>
              <Txt v="label" color={ui.c.muted}>
                {tr('طابِق الاسمَ قبل أن ترسل — اسمٌ غيرُه يعني أن الحوالةَ لا تذهب إلى كابتن رحلتك.')}
              </Txt>
            </View>
          </View>
        ) : null}
        <Button testID="uc-copy-close" label={tr('إغلاق')} kind="ink" size="md" onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** **شريطُ الرئيسيّة** — صغيرٌ في أعلاها، ولا يُرسم إلا بشرطه: الحدُّ بالأحمر (لمستُه تفتح الصفحة) · ما بيده «تأكيدٌ ينتظرك» (لمستُه
 *  تفتح الصفحة) · وإلا فما بيد غيره — سطرٌ يُقرأ لا زرّ: «…بانتظار تأكيد الكابتن. لا يلزمك شيء». */
export function UnconfirmedStrip({ data, onOpen }: { data: RiderUnconfirmed | null; onOpen: () => void }) {
  const ui = useUi();
  if (!data || data.items.length === 0) return null;
  const today = startOfToday();

  if (data.blocked) {
    return (
      <Press testID="home-unconfirmed" label={LIMIT_TEXT} onPress={onOpen} style={[styles.strip, { backgroundColor: ui.c.dangerSoft }]}>
        <LineIcon name="alert" size={20} color={ui.c.danger} />
        <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
          {LIMIT_TEXT}
        </Txt>
        <LineIcon name="forward" size={18} color={ui.c.danger} />
      </Press>
    );
  }

  const waiting = data.items.filter(needsRider);
  if (waiting.length > 0) {
    return (
      <Press testID="home-unconfirmed" label={tr('تأكيدٌ ينتظرك')} onPress={onOpen} style={[styles.strip, { backgroundColor: ui.c.warningSoft }]}>
        <LineIcon name="cash" size={20} color={ui.c.warning} />
        <View style={styles.grow}>
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {tr('تأكيدٌ ينتظرك')}
          </Txt>
          <Txt v="label" color={ui.c.muted}>
            {ridesLine(waiting.length)}
          </Txt>
        </View>
        <LineIcon name="forward" size={18} color={ui.c.warning} />
      </Press>
    );
  }

  const first = data.items[0];
  if (!first) return null;
  // نصٌّ صادقٌ في الطرق الثلاث التي يصير بها كليك نزاعاً — ولا يُنسب إلى الكابتن ما لم يقله
  const quiet =
    first.state === 'disputed'
      ? tr('دفعُ هذه الرحلة في نزاعٍ لدى فريق TAXO — يفصل فيه، ولا يلزمك شيء')
      : first.method === 'cash' && first.declared_at
        ? `${tr('أقررتَ بالتسليم')} ${when(first.declared_at, today)} ${tr('— بانتظار تأكيد الكابتن.')} ${tr('لا يلزمك شيء')}`
        : `${tr('بانتظار تأكيد الكابتن.')} ${tr('لا يلزمك شيء')}`;
  return (
    <View style={[styles.strip, { backgroundColor: ui.c.sunken }]} testID="home-unconfirmed-quiet" accessibilityRole="text">
      <LineIcon name={first.state === 'disputed' ? 'alert' : 'history'} size={20} color={ui.c.muted} />
      <Txt v="label" color={ui.c.muted} style={styles.grow}>
        {quiet}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.lg, paddingBottom: space.section },
  list: { gap: space.lg },
  foot: { paddingHorizontal: space.page, paddingTop: space.md },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.lg },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  amount: { fontFamily: fonts.num, fontSize: 34, lineHeight: 44 },
  amountCur: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  method: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  callout: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  pair: { flexDirection: 'row', gap: space.md },
  strong: { fontFamily: fonts.bold },
  sheet: { gap: space.lg, paddingBottom: space.md },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.lg, paddingHorizontal: space.lg },
  copyValue: { fontFamily: fonts.num, fontSize: 17, lineHeight: 24 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
});
