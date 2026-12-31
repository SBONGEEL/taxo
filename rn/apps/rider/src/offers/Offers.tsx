// **«عروضي»** (`/offers` — قسمٌ في الشريط) بمنطق `screens/t2/RiderOffersT2.tsx` ونصوصِها حرفاً: **كلُّ عرضٍ تذكرة** — القيمةُ كبيرةٌ في كعبها،
// والاسمُ والحالُ (متاح · ينتهي قريباً · قادم · مستعمل · منتهٍ) والمدّةُ في جسمها، وزرُّ الاستعمال أو نسخُ الرمز، وشرطُ الحدّ سطرٌ هادئٌ في أسفلها.
// و«بطاقةُ الأختام» أختامٌ تمتلئ، وإدخالُ رمز الخصم في أعلى الصفحة. **والترتيب**: المتاحُ الآن · مزايا حسابك · القادم · المستعملُ والمنتهي (مطويّاً).
//
// **لا حسابَ هنا**: الأرقامُ والحالُ والتقدّمُ كما تصل من `GET /rider-offers`، وعرضٌ بلا قيمةٍ مضبوطةٍ لا يصل أصلاً. ورمزُ الخصم يُحفظ لمشوارك
// القادم بـ`lib/promo` المنقولةِ حرفاً ويُتحقَّق منه في تأكيد الطلب على الخادم.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copyText, fonts, radius, space, useRetry } from '@taxo/core';
import { StatusScrim, Button, LineIcon, type LineName, Press, Skeleton, Txt, useBarClearance, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getMyRiderOffers, registerWomenInterest, type MyRiderOffers } from '@/api/endpoints';
import { MINUTES, RIDES, countOf } from '@/lib/arabic-count';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { peekPendingPromo, savePendingPromo, usePromoCodes } from '@/lib/promo';
import { useSession } from '@/lib/session';
import { DISPLAY_LOCALE, digits, formatMoney } from '@/lib/utils';

import { chosenOffer as words } from '../owner-texts';
import { RIDE_FOR_OTHER, chosenOf, orderable, type Chosen } from './chosen';
import { InviteGoalCard, type InviteOffer, useInviteGoals } from './InviteGoal';

type Offer = MyRiderOffers['offers'][number];
type Coupon = MyRiderOffers['coupons'][number];
type State = 'available' | 'soon' | 'upcoming' | 'used' | 'ended';

/** شارةُ «راكب مميّز» من لوحة العروض — تُرسم في بطاقة الحال مع تقدّمه، لا بطاقةً ثانية */
const DISTINGUISHED = 'distinguished_rider';
/** «سجّلي اهتمامكِ» — بطاقتُها بزرّها، لا سطراً ثانياً من اللوحة */
const WOMEN_INTEREST = 'women_interest';
const STAMP_CARD = 'stamp_card';
const FIRST_TWO = 'first_two_rides';
/** **«ينتهي قريباً»** حين يبقى أقلُّ من ثلاثة أيّام */
const SOON_MS = 3 * 24 * 60 * 60 * 1000;

function hasAnything(data: MyRiderOffers | null): boolean {
  return (
    data !== null &&
    (data.premium ||
      data.offers.length > 0 ||
      (data.later?.length ?? 0) > 0 ||
      data.coupons.length > 0 ||
      data.premium_after_rides !== null ||
      Boolean(data.women_interest_open))
  );
}

