// **«حسابي»** للراكب — بمنطق `screens/t2/AccountT2.tsx` ونصوصِها حرفاً: صفحةُ عبورٍ لا صفحةُ تحرير. الرأسُ (الحرفُ في دائرةٍ والاسمُ
// وشارةُ التوثيق والرقمُ وزرُّ «بياناتي»)، ثمّ الأرقامُ الثلاثة من `GET /rides/me/summary`، ثمّ الصفوفُ مجمَّعةً بعناوينها — الحساب ·
// رحلاتي · البطاقاتُ والمدفوعات · الإعدادات · الدعم — ثمّ «ساعدنا نتحسّن» بمفتاحه، و«شارك التطبيق»، وحذفُ الحساب، والخروجُ،
// وإنهاءُ كلِّ الجلسات بورقة تأكيد. **المفاتيحُ نفسُها تحجب صفوفَها، والجملُ نفسُها.**
//
// **ما لم يُبنَ بعدُ ويُقال**: كلُّ صفٍّ لم تُبنَ شاشتُه يفتح «لم تُبنَ» باسمه؛ وصورةُ الحساب في الدائرة، وزرُّ «كن سائقاً»، وبطاقتا
// الخدمة النسائيّة والباقات، و«جولة في التطبيق»، و«تابعنا»، وصفُّ «الأذونات» (ملحقُه لم يُبنَ هنا).

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { IS_TRIAL, fonts, radius, space } from '@taxo/core';
import { Button, Face, IconButton, LineIcon, type LineName, OrangeHeader, Press, Sheet, Txt, openAppTour, useBarClearance, useUi } from '@taxo/ui';

import { getMyPhoto, getRiderSummary } from '@/api/endpoints';
import type { RiderSummary } from '@/api/types';
import { useCommuteService, useHasCommutes, useHasIntercityBookings, useIntercityService, useScheduledRides } from '@/lib/bookings';
import { useFeature } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { centerAvailable } from '@/lib/permissions-center';
import { RATE_FLAG, googleReviewAvailable, rateNow } from '@/lib/rate-prompt';
import { useSession } from '@/lib/session';
import { shareApp, shareNote } from '@/lib/share-app';

import { BecomeButton } from '../Handoff';
import { FollowUs } from './FollowUs';
import { useNashmi } from '../nashmi';
import { placeCards } from '../owner-texts';
import { usePlaces } from '../places';
import { useAppState } from '../state';

import { PAGE_OF_PATH, type RiderPage } from './pages';
import { WomenServiceCard } from './Women';

type RowGroup = 'account' | 'rides' | 'payments' | 'settings' | 'support';

interface RowSpec {
  to: string;
  icon: LineName;
  label: string;
  /** ما يُكتب في طرف الصفّ — ممّا في الذاكرة لا من طلب */
  trailing?: string;
  group?: RowGroup;
}

const GROUPS: { key: RowGroup; title: string }[] = [
  { key: 'account', title: tr('الحساب') },
  { key: 'rides', title: tr('رحلاتي') },
  { key: 'payments', title: tr('البطاقات والمدفوعات') },
  { key: 'settings', title: tr('الإعدادات') },
  { key: 'support', title: tr('الدعم') },
];

export interface AccountProps {
  /** صفٌّ لم تُبنَ شاشتُه — يُقال باسمه */
  /** صفحةٌ مبنيّةٌ تُفتح فوق الشريط */
  onPage: (page: RiderPage) => void;
  /** «الإشعارات» — صفحتُها المبنيّة */
  onNotifications: () => void;
  /** شاشةُ القياس — في حزمة التجربة وحدَها */
  onMeasure: () => void;
}

const BUILD = process.env.EXPO_PUBLIC_TAXO_VERSION_CODE ?? '';

