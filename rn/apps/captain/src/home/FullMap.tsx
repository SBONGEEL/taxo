// **خريطةُ الكابتن كاملةَ الشاشة** (أمرُ المالك ٣٠/١٢، ثانياً) — تُفتح بلمسة خريطة الرئيسيّة، متّصلاً كان أو لا: موضعُه وحالُه، وزرُّ التشغيل
// والإيقاف في أعلاها كما في الرئيسيّة. **والرجوعُ يغلقها ولا يغيّر حالَه**. وطلبٌ يصل يغلقها من صاحبها فتظهر بطاقتُه.

import { type ComponentProps, type ReactNode, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { elevation, fonts, space } from '@taxo/core';
import { LineIcon, LiveMap, Press, type TappedPlace, Txt, useUi } from '@taxo/ui';

type MapProps = ComponentProps<typeof LiveMap>;

interface Props {
  map: Omit<MapProps, 'center' | 'still' | 'full' | 'onCenter' | 'testID'>;
  center: [number, number];
  /** «متّصل» كما في رأس الرئيسيّة */
  status: string;
  live: boolean;
  /** شريطُ التشغيل والإيقاف نفسُه */
  power: ReactNode;
  /** «طلباتُ اليوم»: تُعرض مدينتُه كاملةً عند إشعالها، ومكتوبٌ عليها أيُّ يوم */
  heat: { on: boolean; toggle: () => void; area: [number, number, number, number] | null; label: string | null } | null;
  onClose: () => void;
}

export function FullMap({ map, center, status, live, power, heat, onClose }: Props) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  // **تتبعه حتى يحرّكها إصبعُه** — ثمّ تقف حيث تركها، وزرُّ «موقعي» يعيدها إليه
  const [follow, setFollow] = useState(true);
  const [at, setAt] = useState(center);
  const [lng, lat] = center;
  /** مكانٌ لمسه على الخريطة — اسمُه ونوعُه، ويُطوى بلمسةٍ أو بتحريكها */
  const [touched, setTouched] = useState<TappedPlace | null>(null);
  useEffect(() => {
    if (follow) setAt([lng, lat]);
  }, [follow, lng, lat]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const area = heat?.area ?? null;
  /** المدينةُ كاملةً حتى يطلب «موقعي» — وتحريكُه الخريطةَ لا يعيدها */
  const [wide, setWide] = useState(true);
  useEffect(() => {
    if (area !== null) setWide(true);
  }, [area]);

  const round = [styles.round, { backgroundColor: ui.c.surface, elevation: elevation.raised }];
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg }]} testID="captain-map">
      <LiveMap
        {...map}
        center={at}
        zoom={map.zoom ?? 15}
        area={wide ? area : null}
        full
        onCenter={(_center, byUser) => {
          if (!byUser) return;
          setFollow(false);
          setTouched(null);
        }}
        onPlace={setTouched}
        creditAt={{ left: undefined, right: 8, bottom: insets.bottom + 6 }}
      />
      <View style={[styles.top, { paddingTop: insets.top + space.md, direction: ui.direction }]} pointerEvents="box-none">
        <View style={styles.row} pointerEvents="box-none">
          <Press testID="captain-map-back" onPress={onClose} label={ui.pick('رجوع', 'Retour')} style={round}>
            <LineIcon name="back" size={20} />
          </Press>
          <View style={[styles.status, { elevation: elevation.raised }]} testID="captain-map-status" accessibilityRole="text">
            <View style={[styles.dot, live ? styles.dotOn : styles.dotOff]} />
            <Txt color="#FFFFFF" numberOfLines={1} style={styles.statusText}>
              {status}
            </Txt>
          </View>
        </View>
        {power}
      </View>
      {touched !== null ? (
        <Press testID="captain-map-place" onPress={() => setTouched(null)} label={`${touched.name} — ${touched.kind}`} outerStyle={[styles.place, { bottom: insets.bottom + space.xxl }]} style={[styles.placeCard, { backgroundColor: ui.c.surface, elevation: elevation.raised, direction: ui.direction }]}>
          <Txt v="heading" numberOfLines={2}>
            {touched.name}
          </Txt>
          <Txt v="label" color={ui.c.accentText}>
            {touched.kind}
          </Txt>
        </Press>
      ) : null}
      {heat?.label && touched === null ? (
        <View style={[styles.day, { bottom: insets.bottom + space.xxl, backgroundColor: ui.c.surface, elevation: elevation.raised }]} pointerEvents="none" testID="captain-map-heat-day">
          <Txt v="bodyStrong">{heat.label}</Txt>
        </View>
      ) : null}
      <View style={[styles.side, { bottom: insets.bottom + space.xxl }]} pointerEvents="box-none">
        {heat ? (
          <Press
            testID="captain-map-heat"
            onPress={heat.toggle}
            label={ui.pick('خريطة الطلب', 'Carte de la demande')}
            selected={heat.on}
            style={[styles.round, { backgroundColor: heat.on ? ui.c.brand : ui.c.surface, elevation: elevation.raised }]}
          >
            <LineIcon name="fire" size={20} color={heat.on ? ui.c.onBrand : ui.c.accentText} />
          </Press>
        ) : null}
        <Press testID="captain-map-me" onPress={() => {
            setWide(false);
            setFollow(true);
          }} label={ui.pick('موقعي', 'Ma position')} selected={follow && !(wide && area !== null)} style={round}>
          <LineIcon name="locate" size={20} color={follow ? ui.c.accentText : ui.c.text} />
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // فوق الرئيسيّة كلِّها — والشريطُ السفليُّ يغيب معها (`Shell`)
  root: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 40, elevation: 40 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space.page, gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  status: { height: 40, borderRadius: 20, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#14161A' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotOn: { backgroundColor: '#2BD47D' },
  dotOff: { borderWidth: 2, borderColor: 'rgba(255,243,234,0.8)' },
  statusText: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  side: { position: 'absolute', end: space.page, gap: space.md },
  day: { position: 'absolute', start: space.page, height: 48, borderRadius: 24, paddingHorizontal: space.xl, justifyContent: 'center' },
  // تترك حافّةَ النهاية لزرَّي «موقعي» و«خريطة الطلب»
  place: { position: 'absolute', start: space.page, end: space.page + 60 },
  placeCard: { borderRadius: 18, paddingHorizontal: space.xl, paddingVertical: space.lg, gap: 2 },
});
