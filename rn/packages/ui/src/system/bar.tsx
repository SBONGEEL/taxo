// **الشريطُ السفليُّ العائم** (أمرُ المالك ٢٤/١٢ — `design/OWNER-2026-12-24-RN-HOME-BAR.md`).
//
// **أربعُ صيغٍ حيّة يُبدَّل بينها بزرٍّ في النسخة التجريبيّة** — والأقسامُ هي هي في كلِّها (يختارها التطبيقُ من إعداد الخادم):
//   · `classic` «الحاليّ» — حركةُ شريط التطبيقَين الحاليَّين كما هي (`taxo2/FloatBar.tsx`): تجويفٌ ينزلق، وقرصٌ برتقاليٌّ يركب
//     موجةً إلى الزرّ الجديد (قمّةٌ لكلِّ زرٍّ يعبره)، والأيقونةُ تصعد إليه، ثمّ تلمع «X». **للمقارنة.**
//   · `wave` «الموجة» — الحركةُ نفسُها أنعم: قوسٌ واحدٌ لا قفزات، والتجويفُ يسبق القرصَ فيسقط فيه، وطيفٌ خفيفٌ يتبعه، وحلقةٌ حين يستقرّ.
//   · `drop` «القطرة» — «الرئيسيّة» قرصٌ برتقاليٌّ **ثابتٌ في الوسط** في تجويفه، وقطرةٌ تخرج منه وتطير بقوسٍ إلى القسم المختار
//     فتنبسط هالةً خلف أيقونته، وتعود إليه حين تُضغط الرئيسيّة فيلمع. **المرشَّحة.**
//   · `track` «المسار» — شكلُ لوحة ج (شريطٌ مستقيمُ الحافّة وزرٌّ أوسطُ مرفوعٌ بطوق)، وشرطةٌ برتقاليّةٌ تجري على حافّته كضوء سيّارة.
//
// **كلُّ الحركة إزاحةٌ وتكبيرٌ وشفافيّةٌ على الخيط الأصليّ** (`useNativeDriver`) — لا مسارَ يُعاد رسمُه في كلِّ إطار، فلا يتقطّع هاتفٌ ضعيف.
// **والضغطُ السريعُ المتكرّر** لا يعلّق: كلُّ ضغطةٍ تنتقل فوراً وتوقف حركةَ ما قبلها من حيث بلغت. **و«إيقافُ الحركة» في إعدادات الهاتف
// محترَم**: العلامةُ تتلاشى في مكانها الجديد بلا سفر. **والشريطُ ثابتٌ في مكانه ولا يغطّي زرّاً** (`useBarClearance`).

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Easing, type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { fonts, space } from '@taxo/core';

import { LineIcon, type LineName } from './Icon';
import { usePageKeyboard } from './keyboard';
import { Txt } from './primitives';
import { useUi } from './theme';

export interface BarTab {
  key: string;
  label: string;
  icon: LineName;
  /** «الرئيسيّة» — في الوسط دائماً (يفرضه الخادم)، **ولونُها واحدٌ في التطبيقَين وفي الوضعَين** (إصلاحُ ج السادس) */
  home?: boolean;
  /** عددٌ يُرسم شارةً (والغيابُ بلا شارة) */
  badge?: string | null;
  /** ما يقرؤه قارئُ الشاشة بدل الاسم حين تكون شارة */
  spoken?: string;
}

export type BarVariant = 'classic' | 'wave' | 'drop' | 'track' | 'blend' | 'arch';

// **ردُّ المالك ٢٤/١٢ بعد أن رأى الأربع**: «ادمج بين 1 و 4 واعمل شكل مختلف ايضا من ضم الاختيارات» — فأُضيفت اثنتان وهما أوّلُ القائمة:
//   · `blend` «الدمج» — القطرة + الحاليّ: قرصُ الرئيسيّة ثابتٌ في تجويفه الأوسط، والقسمُ المختار يأخذ تجويفَ الحاليّ وقرصَه وموجتَه
//     وأيقونتَه الصاعدة؛ والقرصُ الصغير يخرج من قرص الرئيسيّة ويعود إليه فيلمع «X».
//   · `arch` «القوس» — شكلٌ مختلف: حافّةُ الشريط **ترتفع قوساً** حول الرئيسيّة بدل أن تنخفض، وقرصٌ داكنُ الأيقونة ينزلق **داخل** الشريط
//     ممتدّاً كضوءٍ (من «المسار») ثمّ يستقرّ بحلقة (من «الموجة»)، والرئيسيّةُ ثابتة (من «القطرة»).
export const BAR_VARIANTS: readonly { key: BarVariant; ar: string; fr: string }[] = [
  { key: 'blend', ar: 'الدمج', fr: 'Fusion' },
  { key: 'arch', ar: 'القوس', fr: 'Arche' },
  { key: 'drop', ar: 'القطرة', fr: 'Goutte' },
  { key: 'wave', ar: 'الموجة', fr: 'Vague' },
  { key: 'track', ar: 'المسار', fr: 'Trace' },
  { key: 'classic', ar: 'الحاليّ', fr: 'Actuelle' },
];

/** ما تُبنى به الشاشات — **«الحاليّ» بأمر المالك ٢٤/١٢** («ابنِ على الحاليّ في التطبيقين حتى أختار غيره») */
const RECOMMENDED: BarVariant = 'classic';
/** مفتاحٌ جديدٌ مع كلِّ تغييرٍ للافتراضيّ — فيفتح الهاتفُ عليه لا على ما تُرك عليه قبله */
const STORE_KEY = 'taxo.rn.bar.3';

let chosen: BarVariant | null = null;
const watchers = new Set<() => void>();

function isVariant(value: unknown): value is BarVariant {
  return BAR_VARIANTS.some((entry) => entry.key === value);
}

function readChoice(): BarVariant {
  if (chosen !== null) return chosen;
  let saved: string | null = null;
  try {
    saved = globalThis.localStorage?.getItem(STORE_KEY) ?? null;
  } catch {
    saved = null;
  }
  chosen = isVariant(saved) ? saved : RECOMMENDED;
  return chosen;
}

/** يحفظ الصيغةَ المختارة في الهاتف — تبقى بعد إغلاق التطبيق */
export function setBarVariant(next: BarVariant): void {
  chosen = next;
  try {
    globalThis.localStorage?.setItem(STORE_KEY, next);
  } catch {
    // هاتفٌ بلا تخزين: الاختيارُ لهذه الجلسة وحدَها
  }
  for (const notify of watchers) notify();
}

function watch(notify: () => void): () => void {
  watchers.add(notify);
  return () => {
    watchers.delete(notify);
  };
}

export function useBarVariant(): BarVariant {
  return useSyncExternalStore(watch, readChoice, readChoice);
}

/** «إيقافُ الحركة» في إعدادات الهاتف — يُقرأ ويُتابَع */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (live) setReduce(value);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

