// **«نقاط الالتزام»** في الرئيسيّة — بمنطق `screens/t2/CommitmentT2.tsx` ونصوصِه حرفاً (SPEC §١١٤-ب).
//
// **الأرقامُ كما تصل** من `GET /drivers/me/commitment` ولا تُرسم البطاقةُ حيث المفتاحُ مطفأ — فلا يرى الكابتنُ وعداً لم يُشعله المالك.
// والتحويلُ زرٌّ يرسل عددَ النقاط وحدَه، **والقيمةُ يحسبها الخادم**. ويُعاد الحالُ كلَّ دقيقةٍ والرئيسيّةُ ظاهرةٌ وحدَها.

import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Press, Txt, useUi } from '@taxo/ui';

import { type MyCommitment, convertCommitmentPoints, getMyCommitment } from '@/api/endpoints';
import { HOURS, MINUTES, POINTS, countOf } from '@/lib/arabic-count';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { digits, formatAmount } from '@/lib/utils';

const hm = (minutes: number) => digits(`${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`);
const clock = (value: string) => digits(value.slice(0, 5));

const STATE_LINE: Record<MyCommitment['today']['state'], string> = {
  before_window: 'يبدأ احتسابُ اليوم من {0}',
  idle: 'اتّصل لتبدأ مدّةَ اليوم',
  running: 'مدّتُك جارية',
  met: 'تحقّق يومُك — تُضاف النقاطُ بعد منتصف الليل',
  broken: 'انقطعت مدّتُك',
  after_window: 'انتهت نافذةُ اليوم',
};

export function CommitmentCard({ active }: { active: boolean }) {
  const ui = useUi();
  const [data, setData] = useState<MyCommitment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const load = useCallback(
    () =>
      getMyCommitment()
        .then(setData)
        .catch(() => undefined),
    [],
  );
  useEffect(() => {
    if (!active) return undefined;
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => clearInterval(timer);
  }, [active, load]);

  if (data === null || !data.enabled) return null;
  const { today } = data;
  const share = Math.min(1, today.elapsed_minutes / Math.max(1, data.span_minutes));
  const convertible = data.convertible_points;
  const convert = async () => {
    setBusy(true);
    setError(null);
    try {
      await convertCommitmentPoints(convertible);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : tr('تعذّر التحويل'));
    } finally {
      setBusy(false);
    }
  };
  const line = (left: string, right: string, strong = false) => (
    <View style={styles.line}>
      <Txt v="label" color={ui.c.text} style={[styles.grow, strong ? styles.strong : null]}>
        {left}
      </Txt>
      <Txt v="label" color={strong ? ui.c.accentText : ui.c.text} style={styles.strong}>
        {right}
      </Txt>
    </View>
  );
  const hint = (text: string) => (
    <Txt key={text} v="caption" color={ui.c.muted}>
      {text}
    </Txt>
  );

  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="commitment-card">
      {line(tr('نقاط الالتزام'), digits(String(data.points_balance)), true)}
      {line(tr(STATE_LINE[today.state], { 0: clock(data.window_start) }), `⁦${hm(today.elapsed_minutes)} / ${hm(data.span_minutes)}⁩`)}
      <View style={[styles.track, { backgroundColor: ui.c.sunken }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: data.span_minutes, now: today.elapsed_minutes }}>
        <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: ui.c.accent }]} />
      </View>
      {today.state === 'running'
        ? hint(
            `${tr('استراحاتُك {0} من {1} — بقي {2}', { 0: hm(today.breaks_used_minutes), 1: hm(data.max_total_break_minutes), 2: hm(today.remaining_minutes) })}${
              today.current_break_minutes > 0 ? ` · ${tr('استراحةٌ الآن {0} من {1}', { 0: hm(today.current_break_minutes), 1: hm(data.max_break_minutes) })}` : ''
            }`,
          )
        : null}
      {today.reason && today.state !== 'met' ? hint(`${today.reason}${today.can_restart ? ` · ${tr('يمكنك أن تبدأ مدّةً جديدة الآن')}` : ''}`) : null}
      {line(tr('رصيد الاشتراك'), `${formatAmount(data.credit_balance, data.currency)} ${CURRENCY_LABEL[data.currency]}`)}
      {convertible > 0 && data.credit_value_of_points ? (
        <Button testID="commitment-convert" kind="soft" size="md" label={tr('حوّل {0} إلى رصيد اشتراك', { 0: countOf(convertible, POINTS) })} busy={busy} disabled={busy} onPress={() => void convert()} />
      ) : null}
      {error ? (
        <Txt v="caption" color={ui.c.danger} accessibilityRole="alert">
          {error}
        </Txt>
      ) : null}
      <Press testID="commitment-rules-toggle" label={rulesOpen ? tr('إخفاء القواعد') : tr('القواعد')} onPress={() => setRulesOpen(!rulesOpen)} style={styles.toggle}>
        <Txt v="caption" color={ui.c.accentText} style={styles.strong}>
          {rulesOpen ? tr('إخفاء القواعد') : tr('القواعد')}
        </Txt>
      </Press>
      {rulesOpen ? (
        <View style={styles.rules} testID="commitment-rules">
          {hint(tr('اليومُ يُحتسب إن عملت {0} متّصلةً بين {1} و{2}.', { 0: countOf(data.span_minutes / 60, HOURS), 1: clock(data.window_start), 2: clock(data.window_end) }))}
          {hint(tr('الاستراحةُ الواحدة {0} على الأكثر، ومجموعُها {1}، ولا تُؤخذ دفعةً واحدة.', { 0: countOf(data.max_break_minutes, MINUTES), 1: countOf(data.max_total_break_minutes, MINUTES) }))}
          {hint(tr('يُحتسب اليومُ ولو لم تصلك رحلة.'))}
          {hint(tr('النقاطُ تتحوّل إلى «رصيد اشتراك» يدفع اشتراك TAXO وحدَه — لا يُسحب ولا يُحوَّل ولا يُصرف نقداً.'))}
          {hint(tr('تُحتسب من هاتفٍ حقيقيّ داخل منطقة الخدمة، بلا محاكٍ ولا موقعٍ وهميّ، ولحسابٍ واحدٍ في الجهاز.'))}
        </View>
      ) : null}
      {(data.recent ?? []).slice(0, 7).map((day) => (
        <View key={day.day} style={styles.line}>
          <Txt v="caption" color={ui.c.muted}>
            {`⁦${digits(day.day)}⁩`}
          </Txt>
          <Txt v="caption" color={day.status === 'met' ? ui.c.success : ui.c.muted} numberOfLines={2} style={styles.reason}>
            {day.status === 'met' ? tr('تحقّق') : (day.reason ?? tr('لم يتحقّق'))}
          </Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xl, gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  toggle: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' },
  rules: { gap: space.sm },
  reason: { flexShrink: 1 },
});
