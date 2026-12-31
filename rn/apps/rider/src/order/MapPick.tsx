// **«حدّد على الخريطة»** — خريطةٌ تملأ الشاشة، ودبّوسٌ ثابتٌ في وسطها، والراكبُ يحرّك الخريطةَ تحته.
//
// **السلوكُ من التطبيق الحاليّ** (`screens/Home.tsx` حالة `pick-dropoff` ولوحُها `PickingSheetT2`): كلّما وقفت الخريطة قُرئ عنوانُ
// وسطها (`reverseGeocode` المنقول: بياناتُنا أوّلاً ثمّ مزوّدُ الخرائط إن كان له رمز)، والنصوصُ نصوصُه حرفاً. «تأكيد الموقع» يعيد
// النقطةَ **كما وقفت** — لا تُقرَّب ولا تُزاح، والاسمُ عنوانُها أو «نقطة على الخريطة» إن لم يُعرف.
// **ولا يُسأل الخادمُ والخريطةُ تتحرّك**: القراءةُ بعد الوقوف، والسؤالُ السابقُ يُلغى.

import { useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { elevation, radius, space } from '@taxo/core';
import { Button, LineIcon, LiveMap, Press, Skeleton, type TappedPlace, Txt, useUi } from '@taxo/ui';

import type { Coordinates } from '@/api/types';
import { type Place, reverseGeocode } from '@/lib/geocode';
import { tr } from '@/lib/i18n';
import { buildOpenStyle } from '@/lib/open-map-style';

import { useMapOverlay } from '../map-overlay';
import { deviceFix } from '../home/useHome';
import { useAppState } from '../state';
import { PlaceSuggest } from './PlaceSuggest';
import { OfferBar } from '../offers/chosen';

interface Props {
  open: boolean;
  onClose: () => void;
  /** من أين تبدأ الخريطة — موضعُ الراكب، وإلا وسطُ مدينته */
  start: Coordinates;
  /** موضعُ الراكب إن عُرف — نقطتُه على الخريطة وزرُّ العودة إليه */
  here: Coordinates | null;
  /** **لم يُعرف مكانُه** — الخريطةُ تبدأ من وسط العاصمة لأن لا بدّ من بداية: لا يُسمّى ذاك مكانَه ولا يُؤكَّد حتى يحرّكها أو يصل موضعُه */
  startUnknown?: boolean;
  /** رمزُ مزوّد الخرائط العامّ من `/config` — للعنوان حين لا تعرفه بياناتُنا */
  mapToken: string | null;
  onPick: (place: Place) => void;
  /** لُمس مكانٌ والخريطةُ تسأل عن الوجهة — «انطلق من هنا» يجعله نقطةَ الانطلاق */
  onPickup?: (place: Place) => void;
  /** ما يقف عليه الدبّوس: «وجهتك» أو «نقطة الانطلاق» أو المحطة */
  target?: string;
  /** «ابحث عن الوجهة بالاسم» — يعود إلى لوح البحث */
  onSearch?: () => void;
}

export function MapPick({ open, onClose, start, here: known, startUnknown = false, mapToken, onPick, onPickup, target, onSearch }: Props) {
  const ui = useUi();
  const overlay = useMapOverlay(true);
  const insets = useSafeAreaInsets();
  // «أضف مكاناً» — خلف مفتاح السوق، ولمن له حساب
  const canSuggest = useAppState().feature('map_place_suggestions');
  const [suggesting, setSuggesting] = useState<Coordinates | null>(null);
  /** ما تُوجَّه إليه الخريطةُ بالشيفرة (الفتحُ وزرُّ «موقعي») — حركةُ الإصبع لا تغيّره */
  const [aim, setAim] = useState<[number, number]>([start.lng, start.lat]);
  const [point, setPoint] = useState<Coordinates>(start);
  const [address, setAddress] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const asking = useRef<AbortController | null>(null);
  /** مكانٌ لُمس على الخريطة — يُختار باسمه، ويُنسى حين تتحرّك الخريطةُ بإصبعه */
  const [touched, setTouched] = useState<TappedPlace | null>(null);
  const [found, setFound] = useState<Coordinates | null>(null);
  const [moved, setMoved] = useState(false);
  const here = known ?? found;
  const lost = startUnknown && here === null && !moved && touched === null;

  // **موضعُه يُنتظر والخريطةُ مفتوحة** — وصل ولم يحرّكها بعدُ ⇐ تذهب إليه (شكوى ٣١/١٢: «يعطي لوكيشن في زهران»)
  const still = useRef(true);
  still.current = !moved && touched === null;
  useEffect(() => {
    if (!open || !startUnknown || found !== null) return undefined;
    let live = true;
    const ask = () =>
      void deviceFix().then((spot) => {
        if (!live || spot === null) return;
        setFound(spot);
        if (still.current) setAim([spot.lng, spot.lat]);
      });
    ask();
    const timer = setInterval(ask, 10_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [open, startUnknown, found]);

  // كلُّ فتحٍ يبدأ من نقطة البداية — لا من حيث تُركت الخريطةُ آخرَ مرّة
  useEffect(() => {
    if (!open) return;
    setAim([start.lng, start.lat]);
    setPoint(start);
    setAddress(null);
    setTouched(null);
    setFound(null);
    setMoved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const lat = point.lat;
  const lng = point.lng;
  useEffect(() => {
    if (!open) return undefined;
    asking.current?.abort();
    const control = new AbortController();
    asking.current = control;
    setLoading(true);
    setAddress(null);
    reverseGeocode(mapToken ?? '', { lat, lng }, control.signal)
      .then((found) => {
        if (!control.signal.aborted) setAddress(found);
      })
      .catch(() => {
        if (!control.signal.aborted) setAddress(null);
      })
      .finally(() => {
        if (!control.signal.aborted) setLoading(false);
      });
    return () => control.abort();
  }, [open, lat, lng, mapToken]);

  if (!open) return null;

  const chosen = (): Place =>
    touched !== null
      ? { id: `map:${touched.lat.toFixed(6)},${touched.lng.toFixed(6)}`, name: touched.name, address: touched.name, coordinates: { lat: touched.lat, lng: touched.lng } }
      : { id: `pin:${lat.toFixed(6)},${lng.toFixed(6)}`, name: address ?? tr('نقطة على الخريطة'), address: address ?? '', coordinates: { lat, lng } };
  const confirm = () => onPick(chosen());

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: ui.c.ground, direction: ui.direction }]} testID="map-pick">
        <LiveMap
          testID="map-pick-map"
          buildStyle={buildOpenStyle}
          center={aim}
          zoom={15.6}
          cars={[]}
          me={here ? [here.lng, here.lat] : null}
          overlay={overlay}
          full
          onCenter={(center, byUser) => {
            if (byUser) {
              setTouched(null);
              setMoved(true);
            }
            setPoint({ lat: center[1], lng: center[0] });
          }}
          onPlace={(place) => {
            setTouched(place);
            setAim([place.lng, place.lat]);
          }}
          creditAt={{ top: insets.top + space.md + 56, bottom: undefined }}
        />

        {/* الدبّوسُ ثابتٌ في وسط الشاشة — رأسُه فوق النقطة وطرفُ ساقه عليها */}
        <View style={styles.pinLayer} pointerEvents="none">
          <View style={styles.pin}>
            <View style={[styles.pinHead, { backgroundColor: ui.c.accent, borderColor: '#FFFFFF', elevation: elevation.raised }]}>
              <View style={styles.pinEye} />
            </View>
            <View style={[styles.pinStem, { backgroundColor: ui.c.accent }]} />
          </View>
          <View style={styles.pinShadow} />
        </View>

        <View style={[styles.top, { paddingTop: insets.top + space.md }]} pointerEvents="box-none">
          <Press
            testID="map-pick-close"
            onPress={onClose}
            label={tr('رجوع')}
            style={[styles.round, { backgroundColor: ui.c.surface, elevation: elevation.floating }]}
          >
            <LineIcon name="back" size={20} />
          </Press>
          <View style={styles.grow} />
          {here ? (
            <Press
              testID="map-pick-here"
              onPress={() => setAim([here.lng, here.lat + (aim[1] === here.lat ? 1e-7 : 0)])}
              label={tr('موقعي الحالي')}
              style={[styles.round, { backgroundColor: ui.c.surface, elevation: elevation.floating }]}
            >
              <LineIcon name="locate" size={20} color={ui.c.accentText} />
            </Press>
          ) : null}
        </View>

        <View
          style={[styles.sheet, { backgroundColor: ui.c.surface, paddingBottom: Math.max(insets.bottom, space.xxl), elevation: elevation.floating }]}
          testID="map-pick-sheet"
        >
          <OfferBar />
          <Txt v="label" color={ui.c.muted}>
            {`${tr('حرّك الخريطة حتى يقف الدبوس على')} ${target ?? tr('وجهتك')}`}
          </Txt>
          {touched !== null ? (
            <View testID="map-pick-place">
              <Txt v="heading" numberOfLines={2}>
                {touched.name}
              </Txt>
              <Txt v="label" color={ui.c.accentText}>
                {touched.kind}
              </Txt>
            </View>
          ) : lost ? (
            <Txt v="heading" testID="map-pick-lost">
              {ui.pick('لم نعرف مكانك بعد. حرّك الخريطة إلى مكانك.', 'Position inconnue. Déplacez la carte jusqu’à vous.')}
            </Txt>
          ) : loading ? (
            <Skeleton height={24} width="70%" />
          ) : (
            <Txt v="heading" numberOfLines={2} testID="map-pick-address">
              {address ?? ui.pick('لا نعرف اسم هذا المكان — أكّده، والكابتن يصل إلى النقطة نفسها', 'Lieu sans nom — confirmez : le capitaine va à ce point exact')}
            </Txt>
          )}
          <Button testID="map-pick-confirm" label={target === undefined ? ui.pick('تأكيد الوجهة', 'Confirmer la destination') : tr('تأكيد الموقع')} kind="primary" size="lg" disabled={lost} onPress={confirm} />
          {touched !== null && onPickup ? <Button testID="map-pick-from" label={ui.pick('انطلق من هنا', 'Partir d’ici')} kind="soft" size="md" onPress={() => onPickup(chosen())} /> : null}
          {canSuggest && touched === null ? <Button testID="map-pick-suggest" label={tr('أضف مكاناً')} kind="ghost" size="md" icon="plus" onPress={() => setSuggesting(point)} /> : null}
          {onSearch ? (
            <Button testID="map-pick-search" label={target === undefined ? tr('ابحث عن الوجهة بالاسم') : ui.pick('ابحث عن المكان بالاسم', 'Chercher le lieu par son nom')} kind="ghost" size="md" icon="search" onPress={onSearch} />
          ) : null}
        </View>
        <PlaceSuggest at={suggesting} onClose={() => setSuggesting(null)} />
      </View>
    </Modal>
  );
}

const PIN = 34;
const STEM = 16;

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.page },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  // الطبقةُ بطول الشاشة ووسطُها وسطُ الخريطة — والدبّوسُ يُرفع بطوله فيقف طرفُه على النقطة
  pinLayer: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  pin: { alignItems: 'center', marginTop: -(PIN + STEM) },
  pinHead: { width: PIN, height: PIN, borderRadius: PIN / 2, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  pinEye: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFFFFF' },
  pinStem: { width: 4, height: STEM, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, marginTop: -2 },
  pinShadow: { width: 14, height: 6, borderRadius: 7, backgroundColor: 'rgba(0,0,0,0.28)', marginTop: -3 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingHorizontal: space.page,
    paddingTop: space.xxl,
    gap: space.lg,
  },
});
