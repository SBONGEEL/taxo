// **غلافُ التطبيق بعد الدخول** — الشريطُ السفليُّ العائم بتبويباته الخمسة (لوحة ج: رحلاتي · المحفظة · الرئيسيّة · عروضي · حسابي)
// وما يفتحه كلٌّ منها. **الشريطُ ثابتٌ في مكانه** (شرطُ المالك).
//
// **ما بُني وما لم يُبنَ — مكتوبٌ على الشاشة لا مسكوتٌ عنه**: الرئيسيّةُ ولوحُ البحث عن الوجهة مبنيّان. وما لم تصله الدفعاتُ بعدُ
// (تذكرةُ الطلب، الخدمات، الإشعارات، وبقيّةُ التبويبات) يقول ذلك بنصٍّ صريحٍ وله مخرج — **علامةُ نسخةٍ تجريبيّةٍ لا «قريباً» في المنتج**:
// تُزال واحدةً واحدةً مع كلِّ دفعة، ولا يبقى منها شيءٌ قبل أن يُقال «جاهز» (أمرُ المالك ٢٤/١٢ البندان ٦ و٨).

import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Linking, StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { type BarTab, Button, Chip, FloatBar, type LineName, OrangeHeader, Sheet, StateView, Txt, useBarClearance, useUi } from '@taxo/ui';

import { unreadCount } from '@/api/endpoints';
import type { Airport, Coordinates } from '@/api/types';
import type { Place } from '@/lib/geocode';
import { tr } from '@/lib/i18n';
import { barOf } from '@/lib/nav-bar';
import { VOICE_FLAG, VOICE_PHRASE_FLAG } from '@/lib/voice-input';

import { useAppearance } from './appearance';
import { type HomeTarget, RiderHome } from './home/RiderHome';
import { MapPick } from './order/MapPick';
import { PlaceSearch } from './order/PlaceSearch';
import { PlacesProvider, usePlaces } from './places';
import { useAppState } from './state';

/** أيقونةُ كلِّ قسمٍ في الشريط بمفتاحه في `lib/nav-bar.ts` — الأقسامُ العشرةُ المسموحة للراكب */
const BAR_ICON: Record<string, LineName> = {
  home: 'home',
  rides: 'rides',
  wallet: 'wallet',
  offers: 'offers',
  account: 'account',
  loyalty: 'star',
  notifications: 'bell',
  places: 'pin',
  referrals: 'group',
  support: 'help',
};

const SERVICE_NAME: Record<string, { ar: string; fr: string }> = {
  airport: { ar: 'المطار', fr: 'Aéroport' },
  scheduled: { ar: 'الرحلات المجدولة', fr: 'Courses planifiées' },
  hourly: { ar: 'بالساعة', fr: 'À l’heure' },
  parcel: { ar: 'طرد', fr: 'Colis' },
  fetch: { ar: 'أغراضي', fr: 'Coursier' },
  intercity: { ar: 'بين المدن', fr: 'Interurbain' },
  packages: { ar: 'باقاتي', fr: 'Forfaits' },
  gift: { ar: 'نقاط الهدايا', fr: 'Cadeaux' },
};

export function Shell({ onMeasure }: { onMeasure: () => void }) {
  return (
    <PlacesProvider>
      <Tabs onMeasure={onMeasure} />
    </PlacesProvider>
  );
}

interface Searching {
  near: Coordinates | null;
  /** وسطُ خريطة الرئيسيّة (موضعُه، وإلا عاصمةُ دولته) — منه تبدأ «حدّد على الخريطة» */
  center: Coordinates;
  airports: readonly Airport[];
}