const BAR_H = 64;
/** ما يعلو الكبسولةَ من القرص وقفزته */
const LIFT = 34;
const SIDE = 12;
/** موضعُ زرَّي الطرفين من الحافّة — كالشريط الحاليّ */
const REST = 54;
const DISC = 46;
const ORB = 52;
const KNOB = 50;
/** القرصُ الصغير للقسم المختار في «الدمج» — أصغرُ من قرص الرئيسيّة فلا ينازعه */
const MINI = 40;
const MINI_HALF = 31;
const MINI_DEPTH = 26;
/** عرضُ ما ينزلق مع تجويف «الدمج»: التجويفُ وتوهّجُه */
const GLOW_W = 150;
/** الحبّةُ البرتقاليّة المنزلقة داخل الشريط في «القوس» */
const PUCK_W = 46;
const PUCK_H = 30;
/** القوسُ المرتفع حول الرئيسيّة في «القوس» */
const HUMP_HALF = 52;
const HUMP_H = 26;
const ICON = 26;
const ICON_TOP = 9;
const LABEL_TOP = 39;
/** الأيقونةُ النشطة تصعد إلى مركز القرص */
const RISE = -18;
const RISE_MINI = -19;
const DROP = 14;
const DASH_W = 22;
const ANGLES = [0, 60, 120, 180, 240, 300];

const bezier = Easing.bezier;
/** النابضُ المرن في الشريط الحاليّ — يتجاوز قليلاً ويرتدّ */
const SPRINGY = bezier(0.34, 1.56, 0.64, 1);

/** سطحٌ بتجويفٍ في `c` — منحنى الشريط الحاليّ نفسُه (`shape` في `taxo2/FloatBar.tsx`) */
function notched(total: number, c: number, half: number, depth: number): { fill: string; rim: string } {
  const f = (value: number) => value.toFixed(1);
  const k = half / 36;
  const top = `H${f(c - half)} C${f(c - 21 * k)} 0 ${f(c - 25 * k)} ${f(depth)} ${f(c)} ${f(depth)} C${f(c + 25 * k)} ${f(depth)} ${f(c + 21 * k)} 0 ${f(c + half)} 0 H${f(total)}`;
  return { fill: `M0 0 ${top} V${BAR_H} H0 Z`, rim: `M0 0.5 ${top.replace(/ 0 H/, ' 0.5 H')}` };
}

/** تجويفٌ وحدَه بعرض `2×half` — يُرسم **بلون الصفحة فوق السطح** (ما تحت الشريط ذائبٌ في لونها)، فيتراكب تجويفان بلا مسارٍ يُعاد رسمُه */
function dip(half: number, depth: number, lead = 0): { fill: string; rim: string } {
  const f = (value: number) => value.toFixed(1);
  const k = half / 36;
  const c = lead + half;
  const curve = `C${f(c - 21 * k)} 0 ${f(c - 25 * k)} ${f(depth)} ${f(c)} ${f(depth)} C${f(c + 25 * k)} ${f(depth)} ${f(c + 21 * k)} 0 ${f(c + half)} 0`;
  return { fill: `M${f(lead)} -1 V0 ${curve} V-1 Z`, rim: `M${f(lead)} 0 ${curve}` };
}

/** قوسٌ يرتفع فوق حافّة الشريط — قبّةٌ ناعمةٌ تتّصل بالحافّة بلا زاوية */
function hump(half: number, height: number): { fill: string; rim: string } {
  const f = (value: number) => value.toFixed(1);
  const curve = `C${f(0.36 * half)} ${f(height)} ${f(0.52 * half)} 0.5 ${f(half)} 0.5 C${f(1.48 * half)} 0.5 ${f(1.64 * half)} ${f(height)} ${f(2 * half)} ${f(height)}`;
  return { fill: `M0 ${f(height)} ${curve} V${f(height + 2)} H0 Z`, rim: `M0 ${f(height)} ${curve}` };
}

/** موجةُ القرص في الشريط الحاليّ: قمّةٌ لكلِّ زرٍّ يعبره وقاعٌ بينها (`waveFrames`) */
function classicWave(crossed: number): { at: number[]; y: number[]; sx: number[]; sy: number[] } {
  const m = Math.max(1, crossed);
  const at = [0];
  const y = [0];
  const sx = [1];
  const sy = [1];
  for (let j = 0; j < m; j++) {
    const peak = -13 * (1 - (m > 1 ? (0.25 * j) / (m - 1) : 0));
    at.push((j + 0.45) / m, (j + 0.5) / m);
    y.push(peak * 0.555, peak);
    sx.push(0.96, 0.94);
    sy.push(1.05, 1.08);
    if (j < m - 1) {
      at.push((j + 1) / m);
      y.push(peak * 0.255);
      sx.push(1.06);
      sy.push(0.95);
    }
  }
  at.push(1);
  y.push(0);
  sx.push(1);
  sy.push(1);
  return { at, y, sx, sy };
}

/** قوسٌ ناعمٌ من ارتفاعٍ إلى ارتفاع — نقاطٌ على منحنىً لا خطّان */
function arc(from: number, to: number, apex: number): { at: number[]; y: number[] } {
  const control = 2 * apex - (from + to) / 2;
  const at: number[] = [];
  const y: number[] = [];
  for (let step = 0; step <= 8; step++) {
    const t = step / 8;
    at.push(t);
    y.push((1 - t) * (1 - t) * from + 2 * (1 - t) * t * control + t * t * to);
  }
  return { at, y };
}

interface FloatBarProps {
  tabs: readonly BarTab[];
  active: string;
  onSelect: (key: string) => void;
  /** صيغةٌ مفروضة — وبغيابها ما اختير في الهاتف (والمرشَّحةُ أوّلَ مرّة) */
  variant?: BarVariant;
  /** زرُّ تبديل الصيغ — **في النسخة التجريبيّة وحدَها**، ويُزال قبل أن يُقال «جاهز» */
  lab?: boolean;
  /**
   * حركةٌ أهدأ — **للكابتن المتّصل** (أمرُ المالك ٢٤/١٢): العلامةُ تنزلق إلى القسم بلا قفزةٍ ولا رذاذ وبنصف المدّة،
   * فلا تشغل عينَ من يقود. الشكلُ نفسُه والأقسامُ نفسُها.
   */
  calm?: boolean;
}

