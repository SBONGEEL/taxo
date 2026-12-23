// **ألوانُ الهويّة** — من `taxo2/tokens.css`، والخلفيّةُ الفاتحةُ محايدةٌ لا بيج (قرارُ المالك ٢٣/١٢).
// النصُّ على البرتقاليّ داكنٌ دائماً.

export type Scheme = 'light' | 'dark';

export interface Palette {
  /** خلفيّةُ الصفحة */
  bg: string;
  /** سطحُ البطاقة */
  surface: string;
  /** سطحٌ غائر (حقول، شرائح) */
  sunken: string;
  /** النصُّ الأساسيّ */
  text: string;
  /** النصُّ الثانويّ */
  muted: string;
  /** البرتقاليّ */
  accent: string;
  /** النصُّ فوق البرتقاليّ — داكنٌ في الوضعَين */
  onAccent: string;
}

export const ACCENT = '#F05A28';
export const INK = '#14161A';

export const palettes: Record<Scheme, Palette> = {
  light: {
    bg: '#F1F2F5',
    surface: '#FFFFFF',
    sunken: '#E9ECF1',
    text: INK,
    muted: '#5B616B',
    accent: ACCENT,
    onAccent: INK,
  },
  dark: {
    bg: '#0C0D10',
    surface: '#1A1D22',
    sunken: '#23272E',
    text: '#F4F5F7',
    muted: '#A2A9B4',
    accent: ACCENT,
    onAccent: INK,
  },
};

export function palette(scheme: Scheme | null | undefined): Palette {
  return palettes[scheme === 'dark' ? 'dark' : 'light'];
}
