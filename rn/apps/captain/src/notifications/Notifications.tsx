// **الإشعارات** — `/notifications` في جرد الكابتن. اللوحةُ ج لا ترسمها؛ فبُنيت بلغتها فوق منطق `screens/t2/NotificationsT2.tsx` نفسِه
// ونصوصِه حرفاً: الصندوقُ من `GET /me/notifications` صفحاتٍ من ثلاثين، مجموعاً «اليوم · أمس · هذا الأسبوع · أقدم»، ونصُّ الصفّ من
// `lib/notification-text` (منقولٌ كما هو)، ووجهتُه من `lib/notification-route` (منقولٌ كما هو) — من `data` لا من نصّ العنوان.
//
// لمسُ الصفّ يعلّمه مقروءاً ثمّ يفتح وجهتَه؛ والوجهةُ مسارٌ من مسارات التطبيق الحاليّ يحلّه الهيكلُ (`onNavigate`): ما بُني يُفتح،
// وما لم يُبنَ بعدُ يقول ذلك باسمه.

import { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space, useRetry } from '@taxo/core';
import { Button, IconButton, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { listNotifications, markNotificationsRead } from '@/api/endpoints';
import type { UserNotification } from '@/api/types';
import { tr } from '@/lib/i18n';
import { destinationFor } from '@/lib/notification-route';
import { composeBody, notificationImage } from '@/lib/notification-text';
import { DISPLAY_LOCALE } from '@/lib/utils';

const PAGE_SIZE = 30;

type Tone = 'ok' | 'warn' | 'hot' | 'danger' | 'plain';

/** نوعُ الإشعار ⇐ أيقونتُه ولونُه — جدولُ الأصل، بأيقونات هذه النسخة */
const KIND_STYLE: Record<string, { icon: LineName; tone: Tone }> = {
  driver_assigned: { icon: 'rides', tone: 'hot' },
  ride_started: { icon: 'rides', tone: 'hot' },
  ride_completed: { icon: 'rides', tone: 'ok' },
  ride_cancelled: { icon: 'rides', tone: 'danger' },
  cliq_transfer_submitted: { icon: 'wallet', tone: 'warn' },
  subscription_expiring: { icon: 'card', tone: 'warn' },
  subscription_expired: { icon: 'card', tone: 'danger' },
  document_approved: { icon: 'check', tone: 'ok' },
  document_rejected: { icon: 'note', tone: 'danger' },
  guarantee_confirm: { icon: 'history', tone: 'hot' },
  guarantee_dropped: { icon: 'history', tone: 'warn' },
  payment_reminder: { icon: 'cash', tone: 'warn' },
  payment_disputed: { icon: 'alert', tone: 'danger' },
  payment_auto_confirmed: { icon: 'note', tone: 'warn' },
  campaign: { icon: 'bell', tone: 'plain' },
  support_update: { icon: 'chat', tone: 'plain' },
  weekly_digest: { icon: 'cash', tone: 'ok' },
  quality_warning: { icon: 'star', tone: 'warn' },
  goal_update: { icon: 'level', tone: 'plain' },
};
const DEFAULT_STYLE: { icon: LineName; tone: Tone } = { icon: 'bell', tone: 'plain' };

type Group = 'today' | 'yesterday' | 'week' | 'older';
const GROUP_LABEL: Record<Group, string> = {
  today: tr('اليوم'),
  yesterday: tr('أمس'),
  week: tr('هذا الأسبوع'),
  older: tr('أقدم'),
};
const GROUP_ORDER: Group[] = ['today', 'yesterday', 'week', 'older'];
const DAY_MS = 24 * 60 * 60 * 1000;

function groupOf(iso: string, startOfToday: number): Group {
  const at = new Date(iso).getTime();
  if (at >= startOfToday) return 'today';
  if (at >= startOfToday - DAY_MS) return 'yesterday';
  if (at >= startOfToday - 6 * DAY_MS) return 'week';
  return 'older';
}

function whenLabel(iso: string, group: Group): string {
  const at = new Date(iso);
  if (group === 'today' || group === 'yesterday') return at.toLocaleTimeString(DISPLAY_LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  if (group === 'week') return at.toLocaleDateString(DISPLAY_LOCALE, { weekday: 'long' });
  return at.toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' });
}

interface Props {
  onBack: () => void;
  /** وجهةُ الصفّ — مسارٌ من مسارات التطبيق الحاليّ؛ والعنوانُ لما لم يُبنَ بعدُ فيُقال باسمه */
  onNavigate: (path: string, title: string) => void;
}

export function Notifications({ onBack, onNavigate }: Props) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [entries, setEntries] = useState<UserNotification[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    setBusy(true);
    try {
      const page = await listNotifications(PAGE_SIZE, offset);
      setEntries((current) => (offset === 0 ? page : [...(current ?? []), ...page]));
      setMore(page.length === PAGE_SIZE);
      setError(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الإشعارات'));
    } finally {
      setBusy(false);
    }
  }, []);

  const again = useRetry(error !== null && entries === null);
  useEffect(() => {
    void load(0);
  }, [load, again]);

  async function readAll() {
    try {
      await markNotificationsRead();
      setEntries((current) => (current ?? []).map((entry) => (entry.read_at ? entry : { ...entry, read_at: new Date().toISOString() })));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر التعليم'));
    }
  }

  async function open(entry: UserNotification) {
    if (!entry.read_at) await markNotificationsRead([entry.id]).catch(() => undefined);
    const destination = destinationFor(entry.kind, entry.data);
    if (destination) onNavigate(destination, entry.title);
    else void load(0);
  }

  const unread = (entries ?? []).some((entry) => entry.read_at === null);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const grouped = new Map<Group, UserNotification[]>();
  for (const entry of entries ?? []) {
    const group = groupOf(entry.created_at, startOfToday);
    grouped.set(group, [...(grouped.get(group) ?? []), entry]);
  }
  const toneInk: Record<Tone, string> = { ok: ui.c.success, warn: ui.c.warning, hot: ui.c.accent, danger: ui.c.danger, plain: ui.c.muted };
  const toneBg: Record<Tone, string> = { ok: ui.c.successSoft, warn: ui.c.warningSoft, hot: ui.c.sunken, danger: ui.c.dangerSoft, plain: ui.c.sunken };
  let index = -1;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-notifications">
      <OrangeHeader testID="notifs-header">
        <View style={styles.head}>
          <IconButton testID="notifs-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="notifs-title">
            {tr('الإشعارات')}
          </Txt>
          {unread ? (
            <Press testID="notifs-read-all" label={tr('قراءة الكل')} onPress={() => void readAll()} style={styles.headAction}>
              <Txt v="label" color={ui.c.onHeader} style={styles.strong}>
                {tr('قراءة الكل')}
              </Txt>
            </Press>
          ) : null}
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl }]} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="notifs-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}
        {entries === null && !error ? (
          <View style={styles.stack} testID="notifs-loading">
            <Skeleton height={84} round={radius.card} />
            <Skeleton height={84} round={radius.card} />
            <Skeleton height={84} round={radius.card} />
          </View>
        ) : null}
        {entries?.length === 0 ? (
          <View style={styles.empty} testID="notifs-empty">
            <LineIcon name="bell" size={30} color={ui.c.muted} />
            <Txt v="heading" color={ui.c.text} center>
              {tr('لا إشعارات')}
            </Txt>
            <Txt v="label" color={ui.c.muted} center>
              {tr('ما يخص رحلاتك واشتراكك ومستنداتك يصلك هنا، ويبقى بعد أن يمر.')}
            </Txt>
          </View>
        ) : null}

        {GROUP_ORDER.filter((group) => grouped.has(group)).map((group) => (
          <View key={group} style={styles.stack}>
            <Txt v="label" color={ui.c.muted} style={styles.strong} testID={`notifs-group-${group}`}>
              {GROUP_LABEL[group]}
            </Txt>
            {(grouped.get(group) ?? []).map((entry) => {
              const style = KIND_STYLE[entry.kind] ?? DEFAULT_STYLE;
              const image = notificationImage(entry);
              index += 1;
              return (
                <Press
                  key={entry.id}
                  testID={`notifs-row-${index}`}
                  label={entry.title}
                  onPress={() => void open(entry)}
                  style={[styles.row, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
                >
                  <View style={[styles.badge, { backgroundColor: toneBg[style.tone] }]}>
                    <LineIcon name={style.icon} size={19} color={toneInk[style.tone]} />
                  </View>
                  <View style={styles.grow}>
                    <View style={styles.top}>
                      <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                        {entry.title}
                      </Txt>
                      <Txt v="caption" color={ui.c.muted}>
                        {whenLabel(entry.created_at, group)}
                      </Txt>
                      {entry.read_at === null ? <View style={[styles.unread, { backgroundColor: ui.c.accent }]} accessibilityLabel={tr('غير مقروء')} /> : null}
                    </View>
                    <Txt v="label" color={ui.c.muted}>
                      {composeBody(entry) ?? entry.body}
                    </Txt>
                    {image ? <Image source={{ uri: image }} style={[styles.image, { backgroundColor: ui.c.sunken }]} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
                  </View>
                </Press>
              );
            })}
          </View>
        ))}

        {more ? <Button testID="notifs-more" label={tr('عرض المزيد')} kind="soft" size="md" busy={busy} disabled={busy} onPress={() => void load(entries?.length ?? 0)} /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  headAction: { paddingVertical: space.md, paddingHorizontal: space.md },
  content: { padding: space.page, gap: space.xxl },
  stack: { gap: space.md },
  strong: { fontFamily: fonts.bold },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  empty: { alignItems: 'center', gap: space.md, paddingVertical: space.section * 2, paddingHorizontal: space.xxl },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  unread: { width: 8, height: 8, borderRadius: 4 },
  image: { width: '100%', aspectRatio: 2, borderRadius: radius.chip, marginTop: space.md },
});