export function FloatBar({ tabs, active, onSelect, variant, lab, calm = false }: FloatBarProps) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const stored = useBarVariant();
  const reduce = useReduceMotion();
  const [w, setW] = useState(0);

  const n = tabs.length;
  const rtl = ui.direction === 'rtl';
  const dark = ui.scheme === 'dark';
  const home = tabs.findIndex((tab) => tab.home === true);
  /** «القطرة» و«المسار» يفترضان الرئيسيّةَ في الوسط (يفرضه الخادم) — وإلا فالموجة */
  const centred = n >= 3 && n % 2 === 1 && home === (n - 1) / 2;
  /** من يكتب في الشاشة لا يحتاج الشريط — ولا يصعد فوق لوحة المفاتيح فيأكل ما بقي من الشاشة */
  const typing = usePageKeyboard() > 0;
  const wanted = variant ?? stored;
  const mode: BarVariant = wanted !== 'classic' && wanted !== 'wave' && !centred ? 'wave' : wanted;
  /** القرصُ يسافر والرئيسيّةُ قسمٌ كغيره — وفي البقيّة قرصُ الرئيسيّة ثابتٌ في الوسط */
  const travelling = mode === 'classic' || mode === 'wave';
  /** أيقونةُ القسم المختار حبرٌ داكنٌ على قرصٍ برتقاليّ */
  const onDisc = travelling || mode === 'blend' || mode === 'arch';
  const seatedOrb = mode === 'drop' || mode === 'blend' || mode === 'arch';

  const found = tabs.findIndex((tab) => tab.key === active);
  // **العلامةُ لا تختفي**: صفحةٌ يظهر عليها الشريطُ وليست منه تُبقيها على آخر قسمٍ نشط (والرئيسيّةِ إن لم يكن قبله شيء)
  const lastOn = useRef(found >= 0 ? found : home >= 0 ? home : Math.floor(n / 2));
  if (found >= 0) lastOn.current = found;
  const at = Math.min(Math.max(found >= 0 ? found : lastOn.current, 0), Math.max(0, n - 1));

  const xs = useMemo(() => {
    const step = n > 1 ? (w - 2 * REST) / (n - 1) : 0;
    return Array.from({ length: n }, (_, i) => (n > 1 ? REST + (rtl ? n - 1 - i : i) * step : w / 2));
  }, [n, rtl, w]);
  const slot = n > 1 ? Math.min((w - 2 * REST) / (n - 1), 2 * REST) : w;

  /** مركزُ العلامة (القرص · القطرة · الشرطة) */
  const x = useRef(new Animated.Value(0)).current;
  /** مركزُ التجويف المنزلق — يسبق القرصَ في «الموجة» */
  const nx = useRef(new Animated.Value(0)).current;
  /** الطيفُ خلف القرص في «الموجة» */
  const gx = useRef(new Animated.Value(0)).current;
  /** تقدّمُ الرحلة من ٠ إلى ١ — منه القفزةُ والانضغاط */
  const hop = useRef(new Animated.Value(1)).current;
  /** لمعةُ «X» والحلقةُ حين تستقرّ العلامة */
  const settle = useRef(new Animated.Value(1)).current;
  /** نبضةُ القرص: ضغطُ النشط ثانيةً، وعودةُ القطرة إلى الرئيسيّة */
  const pulse = useRef(new Animated.Value(1)).current;
  /** نبضةُ قرص القسم (لا قرصِ الرئيسيّة) حين يُضغط النشطُ ثانيةً في «الدمج» و«القوس» */
  const tick = useRef(new Animated.Value(1)).current;
  /** تلاشٍ في المكان حين تكون الحركةُ موقوفة */
  const fade = useRef(new Animated.Value(1)).current;
  const sel = useMemo(() => Array.from({ length: n }, () => new Animated.Value(0)), [n]);
  const kick = useMemo(() => Array.from({ length: n }, () => new Animated.Value(1)), [n]);
  const squeeze = useMemo(() => Array.from({ length: n }, () => new Animated.Value(1)), [n]);
  const [flight, setFlight] = useState({ crossed: 1, from: at, to: at });
  const prev = useRef({ at: -1, w: 0, mode, rtl, n });
  const running = useRef<Animated.CompositeAnimation | null>(null);

  // قبل الرسم لا بعده — فلا تُرى العلامةُ لحظةً في غير موضعها أوّلَ ما يُعرف عرضُ الشريط
  useLayoutEffect(() => {
    if (w <= 0 || n === 0) return;
    const target = xs[at] ?? w / 2;
    const was = prev.current;
    const moved = was.at >= 0 && was.w === w && was.mode === mode && was.rtl === rtl && was.n === n;
    prev.current = { at, w, mode, rtl, n };
    const rest = () => {
      running.current?.stop();
      for (const value of [x, nx, gx]) value.setValue(target);
      hop.setValue(1);
      settle.setValue(1);
      sel.forEach((value, i) => value.setValue(i === at ? 1 : 0));
    };
    if (!moved) {
      rest();
      return;
    }
    const from = was.at;
    if (from === at) return;
    if (reduce) {
      rest();
      fade.setValue(0);
      Animated.timing(fade, { toValue: 1, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
      return;
    }

    running.current?.stop();
    const crossed = Math.min(Math.abs(at - from), 4);
    setFlight({ crossed, from, to: at });
    const native = { useNativeDriver: true } as const;
    const others = (duration: number) =>
      sel.flatMap((value, i) => (i === at ? [] : [Animated.timing(value, { toValue: 0, duration, easing: bezier(0.4, 0, 0.2, 1), ...native })]));
    const on = sel[at] as Animated.Value;
    const spark = (delay: number) => {
      settle.setValue(0);
      return Animated.sequence([Animated.delay(delay), Animated.timing(settle, { toValue: 1, duration: 560, easing: bezier(0.2, 0.7, 0.3, 1), ...native })]);
    };
    const beat = (delay: number) => {
      pulse.setValue(0);
      return Animated.sequence([Animated.delay(delay), Animated.timing(pulse, { toValue: 1, duration: 360, easing: SPRINGY, ...native })]);
    };
    hop.setValue(0);
    let steps: Animated.CompositeAnimation[];
    if (calm) {
      // الهادئة: انزلاقٌ واحدٌ قصير — لا موجةَ (`hop` يبقى صفراً) ولا رذاذ ولا نبضة، والأيقونةُ تصل مع العلامة
      const d = 220 + 40 * crossed;
      const glide = bezier(0.3, 0, 0.1, 1);
      steps = [
        Animated.timing(x, { toValue: target, duration: d, easing: glide, ...native }),
        Animated.timing(nx, { toValue: target, duration: d, easing: glide, ...native }),
        ...others(140),
        Animated.sequence([Animated.delay(d * 0.45), Animated.timing(on, { toValue: 1, duration: 180, easing: bezier(0.2, 0.8, 0.2, 1), ...native })]),
      ];
      gx.setValue(target);
    } else if (mode === 'classic') {
      // مُدَدُ الشريط الحاليّ ومنحنياتُه حرفاً: ٤٦٠ + ١٢٠ لكلِّ زرٍّ يُعبر، والأيقونةُ تتأخّر ٥٥٪، و«X» عند ٧٨٪
      const d = 460 + 120 * crossed;
      steps = [
        Animated.timing(x, { toValue: target, duration: d, easing: SPRINGY, ...native }),
        Animated.timing(nx, { toValue: target, duration: d, easing: SPRINGY, ...native }),
        Animated.timing(hop, { toValue: 1, duration: d, easing: bezier(0.45, 0, 0.35, 1), ...native }),
        ...others(240),
        Animated.sequence([Animated.delay(d * 0.55), Animated.timing(on, { toValue: 1, duration: 420, easing: SPRINGY, ...native })]),
        spark(d * 0.78),
      ];
      gx.setValue(target);
    } else if (mode === 'wave') {
      const d = 380 + 70 * crossed;
      steps = [
        Animated.spring(nx, { toValue: target, stiffness: 210, damping: 22, mass: 1, ...native }),
        Animated.spring(x, { toValue: target, stiffness: 150, damping: 17, mass: 1, ...native }),
        Animated.spring(gx, { toValue: target, stiffness: 90, damping: 18, mass: 1, ...native }),
        Animated.timing(hop, { toValue: 1, duration: d, easing: bezier(0.4, 0, 0.3, 1), ...native }),
        ...others(200),
        Animated.sequence([Animated.delay(d * 0.5), Animated.spring(on, { toValue: 1, stiffness: 260, damping: 16, mass: 1, ...native })]),
        spark(d * 0.82),
      ];
    } else if (mode === 'drop') {
      // القطرةُ تبدأ من حيث كانت العلامة — ومن القرص إن كانت الرئيسيّة
      const d = 300 + 55 * crossed;
      x.setValue(xs[from] ?? target);
      steps = [
        Animated.timing(x, { toValue: target, duration: d, easing: bezier(0.35, 0, 0.25, 1), ...native }),
        Animated.timing(hop, { toValue: 1, duration: d, easing: Easing.linear, ...native }),
        ...others(160),
        Animated.sequence([Animated.delay(d * 0.78), Animated.spring(on, { toValue: 1, stiffness: 300, damping: 15, mass: 1, ...native })]),
      ];
      if (at === home) steps.push(spark(d * 0.8), beat(d * 0.8));
      else if (from === home) steps.push(beat(0));
    } else if (mode === 'blend') {
      // روحُ الحاليّ (المدّةُ تطول بالمسافة، النابضُ، الأيقونةُ المتأخّرة، «X») — والتجويفُ يسبق قرصَه بلا ارتداد فيجده مهيّأً
      const d = 420 + 100 * crossed;
      steps = [
        Animated.timing(nx, { toValue: target, duration: d * 0.8, easing: bezier(0.3, 0, 0.15, 1), ...native }),
        Animated.timing(x, { toValue: target, duration: d, easing: SPRINGY, ...native }),
        Animated.timing(hop, { toValue: 1, duration: d, easing: bezier(0.45, 0, 0.35, 1), ...native }),
        ...others(220),
        Animated.sequence([Animated.delay(d * 0.55), Animated.timing(on, { toValue: 1, duration: 400, easing: SPRINGY, ...native })]),
        spark(d * 0.78),
      ];
      if (at === home) steps.push(beat(d * 0.72));
      else if (from === home) steps.push(beat(0));
    } else if (mode === 'arch') {
      const d = 260 + 50 * crossed;
      steps = [
        Animated.timing(x, { toValue: target, duration: d, easing: bezier(0.3, 0, 0.1, 1), ...native }),
        Animated.timing(hop, { toValue: 1, duration: d, easing: Easing.linear, ...native }),
        ...others(150),
        Animated.sequence([Animated.delay(d * 0.5), Animated.timing(on, { toValue: 1, duration: 200, easing: bezier(0.2, 0.8, 0.2, 1), ...native })]),
        spark(d * 0.8),
      ];
      if (at === home) steps.push(beat(d * 0.7));
      else if (from === home) steps.push(beat(0));
    } else {
      const d = 240 + 45 * crossed;
      steps = [
        Animated.timing(x, { toValue: target, duration: d, easing: bezier(0.3, 0, 0.1, 1), ...native }),
        Animated.timing(hop, { toValue: 1, duration: d, easing: Easing.linear, ...native }),
        ...others(140),
        Animated.sequence([Animated.delay(d * 0.5), Animated.timing(on, { toValue: 1, duration: 180, easing: bezier(0.2, 0.8, 0.2, 1), ...native })]),
      ];
      if (at === home) steps.push(spark(d * 0.7), beat(d * 0.7));
    }
    running.current = Animated.parallel(steps, { stopTogether: false });
    running.current.start();
  }, [at, calm, fade, gx, home, hop, mode, n, nx, pulse, reduce, rtl, sel, settle, w, x, xs]);

  const pick = (i: number) => {
    const tab = tabs[i];
    if (!tab) return;
    if (!reduce) {
      // **لكلِّ ضغطةٍ حركتُها** — الأيقونةُ تنتفض، والنشطُ ثانيةً ينبض قرصُه ولا يتنقّل
      const mine = kick[i] as Animated.Value;
      mine.setValue(0);
      Animated.timing(mine, {
        toValue: 1,
        duration: 620,
        delay: i === at ? 0 : mode === 'classic' || mode === 'blend' ? 250 : 160,
        easing: bezier(0.3, 0.7, 0.3, 1),
        useNativeDriver: true,
      }).start();
      if (i === at) {
        // قرصُ القسم ينبض هو لا قرصُ الرئيسيّة — حيث للقسم قرصُه
        const beaten = (mode === 'blend' || mode === 'arch') && i !== home ? tick : pulse;
        beaten.setValue(0);
        Animated.timing(beaten, { toValue: 1, duration: 360, easing: SPRINGY, useNativeDriver: true }).start();
      }
    }
    onSelect(tab.key);
  };

  const press = (i: number, down: boolean) => {
    const value = squeeze[i] as Animated.Value;
    if (down) Animated.timing(value, { toValue: 0.86, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    else Animated.spring(value, { toValue: 1, stiffness: 320, damping: 16, mass: 1, useNativeDriver: true }).start();
  };

  // ── الألوان ─────────────────────────────────────────────────────────────────────────────────────────────────
  const surface = ui.c.surface;
  const edge = dark ? 'rgba(255,255,255,0.10)' : 'rgba(20,22,26,0.07)';
  const barShadow = dark ? '0 10 28 0 rgba(0,0,0,0.55)' : '0 10 28 0 rgba(20,22,26,0.16)';
  const discShadow = dark ? '0 6 16 0 rgba(0,0,0,0.5)' : ui.women ? `0 6 14 0 ${ui.c.brandGlow}` : '0 6 14 0 rgba(240,90,40,0.36)';
  const halo = ui.women ? ui.c.brandSoft : dark ? 'rgba(255,106,51,0.20)' : 'rgba(240,90,40,0.14)';

  // ── ما يُشتقّ من الرحلة ──────────────────────────────────────────────────────────────────────────────────────
  const waves = useMemo(() => classicWave(flight.crossed), [flight.crossed]);
  const baseY = LIFT + ICON_TOP + ICON / 2;
  const orbY = LIFT + 1;
  const dropArc = useMemo(() => {
    const from = flight.from === home ? orbY - baseY : 0;
    const to = flight.to === home ? orbY - baseY : 0;
    return arc(from, to, Math.min(from, to) - (14 + 4 * flight.crossed));
  }, [baseY, flight, home, orbY]);

  const pulseX = pulse.interpolate({ inputRange: [0, 0.3, 0.62, 1], outputRange: [1, 1.12, 0.96, 1] });
  const pulseY = pulse.interpolate({ inputRange: [0, 0.3, 0.62, 1], outputRange: [1, 0.86, 1.05, 1] });
  const tickX = tick.interpolate({ inputRange: [0, 0.3, 0.62, 1], outputRange: [1, 1.12, 0.96, 1] });
  const tickY = tick.interpolate({ inputRange: [0, 0.3, 0.62, 1], outputRange: [1, 0.86, 1.05, 1] });
  /** قرصُ القسم يذوب في قرص الرئيسيّة حين تُختار، ويخرج منه حين تُترك */
  const homeOn = (sel[Math.max(0, home)] ?? fade) as Animated.Value;
  const awayOpacity = homeOn.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 1, 0], extrapolate: 'clamp' });
  const awayScale = homeOn.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55], extrapolate: 'clamp' });
  /** الرحلةُ تنتهي عند الرئيسيّة ⇒ اللمعةُ والحلقةُ عند قرصها، وإلا فعند قرص القسم */
  const homeBound = flight.to === home;
  const sparkOpacity = settle.interpolate({ inputRange: [0, 0.22, 1], outputRange: [0, 0.55, 0] });
  const sparkScale = settle.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.2] });
  const sparkTurn = settle.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '0deg'] });
  const ringOpacity = settle.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.5, 0] });
  const ringScale = settle.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.75] });

  const spark = (size: number) => (
    <Animated.View pointerEvents="none" style={[styles.centre, { width: size, height: size, opacity: sparkOpacity, transform: [{ scale: sparkScale }, { rotate: sparkTurn }] }]}>
      <View style={[styles.sparkArm, { width: size, backgroundColor: ui.c.accent, transform: [{ rotate: '-50deg' }] }]} />
      <View style={[styles.sparkArm, { width: size, backgroundColor: ui.c.accent, transform: [{ rotate: '50deg' }] }]} />
    </Animated.View>
  );
  const ring = (size: number) => (
    <Animated.View
      pointerEvents="none"
      style={[styles.centre, styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: ui.c.accent, opacity: ringOpacity, transform: [{ scale: ringScale }] }]}
    />
  );

  const homeTab = home >= 0 ? tabs[home] : undefined;
  const ready = w > 0;
  const sliding = useMemo(() => notched(3 * w, 1.5 * w, 36, 30), [w]);
  const seated = useMemo(() => notched(w, w / 2, 40, 33), [w]);
  const seatDip = useMemo(() => dip(40, 33), []);
  const miniDip = useMemo(() => dip(MINI_HALF, MINI_DEPTH, GLOW_W / 2 - MINI_HALF), []);
  const arch = useMemo(() => hump(HUMP_HALF, HUMP_H), []);
  const bottomPad = Math.max(insets.bottom, space.lg);

  /** قرصُ الرئيسيّة الثابت في «الدمج» و«القوس» */
  const homeOrb = (size: number, top: number) => (
    <View pointerEvents="none" style={[styles.orb, { top, left: w / 2 - size / 2, width: size, height: size }]}>
      {homeBound ? spark(size + 28) : null}
      {homeBound ? ring(size) : null}
      <Animated.View
        style={[
          styles.centre,
          { width: size + 10, height: size + 10, borderRadius: (size + 10) / 2, borderWidth: 2, borderColor: ui.c.accent },
          { opacity: homeOn.interpolate({ inputRange: [0, 1], outputRange: [0, 0.34], extrapolate: 'clamp' }) },
        ]}
      />
      <Animated.View
        style={[
          styles.middle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: ui.c.accent, boxShadow: discShadow },
          { transform: [{ scaleX: pulseX }, { scaleY: pulseY }] },
        ]}
      >
        {homeTab ? <LineIcon name={homeTab.icon} size={ICON} color={ui.c.onAccent} filled /> : null}
      </Animated.View>
    </View>
  );

  if (typing) return null;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: bottomPad, paddingTop: lab ? 44 : 0 }]}
    >
      {/* ما تحت الشريط يذوب في لون الصفحة (`.tbf`) — فلا يُقرأ نصٌّ من خلفه. **ومن حافّة الشريط إلى أسفل الشاشة لونُ الصفحة تامّاً**:
          فالتجويفُ يكشف لونَها لا ما يمرّ خلفه، وتجويفان متجاوران (الدمج) يُرسمان بلونها فوق السطح بلا مسارٍ يُعاد رسمُه */}
      <Svg pointerEvents="none" style={[styles.fadeOut, { bottom: bottomPad + BAR_H - 1 }]} preserveAspectRatio="none" viewBox="0 0 10 10">
        <Defs>
          <LinearGradient id="taxo-bar-fade" x1="0" y1="0" x2="0" y2="1">
            {/* مقاسُ اللوحة (`.tbf{height:112px;background:linear-gradient(to top,var(--bg) 52%,transparent)}`): يبدأ ٣٤ فوق حافّة
                الشريط ويبلغ عندها ٠٫٦٣ — **قِيس على S21 (2072)**: التدرّجُ الأطول (٧٢) كان يُبهت أسماءَ الخدمات فوق الشريط */}
            <Stop offset="0" stopColor={ui.c.ground} stopOpacity={0} />
            <Stop offset="1" stopColor={ui.c.ground} stopOpacity={0.63} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="10" height="10" fill="url(#taxo-bar-fade)" />
      </Svg>
      <View pointerEvents="none" style={[styles.backdrop, { height: bottomPad + BAR_H, backgroundColor: ui.c.ground }]} />

      {lab ? <LabSwitch current={wanted} /> : null}

      <View
        accessibilityRole="tablist"
        style={styles.stage}
        onLayout={(event: LayoutChangeEvent) => setW(Math.round(event.nativeEvent.layout.width))}
      >
        {ready ? (
          <>
            {/* ── السطح ── */}
            {travelling ? (
              <View pointerEvents="none" style={[styles.capsule, { boxShadow: barShadow }]}>
                <Animated.View style={{ position: 'absolute', left: -1.5 * w, top: 0, width: 3 * w, height: BAR_H, transform: [{ translateX: nx }] }}>
                  <Svg width={3 * w} height={BAR_H}>
                    <Defs>
                      <RadialGradient id="taxo-bar-glow" cx={1.5 * w} cy={34} rx={75} ry={34} gradientUnits="userSpaceOnUse">
                        <Stop offset="0" stopColor={ui.c.accent} stopOpacity={dark ? 0.2 : 0.16} />
                        <Stop offset="1" stopColor={ui.c.accent} stopOpacity={0} />
                      </RadialGradient>
                    </Defs>
                    <Path d={sliding.fill} fill={surface} />
                    <Path d={sliding.fill} fill="url(#taxo-bar-glow)" />
                    <Path d={sliding.rim} fill="none" stroke={edge} strokeWidth={1} />
                  </Svg>
                </Animated.View>
              </View>
            ) : mode === 'drop' ? (
              <View pointerEvents="none" style={[styles.capsule, { boxShadow: barShadow }]}>
                <Svg width={w} height={BAR_H}>
                  <Path d={seated.fill} fill={surface} />
                  <Path d={seated.rim} fill="none" stroke={edge} strokeWidth={1} />
                </Svg>
              </View>
            ) : mode === 'blend' ? (
              // تجويفان: مقعدُ الرئيسيّة الثابت، وتجويفُ القسم المنزلق (ويختفي داخل المقعد حين تُختار الرئيسيّة)
              <View pointerEvents="none" style={[styles.capsule, { backgroundColor: surface, boxShadow: barShadow }]}>
                <View style={[styles.rim, { backgroundColor: edge }]} />
                <Animated.View style={[styles.glide, { transform: [{ translateX: nx }] }]}>
                  <Svg width={GLOW_W} height={BAR_H}>
                    <Defs>
                      <RadialGradient id="taxo-bar-glow-b" cx={GLOW_W / 2} cy={30} rx={GLOW_W / 2} ry={32} gradientUnits="userSpaceOnUse">
                        <Stop offset="0" stopColor={ui.c.accent} stopOpacity={dark ? 0.2 : 0.16} />
                        <Stop offset="1" stopColor={ui.c.accent} stopOpacity={0} />
                      </RadialGradient>
                    </Defs>
                    <Rect x={0} y={0} width={GLOW_W} height={BAR_H} fill="url(#taxo-bar-glow-b)" />
                    <Path d={miniDip.fill} fill={ui.c.ground} />
                    <Path d={miniDip.rim} fill="none" stroke={edge} strokeWidth={1} />
                  </Svg>
                </Animated.View>
                <Svg style={[styles.seat, { left: w / 2 - 40 }]} width={80} height={36}>
                  <Path d={seatDip.fill} fill={ui.c.ground} />
                  <Path d={seatDip.rim} fill="none" stroke={edge} strokeWidth={1} />
                </Svg>
              </View>
            ) : mode === 'arch' ? (
              <>
                <View pointerEvents="none" style={[styles.capsule, styles.archBody, { backgroundColor: surface, boxShadow: barShadow }]}>
                  <View style={[styles.rim, { backgroundColor: edge }]} />
                </View>
                <Svg pointerEvents="none" style={[styles.hump, { left: w / 2 - HUMP_HALF }]} width={2 * HUMP_HALF} height={HUMP_H + 2}>
                  <Path d={arch.fill} fill={surface} />
                  <Path d={arch.rim} fill="none" stroke={edge} strokeWidth={1} />
                </Svg>
              </>
            ) : (
              <View pointerEvents="none" style={[styles.capsule, styles.slab, { backgroundColor: surface, borderColor: edge, boxShadow: barShadow }]} />
            )}

            {/* ── العلامة ── */}
            {travelling ? (
              <Animated.View pointerEvents="none" style={{ opacity: fade }}>
                {mode === 'wave' ? (
                  <Animated.View
                    style={[
                      styles.disc,
                      {
                        opacity: hop.interpolate({ inputRange: [0, 0.2, 0.75, 1], outputRange: [0, 0.3, 0.16, 0] }),
                        transform: [{ translateX: gx }, { scale: 0.82 }],
                      },
                    ]}
                  >
                    <View style={[styles.discCore, { backgroundColor: ui.c.accent }]} />
                  </Animated.View>
                ) : null}
                <Animated.View style={[styles.disc, { transform: [{ translateX: x }] }]}>
                  <Animated.View
                    style={[
                      styles.fill,
                      styles.middle,
                      mode === 'classic'
                        ? {
                            transform: [
                              { translateY: hop.interpolate({ inputRange: waves.at, outputRange: waves.y }) },
                              { scaleX: hop.interpolate({ inputRange: waves.at, outputRange: waves.sx }) },
                              { scaleY: hop.interpolate({ inputRange: waves.at, outputRange: waves.sy }) },
                            ],
                          }
                        : {
                            transform: [
                              {
                                translateY: hop.interpolate({
                                  inputRange: [0, 0.14, 0.5, 0.86, 0.94, 1],
                                  outputRange: [0, 2, -(12 + 4 * flight.crossed), 0, 2, 0],
                                }),
                              },
                              { scaleX: hop.interpolate({ inputRange: [0, 0.14, 0.5, 0.86, 0.94, 1], outputRange: [1, 1.1, 0.95, 0.98, 1.1, 1] }) },
                              { scaleY: hop.interpolate({ inputRange: [0, 0.14, 0.5, 0.86, 0.94, 1], outputRange: [1, 0.9, 1.07, 1.03, 0.9, 1] }) },
                            ],
                          },
                    ]}
                  >
                    {spark(74)}
                    {mode === 'wave' ? ring(DISC) : null}
                    <Animated.View style={[styles.discCore, { backgroundColor: ui.c.accent, boxShadow: discShadow, transform: [{ scaleX: pulseX }, { scaleY: pulseY }] }]} />
                  </Animated.View>
                </Animated.View>
              </Animated.View>
            ) : null}

            {mode === 'drop' ? (
              <>
                {tabs.map((tab, i) =>
                  tab.home ? null : (
                    <Animated.View
                      key={tab.key}
                      pointerEvents="none"
                      style={[
                        styles.halo,
                        {
                          left: (xs[i] ?? 0) - 27,
                          backgroundColor: halo,
                          opacity: Animated.multiply(sel[i] as Animated.Value, fade),
                          transform: [{ scale: (sel[i] as Animated.Value).interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
                        },
                      ]}
                    />
                  ),
                )}
                <View pointerEvents="none" style={[styles.orb, { left: w / 2 - ORB / 2 }]}>
                  {spark(80)}
                  {ring(ORB)}
                  <Animated.View
                    style={[
                      styles.centre,
                      styles.orbHalo,
                      { borderColor: ui.c.accent, opacity: (sel[home] as Animated.Value).interpolate({ inputRange: [0, 1], outputRange: [0, 0.34] }) },
                    ]}
                  />
                  <Animated.View style={[styles.orbCore, { backgroundColor: ui.c.accent, boxShadow: discShadow, transform: [{ scaleX: pulseX }, { scaleY: pulseY }] }]}>
                    {homeTab ? <LineIcon name={homeTab.icon} size={ICON} color={ui.c.onAccent} filled /> : null}
                  </Animated.View>
                </View>
              </>
            ) : null}

            {mode === 'blend' ? (
              <>
                {/* قرصُ القسم — قرصُ الحاليّ وموجتُه و«X»ـه، أصغرَ من قرص الرئيسيّة؛ يخرج من تحته ويعود إليه */}
                <Animated.View pointerEvents="none" style={[styles.mini, { opacity: Animated.multiply(fade, awayOpacity), transform: [{ translateX: x }] }]}>
                  <Animated.View
                    style={[
                      styles.fill,
                      styles.middle,
                      {
                        transform: [
                          { translateY: hop.interpolate({ inputRange: waves.at, outputRange: waves.y }) },
                          { scaleX: hop.interpolate({ inputRange: waves.at, outputRange: waves.sx }) },
                          { scaleY: hop.interpolate({ inputRange: waves.at, outputRange: waves.sy }) },
                        ],
                      },
                    ]}
                  >
                    {homeBound ? null : spark(66)}
                    <Animated.View style={{ transform: [{ scale: awayScale }] }}>
                      <Animated.View
                        style={[styles.miniCore, { backgroundColor: ui.c.accent, boxShadow: discShadow, transform: [{ scaleX: tickX }, { scaleY: tickY }] }]}
                      />
                    </Animated.View>
                  </Animated.View>
                </Animated.View>
                {homeOrb(ORB, LIFT - 25)}
              </>
            ) : null}

            {mode === 'arch' ? (
              <>
                {/* الحبّةُ تنزلق داخل الشريط ممتدّةً كضوء، ثمّ تستقرّ بحلقة — وتذوب تحت قرص الرئيسيّة حين تُختار */}
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.puck,
                    {
                      opacity: Animated.multiply(fade, awayOpacity),
                      transform: [{ translateX: x }, { scaleX: hop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.3 + 0.22 * flight.crossed, 1] }) }],
                    },
                  ]}
                >
                  {homeBound ? null : ring(PUCK_H + 4)}
                  <Animated.View style={[styles.puckCore, { backgroundColor: ui.c.accent, transform: [{ scaleX: tickX }, { scaleY: tickY }] }]} />
                </Animated.View>
                {homeOrb(KNOB, LIFT - 21)}
              </>
            ) : null}

            {mode === 'track' ? (
              <>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.dash,
                    {
                      backgroundColor: ui.c.accent,
                      opacity: Animated.multiply(fade, (sel[home] as Animated.Value).interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
                      transform: [
                        { translateX: x },
                        { scaleX: hop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.8 + 1.2 * flight.crossed, 1] }) },
                      ],
                    },
                  ]}
                />
                <View pointerEvents="none" style={[styles.knob, { left: w / 2 - KNOB / 2 - 4, borderColor: ui.c.ground }]}>
                  {spark(78)}
                  {ring(KNOB)}
                  <Animated.View style={[styles.knobCore, { backgroundColor: ui.c.accent, transform: [{ scaleX: pulseX }, { scaleY: pulseY }] }]}>
                    {homeTab ? <LineIcon name={homeTab.icon} size={ICON} color={ui.c.onAccent} filled /> : null}
                  </Animated.View>
                </View>
              </>
            ) : null}

            {/* ── الأقسام ── */}
            {tabs.map((tab, i) => {
              const on = i === at;
              const mine = sel[i] as Animated.Value;
              const jolt = kick[i] as Animated.Value;
              const fixedHome = !travelling && tab.home === true;
              const lifts = travelling || mode === 'blend';
              const raised = fixedHome || (on && lifts);
              const swing = tab.icon === 'bell' || tab.icon === 'offers';
              const rise = travelling ? RISE : mode === 'blend' ? RISE_MINI : 0;
              // على القرص الصغير والحبّة تصغر الأيقونةُ قليلاً فلا تملؤهما
              const fit = mode === 'blend' || mode === 'arch' ? mine.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] }) : 1;
              // حيث للقسم قرصٌ برتقاليّ فأيقونتُه النشطة حبرٌ داكنٌ عليه؛ وفي «القطرة» و«المسار» برتقاليُّ النصّ
              const lit = onDisc ? ui.c.onAccent : ui.c.accentText;
              // **لونُ «الرئيسيّة» واحد**: برتقاليّةٌ حتى وهي غيرُ نشطة في «الموجة» — و«الحاليّ» كما هو اليوم
              const idle = tab.home && mode === 'wave' ? ui.c.accentText : ui.c.muted;
              return (
                <Pressable
                  key={tab.key}
                  testID={`tab-${tab.key}`}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.spoken ?? tab.label}
                  accessibilityState={{ selected: found === i }}
                  onPress={() => pick(i)}
                  onPressIn={() => press(i, true)}
                  onPressOut={() => press(i, false)}
                  hitSlop={{ top: raised ? 28 : 4, bottom: 8 }}
                  style={[styles.slot, { left: (xs[i] ?? 0) - slot / 2, width: slot }]}
                >
                  <Animated.View style={[styles.fill, { transform: [{ scale: squeeze[i] as Animated.Value }] }]}>
                    {fixedHome ? null : (
                      <Animated.View
                        style={[
                          styles.icon,
                          {
                            transform: [
                              { translateY: rise !== 0 ? mine.interpolate({ inputRange: [0, 1], outputRange: [0, rise] }) : 0 },
                              { scale: fit },
                              { scale: jolt.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [1, 1.2, 0.95, 1] }) },
                              {
                                rotate: swing
                                  ? jolt.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: ['0deg', '-14deg', '10deg', '-5deg', '0deg'] })
                                  : '0deg',
                              },
                            ],
                          },
                        ]}
                      >
                        {lifts && on ? (
                          <View pointerEvents="none" style={styles.burst}>
                            {ANGLES.map((angle) => (
                              <Animated.View
                                key={angle}
                                style={[
                                  styles.burstDash,
                                  {
                                    backgroundColor: ui.c.accent,
                                    opacity: jolt.interpolate({ inputRange: [0, 0.25, 0.7, 1], outputRange: [0, 1, 0.8, 0] }),
                                    transform: [
                                      { rotate: `${angle}deg` },
                                      { translateY: jolt.interpolate({ inputRange: [0, 1], outputRange: [-20, -36] }) },
                                      { scaleY: jolt.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 1.4, 0.4] }) },
                                    ],
                                  },
                                ]}
                              />
                            ))}
                          </View>
                        ) : null}
                        <Animated.View style={[styles.fill, { opacity: mine.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
                          <LineIcon name={tab.icon} size={ICON} color={idle} />
                        </Animated.View>
                        <Animated.View style={[styles.fill, { opacity: mine }]}>
                          <LineIcon name={tab.icon} size={ICON} color={lit} filled={tab.home === true} />
                        </Animated.View>
                        {tab.badge ? (
                          // العرضُ من طول النصّ — وإلا حُصر بعرض الأيقونة فصار «99+» «9…» (مقيسٌ على S21، 2068)
                          <View
                            style={[
                              styles.badge,
                              rtl ? styles.badgeRtl : styles.badgeLtr,
                              { width: Math.max(19, 13 + 7 * tab.badge.length), backgroundColor: ui.c.text, borderColor: surface },
                            ]}
                          >
                            <Txt v="tab" color={surface} numberOfLines={1} style={styles.badgeText}>
                              {tab.badge}
                            </Txt>
                          </View>
                        ) : null}
                      </Animated.View>
                    )}
                    <View style={styles.label}>
                      <Txt
                        v="tab"
                        center
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.72}
                        // في «الدمج» و«القوس» للقسم المختار قرصُه — فاسمُ الرئيسيّة يهدأ حين لا تكون هي المختارة، ولا يُقرأ اسمان مختارَين
                        color={on || (fixedHome && mode !== 'blend' && mode !== 'arch') ? ui.c.text : ui.c.muted}
                        style={on ? styles.labelOn : null}
                      >
                        {tab.label}
                      </Txt>
                    </View>
                  </Animated.View>
                </Pressable>
              );
            })}

            {mode === 'drop' ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.drop,
                  {
                    backgroundColor: ui.c.accent,
                    opacity: hop.interpolate({ inputRange: [0, 0.08, 0.85, 1], outputRange: [0, 1, 1, 0] }),
                    transform: [
                      { translateX: x },
                      { translateY: hop.interpolate({ inputRange: dropArc.at, outputRange: dropArc.y }) },
                      { scale: hop.interpolate({ inputRange: [0, 0.12, 0.8, 1], outputRange: [0.3, 1, 1, 0.2] }) },
                    ],
                  },
                ]}
              />
            ) : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

