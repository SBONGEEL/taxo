// **أرباحي** — `/wallet/earnings` في جرد الكابتن («تفاصيل الأرباح»). بُنيت بلغة ج (الرأسُ البرتقاليّ والبطاقات) فوق منطق الشاشة الحاليّة
// نفسِه (`screens/Earnings.tsx` وأجزائها `EarningsDays` · `WeeklyDigestT2` · `QualityT2` · `GoalsT2` · `OfferDiscountsT2`) ونصوصِها حرفاً.
//
// **ولا حسابَ مالٍ هنا**: الأرقامُ تصل مجموعةً من `GET /drivers/me/earnings` ولا يُطرح رقمٌ من رقم؛ والأعمدةُ تُرسم بـ`peak_share` كما تصل؛
// والصافي قد يكون سالباً ولا يُقصّ عند الصفر (يومٌ كلُّه كاش وعليه عمولة) — فيُقال سببُه تحته. وما لم يُقَس لا يُرسم.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space, useRetry } from '@taxo/core';
import { IconButton, LineIcon, OrangeHeader, Press, Skeleton, Txt, useBarClearance, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import {
  getEarnings,
  getMyGoals,
  getMyOfferDiscounts,
  getMyQuality,
  getWeeklyDigest,
  type MyGoals,
  type MyOfferDiscounts,
  type MyQuality,
} from '@/api/endpoints';
import type { Earnings as EarningsData, EarningsDay, WeeklyDigest } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { DISPLAY_LOCALE, digits, formatAmount } from '@/lib/utils';
import { countRides, hoursClock, workedHours } from '@/screens/t2/count';

type Period = EarningsData['period'];

const PERIOD_LABEL: Record<Period, string> = { today: tr('اليوم'), week: tr('الأسبوع'), month: tr('الشهر') };
const PERIODS: Period[] = ['today', 'week', 'month'];

/** عمّا تُقارَن النسبة — النافذةُ السابقةُ المساويةُ لها حتى الساعة نفسِها */
const COMPARED_TO: Record<Period, string> = {
  today: tr('عن أمس حتى هذه الساعة'),
  week: tr('عن الأسبوع الماضي'),
  month: tr('عن الشهر الماضي'),
};

function changeText(percent: number): string {
  if (percent > 0) return `+${percent}%`;
  if (percent < 0) return `−${Math.abs(percent)}%`;
  return '0%';
}

interface Props {
  /** صفحةٌ داخليّةٌ برجوع — وبلا رجوعٍ حين تكون هي التبويب */
  onBack?: () => void;
  /** تُقرأ الأرقامُ من جديد عند كلِّ ظهور */
  active?: boolean;
}

export function Earnings({ onBack, active = true }: Props) {
  const ui = useUi();
  const clearance = useBarClearance();
  const [period, setPeriod] = useState<Period>('today');
  const [data, setData] = useState<EarningsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // كليك أردنيٌّ لا يُذكر حيث لا يعمل — مفتاحُ السوق نفسُه
  const { profile } = useDriver();
  const cliqMarket = useCountryConfig(profile?.user?.country_code)?.features.cliq_enabled === true;

  const load = useCallback(async () => {
    setData(null);
    setError(null);
    setData(await getEarnings(period));
  }, [period]);

  const again = useRetry(active && error !== null && data === null);
  useEffect(() => {
    if (!active) return;
    load().catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الأرباح')));
  }, [load, active, again]);

  // الإشارةُ من النصّ — لا طرحَ ولا مقارنةَ بصفر
  const negative = data ? data.net.trimStart().startsWith('-') : false;
  const currency = data ? CURRENCY_LABEL[data.currency] : '';

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-earnings">
      <OrangeHeader testID="earnings-header">
        <View style={styles.head}>
          {onBack ? <IconButton testID="earnings-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader /> : null}
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="earnings-title">
            {tr('أرباحي')}
          </Txt>
        </View>
        <View style={[styles.periods, { backgroundColor: ui.c.headerInk }]} accessibilityRole="tablist" accessibilityLabel={tr('الفترة')}>
          {PERIODS.map((key) => (
            <Press
              key={key}
              testID={`earnings-period-${key}`}
              role="tab"
              selected={key === period}
              label={PERIOD_LABEL[key]}
              onPress={() => setPeriod(key)}
              outerStyle={styles.grow}
              style={[styles.period, key === period ? { backgroundColor: ui.c.surface } : null]}
            >
              <Txt v="label" color={key === period ? ui.c.text : ui.c.onInk} style={styles.strong}>
                {PERIOD_LABEL[key]}
              </Txt>
            </Press>
          ))}
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingBottom: (onBack ? space.section : clearance) + space.lg }]} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="earnings-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        {data === null ? (
          error ? null : (
            <View style={styles.stack} testID="earnings-loading">
              <Skeleton height={150} round={radius.card} />
              <Skeleton height={190} round={radius.card} />
            </View>
          )
        ) : (
          <>
            <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="earnings-net">
              <View style={styles.netRow}>
                <Txt style={[styles.netNum, { color: negative ? ui.c.danger : ui.c.text }]} testID="earnings-net-amount">
                  {formatAmount(data.net, data.currency)}
                </Txt>
                <Txt v="label" color={ui.c.muted} style={styles.strong}>
                  {currency}
                </Txt>
              </View>
              <Txt v="label" color={ui.c.muted} testID="earnings-net-caption">
                {tr('صافي ما دخل محفظتك')}
              </Txt>
              <View style={styles.subRow}>
                {data.change_percent === null ? null : (
                  <Txt v="caption" color={data.change_percent > 0 ? ui.c.success : ui.c.muted} style={styles.strong} testID="earnings-change">
                    {`${changeText(data.change_percent)} ${COMPARED_TO[data.period]}`}
                  </Txt>
                )}
                <Txt v="caption" color={ui.c.muted} testID="earnings-rides">
                  {countRides(data.completed_rides)}
                </Txt>
                {/* «31 ساعة» حيث المفتاحُ مشتعلٌ وحدَه: `null` «لم يُقَس» فلا يُرسم */}
                {data.online_minutes == null ? null : (
                  <Txt v="caption" color={ui.c.muted} testID="earnings-hours">
                    {workedHours(data.online_minutes)}
                  </Txt>
                )}
              </View>
            </View>

            {/* أيّامُ النافذة — و«اليوم» يومٌ واحدٌ هو الرقمُ فوقه */}
            {(data.days ?? []).length > 1 ? <Days days={data.days} currency={currency} code={data.currency} /> : null}

            <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="earnings-break">
              <Line label={tr('أرباح الرحلات')} value={formatAmount(data.wallet_earnings, data.currency)} testID="earnings-line-wallet" />
              <Line label={tr('عمولة')} value={formatAmount(data.commission, data.currency)} testID="earnings-line-commission" />
              {/* البقشيشُ دخلَ المحفظة بلا عمولةٍ عليه — سطرٌ مستقلٌّ حين يوجد */}
              {Number(data.tips) > 0 ? <Line label={tr('بقشيش — كاملاً بلا عمولة')} value={formatAmount(data.tips, data.currency)} tone="ok" testID="earnings-line-tips" /> : null}
              {Number(data.advance_repaid) > 0 ? <Line label={tr('سدادُ سلفة')} value={formatAmount(data.advance_repaid, data.currency)} testID="earnings-line-advance" /> : null}
              <Line label={tr('مُحصَّل مباشرة')} value={`${formatAmount(data.directly_collected, data.currency)} ${currency}`} testID="earnings-line-direct" />
              <Txt v="caption" color={ui.c.muted} testID="earnings-hint">
                {cliqMarket
                  ? tr('كاش وكليك قبضتَهما من الركّاب مباشرةً — لا تدخل رصيد محفظتك، وتظهر هنا لأنها من دخلك.')
                  : tr('كاشٌ قبضتَه من الركّاب مباشرةً — لا يدخل رصيد محفظتك، ويظهر هنا لأنه من دخلك.')}
              </Txt>
              {negative ? (
                <Txt v="caption" color={ui.c.warning} testID="earnings-negative">
                  {tr('العمولة تجاوزت أرباح المحفظة في هذه الفترة — عمولةُ الرحلات النقدية تُخصم من رصيدك ولو لم يمرّ مالُها به.')}
                </Txt>
              ) : null}
            </View>

            <WeeklyDigestCard />
            <QualityCard />
            <GoalsCard />
            <OfferDiscountsCard />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Line({ label, value, tone, strong, testID }: { label: string; value?: string; tone?: 'ok'; strong?: boolean; testID?: string }) {
  const ui = useUi();
  const ink = tone === 'ok' ? ui.c.success : ui.c.text;
  return (
    <View style={styles.line} testID={testID}>
      <Txt v="label" color={strong ? ui.c.text : tone === 'ok' ? ui.c.success : ui.c.muted} style={[styles.grow, strong ? styles.strong : null]}>
        {label}
      </Txt>
      {value === undefined ? null : (
        <Txt v="label" color={ink} style={styles.value}>
          {value}
        </Txt>
      )}
    </View>
  );
}

// ── أيّامُ النافذة: عمودٌ لكلِّ يومٍ بيوم الدولة، واليومُ بالبرتقاليّ وقيمتُه فوقه ─────────────────────────────────────────────

/** `getDay()`: الأحدُ صفر — والحرفُ كما رُسم */
const WEEKDAY_LETTER = [tr('ح'), tr('ن'), tr('ث'), tr('ر'), tr('خ'), tr('ج'), tr('س')];
const WEEKDAY_NAME = [tr('الأحد'), tr('الاثنين'), tr('الثلاثاء'), tr('الأربعاء'), tr('الخميس'), tr('الجمعة'), tr('السبت')];
/** أطولُ عمودٍ — كما رُسم */
const BAR_MAX = 86;

/** تاريخُ يوم الدولة كما وصل (`YYYY-MM-DD`) — بلا مِنطقةٍ تُزيحه إلى أمس */
function calendarDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, date ?? 1);
}

