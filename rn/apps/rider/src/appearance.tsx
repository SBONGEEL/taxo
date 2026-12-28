// **المظهر: يتبع النظامَ ما لم يختر المستخدمُ صراحةً** — سلوكُ `lib/theme.tsx` في التطبيق الحاليّ، **وبمفتاحه نفسِه** (`taxo.theme`):
// من اختار «داكن» في التطبيق الحاليّ يجده داكناً هنا بعد النقل، بلا سؤالٍ ثانٍ.

import { type ReactNode, createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { Direction } from '@taxo/core';
import { type ThemeMode, UiProvider } from '@taxo/ui';

import { womenTheme } from './women-theme';

const KEY = 'taxo.theme';

interface Appearance {
  choice: ThemeMode;
  setChoice: (choice: ThemeMode) => void;
}

const AppearanceContext = createContext<Appearance>({ choice: 'system', setChoice: () => undefined });

function stored(): ThemeMode {
  const value = localStorage.getItem(KEY);
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function AppearanceProvider({ direction, french, children }: { direction: Direction; french: boolean; children: ReactNode }) {
  const [choice, setStored] = useState<ThemeMode>(stored);
  const setChoice = useCallback((next: ThemeMode) => {
    localStorage.setItem(KEY, next);
    setStored(next);
  }, []);
  const women = womenTheme.use().on;
  const value = useMemo<Appearance>(() => ({ choice, setChoice }), [choice, setChoice]);
  return (
    <AppearanceContext.Provider value={value}>
      <UiProvider mode={choice} direction={direction} french={french} women={women}>
        {children}
      </UiProvider>
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): Appearance {
  return useContext(AppearanceContext);
}
