// **إلى أين يُوصَل** — عنوانُ الزبون المختار، ومعه حسابُه من المشترك: `useSession` يجمعهما للشاشات.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { recall, remember } from '@taxo/delivery/state/held';
import { type AccountState, onLeave, useAccount } from '@taxo/delivery/state/session';

import { addresses as fetchAddresses } from '../api/endpoints';
import type { Address } from '../api/types';

const PLACE = 'place';

interface PlaceState {
  /** عنوانُ التوصيل المختار — فارغٌ حتى يضع أوّلَ عنوان */
  place: Address | null;
  /** هل عُرفت عناوينُه؟ فلا يُطلب عنوانٌ ممّن له عنوان */
  placed: 'asking' | 'known' | 'failed';
  setPlace: (place: Address | null) => void;
  findPlace: () => Promise<void>;
}

const Context = createContext<PlaceState | null>(null);

export function PlaceProvider({ children }: { children: ReactNode }) {
  const { phase } = useAccount();
  const [place, hold] = useState<Address | null>(() => recall<Address>(PLACE));
  const [placed, setPlaced] = useState<PlaceState['placed']>(place ? 'known' : 'asking');

  const setPlace = useCallback((next: Address | null) => {
    remember(PLACE, next);
    hold(next);
    setPlaced('known');
  }, []);

  const findPlace = useCallback(async () => {
    setPlaced('asking');
    try {
      const held = await fetchAddresses();
      setPlace(held.find((row) => row.is_default) ?? held[0] ?? null);
    } catch {
      setPlaced('failed');
    }
  }, [setPlace]);

  useEffect(
    () =>
      onLeave(() => {
        remember(PLACE, null);
        hold(null);
        setPlaced('asking');
      }),
    [],
  );

  useEffect(() => {
    if (phase === 'in' && place === null && placed === 'asking') void findPlace();
  }, [findPlace, phase, place, placed]);

  const value = useMemo<PlaceState>(() => ({ place, placed, setPlace, findPlace }), [findPlace, place, placed, setPlace]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSession(): AccountState & PlaceState {
  const account = useAccount();
  const held = useContext(Context);
  if (held === null) throw new Error('useSession خارج PlaceProvider');
  return useMemo(() => ({ ...account, ...held }), [account, held]);
}
