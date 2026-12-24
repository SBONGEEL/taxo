// **ألوانُ الهويّة بأسمائها الأولى** — بابٌ قديمٌ تستعمله شاشاتُ القياس (المرحلة 0). **القيمُ من `tokens.ts` وحدَه** — لوحةُ ج المعتمدة —
// فلا لوحةَ ألوانٍ ثانية. الشاشاتُ الجديدة تأخذ من `tokens.ts` مباشرة.

import { type Scheme, INK, colors } from './tokens';

export type { Scheme };
export { INK };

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

export const ACCENT = colors.light.accent;

function pick(scheme: Scheme): Palette {
  const c = colors[scheme];
  return { bg: c.bg, surface: c.surface, sunken: c.sunken, text: c.text, muted: c.muted, accent: c.accent, onAccent: c.onAccent };
}

export const palettes: Record<Scheme, Palette> = { light: pick('light'), dark: pick('dark') };

export function palette(scheme: Scheme | null | undefined): Palette {
  return palettes[scheme === 'dark' ? 'dark' : 'light'];
}
