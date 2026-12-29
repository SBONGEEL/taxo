// **«مشوارٌ ثابت»** (`/account/commute`) و**«اشتراكاتي»** (`/account/commutes`) بمنطق `screens/t2/CommuteT2.tsx` ونصوصِها حرفاً.
//
// - **الخطّة فالسعر فالشراء**: نقطتان (لوحُ البحث نفسُه، و«موقعي الحالي» للانطلاق)، أيّامُ الأسبوع، وقتُ الذهاب والعودةُ اختياريّة، ويومُ البدء
//   (من الغد إلى شهر). **والتسعيرُ يُسأل كلّما تغيّرت الخطّة** (`useCommuteQuote` المنقولة) — والقديمُ يغيب ما دام الجديدُ يُحسب.
// - **لا مالَ يُحسب هنا**: سعرُ الرحلة وعددُها والمجموعُ ونسبةُ الخصم وآخرُ يومٍ من الخادم. والشراءُ من المحفظة بالخطّة التي سُعِّرت،
//   **وضغطتان نداءٌ واحد**. ورصيدٌ لا يكفي يُقال ومعه بابُ الشحن.
// - **«اشتراكاتي» تُقرأ ولو أُطفئت الخدمة** (مالُ القائم مدفوع)؛ وبابُ الجديد خلف المفتاح وحدَه. وكلُّ فعلٍ (تعليقُ يوم · استبدالُ الكابتن · الإلغاء)
//   جوابُه تحت بطاقته.
//
// **مكانَ منتقي النظام** (الوقتُ والتاريخ في الأصل حقلان أصليّان): خانتا الوقت وشريطُ الأيّام في `when.tsx` — بلا مكتبةٍ جديدة.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, LineIcon, OrangeHeader, Press, Sheet, Skeleton, Toggle, Txt, useUi } from '@taxo/ui';

import type { Commute as CommuteRow, CommutePlan, Coordinates } from '@/api/types';
import {
  COMMUTE_DAYS,
  WORK_WEEK,
  clockOf,
  commuteDaysText,
  dayText,
  daysCount,
  isoDay,
  percentText,
  ridesCount,
  suspendableDays,
  useCommutePurchase,
  useCommuteQuote,
  useCommuteService,
  useMyCommutes,
} from '@/lib/bookings';
import { DEFAULT_CENTER, type Place, reverseGeocode } from '@/lib/geocode';
import { tr } from '@/lib/i18n';
import { formatMoney } from '@/lib/utils';
import { VOICE_FLAG, VOICE_PHRASE_FLAG } from '@/lib/voice-input';

import { deviceFix } from '../home/useHome';
import { PlaceSearchAndMap } from '../order/PlaceSearchAndMap';
import { usePlaces } from '../places';
import { useAppState } from '../state';
import { Blank } from './Blank';
import { DayStrip, TimeBoxes } from './when';

interface Point {
  coordinates: Coordinates;
  address: string | null;
}

/** «HH:MM» ← «HH:MM:SS» كما تريده الخلفيّة. */
const wire = (clock: string) => `${clock}:00`;

export function Note({ text, tone, testID, children }: { text: string; tone: 'ok' | 'warn' | 'danger'; testID?: string; children?: React.ReactNode }) {
  const ui = useUi();
  const back = tone === 'danger' ? ui.c.dangerSoft : tone === 'warn' ? ui.c.warningSoft : ui.c.successSoft;
  return (
    <View style={[styles.note, { backgroundColor: back }]} accessibilityRole={tone === 'ok' ? undefined : 'alert'} testID={testID}>
      <Txt v="label" color={ui.c.text}>
        {text}
      </Txt>
      {children}
    </View>
  );
}

export function Head({ title, onBack, testID }: { title: string; onBack: () => void; testID: string }) {
  const ui = useUi();
  return (
    <OrangeHeader testID={`${testID}-header`}>
      <View style={styles.head}>
        <IconButton testID={`${testID}-back`} icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
        <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID={`${testID}-title`}>
          {title}
        </Txt>
      </View>
    </OrangeHeader>
  );
}

// ══════════════════════════════════════════════════════════════════ «مشوارٌ ثابت» — الخطّة والسعر والشراء

