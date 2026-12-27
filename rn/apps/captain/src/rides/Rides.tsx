// **سجل الرحلات** — `/rides` في جرد الكابتن (تبويبُ «رحلاتي»). اللوحةُ ج لا ترسمها؛ فبُنيت بلغتها (الرأسُ البرتقاليّ وبطاقاتُ السطح)
// فوق منطق الشاشة الحاليّة نفسِه (`screens/Rides.tsx`) ونصوصِه حرفاً: `GET /rides/me` بصفحاتٍ من عشرين و«عرض المزيد»، التجميعُ بالشهر،
// وكلُّ ما في البطاقة: الوقتُ، «بانتظار تأكيدك/لم تُدفع»، «نزاع»، الحالة، النقطتان، الفئةُ والمسافةُ والقناة، والأجرة (ولا أجرةَ على
// رحلةٍ لم تُخدَم، و«—» لما لم تُقفل أجرتُه)، وسطرُ الفعل لما ينتظر تأكيدَه («وصلتك الحوالة؟ أكّد أو اعترض» · «استلمتَ المبلغ كاش؟ أكّد استلامه»).

import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space, useRetry } from '@taxo/core';
import { Button, LineIcon, OrangeHeader, Press, Skeleton, StateView, Txt, useBarClearance, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { listMyRides } from '@/api/endpoints';
import type { RideListItem, RideStatus } from '@/api/types';
import { tr } from '@/lib/i18n';
import { CATEGORY_LABEL, CURRENCY_LABEL, METHOD_LABEL, RIDE_STATUS_LABEL, statusTone, trimDistance } from '@/lib/rideFormat';
import { digits, formatAmount } from '@/lib/utils';
import { byMonth, startOfToday, whenParts } from '@/screens/t2/when';

const PAGE_SIZE = 20;

const CHIP_TONE: Record<string, 'ok' | 'warn' | 'danger'> = {
  'text-ok': 'ok',
  'text-warn': 'warn',
  'text-danger': 'danger',
};
/** نبرةُ شارة الحالة — من `statusTone` نفسِها التي يلوّن بها التطبيقُ الحاليّ */
function chipTone(status: RideStatus): 'ok' | 'warn' | 'danger' {
  return CHIP_TONE[statusTone(status)] ?? 'warn';
}

function unserved(status: RideStatus): boolean {
  return status.startsWith('cancelled') || status === 'no_driver_found';
}

interface Props {
  /** التبويبُ ظاهر — يُقرأ السجلُّ من أوّله عند كلِّ ظهور (رحلةٌ انتهت للتوّ تظهر) */
  active: boolean;
  onOpenRide: (item: RideListItem) => void;
  onHome: () => void;
}

export function Rides({ active, onOpenRide, onHome }: Props) {
  const ui = useUi();
  const clearance = useBarClearance();
  const [rides, setRides] = useState<RideListItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);

  const load = useCallback(async (offset: number) => {
    const mine = ++turn.current;
    setBusy(true);
    if (offset === 0) setError(null);
    try {
      const page = await listMyRides(PAGE_SIZE, offset);
      if (mine !== turn.current) return;
      setRides((current) => (offset === 0 ? page : [...(current ?? []), ...page]));
      setMore(page.length === PAGE_SIZE);
    } catch (caught) {
      if (mine !== turn.current) return;
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة السجل'));
    } finally {
      if (mine === turn.current) setBusy(false);
    }
  }, []);

  const again = useRetry(active && error !== null && rides === null);
  useEffect(() => {
    if (active) void load(0);
  }, [active, load, again]);

  const today = startOfToday();
  const months = byMonth(rides ?? [], (item) => item.ride.created_at);

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-rides">
      <OrangeHeader testID="rides-header">
        <Txt v="display" color={ui.c.onHeader} numberOfLines={1} testID="rides-title">
          {tr('سجل الرحلات')}
        </Txt>
      </OrangeHeader>

      {rides === null && error ? (
        <View style={[styles.center, { paddingBottom: clearance }]}>
          <StateView kind="error" testID="rides-error" title={error} action={{ label: tr('أعد المحاولة'), onPress: () => void load(0) }} secondary={{ label: tr('الرئيسيّة'), onPress: onHome }} />
        </View>
      ) : rides === null ? (
        <View style={styles.content} testID="rides-loading">
          <Skeleton height={150} round={radius.card} />
          <Skeleton height={150} round={radius.card} />
          <Skeleton height={150} round={radius.card} />
        </View>
      ) : rides.length === 0 ? (
        <View style={[styles.center, { paddingBottom: clearance }]}>
          <StateView
            kind="empty"
            testID="rides-empty"
            title={tr('لا رحلات بعد')}
            body={tr('ستظهر هنا كل رحلةٍ أنهيتَها، بأجرتها وتفصيلها.')}
            action={{ label: tr('الرئيسيّة'), onPress: onHome }}
          />
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingBottom: clearance + space.lg }]} showsVerticalScrollIndicator={false}>
          {error ? (
            <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="rides-note">
              <LineIcon name="alert" size={18} color={ui.c.danger} />
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {error}
              </Txt>
            </View>
          ) : null}

          {months.map((month) => (
            <View key={month.label} style={styles.month}>
              <Txt v="label" color={ui.c.muted} style={styles.strong}>
                {digits(month.label)}
              </Txt>
              {month.items.map((item) => (
                <RideCard key={item.ride.id} item={item} today={today} index={rides.indexOf(item)} onOpen={() => onOpenRide(item)} />
              ))}
            </View>
          ))}

          {more ? <Button testID="rides-more" label={tr('عرض المزيد')} kind="soft" size="md" busy={busy} disabled={busy} onPress={() => void load(rides.length)} /> : null}
        </ScrollView>
      )}
    </View>
  );
}

