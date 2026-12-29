// **«بين المدن»** (`/intercity`) بمنطق `screens/t2/IntercityT2.tsx` ونصوصِها حرفاً — «أعلن رحلة» (خلف المفتاح) و«رحلاتُك» (تُقرأ ولو أُطفئ:
// ركّابٌ حجزوا ينتظرونه). الكابتنُ سيّدُ رحلته: يعلنها بمقاعدها وأقلِّ عددٍ ينطلق به، ويلغيها قبل المهلة بلا أثر، وينطلق وينهي.
// الأفعالُ ورسائلُها من `useIntercityBoard` المنقول — ومهلةُ الإلغاء لا تُنشر فلا يُكتب رقمُها هنا. ولا مالَ يُحسب: السعران كما وصلا.
//
// **الفرقُ عن الأصل — يُذكر**: موعدُ الانطلاق هناك منتقي النظام (`datetime-local`)؛ وهنا يومٌ يُختار من شرائحَ (أربعةَ عشرَ يوماً) وساعةٌ
// تُكتب بخانتين — بلا مكتبةِ منتقٍ جديدة. والخلفيّةُ ترفض الأقربَ من مهلتها برسالتها كما في الأصل.

import { type ComponentRef, type ReactNode, useMemo, useRef, useState } from 'react';
import { Linking, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Chip, LineIcon, Press, Txt, useUi } from '@taxo/ui';

import type { IntercityRoute, IntercityTrip } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { useIntercityBoard } from '@/lib/guarantees';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { DISPLAY_LOCALE, currencyLabel, digits, formatAmount } from '@/lib/utils';
import { countSeats } from '@/screens/t2/count';

import { Board, BoardCard, Empty, Hint, Lede, MoneyLines, Note, Section, Waiting, boardStyles } from './parts';

/** أقصى مقاعد الإعلان — سيّارةُ التصريح أربعةُ مقاعدَ على الأقلّ، والخلفيّةُ تعيد الفحصَ بمقاعد تصريحه وترفض بنصّها */
const MAX_SEATS = 4;
/** كم يوماً قادماً يُعرض للاختيار */
const DAYS_AHEAD = 14;

const STATUS: Record<IntercityTrip['status'], { text: string; tone: 'ok' | 'warn' | 'plain' }> = {
  open: { text: tr('مفتوحة'), tone: 'ok' },
  departed: { text: tr('انطلقت'), tone: 'warn' },
  completed: { text: tr('اكتملت'), tone: 'plain' },
  cancelled: { text: tr('أُلغيت'), tone: 'plain' },
};

/** «الخميس 8 أكتوبر · 07:30» — الساعةُ بخاناتٍ لاتينيّةٍ و24 ساعة، بتوقيت الجهاز */
function when(iso: string): { day: string; time: string } {
  const at = new Date(iso);
  return {
    day: digits(at.toLocaleDateString(DISPLAY_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })),
    time: digits(at.toLocaleTimeString(DISPLAY_LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })),
  };
}

const digitsOnly = (text: string) => text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '');

export function Intercity({ onBack }: { onBack: () => void }) {
  const { enabled, routes, trips, error, busy, notes, posting, post, act } = useIntercityBoard();

  return (
    <Board testID="captain-intercity" title={tr('بين المدن')} onBack={onBack}>
      <Lede
        before={tr('رحلتُك بين مدينتين — تعلنها بمقاعدها وأقلِّ عددٍ تنطلق به، فيحجز الركّابُ مقاعدَ من محافظهم أو السيارةَ كاملةً نقداً لك.')}
        strong={tr('وتلتقيهم في نقطة التجمّع.')}
        after=""
      />

      {error ? <Note tone="danger" text={error} testID="intercity-error" /> : null}

      {trips === null ? (
        error ? null : (
          <Waiting testID="intercity-loading" />
        )
      ) : (
        <>
          {/* الإعلانُ خلف المفتاح — ومطفأً لا نموذجَ يَعِد بما سيُرفض */}
          {enabled ? (
            <>
              <Section title={tr('أعلن رحلة')} />
              <PostForm routes={routes ?? []} busy={busy === 'post'} locked={busy !== null} note={posting} onPost={post} />
            </>
          ) : null}

          <Section title={tr('رحلاتُك')} count={trips.length > 0 ? trips.length : undefined} />
          {trips.length === 0 ? (
            <Empty testID="intercity-empty" text={enabled ? tr('لم تعلن رحلةً بعد. أعلنها أعلاه — وتظهر للركّاب في سوقك حتى موعدها.') : tr('لا رحلاتِ لك.')} />
          ) : (
            trips.map((trip) => <TripCard key={trip.id} trip={trip} busy={busy === trip.id} locked={busy !== null} note={notes[trip.id]} onAct={(kind) => act(trip, kind)} />)
          )}
        </>
      )}
    </Board>
  );
}

