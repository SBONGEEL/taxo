// **من هو، وإلى أين يُوصَل** — الحسابُ والعنوانُ المختار. وما يُحفظ على الهاتف هنا اسمُه وعنوانُه وحدَهما، ورمزُ الدخول في المخزن الآمن.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { clearSession, heldRefresh, loadSession, saveSession, whenSignedOut } from '../api/client';
import { type Session, addresses as fetchAddresses, me, signOut } from '../api/endpoints';
import type { Address, User } from '../api/types';
import { withdraw } from '../push/push';

const USER = 'market.user';
const PLACE = 'market.place';

type Phase = 'boot' | 'out' | 'in';

interface SessionState {
  phase: Phase;
  user: User | null;
  /** عنوانُ التوصيل المختار — فارغٌ حتى يضع أوّلَ عنوان */
  place: Address | null;
  /** هل عُرفت عناوينُه؟ فلا يُطلب عنوانٌ ممّن له عنوان */
  placed: 'asking' | 'known' | 'failed';
  enter: (session: Session) => Promise<void>;
  leave: () => Promise<void>;
  setPlace: (place: Address | null) => void;
  findPlace: () => Promise<void>;
}

const Context = createContext<SessionState | null>(null);

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, JSON.stringify(value));
}

/** ما يُمحى مع الخروج — ومنه السلّة (`state/cart`) */
const forget = new Set<() => void>();
export function onLeave(handler: () => void): () => void {
  forget.add(handler);
  return () => forget.delete(handler);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('boot');
  const [user, setUser] = useState<User | null>(() => read<User>(USER));
  const [place, hold] = useState<Address | null>(() => read<Address>(PLACE));
  const [placed, setPlaced] = useState<SessionState['placed']>(place ? 'known' : 'asking');

  const setPlace = useCallback((next: Address | null) => {
    write(PLACE, next);
    hold(next);
    setPlaced('known');
  }, []);

  const wipe = useCallback(() => {
    write(USER, null);
    write(PLACE, null);
    setUser(null);
    hold(null);
    setPlaced('asking');
    for (const handler of forget) handler();
    setPhase('out');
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

  useEffect(() => {
    whenSignedOut(wipe);
    void loadSession()
      .catch(() => false)
      .then((held) => {
        setPhase(held ? 'in' : 'out');
        // الاسمُ يُحدَّث في الخلف — والتطبيقُ لا ينتظره
        if (held)
          void me()
            .then((fresh) => {
              write(USER, fresh);
              setUser(fresh);
            })
            .catch(() => undefined);
      });
  }, [wipe]);

  useEffect(() => {
    if (phase === 'in' && place === null && placed === 'asking') void findPlace();
  }, [findPlace, phase, place, placed]);

  const enter = useCallback(async (session: Session) => {
    await saveSession(session.tokens);
    write(USER, session.user);
    setUser(session.user);
    setPhase('in');
  }, []);

  const leave = useCallback(async () => {
    const held = heldRefresh();
    // **الإبطالُ على الخادم قبل المحو** — ومن انقطع عنه الإنترنت يخرج من هاتفه على أيِّ حال
    if (held) {
      await withdraw().catch(() => undefined);
      await signOut(held).catch(() => undefined);
    }
    await clearSession();
    wipe();
  }, [wipe]);

  const value = useMemo<SessionState>(
    () => ({ phase, user, place, placed, enter, leave, setPlace, findPlace }),
    [enter, findPlace, leave, phase, place, placed, setPlace, user],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSession(): SessionState {
  const held = useContext(Context);
  if (held === null) throw new Error('useSession خارج SessionProvider');
  return held;
}