function dayMonth(iso: string): string {
  return digits(new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' }));
}

function ended(iso: string | null | undefined, now: number): boolean {
  return Boolean(iso) && new Date(iso as string).getTime() <= now;
}

/** **حالُ العرض** — من الخادم (`state`)، و«ينتهي قريباً» حين يبقى أقلُّ من ثلاثة أيّام */
function stateOf(offer: Pick<Offer, 'state' | 'ends_at'>, now: number): State {
  const state = offer.state ?? (ended(offer.ends_at, now) ? 'ended' : 'available');
  if (state === 'available' && offer.ends_at && new Date(offer.ends_at).getTime() - now < SOON_MS) return 'soon';
  return state;
}

/**
 * **زرُّ كلِّ عرضٍ إلى حيث يُستعمل** — الدعوةُ إلى صفحة الدعوات، وما سواها إلى الطلب **والعرضُ معه** (أمرُ المالك ٢٩/١٢). و`null` لما لا
 * يُضغط: بطاقةُ أختامٍ لم تمتلئ.
 */
function offerAction(offer: Offer): { label: string; to: string | null } | null {
  if (offer.key === 'invite_friend') return { label: tr('ادعُ صديقاً'), to: '/account/referrals' };
  if (!orderable(offer)) return null;
  return { label: offer.key === RIDE_FOR_OTHER ? tr('اطلب لشخصٍ آخر') : tr('اطلب مشواراً'), to: null };
}

/** **القيمةُ في كعب التذكرة** — «20٪» أو المبلغُ بعملة السوق، وسقفُها تحتها */
function stubOf(offer: Offer, currency: string | undefined): { big: string; small: string | null } {
  const big = offer.discount_type === 'percent' ? `${digits(String(Number(offer.discount_value)))}٪` : formatMoney(offer.discount_value, currency);
  return { big, small: offer.max_discount ? tr('حتى {0}', { 0: formatMoney(offer.max_discount, currency) }) : null };
}

function Pill({ state, startsAt, endsAt }: { state: State; startsAt?: string | null; endsAt?: string | null }) {
  const ui = useUi();
  const soon = state === 'soon' && Boolean(endsAt);
  const muted = state === 'upcoming' || state === 'used' || state === 'ended';
  const text = soon
    ? tr('ينتهي {0}', { 0: dayMonth(endsAt as string) })
    : state === 'upcoming'
      ? startsAt
        ? tr('يبدأ {0}', { 0: dayMonth(startsAt) })
        : tr('لم يبدأ بعد')
      : state === 'used'
        ? tr('مستعمل')
        : state === 'ended'
          ? tr('منتهٍ')
          : tr('متاح');
  return (
    <View style={[styles.pill, { backgroundColor: soon ? ui.c.warningSoft : muted ? ui.c.sunken : ui.c.successSoft }]}>
      <Txt v="caption" color={soon ? ui.c.warning : muted ? ui.c.muted : ui.c.success} style={styles.strong}>
        {text}
      </Txt>
    </View>
  );
}

function TextPill({ text, ok }: { text: string; ok: boolean }) {
  const ui = useUi();
  return (
    <View style={[styles.pill, { backgroundColor: ok ? ui.c.successSoft : ui.c.sunken }]}>
      <Txt v="caption" color={ok ? ui.c.success : ui.c.muted} style={styles.strong}>
        {text}
      </Txt>
    </View>
  );
}

function CopyCode({ code, testID }: { code: string; testID: string }) {
  const ui = useUi();
  const [copied, setCopied] = useState(false);
  return (
    <View style={[styles.copyRow, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]}>
      <Txt v="label" color={ui.c.text} style={[styles.grow, styles.code]} testID={`${testID}-code`}>
        {code}
      </Txt>
      <Button
        testID={`${testID}-copy`}
        kind="soft"
        size="sm"
        icon={copied ? 'check' : undefined}
        label={copied ? tr('نُسخ') : tr('نسخ')}
        onPress={() => {
          if (copyText(code)) setCopied(true);
        }}
      />
    </View>
  );
}

/** **«الشروط»** — مطويّةٌ حتى تُلمس */
function Rules({ text, testID }: { text: string; testID: string }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.gapSm}>
      <Press testID={testID} label={tr('الشروط')} onPress={() => setOpen((was) => !was)} style={styles.rulesHead}>
        <Txt v="caption" color={ui.c.muted} style={styles.strong}>
          {tr('الشروط')}
        </Txt>
        <LineIcon name="chevrons" size={14} color={ui.c.muted} />
      </Press>
      {open ? (
        <Txt v="caption" color={ui.c.muted} testID={`${testID}-text`}>
          {text}
        </Txt>
      ) : null}
    </View>
  );
}

