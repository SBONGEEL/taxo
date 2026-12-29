// **«خيارات» التذكرة** — ما تحمله ورقةُ الطلب الحاليّة (`screens/t2/ConfirmRideT2.tsx`، الورقةُ الجديدة) تحت زرّها: تفضيلاتُ الرحلة ·
// «تفاوض» · المشاركة بموافقتَيها · «لشخص آخر» · الموعد (والحجزُ المضمون). **الشروطُ والنصوصُ حرفاً**، والمنطقُ كلُّه من
// `useConfirmRide` — وما لا يُجمع يقول علّتَه في مكان وصفه. والمحطّاتُ قائمتُها هنا وتُرسم على التذكرة نفسِها.

import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { elevation, fonts, radius, space } from '@taxo/core';
import { Button, Chip, Field, LineIcon, Press, Sheet, Txt, useUi } from '@taxo/ui';

import { type TripPreferences, myTripPreferences, saveTripPreferences } from '@/api/endpoints';
import type { DraftStop } from '@/components/home/StopsEditor';
import { type useConfirmRide, waitingNoteShort } from '@/components/home/useConfirmRide';
import { MAX_HORIZON_DAYS, dayText, isoDay, localInputValue } from '@/lib/bookings';
import { tr } from '@/lib/i18n';
import { MAX_STOPS } from '@/lib/multistop';
import { digits, formatMoney } from '@/lib/utils';

import { DayStrip, TimeBoxes } from '../account/when';
import { FREE_RIDE, useChosenOffer } from '../offers/chosen';
import { chosenOffer as offerWords } from '../owner-texts';
import { FirstRideQuote } from './FirstRide';
import { PAYER_SHORT } from './ForOther';
import { Check, Head } from './kit';

export type Confirming = ReturnType<typeof useConfirmRide>;

const PREFERENCES = [
  { value: 'female', label: tr('إناث') },
  { value: 'male', label: tr('ذكور') },
  { value: 'any', label: tr('الجميع') },
] as const;

interface Props {
  open: boolean;
  c: Confirming;
  /** «تفاوض»: السعرُ كما كتبه، و`null` بالسعر العاديّ */
  bargain: string | null;
  bargainOffered: boolean;
  onBargain: (next: string | null) => void;
  /** الحجزُ يُثبَّت الآن */
  scheduling: boolean;
  scheduleError: string | null;
  onSchedule: () => void;
  onForOther: () => void;
  onClose: () => void;
}

export function OptionsSheet(props: Props) {
  return (
    <Sheet open={props.open} onClose={props.onClose} title={tr('خيارات')} testID="trip-options-sheet">
      {props.open ? <Body {...props} /> : null}
    </Sheet>
  );
}