function Tabs({ onMeasure }: { onMeasure: () => void }) {
  const ui = useUi();
  const app = useAppState();
  const { places, recents, refresh: refreshPlaces } = usePlaces();
  const [tab, setTab] = useState('home');
  /** اسمُ ما ضُغط ولم يُبنَ بعد — يُقال في لوحٍ وله مخرج */
  const [unbuilt, setUnbuilt] = useState<string | null>(null);
  /** لوحُ البحث عن الوجهة مفتوح — بما عرفته الرئيسيّةُ من موضعٍ ومطارات */
  const [searching, setSearching] = useState<Searching | null>(null);
  /** «حدّد على الخريطة» مفتوحة — بما كان في لوح البحث حين ضُغطت */
  const [mapPick, setMapPick] = useState<Searching | null>(null);
  const [unread, setUnread] = useState(0);

  // **أقسامُ الشريط من إعداد الخادم** (`nav_bars.rider` لدولة الراكب — يضبطها المشرفُ من اللوحة) بشيفرة التطبيق الحاليّ نفسِها
  // (`lib/nav-bar.ts`): ما لا يُعرف يُسقط، وما لا يصحّ يعود إلى الافتراضيّ (رحلاتي · المحفظة · الرئيسيّة · عروضي · حسابي)
  const navKeys = app.country?.nav_bars?.rider;
  const bar = useMemo(() => barOf(navKeys), [navKeys]);

  // **قراءةٌ عند كلِّ تنقّل** لا استفتاءٌ دوريّ — كالشريط الحاليّ؛ وشريطٌ بلا شارةٍ أهونُ من خطأ
  useEffect(() => {
    let live = true;
    unreadCount()
      .then((body) => {
        if (live) setUnread(Math.max(0, body.unread));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [tab]);

  const badge = unread > 99 ? '99+' : String(unread);
  const tabs: BarTab[] = bar.map((dest) => {
    const withBadge = dest.key === 'account' && unread > 0;
    return {
      key: dest.key,
      label: dest.label,
      icon: BAR_ICON[dest.key] ?? 'grid',
      home: dest.key === 'home',
      badge: withBadge ? badge : null,
      spoken: withBadge ? `${dest.label}، ${tr('إشعارات غير مقروءة')}: ${badge}` : dest.label,
    };
  });

  // زرُّ الرجوع في الهاتف: من أيِّ تبويبٍ إلى الرئيسيّة، ومنها يخرج التطبيقُ كعادته
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab === 'home') return false;
      setTab('home');
      return true;
    });
    return () => sub.remove();
  }, [tab]);

  /** وجهةٌ اختيرت — التذكرةُ (السعر والفئة والطلب) دفعتُها التالية */
  const destinationPicked = (name: string) => setUnbuilt(ui.pick(`طلب رحلة إلى ${name}`, `Course vers ${name}`));

  const open = (target: HomeTarget) => {
    if (target.kind === 'account') {
      setTab('account');
      return;
    }
    if (target.kind === 'banner') {
      const { banner } = target;
      // رابطٌ خارجيّ يُفتح في متصفّح الهاتف كما في التطبيق الحاليّ — والداخليُّ ينتظر شاشتَه
      if (banner.link_kind === 'external' && banner.link) {
        void Linking.openURL(banner.link).catch(() => setUnbuilt(banner.title));
        return;
      }
      setUnbuilt(banner.title);
      return;
    }
    if (target.kind === 'service') {
      const name = SERVICE_NAME[target.key];
      setUnbuilt(name ? ui.pick(name.ar, name.fr) : target.key);
      return;
    }
    if (target.kind === 'notifications') {
      setUnbuilt(ui.pick('الإشعارات', 'Notifications'));
      return;
    }
    if (target.chip) {
      destinationPicked(target.chip.label);
      return;
    }
    setSearching({ near: target.near, center: target.center, airports: target.airports });
  };

  const airportPicks = useMemo<Place[]>(
    () =>
      (searching?.airports ?? []).map((airport) => ({
        id: `airport:${airport.id}`,
        name: airport.name,
        address: '',
        coordinates: { lat: airport.lat, lng: airport.lng },
      })),
    [searching],
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]}>
      {/* الرئيسيّةُ تبقى حيّةً تحت التبويبات الأخرى — العودةُ إليها بلا إعادة تحميل، ولا تسأل الخادمَ وهي مغطّاة */}
      <View style={[styles.fill, tab === 'home' ? null : styles.hidden]} pointerEvents={tab === 'home' ? 'auto' : 'none'}>
        <RiderHome active={tab === 'home' && searching === null && mapPick === null} onOpen={open} />
      </View>
      {tab !== 'home' ? (
        <Unbuilt
          title={tabs.find((entry) => entry.key === tab)?.label ?? ''}
          onHome={() => setTab('home')}
          account={tab === 'account' ? { name: app.user?.name ?? '', onMeasure, onSignOut: app.signOut } : undefined}
        />
      ) : null}

      {/* `lab`: زرُّ تبديل صيغ الشريط — في النسخة التجريبيّة وحدَها حتى يختار المالك (أمرُ ٢٤/١٢ البند ٣).
          **في «حسابي» وحدَه**: قِيس على S21 (2072) أنه فوق الرئيسيّة يغطّي صفَّ الخدمات */}
      <FloatBar tabs={tabs} active={tab} onSelect={setTab} lab={tab === 'account'} />

      {app.user ? (
        <PlaceSearch
          open={searching !== null}
          onClose={() => setSearching(null)}
          country={app.user.country_code}
          userId={app.user.id}
          near={searching?.near ?? null}
          mapToken={app.config?.providers.mapbox?.public_token ?? null}
          ownPlaces={app.feature('map_places_enabled')}
          voice={app.feature(VOICE_FLAG)}
          voicePhrase={app.feature(VOICE_PHRASE_FLAG)}
          places={places}
          recents={recents}
          airports={airportPicks}
          onPick={(place) => destinationPicked(place.name)}
          // لوحُ البحث يُغلق نفسَه ثمّ ينادي هذا — فما كان فيه (الموضعُ والوسط) يُحمل إلى الخريطة
          onPickOnMap={() => setMapPick(searching)}
          onPlacesChanged={refreshPlaces}
        />
      ) : null}

      {mapPick !== null ? (
        <MapPick
          open
          onClose={() => setMapPick(null)}
          start={mapPick.near ?? mapPick.center}
          here={mapPick.near}
          mapToken={app.config?.providers.mapbox?.public_token ?? null}
          onPick={(place) => {
            setMapPick(null);
            destinationPicked(place.name);
          }}
          onSearch={() => {
            const from = mapPick;
            setMapPick(null);
            setSearching(from);
          }}
        />
      ) : null}

      <Sheet open={unbuilt !== null} onClose={() => setUnbuilt(null)} title={unbuilt ?? ''} testID="unbuilt-sheet">
        <View style={styles.sheetBody}>
          <Txt v="body" color={ui.c.muted}>
            {ui.pick(
              'هذه الشاشة لم تُبنَ بعد في النسخة التجريبيّة — تصل في دفعةٍ قادمة. الزرُّ هنا لتُرى الرئيسيّةُ كاملة.',
              'Cet écran n’est pas encore construit dans la version d’essai — il arrive dans un prochain lot.',
            )}
          </Txt>
          <Button testID="unbuilt-ok" label={ui.pick('حسناً', 'D’accord')} kind="ink" size="md" onPress={() => setUnbuilt(null)} />
        </View>
      </Sheet>
    </View>
  );
}

