// **من هو** — ما يُحفظ على الهاتف هنا اسمُه وحدَه، ورمزُ الدخول في المخزن الآمن.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { me, signOut } from '../api/account';
import { clearSession, heldRefresh, loadSession, saveSession, whenSignedOut } from '../api/client';
import type { Session, User } from '../api/types';
import { withdraw } from '../push/push';
import { recall, remember } from './held';

const USER = 'user';

type Phase = 'boot' | 'out' | 'in';

export interface AccountState {
  phase: Phase;
  user: User | null;
  enter: (session: Session) => Promise<void>;
  leave: () => Promise<void>;
}

const Context = createContext<AccountState | null>(null);

/** ما يُمحى مع الخروج — السلّةُ والعنوانُ والمتجر، كلٌّ من موضعه */
const forget = new Set<() => void>();
export function onLeave(handler: () => void): () => void {
  forget.add(handler);
  return () => forget.delete(handler);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('boot');
  const [user, setUser] = useState<User | null>(() => recall<User>(USER));

  const wipe = useCallback(() => {
    remember(USER, null);
    setUser(null);
    for (const handler of forget) handler();
    setPhase('out');
  }, []);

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
              remember(USER, fresh);
              setUser(fresh);
            })
            .catch(() => undefined);
      });
  }, [wipe]);

  const enter = useCallback(async (session: Session) => {
    await saveSession(session.tokens);
    remember(USER, session.user);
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

  const value = useMemo<AccountState>(() => ({ phase, user, enter, leave }), [enter, leave, phase, user]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAccount(): AccountState {
  const held = useContext(Context);
  if (held === null) throw new Error('useAccount خارج SessionProvider');
  return held;
}
