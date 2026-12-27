// **الإشعارات** — `/notifications` في جرد الراكب. اللوحةُ ج لا ترسمها؛ فبُنيت بلغتها فوق منطق `screens/t2/NotificationsT2.tsx` نفسِه
// ونصوصِه حرفاً: الصندوقُ من `GET /me/notifications`، مجموعاً «اليوم · أمس · هذا الأسبوع · أقدم»، ونصُّ الصفّ ووجهتُه من
// `lib/notification-text` (منقولٌ كما هو) — من `data` لا من نصّ العنوان.
//
// الصفُّ الذي له وجهةٌ يفتحها، والذي لا وجهةَ له لا يُضغط (كما في الأصل)؛ والوجهةُ مسارٌ من مسارات التطبيق الحاليّ يحلّه الهيكلُ
// (`onNavigate`): ما بُني يُفتح، وما لم يُبنَ بعدُ يقول ذلك باسمه. و«قراءة الكل» تعلّم ثمّ تعيد القراءة.

import { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space, useRetry } from '@taxo/core';
import { IconButton, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { listNotifications, markNotificationsRead } from '@/api/endpoints';
import type { UserNotification } from '@/api/types';
import { tr } from '@/lib/i18n';
import { composeBody, destinationOf, notificationImage } from '@/lib/notification-text';
import { DISPLAY_LOCALE } from '@/lib/utils';

/** ألوانُ الأصل سبعة («حيّ · عرض · مال · نسائيّ · تنبيه · خطر · عاديّ») — تُردّ إلى خمسةِ هذه النسخة: الحيُّ والعرضُ برتقاليّان، والمالُ أخضر،
 *  والنسائيُّ عاديٌّ بلا إبراز */
type Tone = 'ok' | 'warn' | 'hot' | 'danger' | 'plain';

/** نوعُ الإشعار ⇐ أيقونتُه ولونُه — جدولُ الأصل، بأيقونات هذه النسخة */
const KIND_STYLE: Record<string, { icon: LineName; tone: Tone }> = {
  driver_assigned: { icon: 'rides', tone: 'hot' },
  driver_arrived: { icon: 'rides', tone: 'hot' },
  ride_started: { icon: 'rides', tone: 'hot' },
  ride_completed: { icon: 'note', tone: 'plain' },
  ride_cancelled: { icon: 'rides', tone: 'danger' },
  no_driver_found: { icon: 'rides', tone: 'warn' },
  stop_wait_exceeded: { icon: 'history', tone: 'warn' },
  cliq_confirmation_expired: { icon: 'wallet', tone: 'danger' },
  topup_confirmed: { icon: 'wallet', tone: 'ok' },
  booking_missed: { icon: 'history', tone: 'warn' },
  booking_no_driver: { icon: 'history', tone: 'danger' },
  booking_preference_dropped: { icon: 'history', tone: 'warn' },
  booking_women_paused: { icon: 'account', tone: 'plain' },
  guarantee_accepted: { icon: 'check', tone: 'hot' },
  guarantee_reopened: { icon: 'history', tone: 'warn' },
  guarantee_refunded: { icon: 'wallet', tone: 'ok' },
  cashback_reminder: { icon: 'offers', tone: 'hot' },
  payment_reminder: { icon: 'cash', tone: 'warn' },
  payment_disputed: { icon: 'alert', tone: 'danger' },
  women_mode_revoked: { icon: 'account', tone: 'plain' },
  campaign: { icon: 'bell', tone: 'plain' },
  support_update: { icon: 'chat', tone: 'plain' },
  promo: { icon: 'offers', tone: 'hot' },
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
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setEntries(await listNotifications());
    setError(null);
  }, []);

  const again = useRetry(error !== null && entries === null);
  useEffect(() => {
    load().catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الإشعارات')));
  }, [load, again]);

  async function readAll() {
    try {
      await markNotificationsRead();
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر التحديد'));
    }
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
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-notifications">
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
              {tr('لا إشعارات بعد')}
            </Txt>
            <Txt v="label" color={ui.c.muted} center>
              {tr('ستجد هنا أخبار رحلاتك وشحن رصيدك.')}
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
              const to = destinationOf(entry);
              index += 1;
              return (
                <Press
                  key={entry.id}
                  testID={`notifs-row-${index}`}
                  label={entry.title}
                  disabled={to === null}
                  onPress={() => {
                    if (to) onNavigate(to, entry.title);
                  }}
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
