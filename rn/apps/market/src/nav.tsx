// **التنقّل** — تبويبٌ في الأسفل وفوقه صفحاتٌ تنزلق من جهة النهاية كما في اللوحة. وزرُّ رجوع الهاتف يغلق آخرَ ما فُتح.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Keyboard, StyleSheet, View, useWindowDimensions } from 'react-native';
import { PageGround } from '@taxo/ui';

import type { Address, MenuItem, Order, StoreCard } from './api/types';
import type { HeldStore } from './state/cart';
import { EASE, useStill } from './kit/motion';

export type Tab = 'orders' | 'wallet' | 'home' | 'offers' | 'account';

export type Page =
  | { name: 'store'; store: Pick<StoreCard, 'id'> & Partial<StoreCard> }
  | { name: 'item'; store: HeldStore; item: MenuItem }
  | { name: 'cart' }
  | { name: 'pay' }
  | { name: 'order'; id: string; fresh?: boolean }
  | { name: 'report'; order: Order }
  | { name: 'notes' }
  | { name: 'topup' }
  | { name: 'addresses'; choose?: boolean }
  | { name: 'address'; first?: boolean; done?: (place: Address) => void };

interface Entry {
  id: number;
  page: Page;
  leaving: boolean;
}

interface Nav {
  tab: Tab;
  setTab: (tab: Tab) => void;
  /** ما فوق كلِّ شيءٍ الآن — وفارغٌ حين التبويبُ ظاهر */
  top: Page | null;
  open: (page: Page) => void;
  back: () => void;
  /** يغلق كلَّ ما فُتح ويفتح هذه — بعد إرسال الطلب لا يُرجَع إلى السلّة */
  reset: (tab: Tab, page?: Page) => void;
}

const Context = createContext<Nav | null>(null);

export function useNav(): Nav {
  const held = useContext(Context);
  if (held === null) throw new Error('useNav خارج Navigator');
  return held;
}

interface Props {
  tabs: (tab: Tab) => ReactNode;
  page: (page: Page) => ReactNode;
  /** ما يعلو الصفحات كلَّها: السلّةُ والرسالة */
  over: ReactNode;
}

export function Navigator({ tabs, page, over }: Props) {
  const [tab, chooseTab] = useState<Tab>('home');
  const [stack, setStack] = useState<Entry[]>([]);
  const next = useRef(1);
  const openedAt = useRef(0);

  const open = useCallback((page: Page) => {
    Keyboard.dismiss();
    setStack((was) => {
      const last = was.findLast((entry) => !entry.leaving);
      // ضغطتان سريعتان على البطاقة تفتحان صفحةً واحدة
      if (last && last.page.name === page.name && last.id === next.current - 1 && Date.now() - openedAt.current < 450) return was;
      openedAt.current = Date.now();
      return [...was, { id: next.current++, page, leaving: false }];
    });
  }, []);
  const back = useCallback(() => {
    Keyboard.dismiss();
    setStack((was) => {
      const at = was.findLastIndex((entry) => !entry.leaving);
      return at < 0 ? was : was.map((entry, i) => (i === at ? { ...entry, leaving: true } : entry));
    });
  }, []);
  const gone = useCallback((id: number) => setStack((was) => was.filter((entry) => entry.id !== id)), []);
  const setTab = useCallback((to: Tab) => {
    Keyboard.dismiss();
    chooseTab(to);
  }, []);
  const reset = useCallback((to: Tab, page?: Page) => {
    Keyboard.dismiss();
    chooseTab(to);
    setStack(page ? [{ id: next.current++, page, leaving: false }] : []);
  }, []);

  const live = stack.filter((entry) => !entry.leaving);
  const top = live.at(-1)?.page ?? null;
  useEffect(() => {
    const held = BackHandler.addEventListener('hardwareBackPress', () => {
      if (top !== null) back();
      else if (tab !== 'home') chooseTab('home');
      else return false;
      return true;
    });
    return () => held.remove();
  }, [back, tab, top]);

  const value = useMemo<Nav>(() => ({ tab, setTab, top, open, back, reset }), [back, open, reset, setTab, tab, top]);
  return (
    <Context.Provider value={value}>
      <Layer under={top !== null}>{tabs(tab)}</Layer>
      {stack.map((entry) => (
        <Slide key={entry.id} leaving={entry.leaving} onGone={() => gone(entry.id)}>
          <Layer under={entry.id !== live.at(-1)?.id}>{page(entry.page)}</Layer>
        </Slide>
      ))}
      {over}
    </Context.Provider>
  );
}

/** ما تحت الصفحة المفتوحة لا يقرؤه قارئُ الشاشة — وإلا سمع الكفيفُ الرئيسيّةَ وهو في صفحة المتجر */
function Layer({ under, children }: { under: boolean; children: ReactNode }) {
  return (
    <View style={StyleSheet.absoluteFill} accessibilityElementsHidden={under} importantForAccessibility={under ? 'no-hide-descendants' : 'auto'}>
      {children}
    </View>
  );
}

function Slide({ leaving, onGone, children }: { leaving: boolean; onGone: () => void; children: ReactNode }) {
  const { width } = useWindowDimensions();
  const still = useStill();
  const at = useRef(new Animated.Value(0)).current;
  const done = useRef(onGone);
  done.current = onGone;
  useEffect(() => {
    const move = Animated.timing(at, { toValue: leaving ? 0 : 1, duration: still ? 0 : leaving ? 260 : 380, easing: EASE, useNativeDriver: true });
    move.start(({ finished }) => {
      if (finished && leaving) done.current();
    });
    return () => move.stop();
  }, [at, leaving, still]);
  return (
    <Animated.View
      pointerEvents={leaving ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, { transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [-width * 1.02, 0] }) }] }]}
    >
      <PageGround style={StyleSheet.absoluteFill}>{children}</PageGround>
    </Animated.View>
  );
}