/** زرُّ تبديل الصيغ — صغيرٌ فوق طرف الشريط، **في النسخة التجريبيّة وحدَها** */
function LabSwitch({ current }: { current: BarVariant }) {
  const ui = useUi();
  const index = Math.max(0, BAR_VARIANTS.findIndex((entry) => entry.key === current));
  const entry = BAR_VARIANTS[index] ?? BAR_VARIANTS[0];
  const next = BAR_VARIANTS[(index + 1) % BAR_VARIANTS.length] ?? BAR_VARIANTS[0];
  if (!entry || !next) return null;
  const name = ui.pick(entry.ar, entry.fr);
  return (
    <Pressable
      testID="bar-lab"
      accessibilityRole="button"
      accessibilityLabel={ui.pick(`صيغة الشريط: ${name} — اضغط للتالية`, `Barre : ${name} — suivante`)}
      onPress={() => setBarVariant(next.key)}
      hitSlop={6}
      style={[styles.lab, { backgroundColor: ui.c.ink, borderColor: ui.c.inkBorder }]}
    >
      <LineIcon name="swap" size={15} color="#F3F4F6" />
      <Txt v="tab" color="#F3F4F6" numberOfLines={1}>
        {ui.pick(`الشريط ${index + 1}/${BAR_VARIANTS.length}: ${name}`, `Barre ${index + 1}/${BAR_VARIANTS.length} : ${name}`)}
      </Txt>
    </Pressable>
  );
}

