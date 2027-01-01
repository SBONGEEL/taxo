// **بطاقةُ الرحلة الجارية** — حالةُ `acc` في لوحة ج («قبلت الطلب»: العنوانُ والدقائقُ ومسارُ الاقتراب و«الملاحة · اتصال · رسالة»)،
// ممدودةً بلغتها نفسِها إلى ما لا ترسمه اللوحة: «بانتظار الراكب» و«الرحلة جارية» وأزرارُها.
//
// **الطورُ وزرُّه وأسبابُ الإلغاء من التطبيق الحاليّ حرفاً** (`components/ActiveRide.tsx → useActiveRide` و`screens/t2/RideT2.tsx`):
// «وصلتُ إلى الراكب» ⇐ «بدء الرحلة» (ورمزُ الرحلة حين يُطلب) ⇐ «إنهاء الرحلة». **الزرُّ يسأل ولا يقرّر** — الحالةُ من ردّ الخادم.
// والإنهاءُ بلمستَين («إنهاء الرحلة» ثمّ «نعم، أنهِ»): لمسةٌ عابرةٌ لا تُنهي رحلة (في الأصل سحبٌ — والمعنى واحد).
//
// **كلُّ مبلغٍ من الخادم كما هو** (`current_fare` وما يليه) — لا رقمَ مالٍ يُحسب هنا.
//
// وما يخصّ نوعَ الرحلة (الطرد · لشخصٍ آخر · بالساعة · التفضيلات) والطوارئُ في `Extras.tsx`.
// والتعليمةُ التالية وتقدّمُ المحطّات في `Guidance.tsx`. **لم يُبنَ بعدُ**: ثمنُ إلغاء الحجز المضمون.

import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, TextInput, View } from 'react-native';
import { elevation, fonts, radius, roundEstimate, space } from '@taxo/core';
import { ApproachTrack, type CarKey, InkSurface, LineIcon, Press, Sheet, Txt, useUi } from '@taxo/ui';

import type { Coordinates, GenderPreference, Ride } from '@/api/types';
import { MINUTES, countOf } from '@/lib/arabic-count';
import { useFeature } from '@/lib/config';
import { metersBetween } from '@/lib/eta';
import { useGuaranteeCancelCost } from '@/lib/guarantees';
import { tr } from '@/lib/i18n';
import type { NextInstruction } from '@/lib/next-instruction';
import { currencyLabel, digits, displayDecimals, formatAmount } from '@/lib/utils';

import type { Approach } from '../home/useCaptainHome';
import type { OfferWhy } from '../offers/log';
import { useAppState } from '../state';
import { StopStrip, TurnStrip } from './Guidance';
import { Emergency, HourlyCash, HourlyStrip, PartyRow, PrefsRow, RefuseParcel, RiderRow } from './Extras';


export interface CancelReason {
  label: string;
  /** المصنَّفُ يُسقط الرسوم ويُدخل بلاغاً — فلا يُترك لنصٍّ حرّ */
  code?: 'gender_mismatch';
  /** سببُه في أعداد اللوحة (SPEC §١٩٣) */
  why?: OfferWhy;
}

const NO_SHOW: CancelReason = { label: tr('الراكب غير موجود') };
/** أسبابُ إلغاء الكابتن */
const CANCEL_REASONS: CancelReason[] = [NO_SHOW, { label: tr('الراكب ليس أنثى — عدم تطابق'), code: 'gender_mismatch' }, { label: tr('سلوك غير لائق') }];

const PHASES = {
  accepted: { title: tr('في الطريق إلى الراكب'), action: tr('وصلتُ إلى الراكب') },
  arrived: { title: tr('بانتظار الراكب'), action: tr('بدء الرحلة') },
  in_progress: { title: tr('الرحلة جارية'), action: tr('إنهاء الرحلة') },
  at_stop: { title: tr('وقوفٌ عند محطة'), action: tr('استئناف الرحلة') },
} as const;
type Phase = keyof typeof PHASES;

