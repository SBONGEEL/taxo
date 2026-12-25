// **المظهرُ يتبع الهاتفَ ما لم يختر صاحبُه** — كما في تطبيق الراكب.
import { type ReactNode, createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { Direction } from '@taxo/core';
import { type ThemeMode, UiProvider, useUi } from '@taxo/ui';

import { recallText, rememberText } from './held';

const KEY = 'theme';
const Context = createContext<(choice: ThemeMode) => void>(() => undefined);

function stored(): ThemeMode {
  const value = recallText(KEY);
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function AppearanceProvider({ direction, children }: { direction: Direction; children: ReactNode }) {
  const [choice, setChoice] = useState<ThemeMode>(stored);
  const choose = useCallback((next: ThemeMode) => {
    rememberText(KEY, next);
    setChoice(next);
  }, []);
  return (
    <Context.Provider value={choose}>
      <UiProvider mode={choice} direction={direction} french={false}>
        {children}
      </UiProvider>
    </Context.Provider>
  );
}

/** زرُّ المظهر: من النهار إلى الليل وبالعكس */
export function useThemeSwitch(): { dark: boolean; flip: () => void } {
  const choose = useContext(Context);
  const dark = useUi().scheme === 'dark';
  return useMemo(() => ({ dark, flip: () => choose(dark ? 'light' : 'dark') }), [choose, dark]);
}
