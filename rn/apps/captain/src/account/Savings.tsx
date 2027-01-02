// **«حصّالتي»** (`/account/savings`) بمنطق `screens/t2/SavingsT2.tsx` ونصوصِها حرفاً (SPEC §١٤٦): المالُ في محفظته ويفكّه متى شاء.
// **الشاشةُ تعرض ما تقوله الخلفيّة حرفاً** (الحرُّ والمجمَّدُ وما عليه والتقدّمُ والباقي) — لا حسابَ مالٍ هنا (§١٤).
// أهدافٌ بشريط تقدّم · تجميدٌ وفكٌّ · اقتراحٌ بعد الرحلة يطفئه · سلسلةٌ وشارة · بطاقةُ الأسبوع · بلوغُ الهدف · تذكيراتُ الزيت والفحص والترخيص.
//
// **فرقان مكتوبان**: (١) «بطاقة الأسبوع» و«حالة واتساب» تُرسمان في الحاليّ صورةً على لوحة رسم المتصفّح (`lib/savings-art.ts`) — هنا يُشارك
// **النصُّ والرابطُ وحدَهما** بورقة النظام (لا لوحةَ رسمٍ بعد). (٢) موعدُ التذكير يُختار من تقويمٍ صغيرٍ في اللوح مكانَ منتقي تاريخ المتصفّح.

