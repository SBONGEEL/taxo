// **صفحةُ المتجر** — مطابقةٌ للوحة: رأسٌ ينطوي، وأقسامُ القائمة في الشريط الأسود، وصنفان في كلِّ صفّ يُضافان بضغطة.
import { type RefObject, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, type ListRenderItem, PixelRatio, Pressable, ScrollView, StyleSheet, View, type ViewInstance, type ScrollViewInstance, type FlatListInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineIcon, Press, Skeleton, useUi } from '@taxo/ui';

import { ApiError, NetworkError, sayError } from '@taxo/delivery/api/client';
import { openAlert, store as fetchStore } from '../api/endpoints';
import type { Currency, MenuItem, StoreCard, StorePage } from '../api/types';
import { useAdd } from '../cart/useAdd';
import { StoreRow, StoreRowSkeleton } from '../home/StoreRow';
import { useStores } from '../home/data';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { range } from '@taxo/delivery/kit/format';
import { artOf } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { AddButton, BlackBar, Fee, HeaderClip, HeaderGround, PageHeader, Round, ThemeButton } from '@taxo/delivery/kit/parts';
import { StillGround } from '@taxo/delivery/kit/StillGround';
import { Cash, T } from '@taxo/delivery/kit/text';
import { HeroX, ItemX } from '@taxo/delivery/kit/X';
import { useNav } from '../nav';
import { useAskPush } from '@taxo/delivery/push/AskPush';
import { usePolling, useReturned } from '@taxo/delivery/state/polling';
import { type HeldStore, needsChoice, useCart } from '../state/cart';
import { useSession } from '../state/place';

type Seed = Pick<StoreCard, 'id'> & Partial<StoreCard>;
type Line = { key: string; title: string; group: number } | { key: string; pair: MenuItem[]; group: number };

const SCALE = Math.min(1.25, Math.max(1, PixelRatio.getFontScale()));
const NAME = Math.ceil(41 * SCALE);
const TITLE = 52;
const PAIR = 10 + 118 + 4 + NAME + 4 + 44 + 12 + 12;

export function StoreView({ seed }: { seed: Seed }) {
  const { place } = useSession();
  const [page, setPage] = useState<StorePage | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const lat = place?.lat;
  const lng = place?.lng;
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    let live = true;
    setError(null);
    fetchStore(seed.id, seed.branch_id ?? null, { lat, lng }).then(
      (fresh) => {
        if (live) setPage(fresh);
      },
      (failed: unknown) => {
        if (live) setError(failed);
      },
    );
    return () => {
      live = false;
    };
  }, [lat, lng, seed.branch_id, seed.id, tick]);
  const card = page ?? seed;
  const again = () => setTick((n) => n + 1);
  useReturned(again);
  // والمغلقُ يُسأل عنه وهو أمامه: يفتح المتجرُ فتُفتح القائمة
  usePolling(async () => again(), page?.is_open_now === false ? 30_000 : null);
  if (card.is_open_now === false) return <Closed store={card} page={page} />;
  return <Open card={card} page={page} error={error} retry={again} />;
}