/** العدّادُ بين حدّين — «−  2  +» */
function Stepper({ testID, label, value, min, max, onChange }: { testID: string; label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  const ui = useUi();
  const step = (disabled: boolean) => [styles.step, { backgroundColor: ui.c.sunken, opacity: disabled ? 0.4 : 1 }];
  return (
    <View style={styles.stepper}>
      <Press testID={`${testID}-less`} label={tr('{0}: أقل', { 0: label })} disabled={value <= min} onPress={() => onChange(Math.max(min, value - 1))} style={step(value <= min)}>
        <Txt v="heading">−</Txt>
      </Press>
      <Txt v="heading" style={styles.count} testID={`${testID}-value`}>
        {digits(String(value))}
      </Txt>
      <Press testID={`${testID}-more`} label={tr('{0}: أكثر', { 0: label })} disabled={value >= max} onPress={() => onChange(Math.min(max, value + 1))} style={step(value >= max)}>
        <Txt v="heading">+</Txt>
      </Press>
    </View>
  );
}

/** نموذجُ الإعلان — المسارُ من مسارات سوقه بسعريه، والموعد، والمقاعدُ (١–٤)، وأقلُّ ما ينطلق به (١ إلى المقاعد) */
function PostForm({
  routes,
  busy,
  locked,
  note,
  onPost,
}: {
  routes: IntercityRoute[];
  busy: boolean;
  locked: boolean;
  note: { tone: 'ok' | 'danger'; text: string } | null;
  onPost: (body: { route_id: string; departs_at: string; seats: number; min_seats: number }) => Promise<boolean>;
}) {
  const ui = useUi();
  const [routeId, setRouteId] = useState<string | null>(null);
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const [hour, setHour] = useState('');
  const [minute, setMinute] = useState('');
  const minuteRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [seats, setSeats] = useState(MAX_SEATS);
  const [minSeats, setMinSeats] = useState(1);
  // عملةُ سوقه من الإعدادات — المسارُ لا يحمل عملتَه، ومساراتُه كلُّها في سوقه
  const { user } = useSession();
  const code = useCountryConfig(user?.country_code)?.currency;
  const cur = currencyLabel(code);

  // الأيّامُ القادمة: «اليوم» و«غداً» ثمّ اليومُ باسمه وتاريخه
  const days = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return Array.from({ length: DAYS_AHEAD }, (_, index) => {
      const at = new Date(start);
      at.setDate(start.getDate() + index);
      const name = index === 0 ? tr('اليوم') : index === 1 ? tr('غداً') : digits(at.toLocaleDateString(DISPLAY_LOCALE, { weekday: 'short', day: 'numeric', month: 'short' }));
      return { at, name };
    });
  }, []);

  // الموعدُ لحظةٌ بتوقيت الجهاز — ولا يُقبل ما مضى (حدُّ الأصل: `min` = الآن)
  const picked = dayIndex === null ? undefined : days[dayIndex];
  let departs: Date | null = null;
  if (picked && hour !== '' && minute.length === 2 && Number(hour) <= 23 && Number(minute) <= 59) {
    departs = new Date(picked.at);
    departs.setHours(Number(hour), Number(minute), 0, 0);
    if (departs.getTime() <= Date.now()) departs = null;
  }
  const ready = routeId !== null && departs !== null;

  if (routes.length === 0) {
    return <Empty testID="intercity-no-routes" text={tr('لا مساراتٍ مفعّلةً في سوقك بعد — يضيفها TAXO بين المدن بسعري المقعد والسيارة.')} />;
  }

  const box = [styles.timeBox, { backgroundColor: ui.c.sunken, color: ui.c.text, fontFamily: fonts.medium }];

  return (
    <View style={[styles.form, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="intercity-form">
      <Txt v="label" color={ui.c.muted} style={boardStyles.strong}>
        {tr('المسار')}
      </Txt>
      <View style={styles.routes} accessibilityRole="radiogroup" accessibilityLabel={tr('المسار')}>
        {routes.map((route) => {
          const on = route.id === routeId;
          return (
            <Press
              key={route.id}
              testID={`intercity-route-${route.id}`}
              label={`${tr('من')} ${route.from_city} ${tr('إلى')} ${route.to_city}`}
              selected={on}
              onPress={() => setRouteId(route.id)}
              style={[styles.route, { backgroundColor: on ? ui.c.warningSoft : ui.c.sunken, borderColor: on ? ui.c.accent : 'transparent' }]}
            >
              <Txt v="bodyStrong">
                {tr('من')} {route.from_city} {tr('إلى')} {route.to_city}
              </Txt>
              <Txt v="caption" color={ui.c.muted}>
                {route.from_point}
              </Txt>
              <Txt v="caption" color={ui.c.muted}>
                {formatAmount(route.price_seat, code)} {cur} {tr('للمقعد ·')} {formatAmount(route.price_car, code)} {cur} {tr('للسيارة')}
              </Txt>
            </Press>
          );
        })}
      </View>

      <Txt v="label" color={ui.c.muted} style={boardStyles.strong}>
        {tr('موعد الانطلاق')}
      </Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days} keyboardShouldPersistTaps="handled" testID="intercity-days">
        {days.map((day, index) => (
          <Chip key={day.name} testID={`intercity-day-${index}`} label={day.name} selected={index === dayIndex} onPress={() => setDayIndex(index)} />
        ))}
      </ScrollView>
      {/* الساعةُ من اليسار كالأرقام: ساعة : دقيقة */}
      <View style={styles.time} accessibilityLabel={tr('موعد الانطلاق')}>
        <LineIcon name="history" size={20} color={ui.c.muted} />
        <TextInput
          testID="intercity-hour"
          accessibilityLabel={`${tr('موعد الانطلاق')} — ${ui.pick('ساعة', 'HH')}`}
          value={hour}
          placeholder={ui.pick('ساعة', 'HH')}
          placeholderTextColor={ui.c.muted}
          keyboardType="number-pad"
          maxLength={2}
          onChangeText={(text) => {
            const next = digitsOnly(text);
            setHour(next);
            if (next.length === 2) minuteRef.current?.focus();
          }}
          style={box}
        />
        <Txt v="heading" color={ui.c.muted}>
          :
        </Txt>
        <TextInput
          ref={minuteRef}
          testID="intercity-minute"
          accessibilityLabel={`${tr('موعد الانطلاق')} — ${ui.pick('دقيقة', 'MM')}`}
          value={minute}
          placeholder={ui.pick('دقيقة', 'MM')}
          placeholderTextColor={ui.c.muted}
          keyboardType="number-pad"
          maxLength={2}
          onChangeText={(text) => setMinute(digitsOnly(text))}
          style={box}
        />
      </View>

      <View style={styles.row}>
        <LineIcon name="group" size={20} color={ui.c.muted} />
        <Txt v="label" style={styles.grow}>
          {tr('المقاعد')}
        </Txt>
        <Stepper
          testID="intercity-seats"
          label={tr('المقاعد')}
          value={seats}
          min={1}
          max={MAX_SEATS}
          onChange={(next) => {
            setSeats(next);
            // أقلُّ ما ينطلق به لا يزيد على المقاعد — شرطُ الخلفيّة نفسُه، فلا يُترك رقمٌ سيُرفض
            setMinSeats((current) => Math.min(current, next));
          }}
        />
      </View>
      <View style={styles.row}>
        <LineIcon name="flag" size={20} color={ui.c.muted} />
        <Txt v="label" style={styles.grow}>
          {tr('أقلُّ عددٍ أنطلق به')}
        </Txt>
        <Stepper testID="intercity-min" label={tr('أقلُّ عددٍ أنطلق به')} value={minSeats} min={1} max={seats} onChange={setMinSeats} />
      </View>
      <Hint text={tr('إن لم يبلغه المحجوزُ قبل المهلة أُلغيت الرحلةُ وحدَها، وعاد إلى كلِّ راكبٍ مالُه كاملاً — بلا أثرٍ عليك.')} />

      {note ? <Note tone={note.tone} text={note.text} testID="intercity-post-note" /> : null}

      <Button
        testID="intercity-post"
        label={busy ? tr('نرسل…') : tr('أعلن الرحلة')}
        disabled={!ready || locked}
        busy={busy}
        onPress={() => {
          if (routeId === null || departs === null || locked) return;
          void onPost({ route_id: routeId, departs_at: departs.toISOString(), seats, min_seats: minSeats }).then((ok) => {
            if (ok) {
              setDayIndex(null);
              setHour('');
              setMinute('');
            }
          });
        }}
      />
    </View>
  );
}