/** «أحضر غرضي» — الأطوارُ نفسُها بلغة الغرض */
const FETCH_PHASES: Record<Phase, { title: string; action: string }> = {
  accepted: { title: tr('في الطريق إلى مكان الغرض'), action: tr('وصلتُ إلى مكان الغرض') },
  arrived: { title: tr('بانتظار من يسلّمك الغرض'), action: tr('استلمتُ الغرض — ابدأ') },
  in_progress: { title: tr('في الطريق إلى صاحب الغرض'), action: tr('سلّمتُ الغرض — إنهاء') },
  at_stop: PHASES.at_stop,
};

/** عنوانُ الطور كما يقرؤه الكابتن — للسطر الحيّ في الرئيسيّة أيضاً (`RIDE_STATUS_LABEL` يخاطب الراكب: «الكابتن وصل») */
export function tripPhaseTitle(ride: Ride): string {
  const phases = ride.parcel_fetch ? FETCH_PHASES : PHASES;
  return (phases[ride.status as Phase] ?? phases.accepted).title;
}

interface Props {
  /** التعليمةُ التالية — و`null` لا شريط */
  turn: NextInstruction | null;
  /** موقعُه الآن — لمؤقّت الالتقاط */
  position: Coordinates | null;
  ride: Ride;
  approach: Approach | null;
  /** سيّارتُه من فوق — تسير على مسار الاقتراب */
  car: CarKey;
  busy: boolean;
  error: string | null;
  errorCode: string | null;
  /** تفضيلُ الكابتن الدائم — به وحدَه يظهر سببُ «عدم التطابق» */
  genderPreference: GenderPreference;
  onNavigate: () => void;
  /** يغيب حيث لا مكالمة: المفتاحُ مطفأ، أو لا وصلة */
  onCall?: () => void;
  onMessage: () => void;
  /** رسائلُ الراكب التي لم تُقرأ — عدّادٌ على زرّ «رسالة» وحدَه؛ **لا شيءَ يُفتح على شاشة الكابتن من تلقاء نفسه** */
  unreadMessages?: number;
  onAdvance: (code?: string) => void;
  onCancel: (reason: CancelReason) => void;
  onPause: () => void;
  onArriveStop: (stopId: string) => void;
  onResumeStop: (stopId: string) => void;
  onRefuseParcel: () => void;
}

