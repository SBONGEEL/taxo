// **الشاشةُ الأولى: المتاجرُ القريبة وشريطُ الأقسام الثابت** — مطابقةٌ للوحة «إكس» المعتمدة (٢٥/١٢).
//
// الرأسُ والبحثُ والأقسامُ طبقةٌ واحدةٌ فوق القائمة: ينطوي الرأسُ مع التمرير (١١٦ نقطة) والأقسامُ تبقى. والحركةُ كلُّها على الخيط الأصليّ.
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, type ListRenderItem, RefreshControl, StyleSheet, TextInput, View, useWindowDimensions, type ViewInstance, type FlatListInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineIcon, Press, useBarClearance, useUi } from '@taxo/ui';

import { NetworkError, sayError } from '@taxo/delivery/api/client';
import type { StoreQuery } from '../api/endpoints';
import type { Dish, Section, Sort, StoreCard } from '../api/types';
import { useAdd } from '../cart/useAdd';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { SIZE, TYPE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Brand, Go, HeaderClip, HeaderGround, Round, ThemeButton } from '@taxo/delivery/kit/parts';
import { StillGround } from '@taxo/delivery/kit/StillGround';
import { useReached } from '@taxo/delivery/kit/Reach';
import { N, T } from '@taxo/delivery/kit/text';
import { useNav } from '../nav';
import { useCart } from '../state/cart';
import { useLive } from '@taxo/delivery/state/live';
import { useSession } from '../state/place';
import { Hero } from './Hero';
import { StoreRow, StoreRowSkeleton } from './StoreRow';
import { SECTIONS, Sections } from './Sections';
import { useFeatured, useStores } from './data';

/** ما يُعرض الترتيبُ والتصفيةُ فوقه — دونه القائمةُ تُقرأ بنظرة */
const MANY = 6;
const STRIP = 109;