/** **الأختام** — كلُّ مشوارٍ مكتملٍ ختمٌ ممتلئ، والأخيرُ هديّةُ الخصم */
function Stamps({ done, need }: { done: number; need: number }) {
  const ui = useUi();
  const shown = Math.min(need, 10);
  return (
    <View style={styles.gapSm} testID="offer-stamps">
      <View style={styles.stamps} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: need, now: done }}>
        {Array.from({ length: shown }, (_, index) => {
          const on = index < done;
          return (
            <View key={index} style={[styles.stamp, { backgroundColor: on ? ui.c.accent : ui.c.sunken, borderColor: on ? ui.c.accent : ui.c.line }]}>
              {on ? (
                <LineIcon name="check" size={14} color={ui.c.onAccent} />
              ) : (
                <Txt v="caption" color={ui.c.muted} style={styles.num}>
                  {digits(String(index + 1))}
                </Txt>
              )}
            </View>
          );
        })}
        <View style={[styles.stamp, { backgroundColor: ui.c.sunken, borderColor: ui.c.accent }]}>
          <LineIcon name="heart" size={14} color={ui.c.accentText} />
        </View>
      </View>
      <Txt v="caption" color={ui.c.text} testID="offer-stamps-text">
        {done >= need
          ? tr('{0} من {1} — مشوارُك القادم بخصم', { 0: digits(String(done)), 1: digits(String(need)) })
          : tr('{0} من {1} — بقي {2} للخصم', { 0: digits(String(done)), 1: digits(String(need)), 2: countOf(need - done, RIDES, true) })}
      </Txt>
    </View>
  );
}

function Meta({ icon, text }: { icon: LineName; text: string }) {
  const ui = useUi();
  return (
    <View style={styles.meta}>
      <LineIcon name={icon} size={14} color={ui.c.muted} />
      <Txt v="caption" color={ui.c.muted}>
        {text}
      </Txt>
    </View>
  );
}

function Floor({ text }: { text: string }) {
  const ui = useUi();
  return (
    <View style={styles.floor}>
      <LineIcon name="help" size={14} color={ui.c.muted} />
      <Txt v="caption" color={ui.c.muted} style={styles.grow}>
        {text}
      </Txt>
    </View>
  );
}

function OfferTicket({ offer, currency, now, index, onGo, onUse }: { offer: Offer; currency: string | undefined; now: number; index: number; onGo: (to: string, title: string) => void; onUse: (chosen: Chosen) => void }) {
  const ui = useUi();
  const state = stateOf(offer, now);
  const live = state === 'available' || state === 'soon';
  const action = offerAction(offer);
  const stub = stubOf(offer, currency);
  const progress = offer.progress ?? null;
  const subtitle = offer.subtitle && offer.subtitle !== offer.rules ? offer.subtitle : null;
  const duration =
    offer.key === STAMP_CARD
      ? tr('يتجدّد كلَّ شهر')
      : offer.ends_at && live
        ? tr('حتى {0}', { 0: dayMonth(offer.ends_at) })
        : state === 'ended' && offer.ends_at
          ? tr('انتهى {0}', { 0: dayMonth(offer.ends_at) })
          : live
            ? tr('بلا موعد انتهاء')
            : null;
  const id = `offer-${offer.key ?? index}`;
  return (
    <View style={[styles.ticket, { backgroundColor: ui.c.surface, borderColor: ui.c.line, opacity: live ? 1 : 0.6 }]} testID={id} accessibilityHint={state}>
      <View style={[styles.stub, { backgroundColor: live ? ui.c.accent : ui.c.sunken }]}>
        <Txt v="title" color={live ? ui.c.onAccent : ui.c.muted} center style={styles.big} testID={`${id}-value`}>
          {stub.big}
        </Txt>
        {stub.small ? (
          <Txt v="caption" color={live ? ui.c.onAccent : ui.c.muted} center>
            {stub.small}
          </Txt>
        ) : null}
      </View>
      <View style={styles.body}>
        <View style={styles.top}>
          <View style={styles.grow}>
            <Txt v="label" color={ui.c.text} style={styles.strong} testID={`${id}-title`}>
              {offer.label}
            </Txt>
            {subtitle ? (
              <Txt v="caption" color={ui.c.muted}>
                {subtitle}
              </Txt>
            ) : null}
          </View>
          <Pill state={state} startsAt={offer.starts_at} endsAt={offer.ends_at} />
        </View>
        {live && progress && offer.key === STAMP_CARD ? <Stamps done={progress.done} need={progress.need} /> : null}
        {live && progress && offer.key === FIRST_TWO ? (
          <Txt v="caption" color={ui.c.text}>
            {words.ridesLeft(countOf(Math.max(0, progress.need - progress.done), RIDES))}
          </Txt>
        ) : null}
        <View style={styles.metas}>
          {duration ? <Meta icon="calendar" text={duration} /> : null}
          {live ? <Meta icon="check" text={offer.on_accept ? tr('عند قبول كابتنٍ مشارك') : tr('يُطبَّق تلقائيّاً')} /> : null}
        </View>
        {live && offer.code ? <CopyCode code={offer.code} testID={id} /> : null}
        {live && action ? <Button testID={`${id}-go`} label={action.label} kind="soft" size="md" onPress={() => (action.to === null ? onUse(chosenOf(offer, currency)) : onGo(action.to, action.label))} /> : null}
        {offer.rules ? <Rules text={offer.rules} testID={`${id}-rules`} /> : null}
        {/* شرطُ الحدّ ظاهرٌ بلطف — من لوحة العروض، ولا يُرسم حيث لا حدّ */}
        {offer.min_fare_terms && state !== 'used' && state !== 'ended' ? <Floor text={offer.min_fare_terms} /> : null}
      </View>
    </View>
  );
}

