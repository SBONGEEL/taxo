// **«بين المدن»** (`/account/intercity`) و**«حجوزاتي بين المدن»** (`/account/intercity/bookings`) بمنطق `screens/t2/IntercityT2.tsx` ونصوصِها حرفاً.
//
// - **الرحلاتُ المفتوحة** مجمّعةً بالمسار واليوم بترتيب الخادم؛ والممتلئةُ تبقى في مكانها بزرٍّ معطَّلٍ يقول لمَ.
// - **ورقةُ الحجز**: مقاعدُ (١ إلى المتاح) تُدفع من المحفظة، أو السيارةُ كاملةً نقداً للكابتن حين لا مقعدَ محجوزٌ بعد. **والزرُّ يقول ما يُحجز لا ما
//   يُدفع** — المبلغُ يُقال بعد الحجز كما حسبه الخادم. **وضغطتان نداءٌ واحد.** ورصيدٌ لا يكفي يُقال ومعه بابُ الشحن.
// - **«حجوزاتي»** تُقرأ ولو أُطفئت الخدمة؛ والإلغاءُ ما دامت الرحلةُ مفتوحة، وجوابُه تحت بطاقته.
//
// **لا مالَ يُحسب هنا**: السعران والمبلغُ من الخادم، وما يُعدّ مقاعدُ لا مال.

import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, Press, Sheet, Skeleton, Txt, useUi } from '@taxo/ui';

import type { IntercityBooking, IntercityTrip } from '@/api/types';
import {
  groupTrips,
  seatsCount,
  seatsLeft,
  tripClock,
  tripDay,
  useHasIntercityBookings,
  useIntercityBooking,
  useIntercityService,
  useIntercityTrips,
  useMyIntercityBookings,
} from '@/lib/bookings';
import { tr } from '@/lib/i18n';
import { formatMoney } from '@/lib/utils';

import { chosenOffer as words, intercityOffer } from '../owner-texts';
import { useAppState } from '../state';
import { FirstRideQuote } from '../trip/FirstRide';
import { Blank } from './Blank';
import { Head, Note } from './Commute';

/** «مقعدٌ واحدٌ متاح · مقعدان متاحان · 3 مقاعد متاحة · 11 مقعداً متاحاً» — **والصفرُ «اكتملت المقاعد»** لا «0 مقاعد». */
function leftText(count: number): string {
  if (count <= 0) return tr('اكتملت المقاعد');
  if (count === 1) return tr('مقعدٌ واحدٌ متاح');
  if (count === 2) return tr('مقعدان متاحان');
  return count <= 10 ? tr('{0} مقاعد متاحة', { 0: count }) : tr('{0} مقعداً متاحاً', { 0: count });
}

/** «احجز مقعداً · احجز مقعدين · احجز 3 مقاعد» — **المقاعدُ مفعولٌ به بعد الفعل** فتُنصب. */
function bookLabel(count: number): string {
  if (count === 1) return tr('احجز مقعداً');
  if (count === 2) return tr('احجز مقعدين');
  return count <= 10 ? tr('احجز {0} مقاعد', { 0: count }) : tr('احجز {0} مقعداً', { 0: count });
}

function Route({ from, to }: { from: string; to: string }) {
  const ui = useUi();
  return (
    <View style={styles.gapSm}>
      <View style={styles.routeRow}>
        <View style={[styles.dot, { borderColor: ui.c.accent }]} />
        <Txt v="label" color={ui.c.muted} style={styles.grow} numberOfLines={2}>
          {from}
        </Txt>
      </View>
      <View style={styles.routeRow}>
        <View style={[styles.dot, { borderColor: ui.c.accent, backgroundColor: ui.c.accent }]} />
        <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]} numberOfLines={2}>
          {to}
        </Txt>
      </View>
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════ «بين المدن» — الرحلاتُ المفتوحةُ والحجز