export function Account({ onPage, onNotifications, onMeasure }: AccountProps) {
  const ui = useUi();
  const clearance = useBarClearance();
  const { user, signOut } = useSession();
  const { places } = usePlaces();
  const scheduled = useScheduledRides();
  const commuteService = useCommuteService();
  const hasCommutes = useHasCommutes();
  const intercity = useIntercityService();
  const hasIntercity = useHasIntercityBookings();
  const nashmi = useNashmi(useAppState().country);
  // «ساعدنا نتحسّن» — مشتعلاً يحلّ القسمُ محلَّ «أرسل ملاحظة»، ومطفأً تبقى الصفحةُ كما كانت حرفاً
  const rateOn = useFeature(user?.country_code, RATE_FLAG);
  // «الأذونات» — خلف مفتاحه وحيث يُقرأ حالُها: صفٌّ يفتح صفحةً لا تقرأ شيئاً يُقرأ عطباً
  const permissionsOn = useFeature(user?.country_code, 'permissions_center') && centerAvailable();
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  // الأرقامُ من الخادم — وحتى تصل، أو إن تعثّرت، «—» لا صفرٌ يُقرأ خبراً
  const [summary, setSummary] = useState<RiderSummary | null>(null);
  useEffect(() => {
    let live = true;
    getRiderSummary()
      .then((value) => {
        if (live) setSummary(value);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const since = user ? new Date(user.created_at).getFullYear() : null;

  const rows: RowSpec[] = [
    { to: '/account/places', group: 'account', icon: 'pin', label: tr('الأماكن المحفوظة'), trailing: places.length > 0 ? String(places.length) : undefined },
    { to: '/account/cards', group: 'payments', icon: 'card', label: tr('طرق الدفع') },
    // خلف مفتاحه: صفٌّ يفتح شاشةً فارغةً في سوقٍ مطفأٍ يُقرأ عطباً
    ...(scheduled ? [{ to: '/account/bookings', group: 'rides' as RowGroup, icon: 'calendar' as LineName, label: tr('رحلاتي المجدولة') }] : []),
    // المشوارُ الثابت: بابُ الجديد خلف مفتاحه، و«اشتراكاتي» لمن له اشتراكٌ ولو أُطفئ المفتاح — مالُه مدفوعٌ ويُرى
    ...(commuteService ? [{ to: '/account/commute', group: 'rides' as RowGroup, icon: 'swap' as LineName, label: tr('مشوارٌ ثابت') }] : []),
    ...(hasCommutes ? [{ to: '/account/commutes', group: 'rides' as RowGroup, icon: 'history' as LineName, label: tr('اشتراكاتي') }] : []),
    // بين المدن بحكم أخوَيه: التصفّحُ والحجزُ خلف مفتاحه، و«حجوزاتي» لمن له حجزٌ ولو أُطفئ
    ...(intercity ? [{ to: '/account/intercity', group: 'rides' as RowGroup, icon: 'nav' as LineName, label: tr('بين المدن') }] : []),
    ...(hasIntercity ? [{ to: '/account/intercity/bookings', group: 'rides' as RowGroup, icon: 'calendar' as LineName, label: tr('حجوزاتي بين المدن') }] : []),
    { to: '/account/referrals', group: 'account', icon: 'group', label: tr('ادعُ صديقك') },
    { to: '/account/notifications', group: 'settings', icon: 'bell', label: tr('الإشعارات') },
    { to: '/account/settings', group: 'settings', icon: 'grid', label: tr('الإعدادات') },
    ...(permissionsOn ? [{ to: '/account/permissions', group: 'settings' as RowGroup, icon: 'lock' as LineName, label: tr('الأذونات') }] : []),
    ...(rateOn ? [] : [{ to: '/account/feedback', group: 'support' as RowGroup, icon: 'note' as LineName, label: tr('أرسل ملاحظة') }]),
    { to: '/account/help', group: 'support', icon: 'help', label: tr('المساعدة والدعم') },
    // السياساتُ تُبلغ من داخل التطبيق — قبل الحذف الذي يبقى آخرَ القائمة
    { to: '/account/legal', group: 'settings', icon: 'lock', label: tr('الشروط والخصوصية') },
    { to: '/account/licenses', group: 'settings', icon: 'map', label: tr('حول التطبيق والتراخيص') },
    // حذفُ الحساب آخرَ القائمة بقصد — وظاهرٌ لا مخفيّ
    { to: '/account/delete', icon: 'trash', label: tr('حذف الحساب') },
  ];

  const go = (row: RowSpec) => {
    if (row.to === '/account/notifications') {
      onNotifications();
      return;
    }
    const page = PAGE_OF_PATH[row.to];
    // كلُّ صفٍّ له صفحة — ويحرسه `rn/tools/check-unbuilt.mjs`
    if (page) onPage(page);
  };

  const blocks = [
    ...GROUPS.map((group) => ({ key: group.key as string, title: group.title as string | null, rows: rows.filter((row) => row.group === group.key) })),
    { key: 'rest', title: null, rows: rows.filter((row) => !row.group) },
  ].filter((block) => block.rows.length > 0 || (block.key === 'rides' && nashmi.cards));

  const list = [styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  const initial = (user?.name ?? '').trim().charAt(0) || tr('؟');

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-account">
      <OrangeHeader testID="account-header">
        <View style={styles.prof}>
          <Face id={user?.id ?? 'guest'} load={getMyPhoto} name={initial} size={60} background={ui.c.headerChip} color={ui.c.onHeader} testID="account-face" />
          <View style={styles.grow}>
            <View style={styles.line}>
              <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.shrink} testID="account-name">
                {user?.name ?? ''}
              </Txt>
              {/* شارةُ التوثيق — رقمٌ مُثبَت */}
              {user?.phone_verified ? (
                <View style={[styles.check, { backgroundColor: ui.c.headerChip }]} accessibilityLabel={tr('موثَّق')} testID="account-verified">
                  <LineIcon name="check" size={12} color={ui.c.onHeader} />
                </View>
              ) : null}
            </View>
            {/* الرقمُ لا يُحرَّر ولا يُعرَّب — معرَّفٌ يُقارَن ويُملى */}
            <Txt v="label" color={ui.c.onHeader} style={styles.phone} testID="account-phone">
              {user?.phone ? `\u2066${user.phone}\u2069` : ''}
            </Txt>
          </View>
          <IconButton testID="account-edit" icon="edit" label={tr('بياناتي')} onPress={() => onPage('profile')} onHeader />
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingBottom: clearance + space.section }]} showsVerticalScrollIndicator={false}>
        <View style={styles.stats} testID="account-stats">
          <Stat testID="stat-rides" value={summary ? String(summary.completed_rides) : '—'} label={tr('رحلة')} />
          <Stat
            testID="stat-rating"
            value={summary?.rating_avg ?? '—'}
            label={tr('تقييمك')}
            spoken={summary && summary.ratings_count > 0 ? tr('تقييمك {0} من {1} تقييمات', { 0: summary.rating_avg, 1: summary.ratings_count }) : undefined}
          />
          <Stat testID="stat-since" value={since !== null ? String(since) : '—'} label={tr('معنا منذ')} />
        </View>

        {/* «كن سائقاً» — في سوقٍ مفتوحٍ وحدَه */}
        <BecomeButton />

        {/* بطاقةُ الخدمة النسائيّة بين الأرقام والصفوف كما في الأصل — بمفتاحها وحالتها، وتحجب نفسَها حيث لا تُعرض */}
        <WomenServiceCard onOpen={() => onPage('women')} />

        {/* صفوفٌ مجمَّعةٌ بعناوين — والصفُّ بلا مجموعةٍ (حذفُ الحساب) آخرَها وحدَه */}
        {blocks.map((block) => (
          <View key={block.key} style={styles.block}>
            {block.title ? <Group>{block.title}</Group> : null}
            <View style={list}>
              {block.rows.map((row) => (
                <Row key={row.to} testID={`account-row-${row.to.replace('/account/', '').replace('/', '-')}`} icon={row.icon} label={row.label} trailing={row.trailing} onPress={() => go(row)} />
              ))}
              {/* «بطاقات نشمي» — بمفتاحها ومفتاحِ نشمي معاً (لوحةُ الإدارة)، ومطفأةً لا أثرَ لها */}
              {block.key === 'rides' && nashmi.cards ? <Row testID="account-row-place-cards" icon="flag" label={placeCards.title()} onPress={() => onPage('place-cards')} /> : null}
            </View>
          </View>
        ))}

        {rateOn ? (
          <View style={styles.block}>
            <Group>{tr('ساعدنا نتحسّن')}</Group>
            <View style={list}>
              {/* «قيّم التطبيق» يفتح بطاقةَ Google داخل التطبيق (لا المتجر) حيث تُمكن */}
              {googleReviewAvailable() ? (
                <Row testID="account-rate" icon="star" label={tr('قيّم التطبيق')} sub={tr('بطاقة Google داخل التطبيق، بدون ما تطلع منه')} onPress={() => void rateNow('account')} />
              ) : null}
              <Row testID="account-share-feedback" icon="note" label={tr('شاركنا ملاحظاتك')} sub={tr('بتوصل للدعم مباشرة وبخصوصيّة')} onPress={() => onPage('feedback')} />
            </View>
          </View>
        ) : null}

        {/* «شارك التطبيق» و«جولة في التطبيق» — فعلان لا صفحتان: المشاركةُ تفتح ورقةَ النظام */}
        <View style={list}>
          <Row
            testID="account-share"
            icon="share"
            label={tr('شارك التطبيق')}
            onPress={() => {
              setShareMessage(null);
              void shareApp('rider').then((outcome) => setShareMessage(shareNote(outcome)));
            }}
          />
          {shareMessage ? (
            <Txt v="caption" color={ui.c.muted} style={styles.note} testID="account-share-note">
              {shareMessage}
            </Txt>
          ) : null}
          <Row testID="account-tour" icon="flag" label={tr('جولة في التطبيق')} onPress={openAppTour} />
        </View>

        <FollowUs country={user?.country_code} app="rider" />

        <Button testID="account-signout" label={tr('تسجيل الخروج')} kind="soft" size="md" onPress={() => void signOut()} />
        <SignOutEverywhere />
        {/* شاشةُ القياس — لحزمة التجربة وحدَها */}
        {/* **رقمُ النسخة** (أمرُ المالك ١/١/٢٠٢٧) — رقمُ الشاشات التي يراها الآن، في الهاتفين؛ به يتأكّد أنّ نسخةَ الآيفون هي الأحدث */}
        <Txt v="caption" color={ui.c.muted} style={styles.note} testID="account-version">
          {ui.pick(`النسخة ${BUILD}`, `Version ${BUILD}`)}
        </Txt>
        {IS_TRIAL ? <Button testID="account-measure" label={ui.pick('شاشة القياس والتجارب', 'Écran de mesure')} kind="ghost" size="md" onPress={onMeasure} /> : null}
      </ScrollView>
    </View>
  );
}