interface UnbuiltProps {
  title: string;
  onHome: () => void;
  account?: { name: string; onMeasure: () => void; onSignOut: () => Promise<void> };
}

/** تبويبٌ لم تصله الدفعاتُ بعد — عنوانُه في الرأس، ونصٌّ صريح، ومخرجٌ إلى الرئيسيّة */
function Unbuilt({ title, onHome, account }: UnbuiltProps) {
  const ui = useUi();
  const appearance = useAppearance();
  const clearance = useBarClearance();
  return (
    <View style={[styles.fill, { backgroundColor: ui.c.bg }]} testID="unbuilt-tab">
      <OrangeHeader>
        <Txt v="display" color={ui.c.onHeader} numberOfLines={1}>
          {title}
        </Txt>
        {account ? (
          <Txt v="label" color={ui.c.onHeader} numberOfLines={1}>
            {account.name}
          </Txt>
        ) : null}
      </OrangeHeader>
      <View style={[styles.unbuiltBody, { paddingBottom: clearance }]}>
        <StateView
          kind="empty"
          testID="unbuilt-state"
          title={ui.pick('لم تُبنَ بعد في النسخة التجريبيّة', 'Pas encore construit dans la version d’essai')}
          body={ui.pick('تصل هذه الشاشة في دفعةٍ قادمة.', 'Cet écran arrive dans un prochain lot.')}
          action={{ label: ui.pick('الرئيسيّة', 'Accueil'), onPress: onHome }}
        />
        {account ? (
          <View style={styles.accountActions}>
            {/* **المظهر** — إعدادٌ حقيقيٌّ من التطبيق الحاليّ (النظام · فاتح · داكن)، ويُحفظ بمفتاحه نفسِه */}
            <View style={styles.modes}>
              {(['system', 'light', 'dark'] as const).map((mode) => (
                <Chip
                  key={mode}
                  testID={`appearance-${mode}`}
                  label={mode === 'system' ? ui.pick('النظام', 'Système') : mode === 'light' ? ui.pick('فاتح', 'Clair') : ui.pick('داكن', 'Sombre')}
                  selected={appearance.choice === mode}
                  onPress={() => appearance.setChoice(mode)}
                />
              ))}
            </View>
            <Button testID="account-measure" label={ui.pick('شاشة القياس والتجارب', 'Écran de mesure')} kind="soft" size="md" onPress={account.onMeasure} />
            <Button testID="account-signout" label={ui.pick('تسجيل الخروج', 'Se déconnecter')} kind="ghost" size="md" onPress={account.onSignOut} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  hidden: { opacity: 0 },
  sheetBody: { gap: space.xxl, paddingBottom: space.md },
  unbuiltBody: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xxl, gap: space.xxl },
  accountActions: { gap: space.lg },
  modes: { flexDirection: 'row', justifyContent: 'center', gap: space.md },
});
