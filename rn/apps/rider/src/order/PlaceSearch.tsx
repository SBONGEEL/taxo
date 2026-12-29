// **لوحُ البحث عن مكان** — ما يفتحه «إلى أين؟»، وهو نفسُه لكلِّ موضعٍ يُسأل فيه عن مكان (الوجهة، الانطلاق).
//
// **السلوكُ منقولٌ من `components/home/PlaceSearchV2.tsx` في التطبيق الحاليّ بنداً بنداً**: من الحرف الثاني وبمهلة 150 م.ث،
// الجوابُ الأحدثُ وحدَه يُعرض، النتائجُ السابقةُ تبقى حتى يصل الجديد، وفشلُ بحث الخادم يعيد الطريقَ القديم (أماكنُ السوق ثمّ مزوّدُ
// الخرائط) قبل أن يُقال «انقطاع». وقبل الكتابة: البيتُ والعمل (أو «أضف»)، المطارات، المحفوظة، الأخيرة (ولها ✕)، والمشهورةُ القريبة.
// والنجمةُ تحفظ المكانَ وتزيله، ونسبةُ OpenStreetMap تحت ما جاء منها (شرطُ رخصتها).
// **ولا يمسّ النقطةَ ولا الأجرة**: ما يُختار إحداثيّاتُ النتيجة كما وصلت.
//
// **البحثُ بالصوت** (مفتاحُه `voice_order_enabled`، ومنطقُه المنقول `lib/voice-input`): نافذةُ التعرّف في الهاتف نفسِه تعيد نصّاً
// يُكتب في الحقل، **والوجهةُ تُختار من النتائج** — لا حجزَ بالصوت. هاتفٌ بلا الخدمة لا زرَّ فيه.

import { type ElementRef, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Modal, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space, touch } from '@taxo/core';
import { Button, type LineName, LineIcon, PageTexture, Press, Skeleton, StateView, Txt, useOwnKeyboard, useUi } from '@taxo/ui';

import { createPlace, deletePlace, mapPlaces, placeSearch, searchMapPlaces } from '@/api/endpoints';
import type { Coordinates, CountryCode, MapPlaceSpot, SavedPlace } from '@/api/types';
import { type Place, mergeSearch, searchPlaces } from '@/lib/geocode';
import { tr } from '@/lib/i18n';
import {
  MIN_QUERY,
  SEARCH_DEBOUNCE_MS,
  browserStore,
  distanceLabel,
  foldText,
  forgetRecent,
  hiddenRecents,
  highlightRange,
  latestOnly,
  pointKey,
  recentPicks,
  rememberPick,
  samePoint,
} from '@/lib/place-search';
import { listen, voiceAvailable } from '@/lib/voice-input';
import { OfferBar } from '../offers/chosen';

export interface RecentDestination {
  key: string;
  address: string;
  point: Coordinates;
}

interface Row extends Place {
  category: string | null;
  distance: number | null;
}

type Status = 'idle' | 'loading' | 'done' | 'empty' | 'offline';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  country: CountryCode;
  userId: string | undefined;
  near: Coordinates | null;
  /** رمزُ مزوّد الخرائط العامّ من `/config` — للطريق القديم حين يسقط بحثُ الخادم */
  mapToken: string | null;
  /** `map_places_enabled` — أماكنُ السوق التي يحرّرها المالك */
  ownPlaces: boolean;
  /** `voice_order_enabled` — زرُّ «قل وجهتك بصوتك» */
  voice?: boolean;
  /** `voice_ride_phrase` — «اطلب رحلة إلى …» تُقرأ وجهةً */
  voicePhrase?: boolean;
  places: readonly SavedPlace[];
  recents: readonly RecentDestination[];
  airports?: readonly Place[];
  onPick: (place: Place) => void;
  onPickOnMap?: () => void;
  /** الخريطةُ يفتحها الغلافُ نفسُه (`PlaceSearchAndMap`) — فلا يُقال لصاحبها إنّ اللوحَ أُغلق */
  mapInside?: boolean;
  /** «موقعي الحالي» — لحقل الانطلاق وحدَه */
  onHere?: () => void;
  /** **«بلا وجهة»** — لطلب الساعات وحدَه */
  onSkip?: () => void;
  /** بعد حفظ مكانٍ أو إزالته — تُقرأ المحفوظةُ من جديد */
  onPlacesChanged: () => Promise<void>;
}