export function CommutePlanScreen({ onBack, onCommutes, onTopup }: { onBack: () => void; onCommutes: () => void; onTopup: () => void }) {
  const ui = useUi();
  const app = useAppState();
  const enabled = useCommuteService();
  const { places, recents, refresh } = usePlaces();
  const country = app.user?.country_code ?? 'JO';
  const token = app.config?.providers.mapbox?.public_token ?? null;

  const [pickup, setPickup] = useState<Point | null>(null);
  const [dropoff, setDropoff] = useState<Point | null>(null);
  const [searching, setSearching] = useState<'pickup' | 'dropoff' | null>(null);
  const [here, setHere] = useState<Coordinates | null>(null);
  const [hereError, setHereError] = useState<string | null>(null);
  const [weekdays, setWeekdays] = useState(WORK_WEEK);
  const [goTime, setGoTime] = useState('07:30');
  const [returnTime, setReturnTime] = useState<string | null>(null);
  // **من الغد على الأقل** (الخلفيّةُ ترفض غيرَه)، **وإلى شهرٍ قادم** — والغدُ أوّلُ ما يُعرض
  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 30 }, (_, index) => isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1 + index)));
  }, []);
  const [startsOn, setStartsOn] = useState(days[0]);
  const sending = useRef(false);

  // **قربُ البحث من موقع الجهاز** — وبلا إذنٍ فعاصمةُ السوق
  useEffect(() => {
    let live = true;
    void deviceFix().then((point) => {
      if (live && point) setHere(point);
    });
    return () => {
      live = false;
    };
  }, []);

  // **الخطّةُ تامّةٌ أو لا تُسعَّر** — نقطتان ويومٌ واحدٌ على الأقل
  const plan: CommutePlan | null =
    pickup && dropoff && weekdays > 0
      ? {
          pickup: pickup.coordinates,
          dropoff: dropoff.coordinates,
          pickup_address: pickup.address,
          dropoff_address: dropoff.address,
          weekdays,
          go_time: wire(goTime),
          return_time: returnTime === null ? null : wire(returnTime),
          starts_on: startsOn,
        }
      : null;
  const { quote, loading, error } = useCommuteQuote(plan);
  const purchase = useCommutePurchase();

  // الجوابُ وصل (نجاحاً أو رفضاً) ⇒ الضغطةُ التاليةُ مأذونة
  useEffect(() => {
    if (!purchase.busy) sending.current = false;
  }, [purchase.busy]);

  // مطفأً لا يُشترى جديد — يعود إلى «حسابي» كما يعيد الأصل
  useEffect(() => {
    if (!enabled && app.country !== null) onBack();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, app.country]);

  const picked = (place: Place) => {
    const point = { coordinates: place.coordinates, address: place.address || place.name };
    if (searching === 'pickup') setPickup(point);
    else setDropoff(point);
  };

  /** **«موقعي الحالي»** — موقعُ الجهاز بعنوانه، **وبلا إذنٍ يُقال ذلك** ويبقى البحث. */
  async function pickHere() {
    setHereError(null);
    const point = await deviceFix();
    if (!point) {
      setHereError(tr('تعذّر تحديد موقعك — ابحث عن العنوان أو اختره من أماكنك.'));
      return;
    }
    const address = await reverseGeocode(token ?? '', point).catch(() => null);
    setPickup({ coordinates: point, address });
  }

  // ── بعد الشراء: ما جرى، وإلى «اشتراكاتي»
  if (purchase.bought) {
    const row = purchase.bought;
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-commute-done">
        <Head title={tr('مشوارٌ ثابت')} onBack={onBack} testID="commute" />
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.done} accessibilityRole="summary">
            <View style={[styles.doneMark, { backgroundColor: ui.c.successSoft }]}>
              <LineIcon name="check" size={28} color={ui.c.success} />
            </View>
            <Txt v="title" color={ui.c.text} center>
              {tr('اشتركتَ في مشوارك الثابت')}
            </Txt>
            <Txt v="label" color={ui.c.muted} center testID="commute-done-body">
              {tr('خُصم')}{' '}
              <Txt v="label" color={ui.c.text} style={styles.num}>
                {formatMoney(row.amount_paid, row.currency)}
              </Txt>{' '}
              {tr('من محفظتك لـ')}
              {ridesCount(row.rides_total)}
              {tr('، تبدأ')} {dayText(row.starts_on)}.{' '}
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('ونبحث لك الآن عن كابتنٍ معتمدٍ')}
              </Txt>{' '}
              {tr('يعرف طريقك — تجده في «اشتراكاتي» حين يعتمده.')}
            </Txt>
          </View>
          <Button testID="commute-done-list" label={tr('اشتراكاتي')} kind="primary" size="lg" onPress={onCommutes} />
        </ScrollView>
      </View>
    );
  }

  const toggleDay = (bit: number) => setWeekdays((mask) => mask ^ bit);
  const dayTotal = COMMUTE_DAYS.filter((day) => (weekdays & day.bit) !== 0).length;
  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-commute">
      <Head title={tr('مشوارٌ ثابت')} onBack={onBack} testID="commute" />
      <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Txt v="label" color={ui.c.muted} testID="commute-lede">
          {tr('مشوارُك اليوميُّ بسعرٍ مجمَّدٍ لشهرٍ كامل —')}{' '}
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {tr('تدفعه مقدّماً من محفظتك')}
          </Txt>
          {tr('، ويعتمده كابتنٌ يعرف طريقك.')}
        </Txt>

        {/* **بطاقةُ المسار** — «من» و«إلى» زرّان يفتحان لوحَ البحث نفسَه */}
        <View style={card}>
          <Press testID="commute-from" label={tr('من')} onPress={() => setSearching('pickup')} style={styles.routeRow}>
            <View style={[styles.dot, { borderColor: ui.c.accent }]} />
            <View style={styles.grow}>
              <Txt v="caption" color={ui.c.muted}>
                {tr('من')}
              </Txt>
              <Txt v="label" color={pickup ? ui.c.text : ui.c.muted} numberOfLines={2} testID="commute-from-value">
                {pickup ? (pickup.address ?? tr('موقعك على الخريطة')) : tr('اختر نقطة الانطلاق')}
              </Txt>
            </View>
            <LineIcon name="edit" size={16} color={ui.c.muted} />
          </Press>
          <View style={[styles.split, { backgroundColor: ui.c.line }]} />
          <Press testID="commute-to" label={tr('إلى')} onPress={() => setSearching('dropoff')} style={styles.routeRow}>
            <View style={[styles.dot, { borderColor: ui.c.accent, backgroundColor: ui.c.accent }]} />
            <View style={styles.grow}>
              <Txt v="caption" color={ui.c.muted}>
                {tr('إلى')}
              </Txt>
              <Txt v="label" color={dropoff ? ui.c.text : ui.c.muted} numberOfLines={2} testID="commute-to-value">
                {dropoff ? (dropoff.address ?? tr('نقطة على الخريطة')) : tr('اختر الوجهة')}
              </Txt>
            </View>
            <LineIcon name="edit" size={16} color={ui.c.muted} />
          </Press>
        </View>
        {hereError ? <Note tone="warn" text={hereError} testID="commute-here-error" /> : null}

        <View style={styles.pickHead}>
          <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
            {tr('أيامُ المشوار')}
          </Txt>
          <Txt v="caption" color={ui.c.muted} testID="commute-days-count">
            {dayTotal > 0 ? daysCount(dayTotal) : tr('اختر يوماً')}
          </Txt>
        </View>
        <View style={styles.daysWrap} accessibilityLabel={tr('أيام المشوار')}>
          {COMMUTE_DAYS.map((day) => {
            const on = (weekdays & day.bit) !== 0;
            return (
              <Press
                key={day.bit}
                testID={`commute-day-${day.bit}`}
                label={day.name}
                selected={on}
                onPress={() => toggleDay(day.bit)}
                style={[styles.dayChip, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : ui.c.line, borderWidth: on ? 2 : 1 }]}
              >
                {/* **علامةٌ مع اللون**: المختارُ يُقرأ بالشكل لا باللون وحدَه */}
                {on ? <LineIcon name="check" size={14} color={ui.c.accentText} /> : null}
                <Txt v="label" color={ui.c.text} style={on ? styles.strong : undefined}>
                  {day.name}
                </Txt>
              </Press>
            );
          })}
        </View>

        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {tr('الوقت')}
        </Txt>
        <View style={card}>
          <View style={styles.timeRow}>
            <View style={[styles.grow, styles.timeLabel]}>
              <LineIcon name="nav" size={18} color={ui.c.muted} />
              <Txt v="label" color={ui.c.text}>
                {tr('الذهاب')}
              </Txt>
            </View>
            <TimeBoxes testID="commute-go" value={goTime} onChange={setGoTime} label={tr('وقت الذهاب')} />
          </View>
          {/* **العودةُ اختياريّة** — ورحلتان في اليوم بها (التسعيرُ يعدّها) */}
          <View style={[styles.split, { backgroundColor: ui.c.line }]} />
          <View style={styles.timeRow}>
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('رحلةُ عودة')}
              </Txt>
              <Txt v="caption" color={ui.c.muted}>
                {tr('من الوجهة إلى نقطة الانطلاق في اليوم نفسِه')}
              </Txt>
            </View>
            <Toggle testID="commute-return-toggle" label={tr('رحلةُ عودة')} value={returnTime !== null} onChange={(next) => setReturnTime(next ? '16:30' : null)} />
          </View>
          {returnTime !== null ? (
            <View style={styles.timeRow}>
              <View style={[styles.grow, styles.timeLabel]}>
                <LineIcon name="home" size={18} color={ui.c.muted} />
                <Txt v="label" color={ui.c.text}>
                  {tr('العودة')}
                </Txt>
              </View>
              <TimeBoxes testID="commute-return" value={returnTime} onChange={setReturnTime} label={tr('وقت العودة')} />
            </View>
          ) : null}
        </View>

        <View style={styles.pickHead}>
          <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
            {tr('يبدأ من')}
          </Txt>
          <Txt v="caption" color={ui.c.muted}>
            {tr('شهرٌ من يوم البدء')}
          </Txt>
        </View>
        <DayStrip testID="commute-start" label={tr('يبدأ الاشتراك من')} days={days} value={startsOn} onChange={setStartsOn} text={(iso) => dayText(iso)} />

        {/* **السعرُ من الخلفيّة وحدَها** — والقديمُ يغيب ما دام الجديدُ يُحسب */}
        <View style={card} accessibilityLiveRegion="polite" testID="commute-quote">
          <View style={styles.timeLabel}>
            <LineIcon name="cash" size={18} color={ui.c.accentText} />
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {tr('سعرُ اشتراكك')}
            </Txt>
          </View>
          {plan === null ? (
            <Txt v="label" color={ui.c.muted} testID="commute-quote-need">
              {weekdays === 0 ? tr('اختر يوماً واحداً على الأقل.') : tr('اختر نقطة الانطلاق والوجهة — ونحسب السعر.')}
            </Txt>
          ) : loading ? (
            <Txt v="label" color={ui.c.muted} testID="commute-quote-loading">
              {tr('نحسب…')}
            </Txt>
          ) : quote ? (
            <>
              <Txt v="label" color={ui.c.text} testID="commute-quote-line">
                <Txt v="label" color={ui.c.text} style={styles.num}>
                  {formatMoney(quote.price_per_ride, quote.currency)}
                </Txt>{' '}
                {tr('للرحلة ·')} {ridesCount(quote.rides_total)} {tr('· المجموع')}{' '}
                <Txt v="label" color={ui.c.text} style={styles.num}>
                  {formatMoney(quote.total, quote.currency)}
                </Txt>
                <Txt v="label" color={ui.c.success}>
                  {' '}
                  {tr('— وفّرتَ')} {percentText(quote.discount_percent)}
                  {tr('٪')}
                </Txt>
              </Txt>
              <Txt v="caption" color={ui.c.muted} testID="commute-quote-span">
                {tr('من')} {dayText(startsOn)} {tr('إلى')} {dayText(quote.ends_on)} {tr('· السعرُ مجمَّدٌ للشهر كلِّه، لا ذروةَ ولا تغيّرَ في الطريق.')}
              </Txt>
            </>
          ) : (
            <Txt v="label" color={ui.c.danger} testID="commute-quote-error">
              {error}
            </Txt>
          )}
        </View>

        <Txt v="caption" color={ui.c.muted} testID="commute-fine">
          {tr('ما لا يُستعمل من رحلاتك يعود رصيداً في محفظتك عند نهاية الشهر — لا نقداً. ولك أن تعلّق يوماً فيُرحَّل إلى ما بعد آخر يوم.')}
        </Txt>

        {purchase.failure ? (
          <Note tone="danger" text={purchase.failure.message} testID="commute-failure">
            {purchase.failure.topup ? (
              <Press testID="commute-topup" label={tr('اشحن محفظتك')} onPress={onTopup} style={styles.link}>
                <Txt v="label" color={ui.c.accentText} style={styles.strong}>
                  {tr('اشحن محفظتك')}
                </Txt>
              </Press>
            ) : null}
          </Note>
        ) : null}

        <Button
          testID="commute-buy"
          label={purchase.busy ? tr('نرسل…') : quote && !loading ? `${tr('اشترك — من محفظتك')} · ${formatMoney(quote.total, quote.currency)}` : tr('اشترك — من محفظتك')}
          kind="primary"
          size="lg"
          busy={purchase.busy}
          disabled={plan === null || quote === null || loading || purchase.busy}
          onPress={() => {
            if (!plan || sending.current) return;
            sending.current = true;
            purchase.buy(plan);
          }}
        />
      </ScrollView>

      <PlaceSearchAndMap
        center={DEFAULT_CENTER[country]}
        here={here}
        target={searching === 'pickup' ? tr('نقطة الانطلاق') : undefined}
        open={searching !== null}
        onClose={() => setSearching(null)}
        title={searching === 'pickup' ? tr('من أين تنطلق؟') : tr('إلى أين؟')}
        country={country}
        userId={app.user?.id}
        near={here ?? DEFAULT_CENTER[country]}
        mapToken={token}
        ownPlaces={app.feature('map_places_enabled')}
        voice={app.feature(VOICE_FLAG)}
        voicePhrase={app.feature(VOICE_PHRASE_FLAG)}
        places={places}
        recents={recents}
        onPick={picked}
        onHere={searching === 'pickup' ? () => void pickHere() : undefined}
        onPlacesChanged={refresh}
      />
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════ «اشتراكاتي»