export function IntercityScreen({ onBack, onBookings, onTopup }: { onBack: () => void; onBookings: () => void; onTopup: () => void }) {
  const ui = useUi();
  const app = useAppState();
  const enabled = useIntercityService();
  const { trips, error, reload } = useIntercityTrips(enabled);
  const hasBookings = useHasIntercityBookings();
  const [picked, setPicked] = useState<IntercityTrip | null>(null);

  // مطفأةً لا تُفتح — تعود إلى «حسابي» كما يعيد الأصل (بعد أن تصل إعداداتُ الدولة، لا قبلها)
  useEffect(() => {
    if (!enabled && app.country !== null) onBack();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, app.country]);

  const groups = trips ? groupTrips(trips) : [];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-intercity">
      <Head title={tr('بين المدن')} onBack={onBack} testID="intercity" />
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Txt v="label" color={ui.c.muted} testID="intercity-lede">
          {tr('رحلاتٌ بين المدن يعلنها كباتنُ بتصريحٍ بعد فحص مركباتهم.')}{' '}
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {tr('احجز مقعداً من محفظتك')}
          </Txt>
          {tr('، أو السيارةَ كاملةً نقداً للكابتن — وتلتقيه في نقطة التجمّع.')}
        </Txt>

        {/* **«حجوزاتي» تحت المدخل نفسِه** — لمن له حجزٌ، فيجد ما حجزه حيث حجزه */}
        {hasBookings ? <Button testID="intercity-mine" label={tr('حجوزاتي بين المدن')} kind="soft" size="lg" icon="calendar" onPress={onBookings} /> : null}

        {error ? <Note tone="danger" text={error} testID="intercity-error" /> : null}
        {enabled && trips === null && !error ? <Skeleton height={180} round={radius.card} /> : null}
        {trips?.length === 0 ? (
          <Blank testID="intercity-none" icon="nav" title={tr('لا رحلاتَ معلَنةً الآن')} hint={tr('يعلن الكباتنُ رحلاتِهم قبل موعدها — عُد لاحقاً.')} />
        ) : null}

        {groups.map((group) => (
          <View key={group.key} style={styles.group} testID={`intercity-group-${group.key}`}>
            <View style={styles.line}>
              <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                {tr('من')} {group.route.from_city} {tr('إلى')} {group.route.to_city}
              </Txt>
              <Txt v="caption" color={ui.c.muted}>
                {group.day}
              </Txt>
            </View>
            {group.trips.map((trip) => (
              <TripCard key={trip.id} trip={trip} onBook={() => setPicked(trip)} />
            ))}
          </View>
        ))}
      </ScrollView>

      <BookSheet
        trip={picked}
        onClose={() => setPicked(null)}
        onBooked={reload}
        onMine={() => {
          setPicked(null);
          onBookings();
        }}
        onTopup={onTopup}
      />
    </View>
  );
}

/** **بطاقةُ الرحلة**: الساعةُ والمتاح · المسارُ بنقطتي التجمّع · السعران كما وصلا · «احجز». */
function TripCard({ trip, onBook }: { trip: IntercityTrip; onBook: () => void }) {
  const ui = useUi();
  const left = seatsLeft(trip);
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`intercity-trip-${trip.id}`}>
      <View style={styles.line}>
        <View style={[styles.grow, styles.inline]}>
          <LineIcon name="history" size={16} color={ui.c.muted} />
          <Txt v="label" color={ui.c.text} style={styles.num}>
            {tripClock(trip.departs_at)}
          </Txt>
        </View>
        <View style={[styles.chip, { backgroundColor: left > 0 ? ui.c.successSoft : ui.c.sunken }]}>
          <Txt v="caption" color={left > 0 ? ui.c.success : ui.c.muted} style={styles.strong} testID={`intercity-trip-${trip.id}-left`}>
            {leftText(left)}
          </Txt>
        </View>
      </View>
      <Route from={`${trip.route.from_city} — ${trip.route.from_point}`} to={`${trip.route.to_city} — ${trip.route.to_point}`} />
      <Txt v="label" color={ui.c.muted} testID={`intercity-trip-${trip.id}-prices`}>
        <Txt v="label" color={ui.c.text} style={styles.num}>
          {formatMoney(trip.price_seat, trip.currency)}
        </Txt>{' '}
        {tr('للمقعد ·')}{' '}
        <Txt v="label" color={ui.c.text} style={styles.num}>
          {formatMoney(trip.price_car, trip.currency)}
        </Txt>{' '}
        {tr('للسيارة')}
      </Txt>
      <Button testID={`intercity-trip-${trip.id}-book`} label={left === 0 ? tr('اكتملت المقاعد') : tr('احجز')} kind="primary" size="md" disabled={left === 0} onPress={onBook} />
    </View>
  );
}