function Open({ card, page, error, retry }: { card: Seed; page: StorePage | null; error: unknown; retry: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const nav = useNav();
  const cart = useCart();
  const add = useAdd();
  const currency = page?.currency ?? 'JOD';
  const menu = page?.menu ?? [];

  const { lines, starts } = useMemo(() => layout(page), [page]);
  const list = useRef<FlatListInstance>(null);
  const [group, setGroup] = useState(0);
  const locked = useRef(0);
  const sizes = useRef({ content: 0, view: 0 });
  const scroll = useRef(new Animated.Value(0)).current;
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], {
        useNativeDriver: true,
        listener: (event: { nativeEvent: { contentOffset: { y: number } } }) => {
          if (Date.now() < locked.current) return;
          const y = event.nativeEvent.contentOffset.y;
          const end = y + sizes.current.view > sizes.current.content - 6;
          let at = 0;
          starts.forEach((start, i) => {
            if (start - y < SIZE.fold + 60) at = i;
          });
          setGroup(end && y > SIZE.fold ? starts.length - 1 : at);
        },
      }),
    [scroll, starts],
  );
  const fold = scroll.interpolate({ inputRange: [0, SIZE.fold], outputRange: [0, -SIZE.fold], extrapolate: 'clamp' });
  const unfold = scroll.interpolate({ inputRange: [0, SIZE.fold], outputRange: [0, SIZE.fold], extrapolate: 'clamp' });
  const fade = scroll.interpolate({ inputRange: [0, 62], outputRange: [1, 0], extrapolate: 'clamp' });
  const header = insets.top + SIZE.top + SIZE.hero;
  const overlay = header + SIZE.bar / 2;
  const jump = useCallback(
    (to: number) => {
      // الشريطُ يقف على ما ضُغط حتى يصل التمرير
      locked.current = Date.now() + 700;
      setGroup(to);
      list.current?.scrollToOffset({ offset: to === 0 ? 0 : (starts[to] ?? 0) + SIZE.fold, animated: true });
    },
    [starts],
  );

  const held = useMemo<HeldStore | null>(
    () => (page ? { id: page.id, branch_id: page.branch_id, name: page.name, category: page.category, cover_url: page.cover_url } : null),
    [page],
  );
  const open = useCallback((item: MenuItem) => (held ? nav.open({ name: 'item', store: held, item }) : undefined), [held, nav.open]);
  const put = useCallback((item: MenuItem, from: RefObject<ViewInstance | null>) => (held ? add({ store: held, item, from }) : false), [add, held]);
  const { qtyOf } = cart;
  const row: ListRenderItem<Line> = useCallback(
    ({ item: line }) =>
      'title' in line ? (
        <View style={styles.title}>
          <T as="group" accessibilityRole="header" numberOfLines={1}>
            {line.title}
          </T>
        </View>
      ) : (
        <View style={styles.pair}>
          {line.pair.map((item) => (
            <ItemCard key={item.id} item={item} currency={currency} category={card.category ?? 'other'} qty={qtyOf(item.id)} onOpen={open} onAdd={put} />
          ))}
          {line.pair.length === 1 ? <View style={styles.blank} /> : null}
        </View>
      ),
    [card.category, currency, open, put, qtyOf],
  );
  const name = card.name ?? '';
  const long = name.length > 22;
  return (
    <View style={styles.grow}>
      <Animated.FlatList
        ref={list}
        data={lines}
        renderItem={row}
        keyExtractor={(line) => line.key}
        getItemLayout={(_rows, index) => ({ index, length: heightOf(lines[index]), offset: offsetOf(lines, index) + overlay + 10 })}
        onScroll={onScroll}
        onContentSizeChange={(_w, h) => {
          sizes.current.content = h;
        }}
        onLayout={(event) => {
          sizes.current.view = event.nativeEvent.layout.height;
        }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        windowSize={7}
        contentContainerStyle={{ paddingTop: overlay + 10, paddingBottom: Math.max(insets.bottom, 12) + (cart.count > 0 ? SIZE.bar + 30 : 24) }}
        ListEmptyComponent={
          error !== null ? (
            <Notice
              compact
              cut
              mark={error instanceof NetworkError ? 'wifi' : 'shop'}
              title={error instanceof NetworkError ? 'لا يوجد إنترنت' : 'تعذّر فتح المتجر'}
              body={sayError(error)}
              action={error instanceof ApiError && error.status < 500 ? { label: 'متاجر أخرى', onPress: nav.back } : { label: 'أعد المحاولة', onPress: retry }}
            />
          ) : page === null ? (
            <View accessibilityLabel="جارٍ التحميل" style={styles.bones}>
              {[0, 1].map((n) => (
                <View key={n} style={styles.pair}>
                  <Skeleton height={PAIR - 12} round={28} style={styles.grow} />
                  <Skeleton height={PAIR - 12} round={28} style={styles.grow} />
                </View>
              ))}
            </View>
          ) : (
            <Notice compact art={artOf(page.category)} title="القائمة فارغة الآن" body="لم يضع المتجر أصنافاً متاحة في هذا الوقت." action={{ label: 'متاجر أخرى', onPress: nav.back }} />
          )
        }
      />

      <Animated.View pointerEvents="box-none" style={[styles.overlay, { height: overlay, transform: [{ translateY: fold }] }]}>
        <StillGround top={header - SIZE.header} unfold={unfold} />
        <View pointerEvents="none" style={{ height: header }}>
          <HeaderGround />
          <HeaderClip>
          <Animated.View style={[styles.hero, { marginTop: insets.top + SIZE.top, opacity: fade }]}>
            <View style={styles.text}>
              <T as={long ? 'heroLong' : 'hero'} color={ui.c.onHeader} numberOfLines={2}>
                {name}
              </T>
              {card.eta_min != null && card.eta_max != null ? (
                <View style={[styles.chip, { backgroundColor: ui.c.headerInk }]}>
                  <View style={styles.spot} />
                  <T as="time" color="#FFFFFF">
                    {`يصلك خلال ${range(card.eta_min, card.eta_max)} د`}
                  </T>
                </View>
              ) : null}
              {card.delivery_fee !== undefined ? (
                <View style={[styles.chip, styles.fee, { backgroundColor: ui.c.headerChip }]}>
                  <Fee value={card.delivery_fee} currency={currency} color={ui.c.onHeader} />
                </View>
              ) : null}
            </View>
            <HeroX uri={card.cover_url ?? card.logo_url ?? null} art={artOf(card.category ?? 'other')} />
          </Animated.View>
          </HeaderClip>
        </View>
        <BlackBar style={styles.tabs}>
          <Tabs names={menu.map((entry) => entry.name)} at={group} onChoose={jump} />
        </BlackBar>
      </Animated.View>
      <Animated.View pointerEvents="box-none" style={[styles.overlay, { height: header, transform: [{ translateY: fold }] }]}>
        <Animated.View pointerEvents="box-none" style={[styles.top, { marginTop: insets.top, transform: [{ translateY: unfold }] }]}>
          <Round icon="back" label="رجوع" onPress={nav.back} />
          <Animated.View style={[styles.grow, { opacity: Animated.subtract(1, fade) }]} pointerEvents="none">
            <T as="sub" color={ui.c.onHeader} numberOfLines={1}>
              {name}
            </T>
          </Animated.View>
          <ThemeButton />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function heightOf(line: Line | undefined): number {
  return line === undefined ? 0 : 'title' in line ? TITLE : PAIR;
}

const offsets = new WeakMap<Line[], number[]>();
function offsetOf(lines: Line[], index: number): number {
  let held = offsets.get(lines);
  if (held === undefined) {
    let at = 0;
    held = lines.map((line) => {
      const mine = at;
      at += heightOf(line);
      return mine;
    });
    offsets.set(lines, held);
  }
  return held[index] ?? 0;
}

function layout(page: StorePage | null): { lines: Line[]; starts: number[] } {
  const lines: Line[] = [];
  const starts: number[] = [];
  let at = 0;
  (page?.menu ?? []).forEach((category, group) => {
    starts.push(at);
    lines.push({ key: category.id, title: category.name, group });
    at += TITLE;
    for (let i = 0; i < category.items.length; i += 2) {
      lines.push({ key: `${category.id}-${i}`, pair: category.items.slice(i, i + 2), group });
      at += PAIR;
    }
  });
  return { lines, starts };
}

function Tabs({ names, at, onChoose }: { names: string[]; at: number; onChoose: (at: number) => void }) {
  const ui = useUi();
  const look = useLook();
  const strip = useRef<ScrollViewInstance>(null);
  const spots = useRef<{ x: number; w: number }[]>([]);
  const width = useRef(0);
  useEffect(() => {
    const spot = spots.current[at];
    if (spot) strip.current?.scrollTo({ x: Math.max(0, spot.x + spot.w / 2 - width.current / 2), animated: true });
  }, [at]);
  return (
    <ScrollView
      ref={strip}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(event) => {
        width.current = event.nativeEvent.layout.width;
      }}
      contentContainerStyle={styles.tabRow}
      accessibilityRole="tablist"
    >
      {names.map((name, i) => (
        <View
          key={`${name}-${i}`}
          style={styles.tabOuter}
          onLayout={(event) => {
            spots.current[i] = { x: event.nativeEvent.layout.x, w: event.nativeEvent.layout.width };
          }}
        >
          <Press role="tab" selected={i === at} label={name} onPress={() => onChoose(i)} style={[styles.tab, i === at ? styles.tabOn : null]}>
            <T as={i === at ? 'tabOn' : 'tab'} color={i === at ? ui.c.onAccent : look.onBarSoft} numberOfLines={1}>
              {name}
            </T>
          </Press>
        </View>
      ))}
    </ScrollView>
  );
}

interface CardProps {
  item: MenuItem;
  currency: Currency;
  category: string;
  qty: number;
  onOpen: (item: MenuItem) => void;
  onAdd: (item: MenuItem, from: RefObject<ViewInstance | null>) => boolean;
}

const ItemCard = memo(function ItemCard({ item, currency, category, qty, onOpen, onAdd }: CardProps) {
  const ui = useUi();
  const look = useLook();
  const art = useRef<ViewInstance>(null);
  const out = !item.is_available;
  const choose = needsChoice(item);
  return (
    <View style={[styles.item, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <Pressable
        onPress={() => onOpen(item)}
        disabled={out}
        accessibilityRole="button"
        accessibilityLabel={out ? `${item.name}، نفد اليوم` : item.name}
        style={styles.itemTop}
      >
        <View ref={art} collapsable={false}>
          <ItemX uri={item.image_url} art={item.image_url ? artOf(category) : 'bag'} dim={out} />
        </View>
        <T as="item" numberOfLines={2} style={{ height: NAME }}>
          {item.name}
        </T>
      </Pressable>
      <View style={styles.itemEnd}>
        <View style={styles.price}>
          {choose ? (
            <T as="small" color={ui.c.accentText}>
              من
            </T>
          ) : null}
          <Cash value={item.base_price} currency={currency} size={14} color={ui.c.accentText} />
        </View>
        {out ? (
          <T as="time" color={ui.c.muted}>
            نفد اليوم
          </T>
        ) : (
          <AddButton name={item.name} qty={qty} onPress={() => onAdd(item, art)} />
        )}
      </View>
    </View>
  );
});

/** متجرٌ مغلقٌ الآن: متى يفتح، وما المفتوحُ قربه */
function Closed({ store, page }: { store: Seed; page: StorePage | null }) {
  const ui = useUi();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { place } = useSession();
  const at = useMemo(() => (place ? { lat: place.lat, lng: place.lng } : null), [place]);
  const ask = useMemo(() => ({ section: null, q: '', sort: 'nearest' as const, open_now: true }), []);
  const near = useStores(at, ask);
  const others = (near.data?.stores ?? []).filter((row) => row.id !== store.id).slice(0, 6);
  return (
    <View style={styles.grow}>
      <PageHeader onBack={nav.back} tall>
        <View style={styles.hero}>
          <View style={styles.text}>
            <T as={(store.name ?? '').length > 22 ? 'heroLong' : 'hero'} color={ui.c.onHeader} numberOfLines={2}>
              {store.name ?? ''}
            </T>
            <View style={[styles.chip, { backgroundColor: ui.c.headerInk }]}>
              <T as="time" color="#FFFFFF">
                مغلق الآن
              </T>
            </View>
            {store.opens_at ? (
              <T as="chip" color={ui.c.onHeader}>
                {`يفتح ${store.opens_at}`}
              </T>
            ) : null}
          </View>
          <HeroX uri={store.cover_url ?? store.logo_url ?? null} art={artOf(store.category ?? 'other')} gray />
        </View>
      </PageHeader>
      {page ? <TellMe page={page} /> : null}
      <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: Math.max(insets.bottom, 12) + 24 }} showsVerticalScrollIndicator={false}>
        {near.loading || others.length > 0 ? (
          <T as="section" accessibilityRole="header" style={styles.near}>
            مفتوح الآن قربك
          </T>
        ) : null}
        {near.loading ? <StoreRowSkeleton /> : null}
        {others.map((row) => (
          <StoreRow key={row.id} store={row} currency={near.data?.currency ?? 'JOD'} onOpen={(next) => nav.open({ name: 'store', store: next })} />
        ))}
        {!near.loading && others.length === 0 ? <Notice compact art="shop" title="لا متجر مفتوحاً قربك الآن" action={{ label: 'رجوع', onPress: nav.back }} /> : null}
      </ScrollView>
    </View>
  );
}

/** «نبّهني حين يفتح» — إشعارٌ واحد، ويُلغى من الزرّ نفسِه */
function TellMe({ page }: { page: StorePage }) {
  const ui = useUi();
  const look = useLook();
  const { say } = useFeedback();
  const askPush = useAskPush();
  const [on, setOn] = useState(page.open_alert_on);
  const flip = async () => {
    try {
      const now = (await openAlert(page.id, page.branch_id, !on)).on;
      setOn(now);
      // الإذنُ يُطلب هنا: طلب بنفسه أن يُنبَّه
      if (now) await askPush();
      say(now ? `ننبّهك حين يفتح ${page.name}` : 'أُلغي التنبيه');
    } catch (error) {
      say(sayError(error));
    }
  };
  return (
    <BlackBar style={styles.tell}>
      <T as="store" color={look.onBar} numberOfLines={1} style={styles.grow}>
        {on ? 'ننبّهك حين يفتح' : 'نبّهني حين يفتح'}
      </T>
      <Press label={on ? 'ألغِ التنبيه' : 'نبّهني حين يفتح'} onPress={flip} style={[styles.bell, { backgroundColor: on ? look.barSoft : ui.c.accent }]}>
        <LineIcon name={on ? 'check' : 'bell'} size={18} color={on ? look.onBar : ui.c.onAccent} />
        <T as="chipOn" color={on ? look.onBar : ui.c.onAccent}>
          {on ? 'إلغاء' : 'نبّهني'}
        </T>
      </Press>
    </BlackBar>
  );
}

const styles = StyleSheet.create({
  tell: { paddingStart: 24, paddingEnd: 7 },
  bell: { height: 46, borderRadius: 23, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 7 },
  grow: { flex: 1 },
  overlay: { position: 'absolute', start: 0, end: 0, top: 0 },
  top: { height: SIZE.top, paddingTop: 8, paddingHorizontal: SIZE.page, flexDirection: 'row', alignItems: 'center', gap: 8 },
  hero: { height: SIZE.hero, marginHorizontal: 16 },
  text: { position: 'absolute', start: 0, top: 6, width: '58%', alignItems: 'flex-start', gap: 6, zIndex: 3 },
  chip: { height: 27, borderRadius: 14, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7 },
  fee: { height: 32, borderRadius: 16, paddingHorizontal: 13 },
  spot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#FF7A45' },
  tabs: { paddingHorizontal: 6, overflow: 'hidden' },
  tabRow: { flexGrow: 1, gap: 2, alignItems: 'center' },
  tabOuter: { flexGrow: 1 },
  tab: { height: 48, borderRadius: 24, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: '#F05A28' },
  title: { height: TITLE, paddingHorizontal: 16, paddingBottom: 10, justifyContent: 'flex-end' },
  bones: { paddingTop: 14 },
  pair: { height: PAIR, paddingHorizontal: SIZE.page, paddingBottom: 12, flexDirection: 'row', gap: 12 },
  item: { flex: 1, minWidth: 0, borderRadius: 28, paddingTop: 10, paddingHorizontal: 14, paddingBottom: 12, overflow: 'hidden', gap: 4 },
  // حاشيةُ البطاقة نفسُها — وإلا اتّسع الصنفُ الوحيدُ في صفّه عن غيره
  blank: { flex: 1, minWidth: 0, paddingHorizontal: 14 },
  itemTop: { gap: 4 },
  itemEnd: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  price: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  near: { marginHorizontal: 16 },
});