function Body({ c, bargain, bargainOffered, onBargain, scheduling, scheduleError, onSchedule, onForOther, onClose }: Props) {
  const ui = useUi();
  const special = c.parcelMode ? tr('لا تُجمع مع الطرد.') : c.hourlyMode ? tr('لا تُجمع مع الرحلة بالساعة.') : null;
  const { estimate } = c;
  const currency = estimate?.currency;
  const forOtherBlocked = c.parcelMode
    ? tr('لا تُجمع مع الطرد — المستلمُ هو الطرفُ الآخر.')
    : c.hourlyMode
      ? tr('لا تُجمع مع الرحلة بالساعة.')
      : c.share
        ? tr('لا تُجمع مع مشاركة الرحلة — ألغِ المشاركةَ لتطلبها لغيرك.')
        : null;
  return (
    <View style={styles.body}>
      {/* **تفضيلُ الكابتن لهذه الرحلة** — لمن عُرضت عليها الخدمةُ وحدَها (`lib/women.ts`)، ويبدأ من افتراضيِّ ملفّها */}
      {c.women.available ? (
        <View style={styles.prefBox} testID="trip-preference">
          <Head text={tr('تفضيل الكابتن')} />
          <View style={styles.pair} accessibilityRole="radiogroup">
            {PREFERENCES.map((option) => (
              <Chip key={option.value} testID={`trip-preference-${option.value}`} label={option.label} selected={option.value === c.preference} onPress={() => c.setPreference(option.value)} />
            ))}
          </View>
          <Txt color={ui.c.muted} style={styles.fine}>
            {c.preferenceNote}
          </Txt>
        </View>
      ) : null}

      <TripPrefs />

      {bargainOffered && estimate ? (
        c.share || c.applied ? (
          <Txt color={ui.c.muted} style={styles.fine}>
            {tr('«تفاوض» لا يُجمع مع المشاركة ولا الكوبون.')}
          </Txt>
        ) : (
          <>
            <Check
              testID="trip-bargain"
              on={bargain !== null}
              text={tr('تفاوض على السعر')}
              body={tr('يُعرض عرضُك على كابتنٍ واحدٍ في كلِّ مرّة — يقبله، أو يعرض سعراً آخر تقبله أو ترفضه.')}
              onPress={() => onBargain(bargain === null ? estimate.estimated_fare : null)}
            />
            {bargain !== null ? (
              <Field
                testID="trip-bargain-input"
                label={tr('عرضك في التفاوض')}
                value={bargain}
                keyboardType="decimal-pad"
                onChangeText={(text) => onBargain(text.trim())}
                hint={[
                  `${tr('أقلُّ عرضٍ لهذه الرحلة')} ${formatMoney(estimate.negotiation_minimum, currency)}`,
                  estimate.negotiation_min_amount ? `${tr('ولا يقلّ عن')} ${formatMoney(estimate.negotiation_min_amount, currency)}` : null,
                  estimate.negotiation_step ? `${tr('بمضاعفات')} ${formatMoney(estimate.negotiation_step, currency)}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ) : null}
          </>
        )
      ) : null}

      {c.shareOffered && bargain === null && estimate ? (
        <>
          <Check
            testID="trip-share-ride"
            on={c.share && special === null}
            disabled={c.forOther !== null || special !== null}
            text={tr('شارك الرحلة ووفّر')}
            body={
              special ??
              (c.forOther !== null
                ? tr('لا تُجمع مع رحلةٍ لشخصٍ آخر.')
                : `${tr('قد ينضم راكبٌ آخر في طريقك، وتدفع')} ${formatMoney(estimate.share_fare ?? '0', currency)} ${tr('بدل')} ${formatMoney(estimate.estimated_fare, currency)} ${tr('— وتصل متأخراً قليلاً. والسعرُ لك حتى لو لم يوجد شريك.')}`)
            }
            onPress={() => {
              c.setShare(!c.share);
              if (c.share) c.setShareGendered(false);
            }}
          />
          {c.share && c.shareGuarded && special === null ? (
            <Check
              testID="trip-share-consent"
              on={c.shareGendered}
              text={`${tr('طلبكِ يحدّد جنس الكابتن. أوافق على أن تشاركني الرحلةَ')} ${tr('راكبةٌ أخرى')} ${tr('— ولن يُضاف راكبٌ من غير ذلك.')}`}
              onPress={() => c.setShareGendered(!c.shareGendered)}
            />
          ) : null}
        </>
      ) : null}

      {c.forOtherOffered ? (
        c.forOther ? (
          <View style={[styles.person, { backgroundColor: ui.c.sunken }]} testID="trip-for-other-chip">
            <View style={styles.grow}>
              <Txt style={styles.personName}>{`${tr('لـ:')} ${c.forOther.name}`}</Txt>
              <Txt color={ui.c.muted} style={styles.fine}>
                {`‪${c.forOther.phone}‬ · ${PAYER_SHORT[c.forOther.payer]}`}
              </Txt>
            </View>
            <Press testID="trip-for-other-edit" onPress={onForOther} label={tr('تعديل الراكب')} style={styles.icon}>
              <LineIcon name="edit" size={18} />
            </Press>
            <Press testID="trip-for-other-clear" onPress={() => c.setForOther(null)} label={tr('إزالة — الرحلة لي')} style={styles.icon}>
              <LineIcon name="close" size={18} />
            </Press>
          </View>
        ) : (
          <Check
            testID="trip-for-other"
            on={false}
            disabled={forOtherBlocked !== null}
            text={tr('لشخص آخر')}
            body={forOtherBlocked ?? tr('اطلبها لغيرك — يصله الكابتنُ ويتصل به باسمه ورقمه.')}
            onPress={onForOther}
          />
        )
      ) : null}

      {c.scheduled ? <Schedule c={c} busy={scheduling} error={scheduleError} onSchedule={onSchedule} /> : null}

      <Button testID="trip-options-done" label={tr('تم')} kind="primary" size="md" onPress={onClose} />
    </View>
  );
}

const FIRST = 30 * 60_000;

/** أوّلُ موعدٍ يُقترح: بعد ساعةٍ، بخمس دقائقَ كاملة — والحدُّ الأدنى نصفُ ساعة */
export const firstSlot = () => localInputValue(new Date(Math.ceil((Date.now() + 2 * FIRST) / 300_000) * 300_000));

/** **«حدّد موعداً»** — اليومُ من شريطٍ والوقتُ في خانتين (كما في «مشوارك الثابت»)، والموعدُ في مدى الخلفية: بعد نصف ساعةٍ وقبل
 *  ثلاثين يوماً. والحجزُ المضمونُ حيث مفتاحُه مشتعل، ومعطَّلٌ بعلّته لموعدٍ أقربَ من ساعتين. */
function Schedule({ c, busy, error, onSchedule }: { c: Confirming; busy: boolean; error: string | null; onSchedule: () => void }) {
  const ui = useUi();
  const { chosen: picked } = useChosenOffer();
  const [today] = useState(() => new Date());
  const days = useMemo(() => Array.from({ length: MAX_HORIZON_DAYS }, (_unused, index) => isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + index))), [today]);
  const off = c.forOther !== null || c.parcelMode || c.hourlyMode;
  if (!c.scheduling) {
    return (
      <Check
        testID="trip-schedule"
        on={false}
        disabled={off}
        text={tr('حدّد موعداً')}
        body={
          c.parcelMode
            ? tr('الحجزُ لموعدٍ لا يحمل طرداً — يُطلب الطردُ الآن.')
            : c.hourlyMode
              ? tr('الحجزُ لموعدٍ لا يحمل الرحلةَ بالساعة — تُطلب الآن.')
              : c.forOther !== null
                ? `${tr('الحجزُ لموعدٍ لا يحمل رحلةً لشخصٍ آخر بعد — أزِل «لـ:')} ${c.forOther.name}${tr('» لتحجز.')}`
                : undefined
        }
        onPress={() => {
          c.setWhen(firstSlot());
          c.setScheduling(true);
        }}
      />
    );
  }
  const [day = '', time = '00:00'] = c.when.split('T');
  const late = Date.parse(c.when) < Date.now() + FIRST;
  return (
    <View style={[styles.box, { backgroundColor: ui.c.sunken }]} testID="trip-schedule-box">
      <Txt style={styles.personName}>{tr('موعد الانطلاق')}</Txt>
      <DayStrip testID="trip-schedule-day" label={tr('موعد الانطلاق')} days={days} value={day} text={(iso) => dayText(iso, true)} onChange={(iso) => c.setWhen(`${iso}T${time}`)} />
      <TimeBoxes testID="trip-schedule-time" label={tr('موعد الانطلاق')} value={time} onChange={(value) => c.setWhen(`${day}T${value}`)} />
      {c.guaranteeOffered ? (
        <Check
          testID="trip-guarantee"
          on={c.guaranteed}
          disabled={!c.guaranteeFits}
          text={tr('حجزٌ مضمون')}
          body={
            c.guaranteeFits
              ? tr('كابتنٌ يُحجز لك مسبقاً ويؤكّد قبل موعدك بساعة. رسمُ الضمان من محفظتك، يُردّ إن لم نجد كابتناً أو تأخّر.')
              : tr('يُطلب قبل موعده بساعتين على الأقل — اختر موعداً أبعد.')
          }
          onPress={() => c.setGuaranteed(!c.guaranteed)}
        />
      ) : null}
      {/* **رسمُ الضمان بمبلغه قبل التثبيت** (أمرُ المالك ٢٩/١٢: «الراكب يرى قبل التأكيد ما سيدفعه بالضبط، ومنه رسم الضمان») */}
      {c.guaranteed && c.estimate?.guarantee_fee ? (
        <Txt style={styles.personName} testID="trip-guarantee-fee">
          {offerWords.guaranteeFee(formatMoney(c.estimate.guarantee_fee, c.estimate.currency))}
        </Txt>
      ) : null}
      {picked !== null && picked.key !== FREE_RIDE ? (
        <Txt color={ui.c.muted} style={styles.fine} testID="trip-schedule-offer">
          {offerWords.notScheduled()}
        </Txt>
      ) : null}
      <Txt color={ui.c.muted} style={styles.fine}>
        {`${tr('نبدأ البحث عن كابتنٍ قبل موعدك بعشر دقائق.')} ${tr('والسعر يُحسب عند التنفيذ')} ${tr('— الرقمُ أعلاه تقديرُ اليوم.')}`}
      </Txt>
      {/* **ما يدفعه لهذا الموعد يُقرأ قبل «ثبّت الحجز»** — الورقةُ تغطّي بطاقةَ السعر تحتها */}
      {c.freeOffer !== null && c.freeFare !== null && c.estimate ? (
        <FirstRideQuote quote={c.freeOffer} fare={c.freeFare} currency={c.estimate.currency} method={c.payMethod?.method ?? null} payer={c.freePayer} guaranteeFee={c.guaranteed ? (c.estimate.guarantee_fee ?? null) : null} />
      ) : null}
      {error ? (
        <Txt color={ui.c.danger} style={styles.fine} testID="trip-schedule-error">
          {error}
        </Txt>
      ) : null}
      <View style={styles.pair}>
        <Button testID="trip-schedule-save" label={tr('ثبّت الحجز')} kind="primary" size="md" busy={busy} disabled={late} onPress={onSchedule} style={styles.grow} />
        <Button testID="trip-schedule-cancel" label={tr('إلغاء')} kind="ghost" size="md" onPress={() => c.setScheduling(false)} style={styles.grow} />
      </View>
    </View>
  );
}

/** **تفضيلاتُ رحلتي** — تُحفظ في الحساب فتصل الكابتنَ مع كلِّ طلب، ولا تغيّر السعر. وقائمةٌ خالٍ في الدولة ⇒ لا شيء */
function TripPrefs() {
  const ui = useUi();
  const [prefs, setPrefs] = useState<TripPreferences | null>(null);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const saved = useRef('');
  useEffect(() => {
    let alive = true;
    myTripPreferences()
      .then((got) => {
        if (!alive) return;
        setPrefs(got);
        setNote(got.note);
        saved.current = got.note;
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!prefs || prefs.options.length === 0) return null;
  const save = async (keys: string[], next: string) => {
    try {
      const got = await saveTripPreferences({ keys, note: next });
      setPrefs(got);
      saved.current = got.note;
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  return (
    <View style={styles.prefs} testID="trip-prefs">
      <Head text={`${tr('تفضيلاتُ رحلتي')} ${tr('· محفوظةٌ لكلِّ رحلة')}`} />
      <View style={styles.wrap}>
        {prefs.options.map((option) => {
          const on = prefs.keys.includes(option.key);
          const label = ui.french && option.label_fr ? option.label_fr : option.label;
          return (
            <Press
              key={option.key}
              testID={`trip-pref-${option.key}`}
              role="checkbox"
              checked={on}
              label={label}
              onPress={() => {
                const keys = on ? prefs.keys.filter((key) => key !== option.key) : [...prefs.keys, option.key];
                setPrefs({ ...prefs, keys });
                void save(keys, note);
              }}
              style={[styles.pref, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : 'transparent' }]}
            >
              <Txt style={styles.prefText}>{label}</Txt>
            </Press>
          );
        })}
      </View>
      <Field
        testID="trip-pref-note"
        label={tr('ملاحظةٌ للكابتن (اختياريّة)')}
        value={note}
        maxLength={120}
        onChangeText={setNote}
        onBlur={() => {
          if (note !== saved.current) void save(prefs.keys, note);
        }}
        error={failed ? tr('تعذّر الحفظ') : undefined}
      />
    </View>
  );
}

/** **محطّاتٌ في الطريق** على التذكرة — ترتيبٌ بسهمين وحذف (`StopsEditor`)، وسطرُ الانتظار من التقدير */
export function StopsList({ c, stops, onChange }: { c: Confirming; stops: DraftStop[]; onChange: (next: DraftStop[]) => void }) {
  const ui = useUi();
  if (stops.length === 0) return null;
  const move = (index: number, delta: number) => {
    const next = [...stops];
    const a = next[index];
    const b = next[index + delta];
    if (!a || !b) return;
    next[index] = b;
    next[index + delta] = a;
    onChange(next);
  };
  const wait = waitingNoteShort(c.estimate);
  return (
    <View style={[styles.stops, { backgroundColor: ui.c.surface, elevation: elevation.card }]} testID="trip-stops">
      <Txt color={ui.c.muted} style={styles.fine}>
        {`${tr('محطات في الطريق ·')} ${digits(String(stops.length))}/${digits(String(MAX_STOPS))}`}
      </Txt>
      {stops.map((stop, index) => (
        <View key={`${stop.lat},${stop.lng},${index}`} style={styles.stop}>
          <Txt numberOfLines={1} style={styles.stopText}>
            {`${digits(String(index + 1))}. ${stop.address ?? tr('نقطة على الخريطة')}`}
          </Txt>
          {index > 0 ? (
            <Press testID={`trip-stop-up-${index}`} onPress={() => move(index, -1)} label={tr('تحريك لأعلى')} style={styles.icon}>
              <View style={{ transform: [{ rotate: ui.direction === 'rtl' ? '90deg' : '-90deg' }] }}>
                <LineIcon name="arrow" size={17} />
              </View>
            </Press>
          ) : null}
          <Press testID={`trip-stop-remove-${index}`} onPress={() => onChange(stops.filter((_unused, at) => at !== index))} label={tr('حذف المحطة')} style={styles.icon}>
            <LineIcon name="close" size={17} />
          </Press>
        </View>
      ))}
      {wait ? (
        <Txt color={ui.c.muted} style={styles.fine}>
          {wait}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  prefBox: { gap: space.md },
  grow: { flex: 1 },
  body: { gap: space.md, paddingBottom: space.md },
  fine: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  person: { minHeight: 58, borderRadius: radius.field, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.xl },
  personName: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  box: { borderRadius: radius.field, padding: space.xl, gap: space.md },
  pair: { flexDirection: 'row', gap: space.md },
  prefs: { gap: space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pref: { minHeight: 44, borderRadius: 15, borderWidth: 2, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  prefText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19 },
  stops: { marginTop: 10, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14 },
  stop: { flexDirection: 'row', alignItems: 'center' },
  stopText: { flex: 1, fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 20 },
});