function RideCard({ item, today, index, onOpen }: { item: RideListItem; today: number; index: number; onOpen: () => void }) {
  const ui = useUi();
  const { ride, has_open_dispute, payment_methods, settlement } = item;
  const when = whenParts(ride.created_at, today);
  const off = unserved(ride.status);
  const awaiting = settlement === 'awaiting';
  const viaCliq = payment_methods.includes('cliq');
  const kind = ride.gender_preference === 'female' ? tr('نسائية') : CATEGORY_LABEL[ride.vehicle_category];
  const meta = [
    kind,
    tr('{0} كم', { 0: trimDistance(ride.actual_distance_km ?? ride.distance_km) }),
    payment_methods.length > 0 ? payment_methods.map((method) => METHOD_LABEL[method]).join(' + ') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const tone = chipTone(ride.status);
  const ink = tone === 'ok' ? ui.c.success : tone === 'danger' ? ui.c.danger : ui.c.warning;
  const inkBg = tone === 'ok' ? ui.c.successSoft : tone === 'danger' ? ui.c.dangerSoft : ui.c.warningSoft;
  const place = off ? ui.c.muted : ui.c.text;

  return (
    <Press
      testID={`rides-item-${index}`}
      label={`${digits(when.day)} ${digits(when.time)} · ${RIDE_STATUS_LABEL[ride.status]}`}
      onPress={onOpen}
      style={[styles.card, { backgroundColor: ui.c.surface, borderColor: awaiting ? ui.c.warning : ui.c.line }, awaiting ? styles.cardAwaiting : null]}
    >
      <View style={styles.row}>
        <Txt v="label" color={ui.c.muted} style={styles.grow} numberOfLines={1}>
          {`${digits(when.day)} · ${digits(when.time)}`}
        </Txt>
        {settlement === 'due' || awaiting ? <Tag text={awaiting ? tr('بانتظار تأكيدك') : tr('لم تُدفع')} color={ui.c.warning} background={ui.c.warningSoft} /> : null}
        {has_open_dispute ? <Tag text={tr('نزاع')} color={ui.c.warning} background={ui.c.warningSoft} /> : null}
        <Tag text={RIDE_STATUS_LABEL[ride.status]} color={ink} background={inkBg} />
      </View>

      <View style={styles.route}>
        <View style={styles.row}>
          <View style={[styles.dot, { borderColor: ui.c.muted }]} />
          <Txt v="label" color={ui.c.muted} style={styles.grow} numberOfLines={1}>
            {ride.pickup_address ?? tr('نقطة الانطلاق')}
          </Txt>
        </View>
        <View style={styles.row}>
          <View style={[styles.dot, styles.dotTo, { backgroundColor: off ? ui.c.muted : ui.c.accent, borderColor: off ? ui.c.muted : ui.c.accent }]} />
          <Txt v="label" color={place} style={[styles.grow, styles.strong]} numberOfLines={1}>
            {ride.dropoff_address ?? tr('الوجهة')}
          </Txt>
        </View>
      </View>

      <View style={styles.row}>
        <Txt v="label" color={ui.c.muted} style={styles.grow} numberOfLines={1}>
          {meta}
        </Txt>
        {/* ولا أجرةَ على رحلةٍ لم تُخدَم — وما لم تُقفل أجرتُه بعدُ «—» كما كان */}
        {off ? null : (
          <Txt color={ui.c.text} style={styles.fare}>
            {ride.final_fare ? `${formatAmount(ride.final_fare, ride.currency)} ${CURRENCY_LABEL[ride.currency]}` : '—'}
          </Txt>
        )}
      </View>

      {awaiting ? (
        <View style={[styles.act, { backgroundColor: ui.c.warningSoft }]} testID={`rides-item-${index}-act`}>
          <LineIcon name={viaCliq ? 'wallet' : 'cash'} size={18} color={ui.c.warning} />
          <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]} numberOfLines={2}>
            {viaCliq ? tr('وصلتك الحوالة؟ أكّد أو اعترض') : tr('استلمتَ المبلغ كاش؟ أكّد استلامه')}
          </Txt>
          <LineIcon name="forward" size={16} color={ui.c.warning} />
        </View>
      ) : null}
    </Press>
  );
}

function Tag({ text, color, background }: { text: string; color: string; background: string }) {
  return (
    <View style={[styles.tag, { backgroundColor: background }]}>
      <Txt color={color} style={styles.tagText} numberOfLines={1}>
        {text}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  content: { padding: space.page, gap: space.lg },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xxl },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  month: { gap: space.md },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.md },
  cardAwaiting: { borderWidth: 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  route: { gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  dotTo: { borderRadius: 3 },
  strong: { fontFamily: fonts.bold },
  fare: { fontFamily: fonts.num, fontSize: 16, lineHeight: 22 },
  tag: { height: 24, paddingHorizontal: 9, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tagText: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 16 },
  act: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
});