import { Share } from '@capacitor/share';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { drawSavings, fonts, radius, shareDrawn, space } from '@taxo/core';
import { Button, Celebrate, Chip, Field, IconButton, InkSurface, LineIcon, type LineName, OrangeHeader, Press, Sheet, Skeleton, Toggle, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import {
  addCarReminder,
  archiveSavingsGoal,
  createSavingsGoal,
  doneCarReminder,
  freezeSavings,
  getMySavings,
  markSavingsSuggestionSeen,
  releaseSavings,
  setSavingsSuggestOff,
} from '@/api/endpoints';
import type { MySavings, SavingsBadge, SavingsGoal, SavingsReminderKind } from '@/api/types';
import { SAVINGS_REMINDER_KINDS } from '@/api/types';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { DISPLAY_LOCALE, digits, formatAmount } from '@/lib/utils';

// أندرويد إلى Google Play والآيفونُ إلى نسخته — يقرّره الرابطُ نفسُه
const DOWNLOAD_URL = 'https://driver.tajora.ly';
/** أيقوناتُ الهدف — الأسماءُ أسماءُ التطبيق الحاليّ (تُحفظ في الخادم بها)، ولكلٍّ خطُّه هنا */
const GOAL_ICONS = ['flag', 'directions_car', 'home', 'school', 'smartphone', 'favorite', 'trophy', 'account_balance_wallet'] as const;
const GOAL_LINE: Record<string, LineName> = {
  flag: 'flag',
  directions_car: 'garage',
  home: 'home',
  school: 'school',
  smartphone: 'phone',
  favorite: 'heart',
  trophy: 'trophy',
  account_balance_wallet: 'wallet',
};
const BADGE_LABEL: Record<SavingsBadge, string> = {
  bronze: tr('برونزيّة'),
  silver: tr('فضّيّة'),
  gold: tr('ذهبيّة'),
};
const REMINDER_LABEL: Record<SavingsReminderKind, string> = {
  oil: tr('تغيير الزيت'),
  inspection: tr('الفحص الدوري'),
  license: tr('تجديد الترخيص'),
};

function newKey(): string {
  const source = globalThis as { crypto?: { randomUUID?: () => string } };
  return source.crypto?.randomUUID ? source.crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function lineOf(name: string): LineName {
  return GOAL_LINE[name] ?? 'flag';
}

function dateText(iso: string): string {
  return digits(new Date(`${iso}T12:00:00`).toLocaleDateString(DISPLAY_LOCALE, { month: 'long', day: 'numeric', year: 'numeric' }));
}

const onlyAmount = (text: string) => text.replace(/[^0-9.]/g, '');

type Open = { kind: 'freeze' | 'release'; goal: SavingsGoal } | { kind: 'new' } | { kind: 'reminder' } | null;

export function Savings({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [data, setData] = useState<MySavings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Open>(null);
  const [amount, setAmount] = useState('');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<string>('flag');
  const [target, setTarget] = useState('');
  const [kind, setKind] = useState<SavingsReminderKind>('oil');
  const [due, setDue] = useState('');
  const [key, setKey] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const [reached, setReached] = useState<SavingsGoal | null>(null);

  const load = useCallback(async () => {
    setData(await getMySavings());
  }, []);

  useEffect(() => {
    load().catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر التحميل — أعد المحاولة')));
  }, [load]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setSheet(null);
      setAmount('');
      setKey(newKey());
      await load();
    } catch (caught) {
      // الخطأُ يُرى فوق الصفحة — فيُغلق اللوحُ الذي يغطّيه (قِيس مثلُه في «الاشتراك» 2104)
      setSheet(null);
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الحفظ — أعد المحاولة'));
    } finally {
      setBusy(false);
    }
  };

  const label = data ? CURRENCY_LABEL[data.currency] : '';
  /** بطاقةُ حالة واتساب صورةً ومعها النصّ والرابط — وإن تعذّر رسمُها فالنصُّ وحدَه */
  const shareCard = async (card: Parameters<typeof drawSavings>[0], name: string, text: string) => {
    const words = `${text}\n${DOWNLOAD_URL}`;
    try {
      await drawSavings(card, name);
      await shareDrawn(name, 'image/png', words);
    } catch {
      await Share.share({ text: words, dialogTitle: tr('شارك') }).catch(() => undefined);
    }
  };
  const shareWeek = () => {
    if (data) void shareCard({ week: [formatAmount(data.week_saved, data.currency), label, data.streak_weeks] }, 'taxo-savings-week.png', tr('حصّالتي هذا الأسبوع في TAXO'));
  };
  const shareGoal = (goal: { name: string; target_amount: string }) =>
    void shareCard({ goal: [goal.name, formatAmount(goal.target_amount, data?.currency), label] }, 'taxo-goal.png', tr('حقّقت هدفي مع TAXO 🏆'));
  const money = (value: string) => `${formatAmount(value, data?.currency)} ${label}`;
  const canFreeze = data?.enabled ?? false;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-savings">
      <OrangeHeader testID="savings-header">
        <View style={styles.head}>
          <IconButton testID="savings-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="savings-title">
            {tr('حصّالتي')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="savings-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        {data === null ? (
          error ? null : (
            <View style={styles.stack} testID="savings-loading" accessibilityLabel={tr('جارٍ التحميل')}>
              <Skeleton height={190} round={radius.card} />
              <Skeleton height={96} round={radius.card} />
              <Skeleton height={150} round={radius.card} />
            </View>
          )
        ) : (
          <>
            <View style={[styles.hero, { borderColor: ui.c.inkBorder }]} testID="savings-hero">
              <InkSurface id="taxo-savings-hero" />
              <View style={styles.line}>
                <LineIcon name="lock" size={16} color={ui.c.onInk} />
                <Txt v="caption" color={ui.c.onInk}>
                  {tr('المجمّد في حصّالتك')}
                </Txt>
              </View>
              <View style={styles.amountRow}>
                <Txt v="title" color={ui.c.onInk} style={styles.heroNum} testID="savings-frozen">
                  {formatAmount(data.frozen, data.currency)}
                </Txt>
                <Txt v="label" color={ui.c.onInk}>
                  {label}
                </Txt>
              </View>
              <Txt v="caption" color={ui.c.onInk}>
                {tr('المبلغ المجمّد في محفظتك، وتقدر تفكّه بأي وقت')}
              </Txt>
              <View style={[styles.heroRow, { borderTopColor: ui.c.inkBorder }]}>
                <Txt v="caption" color={ui.c.onInk} testID="savings-free">
                  {`${tr('الحرّ للتجميد')} ${formatAmount(data.free, data.currency)}`}
                </Txt>
                {data.owes ? (
                  <Txt v="caption" color={ui.c.onInk} testID="savings-owed">
                    {`${tr('عليك')} ${formatAmount(data.owed, data.currency)}`}
                  </Txt>
                ) : null}
              </View>
              {data.owes ? (
                <Txt v="caption" color={ui.c.onInk}>
                  {tr('يُجمَّد ممّا يبقى بعد ما عليك — والمستحقُّ يبقى كما هو.')}
                </Txt>
              ) : null}
            </View>

            {!data.enabled ? (
              <View style={[styles.note, { backgroundColor: ui.c.sunken }]} testID="savings-disabled">
                <LineIcon name="help" size={18} color={ui.c.muted} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {tr('الحصّالة غير مفعّلة في دولتك الآن — ما جمّدتَه سابقاً تفكّه متى شئت.')}
                </Txt>
              </View>
            ) : null}

            {data.suggestion ? (
              <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.accent }]} testID="savings-suggestion">
                <View style={styles.top}>
                  <LineIcon name="flag" size={20} color={ui.c.accentText} />
                  <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                    {tr('أحسنت! جمّد {0} من هذه الرحلة لهدفك؟', { 0: money(data.suggestion.amount) })}
                  </Txt>
                </View>
                <View style={styles.acts}>
                  <Button
                    testID="savings-suggestion-freeze"
                    label={tr('جمّد')}
                    kind="primary"
                    size="sm"
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        const tip = data.suggestion!;
                        const moved = await freezeSavings(tip.goal_id, tip.amount, key);
                        await markSavingsSuggestionSeen(tip.rides);
                        if (moved.achieved_now) setReached(moved.goal);
                      })
                    }
                  />
                  <Button
                    testID="savings-suggestion-later"
                    label={tr('ليس الآن')}
                    kind="soft"
                    size="sm"
                    disabled={busy}
                    onPress={() => void run(() => markSavingsSuggestionSeen(data.suggestion!.rides))}
                  />
                </View>
              </View>
            ) : null}

            <View style={styles.stats}>
              <View style={[styles.stat, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="savings-streak">
                <LineIcon name="fire" size={20} color={ui.c.accentText} />
                <Txt v="label" color={ui.c.text} style={styles.statNum}>
                  {digits(String(data.streak_weeks))}
                </Txt>
                <Txt v="caption" color={ui.c.muted} center>
                  {tr('أسبوع متتالي')}
                </Txt>
              </View>
              <View style={[styles.stat, { backgroundColor: ui.c.surface, borderColor: data.badge ? ui.c.accent : ui.c.line }]} testID="savings-badge">
                <LineIcon name="star" size={20} color={ui.c.accentText} />
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {data.badge ? BADGE_LABEL[data.badge] : '—'}
                </Txt>
                <Txt v="caption" color={ui.c.muted} center>
                  {tr('شارتي')}
                </Txt>
              </View>
              <Press
                testID="savings-week"
                label={tr('بطاقة الأسبوع')}
                onPress={shareWeek}
                outerStyle={styles.grow}
                style={[styles.stat, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
              >
                <LineIcon name="share" size={20} color={ui.c.accentText} />
                <Txt v="label" color={ui.c.text} style={styles.statNum}>
                  {formatAmount(data.week_saved, data.currency)}
                </Txt>
                <Txt v="caption" color={ui.c.muted} center>
                  {tr('بطاقة الأسبوع')}
                </Txt>
              </Press>
            </View>

            <Txt v="label" color={ui.c.muted} style={styles.strong}>
              {tr('أهدافي')}
            </Txt>
            {data.goals.length === 0 ? (
              <Txt v="label" color={ui.c.muted} testID="savings-goals-none">
                {tr('لا أهداف بعد — أضف هدفك الأول: إطارات، صيانة، أو أي شيء تحلم به.')}
              </Txt>
            ) : null}
            {data.goals.map((goal) => (
              <View
                key={goal.id}
                style={[styles.card, { backgroundColor: ui.c.surface, borderColor: goal.achieved_at ? ui.c.success : ui.c.line }]}
                testID={`savings-goal-${goal.id}`}
              >
                <View style={styles.top}>
                  <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
                    <LineIcon name={lineOf(goal.icon)} size={18} color={ui.c.text} />
                  </View>
                  <Txt v="label" color={ui.c.text} numberOfLines={2} style={[styles.grow, styles.strong]}>
                    {goal.name}
                  </Txt>
                  <Txt v="label" color={ui.c.text} style={styles.num}>
                    {`${digits(String(goal.progress))}%`}
                  </Txt>
                </View>
                <View style={[styles.track, { backgroundColor: ui.c.sunken }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: goal.progress }}>
                  <View style={[styles.fill, { backgroundColor: goal.achieved_at ? ui.c.success : ui.c.accent, width: `${Math.max(0, Math.min(100, goal.progress))}%` }]} />
                </View>
                <View style={styles.between}>
                  <Txt v="caption" color={ui.c.muted} style={styles.shrink}>
                    {`${money(goal.saved)} / ${money(goal.target_amount)}`}
                  </Txt>
                  {goal.achieved_at ? (
                    <Txt v="caption" color={ui.c.success} style={styles.strong}>
                      {tr('تحقّق 🏆')}
                    </Txt>
                  ) : (
                    <Txt v="caption" color={ui.c.muted}>
                      {tr('باقي {0}', { 0: money(goal.remaining) })}
                    </Txt>
                  )}
                </View>
                <View style={styles.acts}>
                  <Button
                    testID={`savings-goal-${goal.id}-freeze`}
                    label={tr('جمّد')}
                    kind="primary"
                    size="sm"
                    icon="lock"
                    disabled={!canFreeze}
                    onPress={() => {
                      setAmount('');
                      setSheet({ kind: 'freeze', goal });
                    }}
                  />
                  <Button
                    testID={`savings-goal-${goal.id}-release`}
                    label={tr('فكّ')}
                    kind="soft"
                    size="sm"
                    icon="wallet"
                    disabled={!goal.held}
                    onPress={() => {
                      setAmount('');
                      setSheet({ kind: 'release', goal });
                    }}
                  />
                  {goal.achieved_at ? (
                    <Button
                      testID={`savings-goal-${goal.id}-share`}
                      label={tr('حالة واتساب')}
                      kind="soft"
                      size="sm"
                      icon="share"
                      onPress={() => shareGoal(goal)}
                    />
                  ) : null}
                  <View style={styles.grow} />
                  <Press
                    testID={`savings-goal-${goal.id}-archive`}
                    label={tr('أرشفة الهدف')}
                    disabled={busy}
                    onPress={() => void run(async () => void (await archiveSavingsGoal(goal.id, key)))}
                    style={[styles.iconChip, { backgroundColor: ui.c.sunken }]}
                  >
                    <LineIcon name="trash" size={18} color={ui.c.muted} />
                  </Press>
                </View>
              </View>
            ))}
            {canFreeze && (data.max_goals === null || data.goals.length < data.max_goals) ? (
              <Button testID="savings-new" label={tr('هدف جديد')} kind="primary" size="lg" icon="plus" onPress={() => setSheet({ kind: 'new' })} />
            ) : null}

            <Txt v="label" color={ui.c.muted} style={styles.strong}>
              {tr('تذكيرات السيارة')}
            </Txt>
            {data.reminders.map((row) => (
              <View key={row.id} style={[styles.reminder, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`savings-reminder-${row.id}`}>
                <LineIcon name="calendar" size={20} color={ui.c.muted} />
                <View style={styles.grow}>
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {REMINDER_LABEL[row.kind]}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted}>
                    {dateText(row.due_on)}
                  </Txt>
                </View>
                <Button
                  testID={`savings-reminder-${row.id}-done`}
                  label={tr('تمّ')}
                  kind="soft"
                  size="sm"
                  icon="check"
                  disabled={busy}
                  onPress={() => void run(async () => void (await doneCarReminder(row.id)))}
                />
              </View>
            ))}
            <Button
              testID="savings-reminder-add"
              label={tr('أضف تذكيراً: زيت · فحص · ترخيص')}
              kind="soft"
              size="md"
              icon="plus"
              onPress={() => {
                setDue('');
                setSheet({ kind: 'reminder' });
              }}
            />

            <View style={[styles.reminder, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
              <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                {tr('اقترح عليّ التجميد بعد الرحلات')}
              </Txt>
              <Toggle
                testID="savings-suggest"
                label={tr('اقترح عليّ التجميد بعد الرحلات')}
                value={!data.suggest_off}
                disabled={busy}
                onChange={(next) => void run(async () => void (await setSavingsSuggestOff(!next)))}
              />
            </View>
          </>
        )}
      </ScrollView>

      {/* ---------------------------------------------------------------- تجميدٌ وفكّ */}
      <Sheet
        open={sheet?.kind === 'freeze' || sheet?.kind === 'release'}
        onClose={() => setSheet(null)}
        title={
          sheet?.kind === 'freeze'
            ? tr('جمّد في «{0}»', { 0: sheet.goal.name })
            : sheet?.kind === 'release'
              ? tr('فكّ من «{0}»', { 0: sheet.goal.name })
              : tr('الحصّالة')
        }
        testID="savings-move-sheet"
      >
        {data && (sheet?.kind === 'freeze' || sheet?.kind === 'release') ? (
          <View style={styles.stack}>
            <Field
              testID="savings-amount"
              label={`${tr('المبلغ')} (${label})`}
              value={amount}
              onChangeText={(text) => setAmount(onlyAmount(text))}
              keyboardType="decimal-pad"
              hint={
                sheet.kind === 'freeze'
                  ? tr('الحرّ للتجميد {0}', { 0: money(data.free) })
                  : tr('في الهدف {0} — اتركه فارغاً لفكّه كلّه', { 0: money(sheet.goal.saved) })
              }
            />
            <Button
              testID="savings-move-go"
              label={sheet.kind === 'freeze' ? tr('جمّد الآن') : tr('فكّ الآن')}
              kind="primary"
              size="lg"
              busy={busy}
              disabled={busy || (sheet.kind === 'freeze' && !amount)}
              onPress={() => {
                const open = sheet;
                void run(async () => {
                  if (open.kind === 'freeze') {
                    const moved = await freezeSavings(open.goal.id, amount, key);
                    if (moved.achieved_now) setReached(moved.goal);
                  } else {
                    await releaseSavings(open.goal.id, amount || null, key);
                  }
                });
              }}
            />
            <Button testID="savings-move-cancel" label={tr('إلغاء')} kind="ghost" size="md" onPress={() => setSheet(null)} />
          </View>
        ) : null}
      </Sheet>

      {/* ---------------------------------------------------------------- هدفٌ جديد */}
      <Sheet open={sheet?.kind === 'new'} onClose={() => setSheet(null)} title={tr('هدف جديد')} testID="savings-new-sheet" scroll>
        <View style={styles.stack}>
          <Field testID="savings-name" label={tr('اسم الهدف')} value={name} onChangeText={setName} maxLength={60} />
          <View style={styles.icons} accessibilityRole="radiogroup" accessibilityLabel={tr('أيقونة')}>
            {GOAL_ICONS.map((option) => (
              <Press
                key={option}
                testID={`savings-icon-${option}`}
                label={tr('أيقونة')}
                onPress={() => setIcon(option)}
                style={[styles.iconPick, { backgroundColor: icon === option ? ui.c.accent : ui.c.sunken }]}
              >
                <LineIcon name={lineOf(option)} size={20} color={icon === option ? ui.c.headerInk : ui.c.text} />
              </Press>
            ))}
          </View>
          <Field
            testID="savings-target"
            label={`${tr('المبلغ المستهدف')} (${label})`}
            value={target}
            onChangeText={(text) => setTarget(onlyAmount(text))}
            keyboardType="decimal-pad"
          />
          <Button
            testID="savings-new-go"
            label={tr('أضف الهدف')}
            kind="primary"
            size="lg"
            busy={busy}
            disabled={busy || !name.trim() || !target}
            onPress={() =>
              void run(async () => {
                await createSavingsGoal({ name: name.trim(), icon, target_amount: target });
                setName('');
                setTarget('');
              })
            }
          />
          <Button testID="savings-new-cancel" label={tr('إلغاء')} kind="ghost" size="md" onPress={() => setSheet(null)} />
        </View>
      </Sheet>

      {/* ---------------------------------------------------------------- تذكيرٌ جديد */}
      <Sheet open={sheet?.kind === 'reminder'} onClose={() => setSheet(null)} title={tr('تذكير جديد')} testID="savings-reminder-sheet" scroll>
        <View style={styles.stack}>
          <View style={styles.acts} accessibilityRole="radiogroup" accessibilityLabel={tr('النوع')}>
            {SAVINGS_REMINDER_KINDS.map((option) => (
              <Chip key={option} testID={`savings-kind-${option}`} label={REMINDER_LABEL[option]} selected={kind === option} onPress={() => setKind(option)} />
            ))}
          </View>
          <DayPicker value={due} onChange={setDue} />
          <Button
            testID="savings-reminder-go"
            label={tr('احفظ التذكير')}
            kind="primary"
            size="lg"
            busy={busy}
            disabled={busy || !due}
            onPress={() => void run(async () => void (await addCarReminder({ kind, due_on: due })))}
          />
          <Button testID="savings-reminder-cancel" label={tr('إلغاء')} kind="ghost" size="md" onPress={() => setSheet(null)} />
        </View>
      </Sheet>

      {/* ---------------------------------------------------------------- بلغ الهدف */}
      <Sheet open={reached !== null} onClose={() => setReached(null)} title={tr('مبروك! حقّقت هدفك')} testID="savings-reached">
        {reached ? (
          <View style={styles.stack}>
            <View style={styles.reachedTop}>
              <View style={[styles.medal, { backgroundColor: ui.c.accent }]}>
                <LineIcon name="trophy" size={26} color={ui.c.headerInk} />
              </View>
              <Txt v="title" color={ui.c.text} center>
                {reached.name}
              </Txt>
            </View>
            <Button
              testID="savings-reached-share"
              label={tr('شارك في حالة واتساب')}
              kind="primary"
              size="lg"
              icon="share"
              onPress={() => shareGoal(reached)}
            />
            <Button testID="savings-reached-close" label={tr('إغلاق')} kind="ghost" size="md" onPress={() => setReached(null)} />
            <Celebrate testID="savings-celebrate" />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const pad = (value: number) => String(value).padStart(2, '0');

/** **الموعد** — تقويمٌ صغير: شهرٌ يُقلَّب وأيّامُه؛ والقيمةُ `YYYY-MM-DD` كما يرسلها منتقي المتصفّح في الحاليّ. */
function DayPicker({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const ui = useUi();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), index: now.getMonth() };
  });
  const days = new Date(month.year, month.index + 1, 0).getDate();
  const title = digits(new Date(month.year, month.index, 1, 12).toLocaleDateString(DISPLAY_LOCALE, { month: 'long', year: 'numeric' }));
  const step = (by: number) =>
    setMonth((current) => {
      const next = new Date(current.year, current.index + by, 1);
      return { year: next.getFullYear(), index: next.getMonth() };
    });
  return (
    <View style={styles.stack} testID="savings-due">
      <Txt v="label" color={ui.c.muted}>
        {value ? `${tr('الموعد')}: ${dateText(value)}` : `${tr('الموعد')} — ${tr('اختر التاريخ')}`}
      </Txt>
      <View style={styles.between}>
        <Press testID="savings-due-prev" label={tr('السابق')} onPress={() => step(-1)} style={[styles.iconChip, { backgroundColor: ui.c.sunken }]}>
          <LineIcon name="back" size={18} color={ui.c.text} />
        </Press>
        <Txt v="label" color={ui.c.text} style={styles.strong} testID="savings-due-month">
          {title}
        </Txt>
        <Press testID="savings-due-next" label={tr('التالي')} onPress={() => step(1)} style={[styles.iconChip, { backgroundColor: ui.c.sunken }]}>
          <LineIcon name="forward" size={18} color={ui.c.text} />
        </Press>
      </View>
      <View style={styles.days}>
        {Array.from({ length: days }, (_unused, at) => at + 1).map((day) => {
          const iso = `${month.year}-${pad(month.index + 1)}-${pad(day)}`;
          const on = iso === value;
          return (
            <Press
              key={iso}
              testID={`savings-due-${iso}`}
              label={dateText(iso)}
              onPress={() => onChange(iso)}
              outerStyle={styles.dayCell}
              style={[styles.day, { backgroundColor: on ? ui.c.accent : ui.c.sunken }]}
            >
              <Txt v="label" color={on ? ui.c.headerInk : ui.c.text} style={styles.num}>
                {digits(String(day))}
              </Txt>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  stack: { gap: space.lg },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  hero: { gap: space.md, borderRadius: radius.card, borderWidth: 1, padding: space.xxl, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  heroNum: { fontFamily: fonts.num, fontSize: 40, lineHeight: 50 },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg, borderTopWidth: 1, paddingTop: space.md, flexWrap: 'wrap' },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  acts: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg },
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, alignItems: 'center', gap: 4, borderRadius: radius.card, borderWidth: 1, paddingVertical: space.lg, paddingHorizontal: space.md },
  statNum: { fontFamily: fonts.num, fontSize: 18, lineHeight: 24 },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  iconChip: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: 1, padding: space.xxl },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  iconPick: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  reachedTop: { alignItems: 'center', gap: space.lg },
  medal: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  days: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: `${100 / 7}%`, padding: 3 },
  day: { height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
});