function CouponTicket({ coupon, now }: { coupon: Coupon; now: number }) {
  const ui = useUi();
  const done = ended(coupon.valid_until, now);
  const soon = !done && coupon.valid_until !== null && new Date(coupon.valid_until).getTime() - now < SOON_MS;
  const id = `coupon-${coupon.id}`;
  return (
    <View style={[styles.ticket, { backgroundColor: ui.c.surface, borderColor: ui.c.line, opacity: done ? 0.6 : 1 }]} testID={id}>
      <View style={[styles.stub, { backgroundColor: ui.c.sunken }]}>
        <LineIcon name="note" size={22} color={ui.c.text} />
        <Txt v="caption" color={ui.c.text} center numberOfLines={2}>
          {coupon.shop_name}
        </Txt>
      </View>
      <View style={styles.body}>
        <View style={styles.top}>
          <View style={styles.grow}>
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {coupon.title}
            </Txt>
            <Txt v="caption" color={ui.c.muted}>
              {`${coupon.shop_name}${coupon.shop_area ? ` · ${coupon.shop_area}` : ''}`}
            </Txt>
          </View>
          <Pill state={done ? 'ended' : soon ? 'soon' : 'available'} endsAt={coupon.valid_until} />
        </View>
        {coupon.details ? (
          <Txt v="caption" color={ui.c.muted}>
            {coupon.details}
          </Txt>
        ) : null}
        {coupon.coupon_code && !done ? <CopyCode code={coupon.coupon_code} testID={id} /> : null}
        <Floor text={`${tr('الخصمُ على المحلّ لا على TAXO.')}${coupon.valid_until && !done ? ` · ${tr('حتى {0}', { 0: dayMonth(coupon.valid_until) })}` : ''}`} />
      </View>
    </View>
  );
}

function PerkCard({ testID, icon, title, sub, pill, children }: { testID: string; icon: LineName; title: string; sub?: string | null; pill?: React.ReactNode; children?: React.ReactNode }) {
  const ui = useUi();
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={testID}>
      <View style={styles.top}>
        <View style={[styles.tile, { backgroundColor: ui.c.successSoft }]}>
          <LineIcon name={icon} size={18} color={ui.c.success} />
        </View>
        <View style={styles.grow}>
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {title}
          </Txt>
          {sub ? (
            <Txt v="caption" color={ui.c.muted}>
              {sub}
            </Txt>
          ) : null}
        </View>
        {pill}
      </View>
      {children}
    </View>
  );
}