/** **إنهاءُ كلِّ الجلسات** — لهاتفٍ أو حاسوبٍ ضاع. ويُسأل قبل أن يقع بورقةِ تأكيد: يُخرج صاحبَ الحساب من هذا الجهاز أيضاً */
function SignOutEverywhere() {
  const ui = useUi();
  const { signOutEverywhere } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await signOutEverywhere();
    } catch (caught) {
      // نصُّ الخادم كما هو
      setError(caught instanceof Error ? caught.message : tr('تعذّر إنهاء الجلسات — أعد المحاولة'));
      setBusy(false);
    }
  }

  return (
    <>
      <Button testID="account-endall" label={tr('إنهاء كل الجلسات')} kind="ghost" size="md" onPress={() => setConfirming(true)} />
      {/* زرُّ الرجوع يغلقها — وأثناء الإنهاء لا تُغلق */}
      <Sheet open={confirming} onClose={busy ? () => undefined : () => setConfirming(false)} title={tr('إنهاء كل الجلسات')} testID="endall-sheet">
        <View style={styles.sheet}>
          <Txt v="label" color={ui.c.muted} testID="endall-body">
            {tr('تخرج من حسابك على كلِّ جهازٍ دخلتَ منه — وهذا منها — ولا تصل إشعاراتُ حسابك إلى أيٍّ منها. استعمله إن ضاع هاتفٌ أو حاسوب.')}
          </Txt>
          {error ? (
            <Txt v="label" color={ui.c.danger} testID="endall-error">
              {error}
            </Txt>
          ) : null}
          <Button testID="endall-yes" label={tr('إنهاء كل الجلسات')} kind="danger" busy={busy} disabled={busy} onPress={() => void confirm()} />
          <Button testID="endall-no" label={tr('إلغاء')} kind="ghost" disabled={busy} onPress={() => setConfirming(false)} />
        </View>
      </Sheet>
    </>
  );
}

