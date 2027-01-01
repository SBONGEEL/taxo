// **متابعةُ الرحلة** — حالتا `search` و`found` في لوحة ج، وما بعدهما حتى تُطوى الرحلة:
//   · البحث (`.cps`): كبسولةُ حبرٍ فيها الرادار و«نبحث عن أقرب كابتن…» وتحته الفئةُ والسعر، و«إلغاء»، وخطُّ تحميلٍ عند قاعها.
//   · وُجد (`.fd`): الكابتنُ بتقييمه ومركبته ولوحتها، صندوقُ الدقائق، مسارُ اقترابه بسيّارته، ثمّ اتصال · رسالة · مشاركة، و«إلغاء الرحلة».
//   · الخاتمة: خبرٌ يُقرأ مرّةً ثمّ يُطوى (`closeOutcome`).
//
// **المنطقُ منقول**: الإلغاءُ وأسبابُه ونصُّ تأكيده من `useTrackingSheet` وشاشة المتابعة الحاليّة حرفاً، والمشاركةُ `shareRide`،
// ودقائقُ الاقتراب `useApproachMinutes` (مسارُ الاقتراب من الخادم مرّةً، والباقي من موضع الكابتن المبثوث).

import { useEffect, useRef, useState } from 'react';
import { useCancelFees } from '../cancel-fee';
import { captainsBusy, searching } from '../owner-texts';
import { FarCaptain } from './FarCaptain';
import { useSearchState, useWereBusy } from './nearby-told';
import { searchLeft, searchSeconds, useSearchElapsed } from './search-time';
import { useAppState } from '../state';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { elevation, fonts, radius, roundEstimate, space } from '@taxo/core';
import { ApproachTrack, Button, Face, InkSurface, LineIcon, Press, Sheet, Txt, useUi } from '@taxo/ui';

import { api } from '@/api/client';
import { getRideDriverStats, getRideOfferNote, getRidePayments } from '@/api/endpoints';
import type { Ride, RideOfferNote, RidePayments } from '@/api/types';
import { CANCELLABLE, shareRide, useTrackingSheet } from '@/components/ride/useTrackingSheet';
import { useApproachMinutes } from '@/lib/arrival';
import { useBubbleAction } from '@/lib/bubble-actions';
import { isFirstRide, nothingDue } from '@/lib/first-ride';
import { tr } from '@/lib/i18n';
import { RIDE_STATUS_LABEL, VEHICLE_LABEL } from '@/lib/labels';
import type { DriverPing } from '@/lib/ride';
import { DISPLAY_LOCALE, digits, displayDecimals, formatMoney } from '@/lib/utils';
import { useWomenService } from '@/lib/women';
import { carKey } from '@/taxo2/cars';

import { TripExtras } from './Extras';
import { FirstRideBusy } from './FirstRide';
import { RideCode } from './RideCode';
import { WomenNoCaptain, isWomenRide, womenApproachTitle } from './Women';

const INK = '#14161A';

interface Props {
  ride: Ride;
  ping: DriverPing | null;
  /** أُلغيت — تُسأل الحالةُ من الخادم */
  onChanged: () => void;
  /** ظهر تحت الشاشة ما يُضغط (سعرُ الوجهة الجديدة، أزرارُ الطوارئ) */
  onGrow?: () => void;
  /** طيُّ الخاتمة والعودةُ إلى الرئيسيّة */
  onClose: () => void;
  /** «اطلب من جديد» بعد إلغاء الكابتن أو تعذّر إيجاده — إلى التذكرة بالنقطتين نفسِهما */
  onRetry: () => void;
  /** «الانتقال إلى الدفع» بعد رحلةٍ اكتملت */
  onPay: () => void;
  /** رحلةٌ أولى دفعتها TAXO كلَّها — إلى التقييم مباشرةً: لا شيءَ يُدفع */
  onRate: () => void;
  /** **الرحلةُ الأولى من جديد** حين «الكباتن مشغولون» — بالعرض، أو مدفوعةً والعرضُ باقٍ */
  onRepeatFirst: (free: boolean) => Promise<void>;
  /** «العب وأنت تنتظر» — في البحث وحدَه */
  onPlay?: () => void;
  onCall?: () => void;
  onMessage: () => void;
  /** رسائلُ الكابتن التي لم تُقرأ بعد — عدّادٌ على زرّ «رسالة» وحدَه، ولا شيءَ يُفتح من تلقاء نفسه */
  unreadMessages?: number;
  /** **«اطلبي رحلة عادية»** بعد طلب كابتنةٍ لم يجد كابتنة — طلبٌ جديدٌ بـ«أي كابتن» */
  onAcceptAnyDriver: () => Promise<void>;
  /** **«انتظري، نوسّع البحث»** — وبلا هذا الفعل لا يُعرض الخيار */
  onWidenSearch?: () => Promise<void>;
  /** خطأُ الطلب الجديد من الغلاف الذي يرسله */
  retryError: string | null;
}

