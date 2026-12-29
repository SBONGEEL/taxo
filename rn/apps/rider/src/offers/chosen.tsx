// **العرضُ الذي ضغطه الراكب يمشي معه** (أمرُ المالك ٢٩/١٢، `design/OWNER-2026-12-29-OFFERS-PAGE-ORDER.md`): من «عروضي» إلى البحث فالخريطة
// فالتذكرة، ويبقى ظاهراً ولو رجع خطوة — حتى يُطلب المشوار أو يزيله بيده.
//
// - لم يختر شيئاً (`null`) ⇐ كما كان: الرحلةُ المجّانيّة أوّلاً لمن هي له، وإلا الأكبرُ تلقائيّاً.
// - اختار عرضاً ⇐ هو وحدَه، ولا تُستهلك معه الرحلةُ المجّانيّة.
// - أزال العرض (`NO_OFFER`) ⇐ لا مجّانيّةَ على هذا الطلب.
//
// **ولا مبلغَ يُحسب هنا** (§١٤): القيمةُ وما يُدفع من التقدير (`chosen_offer`).

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, Press, Sheet, Skeleton, Txt, useUi } from '@taxo/ui';

import { getMyRiderOffers, type MyRiderOffers } from '@/api/endpoints';
import type { ChosenOffer } from '@/api/types';
import { digits, currencyLabel, formatAmount, formatMoney } from '@/lib/utils';

import { chosenOffer as words } from '../owner-texts';

export type OfferItem = MyRiderOffers['offers'][number];

/** بطاقةُ «رحلة مجانية علينا» بين العروض (`first_ride.CARD_KEY` في الخلفية) */
export const FREE_RIDE = 'free_ride';
export const RIDE_FOR_OTHER = 'ride_for_other';
export const INVITE_FRIEND = 'invite_friend';
export const STAMP_CARD = 'stamp_card';
const NO_OFFER = '';

export interface Chosen {
  key: string;
  label: string;
  /** «20٪ حتى 1 د.أ» — كما في كعب تذكرته */
  worth: string;
}

interface Value {
  chosen: Chosen | null;
  choose: (next: Chosen | null) => void;
  /** أزاله بيده — فلا مجّانيّةَ تتقدّم على هذا الطلب */
  removed: boolean;
  remove: () => void;
  /** بطاقةُ «احجز لغيرك» بلا عرض — تُفتح ورقةُ «لشخص آخر» مع التذكرة القادمة */
  forOther: boolean;
  askForOther: (on: boolean) => void;
  /** بطاقةُ «احجز لموعد» — يُفتح الموعدُ نفسُه مع التذكرة القادمة لا قائمةُ الرحلات (أمرُ المالك ٢٩/١٢) */
  later: boolean;
  askLater: (on: boolean) => void;
}

const Context = createContext<Value>({ chosen: null, choose: () => undefined, removed: false, remove: () => undefined, forOther: false, askForOther: () => undefined, later: false, askLater: () => undefined });