/** **ورقةُ الحجز** — مقاعدُ تُدفع من المحفظة، أو السيارةُ كاملةً نقداً للكابتن حين لا مقعدَ محجوزٌ بعد (شرطُ الخادم نفسُه، فلا يُعرض خيارٌ سيُرفض). */
function BookSheet({
  trip,
  onClose,
  onBooked,
  onMine,
  onTopup,
}: {
  trip: IntercityTrip | null;
  onClose: () => void;
  onBooked: () => void;
  onMine: () => void;
  onTopup: () => void;
}) {
  const ui = useUi();
  const { busy, failure, booked, book, reset } = useIntercityBooking();
  const [seats, setSeats] = useState(1);
  const [wholeCar, setWholeCar] = useState(false);
  // **«رحلة مجانية علينا» مطروحةٌ حيث تنطبق** — وله أن يحتفظ بها لرحلةٍ أخرى
  const [keep, setKeep] = useState(false);
  const sending = useRef(false);

  const close = () => {
    reset();
    setSeats(1);
    setWholeCar(false);
    setKeep(false);
    onClose();
  };

  const left = trip ? seatsLeft(trip) : 0;
  // **السيارةُ كاملةً لرحلةٍ لم يُحجز فيها مقعد** — والخادمُ يرفض غيرَها برسالته على أيِّ حال
  const carOpen = trip !== null && trip.seats_booked === 0;
  const car = wholeCar && carOpen;
  const quote = trip?.quotes?.find((row) => row.whole_car === car && (car || row.seats === seats)) ?? null;
  const offered = quote !== null && Number(quote.first_ride_cover) > 0;
  const free = offered && !keep;

  const choice = (on: boolean) => [styles.choice, { backgroundColor: ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line, borderWidth: on ? 2 : 1 }];

  return (
    <Sheet open={trip !== null} onClose={close} title={trip ? tr('من {0} إلى {1}', { 0: trip.route.from_city, 1: trip.route.to_city }) : ''} testID="intercity-sheet" scroll>
      {trip && booked ? (
        <BookedNote
          booked={booked}
          onMine={() => {
            reset();
            setSeats(1);
            setWholeCar(false);
            onMine();
          }}
          onDone={close}
        />
      ) : trip ? (
        <View style={styles.sheet}>
          <Txt v="label" color={ui.c.muted} testID="intercity-sheet-when">
            {tripDay(trip.departs_at)} {tr('· الساعة')} {tripClock(trip.departs_at)} {tr('— تلتقي الكابتنَ في')}{' '}
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {trip.route.from_point}
            </Txt>
            .
          </Txt>

          <View style={styles.gapMd} accessibilityRole="radiogroup" accessibilityLabel={tr('ما تحجز')}>
            <Press testID="intercity-choice-seats" label={tr('مقاعد — يُدفع من محفظتك')} selected={!car} onPress={() => setWholeCar(false)} style={choice(!car)}>
              <LineIcon name="group" size={20} color={ui.c.text} />
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('مقاعد — يُدفع من محفظتك')}
                </Txt>
                <Txt v="caption" color={ui.c.muted}>
                  {formatMoney(trip.price_seat, trip.currency)} {tr('للمقعد، ويعود كاملاً إن ألغيتَ قبل الانطلاق')}
                </Txt>
              </View>
            </Press>
            {carOpen ? (
              <Press testID="intercity-choice-car" label={tr('السيارةُ كاملة — نقداً للكابتن')} selected={car} onPress={() => setWholeCar(true)} style={choice(car)}>
                <LineIcon name="garage" size={20} color={ui.c.text} />
                <View style={styles.grow}>
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {tr('السيارةُ كاملة — نقداً للكابتن')}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted}>
                    {formatMoney(trip.price_car, trip.currency)} {tr('تسلّمه للكابتن بيدك عند الانطلاق')}
                  </Txt>
                </View>
              </Press>
            ) : null}
          </View>

          {/* **العدّادُ بين حدّين**: مقعدٌ على الأقل، ولا فوق المتاح — والخادمُ يعيد العدَّ تحت قفل الرحلة ويرفض بنصّه */}
          {!car ? (
            <View style={[styles.line, styles.seats, { backgroundColor: ui.c.sunken }]}>
              <View style={[styles.grow, styles.inline]}>
                <LineIcon name="group" size={18} color={ui.c.muted} />
                <Txt v="label" color={ui.c.text}>
                  {tr('المقاعد')}
                </Txt>
              </View>
              <Press
                testID="intercity-seats-less"
                label={tr('مقعدٌ أقل')}
                disabled={seats <= 1}
                onPress={() => setSeats((value) => Math.max(1, value - 1))}
                style={[styles.step, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
              >
                <Txt v="title" color={ui.c.text} style={styles.num}>
                  −
                </Txt>
              </Press>
              <Txt v="title" color={ui.c.text} style={[styles.num, styles.count]} testID="intercity-seats-count">
                {seats}
              </Txt>
              <Press
                testID="intercity-seats-more"
                label={tr('مقعدٌ أكثر')}
                disabled={seats >= left}
                onPress={() => setSeats((value) => Math.min(left, value + 1))}
                style={[styles.step, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
              >
                <Txt v="title" color={ui.c.text} style={styles.num}>
                  +
                </Txt>
              </Press>
            </View>
          ) : null}

          <Txt v="caption" color={ui.c.muted} testID="intercity-sheet-fine">
            {car
              ? tr('لا يُخصم شيءٌ من محفظتك — والسيارةُ لك وحدَك، فلا يُحجز فيها مقعدٌ لغيرك.')
              : tr('يُخصم ثمنُ المقاعد من محفظتك لحظةَ الحجز، ويعود كاملاً إن ألغيتَ قبل الانطلاق أو أُلغيت الرحلة.')}
          </Txt>

          {/* **ما سيدفعه بالضبط قبل أن يضغط** — من الخادم لهذا الخيار بعينه */}
          {quote && trip && free ? (
            <FirstRideQuote
              quote={{ covered_amount: quote.first_ride_cover, due_amount: quote.due, max_amount: null }}
              fare={quote.amount}
              currency={trip.currency}
              method={car ? 'cash' : 'wallet'}
              payer={null}
            />
          ) : quote && trip ? (
            <View style={styles.line}>
              <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                {tr('تدفع أنت')}
              </Txt>
              <Txt v="title" color={ui.c.text} style={styles.num} testID="intercity-due">
                {formatMoney(quote.amount, trip.currency)}
              </Txt>
            </View>
          ) : null}
          {offered ? (
            <Press testID="intercity-offer-toggle" label={keep ? intercityOffer.use() : words.remove()} onPress={() => setKeep((value) => !value)} style={styles.link}>
              <Txt v="label" color={ui.c.accentText} style={styles.strong}>
                {keep ? intercityOffer.use() : words.remove()}
              </Txt>
            </Press>
          ) : null}

          {failure ? (
            <Note tone="danger" text={failure.message} testID="intercity-failure">
              {failure.topup ? (
                <Press testID="intercity-topup" label={tr('اشحن محفظتك')} onPress={onTopup} style={styles.link}>
                  <Txt v="label" color={ui.c.accentText} style={styles.strong}>
                    {tr('اشحن محفظتك')}
                  </Txt>
                </Press>
              ) : null}
            </Note>
          ) : null}

          <Button
            testID="intercity-book"
            label={busy ? tr('نرسل…') : car ? tr('احجز السيارة — نقداً') : bookLabel(seats)}
            kind="primary"
            size="lg"
            busy={busy}
            disabled={busy || (!car && left === 0)}
            onPress={() => {
              if (sending.current) return;
              sending.current = true;
              void book(trip, seats, car, free)
                .then((ok) => {
                  if (ok) onBooked();
                })
                .finally(() => {
                  sending.current = false;
                });
            }}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

/** **بعد الحجز** — ما جرى **بمبلغ الخادم** (`amount`) ومن أين يُدفع، وأين يلتقي الكابتن، وإلى «حجوزاتي». */
function BookedNote({ booked, onMine, onDone }: { booked: IntercityBooking; onMine: () => void; onDone: () => void }) {
  const ui = useUi();
  const trip = booked.trip;
  const due = booked.due ?? booked.amount;
  const amount = formatMoney(due, trip.currency);
  const nothing = Number(due) === 0;
  return (
    <View style={styles.sheet} testID="intercity-booked">
      <View style={styles.done} accessibilityRole="summary">
        <View style={[styles.doneMark, { backgroundColor: ui.c.successSoft }]}>
          <LineIcon name="check" size={28} color={ui.c.success} />
        </View>
        <Txt v="title" color={ui.c.text} center testID="intercity-booked-title">
          {booked.whole_car ? tr('حُجزت السيارةُ كاملة') : tr('حُجز لك {0}', { 0: seatsCount(booked.seats) })}
        </Txt>
        <Txt v="label" color={ui.c.muted} center testID="intercity-booked-body">
          {nothing ? (
            intercityOffer.nothing()
          ) : (
            <>
              {booked.payment === 'wallet' ? tr('خُصم') : tr('تدفع')}{' '}
              <Txt v="label" color={ui.c.text} style={styles.num}>
                {amount}
              </Txt>{' '}
              {booked.payment === 'wallet' ? tr('من محفظتك.') : tr('نقداً للكابتن عند الانطلاق.')}
            </>
          )}
          {nothing ? '.' : ''} {tr('تلتقي الكابتنَ في')}{' '}
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {trip.route.from_point}
          </Txt>{' '}
          {tripDay(trip.departs_at)} {tr('الساعة')} {tripClock(trip.departs_at)}.
        </Txt>
      </View>
      <Button testID="intercity-booked-mine" label={tr('حجوزاتي بين المدن')} kind="primary" size="lg" onPress={onMine} />
      <Button testID="intercity-booked-done" label={tr('تمّ')} kind="ghost" size="lg" onPress={onDone} />
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════ «حجوزاتي بين المدن»

const BOOKING_STATUS: Record<IntercityBooking['status'], { text: string; ok: boolean }> = {
  booked: { text: tr('محجوز'), ok: true },
  completed: { text: tr('اكتملت'), ok: false },
  refunded: { text: tr('عاد مالُك'), ok: false },
  cancelled: { text: tr('أُلغي'), ok: false },
};

/** **حالُ الرحلة حين لا تكفي حالُ الحجز** — حجزٌ قائمٌ في رحلةٍ انطلقت يُقال، وحجزٌ عاد مالُه لأن الرحلةَ أُلغيت يُقال سببُه. */
function tripNote(row: IntercityBooking): string | null {
  if (row.trip.status === 'departed' && row.status === 'booked') return tr('انطلقت الرحلة');
  if (row.trip.status === 'cancelled') return tr('أُلغيت الرحلة — ولا شيءَ عليك');
  return null;
}

export function IntercityBookingsScreen({ onBack, onTrips }: { onBack: () => void; onTrips: () => void }) {
  const ui = useUi();
  const service = useIntercityService();
  const { rows, error, busy, notes, cancel } = useMyIntercityBookings();
  const [asking, setAsking] = useState<IntercityBooking | null>(null);

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-intercity-bookings">
      <Head title={tr('حجوزاتي بين المدن')} onBack={onBack} testID="intercity-bookings" />
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? <Note tone="danger" text={error} testID="intercity-bookings-error" /> : null}
        {rows === null && !error ? <Skeleton height={180} round={radius.card} /> : null}
        {rows?.length === 0 ? (
          <Blank testID="intercity-bookings-none" icon="nav" title={tr('لا حجوزاتِ بعد')} hint={service ? tr('احجز مقعداً في رحلةٍ بين المدن يعلنها كابتنٌ بتصريح.') : undefined} />
        ) : null}

        {(rows ?? []).map((row) => (
          <BookingCard key={row.id} row={row} busy={busy === row.id} locked={busy !== null} note={notes[row.id]} onCancel={() => setAsking(row)} />
        ))}

        {/* **بابُ الجديد خلف المفتاح وحدَه** — والقائمُ فوقه يُرى ولو أُطفئ */}
        {service ? <Button testID="intercity-bookings-trips" label={tr('الرحلاتُ المفتوحة')} kind="soft" size="lg" icon="nav" onPress={onTrips} /> : null}
      </ScrollView>

      <Sheet open={asking !== null} onClose={() => setAsking(null)} title={tr('ألغِ الحجز؟')} testID="intercity-cancel-sheet">
        <View style={styles.sheet}>
          <Txt v="label" color={ui.c.muted} testID="intercity-cancel-text">
            {asking?.payment === 'wallet'
              ? tr('يعود مالُك كاملاً إلى محفظتك، ويعود مقعدُك متاحاً لغيرك.')
              : tr('لم تدفع شيئاً بعد — يُلغى حجزُ السيارة وتعود متاحةً لغيرك.')}
          </Txt>
          <Button
            testID="intercity-cancel-go"
            label={tr('نعم، ألغِ الحجز')}
            kind="soft"
            size="lg"
            onPress={() => {
              if (asking) cancel(asking);
              setAsking(null);
            }}
          />
          <Button testID="intercity-cancel-back" label={tr('تراجع')} kind="ghost" size="lg" onPress={() => setAsking(null)} />
        </View>
      </Sheet>
    </View>
  );
}

/** **بطاقةُ الحجز**: اليومُ والساعة والحال · المسارُ بنقطتي التجمّع · المقاعدُ أو السيارة ومبلغُ الخادم ومن أين يُدفع · «ألغِ الحجز» ما دامت الرحلةُ مفتوحة. */
function BookingCard({
  row,
  busy,
  locked,
  note,
  onCancel,
}: {
  row: IntercityBooking;
  busy: boolean;
  locked: boolean;
  note?: { tone: 'ok' | 'danger'; text: string };
  onCancel: () => void;
}) {
  const ui = useUi();
  const status = BOOKING_STATUS[row.status];
  const live = row.status === 'booked';
  const why = tripNote(row);
  return (
    <View
      style={[styles.card, { backgroundColor: ui.c.surface, borderColor: live ? ui.c.accent : ui.c.line, opacity: busy ? 0.6 : 1 }]}
      accessibilityState={{ busy }}
      testID={`intercity-booking-${row.id}`}
    >
      <View style={styles.line}>
        <View style={[styles.grow, styles.inline]}>
          <LineIcon name="calendar" size={16} color={ui.c.muted} />
          <Txt v="caption" color={ui.c.muted} style={styles.grow}>
            {tripDay(row.trip.departs_at)} · {tripClock(row.trip.departs_at)}
          </Txt>
        </View>
        <View style={[styles.chip, { backgroundColor: status.ok ? ui.c.successSoft : ui.c.sunken }]}>
          <Txt v="caption" color={status.ok ? ui.c.success : ui.c.muted} style={styles.strong} testID={`intercity-booking-${row.id}-status`}>
            {status.text}
          </Txt>
        </View>
      </View>
      <Route from={`${row.trip.route.from_city} — ${row.trip.route.from_point}`} to={`${row.trip.route.to_city} — ${row.trip.route.to_point}`} />
      <View style={styles.line}>
        <Txt v="label" color={ui.c.text} style={styles.grow}>
          {row.whole_car ? tr('السيارةُ كاملة') : seatsCount(row.seats)}
        </Txt>
        <Txt v="label" color={ui.c.muted} testID={`intercity-booking-${row.id}-amount`}>
          <Txt v="label" color={ui.c.text} style={styles.num}>
            {formatMoney(row.due ?? row.amount, row.trip.currency)}
          </Txt>{' '}
          · {Number(row.due ?? row.amount) === 0 ? tr('رحلة مجانية علينا') : row.payment === 'wallet' ? tr('من محفظتك') : tr('نقداً للكابتن')}
        </Txt>
      </View>
      {why ? (
        <Txt v="caption" color={ui.c.muted} testID={`intercity-booking-${row.id}-why`}>
          {why}
        </Txt>
      ) : null}
      {note ? <Note tone={note.tone} text={note.text} testID={`intercity-booking-${row.id}-note`} /> : null}
      {/* **الإلغاءُ ما دامت الرحلةُ مفتوحة** — وبعد الانطلاق يرفضه الخادم، فلا يُرسم زرٌّ سيرتدّ */}
      {live && row.trip.status === 'open' ? (
        <Button testID={`intercity-booking-${row.id}-cancel`} label={tr('ألغِ الحجز')} kind="ghost" size="sm" disabled={locked} onPress={onCancel} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  gapSm: { gap: space.sm },
  gapMd: { gap: space.md },
  group: { gap: space.lg },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  chip: { borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 3 },
  sheet: { gap: space.lg },
  choice: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.field, padding: space.lg },
  seats: { borderRadius: radius.field, padding: space.lg },
  count: { minWidth: 36, textAlign: 'center' },
  step: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  done: { alignItems: 'center', gap: space.lg, paddingVertical: space.md },
  doneMark: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