const STATUS: Record<CommuteRow['status'], { text: string; ok: boolean }> = {
  active: { text: tr('قائم'), ok: true },
  ended: { text: tr('انتهى'), ok: false },
  cancelled: { text: tr('أُلغي'), ok: false },
};

type Asking = { kind: 'suspend' | 'cancel' | 'release'; row: CommuteRow };

export function CommutesScreen({ onBack, onNew }: { onBack: () => void; onNew: () => void }) {
  const ui = useUi();
  const service = useCommuteService();
  const { rows, error, busy, notes, suspend, cancel, release } = useMyCommutes();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [day, setDay] = useState<string | null>(null);

  const close = () => {
    setAsking(null);
    setDay(null);
  };
  const days = asking?.kind === 'suspend' ? suspendableDays(asking.row) : [];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-commutes">
      <Head title={tr('اشتراكاتي')} onBack={onBack} testID="commutes" />
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? <Note tone="danger" text={error} testID="commutes-error" /> : null}
        {rows === null && !error ? <Skeleton height={180} round={radius.card} /> : null}
        {rows?.length === 0 ? (
          <Blank testID="commutes-none" icon="calendar" title={tr('لا اشتراكاتِ بعد')} hint={service ? tr('اشترك في مشوارك اليوميّ بسعرٍ مجمَّدٍ لشهر.') : undefined} />
        ) : null}

        {(rows ?? []).map((row) => (
          <CommuteCard key={row.id} row={row} busy={busy === row.id} locked={busy !== null} note={notes[row.id]} onAsk={(kind) => setAsking({ kind, row })} />
        ))}

        {/* **بابُ الجديد خلف المفتاح وحدَه** — والقائمُ فوقه يُرى ولو أُطفئ */}
        {service ? <Button testID="commutes-new" label={tr('اشترك في مشوارٍ ثابت')} kind="soft" size="lg" icon="plus" onPress={onNew} /> : null}
      </ScrollView>

      <Sheet open={asking?.kind === 'suspend'} onClose={close} title={tr('علّق يوماً')} testID="commutes-suspend-sheet" scroll>
        <View style={styles.sheet}>
          <Txt v="label" color={ui.c.muted}>
            {tr('اختر يوماً قادماً — لا تُولَّد رحلتاه،')}{' '}
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {tr('ويُرحَّل إلى ما بعد آخر يومٍ')}
            </Txt>{' '}
            {tr('في اشتراكك فلا تخسر رحلةً دفعتها.')}
          </Txt>
          {days.length === 0 ? (
            <Txt v="label" color={ui.c.muted} testID="commutes-suspend-none">
              {tr('لا يومَ قادماً من أيام مشوارك يُعلَّق الآن.')}
            </Txt>
          ) : (
            <View style={styles.daysWrap} accessibilityLabel={tr('اليوم المعلَّق')}>
              {days.map((iso) => {
                const on = day === iso;
                return (
                  <Press
                    key={iso}
                    testID={`commutes-suspend-${iso}`}
                    label={dayText(iso)}
                    selected={on}
                    onPress={() => setDay(iso)}
                    style={[styles.dayChip, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : ui.c.line, borderWidth: on ? 2 : 1 }]}
                  >
                    {on ? <LineIcon name="check" size={14} color={ui.c.accentText} /> : null}
                    <Txt v="label" color={ui.c.text} style={on ? styles.strong : undefined}>
                      {dayText(iso)}
                    </Txt>
                  </Press>
                );
              })}
            </View>
          )}
          <Button
            testID="commutes-suspend-go"
            label={day ? tr('علّق {0}', { 0: dayText(day) }) : tr('اختر يوماً')}
            kind="primary"
            size="lg"
            disabled={day === null}
            onPress={() => {
              if (asking && day) suspend(asking.row, day);
              close();
            }}
          />
          <Button testID="commutes-suspend-back" label={tr('تراجع')} kind="ghost" size="lg" onPress={close} />
        </View>
      </Sheet>

      <Sheet
        open={asking?.kind === 'cancel' || asking?.kind === 'release'}
        onClose={close}
        title={asking?.kind === 'release' ? tr('استبدل الكابتن؟') : tr('ألغِ الاشتراك؟')}
        testID="commutes-confirm-sheet"
      >
        <View style={styles.sheet}>
          <Txt v="label" color={ui.c.muted} testID="commutes-confirm-text">
            {asking?.kind === 'release'
              ? tr('نفكّ {0} عن مشوارك، ويعود مفتوحاً لكابتنٍ معتمدٍ آخر — ورحلاتُك تُعرض على الكباتن حتى يعتمده غيرُه.', { 0: asking.row.captain_name ?? tr('كابتنَك') })
              : tr('تُلغى رحلاتُك القادمة، ويعود ما لم يُستعمل رصيداً في محفظتك — لا نقداً.')}
          </Txt>
          <Button
            testID="commutes-confirm-go"
            label={asking?.kind === 'release' ? tr('نعم، استبدله') : tr('نعم، ألغِ الاشتراك')}
            kind="soft"
            size="lg"
            onPress={() => {
              if (asking?.kind === 'release') release(asking.row);
              else if (asking) cancel(asking.row);
              close();
            }}
          />
          <Button testID="commutes-confirm-back" label={tr('تراجع')} kind="ghost" size="lg" onPress={close} />
        </View>
      </Sheet>
    </View>
  );
}

