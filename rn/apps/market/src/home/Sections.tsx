import { memo, useEffect, useRef } from 'react';
import { Animated, Image, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { fonts } from '@taxo/core';
import { Press, useUi } from '@taxo/ui';

import type { Section } from '../api/types';
import { ART, type ArtName } from '@taxo/delivery/kit/icons';
import { useLook } from '@taxo/delivery/kit/look';
import { EASE, useStill } from '@taxo/delivery/kit/motion';
import { T } from '@taxo/delivery/kit/text';

interface Entry {
  key: Section | null;
  name: string;
  art: ArtName | null;
}

/** الأقسامُ الثابتة كما أقرّها المالك — **والصيدليّاتُ ليست هنا** حتى يشغّلها */
export const SECTIONS: readonly Entry[] = [
  { key: null, name: 'الكل', art: null },
  { key: 'taxoeat', name: 'TaxoEat', art: 'burger' },
  { key: 'grocery', name: 'بقالة', art: 'basket' },
  { key: 'cafe', name: 'قهوة', art: 'cup' },
  { key: 'bakery', name: 'مخابز', art: 'loaf' },
  { key: 'sweets', name: 'حلويات', art: 'cake' },
  { key: 'produce', name: 'خضار', art: 'apple' },
  { key: 'other', name: 'متاجر', art: 'shop' },
];
const STEP = 62 + 11;

export const Sections = memo(function Sections({ chosen, onChoose }: { chosen: Section | null; onChoose: (section: Section | null) => void }) {
  const { width } = useWindowDimensions();
  const strip = useRef<ScrollViewInstance>(null);
  const at = SECTIONS.findIndex((row) => row.key === chosen);
  useEffect(() => {
    strip.current?.scrollTo({ x: Math.max(0, at * STEP + 14 + 31 - width / 2), animated: true });
  }, [at, width]);
  return (
    <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} accessibilityRole="tablist">
      {SECTIONS.map((row) => (
        <Tile key={row.name} row={row} on={row.key === chosen} onPress={() => onChoose(row.key)} />
      ))}
    </ScrollView>
  );
});

function Tile({ row, on, onPress }: { row: Entry; on: boolean; onPress: () => void }) {
  const ui = useUi();
  const look = useLook();
  const still = useStill();
  const grown = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(grown, { toValue: on ? 1 : 0, duration: still ? 0 : 300, easing: EASE, useNativeDriver: true }).start();
  }, [grown, on, still]);
  const lift = {
    transform: [
      { scale: grown.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) },
      { translateY: grown.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
    ],
  };
  return (
    <Press onPress={onPress} role="tab" selected={on} label={row.name} style={styles.tile}>
      <View
        style={[
          styles.face,
          { backgroundColor: row.art ? ui.c.surface : ui.scheme === 'dark' ? ui.c.sunken : look.bar },
          on ? { boxShadow: `0 0 0 2.5px ${ui.c.accent}, 0 8px 18px rgba(240,90,40,0.26)` } : { boxShadow: look.lowShadow },
        ]}
      >
        {row.art ? (
          <Animated.View style={lift}>
            <Image source={ART[row.art]} style={styles.art} accessible={false} />
          </Animated.View>
        ) : (
          <View style={styles.all}>
            {[0, 1, 2, 3].map((n) => (
              <View key={n} style={[styles.cell, { backgroundColor: n === 0 ? '#F05A28' : 'rgba(255,255,255,0.92)' }]} />
            ))}
          </View>
        )}
      </View>
      <T
        as="small"
        numberOfLines={1}
        style={row.key === 'taxoeat' ? styles.latin : { fontFamily: on ? fonts.bold : fonts.semibold }}
      >
        {row.name}
      </T>
    </Press>
  );
}

const styles = StyleSheet.create({
  strip: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, gap: 11 },
  tile: { width: 62, alignItems: 'center', gap: 6 },
  face: { width: 58, height: 58, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  art: { width: 45, height: 45, resizeMode: 'contain' },
  all: { width: 33, height: 33, flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  cell: { width: 14, height: 14, borderRadius: 5 },
  latin: { fontFamily: fonts.brand, fontSize: 10, letterSpacing: -0.4 },
});
