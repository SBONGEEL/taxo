// **المتجرُ الذي أعمل عليه** — حالُه عند الإدارة، وفروعُه، وقائمتُه. يُقرأ من الخادم ولا يُخمَّن: «مفتوحٌ الآن» يقولها هو.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { sayError } from '@taxo/delivery/api/client';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { recallText, rememberText } from '@taxo/delivery/state/held';
import { usePolling } from '@taxo/delivery/state/polling';
import { useAccount } from '@taxo/delivery/state/session';

import { devices as fetchDevices, menu as fetchMenu, stores as fetchStores } from '../api/endpoints';
import type { Branch, LiveOrder, Menu, MenuItem, Store, StoreDevice } from '../api/types';
import { setZone } from '../money/dates';

interface Stores {
  /** `null` = لم تُقرأ بعد */
  stores: Store[] | null;
  error: unknown;
  refresh: () => Promise<void>;
  learn: (store: Store) => void;
  choose: (id: string) => void;
  store: Store | null;
  /** أجهزةُ الكاشير في هذا المتجر — وبلا جهازٍ لا زرَّ طباعة */
  devices: StoreDevice[];
}

interface Menus {
  menu: Menu | null;
  menuError: unknown;
  loadMenu: () => Promise<void>;
  setMenu: (change: (menu: Menu) => Menu) => void;
  learnItem: (item: MenuItem) => void;
  /** صورةُ أوّل صنفٍ مصوَّرٍ في الطلب */
  pictureOf: (order: LiveOrder) => string | null;
}

const StoresContext = createContext<Stores | null>(null);
const MenuContext = createContext<Menus | null>(null);
const CHOSEN = 'store';

export function StoreProvider({ children }: { children: ReactNode }) {
  const { phase } = useAccount();
  const [stores, setStores] = useState<Store[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [chosen, setChosen] = useState(() => recallText(CHOSEN));
  const store = stores?.find((row) => row.id === chosen) ?? stores?.[0] ?? null;
  // قبل أن تُرسم أيُّ شاشةٍ تحته: «اليوم» فيها كلِّها يومُ بلد المتجر
  setZone(store?.timezone);

  const [held, setDevices] = useState<{ store: string; rows: StoreDevice[] } | null>(null);
  const open = store?.status === 'active' ? store.id : null;
  const refresh = useCallback(async () => {
    try {
      setStores(await fetchStores());
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, []);
  const readDevices = useCallback(async () => {
    if (open !== null) setDevices({ store: open, rows: await fetchDevices(open) });
  }, [open]);
  usePolling(readDevices, open === null ? null : 60_000);
  const learn = useCallback((fresh: Store) => setStores((was) => ((was ?? []).some((row) => row.id === fresh.id) ? (was ?? []).map((row) => (row.id === fresh.id ? fresh : row)) : [...(was ?? []), fresh])), []);
  const choose = useCallback((id: string) => {
    rememberText(CHOSEN, id);
    setChosen(id);
  }, []);
  useEffect(() => {
    if (phase !== 'in') setStores(null);
  }, [phase]);
  // من ينتظر المراجعةَ يعرف قرارَها وشاشتُه مفتوحة
  usePolling(refresh, phase !== 'in' ? null : store?.status === 'active' ? 60_000 : 20_000);

  const devices = useMemo(() => (held !== null && held.store === open ? held.rows : []), [held, open]);
  const value = useMemo(() => ({ stores, error, refresh, learn, choose, store, devices }), [choose, devices, error, learn, refresh, store, stores]);
  return (
    <StoresContext.Provider value={value}>
      <MenuProvider store={store?.id ?? null}>{children}</MenuProvider>
    </StoresContext.Provider>
  );
}

function MenuProvider({ store, children }: { store: string | null; children: ReactNode }) {
  const [held, setHeld] = useState<{ store: string; menu: Menu } | null>(null);
  const [menuError, setError] = useState<unknown>(null);
  const menu = held !== null && held.store === store ? held.menu : null;
  const now = useRef(store);
  now.current = store;
  const loadMenu = useCallback(async () => {
    if (store === null) return;
    try {
      const fresh = await fetchMenu(store);
      if (now.current !== store) return;
      setHeld({ store, menu: fresh });
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, [store]);
  useEffect(() => void loadMenu(), [loadMenu]);
  const setMenu = useCallback((change: (menu: Menu) => Menu) => setHeld((was) => was && { ...was, menu: change(was.menu) }), []);
  const learnItem = useCallback(
    (item: MenuItem) =>
      setMenu((was) => ({ ...was, items: was.items.some((row) => row.id === item.id) ? was.items.map((row) => (row.id === item.id ? item : row)) : [...was.items, item] })),
    [setMenu],
  );
  const pictureOf = useCallback(
    (order: LiveOrder) => {
      for (const line of order.items) {
        const picture = menu?.items.find((item) => item.id === line.item_id)?.image_url;
        if (picture) return picture;
      }
      return null;
    },
    [menu],
  );
  const value = useMemo(() => ({ menu, menuError, loadMenu, setMenu, learnItem, pictureOf }), [learnItem, loadMenu, menu, menuError, pictureOf, setMenu]);
  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>;
}

export function useStores(): Stores {
  const held = useContext(StoresContext);
  if (held === null) throw new Error('useStores خارج StoreProvider');
  return held;
}

export function useMenu(): Menus {
  const held = useContext(MenuContext);
  if (held === null) throw new Error('useMenu خارج StoreProvider');
  return held;
}

/** المتجرُ المفتوحُ بابُه — تُنادى داخل الغلاف وحدَه، وهناك له متجرٌ وفرعٌ دائماً */
export function useStore(): { store: Store; branch: Branch; learn: (store: Store) => void; learnBranch: (branch: Branch) => void } {
  const { store, learn } = useStores();
  if (store === null || store.branches[0] === undefined) throw new Error('useStore بلا متجر');
  const learnBranch = useCallback((fresh: Branch) => learn({ ...store, branches: store.branches.map((row) => (row.id === fresh.id ? fresh : row)) }), [learn, store]);
  return { store, branch: store.branches[0], learn, learnBranch };
}

/** فعلٌ على الخادم: ينجح فيُقال ما تمّ، أو يفشل فيُقال لماذا. و`false` = لم يتمّ */
export function useTry(): (run: () => Promise<unknown>, done?: string) => Promise<boolean> {
  const { say } = useFeedback();
  return useCallback(
    async (run, done) => {
      try {
        await run();
        if (done) say(done);
        return true;
      } catch (error) {
        say(sayError(error));
        return false;
      }
    },
    [say],
  );
}