/** بطاقةُ الرحلة — الموعدُ والحال · المسارُ بنقطتَي التجمّع · المقاعدُ والسعران كما وصلا · الركّابُ حين يصلون · الأفعال.
 *  والإلغاءُ بتأكيدٍ تحت البطاقة: فعلٌ يردّ المالَ إلى كلِّ راكبٍ لا يقع بلمسةٍ واحدة */
function TripCard({
  trip,
  busy,
  locked,
  note,
  onAct,
}: {
  trip: IntercityTrip;
  busy: boolean;
  locked: boolean;
  note?: { tone: 'ok' | 'danger'; text: string };
  onAct: (kind: 'cancel' | 'depart' | 'complete') => void;
}) {
  const ui = useUi();
  const [asking, setAsking] = useState(false);
  const status = STATUS[trip.status];
  const slot = when(trip.departs_at);
  const cur = currencyLabel(trip.currency);
  const live = trip.status === 'open' || trip.status === 'departed';

  let actions: ReactNode = null;
  if (trip.status === 'open') {
    actions = asking ? (
      <View style={[styles.ask, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID={`intercity-${trip.id}-ask`}>
        <Txt v="bodyStrong">{tr('ألغِ الرحلة؟')}</Txt>
        <Txt v="label" color={ui.c.text}>
          {tr('قبل المهلة بلا أثرٍ عليك، ويُردّ لكلِّ راكبٍ مالُه كاملاً.')}
        </Txt>
        <View style={boardStyles.actions}>
          <View style={boardStyles.action}>
            <Button
              testID={`intercity-${trip.id}-cancel-yes`}
              kind="danger"
              size="md"
              label={tr('نعم، ألغِها')}
              disabled={locked}
              busy={busy}
              onPress={() => {
                setAsking(false);
                onAct('cancel');
              }}
            />
          </View>
          <View style={boardStyles.action}>
            <Button testID={`intercity-${trip.id}-cancel-no`} kind="soft" size="md" label={tr('تراجع')} onPress={() => setAsking(false)} />
          </View>
        </View>
      </View>
    ) : (
      <>
        <View style={boardStyles.actions}>
          <View style={boardStyles.action}>
            <Button
              testID={`intercity-${trip.id}-depart`}
              size="md"
              label={busy ? tr('نرسل…') : tr('انطلقتُ')}
              disabled={locked}
              busy={busy}
              onPress={() => {
                if (!locked) onAct('depart');
              }}
            />
          </View>
          <View style={boardStyles.action}>
            <Button testID={`intercity-${trip.id}-cancel`} kind="soft" size="md" label={tr('ألغِ الرحلة')} disabled={locked} onPress={() => setAsking(true)} />
          </View>
        </View>
        <Hint center text={tr('«ألغِ الرحلة» قبل المهلة بلا أثر، ويُردّ للركّاب كاملاً.')} />
      </>
    );
  } else if (trip.status === 'departed') {
    actions = (
      <Button
        testID={`intercity-${trip.id}-complete`}
        label={busy ? tr('نرسل…') : tr('وصلتُ — أنهِ الرحلة')}
        disabled={locked}
        busy={busy}
        onPress={() => {
          if (!locked) onAct('complete');
        }}
      />
    );
  }

  return (
    <BoardCard
      testID={`intercity-${trip.id}`}
      icon="nav"
      when={slot.day}
      time={slot.time}
      chip={status.text}
      from={`${trip.route.from_city} — ${trip.route.from_point}`}
      to={`${trip.route.to_city} — ${trip.route.to_point}`}
      lit={trip.status === 'departed'}
    >
      <MoneyLines
        first={`${tr('محجوزٌ')} ${digits(String(trip.seats_booked))} ${tr('من')} ${countSeats(trip.seats_offered)} ${tr('· وأقلُّ ما تنطلق به')} ${digits(String(trip.min_seats))}`}
        second={`${formatAmount(trip.price_seat, trip.currency)} ${cur} ${tr('للمقعد ·')} ${formatAmount(trip.price_car, trip.currency)} ${cur} ${tr('للسيارة')}`}
      />

      {/* **ما يقبضه من هذه الرحلة وكيف** (0263) — رقما الخادم: نقداً بيده، وما يصل محفظتَه حين ينهيها (قبل العمولة) */}
      {Number(trip.cash_due ?? 0) > 0 || Number(trip.to_wallet ?? 0) > 0 ? (
        <View testID={`intercity-${trip.id}-money`}>
          <MoneyLines
            first={`${ui.pick('تحصّل نقداً', 'À encaisser')} ${formatAmount(trip.cash_due ?? '0', trip.currency)} ${cur}`}
            second={`${ui.pick('ويصل محفظتك', 'Sur votre portefeuille')} ${formatAmount(trip.to_wallet ?? '0', trip.currency)} ${cur}`}
          />
        </View>
      ) : null}

      {/* الركّابُ كما ينشرهم الباب: الاسمُ قبل الانطلاق بساعة، والرقمُ عند الانطلاق وحدَه — فلا يُطلب ما لم يصل */}
      {trip.passengers.length > 0 ? (
        <View style={styles.people} accessibilityLabel={tr('الركّاب')} testID={`intercity-${trip.id}-people`}>
          {trip.passengers.map((person, index) => (
            <View key={`${person.name}-${index}`} style={[styles.person, { backgroundColor: ui.c.sunken }]}>
              <LineIcon name="account" size={18} color={ui.c.muted} />
              <Txt v="label" style={[styles.grow, boardStyles.strong]} numberOfLines={1}>
                {person.name}
              </Txt>
              <Txt v="caption" color={ui.c.muted}>
                {countSeats(person.seats)}
              </Txt>
              {person.phone ? (
                <Press
                  testID={`intercity-${trip.id}-call-${index}`}
                  label={tr('اتصل بـ{0}', { 0: person.name })}
                  onPress={() => void Linking.openURL(`tel:${person.phone}`).catch(() => undefined)}
                  style={[styles.call, { backgroundColor: ui.c.surface }]}
                >
                  <LineIcon name="phone" size={16} color={ui.c.accentText} />
                  <Txt v="caption" color={ui.c.text} style={styles.ltr}>
                    {`\u2066${person.phone}\u2069`}
                  </Txt>
                </Press>
              ) : null}
            </View>
          ))}
        </View>
      ) : live && trip.seats_booked > 0 ? (
        <Hint text={tr('تظهر أسماءُ ركّابك قبل الانطلاق بساعة، وأرقامُهم حين تنطلق.')} />
      ) : null}

      {actions}
      {note ? <Note tone={note.tone} text={note.text} testID={`intercity-${trip.id}-note`} /> : null}
    </BoardCard>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  ltr: { writingDirection: 'ltr' },
  form: { borderRadius: radius.card, borderWidth: 1, padding: space.lg, gap: space.lg },
  routes: { gap: space.md },
  route: { borderRadius: radius.field, borderWidth: 1, padding: space.lg, gap: 2 },
  days: { gap: space.md, paddingVertical: 2 },
  time: { flexDirection: 'row', alignItems: 'center', gap: space.md, direction: 'ltr', alignSelf: 'flex-start' },
  timeBox: { width: 64, height: 48, borderRadius: radius.field, textAlign: 'center', fontSize: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md, direction: 'ltr' },
  step: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 24, textAlign: 'center' },
  ask: { borderRadius: radius.field, padding: space.lg, gap: space.md },
  people: { gap: space.md },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  call: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingVertical: 6, paddingHorizontal: space.md, minHeight: 36 },
});