/** **«راكب مميّز»** — حالُه وتقدّمُه وشرطُه في بطاقةٍ واحدة */
function PremiumCard({ data, board }: { data: MyRiderOffers; board: Offer | undefined }) {
  const ui = useUi();
  const need = data.premium_after_rides;
  const done = data.completed_rides;
  const share = need ? Math.min(100, Math.round((done / need) * 100)) : 100;
  return (
    <PerkCard
      testID="offers-premium"
      icon="star"
      title={board?.label ?? tr('راكب مميّز')}
      sub={board?.subtitle ?? tr('أولويّةٌ في المطابقة مع الكباتن.')}
      pill={<TextPill ok={data.premium} text={data.premium ? tr('مفعّلة') : tr('قيد التقدّم')} />}
    >
      {!data.premium && need !== null ? (
        <>
          <View style={[styles.track, { backgroundColor: ui.c.sunken }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: need, now: Math.min(done, need) }}>
            <View style={[styles.fill, { backgroundColor: ui.c.accent, width: `${share}%` }]} />
          </View>
          <Txt v="caption" color={ui.c.text} testID="offers-premium-progress">
            {tr('بعد {0} مكتملة — أكملت {1}', { 0: countOf(need, RIDES, true), 1: digits(String(done)) })}
          </Txt>
        </>
      ) : null}
      {board?.rules ? <Rules text={board.rules} testID="offers-premium-rules" /> : null}
    </PerkCard>
  );
}

/** **«سجّلي اهتمامكِ بكابتنة»** — والخدمةُ «قريباً»؛ يصلها إشعارٌ حين تعمل */
function WomenInterest({ registered }: { registered: boolean }) {
  const [done, setDone] = useState(registered);
  const [busy, setBusy] = useState(false);
  return (
    <PerkCard
      testID="offers-women-interest"
      icon="heart"
      title={tr('سجّلي اهتمامكِ بكابتنة')}
      sub={tr('خدمةُ الكابتنة لم تبدأ بعد — نُخبركِ حين تبدأ.')}
      pill={done ? <TextPill ok text={tr('مسجَّلة')} /> : undefined}
    >
      {done ? null : (
        <Button
          testID="offers-women-interest-go"
          label={tr('سجّليني')}
          kind="soft"
          size="md"
          busy={busy}
          disabled={busy}
          onPress={() => {
            if (busy) return;
            setBusy(true);
            registerWomenInterest()
              .then(() => setDone(true))
              .catch(() => undefined)
              .finally(() => setBusy(false));
          }}
        />
      )}
    </PerkCard>
  );
}

/** **«عندك رمز خصم؟»** — يُحفظ لمشوارك القادم ويُطبَّق في تأكيد الطلب بتحقّق الخادم (`lib/promo.ts`) */
function CodeBox() {
  const ui = useUi();
  const [code, setCode] = useState(() => peekPendingPromo() ?? '');
  const [saved, setSaved] = useState(() => Boolean(peekPendingPromo()));
  const clean = code.trim();
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="offers-code">
      <Txt v="label" color={ui.c.text} style={styles.strong}>
        {tr('عندك رمز خصم؟')}
      </Txt>
      <View style={styles.codeRow}>
        <TextInput
          testID="offers-code-input"
          accessibilityLabel={tr('رمز الخصم')}
          placeholder={tr('اكتب الرمز')}
          placeholderTextColor={ui.c.muted}
          value={code}
          maxLength={40}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          onChangeText={(text) => {
            setCode(text.toUpperCase());
            setSaved(false);
          }}
          style={[styles.codeInput, { backgroundColor: ui.c.sunken, color: ui.c.text, borderColor: ui.c.line }]}
        />
        <Button
          testID="offers-code-save"
          kind="primary"
          size="md"
          icon={saved ? 'check' : undefined}
          label={saved ? tr('حُفظ') : tr('احفظ')}
          disabled={clean.length < 2}
          onPress={() => {
            savePendingPromo(clean);
            setSaved(true);
          }}
        />
      </View>
      <Txt v="caption" color={ui.c.muted} testID="offers-code-hint">
        {saved ? tr('سيُطبَّق على مشوارك القادم ويظهر في تأكيد الطلب.') : tr('نحفظه لمشوارك القادم ويُتحقَّق منه في تأكيد الطلب.')}
      </Txt>
    </View>
  );
}