/** **بطاقةُ الاشتراك**: الحالُ والمدّة · المسار · الأيامُ والوقتان · «اكتملت 4 من 22» · السعر · الكابتن · المعلَّق · الأفعال.
 *  **ولا يُطرح رقمٌ من رقم**: الباقي يعود رصيداً ويُقرأ في المحفظة. */
function CommuteCard({
  row,
  busy,
  locked,
  note,
  onAsk,
}: {
  row: CommuteRow;
  busy: boolean;
  locked: boolean;
  note?: { tone: 'ok' | 'danger'; text: string };
  onAsk: (kind: Asking['kind']) => void;
}) {
  const ui = useUi();
  const status = STATUS[row.status];
  const active = row.status === 'active';
  return (
    <View
      style={[styles.card, { backgroundColor: ui.c.surface, borderColor: active ? ui.c.accent : ui.c.line, opacity: busy ? 0.6 : 1 }]}
      accessibilityState={{ busy }}
      testID={`commute-card-${row.id}`}
    >
      <View style={styles.timeRow}>
        <View style={[styles.grow, styles.timeLabel]}>
          <LineIcon name="calendar" size={16} color={ui.c.muted} />
          <Txt v="caption" color={ui.c.muted} style={styles.grow}>
            {dayText(row.starts_on, true)} — {dayText(row.ends_on, true)}
          </Txt>
        </View>
        <View style={[styles.chip, { backgroundColor: status.ok ? ui.c.successSoft : ui.c.sunken }]}>
          <Txt v="caption" color={status.ok ? ui.c.success : ui.c.muted} style={styles.strong} testID={`commute-card-${row.id}-status`}>
            {status.text}
          </Txt>
        </View>
      </View>
      <View style={styles.routeRow}>
        <View style={[styles.dot, { borderColor: ui.c.accent }]} />
        <Txt v="label" color={ui.c.muted} style={styles.grow} numberOfLines={2}>
          {row.pickup_address ?? tr('نقطة على الخريطة')}
        </Txt>
      </View>
      <View style={styles.routeRow}>
        <View style={[styles.dot, { borderColor: ui.c.accent, backgroundColor: ui.c.accent }]} />
        <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]} numberOfLines={2}>
          {row.dropoff_address ?? tr('نقطة على الخريطة')}
        </Txt>
      </View>
      <Txt v="caption" color={ui.c.muted} testID={`commute-card-${row.id}-meta`}>
        {commuteDaysText(row.weekdays)}
        {'  ·  '}
        {tr('ذهاب')} {clockOf(row.go_time)}
        {row.return_time ? ` ${tr('· عودة')} ${clockOf(row.return_time)}` : ''}
      </Txt>
      <Txt v="label" color={ui.c.text} testID={`commute-card-${row.id}-done`}>
        {tr('اكتملت')}{' '}
        <Txt v="label" color={ui.c.text} style={styles.num}>
          {row.rides_done}
        </Txt>{' '}
        {tr('من')} {ridesCount(row.rides_total)}
      </Txt>
      <Txt v="caption" color={ui.c.muted} testID={`commute-card-${row.id}-price`}>
        <Txt v="caption" color={ui.c.text} style={styles.num}>
          {formatMoney(row.price_per_ride, row.currency)}
        </Txt>{' '}
        {tr('للرحلة · دفعتَ')} {formatMoney(row.amount_paid, row.currency)} {tr('· وفّرتَ')} {percentText(row.discount_percent)}
        {tr('٪')}
      </Txt>
      {/* **سطرُ الكابتن للقائم وحدَه** — اسمُه حين اعتمده أحد، و«نبحث…» ما دام مفتوحاً */}
      {active ? (
        <View style={styles.timeLabel}>
          <LineIcon name={row.captain_name ? 'check' : 'search'} size={16} color={row.captain_name ? ui.c.success : ui.c.muted} />
          <Txt v="label" color={row.captain_name ? ui.c.text : ui.c.muted} style={styles.grow} testID={`commute-card-${row.id}-captain`}>
            {row.captain_name ? tr('كابتنُك: {0}', { 0: row.captain_name }) : tr('نبحث لك عن كابتنٍ معتمد')}
          </Txt>
        </View>
      ) : null}
      {row.suspended_days.length > 0 ? (
        <Txt v="caption" color={ui.c.muted} testID={`commute-card-${row.id}-suspended`}>
          {tr('علّقتَ:')} {row.suspended_days.map((iso) => dayText(iso, true)).join(' · ')}
        </Txt>
      ) : null}
      {note ? <Note tone={note.tone} text={note.text} testID={`commute-card-${row.id}-note`} /> : null}
      {active ? (
        <View style={styles.actions}>
          <Button testID={`commute-card-${row.id}-suspend`} label={tr('علّق يوماً')} kind="soft" size="sm" disabled={locked} onPress={() => onAsk('suspend')} />
          {row.captain_name ? (
            <Button testID={`commute-card-${row.id}-release`} label={tr('استبدل الكابتن')} kind="soft" size="sm" disabled={locked} onPress={() => onAsk('release')} />
          ) : null}
          <Button testID={`commute-card-${row.id}-cancel`} label={tr('ألغِ الاشتراك')} kind="ghost" size="sm" disabled={locked} onPress={() => onAsk('cancel')} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  note: { borderRadius: radius.field, padding: space.lg, gap: space.sm },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  routeRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  split: { height: StyleSheet.hairlineWidth },
  pickHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  daysWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  dayChip: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.field, paddingHorizontal: space.lg },
  timeRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md },
  timeLabel: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chip: { borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  sheet: { gap: space.lg },
  done: { alignItems: 'center', gap: space.lg, paddingVertical: space.xl },
  doneMark: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