export function ChosenOfferProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Chosen | null>(null);
  const [forOther, askForOther] = useState(false);
  const [later, askLater] = useState(false);
  const value = useMemo<Value>(
    () => ({
      chosen: state === null || state.key === NO_OFFER ? null : state,
      choose: setState,
      removed: state !== null && state.key === NO_OFFER,
      remove: () => setState({ key: NO_OFFER, label: '', worth: '' }),
      forOther,
      askForOther,
      later,
      askLater,
    }),
    [state, forOther, later],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useChosenOffer = () => useContext(Context);

/** **قيمةُ العرض وحدُّه** — «20٪» أو المبلغ، و«حتى …» إن كان له سقف */
export function worthOf(offer: Pick<OfferItem, 'discount_type' | 'discount_value' | 'max_discount'>, currency: string | undefined): string {
  const big = offer.discount_type === 'percent' ? `${digits(String(Number(offer.discount_value)))}٪` : formatMoney(offer.discount_value, currency);
  return offer.max_discount ? `${big} ${words.upTo(formatMoney(offer.max_discount, currency))}` : big;
}

export const chosenOf = (offer: OfferItem, currency: string | undefined): Chosen => ({ key: offer.key ?? '', label: offer.label, worth: worthOf(offer, currency) });

/** **أيُطلب به مشوارٌ الآن؟** — الدعوةُ مكانُها المشاركة، وبطاقةُ الأختام حين تمتلئ وحدَها، والشارةُ ليست خصماً */
export function orderable(offer: OfferItem): boolean {
  if (!offer.key || offer.badge || offer.key === INVITE_FRIEND || (offer.state ?? 'available') !== 'available') return false;
  if (offer.key === STAMP_CARD) return Boolean(offer.progress && offer.progress.done >= offer.progress.need);
  return true;
}

/** **شريطُ العرض** — اسمُه وقيمتُه، و«تغيير» حيث يُغيَّر، وعلامةُ الإزالة */
export function OfferBar({ onChange, name, worth, onRemove }: { onChange?: () => void; name?: string; worth?: string; onRemove?: () => void }) {
  const ui = useUi();
  const { chosen, remove } = useChosenOffer();
  const label = name ?? chosen?.label;
  if (!label) return null;
  const value = worth ?? chosen?.worth ?? '';
  return (
    <View style={[styles.bar, { backgroundColor: ui.c.brand }]} testID="offer-bar">
      <LineIcon name="offers" size={18} color={ui.c.onBrand} />
      <View style={styles.grow}>
        <Txt color={ui.c.onBrand} numberOfLines={1} style={styles.name} testID="offer-bar-name">
          {label}
        </Txt>
        {value ? (
          <Txt color={ui.c.onBrand} numberOfLines={1} style={styles.worth}>
            {value}
          </Txt>
        ) : null}
      </View>
      {onChange ? (
        <Press testID="offer-bar-change" onPress={onChange} label={words.change()} style={styles.change}>
          <Txt color={ui.c.onBrand} style={styles.changeText}>
            {words.change()}
          </Txt>
        </Press>
      ) : null}
      <Press testID="offer-bar-remove" onPress={onRemove ?? remove} label={words.remove()} style={styles.close}>
        <LineIcon name="close" size={18} color={ui.c.onBrand} />
      </Press>
    </View>
  );
}

function Line({ label, amount, currency, minus = false, tone }: { label: string; amount: string; currency: string; minus?: boolean; tone: string }) {
  return (
    <View style={styles.row}>
      <Txt color={tone} style={styles.rowText}>
        {label}
      </Txt>
      <Txt color={tone} style={styles.rowText}>
        {`‪${minus ? '−' : ''}${formatAmount(amount, currency)}‬ ${currencyLabel(currency)}`}
      </Txt>
    </View>
  );
}

/**
 * **قبل التأكيد**: السعرُ، وقيمةُ العرض، وما سيدفعه — أو السببُ بجملةٍ وعرضٌ آخر ينطبق.
 * **وما يُحسم عند قبول كابتنٍ مشاركٍ يُقال كذلك**: لا يُعرض رقمٌ مؤكَّداً وقد يُرفع.
 */
export function ChosenQuote({ verdict, fare, due, currency, onOther, onFree }: { verdict: ChosenOffer; fare: string; due: string | null; currency: string; onOther: (next: Chosen) => void; /** رحلتُه المجّانيّةُ تنطبق هنا — هي أوّلُ ما يُقترح */ onFree?: () => void }) {
  const ui = useUi();
  if (!verdict.applies || verdict.discount === null || due === null) {
    const other = verdict.other;
    return (
      <View style={[styles.card, styles.cardBody, { backgroundColor: ui.c.warningSoft, borderColor: ui.c.line }]} testID="offer-reason" accessibilityRole="alert">
        <Txt style={styles.reason} testID="offer-reason-text">
          {verdict.reason ?? words.notHere()}
        </Txt>
        <Txt color={ui.c.muted} style={styles.fine}>
          {words.without()}
        </Txt>
        {onFree ? (
          <Button testID="offer-other-free" label={words.useFree()} kind="soft" size="md" onPress={onFree} />
        ) : other && other.discount !== null ? (
          <Button
            testID="offer-other"
            label={words.useOther(other.title ?? '', formatMoney(other.discount, currency))}
            kind="soft"
            size="md"
            onPress={() => onOther({ key: other.key, label: other.title ?? '', worth: worthOf({ discount_type: other.discount_type ?? 'fixed', discount_value: other.discount_value ?? '0', max_discount: other.max_discount }, currency) })}
          />
        ) : null}
      </View>
    );
  }
  return (
    <View style={[styles.card, styles.cardBody, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="offer-quote">
      <Line label={words.fare()} amount={fare} currency={currency} tone={ui.c.muted} />
      <Line label={words.value()} amount={verdict.discount} currency={currency} minus tone={ui.c.success} />
      <View style={[styles.tear, { borderColor: ui.c.line }]} />
      <View style={styles.row}>
        <Txt style={styles.due}>{words.youPay()}</Txt>
        <Txt style={styles.dueAmount} testID="offer-due">
          {`‪${formatAmount(due, currency)}‬ ${currencyLabel(currency)}`}
        </Txt>
      </View>
      {verdict.on_accept ? (
        <Txt color={ui.c.muted} style={styles.fine} testID="offer-on-accept">
          {words.onAccept(formatMoney(fare, currency))}
        </Txt>
      ) : null}
    </View>
  );
}

/** **تغييرُ العرض من صفحة الطلب** — ما هو متاحٌ له الآن، و«بلا عرض» */
export function OfferPicker({ open, onClose, currency, selected, onPick, onNone }: { open: boolean; onClose: () => void; currency: string | undefined; selected: string | null; onPick: (next: Chosen) => void; onNone: () => void }) {
  const ui = useUi();
  const [items, setItems] = useState<OfferItem[] | null>(null);
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    getMyRiderOffers()
      .then((data) => setItems(data.offers.filter(orderable)))
      .catch(() => setFailed(true));
  };
  if (open && !asked) {
    setAsked(true);
    load();
  }
  if (!open && asked) setAsked(false);
  return (
    <Sheet open={open} onClose={onClose} title={words.pickTitle()} testID="offer-picker">
      <View style={styles.list}>
        {failed ? <Button testID="offer-picker-retry" label={words.retry()} kind="soft" size="md" onPress={load} /> : items === null ? <Skeleton height={64} round={radius.field} /> : null}
        {(items ?? []).map((offer) => {
          const on = offer.key === selected;
          return (
            <Press
              key={offer.key}
              testID={`offer-pick-${offer.key}`}
              selected={on}
              label={offer.label}
              onPress={() => {
                onPick(chosenOf(offer, currency));
                onClose();
              }}
              style={[styles.option, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : 'transparent' }]}
            >
              <View style={styles.grow}>
                <Txt style={styles.name}>{offer.label}</Txt>
                <Txt color={ui.c.muted} style={styles.worth}>
                  {worthOf(offer, currency)}
                </Txt>
              </View>
              {on ? <LineIcon name="check" size={20} color={ui.c.accent} /> : null}
            </Press>
          );
        })}
        <Press
          testID="offer-pick-none"
          selected={selected === null}
          label={words.none()}
          onPress={() => {
            onNone();
            onClose();
          }}
          style={[styles.option, { backgroundColor: ui.c.sunken, borderColor: selected === null ? ui.c.accent : 'transparent' }]}
        >
          <Txt style={[styles.name, styles.grow]}>{words.none()}</Txt>
        </Press>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingStart: space.lg, paddingEnd: 4, paddingVertical: 6, minHeight: 52 },
  name: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 23 },
  worth: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20 },
  change: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md },
  changeText: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 21, textDecorationLine: 'underline' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.card, borderWidth: 1, marginTop: space.lg },
  cardBody: { paddingHorizontal: space.xl, paddingVertical: space.lg, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  rowText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21 },
  tear: { borderTopWidth: 1.5, borderStyle: 'dashed', marginVertical: 6 },
  due: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 26 },
  dueAmount: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 38 },
  fine: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20 },
  reason: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 23 },
  list: { gap: space.md },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, borderWidth: 1.5, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 56 },
});
