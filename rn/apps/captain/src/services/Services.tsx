// **«كل الخدمات»** (`/services`) بمنطق `screens/t2/ServicesT2.tsx` ونصوصِها حرفاً: خدماتُ الكابتن من صفوف «حسابي» بمفاتيح دولته
// (`lib/captain-services` المنقول) ثمّ بلاطاتُ اللوحة من `GET /storefront` — **والطلباتُ طلباتُ الرئيسيّة بعينها** (البلاطاتُ والاشتراكُ والمستوى).
// «قريباً» تُضغط فتقول «قريباً» ولا شيءَ غيرَه؛ وشارةُ البلاطة من بيانها: «جديد» من الخادم، والأيّامُ الباقيةُ من الاشتراك، والمهامُّ المنجزة
// من المستوى — ولا رقمَ يُخترع. ونقطةُ «الوثائق» على بلاطة المركبة حين تحتاج وثيقةٌ فعلاً.
//
// **ومقاصدُ الخدمات** (`screens/t2/ServiceRouteT2.tsx`): `/services/<خدمة>` عنوانٌ واحدٌ في التطبيقَين، وكلٌّ يفتح شاشتَه — الجدولُ هنا حرفاً.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space, useRetry } from '@taxo/core';
import { IconButton, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { getMyProgress, getMySubscription, getStorefront } from '@/api/endpoints';
import type { MyProgress, MySubscription, ServiceTile, Storefront } from '@/api/types';
import { useDocumentsAttention } from '@/lib/attention';
import { type HomeTile, allServices, captainServices } from '@/lib/captain-services';
import { useFeature } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { useGarage } from '@/lib/garage';
import { tr } from '@/lib/i18n';
import { recordUse, tileOpenable } from '@/lib/service-usage';
import { digits } from '@/lib/utils';
import { countDays } from '@/screens/t2/count';

/** **المقاصدُ المبنيّة** — ومرآتُها في الخلفيّة `storefront.SERVICE_ROUTES` (أدوارُ الكابتن) */
export const DRIVER_SERVICE_TARGETS: Record<string, string> = {
  airport: '/account/settings',
  bookings: '/guarantees',
  intercity: '/intercity',
  offers: '/subscription/plans',
  // «Taxo Man» — وضعُ التوصيل مؤجَّلٌ ولم يُبنَ: مفتاحُه يرفض الإشعال، فمن وصل هنا يعود إلى «خدماتك»
  delivery: '/services',
};

/** ما تفتحه شاشةُ «الطرود» — الطردُ و«أحضر غرضي» */
export const DRIVER_PARCEL_SERVICES: readonly string[] = ['parcel', 'fetch'];

/** `/services/<خدمة>` ⇐ مسارُ شاشتها؛ والطرودُ بمسارها نفسِه (شاشةٌ لا تحويل)، وما لا يُعرف يعود إلى «خدماتك» */
export function serviceTarget(path: string): string | null {
  const found = /^\/services\/([^/?]+)/.exec(path);
  if (!found?.[1]) return null;
  if (DRIVER_PARCEL_SERVICES.includes(found[1])) return '/services/parcel';
  return DRIVER_SERVICE_TARGETS[found[1]] ?? '/services';
}

/** عناوينُ خدمات الكابتن بالترجمة — حرفيّاتُ `tr` كما في الأصل */
function captainTitle(text: string): string {
  const titles: Record<string, string> = {
    الاشتراك: tr('الاشتراك'),
    المحفظة: tr('المحفظة'),
    الأرباح: tr('الأرباح'),
    'المركبة والوثائق': tr('المركبة والوثائق'),
    مهامّي: tr('مهامّي'),
    الدعم: tr('الدعم'),
    السلفة: tr('السلفة'),
    'المتجر والكراج': tr('المتجر والكراج'),
    'ادعُ واربح': tr('ادعُ واربح'),
    المستحقّات: tr('المستحقّات'),
    'بيع بطاقات TAXO': tr('بيع بطاقات TAXO'),
  };
  return titles[text] ?? text;
}

/** **خدماتُ الكابتن ثمّ بلاطاتُ اللوحة** — المفاتيحُ من بيوتها التي يسألها «حسابي» نفسُه، فلا تَعِد الصفحةُ ببابٍ أغلقه */
export function useHomeServices(panelTiles: readonly ServiceTile[]): HomeTile[] {
  const { profile } = useDriver();
  const country = profile?.user.country_code;
  const levels = useFeature(country, 'driver_levels_enabled');
  const advances = useFeature(country, 'driver_advances_enabled');
  const { enabled: garage } = useGarage();
  const sellCards = useFeature(country, 'taxo_cards_captain_sales');
  return allServices(captainServices({ levels, advances, garage, sellCards }, captainTitle), panelTiles.filter(tileOpenable));
}

/** مقصدُ «المركبة ووثائقها» — حيث ترتفع نقطةُ «الوثائق» */
const DOCUMENTS_DESTINATION = '/account/vehicle';

/** أيقونةُ خدمة الكابتن بمفتاحها — كما تُرسم صفوفُها في «حسابي» */
const CAPTAIN_ICON: Record<string, LineName> = {
  subscription: 'card',
  wallet: 'wallet',
  earnings: 'earnings',
  vehicle: 'rides',
  missions: 'level',
  support: 'chat',
  advance: 'note',
  garage: 'garage',
  referral: 'share',
  debt: 'cash',
  sell_cards: 'card',
};

/** أيقونةُ بلاطة اللوحة — المشرفُ يختار اسماً من قائمةٍ مقرَّرة (`SERVICE_ICONS`)، وما لا مقابلَ له هنا بالشبكة */
const PANEL_ICON: Record<string, LineName> = {
  car: 'rides',
  'car-taxi-front': 'rides',
  'plane-takeoff': 'plane',
  'map-pin': 'pin',
  map: 'map',
  route: 'nav',
  navigation: 'nav',
  'calendar-clock': 'calendar',
  warehouse: 'garage',
  gift: 'offers',
  wallet: 'wallet',
  banknote: 'cash',
  'credit-card': 'card',
  coins: 'cash',
  receipt: 'note',
  percent: 'offers',
  'hand-coins': 'cash',
  user: 'account',
  users: 'group',
  'shield-check': 'check',
  'life-buoy': 'help',
  headphones: 'help',
  star: 'star',
  trophy: 'trophy',
  'badge-check': 'check',
  bell: 'bell',
  settings: 'grid',
  'file-text': 'note',
  clock: 'history',
  'id-card': 'card',
  heart: 'heart',
  flame: 'fire',
  flag: 'flag',
};

function iconOf(tile: HomeTile): LineName {
  if (tile.id.startsWith('captain:')) return CAPTAIN_ICON[tile.key] ?? 'grid';
  return PANEL_ICON[tile.icon] ?? 'grid';
}

type Tag = { text: string; tone: 'soon' | 'new' | 'ok' | 'warn' | 'plain' };

function tileTag(tile: ServiceTile, subscription: MySubscription | null, progress: MyProgress | null, covered: boolean): Tag | null {
  if (tile.status === 'soon') return { text: tr('قريباً'), tone: 'soon' };
  if (tile.is_new) return { text: tr('جديد'), tone: 'new' };
  if (tile.destination === '/subscription' && subscription?.is_active) {
    // «سفير TAXO»: دائمٌ لا عدّاد
    if (subscription.ambassador) return { text: tr('دائم'), tone: 'ok' };
    return { text: countDays(subscription.days_remaining), tone: 'ok' };
  }
  // «جدّد» حين لا يغطّيه اشتراكٌ فعلاً — بعد أن يُقرأ اشتراكُه لا قبل (فلا تومض الشارةُ لحظةَ التحميل)
  if (tile.destination === '/subscription' && subscription !== null && !covered) return { text: tr('جدّد'), tone: 'warn' };
  if (tile.destination === '/account/missions' && progress?.enabled && progress.missions_total > 0) {
    return { text: `${digits(String(progress.missions_done))}/${digits(String(progress.missions_total))}`, tone: 'plain' };
  }
  return null;
}

export function Services({ onBack, onOpen }: { onBack: () => void; onOpen: (path: string, title: string) => void }) {
  const ui = useUi();
  const attention = useDocumentsAttention();
  const [storefront, setStorefront] = useState<Storefront | null>(null);
  const [subscription, setSubscription] = useState<MySubscription | null>(null);
  const [progress, setProgress] = useState<MyProgress | null>(null);
  const [failed, setFailed] = useState(false);
  // خدماتُ الكابتن لا تنتظر اللوحة: تُرسم فوراً، وبلاطاتُ اللوحة تُلحق حين تصل
  const tiles = useHomeServices(storefront?.tiles ?? []);
  const covered = subscription?.is_active === true;
  // «قريباً» تُضغط فتقول «قريباً» ولا شيءَ غيرَه — وتختفي وحدَها
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2_500);
    return () => clearTimeout(timer);
  }, [notice]);

  const again = useRetry(failed);
  useEffect(() => {
    getStorefront()
      .then((next) => {
        setStorefront(next);
        setFailed(false);
      })
      .catch(() => setFailed(true));
    getMySubscription()
      .then(setSubscription)
      .catch(() => undefined);
    getMyProgress()
      .then(setProgress)
      .catch(() => undefined);
  }, [again]);

  const paint = (tone: Tag['tone']) =>
    tone === 'ok'
      ? { back: ui.c.successSoft, ink: ui.c.success }
      : tone === 'warn'
        ? { back: ui.c.warningSoft, ink: ui.c.warning }
        : tone === 'new'
          ? { back: ui.c.accent, ink: ui.c.onAccent }
          : { back: ui.c.sunken, ink: ui.c.muted };

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-services">
      <OrangeHeader testID="services-header">
        <View style={styles.head}>
          <IconButton testID="services-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="services-title">
            {tr('كل الخدمات')}
          </Txt>
        </View>
      </OrangeHeader>
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.grid} testID="services-grid">
          {tiles.map((tile) => {
            const tag = tileTag(tile, subscription, progress, covered);
            const ok = tile.destination === '/subscription' && covered;
            const dot = attention && tile.destination === DOCUMENTS_DESTINATION;
            const openable = tileOpenable(tile);
            const colors = tag ? paint(tag.tone) : null;
            return (
              <Press
                key={tile.id}
                testID={`service-${tile.key}`}
                // النقطةُ تُقال لقارئ الشاشة — هي معنًى لا زينة
                label={dot ? tr('{0} — وثائق تحتاج انتباهك', { 0: tile.title }) : tile.title}
                onPress={() => {
                  if (!openable || tile.destination === null) {
                    setNotice(tr('{0} — قريباً', { 0: tile.title }));
                    return;
                  }
                  // «الأكثرُ استعمالاً أوّلاً» — عدٌّ في هذا الهاتف وحدَه
                  recordUse(tile.id);
                  onOpen(tile.destination, tile.title);
                }}
                outerStyle={styles.tileOuter}
                style={[styles.tile, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
              >
                <View style={styles.tileTop}>
                  <View style={[styles.tileIcon, { backgroundColor: ok ? ui.c.successSoft : ui.c.sunken }]}>
                    <LineIcon name={iconOf(tile)} size={22} color={ok ? ui.c.success : ui.c.accent} />
                    {dot ? <View style={[styles.dot, { backgroundColor: ui.c.danger, borderColor: ui.c.surface }]} testID={`service-${tile.key}-dot`} /> : null}
                  </View>
                  {tag && colors ? (
                    <View style={[styles.tag, { backgroundColor: colors.back }]}>
                      <Txt v="caption" color={colors.ink} style={styles.strong} testID={`service-${tile.key}-tag`}>
                        {tag.text}
                      </Txt>
                    </View>
                  ) : null}
                </View>
                <View>
                  <Txt v="label" color={ui.c.text} style={styles.strong} numberOfLines={2}>
                    {tile.title}
                  </Txt>
                  {tile.subtitle && tile.status !== 'soon' && !tile.is_new ? (
                    <Txt v="caption" color={ui.c.muted} numberOfLines={2}>
                      {tile.subtitle}
                    </Txt>
                  ) : null}
                </View>
              </Press>
            );
          })}
        </View>
        {storefront === null ? (
          failed ? (
            <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="services-error">
              <LineIcon name="alert" size={18} color={ui.c.danger} />
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {tr('تعذّر قراءة الخدمات')}
              </Txt>
            </View>
          ) : (
            <View style={styles.grid} testID="services-loading">
              <Skeleton width="48%" height={104} />
              <Skeleton width="48%" height={104} />
            </View>
          )
        ) : null}
      </ScrollView>
      {notice ? (
        <View style={[styles.toast, { backgroundColor: ui.c.ink }]} accessibilityLiveRegion="polite" testID="services-notice">
          <Txt v="label" color={ui.c.onInk} style={styles.strong}>
            {notice}
          </Txt>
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.lg },
  // العرضُ على الغلاف الخارجيّ (`Press` يضع `style` على ما بداخله) — وإلا انكمشت البلاطةُ إلى محتواها (رُئي على S21 في 2129)
  tileOuter: { width: '48%' },
  tile: { minHeight: 112, borderRadius: radius.card, borderWidth: 1, padding: space.lg, justifyContent: 'space-between', gap: space.lg },
  tileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  tileIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: -2, end: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  tag: { borderRadius: 999, paddingHorizontal: space.md, paddingVertical: 3 },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, padding: space.lg },
  toast: { position: 'absolute', bottom: space.section, alignSelf: 'center', borderRadius: 999, paddingHorizontal: space.xl, paddingVertical: space.md },
});