/** **ما يُقال عن خصم مشواره** (`useRideOfferNote`) — يُقرأ ثانيةً كلّما تغيّرت حالُه: القبولُ يؤكّد الخصمَ أو يرفعه */
function useRideOfferNote(rideId: string, status: string, fare: string): RideOfferNote | null {
  const [note, setNote] = useState<RideOfferNote | null>(null);
  useEffect(() => {
    let alive = true;
    getRideOfferNote(rideId)
      .then((answer) => {
        if (alive) setNote(answer.note);
      })
      .catch(() => {
        if (alive) setNote(null);
      });
    return () => {
      alive = false;
    };
    // **والسعرُ مفتاح**: عُدّلت الوجهةُ فتغيّر التقدير ⇐ يُجلب «بلا الخصم» الجديد (قِيس على هواوي 2243: الخادمُ 2.582 والشاشةُ 2.06)
  }, [fare, rideId, status]);
  return note;
}

/** **أدُفعت الرحلةُ المنتهية؟** — يُسأل الخادمُ كلَّ خمس ثوانٍ والخاتمةُ مفتوحة (أمرُ الجودة ٢٩/١٢: أكّد الكابتنُ الاستلامَ ووصل الراكبَ «اكتمل دفع رحلتك»،
 *  وبقي زرُّه «الانتقال إلى الدفع») */