export function TripCard({ turn, position, ride, approach, car, busy, error, errorCode, genderPreference, onNavigate, onCall, onMessage, unreadMessages = 0, onAdvance, onCancel, onPause, onArriveStop, onResumeStop, onRefuseParcel }: Props) {
  const ui = useUi();
  const phases = ride.parcel_fetch ? FETCH_PHASES : PHASES;
  const phase = phases[ride.status as Phase] ?? phases.accepted;
  const heading = ride.status === 'accepted';
  const riding = ride.status === 'in_progress' || ride.status === 'at_stop';
  // المحطةُ التي يقف عندها الآن، وأوّلُ محطةٍ لم يصلها بعد — «وصلتُ المحطة» يسبق «إنهاء الرحلة»
  const waiting = ride.stops.find((stop) => stop.arrived_at !== null && stop.resumed_at === null);
  const nextStop = ride.stops.find((stop) => stop.arrived_at === null);
  const stopAction = ride.status === 'in_progress' && nextStop !== undefined ? { label: tr('وصلتُ المحطة {0}', { 0: digits(String(nextStop.sequence)) }), stop: nextStop } : null;

  const title = riding ? (ride.dropoff_address ?? tr('الوجهة')) : (ride.pickup_address ?? tr('نقطة الانطلاق'));
  // ——— **ما بقي إلى الراكب من موقعه الآن**: بنسبة ما قُطع من المسافة بين حيث قبل وبين الراكب، على كيلومترات الطريق ودقائقه من الخادم.
  // وكانت الثلاثةُ لا تتبع مكانَه: السيّارةُ تمشي بالساعة وهو واقف، والرقمان على حالهما وهو يقترب (قِيس على S21 ٢٨/١٢)
  const from = approach?.points[0];
  const whole = from ? metersBetween({ lng: from[0], lat: from[1] }, ride.pickup) : 0;
  const left = position && whole > 30 ? Math.min(1, metersBetween(position, ride.pickup) / whole) : 1;
  const kmLeft = approach ? approach.km * left : 0;
  const sub = heading && approach ? ui.pick(`${digits(kmLeft.toFixed(1))} كم إليه`, `à ${kmLeft.toFixed(1)} km`) : null;
  const cur = currencyLabel(ride.currency);

  // ——— مسارُ الاقتراب: يمتلئ بقدر ما قطعه فعلاً، وتنزلق السيّارةُ إلى موضعها الجديد مع كلِّ قراءة
  const progress = useRef(new Animated.Value(0)).current;
  const minutes = approach ? Math.max(1, Math.ceil(approach.minutes * left)) : null;
  const gone = Math.min(0.94, Math.max(0.04, 1 - left));
  useEffect(() => {
    if (!heading) return undefined;
    const run = Animated.timing(progress, { toValue: gone, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [heading, gone, progress, ride.id]);

  // ——— رمزُ الرحلة: عند الوصول لرحلةٍ تطلبه، ولا بدءَ قبل خاناته الأربع؛ ويُمحى إن تبدّلت الرحلة
  const needsCode = ride.status === 'arrived' && ride.start_code_required;
  const [code, setCode] = useState('');
  useEffect(() => setCode(''), [ride.id]);
  const codeError = errorCode === 'start_code_mismatch' || errorCode === 'start_code_locked' ? error : null;

  // ——— الإنهاءُ بلمستَين، والإلغاءُ بأسبابه
  const [ending, setEnding] = useState(false);
  useEffect(() => setEnding(false), [ride.id, ride.status]);
  const [picking, setPicking] = useState(false);
  const [reason, setReason] = useState<CancelReason | null>(null);
  // **ثمنُ الإلغاء قبل تأكيده**: رحلةٌ مضمونةٌ أكّدها ⇒ رسمُها يخرج من محفظته
  const cancelCost = useGuaranteeCancelCost(ride.id, ride.scheduled_for !== null, picking);
  const pickupTimer = useFeature(useAppState().user?.country_code, 'pickup_wait_timer');
  // رسومُ الإلغاء متوقّفةٌ ⇐ لا يُقال عنها شيء (أمرُ المالك ٣١/١٢)
  const fees = useFeature(useAppState().user?.country_code, 'cancellation_fee_enabled');
  // **«الراكب غير موجود» بعد الوصول وحدَه** (أمرُ المالك ٣١/١٢، البند ٦) — والخادمُ يحرسها بموقعه وانتظاره. وقبله أسبابٌ صادقةٌ بدلها:
  // كابتنٌ بعيدٌ لم يجد سبباً يصف حالَه فاختارها بعد 80 ثانية ولم يصل
  const reasons: CancelReason[] = [
    ...CANCEL_REASONS.filter((option) => (option.code !== 'gender_mismatch' || genderPreference !== 'any') && (option !== NO_SHOW || ride.status === 'arrived')),
    { label: ui.pick('الراكب بعيد', 'Client trop loin'), why: 'far' },
    { label: ui.pick('الأجرة قليلة', 'Tarif trop bas'), why: 'low_fare' },
    { label: ui.pick('الوجهة لا تناسبني', 'Destination peu pratique'), why: 'destination' },
    { label: ui.pick('مشغول الآن', 'Occupé pour le moment'), why: 'busy' },
    { label: ui.pick('الراكب طلب الإلغاء', 'Le client a demandé l’annulation') },
    { label: ui.pick('عطل في السيارة أو ظرف طارئ', 'Panne ou imprévu') },
    { label: ui.pick('سبب آخر', 'Autre raison'), why: 'other' },
  ];

  // «حتى الآن» حين دخل العدّادَ انتظارٌ أو وقفة؛ و«سعر متفاوض عليه» لا يُكتب «تقديرياً» — كما في الأصل
  const fareNote = Number(ride.waiting_charge) > 0 || Number(ride.pause_charge) > 0 ? tr('حتى الآن') : ride.negotiated_fare ? tr('سعر متفاوض عليه') : tr('تقديرياً');
  // **«لا تستلم شيئاً» مُبرَزة** — من الصفّ لا من المفتاح
  const payerNote = ride.commute
    ? tr('مدفوعة من اشتراك الراكب — لا تستلم شيئاً')
    : ride.for_other && ride.payer === 'requester'
      ? tr('يدفعها صاحبُ الطلب من تطبيقه — لا تستلم شيئاً.')
      : ride.payer === 'recipient_cash'
        ? tr('يدفع المستلمُ نقداً')
        : null;

  return (
    <View style={[styles.card, { elevation: elevation.raised, borderColor: ui.c.inkBorder }]} testID="home-accepted">
      <InkSurface id="taxo-accepted" />
      <View style={styles.head}>
        <View style={styles.headText}>
          <Txt color={ui.c.inkAccent} numberOfLines={1} style={styles.label} testID="trip-phase">
            {heading ? ui.pick('قبلت الطلب', 'Demande acceptée') : phase.title}
          </Txt>
          <Txt color="#FFFFFF" numberOfLines={1} style={styles.title} testID="accepted-address">
            {title}
          </Txt>
          {sub ? (
            <Txt color="rgba(255,255,255,0.72)" numberOfLines={1} style={styles.sub}>
              {sub}
            </Txt>
          ) : null}
        </View>
        {heading && minutes !== null ? (
          <View style={[styles.eta, { backgroundColor: ui.c.brand }]} testID="accepted-eta">
            <Txt color={ui.c.onBrand} style={styles.etaNum}>
              {digits(String(minutes))}
            </Txt>
            <Txt color={ui.c.onBrand} style={styles.etaUnit}>
              {ui.pick(minutes > 10 || minutes === 1 ? 'دقيقة' : 'دقائق', 'min')}
            </Txt>
          </View>
        ) : (
          <View style={styles.fare} testID="trip-fare">
            <View style={styles.fareRow}>
              <Txt color="#FFFFFF" style={styles.fareNum}>
                {formatAmount(ride.negotiated_fare ? ride.current_fare : roundEstimate(ride.current_fare, displayDecimals(ride.currency)), ride.currency)}
              </Txt>
              <Txt color="rgba(255,255,255,0.8)" style={styles.fareCur}>
                {cur}
              </Txt>
            </View>
            <Txt color="rgba(255,255,255,0.6)" style={styles.fareNote}>
              {fareNote}
            </Txt>
          </View>
        )}
      </View>

      {heading && minutes !== null ? <ApproachTrack progress={progress} car={car} testID="accepted-track" /> : null}

      <View style={styles.three}>
        <Press testID="accepted-nav" onPress={onNavigate} label={ui.pick('الملاحة', 'Navigation')} outerStyle={styles.grow} style={[styles.threeButton, { backgroundColor: ui.c.brand }]}>
          <LineIcon name="nav" size={17} color={ui.c.onBrand} />
          <Txt color={ui.c.onBrand} numberOfLines={1} style={styles.threeText}>
            {ui.pick('الملاحة', 'Naviguer')}
          </Txt>
        </Press>
        <Press testID="accepted-call" disabled={!onCall} onPress={onCall} label={ui.pick('اتصال', 'Appeler')} outerStyle={styles.grow} style={[styles.threeButton, { opacity: onCall ? 1 : 0.45 }]}>
          <Txt color="#FFFFFF" numberOfLines={1} style={styles.threeText}>
            {ui.pick('اتصال', 'Appeler')}
          </Txt>
        </Press>
        <Press testID="accepted-message" onPress={onMessage} label={ui.pick('رسالة', 'Message')} outerStyle={styles.grow} style={styles.threeButton}>
          <Txt color="#FFFFFF" numberOfLines={1} style={styles.threeText}>
            {ui.pick('رسالة', 'Message')}
          </Txt>
          {unreadMessages > 0 ? (
            <View style={[styles.unread, { backgroundColor: ui.c.brand }]} testID="accepted-message-unread">
              <Txt color={ui.c.onBrand} maxFontSizeMultiplier={1.1} style={styles.unreadText}>
                {unreadMessages > 9 ? '+9' : String(unreadMessages)}
              </Txt>
            </View>
          ) : null}
        </Press>
      </View>

      {payerNote ? (
        <View style={styles.note} testID="trip-payer">
          <LineIcon name="alert" size={16} color="#FFB48F" />
          <Txt color="#FFE3D6" style={styles.noteText}>
            {payerNote}
          </Txt>
        </View>
      ) : null}

      <TurnStrip turn={turn} />
      <RiderRow ride={ride} />
      <PartyRow ride={ride} />
      <StopStrip ride={ride} />
      <HourlyStrip ride={ride} />
      <HourlyCash ride={ride} />
      {pickupTimer && !riding ? <PickupWait key={ride.id} ride={ride} position={position} /> : null}
      <PauseStrip ride={ride} currency={cur} />

      {/* «نقطة توقف» بعد بدء الرحلة وحدَها */}
      {riding ? (
        <Press testID="trip-pause" disabled={busy} onPress={onPause} label={ride.open_pause ? tr('استئناف') : tr('نقطة توقف')} style={[styles.ghost, ride.open_pause ? styles.ghostOn : null]}>
          <Txt color="#FFFFFF" style={styles.ghostText}>
            {ride.open_pause ? tr('استئناف') : tr('نقطة توقف')}
          </Txt>
        </Press>
      ) : null}

      {stopAction ? (
        <Press testID="trip-stop" disabled={busy} onPress={() => onArriveStop(stopAction.stop.id)} label={stopAction.label} style={[styles.action, { backgroundColor: ui.c.brand }]}>
          <Txt color={ui.c.onBrand} style={styles.actionText}>
            {stopAction.label}
          </Txt>
        </Press>
      ) : null}

      {needsCode ? (
        <View style={styles.code} testID="trip-code">
          <Txt color="rgba(255,255,255,0.8)" style={styles.codeLabel}>
            {tr('رمز الرحلة')}
          </Txt>
          <TextInput
            testID="trip-code-input"
            value={code}
            onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="····"
            placeholderTextColor="rgba(255,255,255,0.4)"
            style={[styles.codeInput, { borderColor: codeError ? '#FF8A7A' : 'rgba(255,255,255,0.22)' }]}
            accessibilityLabel={tr('رمز الرحلة')}
          />
          {codeError ? (
            <Txt color="#FF8A7A" style={styles.noteText}>
              {codeError}
            </Txt>
          ) : null}
        </View>
      ) : null}

      {/* ——— الفعلُ التالي */}
      {riding && !waiting ? (
        ending ? (
          <View style={styles.ask} testID="trip-end-ask" accessibilityRole="alert">
            <Press testID="trip-end-no" onPress={() => setEnding(false)} label={ui.pick('إلغاء', 'Annuler')} style={styles.askNo}>
              <LineIcon name="close" size={18} color="#FFFFFF" />
            </Press>
            <Txt color="#FFFFFF" numberOfLines={1} style={styles.askLine}>
              {ui.pick('تنهي الرحلة الآن؟', 'Terminer la course ?')}
            </Txt>
            <Press testID="trip-end-yes" disabled={busy} onPress={() => onAdvance()} label={ui.pick('نعم، أنهِ الرحلة', 'Oui, terminer')} style={[styles.askYes, { backgroundColor: ui.c.brand }]}>
              <Txt color={ui.c.onBrand} style={styles.askYesText}>
                {ui.pick('نعم، أنهِ', 'Oui')}
              </Txt>
            </Press>
          </View>
        ) : (
          <Press testID="trip-advance" disabled={busy} onPress={() => setEnding(true)} label={phase.action} style={[styles.action, stopAction ? styles.actionGhost : { backgroundColor: ui.c.brand }]}>
            <Txt color={stopAction ? '#FFFFFF' : ui.c.onBrand} style={styles.actionText}>
              {phase.action}
            </Txt>
          </Press>
        )
      ) : (
        <Press
          testID="trip-advance"
          disabled={busy || (needsCode && code.length < 4)}
          onPress={() => (waiting ? onResumeStop(waiting.id) : onAdvance(needsCode ? code : undefined))}
          label={phase.action}
          style={[styles.action, { backgroundColor: ui.c.brand, opacity: needsCode && code.length < 4 ? 0.5 : 1 }]}
        >
          <Txt color={ui.c.onBrand} style={styles.actionText}>
            {phase.action}
          </Txt>
        </Press>
      )}

      {/* الخطأُ العامّ تعرضه الرئيسيّةُ فوق البطاقة (`home-error`) — وخطأُ الرمز تحت خاناته */}

      {/* تحت الفعل لا فوقه: على S21 دفعت التفضيلاتُ «وصلتُ إلى الراكب» تحت الشاشة، فلا يراه من يقود إلا بتمرير */}
      <PrefsRow ride={ride} />
      <RefuseParcel ride={ride} busy={busy} onRefuse={onRefuseParcel} />
      <Emergency ride={ride} />

      {/* لا إلغاءَ بعد بدء الرحلة — الإنهاءُ مخرجُه الوحيد */}
      {riding ? null : (
        <Press testID="trip-cancel" disabled={busy} onPress={() => setPicking(true)} label={tr('إلغاء الرحلة')} style={styles.cancel}>
          <Txt color="rgba(255,255,255,0.7)" style={styles.cancelText}>
            {tr('إلغاء الرحلة')}
          </Txt>
        </Press>
      )}

      <Sheet urgent open={picking} onClose={() => setPicking(false)} title={tr('سبب الإلغاء')} testID="trip-cancel-sheet">
        <View style={styles.sheet}>
          {reasons.map((option, index) => {
            const on = reason?.label === option.label;
            return (
              <Press
                key={option.label}
                testID={`trip-reason-${index}`}
                selected={on}
                onPress={() => setReason(option)}
                label={option.label}
                style={[styles.reason, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : 'transparent' }]}
              >
                <View style={[styles.radio, { borderColor: on ? ui.c.accent : ui.c.line }]}>{on ? <View style={[styles.radioDot, { backgroundColor: ui.c.accent }]} /> : null}</View>
                <Txt style={styles.reasonText}>{option.label}</Txt>
              </Press>
            );
          })}
          {cancelCost?.cancel_penalty ? (
            <Txt color={ui.c.danger} style={styles.sheetNote} testID="trip-cancel-penalty">
              {`${tr('رحلةٌ مضمونةٌ أكّدتَها — إلغاؤها يأخذ من محفظتك حتى')} ${formatAmount(cancelCost.cancel_penalty, cancelCost.currency)} ${cur} ${tr('للراكب، ويُنقص تقييمَك ويُسجَّل عليك إنذار. وبلوغُ')} ${digits(String(cancelCost.ban_threshold))} ${tr('من الاعتذارات خلال')} ${digits(String(cancelCost.ban_days))} ${tr('يوماً يحجبك عن الحجوزات المضمونة.')}`}
            </Txt>
          ) : null}
          {reason?.code === 'gender_mismatch' ? (
            <Txt color={ui.c.muted} style={styles.sheetNote}>
              {fees
                ? tr('لن تُحتسب عليكِ رسوم إلغاء. ويُسجَّل بلاغٌ على حساب الراكب، وتكرارُ البلاغات يوسم الحساب للمراجعة.')
                : ui.pick('يُسجَّل بلاغٌ على حساب الراكب، وتكرارُ البلاغات يوسم الحساب للمراجعة.', 'Un signalement est enregistré sur le compte du client, et des signalements répétés le marquent pour vérification.')}
            </Txt>
          ) : null}
          <Press
            testID="trip-cancel-confirm"
            disabled={busy || reason === null}
            onPress={() => {
              if (!reason) return;
              setPicking(false);
              onCancel(reason);
            }}
            label={tr('تأكيد الإلغاء')}
            style={[styles.confirm, { backgroundColor: ui.c.danger, opacity: reason === null ? 0.5 : 1 }]}
          >
            <Txt color={ui.c.onDanger} style={styles.actionText}>
              {tr('تأكيد الإلغاء')}
            </Txt>
          </Press>
          <Press testID="trip-cancel-back" onPress={() => setPicking(false)} label={tr('تراجع')} style={styles.back}>
            <Txt color={ui.c.muted} style={styles.cancelText}>
              {tr('تراجع')}
            </Txt>
          </Press>
        </View>
      </Sheet>
    </View>
  );
}

/** دقائقُ مضت منذ لحظةٍ — تُعاد كلَّ عشر ثوانٍ (`useElapsedMinutes` في `components/ActiveRide.tsx`) */
function useElapsedMinutes(since: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, [since]);
  if (since === null) return 0;
  const started = new Date(since).getTime();
  if (Number.isNaN(started)) return 0;
  return Math.max(0, Math.floor((now - started) / 60_000));
}

const PICKUP_NEAR_METERS = 80;

/** **مؤقّتُ الانتظار عند نقطة الالتقاط** (`PickupWaitT2`) — عرضٌ وحدَه: من بلوغ الموقع أو من زرّ «وصلت»، **الأسبقُ منهما** */
function PickupWait({ ride, position }: { ride: Ride; position: Coordinates | null }) {
  const ui = useUi();
  const [reachedAt, setReachedAt] = useState<string | null>(null);
  const near = ride.status === 'accepted' && position !== null && metersBetween(position, ride.pickup) <= PICKUP_NEAR_METERS;
  useEffect(() => {
    if (near && reachedAt === null) setReachedAt(new Date().toISOString());
  }, [near, reachedAt]);
  const arrived = ride.status === 'arrived' ? ride.arrived_at : null;
  const since = reachedAt && arrived ? (reachedAt < arrived ? reachedAt : arrived) : (reachedAt ?? arrived);
  const minutes = useElapsedMinutes(since);
  if (since === null || (ride.status !== 'accepted' && ride.status !== 'arrived')) return null;
  return (
    <View style={styles.strip} testID="trip-pickup-wait">
      <Txt color="#FFE3D6" style={styles.pickupWait}>
        {minutes === 0 ? ui.pick('وصلتَ الآن إلى نقطة الالتقاط', 'Vous venez d’arriver au point de prise en charge') : tr('عند نقطة الالتقاط منذ {0}', { 0: countOf(minutes, MINUTES, true) })}
      </Txt>
    </View>
  );
}

/** **شريطُ الانتظار والوقفة** (`PauseT2` في `screens/t2/RideT2.tsx` بنصّه): «بانتظار الراكب» عند الوصول و«وقفة» في منتصف الرحلة.
 *  **العدّادُ يمشي محلّياً والمبلغُ من الخادم** — كابتنٌ يقرأ «٠ دقيقة» طوال وقوفه يظنّ أن وصولَه لم يُسجَّل. */
function PauseStrip({ ride, currency }: { ride: Ride; currency: string }) {
  const pause = ride.open_pause;
  const minutes = useElapsedMinutes(pause?.started_at ?? null);
  if (!pause) return null;
  const free = pause.free_minutes;
  const billing = minutes >= free;
  return (
    <View style={[styles.strip, pause.over_max ? styles.stripWarn : null]} testID="trip-pause-strip">
      <View style={styles.stripRow}>
        <Txt color="#FFE3D6" style={styles.stripLabel}>
          {pause.kind === 'arrival' ? tr('بانتظار الراكب') : tr('وقفة')}
        </Txt>
        <Txt color="#FFFFFF" style={styles.stripMin} testID="trip-pause-minutes">
          {countOf(minutes, MINUTES)}
        </Txt>
        <Txt color="rgba(255,255,255,0.72)" style={styles.stripEnd}>
          {billing ? `${digits(ride.pause_charge)} ${currency}` : tr('مهلة {0}', { 0: countOf(free, MINUTES) })}
        </Txt>
      </View>
      {pause.over_max ? (
        <Txt color="#FFD2A8" style={styles.stripNote}>
          {tr('تجاوز الانتظارُ حدَّه — لك أن تستأنف أو تُنهي، والقرارُ قرارك.')}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  strip: { marginTop: 10, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.08)', paddingVertical: 9, paddingHorizontal: 12, gap: 4 },
  stripWarn: { backgroundColor: 'rgba(255,170,60,0.2)' },
  stripRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pickupWait: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  stripLabel: { flex: 1, fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  stripMin: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  stripEnd: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  stripNote: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  // `.cd{border-radius:30;padding:16 14 14}` — كبطاقة «قبلت الطلب» في اللوحة
  card: { borderRadius: 30, paddingTop: 16, paddingHorizontal: 14, paddingBottom: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headText: { flex: 1, minWidth: 0 },
  label: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 18 },
  title: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 27 },
  sub: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
  eta: { width: 66, height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  etaNum: { fontFamily: fonts.num, fontSize: 22, lineHeight: 28 },
  etaUnit: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 15 },
  fare: { alignItems: 'flex-end' },
  fareRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  fareNum: { fontFamily: fonts.num, fontSize: 22, lineHeight: 29 },
  fareCur: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 17 },
  fareNote: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15 },
  three: { flexDirection: 'row', gap: space.md, marginTop: 12 },
  threeButton: { height: 54, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.12)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  threeText: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  unread: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  unreadText: { fontFamily: fonts.num, fontSize: 11.5, lineHeight: 16 },
  note: { marginTop: 10, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.08)', paddingVertical: 9, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  noteText: { flex: 1, fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  ghost: { marginTop: 10, height: 46, borderRadius: 17, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  ghostOn: { backgroundColor: 'rgba(43,208,127,0.18)', borderColor: '#2BD07F' },
  ghostText: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 },
  action: { marginTop: 10, height: 56, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  actionGhost: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.22)' },
  actionText: { fontFamily: fonts.bold, fontSize: 15.5, lineHeight: 22 },
  ask: { marginTop: 10, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.12)', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6 },
  askNo: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  askLine: { flex: 1, textAlign: 'center', fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  askYes: { height: 44, paddingHorizontal: 18, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  askYesText: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  code: { marginTop: 10, gap: 6 },
  codeLabel: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  codeInput: { height: 54, borderRadius: 17, borderWidth: 1.5, color: '#FFFFFF', fontFamily: fonts.num, fontSize: 24, textAlign: 'center', letterSpacing: 10, backgroundColor: 'rgba(255,255,255,0.08)' },
  cancel: { marginTop: 6, height: 40, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  sheet: { gap: space.md, paddingBottom: space.md },
  reason: { minHeight: 56, borderRadius: radius.field, borderWidth: 2, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xl, paddingVertical: space.md },
  reasonText: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  sheetNote: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 19 },
  confirm: { height: 54, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  back: { height: 40, alignItems: 'center', justifyContent: 'center' },
});