function Stat({ testID, value, label, spoken }: { testID: string; value: string; label: string; spoken?: string }) {
  const ui = useUi();
  return (
    <View style={[styles.stat, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} accessibilityLabel={spoken} testID={testID}>
      <Txt v="heading" color={ui.c.text} style={styles.num}>
        {value}
      </Txt>
      <Txt v="caption" color={ui.c.muted}>
        {label}
      </Txt>
    </View>
  );
}

function Group({ children }: { children: string }) {
  const ui = useUi();
  return (
    <Txt v="label" color={ui.c.muted} style={styles.group}>
      {children}
    </Txt>
  );
}

/** صفٌّ في القائمة: أيقونةٌ وعنوانٌ (وتلميحٌ إن كان) وما في طرفه وسهم */
function Row({ testID, icon, label, sub, trailing, onPress }: { testID: string; icon: LineName; label: string; sub?: string; trailing?: string; onPress: () => void }) {
  const ui = useUi();
  return (
    <Press testID={testID} label={label} onPress={onPress} style={styles.row}>
      <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
        <LineIcon name={icon} size={18} color={ui.c.text} />
      </View>
      <View style={styles.grow}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {label}
        </Txt>
        {sub ? (
          <Txt v="caption" color={ui.c.muted}>
            {sub}
          </Txt>
        ) : null}
      </View>
      {trailing ? (
        <Txt v="label" color={ui.c.muted} style={styles.num} testID={`${testID}-trailing`}>
          {trailing}
        </Txt>
      ) : null}
      <LineIcon name="forward" size={16} color={ui.c.muted} />
    </Press>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  content: { padding: space.page, gap: space.lg },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  prof: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  // سطرٌ واسعٌ وإلا قُصّ ذيلُ الحروف النازلة (ع، ح، ي) — رُئي على S21 في 2185
  avatarLetter: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 48 },
  check: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  phone: { fontFamily: fonts.num, textAlign: 'left', writingDirection: 'ltr' },
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, alignItems: 'center', gap: 2, borderRadius: radius.card, borderWidth: 1, paddingVertical: space.xl },
  block: { gap: space.md },
  group: { marginTop: space.md, paddingHorizontal: space.sm, fontFamily: fonts.bold },
  list: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 60, paddingVertical: space.lg, paddingHorizontal: space.xxl },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  note: { paddingHorizontal: space.xxl, paddingBottom: space.lg },
  sheet: { gap: space.lg },
});