/** ما تتركه الشاشةُ أسفلَها كي لا يغطّي الشريطُ (وقرصُه المرفوع) آخرَ ما فيها */
export function useBarClearance(): number {
  const insets = useSafeAreaInsets();
  return BAR_H + LIFT + Math.max(insets.bottom, space.lg) + space.md;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: SIDE },
  fadeOut: { position: 'absolute', left: 0, right: 0, height: 34 },
  backdrop: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  rim: { position: 'absolute', left: 0, right: 0, top: 0, height: 1 },
  glide: { position: 'absolute', left: -GLOW_W / 2, top: 0, width: GLOW_W, height: BAR_H },
  seat: { position: 'absolute', top: 0 },
  mini: { position: 'absolute', left: -MINI / 2, top: LIFT - 17, width: MINI, height: MINI, alignItems: 'center', justifyContent: 'center' },
  miniCore: { width: MINI, height: MINI, borderRadius: MINI / 2 },
  archBody: { borderRadius: 26 },
  hump: { position: 'absolute', top: LIFT - HUMP_H },
  puck: {
    position: 'absolute',
    left: -PUCK_W / 2,
    top: LIFT + ICON_TOP + ICON / 2 - PUCK_H / 2,
    width: PUCK_W,
    height: PUCK_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  puckCore: { width: PUCK_W, height: PUCK_H, borderRadius: PUCK_H / 2 },
  // **اتّجاهٌ ثابتٌ داخل الشريط**: المواضعُ تُحسب بالأرقام (ومعكوسةً في العربيّة) فلا يقلبها اتّجاهُ الصفحة مرّةً ثانية
  stage: { alignSelf: 'center', width: '100%', maxWidth: 560, height: LIFT + BAR_H, direction: 'ltr' },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  middle: { alignItems: 'center', justifyContent: 'center' },
  centre: { position: 'absolute', alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  capsule: { position: 'absolute', left: 0, right: 0, top: LIFT, height: BAR_H, borderRadius: BAR_H / 2, overflow: 'hidden' },
  slab: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth },
  disc: { position: 'absolute', left: -DISC / 2, top: LIFT - 19, width: DISC, height: DISC, alignItems: 'center', justifyContent: 'center' },
  discCore: { width: DISC, height: DISC, borderRadius: DISC / 2 },
  sparkArm: { position: 'absolute', height: 3, borderRadius: 2 },
  ring: { borderWidth: 2 },
  halo: { position: 'absolute', top: LIFT + ICON_TOP - 4, width: 54, height: ICON + 8, borderRadius: (ICON + 8) / 2 },
  orb: { position: 'absolute', top: LIFT - 25, width: ORB, height: ORB, alignItems: 'center', justifyContent: 'center' },
  orbCore: { width: ORB, height: ORB, borderRadius: ORB / 2, alignItems: 'center', justifyContent: 'center' },
  orbHalo: { width: ORB + 10, height: ORB + 10, borderRadius: (ORB + 10) / 2, borderWidth: 2 },
  knob: {
    position: 'absolute',
    top: LIFT - 20,
    width: KNOB + 8,
    height: KNOB + 8,
    borderRadius: (KNOB + 8) / 2,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  knobCore: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, alignItems: 'center', justifyContent: 'center' },
  // الشرطةُ على حافّة الشريط نفسِها — نصفُها فوقها ونصفُها فيها
  dash: { position: 'absolute', left: -DASH_W / 2, top: LIFT - 2, width: DASH_W, height: 4, borderRadius: 2 },
  drop: { position: 'absolute', left: -DROP / 2, top: LIFT + ICON_TOP + ICON / 2 - DROP / 2, width: DROP, height: DROP, borderRadius: DROP / 2 },
  slot: { position: 'absolute', top: LIFT, height: BAR_H },
  icon: { position: 'absolute', alignSelf: 'center', top: ICON_TOP, width: ICON, height: ICON },
  burst: { position: 'absolute', left: ICON / 2 - 1.5, top: ICON / 2 - 3, width: 3, height: 6 },
  burstDash: { position: 'absolute', left: 0, top: 0, width: 3, height: 6, borderRadius: 1.5 },
  badge: {
    position: 'absolute',
    top: -9,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 2,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // الشارةُ في طرف الأيقونة نحو نهاية السطر — فيبقى رأسُ «حسابي» ظاهراً في الاتّجاهين
  badgeLtr: { left: 15 },
  badgeRtl: { right: 15 },
  badgeText: { fontSize: 9.5, lineHeight: 13 },
  label: { position: 'absolute', left: 1, right: 1, top: LABEL_TOP, alignItems: 'center' },
  labelOn: { fontFamily: fonts.bold },
  lab: {
    position: 'absolute',
    left: SIDE,
    top: 6,
    height: 32,
    paddingHorizontal: space.lg,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
});
