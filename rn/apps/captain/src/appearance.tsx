// **مظهرُ تطبيق الكابتن** — سلوكُ `lib/theme.tsx` في التطبيق الحاليّ **وبمفتاحه نفسِه** (`taxo.driver.theme`): **الداكنُ هو
// الافتراضيّ** (الكابتنُ يقود ليلاً)، و«فاتح» اختيار، و«تلقائيّ» بالساعة (داكنٌ من السادسة مساءً إلى السادسة صباحاً).
// من اختار في التطبيق الحاليّ يجد اختيارَه هنا بعد النقل، بلا سؤالٍ ثانٍ.

import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Direction } from '@taxo/core';
import { UiProvider } from '@taxo/ui';

import { womenTheme } from './women-theme';

const KEY = 'taxo.driver.theme';

export type ThemeChoice = 'dark' | 'light' | 'auto';

interface Appearance {
  choice: ThemeChoice;
  dark: boolean;
  setChoice: (choice: ThemeChoice) => void;
  /** زرُّ الرأس: يقلب ما يُرى الآن */
  toggle: () => void;
}

const AppearanceContext = createContext<Appearance>({ choice: 'dark', dark: true, setChoice: () => undefined, toggle: () => undefined });

function stored(): ThemeChoice {
  const raw = localStorage.getItem(KEY);
  return raw === 'light' || raw === 'auto' ? raw : 'dark';
}

function nightNow(): boolean {
  const hour = new Date().getHours();
  return hour >= 18 || hour < 6;
}

export function AppearanceProvider({ direction, french, children }: { direction: Direction; french: boolean; children: ReactNode }) {
  const [choice, setStored] = useState<ThemeChoice>(stored);
  const [night, setNight] = useState(nightNow);

  // «تلقائيّ» يتبع الساعة — يُعاد النظرُ كلَّ دقيقة ما دام مختاراً
  useEffect(() => {
    if (choice !== 'auto') return undefined;
    setNight(nightNow());
    const timer = setInterval(() => setNight(nightNow()), 60_000);
    return () => clearInterval(timer);
  }, [choice]);

  const setChoice = useCallback((next: ThemeChoice) => {
    localStorage.setItem(KEY, next);
    setStored(next);
  }, []);

  const dark = choice === 'dark' || (choice === 'auto' && night);
  const women = womenTheme.use().on;
  const value = useMemo<Appearance>(
    () => ({ choice, dark, setChoice, toggle: () => setChoice(dark ? 'light' : 'dark') }),
    [choice, dark, setChoice],
  );
  return (
    <AppearanceContext.Provider value={value}>
      <UiProvider mode={dark ? 'dark' : 'light'} direction={direction} french={french} women={women}>
        {children}
      </UiProvider>
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): Appearance {
  return useContext(AppearanceContext);
}