/** المسافةُ بخطٍّ مستقيم — **للعرض وحدَه** بجانب ما لا يحمل مسافتَه من الخادم */
function metersBetween(a: Coordinates, b: Coordinates): number {
  const r = 6_371_000;
  const p1 = (a.lat * Math.PI) / 180;
  const p2 = (b.lat * Math.PI) / 180;
  const dp = p2 - p1;
  const dl = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

function iconOf(category: string | null): LineName {
  if (category === 'saved') return 'star';
  if (category === 'recent') return 'history';
  if (category === 'airport') return 'plane';
  return 'pin';
}

export function PlaceSearch({
  open,
  onClose,
  title,
  country,
  userId,
  near,
  mapToken,
  ownPlaces,
  voice = false,
  voicePhrase = false,
  places,
  recents,
  airports,
  onPick,
  onPickOnMap,
  mapInside = false,
  onHere,
  onSkip,
  onPlacesChanged,
}: Props) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const store = useMemo(() => browserStore(), []);
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [credit, setCredit] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [storeVersion, setStoreVersion] = useState(0);
  const [savingAs, setSavingAs] = useState<'home' | 'work' | null>(null);
  const [busyStar, setBusyStar] = useState<string | null>(null);
  const [spots, setSpots] = useState<MapPlaceSpot[]>([]);
  const [keyboard, setKeyboard] = useState(0);
  const order = useRef(latestOnly());
  const input = useRef<ElementRef<typeof TextInput>>(null);
  const typing = query.trim().length >= MIN_QUERY;
  const heading = title ?? tr('إلى أين؟');

  useEffect(() => {
    if (!open) {
      setQuery('');
      setRows([]);
      setStatus('idle');
      setSavingAs(null);
      setHeard(null);
    }
  }, [open]);

  // ——— الصوت: كما في `DestinationSearch` الحاليّ — ما يُقال يُكتب في البحث، والوجهةُ تُختار من النتائج
  const voiceOn = useMemo(() => voice && voiceAvailable(), [voice]);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const speak = async () => {
    Keyboard.dismiss();
    setListening(true);
    try {
      const text = await listen(country, tr('إلى أين؟'), voicePhrase);
      if (text) {
        setQuery(text);
        setHeard(text);
      }
    } catch {
      // لا خدمةَ تعرّفٍ في الهاتف — الكتابةُ باقية
    } finally {
      setListening(false);
    }
  };

  // القائمةُ فوق لوحة المفاتيح لا تحتها
  useOwnKeyboard(open);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => setKeyboard(event.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);

  // أماكنُ السوق — للقسم «أماكن مشهورة قريبة»؛ وفشلُها قسمٌ غائبٌ لا خطأ
  useEffect(() => {
    if (!open || !ownPlaces) return undefined;
    let live = true;
    mapPlaces()
      .then((list) => {
        if (live) setSpots(list);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [open, ownPlaces]);

  useEffect(() => {
    const text = query.trim();
    if (text.length < MIN_QUERY) {
      order.current.next();
      setRows([]);
      setStatus('idle');
      setCredit(null);
      return undefined;
    }
    const ticket = order.current.next();
    const controller = new AbortController();
    // النتائجُ السابقةُ تبقى ظاهرةً حتى يصل الجديد — الهيكلُ للأوّل وحدَه
    setStatus((current) => (current === 'done' ? 'done' : 'loading'));
    const timer = setTimeout(async () => {
      const answer = await placeSearch(text, near ?? undefined, controller.signal).catch(() => null);
      if (controller.signal.aborted || !order.current.isCurrent(ticket)) return;
      if (answer) {
        const found: Row[] = answer.items
          .filter((item) => item.lat !== null && item.lng !== null)
          .map((item) => ({
            id: item.id,
            name: item.name,
            address: item.address,
            coordinates: { lat: item.lat as number, lng: item.lng as number },
            category: item.category ?? null,
            distance: item.distance_m,
          }));
        setRows(found);
        setCredit(answer.attribution === 'open' ? answer.attribution_text : null);
        setStatus(found.length ? 'done' : 'empty');
        return;
      }
      // فشلُ الخلفيّة يعيد الطريقَ القديمَ كما كان (أماكنُ السوق + المزوّد)، وإن فشلا معاً فهو انقطاع
      const [own, provider] = await Promise.allSettled([
        ownPlaces ? searchMapPlaces(text, near ?? undefined, controller.signal) : Promise.resolve([]),
        mapToken ? searchPlaces(mapToken, text, country, near ?? undefined, controller.signal) : Promise.resolve([]),
      ]);
      if (controller.signal.aborted || !order.current.isCurrent(ticket)) return;
      const merged = mergeSearch(
        own.status === 'fulfilled' ? own.value : [],
        provider.status === 'fulfilled' ? provider.value : [],
        near,
      ).map((place) => ({ ...place, category: null, distance: near ? metersBetween(near, place.coordinates) : null }));
      setCredit(null);
      setRows(merged);
      const offline = own.status === 'rejected' && provider.status === 'rejected';
      setStatus(merged.length ? 'done' : offline ? 'offline' : 'empty');
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, mapToken, country, near, ownPlaces, retry]);

  const home = places.find((place) => place.icon === 'home') ?? null;
  const work = places.find((place) => place.icon === 'work') ?? null;
  const others = places.filter((place) => place !== home && place !== work);

  // «الأخيرة»: ما اختاره من البحث في هذا الهاتف، ثمّ وجهاتُ رحلاته — بلا المحفوظ ولا ما أخفاه ولا المكرَّر
  const lately = useMemo(() => {
    void storeVersion;
    const hidden = new Set(hiddenRecents(store, userId));
    const out: Row[] = [];
    const seen: Coordinates[] = places.map((place) => ({ lat: place.lat, lng: place.lng }));
    const add = (row: Row) => {
      if (hidden.has(pointKey(row.coordinates)) || seen.some((point) => samePoint(point, row.coordinates))) return;
      seen.push(row.coordinates);
      out.push(row);
    };
    for (const pick of recentPicks(store, userId)) {
      add({
        id: `pick:${pointKey(pick)}`,
        name: pick.name,
        address: pick.address,
        coordinates: { lat: pick.lat, lng: pick.lng },
        category: 'recent',
        distance: near ? metersBetween(near, pick) : null,
      });
    }
    for (const recent of recents) {
      add({
        id: `recent:${recent.key}`,
        name: recent.address,
        address: '',
        coordinates: recent.point,
        category: 'recent',
        distance: near ? metersBetween(near, recent.point) : null,
      });
    }
    return out.slice(0, 5);
  }, [store, userId, places, recents, near, storeVersion]);

  // أماكنُ مشهورةٌ قريبة — معالمُ السوق التي يحرّرها المالكُ في اللوحة، الأقربُ أوّلاً
  const popular = useMemo<Row[]>(() => {
    if (!ownPlaces || !near) return [];
    return spots
      .map((spot) => ({
        id: `spot:${spot.id}`,
        name: spot.name_ar,
        address: '',
        coordinates: { lat: spot.lat, lng: spot.lng },
        category: spot.category,
        distance: metersBetween(near, spot),
      }))
      .filter((row) => row.distance < 15_000)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5);
  }, [ownPlaces, spots, near]);

  // النجمةُ لمكانٍ باسمه لا لنقطته — ولا تمحو «البيت» إن وقع على النقطة
  const savedAt = (row: Row): SavedPlace | undefined =>
    places.find(
      (place) =>
        place.icon !== 'home' &&
        place.icon !== 'work' &&
        samePoint({ lat: place.lat, lng: place.lng }, row.coordinates) &&
        foldText(place.label) === foldText(row.name.slice(0, 60)),
    );

  async function choose(row: Row, remember: boolean) {
    if (savingAs) {
      // «أضف البيت/العمل»: الصفُّ المختارُ يُحفظ باسمه، والقائمةُ تبقى مفتوحةً للوجهة
      try {
        await createPlace({
          label: savingAs === 'home' ? tr('البيت') : tr('العمل'),
          lat: row.coordinates.lat,
          lng: row.coordinates.lng,
          address: row.address || row.name,
          icon: savingAs,
        });
        await onPlacesChanged();
      } catch {
        // الحفظُ لم يتمّ — الخانةُ تبقى «أضف» فيُعاد
      } finally {
        setSavingAs(null);
        setQuery('');
      }
      return;
    }
    if (remember) {
      rememberPick(store, userId, {
        name: row.name,
        address: row.address,
        lat: row.coordinates.lat,
        lng: row.coordinates.lng,
        category: row.category,
      });
    }
    Keyboard.dismiss();
    // **يُغلق أوّلاً ثمّ يختار** — كأخواته. كان العكس، فمن سأله الاختيارُ سؤالاً ثانياً («أغراضي» بلا موقع: «إلى أين يصلك؟») محاه الإغلاقُ
    // وعاد إلى الرئيسيّة بلا كلمة (هواوي ٢٩/١٢، 2345)
    onClose();
    onPick({ id: row.id, name: row.name, address: row.address, coordinates: row.coordinates });
  }

  async function toggleStar(row: Row) {
    if (busyStar) return;
    setBusyStar(row.id);
    try {
      const existing = savedAt(row);
      if (existing) await deletePlace(existing.id);
      else {
        await createPlace({
          label: row.name.slice(0, 60),
          lat: row.coordinates.lat,
          lng: row.coordinates.lng,
          address: row.address || null,
          icon: 'star',
        });
      }
      await onPlacesChanged();
    } catch {
      // الحفظُ تحسينٌ لا شرط — النتيجةُ تبقى قابلةً للاختيار
    } finally {
      setBusyStar(null);
    }
  }

  const savedRow = (place: SavedPlace): Row => ({
    id: `place:${place.id}`,
    name: place.label,
    address: place.address ?? '',
    coordinates: { lat: place.lat, lng: place.lng },
    category: 'saved',
    distance: near ? metersBetween(near, { lat: place.lat, lng: place.lng }) : null,
  });

  if (!open) return null;

  const result = (row: Row, options: { highlight?: boolean; remember: boolean; trailing?: 'star' | 'forget' }) => {
    const range = options.highlight ? highlightRange(row.name, query) : null;
    const distance = distanceLabel(row.distance);
    const saved = options.trailing === 'star' ? Boolean(savedAt(row)) : false;
    return (
      <View key={row.id} style={styles.row}>
        <Press
          testID={`search-row-${row.id}`}
          onPress={() => choose(row, options.remember)}
          label={row.address ? `${row.name}، ${row.address}` : row.name}
          outerStyle={styles.rowPick}
          style={styles.rowPickInner}
        >
          <View style={[styles.mark, { backgroundColor: ui.c.sunken }]}>
            <LineIcon name={iconOf(row.category)} size={18} color={ui.c.accentText} filled={row.category === 'saved'} />
          </View>
          <View style={styles.rowText}>
            <Txt v="bodyStrong" numberOfLines={1}>
              {range ? (
                <>
                  {row.name.slice(0, range[0])}
                  <Txt v="bodyStrong" color={ui.c.accentText}>
                    {row.name.slice(range[0], range[1])}
                  </Txt>
                  {row.name.slice(range[1])}
                </>
              ) : (
                row.name
              )}
            </Txt>
            {row.address ? (
              <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                {row.address}
              </Txt>
            ) : null}
          </View>
          {distance ? (
            <Txt v="caption" color={ui.c.muted} style={styles.distance}>
              {distance}
            </Txt>
          ) : null}
        </Press>
        {options.trailing === 'star' && !savingAs && row.category !== 'saved' ? (
          <Press
            testID={`search-star-${row.id}`}
            onPress={() => toggleStar(row)}
            disabled={busyStar === row.id}
            label={saved ? tr('أزل من المحفوظة') : tr('احفظ هذا المكان')}
            style={styles.side}
          >
            <LineIcon name="star" size={20} color={saved ? ui.c.accent : ui.c.muted} filled={saved} />
          </Press>
        ) : null}
        {options.trailing === 'forget' ? (
          <Press
            testID={`search-forget-${row.id}`}
            onPress={() => {
              forgetRecent(store, userId, row.coordinates);
              setStoreVersion((version) => version + 1);
            }}
            label={tr('احذف من الأخيرة')}
            style={styles.side}
          >
            <LineIcon name="close" size={16} color={ui.c.muted} />
          </Press>
        ) : null}
      </View>
    );
  };

  const onMap = () => {
    Keyboard.dismiss();
    if (!mapInside) onClose();
    onPickOnMap?.();
  };

  const section = (name: string, children: ReactNode) => (
    <View style={styles.section}>
      <Txt v="label" color={ui.c.muted} style={styles.sectionTitle}>
        {name}
      </Txt>
      <View style={[styles.list, { backgroundColor: ui.c.surface }]}>{children}</View>
    </View>
  );

  const quick = (kind: 'home' | 'work', place: SavedPlace | null, label: string, add: string) =>
    place ? (
      <Press
        key={kind}
        testID={`search-quick-${kind}`}
        onPress={() => choose(savedRow(place), false)}
        label={label}
        outerStyle={styles.quickOuter}
        style={[styles.quick, { backgroundColor: ui.c.surface }]}
      >
        <LineIcon name={kind === 'home' ? 'place' : 'work'} size={18} color={ui.c.accent} />
        <Txt v="bodyStrong" numberOfLines={1}>
          {label}
        </Txt>
      </Press>
    ) : (
      <Press
        key={kind}
        testID={`search-add-${kind}`}
        onPress={() => {
          setSavingAs(kind);
          input.current?.focus();
        }}
        label={add}
        outerStyle={styles.quickOuter}
        style={[styles.quick, styles.quickAdd, { borderColor: ui.c.line }]}
      >
        <LineIcon name="plus" size={18} color={ui.c.muted} />
        <Txt v="label" color={ui.c.muted} numberOfLines={1}>
          {add}
        </Txt>
      </Press>
    );

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* نافذةٌ مستقلّة: لا أرضَ تحتها من التطبيق — فلونُ الأرض مصمتٌ هنا والنقشُ معه */}
      <View style={[styles.root, { backgroundColor: ui.c.ground, direction: ui.direction, paddingTop: insets.top + space.md }]} testID="place-search">
        <PageTexture />
        <View style={styles.head}>
          <Press testID="search-close" onPress={onClose} label={tr('رجوع')} style={[styles.back, { backgroundColor: ui.c.surface }]}>
            <LineIcon name="back" size={20} />
          </Press>
          <Txt v="title" numberOfLines={1} style={styles.headTitle}>
            {heading}
          </Txt>
        </View>

        <OfferBar />
        <View style={[styles.field, { backgroundColor: ui.c.surface, borderColor: ui.c.accent }]}>
          <LineIcon name="search" size={20} color={ui.c.muted} />
          <TextInput
            ref={input}
            testID="search-input"
            autoFocus
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            autoCorrect={false}
            placeholder={savingAs ? tr('ابحث عن المكان لحفظه') : tr('ابحث عن مكان أو شارع أو حي')}
            placeholderTextColor={ui.c.muted}
            accessibilityLabel={tr('ابحث عن مكان أو شارع أو حي')}
            selectionColor={ui.c.accent}
            style={[styles.input, { color: ui.c.text, textAlign: ui.direction === 'rtl' ? 'right' : 'left' }]}
          />
          {query ? (
            <Press
              testID="search-clear"
              onPress={() => {
                setQuery('');
                input.current?.focus();
              }}
              label={tr('امسح البحث')}
              style={styles.side}
            >
              <LineIcon name="close" size={16} color={ui.c.muted} />
            </Press>
          ) : null}
        </View>

        {/* **زرُّ الميكروفون الكبير** (SPEC §٩٧/١٠) — يظهر حيث المفتاحُ مشتعلٌ وفي الهاتف خدمةُ تعرّف */}
        {voiceOn && !savingAs ? (
          <Press
            testID="search-voice"
            onPress={speak}
            disabled={listening}
            label={listening ? tr('يستمع…') : title === undefined ? tr('قل وجهتك بصوتك') : ui.pick('قل المكان بصوتك', 'Dites le lieu')}
            style={[styles.voice, { backgroundColor: ui.c.accent, opacity: listening ? 0.7 : 1 }]}
          >
            <LineIcon name="mic" size={20} color={ui.c.onAccent} />
            <Txt v="bodyStrong" color={ui.c.onAccent} numberOfLines={1}>
              {listening ? tr('يستمع…') : title === undefined ? tr('قل وجهتك بصوتك') : ui.pick('قل المكان بصوتك', 'Dites le lieu')}
            </Txt>
          </Press>
        ) : null}
        {heard && heard === query ? (
          <Txt v="label" color={ui.c.muted} style={styles.heard} testID="search-heard">
            {tr('سمعنا «{0}» — اختر وجهتك من النتائج', { 0: heard })}
          </Txt>
        ) : null}

        {/* **«حدّد المكان على الخريطة» ثابتٌ فوق القائمة** (راكبةُ «إسكان النويران» ٢٩/١٢): كان آخرَ القائمة، فأخفته عشرُ نتائجَ ولوحةُ المفاتيح —
            وراكبٌ لا يعرف البحثُ مكانَه ظنّ أن لا سبيل */}
        {!savingAs && onPickOnMap && status !== 'empty' ? (
          <Press testID="search-on-map" onPress={onMap} label={ui.pick('حدّد المكان على الخريطة', 'Choisir le lieu sur la carte')} style={[styles.mapRow, { backgroundColor: ui.c.surface, borderColor: ui.c.accent }]}>
            <LineIcon name="map" size={20} color={ui.c.accentText} />
            <Txt v="bodyStrong" color={ui.c.accentText} style={styles.rowText} numberOfLines={1}>
              {ui.pick('حدّد المكان على الخريطة', 'Choisir le lieu sur la carte')}
            </Txt>
            <LineIcon name="forward" size={18} color={ui.c.accentText} />
          </Press>
        ) : null}

        {savingAs ? (
          <View style={[styles.saving, { backgroundColor: ui.c.warningSoft }]}>
            <Txt v="label" style={styles.rowText}>
              {savingAs === 'home' ? tr('اختر مكانَ البيت من النتائج') : tr('اختر مكانَ العمل من النتائج')}
            </Txt>
            <Button testID="search-saving-cancel" label={tr('إلغاء')} kind="ghost" size="sm" onPress={() => setSavingAs(null)} />
          </View>
        ) : null}

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, space.xxl) + keyboard }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {!typing ? (
            <>
              {onHere ? (
                <View style={[styles.list, { backgroundColor: ui.c.surface }]}>
                  <Press
                    testID="search-here"
                    onPress={() => {
                      Keyboard.dismiss();
                      onClose();
                      onHere();
                    }}
                    label={tr('موقعي الحالي')}
                    style={styles.rowPickInner}
                  >
                    <View style={[styles.mark, { backgroundColor: ui.c.sunken }]}>
                      <LineIcon name="locate" size={18} color={ui.c.accentText} />
                    </View>
                    <Txt v="bodyStrong" style={styles.rowText}>
                      {tr('موقعي الحالي')}
                    </Txt>
                  </Press>
                </View>
              ) : null}

              {onSkip ? (
                <View style={[styles.list, { backgroundColor: ui.c.surface }]}>
                  <Press
                    testID="search-skip"
                    onPress={() => {
                      Keyboard.dismiss();
                      onClose();
                      onSkip();
                    }}
                    label={tr('بلا وجهة')}
                    style={styles.rowPickInner}
                  >
                    <View style={[styles.mark, { backgroundColor: ui.c.sunken }]}>
                      <LineIcon name="history" size={18} color={ui.c.accentText} />
                    </View>
                    <Txt v="bodyStrong" style={styles.rowText}>
                      {tr('بلا وجهة — تقولها للكابتن')}
                    </Txt>
                  </Press>
                </View>
              ) : null}

              {!savingAs ? (
                <View style={styles.quickRow}>
                  {quick('home', home, tr('البيت'), tr('أضف البيت'))}
                  {quick('work', work, tr('العمل'), tr('أضف العمل'))}
                </View>
              ) : null}

              {airports && airports.length > 0
                ? section(
                    tr('المطارات'),
                    airports.map((airport) =>
                      result(
                        { ...airport, category: 'airport', distance: near ? metersBetween(near, airport.coordinates) : null },
                        { remember: true },
                      ),
                    ),
                  )
                : null}

              {others.length > 0
                ? section(
                    tr('أماكن محفوظة'),
                    others.map((place) => result(savedRow(place), { remember: false })),
                  )
                : null}

              {lately.length > 0
                ? section(
                    tr('عمليات البحث الأخيرة'),
                    lately.map((row) => result(row, { remember: true, trailing: 'forget' })),
                  )
                : null}

              {popular.length > 0
                ? section(
                    tr('أماكن مشهورة قريبة'),
                    popular.map((row) => result(row, { remember: true })),
                  )
                : null}
            </>
          ) : status === 'loading' && rows.length === 0 ? (
            <View style={[styles.list, styles.skeletons, { backgroundColor: ui.c.surface }]} accessibilityLabel={tr('جارٍ البحث')} testID="search-loading">
              {[0, 1, 2, 3].map((index) => (
                <View key={index} style={styles.skeletonRow}>
                  <Skeleton width={36} height={36} round={18} />
                  <View style={styles.rowText}>
                    <Skeleton height={13} width="62%" />
                    <View style={styles.gap6} />
                    <Skeleton height={10} width="40%" />
                  </View>
                </View>
              ))}
            </View>
          ) : status === 'offline' ? (
            <StateView
              kind="offline"
              testID="search-offline"
              title={tr('لا اتصال بالإنترنت')}
              body={ui.pick('تحقّق من الاتصال ثمّ أعد المحاولة.', 'Vérifiez la connexion puis réessayez.')}
              action={{ label: tr('أعد المحاولة'), onPress: () => setRetry((count) => count + 1) }}
            />
          ) : status === 'empty' ? (
            <View style={styles.emptyBox} testID="search-empty">
              <View style={[styles.emptyIcon, { backgroundColor: ui.c.sunken }]}>
                <LineIcon name="search" size={28} color={ui.c.muted} />
              </View>
              <Txt v="heading" center>
                {tr('لم نجد هذا المكان')}
              </Txt>
              <Txt v="body" color={ui.c.muted} center>
                {onPickOnMap && !savingAs
                  ? ui.pick('حدّده بنفسك على الخريطة وأكمل طلبك، أو جرّب اسماً أقصر.', 'Choisissez-le vous-même sur la carte, ou essayez un nom plus court.')
                  : ui.pick('تأكّد من الإملاء أو جرّب اسماً أقصر أو جزءاً من الاسم.', 'Vérifiez l’orthographe ou essayez un nom plus court.')}
              </Txt>
              {onPickOnMap && !savingAs ? (
                <Button testID="search-empty-map" label={ui.pick('حدّد المكان على الخريطة', 'Choisir le lieu sur la carte')} kind="primary" size="lg" icon="map" onPress={onMap} />
              ) : null}
            </View>
          ) : (
            <View style={[styles.list, { backgroundColor: ui.c.surface, opacity: status === 'loading' ? 0.55 : 1 }]} testID="search-results">
              {rows.map((row) => result(row, { highlight: true, remember: row.category !== 'saved', trailing: 'star' }))}
              {/* شرطُ رخصة ODbL — نسبةُ OpenStreetMap وOverture تحت ما جاء منهما */}
              {credit ? (
                <Txt v="caption" color={ui.c.muted} style={styles.credit}>
                  {credit}
                </Txt>
              ) : null}
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: space.page },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.lg, height: touch.min },
  back: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  headTitle: { flex: 1 },
  field: { marginTop: space.md, height: 56, borderRadius: 28, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingStart: space.xxl, paddingEnd: space.sm },
  input: { flex: 1, height: 56, fontFamily: fonts.medium, fontSize: 15.5, paddingVertical: 0 },
  voice: { marginTop: space.md, height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, paddingHorizontal: space.xxl },
  heard: { marginTop: space.md, paddingHorizontal: space.sm },
  saving: { marginTop: space.md, borderRadius: radius.field, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingStart: space.lg, paddingEnd: space.sm, minHeight: 48 },
  scroll: { flex: 1, marginTop: space.lg },
  content: { gap: space.xl },
  section: { gap: space.sm },
  sectionTitle: { paddingHorizontal: space.sm },
  list: { borderRadius: radius.field, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowPick: { flex: 1, minWidth: 0 },
  rowPickInner: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.lg, paddingVertical: space.md },
  mark: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  distance: { fontFamily: fonts.num, fontSize: 10.5 },
  side: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  quickRow: { flexDirection: 'row', gap: space.md },
  quickOuter: { flex: 1 },
  quick: { height: 52, borderRadius: radius.field, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, paddingHorizontal: space.lg },
  quickAdd: { borderWidth: 1.5, borderStyle: 'dashed' },
  skeletons: { paddingVertical: space.md },
  skeletonRow: { height: 60, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.lg },
  gap6: { height: 6 },
  emptyBox: { alignItems: 'center', gap: space.lg, paddingVertical: space.xxl * 2, paddingHorizontal: space.xxl },
  emptyIcon: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  credit: { paddingHorizontal: space.lg, paddingVertical: space.md, writingDirection: 'ltr', textAlign: 'left' },
  mapRow: { marginTop: space.md, minHeight: 52, borderRadius: 26, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xxl },
});