function Section({ title, count }: { title: string; count?: number }) {
  const ui = useUi();
  return (
    <View style={styles.section}>
      <Txt v="label" color={ui.c.text} style={styles.strong}>
        {title}
      </Txt>
      {count ? (
        <View style={[styles.count, { backgroundColor: ui.c.sunken }]}>
          <Txt v="caption" color={ui.c.muted} style={styles.num}>
            {digits(String(count))}
          </Txt>
        </View>
      ) : null}
      <View style={[styles.sectionLine, { backgroundColor: ui.c.line }]} />
    </View>
  );
}

export function Offers({ onPath, onUse, onInviteGoal }: { onPath: (path: string, title: string) => void; onUse: (chosen: Chosen) => void; onInviteGoal: (offer: InviteOffer) => void }) {
  const ui = useUi();
  const clearance = useBarClearance();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<MyRiderOffers | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [closedOpen, setClosedOpen] = useState(false);
  const goals = useInviteGoals(true);
  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    getMyRiderOffers()
      .then(setData)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر تحميلُ العروض')))
      .finally(() => setLoading(false));
  }, []);
  const again = useRetry(error !== null && data === null);
  useEffect(load, [load, again]);

  const { user } = useSession();
  const promoEnabled = usePromoCodes();
  // عملةُ السوق لسقف الخصم («حتى 1 د.أ») — بخانات عرض الدولة كما في المحفظة
  const currency = useCountryConfig(user?.country_code)?.currency ?? undefined;
  const now = Date.now();

  const offers = data?.offers ?? [];
  const board = offers.find((offer) => offer.key === DISTINGUISHED);
  const rest = [...offers, ...(data?.later ?? [])].filter((offer) => offer.key !== DISTINGUISHED && offer.key !== WOMEN_INTEREST);
  const discounts = rest.filter((offer) => !offer.badge);
  const live = discounts.filter((offer) => ['available', 'soon'].includes(stateOf(offer, now)));
  const upcoming = discounts.filter((offer) => stateOf(offer, now) === 'upcoming');
  const closed = discounts.filter((offer) => ['used', 'ended'].includes(stateOf(offer, now)));
  const badges = rest.filter((offer) => offer.badge && ['available', 'soon'].includes(stateOf(offer, now)));
  const coupons = (data?.coupons ?? []).filter((coupon) => !ended(coupon.valid_until, now));
  const closedCoupons = (data?.coupons ?? []).filter((coupon) => ended(coupon.valid_until, now));
  const showPremium = data !== null && (data.premium || data.premium_after_rides !== null || board !== undefined);
  const perks = badges.length + (data?.free_cancel_seconds ? 1 : 0) + (data?.women_interest_open ? 1 : 0) + (showPremium ? 1 : 0);
  const closedCount = closed.length + closedCoupons.length;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-offers">
      <StatusScrim />
      <ScrollView style={styles.grow} contentContainerStyle={[styles.content, { paddingTop: insets.top + space.lg, paddingBottom: clearance + space.section }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Txt v="display" color={ui.c.text} testID="offers-title">
          {tr('عروضي')}
        </Txt>

        {data === null && error ? (
          <>
            <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="offers-error">
              <LineIcon name="alert" size={18} color={ui.c.danger} />
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {error}
              </Txt>
            </View>
            <Button testID="offers-retry" label={tr('أعد المحاولة')} kind="soft" size="md" busy={loading} disabled={loading} onPress={load} />
          </>
        ) : data === null ? (
          <Skeleton height={160} round={radius.card} />
        ) : (
          <>
            <Txt v="label" color={ui.c.muted} testID="offers-intro">
              {words.intro()}
            </Txt>
            {promoEnabled ? <CodeBox /> : null}
            {goals.map((goal) => (
              <InviteGoalCard key={goal.offer} goal={goal} onOpen={() => onInviteGoal(goal.offer)} />
            ))}

            {!hasAnything(data) && goals.length === 0 ? (
              <View style={styles.empty} testID="offers-empty">
                <LineIcon name="empty" size={28} color={ui.c.muted} />
                <Txt v="label" color={ui.c.muted}>
                  {tr('لا عروض الآن.')}
                </Txt>
              </View>
            ) : null}

            {live.length + coupons.length > 0 ? (
              <>
                <Section title={tr('متاحٌ الآن')} count={live.length + coupons.length} />
                {live.map((offer, index) => (
                  <OfferTicket key={offer.key ?? offer.kind + offer.label} offer={offer} currency={currency} now={now} index={index} onGo={onPath} onUse={onUse} />
                ))}
                {coupons.map((coupon) => (
                  <CouponTicket key={coupon.id} coupon={coupon} now={now} />
                ))}
              </>
            ) : null}

            {perks > 0 ? (
              <>
                <Section title={tr('مزايا حسابك')} count={perks} />
                {showPremium ? <PremiumCard data={data} board={board} /> : null}
                {data.free_cancel_seconds ? (
                  <PerkCard
                    testID="offers-free-cancel"
                    icon="history"
                    title={tr('إلغاءٌ مجّانيّ')}
                    sub={tr('خلال {0} من الطلب', { 0: countOf(Math.round(data.free_cancel_seconds / 60), MINUTES, true) })}
                    pill={<TextPill ok text={tr('متاح')} />}
                  />
                ) : null}
                {data.women_interest_open ? <WomenInterest registered={Boolean(data.women_interest_registered)} /> : null}
                {badges.map((offer, index) => (
                  <PerkCard key={offer.key ?? offer.kind + offer.label} testID={`offers-badge-${offer.key ?? index}`} icon="lock" title={offer.label} sub={offer.subtitle} pill={<TextPill ok text={tr('متاح')} />}>
                    {offer.rules ? <Rules text={offer.rules} testID={`offers-badge-${offer.key ?? index}-rules`} /> : null}
                  </PerkCard>
                ))}
              </>
            ) : null}

            {upcoming.length > 0 ? (
              <>
                <Section title={tr('قادم')} count={upcoming.length} />
                {upcoming.map((offer, index) => (
                  <OfferTicket key={offer.key ?? offer.kind + offer.label} offer={offer} currency={currency} now={now} index={index} onGo={onPath} onUse={onUse} />
                ))}
              </>
            ) : null}

            {closedCount > 0 ? (
              <>
                <Press testID="offers-closed-toggle" label={tr('مستعملٌ ومنتهٍ ({0})', { 0: digits(String(closedCount)) })} onPress={() => setClosedOpen((was) => !was)} style={styles.closedHead}>
                  <Txt v="label" color={ui.c.muted} style={[styles.grow, styles.strong]}>
                    {tr('مستعملٌ ومنتهٍ ({0})', { 0: digits(String(closedCount)) })}
                  </Txt>
                  <LineIcon name="chevrons" size={16} color={ui.c.muted} />
                </Press>
                {closedOpen ? (
                  <>
                    {closed.map((offer, index) => (
                      <OfferTicket key={offer.key ?? offer.kind + offer.label} offer={offer} currency={currency} now={now} index={index} onGo={onPath} onUse={onUse} />
                    ))}
                    {closedCoupons.map((coupon) => (
                      <CouponTicket key={coupon.id} coupon={coupon} now={now} />
                    ))}
                  </>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  // أعلى الصفحة كأعلى «المحفظة» — العنوانُ تحت شريط الحالة لا تحته (قِيس على S21 في 2140: كان يلاصقه)
  content: { padding: space.page, paddingTop: space.section, gap: space.xl },
  gapSm: { gap: space.sm },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  code: { fontFamily: fonts.num, textAlign: 'left', writingDirection: 'ltr' },
  ticket: { flexDirection: 'row', borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  stub: { width: 92, alignItems: 'center', justifyContent: 'center', padding: space.md, gap: space.sm },
  big: { fontFamily: fonts.num },
  body: { flex: 1, minWidth: 0, padding: space.lg, gap: space.md },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  pill: { borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 3 },
  metas: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  floor: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  rulesHead: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  copyRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.lg, paddingVertical: space.sm },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stamp: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  codeInput: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.lg, fontFamily: fonts.num, fontSize: 16, textAlign: 'left' },
  section: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  sectionLine: { flex: 1, height: 1 },
  count: { borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 2 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  empty: { alignItems: 'center', gap: space.md, paddingVertical: space.section },
  closedHead: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.md },
});