function useSettled(rideId: string, ask: boolean): { paid: boolean; due: string | null } {
  const [state, setState] = useState<RidePayments | null>(null);
  const settled = state?.settlement === 'settled';
  useEffect(() => {
    if (!ask || settled) return undefined;
    let alive = true;
    const read = () => {
      getRidePayments(rideId)
        .then((answer) => {
          if (alive) setState(answer);
        })
        .catch(() => undefined);
    };
    read();
    const timer = setInterval(read, 5_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [rideId, ask, settled]);
  // **ما يسلّمه بيده هو الدفعةُ المفتوحة** لا الأجرةُ كلُّها: المشتركةُ أجرتُها 1 وعليه 0.85 (S21 وهواوي ٢٩/١٢). ومن الخادم كما وصل
  const open = state?.payments.find((row) => row.status === 'pending') ?? null;
  const due = settled || state === null ? null : (open?.amount ?? state.outstanding);
  return { paid: settled, due: due !== null && due !== state?.final_fare && Number(due) > 0 ? due : null };
}

export function Tracking({ ride, ping, onChanged, onGrow, onClose, onRetry, onPay, onRate, onRepeatFirst, onPlay, onCall, onMessage, unreadMessages = 0, onAcceptAnyDriver, onWidenSearch, retryError }: Props) {
  const ui = useUi();
  const women = useWomenService();
  const t = useTrackingSheet({ ride, onChanged });
  const base = searchSeconds(useAppState().country, ride.search_widened);
  const fees = useCancelFees();
  // **أُبلغ كباتنُ قريبون** ⇒ البحثُ امتدّ لهم، والعدّادُ يقول ما بقي فعلاً
  const { toldUntil, far, withCaptain, settleFar } = useSearchState(ride.id, t.searching);
  const wereBusy = useWereBusy(ride.id, ride.status === 'no_driver_found');
  const jordan = ride.country_code === 'JO';
  const [stretched, setStretched] = useState(0);
  const elapsed = useSearchElapsed(ride, t.searching, Math.max(base, stretched));
  const total = Math.max(base, stretched);
  const elapsedNow = useRef(elapsed);
  elapsedNow.current = elapsed;
  useEffect(() => {
    if (toldUntil !== null) setStretched(Math.round(elapsedNow.current + (toldUntil - Date.now()) / 1000));
  }, [toldUntil]);
  // **زرّا الفقاعة والودجة** (`TrackingT2`): الإلغاءُ يفتح ورقتَه بتأكيدها ورسمها — لا يُلغي؛ والمشاركةُ زرُّها نفسُه
  useBubbleAction('cancel_ride', () => t.setConfirming(true), CANCELLABLE.has(ride.status));
  useBubbleAction('share_ride', () => void shareRide(ride, null));
  const category = VEHICLE_LABEL[ride.vehicle_category] ?? ride.vehicle_category;
  // **التقديرُ كما سيدفعه** — ما يعرضه التطبيقُ الحاليّ (`TrackingT2 → estimateShown`): ما يبقى عليه من الرحلة الأولى إن وُجد، وإلا تقديرُ
  // الخادم المقرَّب (`rider_estimate`). قِيس على S21 (2079): التذكرةُ قالت 2.24 والبحثُ قال 2.234 لأنّه قرأ `estimated_fare` الخام.
  // **ولا وعدَ بخصمٍ قبل القبول**: عرضٌ معلَّقٌ حتى يقبل كابتنٌ مشارك ⇐ التقديرُ بلا خصمه (`fare_without`) وسطرٌ يقول متى يُطبَّق.
  // قِيس على S21 (2201): التذكرةُ قالت 4.13 والبحثُ قال 3.31 — وعدٌ لم يقله الخادم.
  const offerNote = useRideOfferNote(ride.id, ride.status, ride.estimated_fare);
  const { paid, due } = useSettled(ride.id, ride.status === 'completed');
  const estimate = ride.due_amount ?? (offerNote?.pending_until_accept && offerNote.fare_without ? offerNote.fare_without : ride.rider_estimate);
  const fare = formatMoney(ride.final_fare ?? estimate, ride.currency);
  const offerLine = !offerNote
    ? null
    : offerNote.confirmed
      ? tr('«{0}» مطبَّق — نحو {1}', { 0: offerNote.title, 1: formatMoney(roundEstimate(offerNote.estimate, displayDecimals(ride.currency)), ride.currency) })
      : offerNote.pending_until_accept
        ? tr('«{0}»: الخصم يُطبَّق عند قبول كابتنٍ مشارك', { 0: offerNote.title })
        : tr('«{0}» مطبَّق على مشوارك', { 0: offerNote.title });

  const confirmText = t.afterAccept
    ? ride.status === 'arrived'
      ? fees
        ? tr('الكابتن عندك — قد تُطبَّق رسوم إلغاء.')
        : ui.pick('الكابتن عندك. هل تريد إلغاء الرحلة؟', 'Le capitaine est là. Annuler la course ?')
      : fees
        ? tr('الكابتن في طريقه إليك — قد تُطبَّق رسوم إلغاء.')
        : ui.pick('الكابتن في طريقه إليك. هل تريد إلغاء الرحلة؟', 'Le capitaine est en route vers vous. Annuler la course ?')
    : searching.cancelText(searchLeft(total - elapsed));

  const sheet = (
    <Sheet open={t.confirming} onClose={() => t.setConfirming(false)} title={t.afterAccept ? ui.pick('إلغاء الرحلة', 'Annuler la course') : searching.cancelTitle()} testID="trip-cancel-sheet">
      <View style={styles.sheetList}>
        <Txt style={styles.confirmText} testID="trip-cancel-text">
          {confirmText}
        </Txt>
        {t.afterAccept ? (
          <View style={styles.reasons}>
            {t.reasons.map((option) => {
              const on = t.reason?.label === option.label;
              return (
                <Press
                  key={option.label}
                  onPress={() => t.setReason(option)}
                  label={option.label}
                  selected={on}
                  style={[styles.reason, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : 'transparent' }]}
                >
                  <Txt numberOfLines={2} style={styles.reasonText}>
                    {option.label}
                  </Txt>
                </Press>
              );
            })}
            {t.reason?.code === 'gender_mismatch' ? (
              <Txt color={ui.c.muted} style={styles.reasonNote}>
                {fees
                  ? tr('بلا رسوم إلغاء على أيٍّ من الطرفين. ويُسجَّل بلاغٌ على الحساب الآخر، وتكرارُ البلاغات يوسم الحساب للمراجعة.')
                  : ui.pick('يُسجَّل بلاغٌ على الحساب الآخر، وتكرارُ البلاغات يوسم الحساب للمراجعة.', 'Un signalement est enregistré sur l’autre compte, et des signalements répétés le marquent pour vérification.')}
              </Txt>
            ) : null}
          </View>
        ) : null}
        {t.afterAccept ? (
          <>
            <Button testID="trip-cancel-yes" label={tr('نعم، ألغِ الرحلة')} kind="danger" size="md" busy={t.busy} onPress={t.cancel} />
            <Button testID="trip-cancel-no" label={tr('تراجع')} kind="ghost" size="md" onPress={() => t.setConfirming(false)} />
          </>
        ) : (
          <>
            <Button testID="trip-cancel-no" label={searching.keep()} kind="primary" size="md" onPress={() => t.setConfirming(false)} />
            <Button testID="trip-cancel-yes" label={searching.cancel()} kind="soft" size="md" busy={t.busy} onPress={t.cancel} />
          </>
        )}
      </View>
    </Sheet>
  );

  const offer = offerLine ? (
    <View style={[styles.offer, { backgroundColor: ui.c.surface, elevation: elevation.card }]} testID="trip-offer-note">
      <LineIcon name="offers" size={18} color={ui.c.accent} />
      <Txt style={styles.offerText}>{offerLine}</Txt>
    </View>
  ) : null;

  const error = t.error ? (
    <Txt color={ui.c.danger} style={styles.error} testID="trip-cancel-error">
      {t.error}
    </Txt>
  ) : null;

  if (t.searching) {
    return (
      <View testID="trip-search">
        <View style={[styles.capsule, { elevation: elevation.raised, borderColor: ui.c.inkBorder }]}>
          <InkSurface id="taxo-search" />
          <Radar />
          <View style={styles.capsuleText}>
            <Txt color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={styles.capsuleMain} testID="trip-search-line">
              {withCaptain ? ui.pick('طلبك أمام كابتن الآن. ننتظر ردّه', 'Un capitaine voit votre demande') : toldUntil !== null ? ui.pick('نبلّغ كباتن قريبين منك الآن', 'Nous informons des capitaines proches') : searchLine(elapsed, isWomenRide(ride))}
            </Txt>
            <Txt color="rgba(255,255,255,0.72)" numberOfLines={1} style={styles.capsuleSub} testID="trip-search-fare">
              {`${category} · ${fare}`}
            </Txt>
          </View>
          <Press testID="trip-search-cancel" onPress={() => t.setConfirming(true)} label={ui.pick('إلغاء البحث', 'Annuler la recherche')} style={styles.capsuleCancel}>
            <Txt color="#FFFFFF" style={styles.capsuleCancelText}>
              {ui.pick('إلغاء', 'Annuler')}
            </Txt>
          </Press>
          <SearchLine part={elapsed / total} />
        </View>
        {/* **كم يستمرّ، وماذا يفعل** — ما لا يُقال يُقرأ «عالق»: قِيس على الإنتاج، عشرةٌ من اثني عشر ألغوا قبل 36 ثانية */}
        <View style={[styles.wait, { backgroundColor: ui.c.surface, elevation: elevation.card }]} testID="trip-search-wait">
          <View style={styles.waitRow}>
            <Txt style={[styles.waitTitle, styles.grow]}>{searching.upTo(searchLeft(total))}</Txt>
            <Txt color={ui.c.accentText} style={styles.waitLeft} testID="trip-search-left">
              {searching.left(searchLeft(total - elapsed))}
            </Txt>
          </View>
          <Txt color={ui.c.muted} style={styles.waitText}>
            {searching.leave()}
          </Txt>
          {onPlay ? <Button testID="trip-search-play" label={ui.pick('العب وأنت تنتظر', 'Jouer en attendant')} kind="soft" size="md" onPress={onPlay} /> : null}
        </View>
        {offer}
        <TripExtras ride={ride} onChanged={onChanged} onGrow={onGrow} />
        {error}
        {sheet}
        <FarCaptain rideId={ride.id} ask={t.confirming ? null : far} onSettled={settleFar} onChanged={onChanged} />
      </View>
    );
  }

  // **لا كابتنة قريبة**: لطلب «كابتنة» انتهى بلا كابتنة، حيث الخدمةُ مفتوحة — والخيارُ لها، ولا شيءَ آليّ (`OutcomeT2`)
  // **وللرحلة العاديّة وحدَها هنا**: الطردُ والساعاتُ لا يُعادان بنقطتيهما (المستلمُ والساعاتُ لا يُنسخان، وطلبٌ بلاهما رحلةٌ عاديّةٌ
  // صامتة) وورقتاهما لم تُبنيا في هذه النسخة — فلهما الخاتمةُ العاديّة حتى تُبنيا
  if (ride.status === 'no_driver_found' && isWomenRide(ride) && women.enabled && ride.ride_type === 'standard') {
    return <WomenNoCaptain onDismiss={onClose} onAcceptAnyDriver={onAcceptAnyDriver} onWidenSearch={onWidenSearch} error={retryError} />;
  }

  if (ride.status === 'no_driver_found' && isFirstRide(ride)) {
    return <FirstRideBusy ride={ride} onRepeat={onRepeatFirst} onClose={onClose} error={retryError} />;
  }

  // **لا شيءَ على الراكب** ⇒ لا «الانتقال إلى الدفع»: خبرٌ وتقييم
  const covered = ride.status === 'completed' && isFirstRide(ride) && nothingDue(ride.due_amount);

  if (ride.status === 'completed' || ride.status === 'cancelled_by_rider' || ride.status === 'cancelled_by_driver' || ride.status === 'no_driver_found') {
    const again = ride.status === 'cancelled_by_driver' || ride.status === 'no_driver_found';
    const unserved = ride.status === 'no_driver_found';
    const title = unserved ? captainsBusy.title(wereBusy, jordan) : RIDE_STATUS_LABEL[ride.status];
    // الخاتمةُ كما في التطبيق الحاليّ (`OutcomeT2`): المكتملةُ بأجرتها النهائيّة ثمّ «الانتقال إلى الدفع»، وغيرُها بسببها إن كُتب
    const body = unserved ? captainsBusy.body(wereBusy, jordan) : covered ? `${tr('رحلة مجانية علينا')} — ${tr('لا شيء عليك في هذه الرحلة')}` : ride.status === 'completed' ? due !== null
            ? ui.pick(`المطلوب منك ${formatMoney(due, ride.currency)} · الأجرة ${fare} قبل الخصم`, `À payer ${formatMoney(due, ride.currency)} · course ${fare} avant remise`)
            : `${tr('الأجرة النهائية')} · ${fare}${paid ? ` · ${ui.pick('تمّ الدفع', 'payée')}` : ''}`
          : (ride.cancelled_reason ?? tr('يمكنك طلب رحلة جديدة الآن.'));
    return (
      <View testID="trip-outcome">
        <View style={[styles.outcome, { backgroundColor: ui.c.surface, elevation: elevation.card }]}>
          <View style={[styles.outcomeIcon, { backgroundColor: ride.status === 'completed' ? ui.c.successSoft : ui.c.sunken }]}>
            <LineIcon name={ride.status === 'completed' ? 'check' : 'alert'} size={24} color={ride.status === 'completed' ? ui.c.success : ui.c.muted} />
          </View>
          <Txt v="title" style={styles.center} testID="trip-outcome-title">
            {title}
          </Txt>
          {body ? (
            <Txt color={ui.c.muted} style={styles.center} testID="trip-outcome-body">
              {body}
            </Txt>
          ) : null}
        </View>
        <View style={styles.outcomeButtons}>
          {covered || paid ? (
            <Button testID="trip-outcome-rate" label={tr('قيّم رحلتك')} kind="primary" size="md" onPress={onRate} />
          ) : ride.status === 'completed' ? (
            <Button testID="trip-outcome-pay" label={tr('الانتقال إلى الدفع')} kind="primary" size="md" onPress={onPay} />
          ) : null}
          {again ? <Button testID="trip-outcome-again" label={ui.pick('اطلب من جديد', 'Commander à nouveau')} kind="primary" size="md" onPress={onRetry} /> : null}
          <Button
            testID="trip-outcome-done"
            label={ride.status === 'completed' && !paid ? tr('لاحقاً') : tr('حسناً')}
            kind={again || ride.status === 'completed' ? 'ghost' : 'primary'}
            size="md"
            onPress={onClose}
          />
        </View>
      </View>
    );
  }

  return (
    <View testID="trip-found">
      <Found ride={ride} ping={ping} />
      <RideCode ride={ride} />
      {/* `.b3{gap:8;margin-top:10}` و`.bt{height:52;radius:18;font:14/700}` — والأوّلُ بلون النصّ (`.bt.pri`) */}
      <View style={styles.buttons}>
        <Press testID="trip-call" disabled={!onCall} onPress={onCall} label={ui.pick('اتصال بالكابتن', 'Appeler le chauffeur')} outerStyle={styles.grow} style={[styles.button, { backgroundColor: ui.c.text, opacity: onCall ? 1 : 0.45 }]}>
          <LineIcon name="phone" size={18} color={ui.c.ground} />
          <Txt color={ui.c.ground} numberOfLines={1} style={styles.buttonText}>
            {ui.pick('اتصال', 'Appeler')}
          </Txt>
        </Press>
        <Press testID="trip-message" onPress={onMessage} label={ui.pick('رسالة للكابتن', 'Message au chauffeur')} outerStyle={styles.grow} style={[styles.button, { backgroundColor: ui.c.surface, elevation: elevation.card }]}>
          <Txt numberOfLines={1} style={styles.buttonText}>
            {ui.pick('رسالة', 'Message')}
          </Txt>
          {unreadMessages > 0 ? (
            <View style={[styles.unread, { backgroundColor: ui.c.brand }]} testID="trip-message-unread">
              <Txt color={ui.c.onBrand} maxFontSizeMultiplier={1.1} style={styles.unreadText}>
                {unreadMessages > 9 ? '+9' : String(unreadMessages)}
              </Txt>
            </View>
          ) : null}
        </Press>
        <Press
          testID="trip-share"
          onPress={() => {
            void shareRide(ride, null);
          }}
          label={ui.pick('مشاركة الرحلة', 'Partager la course')}
          outerStyle={styles.grow}
          style={[styles.button, { backgroundColor: ui.c.surface, elevation: elevation.card }]}
        >
          <Txt numberOfLines={1} style={styles.buttonText}>
            {ui.pick('مشاركة', 'Partager')}
          </Txt>
        </Press>
      </View>
      {offer}
      <TripExtras ride={ride} onChanged={onChanged} onGrow={onGrow} />
      {CANCELLABLE.has(ride.status) ? (
        <Press testID="trip-cancel" onPress={() => t.setConfirming(true)} label={ui.pick('إلغاء الرحلة', 'Annuler la course')} style={styles.link}>
          <Txt color={ui.c.muted} style={styles.linkText}>
            {fees ? tr('إلغاء الرحلة · قد تُطبَّق رسوم') : ui.pick('إلغاء الرحلة', 'Annuler la course')}
          </Txt>
        </Press>
      ) : null}
      {error}
      {sheet}
    </View>
  );
}

function ridesLabel(count: number): string {
  if (count === 1) return tr('رحلة واحدة');
  if (count === 2) return tr('رحلتان');
  const tail = count % 100;
  return `${new Intl.NumberFormat(DISPLAY_LOCALE).format(count)} ${tail >= 3 && tail <= 10 ? tr('رحلات') : tr('رحلة')}`;
}

/** بطاقةُ الكابتن — `.fd` */
function Found({ ride, ping }: { ride: Ride; ping: DriverPing | null }) {
  const ui = useUi();
  const driver = ride.driver;
  const vehicle = driver?.vehicle ?? null;
  const heading = ride.status === 'accepted';
  const minutes = useApproachMinutes(ride, ping);
  const first = (driver?.name ?? '').trim().split(/\s+/)[0] ?? '';
  // ما أكمله من رحلات — ولا يُرسم صفرٌ لكابتنٍ في أوّل رحلاته
  const [driverRides, setDriverRides] = useState(0);
  useEffect(() => {
    let alive = true;
    getRideDriverStats(ride.id)
      .then((stats) => {
        if (alive) setDriverRides(stats.completed_rides);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [ride.id]);
  const badges = [
    driver?.founder_number ? tr('كابتن مؤسِّس #{0}', { 0: digits(String(driver.founder_number)) }) : null,
    driver?.ambassador ? tr('سفير TAXO') : null,
    driverRides > 0 ? ridesLabel(driverRides) : null,
  ].filter(Boolean);
  const car = vehicle ? carKey('', vehicle.category) : null;

  // ——— المسار: يمتلئ بقدر ما قُطع من دقائق الاقتراب — من أوّل رقمٍ وصل إلى الصفر؛ وعند الوصول يكتمل
  const progress = useRef(new Animated.Value(0)).current;
  const started = useRef<{ id: string; minutes: number } | null>(null);
  // في الرحلة نفسِها: ما مضى من وقتها على مدّتها المقدَّرة من الخادم — عرضٌ لا حساب (لا سعرَ ولا وعدَ يُبنى عليه)، ويتحرّك كلَّ ربع دقيقة
  const riding = ride.status === 'in_progress' || ride.status === 'at_stop';
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!riding) return;
    const timer = setInterval(() => setTick((value) => value + 1), 15_000);
    return () => clearInterval(timer);
  }, [riding]);
  useEffect(() => {
    let to = 0;
    if (riding) {
      const total = Math.max(1, Number(ride.duration_min) || 1) * 60_000;
      const passed = ride.started_at ? Date.now() - Date.parse(ride.started_at) : 0;
      to = Math.min(0.94, Math.max(0.04, passed / total));
    } else if (!heading) {
      to = 1;
    } else if (minutes !== null) {
      if (started.current === null || started.current.id !== ride.id || minutes > started.current.minutes) started.current = { id: ride.id, minutes };
      to = Math.min(0.92, Math.max(0.06, 1 - minutes / Math.max(1, started.current.minutes)));
    }
    const run = Animated.timing(progress, { toValue: to, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [heading, riding, tick, minutes, progress, ride.id, ride.duration_min, ride.started_at]);

  // رحلةُ الخدمة النسائيّة: الكابتنةُ مؤكَّدةٌ أنثى (طلبُ «كابتنة» لا يُسنَد إلا لكابتنةٍ ثبّت المشرفُ جنسَها) — فعنوانُها مؤنّثٌ كما في الأصل
  const womenRide = isWomenRide(ride);
  const line =
    womenRide && (ride.status === 'accepted' || ride.status === 'arrived')
      ? womenApproachTitle(ride.status === 'arrived')
      : ride.status === 'accepted'
      ? ui.pick(`${first} في الطريق إليك`, `${first} arrive`)
      : ride.status === 'arrived'
        ? // بلا فعلٍ يُذكَّر أو يؤنَّث: الخادمُ لا يرسل جنسَ الكابتن مع الرحلة، فـ«هناء وصل» خطأ
          ui.pick(`${first} بانتظارك عند نقطة الانطلاق`, `${first} vous attend au point de départ`)
        : ui.pick('في الطريق إلى وجهتك', 'En route vers votre destination');
  const rating = driver && Number(driver.rating_avg) > 0 ? digits(Number(driver.rating_avg).toFixed(1)) : null;
  const sub = vehicle ? [womenRide ? tr('كابتنة موثّقة') : null, VEHICLE_LABEL[vehicle.category] ?? null, vehicle.color].filter(Boolean).join(' · ') : womenRide ? tr('كابتنة موثّقة') : null;

  return (
    <View style={[styles.found, { elevation: elevation.raised, borderColor: ui.c.inkBorder }]} testID="trip-captain">
      <InkSurface id="taxo-found" />
      <View style={styles.foundRow}>
        {/* وجهُ الكابتن من باب الرحلة — ليعرف الراكبُ من يصعد معه */}
        <Face id={ride.id} load={() => api.blob(`/rides/${ride.id}/driver/photo`)} name={driver?.name} size={52} background={ui.c.brand} color={ui.c.onBrand} testID="trip-captain-face" />
        <View style={styles.foundText}>
          <View style={styles.nameRow}>
            <Txt color="#FFFFFF" numberOfLines={1} style={styles.name} testID="trip-captain-name">
              {driver?.name ?? ''}
            </Txt>
            {rating ? (
              <View style={styles.rate} accessibilityLabel={ui.pick(`التقييم ${rating}`, `Note ${rating}`)}>
                <LineIcon name="star" size={10} color={ui.c.inkAccentSoft} filled />
                <Txt color={ui.c.inkAccentSoft} style={styles.rateText}>
                  {rating}
                </Txt>
              </View>
            ) : null}
          </View>
          {badges.length > 0 ? (
            <Txt color={ui.c.inkAccentSoft} numberOfLines={1} style={styles.vehicle} testID="trip-captain-badges">
              {badges.join(' · ')}
            </Txt>
          ) : null}
          <View style={styles.vehicleRow}>
            {sub ? (
              <Txt color="rgba(255,255,255,0.74)" numberOfLines={1} style={styles.vehicle} testID="trip-captain-car">
                {sub}
              </Txt>
            ) : null}
            {vehicle?.plate_number ? (
              <View style={styles.plate}>
                <Txt color={INK} style={styles.plateText} testID="trip-captain-plate">
                  {vehicle.plate_number}
                </Txt>
              </View>
            ) : null}
          </View>
        </View>
        {heading && minutes !== null ? (
          <View style={[styles.eta, { backgroundColor: ui.c.brand }]} testID="trip-eta-box" accessibilityLabel={ui.pick(`يصل خلال ${minutes} دقائق`, `Arrive dans ${minutes} min`)}>
            <Txt color={ui.c.onBrand} style={styles.etaNum}>
              {digits(String(minutes))}
            </Txt>
            <Txt color={ui.c.onBrand} style={styles.etaUnit}>
              {ui.pick('د', 'min')}
            </Txt>
          </View>
        ) : null}
      </View>
      <View style={styles.track}>
        <ApproachTrack progress={progress} car={car} testID="trip-track" />
      </View>
      <View style={styles.trackLine}>
        <Txt color="rgba(255,255,255,0.74)" numberOfLines={1} style={styles.trackText} testID="trip-captain-line">
          {line}
        </Txt>
        <Txt color="rgba(255,255,255,0.74)" numberOfLines={1} style={styles.trackText}>
          {ride.status === 'in_progress' || ride.status === 'at_stop' ? ui.pick('الوجهة', 'Destination') : tr('نقطة الانطلاق')}
        </Txt>
      </View>
    </View>
  );
}

/** الرادار — `.rdr`: قوسٌ برتقاليٌّ يدور حول نقطة (`v3spin 1.6s linear infinite`) */
function Radar() {
  const ui = useUi();
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);
  return (
    <View style={[styles.radar, { backgroundColor: ui.c.brandSoft, borderColor: ui.c.brandGlow }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.radarArc, { borderTopColor: ui.c.brand }, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]} />
      <View style={[styles.radarDot, { backgroundColor: ui.c.brand }]} />
    </View>
  );
}

/** ما يُقال في الكبسولة — يتبدّل بما يجري فعلاً على الخادم: عرضٌ على الأقرب، ثمّ من بعده */
function searchLine(elapsed: number, woman: boolean): string {
  if (elapsed < 15) return woman ? searching.firstWoman() : searching.first();
  if (elapsed < 60) return woman ? searching.stillWoman() : searching.still();
  return searching.late();
}

/** **خطُّ ما مضى من البحث** — كان خطّاً يدور بلا نهاية */
function SearchLine({ part }: { part: number }) {
  const ui = useUi();
  return (
    <View style={styles.lineTrack} pointerEvents="none">
      <View style={[styles.lineBar, { backgroundColor: ui.c.brand, width: `${Math.round(Math.min(1, Math.max(0.02, part)) * 100)}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  offer: { marginTop: 10, borderRadius: radius.field, paddingVertical: space.lg, paddingHorizontal: space.xl, flexDirection: 'row', alignItems: 'center', gap: 8 },
  wait: { marginTop: 10, borderRadius: radius.field, paddingVertical: space.lg, paddingHorizontal: space.xl, gap: 2 },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  waitTitle: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 21 },
  waitLeft: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 19 },
  waitText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20 },
  offerText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  // `.cps{margin-top:6;height:76;radius:38;gap:12;padding-inline:8}`
  capsule: { marginTop: 6, height: 76, borderRadius: 38, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8 },
  // `.rdr{width:60;height:60;background:rgba(240,90,40,.16);inset 0 0 0 1.5px rgba(240,90,40,.5)}` ونقطتُه `inset:23`
  radar: { width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radarArc: { position: 'absolute', width: 54, height: 54, borderRadius: 27, borderWidth: 4, borderColor: 'transparent' },
  radarDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 0 },
  capsuleText: { flex: 1, minWidth: 0 },
  capsuleMain: { fontFamily: fonts.bold, fontSize: 15.5, lineHeight: 21 },
  capsuleSub: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  // `.cpx{height:44;padding:0 16;radius:22;background:rgba(255,255,255,.14);font:13/700}`
  capsuleCancel: { height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  capsuleCancelText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  lineTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, overflow: 'hidden' },
  lineBar: { position: 'absolute', start: 0, top: 0, bottom: 0, borderRadius: 2 },
  // `.fd{radius:28;padding:14;margin-top:6}` و`.fdr{gap:10}`
  found: { marginTop: 6, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', padding: 14 },
  foundRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // `.av{46×46;background:#F05A28;color:#14161A;font:18/700}`
  foundText: { flex: 1, minWidth: 0, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, flexShrink: 1 },
  // `.rate{height:18;padding:0 6;radius:9;background:rgba(255,255,255,.13);font:10/600;color:#FFB48F}`
  rate: { height: 18, paddingHorizontal: 6, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.13)', flexDirection: 'row', alignItems: 'center', gap: 3 },
  rateText: { fontFamily: fonts.semibold, fontSize: 10, lineHeight: 14 },
  vehicleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  vehicle: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 16, flexShrink: 1 },
  // `.plate{font-size:10;padding:2 7;radius:6;background:#fff;color:#14161A}`
  plate: { paddingVertical: 2, paddingHorizontal: 7, borderRadius: 6, backgroundColor: '#FFFFFF' },
  plateText: { fontFamily: fonts.num, fontSize: 10, lineHeight: 14 },
  // `.etb{height:50;padding:0 14;radius:18;background:#F05A28;color:#14161A}` ورقمُه 22
  eta: { height: 50, paddingHorizontal: 14, borderRadius: 18, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 3, paddingTop: 10 },
  etaNum: { fontFamily: fonts.num, fontSize: 22, lineHeight: 28 },
  etaUnit: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 17 },
  // `.trk{height:30;margin-top:12}` و`.trc{margin-top:2;font-size:11.5}`
  track: { marginTop: 12 },
  trackLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 2 },
  trackText: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 16, flexShrink: 1 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 10 },
  button: { height: 52, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6 },
  buttonText: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  unread: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  unreadText: { fontFamily: fonts.num, fontSize: 11.5, lineHeight: 16 },
  // `.lnk{height:36;font:12.5/600;color:var(--mu)}`
  link: { height: 36, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  linkText: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  error: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18, marginTop: 6, textAlign: 'center' },
  sheetList: { gap: space.md, paddingBottom: space.md },
  confirmText: { fontFamily: fonts.semibold, fontSize: 14.5, lineHeight: 22 },
  reasons: { gap: space.sm },
  reason: { minHeight: 48, borderRadius: radius.field, borderWidth: 2, justifyContent: 'center', paddingHorizontal: space.xl, paddingVertical: space.md },
  reasonText: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 20 },
  reasonNote: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  outcome: { marginTop: 6, borderRadius: 28, padding: space.section, alignItems: 'center', gap: space.md },
  outcomeIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  outcomeButtons: { gap: space.md, marginTop: 10 },
});