export function Home({ active }: { active: boolean }) {
  const ui = useUi();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const clearance = useBarClearance();
  const { height } = useWindowDimensions();
  const nav = useNav();
  const cart = useCart();
  const { say } = useFeedback();
  const { place, user } = useSession();
  const { unread } = useLive();
  const add = useAdd();

  const [section, setSection] = useState<Section | null>(null);
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('nearest');
  const [openNow, setOpenNow] = useState(false);
  const [tick, setTick] = useState(0);
  // الكتابةُ تهدأ ثمّ يُسأل الخادم — وحرفٌ واحدٌ لا يُبحث به
  useEffect(() => {
    const wait = setTimeout(() => setQ(typed.trim().length >= 2 ? typed.trim() : ''), 350);
    return () => clearTimeout(wait);
  }, [typed]);

  const at = useMemo(() => (place ? { lat: place.lat, lng: place.lng } : null), [place]);
  const ask = useMemo<StoreQuery>(() => ({ section, q, sort, open_now: openNow }), [openNow, q, section, sort]);
  const list = useStores(at, ask);
  const featured = useFeatured(at, tick);

  // ------------------------------------------------ الطيّ

  const scroll = useRef(new Animated.Value(0)).current;
  const y = useRef(0);
  const live = useRef(true);
  const touch = useRef({ down: false, at: 0 });
  const rows = useRef<FlatListInstance>(null);
  live.current = active && nav.top === null && cart.asking === null && y.current < 4;
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], {
        useNativeDriver: true,
        listener: (event: { nativeEvent: { contentOffset: { y: number } } }) => {
          y.current = event.nativeEvent.contentOffset.y;
          live.current = y.current < 4;
        },
      }),
    [scroll],
  );
  const fold = scroll.interpolate({ inputRange: [0, SIZE.fold], outputRange: [0, -SIZE.fold], extrapolate: 'clamp' });
  const unfold = scroll.interpolate({ inputRange: [0, SIZE.fold], outputRange: [0, SIZE.fold], extrapolate: 'clamp' });
  const fade = scroll.interpolate({ inputRange: [0, 62], outputRange: [1, 0], extrapolate: 'clamp' });
  const header = insets.top + SIZE.top + SIZE.hero;
  const overlay = header + SIZE.bar / 2 + STRIP;

  const toStart = useCallback((folded: boolean) => {
    rows.current?.scrollToOffset({ offset: folded ? SIZE.fold : 0, animated: true });
  }, []);
  const choose = useCallback(
    (next: Section | null) => {
      setSection(next);
      setTyped('');
      setQ('');
      if (y.current > SIZE.fold) toStart(true);
    },
    [toStart],
  );
  const everything = useCallback(() => {
    setTyped('');
    setQ('');
    setSection(null);
    setOpenNow(false);
  }, []);

  // ------------------------------------------------ الفعل

  const open = useCallback((store: StoreCard) => nav.open({ name: 'store', store }), [nav.open]);
  const pick = useCallback(
    (dish: Dish, from: RefObject<ViewInstance | null>) => {
      add({ store: dish.store, item: dish.item, from });
    },
    [add],
  );
  const reached = useReached();
  const refresh = useCallback(async () => {
    setTick((n) => n + 1);
    await list.refresh();
  }, [list.refresh]);
  // عاد الإنترنت: تُجلب القائمةُ وحدَها بلا ضغط
  const wasOut = useRef(false);
  useEffect(() => {
    if (reached && wasOut.current) void refresh();
    wasOut.current = !reached;
  }, [reached, refresh]);
  // تحديثٌ لم يصل والقائمةُ معروضة: تبقى ويُقال
  useEffect(() => {
    if (list.error !== null && list.data !== null) say(sayError(list.error));
  }, [list.data, list.error, say]);

  const stores = list.data?.stores ?? [];
  const total = list.data?.total_count ?? 0;
  const name = SECTIONS.find((row) => row.key === section)?.name ?? '';
  const sorted = total > MANY || openNow || sort !== 'nearest';
  const currency = list.data?.currency ?? 'JOD';
  const row: ListRenderItem<StoreCard> = useCallback(({ item }) => <StoreRow store={item} currency={currency} onOpen={open} />, [currency, open]);

  return (
    <View
      style={styles.whole}
      onTouchStart={() => {
        touch.current = { down: true, at: Date.now() };
      }}
      onTouchEnd={() => {
        touch.current = { down: false, at: Date.now() };
      }}
      onTouchCancel={() => {
        touch.current = { down: false, at: Date.now() };
      }}
    >
      <Animated.FlatList
        ref={rows}
        data={stores}
        renderItem={row}
        keyExtractor={(store) => store.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={6}
        windowSize={7}
        onEndReachedThreshold={0.6}
        onEndReached={list.more}
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void refresh()} progressViewOffset={overlay} colors={['#F05A28']} progressBackgroundColor={ui.c.surface} />}
        contentContainerStyle={{ paddingTop: overlay, paddingBottom: clearance + (cart.count > 0 ? SIZE.bar + 22 : 10), minHeight: height + SIZE.fold }}
        ListHeaderComponent={
          <View style={styles.head}>
            <View style={styles.title}>
              <T as="section" accessibilityRole="header" style={section === 'taxoeat' ? TYPE.brand : null}>
                {section === null ? 'المتاجر القريبة' : name}
              </T>
              {list.data ? (
                <View style={[styles.count, { backgroundColor: ui.c.sunken }]}>
                  <N size={11}>{total}</N>
                </View>
              ) : null}
            </View>
            {sorted ? (
              <View style={styles.sort}>
                <SortPill label="الأقرب" on={sort === 'nearest'} onPress={() => setSort('nearest')} />
                <SortPill label="الأسرع" on={sort === 'fastest'} onPress={() => setSort('fastest')} />
                <View style={styles.grow} />
                <SortPill label="المفتوح الآن" on={openNow} onPress={() => setOpenNow((was) => !was)} live />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          list.loading ? (
            <View accessibilityLabel="جارٍ التحميل">
              <StoreRowSkeleton />
              <StoreRowSkeleton />
              <StoreRowSkeleton />
            </View>
          ) : list.error !== null ? (
            <Notice
              compact
              cut
              mark={list.error instanceof NetworkError ? 'wifi' : 'again'}
              title={list.error instanceof NetworkError ? 'لا يوجد إنترنت' : 'تعذّر عرض المتاجر'}
              body={sayError(list.error)}
              action={{ label: 'أعد المحاولة', onPress: refresh }}
            />
          ) : q || section !== null || openNow ? (
            <Notice
              compact
              art="basket"
              title={q ? 'لا نتيجة لهذا الاسم' : openNow ? 'لا متجر مفتوحاً الآن' : 'لا متجر هنا بعد'}
              action={{ label: 'اعرض كلّ المتاجر', onPress: everything }}
            />
          ) : (
            <Notice
              compact
              art="shop"
              title="لم نصل إلى حيّك بعد"
              body="لا متاجر قريبة من هذا العنوان الآن."
              action={{ label: 'غيّر العنوان', onPress: () => nav.open({ name: 'addresses', choose: true }) }}
            />
          )
        }
      />

      <Animated.View pointerEvents="box-none" style={[styles.overlay, { height: overlay, transform: [{ translateY: fold }] }]}>
        <StillGround top={header - SIZE.header} unfold={unfold} />
        <View pointerEvents="box-none" style={{ height: header }}>
          <HeaderGround />
          <HeaderClip>
          <Animated.View pointerEvents="box-none" style={{ marginTop: insets.top + SIZE.top, opacity: fade }}>
            <Hero
              dishes={featured.dishes}
              currency={featured.currency}
              placeLabel={place ? `إلى ${place.label}` : 'TAXO Market'}
              placeText={place?.address_text ?? ''}
              live={live}
              touch={touch}
              onPick={pick}
            />
          </Animated.View>
          </HeaderClip>
        </View>
        <BlackBar style={styles.search}>
          <LineIcon name="search" size={22} color={look.onBarSoft} />
          <TextInput
            value={typed}
            onChangeText={setTyped}
            onFocus={() => {
              if (y.current < SIZE.fold) toStart(true);
            }}
            onSubmitEditing={() => setQ(typed.trim().length >= 2 ? typed.trim() : '')}
            placeholder="ماذا تطلب اليوم؟"
            placeholderTextColor={look.onBar}
            cursorColor="#F05A28"
            selectionColor="#F05A28"
            returnKeyType="search"
            accessibilityLabel="ابحث عن متجر أو صنف"
            maxLength={60}
            maxFontSizeMultiplier={1.15}
            style={[TYPE.search, styles.input, { color: look.onBar }]}
          />
          {typed ? (
            <Press label="امسح البحث" onPress={() => setTyped('')} style={styles.wipe}>
              <LineIcon name="close" size={20} color={look.onBar} />
            </Press>
          ) : (
            <Press label="ابحث" onPress={() => setQ(typed.trim())}>
              <Go />
            </Press>
          )}
        </BlackBar>
        <View style={styles.strip}>
          <Sections chosen={section} onChoose={choose} />
        </View>
      </Animated.View>

      {/* السطرُ الأوّل لا يتحرّك — ما تحته يمرّ من ورائه */}
      <Animated.View
        pointerEvents="box-none"
        style={[styles.overlay, { height: header, transform: [{ translateY: fold }] }]}
      >
        <Animated.View pointerEvents="box-none" style={[styles.top, { marginTop: insets.top, transform: [{ translateY: unfold }] }]}>
          <Brand />
          <View style={styles.grow} pointerEvents="none" />
          <ThemeButton />
          <Round icon="bell" label={unread > 0 ? `الإشعارات، ${unread} جديدة` : 'الإشعارات'} dot={unread > 0} onPress={() => nav.open({ name: 'notes' })} />
          <Press
            label="حسابي"
            onPress={() => nav.setTab('account')}
            style={[styles.me, { backgroundColor: ui.c.headerInk }]}
          >
            <T as="sub" color="#FF7A45">
              {(user?.name ?? '').trim().charAt(0) || 'أ'}
            </T>
          </Press>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function SortPill({ label, on, onPress, live }: { label: string; on: boolean; onPress: () => void; live?: boolean }) {
  const ui = useUi();
  const look = useLook();
  const dark = ui.scheme === 'dark';
  const color = on ? (dark ? ui.c.onAccent : look.onBar) : ui.c.text;
  return (
    <Press
      role="tab"
      selected={on}
      label={label}
      onPress={onPress}
      style={[styles.pill, on ? { backgroundColor: dark ? ui.c.accent : look.bar } : { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}
    >
      {live ? <View style={[styles.spot, { backgroundColor: on ? color : look.onLine }]} /> : null}
      <T as={on ? 'chipOn' : 'chip'} color={color}>
        {label}
      </T>
    </Press>
  );
}

const styles = StyleSheet.create({
  whole: { flex: 1 },
  grow: { flex: 1 },
  overlay: { position: 'absolute', start: 0, end: 0, top: 0 },
  top: { height: SIZE.top, paddingTop: 8, paddingHorizontal: SIZE.page, flexDirection: 'row', alignItems: 'center', gap: 8 },
  me: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 14px rgba(20,22,26,0.3)' },
  search: { paddingStart: 20, paddingEnd: 6 },
  input: { flex: 1, height: SIZE.bar, padding: 0, textAlign: 'right' },
  wipe: { width: SIZE.go, height: SIZE.go, alignItems: 'center', justifyContent: 'center' },
  strip: { height: STRIP },
  head: { paddingHorizontal: SIZE.page },
  title: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 2, marginTop: 2 },
  count: { minWidth: 26, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center' },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  pill: { height: 44, borderRadius: 22, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 7 },
  spot: { width: 8, height: 8, borderRadius: 4 },
});
