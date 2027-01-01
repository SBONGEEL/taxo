/// <reference path="./assets.d.ts" />
// **السياقُ الواحد لكلِّ شاشة**: المظهر (فاتح/داكن) واتّجاهُ اللغة — والخطّان محمَّلان مرّةً عند الجذر.
//
// المظهرُ يتبع الهاتفَ ما لم يختر المستخدمُ غيرَه (في التطبيق الحاليّ اختيارٌ ثلاثيّ: النظام · فاتح · داكن — بندٌ في الجرد).

import { type ReactNode, createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { useFonts } from 'expo-font';
import { type Colors, type Direction, type Theme, textScaleOf, themeOf, useDisplayChoices, womenColors } from '@taxo/core';

import Readex400 from '@expo-google-fonts/readex-pro/400Regular/ReadexPro_400Regular.ttf';
import Readex500 from '@expo-google-fonts/readex-pro/500Medium/ReadexPro_500Medium.ttf';
import Readex600 from '@expo-google-fonts/readex-pro/600SemiBold/ReadexPro_600SemiBold.ttf';
import Readex700 from '@expo-google-fonts/readex-pro/700Bold/ReadexPro_700Bold.ttf';
import Unbounded600 from '@expo-google-fonts/unbounded/600SemiBold/Unbounded_600SemiBold.ttf';
import Unbounded800 from '@expo-google-fonts/unbounded/800ExtraBold/Unbounded_800ExtraBold.ttf';

export type ThemeMode = 'system' | 'light' | 'dark';

/**
 * ألوانُ الواجهة = ألوانُ الرموز، **وخلفيّةُ الصفحة فيها شفّافة** (نقشُ الصفحة، أمرُ المالك ٢٥/١٢ الرابع — `PageTexture.tsx`):
 *  - `bg`: **لجذر الشاشة وحدَه** — شفّافٌ، فيكشف أرضَ الصفحة ونقشَها المرسومَين مرّةً تحته (`PageGround`).
 *  - `ground`: لونُ الأرض **مصمتاً** — لما يجب أن يحجب ما تحته (تذييلٌ ثابت، طبقةٌ فوق غيرها) أو يلوَّن به (حدٌّ، أيقونة).
 * فمن كتب `bg` على تذييلٍ رأى ما تحته يمرّ من خلاله — الصوابُ `ground`.
 */
export interface UiColors extends Colors {
  ground: string;
}

export interface Ui extends Omit<Theme, 'c'> {
  c: UiColors;
  direction: Direction;
  french: boolean;
  /** **الوضعُ النسائيّ مرسومٌ الآن** — لما هو صورةٌ لا رمزُ لون */
  women: boolean;
  /** «نص كبير» — يُضرب فيه مقاسُ كلِّ نصّ (`Txt`) */
  textScale: number;
  /** نصٌّ بلغة الواجهة — للنصوص التي يكتبها النظامُ نفسُه (حالاتُ الخطأ والفراغ)؛ نصوصُ الشاشات من ملفّات الترجمة المنقولة */
  pick: (ar: string, fr: string) => string;
}

const UiContext = createContext<Ui | null>(null);

/** أسماءُ العائلات هي مفاتيحُ `fonts` في `@taxo/core` — فالوزنُ عائلةٌ لا خاصّيّة (أندرويد لا يشتقّ وزناً من خطٍّ محمَّل) */
const FONT_FILES = {
  ReadexPro_400Regular: Readex400,
  ReadexPro_500Medium: Readex500,
  ReadexPro_600SemiBold: Readex600,
  ReadexPro_700Bold: Readex700,
  Unbounded_600SemiBold: Unbounded600,
  Unbounded_800ExtraBold: Unbounded800,
};

/** `true` حين يُحمَّل الخطّان — **أو يفشل التحميل**: التطبيقُ يفتح بخطّ الهاتف ولا يقف على شاشةٍ فارغة */
export function useTaxoFonts(): boolean {
  const [loaded, error] = useFonts(FONT_FILES);
  // **في المتصفّح يصل الخطُّ من الشبكة** — لا تنتظره الشاشةُ أكثرَ من ثانية، ويحلّ حين يصل
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const timer = setTimeout(() => setLate(true), 1000);
    return () => clearTimeout(timer);
  }, []);
  return loaded || error !== null || late;
}

interface ProviderProps {
  mode?: ThemeMode;
  direction: Direction;
  french: boolean;
  /** ألوانُ الوضع النسائيّ (`lib/brand` في كلِّ تطبيق يقرّره) */
  women?: boolean;
  children: ReactNode;
}

export function UiProvider({ mode = 'system', direction, french, women = false, children }: ProviderProps) {
  const system = useColorScheme();
  const scheme = mode === 'system' ? system : mode;
  const choices = useDisplayChoices();
  const textScale = textScaleOf(choices);
  const contrast = choices.allowed && choices.contrast;
  const value = useMemo<Ui>(() => {
    const theme = themeOf(scheme);
    // «تباين عالٍ»: الباهتُ والحوافُّ وحدَهما — بلونَي `html.hc` في التطبيق الحاليّ
    const sharp = !contrast ? null : theme.scheme === 'dark' ? { muted: '#d2d6dc', line: '#5d636c' } : { muted: '#3f3d38', line: '#8d8676' };
    return { ...theme, c: { ...theme.c, ...(women ? womenColors[theme.scheme] : null), ...sharp, bg: 'transparent', ground: theme.c.bg }, direction, french, women, textScale, pick: (ar, fr) => (french ? fr : ar) };
  }, [scheme, direction, french, women, textScale, contrast]);
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUi(): Ui {
  const ui = useContext(UiContext);
  if (ui === null) throw new Error('useUi خارج UiProvider');
  return ui;
}