function Days({ days, currency, code }: { days: EarningsDay[]; currency: string; code: string }) {
  const ui = useUi();
  const month = days.length > 7;
  // مقياسٌ واحدٌ للصاعد والنازل: حصّتان بإشارتيهما من أكبر يوم — رسمٌ لا حسابُ مال
  const up = Math.max(0, ...days.map((day) => day.peak_share));
  const down = Math.max(0, ...days.map((day) => -day.peak_share));
  const scale = BAR_MAX / (up + down || 1);
  const upZone = Math.max(6, up * scale);
  const last = days.length - 1;

  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} accessibilityLabel={tr('صافي كلِّ يوم')} testID="earnings-days">
      <View style={[styles.days, month ? styles.daysMonth : null]}>
        {days.map((day, index) => {
          const date = calendarDay(day.day);
          const today = index === last;
          const share = day.peak_share;
          const label = month ? ((last - index) % 7 === 0 ? String(date.getDate()) : '') : (WEEKDAY_LETTER[date.getDay()] ?? '');
          return (
            <View
              key={day.day}
              style={styles.dayCol}
              accessible
              accessibilityLabel={`${WEEKDAY_NAME[date.getDay()] ?? ''} ${date.getDate()}/${date.getMonth() + 1}: ${formatAmount(day.net, code)} ${currency}`}
              testID={`earnings-day-${index}`}
            >
              <View style={[styles.dayUp, { height: upZone + 20 }]}>
                {today && !month ? (
                  <Txt style={[styles.dayVal, { color: ui.c.text }]} numberOfLines={1}>
                    {formatAmount(day.net, code)}
                  </Txt>
                ) : null}
                {share > 0 ? (
                  <View style={[styles.bar, { height: Math.max(4, share * scale), backgroundColor: today ? ui.c.accent : ui.c.sunken }]} />
                ) : share === 0 ? (
                  <View style={[styles.barEmpty, { borderColor: ui.c.line }]} />
                ) : null}
              </View>
              {/* يومٌ سالبٌ يتدلّى تحت خطِّ الصفر بلون الخطر — وبلا يومٍ سالبٍ لا خطَّ */}
              {down > 0 ? (
                <View style={[styles.dayDown, { height: down * scale, borderTopColor: ui.c.line }]}>
                  {share < 0 ? <View style={[styles.bar, styles.barNeg, { height: Math.max(4, -share * scale), backgroundColor: ui.c.danger }]} /> : null}
                </View>
              ) : null}
              <Txt v="caption" color={today ? ui.c.text : ui.c.muted} style={today ? styles.strong : null} numberOfLines={1}>
                {label || ' '}
              </Txt>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// ── ملخّصُ الأسبوع الماضي — مستقلٌّ عن الفترة أعلاه ───────────────────────────────────────────────────────────────────

function weekday(value: string): string {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`));
}

function hourLabel(hour: number): string {
  return digits(`${String(hour).padStart(2, '0')}:00`);
}

function WeeklyDigestCard() {
  const ui = useUi();
  const [data, setData] = useState<WeeklyDigest | null>(null);
  useEffect(() => {
    getWeeklyDigest()
      .then(setData)
      .catch(() => undefined);
  }, []);
  if (data === null) return null;
  const change = data.earned_change_percent;
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="earnings-weekly">
      <Line label={tr('ملخّص الأسبوع الماضي')} value={countRides(data.completed_rides)} strong />
      <Line label={tr('ما كسبته فعلاً')} value={`${formatAmount(data.earned, data.currency)} ${CURRENCY_LABEL[data.currency]}`} />
      {change !== null ? <Line label={tr('مقارنةً بالأسبوع السابق')} value={digits(`${change > 0 ? '+' : ''}${change}%`)} tone={change >= 0 ? 'ok' : undefined} /> : null}
      <Line label={tr('رحلات الأسبوع السابق')} value={countRides(data.previous_rides)} />
      {data.online_minutes !== null ? <Line label={tr('ساعات الاتصال')} value={hoursClock(data.online_minutes)} /> : null}
      {data.best_day ? <Line label={tr('أفضل يوم')} value={weekday(data.best_day)} /> : null}
      {(data.best_hours ?? []).length > 0 ? <Line label={tr('أكثر ساعاتك رحلات')} value={data.best_hours.map((item) => hourLabel(item.hour)).join(' · ')} /> : null}
      {data.rating_average !== null ? <Line label={tr('تقييمك هذا الأسبوع')} value={`${digits(data.rating_average.toFixed(2))} ★ (${digits(String(data.rating_count))})`} /> : null}
      <Txt v="caption" color={ui.c.muted}>
        {tr('الأسبوع سبعة أيام كاملة تنتهي بأمس. «ما كسبته فعلاً» كلُّ ما حصّلته ناقصاً العمولة والاقتطاعات.')}
      </Txt>
    </View>
  );
}

// ── «درجتي» — حيث مفتاحُها مشتعلٌ وحدَه ────────────────────────────────────────────────────────────────────────────

const PARTS: { key: string; label: string }[] = [
  { key: 'acceptance', label: 'قبول الطلبات' },
  { key: 'cancellation', label: 'الالتزام بعد القبول' },
  { key: 'rating', label: 'تقييم الركّاب' },
  { key: 'complaints', label: 'خلوّ من اعتراضات الدفع' },
  { key: 'completed', label: 'الرحلات المكتملة' },
];

const TIPS: Record<string, string> = {
  acceptance: 'اقبل ما يصلك من طلباتٍ أكثر — كلُّ عرضٍ يمرّ بلا ردٍّ يُحسب.',
  cancellation: 'لا تلغِ بعد القبول إلا لضرورة — الإلغاءُ يؤخّر الراكبَ ويُحسب عليك.',
  rating: 'اعتنِ بنظافة السيارة والتحيّة والقيادة الهادئة — التقييمُ يأتي منها.',
  complaints: 'اتّفق مع الراكب على الدفع بوضوحٍ قبل نهاية الرحلة — الاعتراضاتُ تُحسب عليك.',
  completed: 'رحلاتٌ مكتملةٌ أكثر ترفع درجتك — اتّصل في ساعات الذروة.',
};

function QualityCard() {
  const ui = useUi();
  const [data, setData] = useState<MyQuality | null>(null);
  useEffect(() => {
    getMyQuality()
      .then(setData)
      .catch(() => undefined);
  }, []);
  if (data === null || !data.enabled) return null;
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="earnings-quality">
      <Line label={tr('درجتي')} value={digits(`${data.score} / 100`)} strong />
      {PARTS.map((part) => (
        <Line key={part.key} label={tr(part.label)} value={digits(`${Math.round((data.parts[part.key] ?? 0) * 100)}%`)} />
      ))}
      {data.tips.map((tip) => {
        const text = TIPS[tip.component];
        return text ? (
          <Txt key={tip.component} v="caption" color={ui.c.muted}>
            {tr(text)}
          </Txt>
        ) : null;
      })}
      <Txt v="caption" color={ui.c.muted}>
        {tr('آخر 30 يوماً. الدرجةُ الأعلى تقدّمك قليلاً في ترتيب الطلبات بين القريبين، والأقربُ يبقى الأوّل.')}
      </Txt>
    </View>
  );
}

// ── «أهدافي» — حيث مفتاحُها مشتعلٌ وهدفٌ قائم ──────────────────────────────────────────────────────────────────────

function GoalsCard() {
  const ui = useUi();
  const [data, setData] = useState<MyGoals | null>(null);
  useEffect(() => {
    getMyGoals()
      .then(setData)
      .catch(() => undefined);
  }, []);
  if (data === null || !data.enabled || (data.goals ?? []).length === 0) return null;
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="earnings-goals">
      <Line label={tr('أهدافي')} strong />
      {data.goals.map((goal) => {
        // حصّةُ الشريط رسمٌ لعددِ رحلاتٍ لا مال
        const share = Math.min(1, goal.done / goal.target);
        return (
          <View key={goal.id} style={styles.goal}>
            <Line label={goal.title} value={digits(`${Math.min(goal.done, goal.target)} / ${goal.target}`)} />
            <View style={[styles.track, { backgroundColor: ui.c.sunken }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: goal.target, now: Math.min(goal.done, goal.target) }}>
              <View style={[styles.fillBar, { width: `${share * 100}%`, backgroundColor: ui.c.accent }]} />
            </View>
            <Txt v="caption" color={ui.c.muted}>
              {goal.rewarded
                ? tr('وصلت المكافأة {0} إلى محفظتك', { 0: formatAmount(goal.reward_amount, data.currency) })
                : tr('المكافأة {0} — تُضاف إلى محفظتك حين تبلغ الهدف', { 0: formatAmount(goal.reward_amount, data.currency) })}
            </Txt>
          </View>
        );
      })}
    </View>
  );
}

// ── «خصومُ عروض الركّاب هذا الشهر» — ما تحمّله رحلةً رحلة، وجملتُه من الخلفيّة ───────────────────────────────────────────

function OfferDiscountsCard() {
  const ui = useUi();
  const [data, setData] = useState<MyOfferDiscounts | null>(null);
  useEffect(() => {
    getMyOfferDiscounts()
      .then(setData)
      .catch(() => undefined);
  }, []);
  if (data === null || data.count === 0) return null;
  const currency = data.rides[0]?.currency ?? null;
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="earnings-discounts">
      <Line label={tr('خصوم عروض الركّاب هذا الشهر')} value={formatAmount(data.total, currency)} strong />
      {data.rides.map((row) => (
        <Line
          key={row.ride_id}
          label={`${row.label}${row.completed_at ? ` · ${digits(new Date(row.completed_at).toLocaleDateString(DISPLAY_LOCALE))}` : ''}`}
          value={formatAmount(row.discount, row.currency)}
        />
      ))}
      <Txt v="caption" color={ui.c.muted}>
        {tr('خلال فترة الخدمة المجانية تتحمّل خصومات عروض الركاب كشريك TAXO للإطلاق.')}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  periods: { flexDirection: 'row', borderRadius: radius.pill, padding: 4, marginTop: space.lg },
  // الامتدادُ على الغلاف الخارجيّ (`outerStyle`) لا هنا: `flex: 1` داخل الضاغط يُسقط الارتفاعَ إلى صفر (ظهر الشريطُ خطّاً أسود — 2097)
  period: { height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  content: { padding: space.page, gap: space.lg },
  stack: { gap: space.lg },
  strong: { fontFamily: fonts.bold },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.md },
  netRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  netNum: { fontFamily: fonts.num, fontSize: 44, lineHeight: 56 },
  subRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, rowGap: space.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 28 },
  value: { fontFamily: fonts.num },
  days: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  daysMonth: { gap: 2 },
  dayCol: { flex: 1, alignItems: 'center', gap: space.xs },
  dayUp: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end', gap: space.xs },
  dayDown: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-start', borderTopWidth: StyleSheet.hairlineWidth },
  dayVal: { fontFamily: fonts.num, fontSize: 11, lineHeight: 15 },
  bar: { alignSelf: 'stretch', borderTopLeftRadius: 6, borderTopRightRadius: 6, minWidth: 3 },
  barNeg: { borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomLeftRadius: 6, borderBottomRightRadius: 6 },
  barEmpty: { alignSelf: 'stretch', height: 6, borderRadius: 3, borderWidth: 1, borderStyle: 'dashed' },
  goal: { gap: space.sm },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fillBar: { height: '100%' },
});
