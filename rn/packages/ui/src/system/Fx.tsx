// **تأثيراتُ المركبة** — الأربعةُ والعشرون التي في التطبيق الحاليّ (`taxo2/Fx.tsx` و`fx.css`) بمفاتيحها وألوانها وأزمنتها.
//
// **شرطُ المالك كما هو**: خفيفةٌ على الهاتف والبطارية — فالحركةُ بالتكبير والشفافيّة والدوران وحدَها، ويحملها الجهازُ نفسُه لا
// شيفرةُ الشاشة (`useNativeDriver`). **حلقةٌ حول السيارة لا بقعةٌ فوقها**: المركزُ شفّافٌ في كلِّ تأثير. **وتقف مع «تقليل الحركة»**
// صورةً ساكنة.
//
// والألوانُ ألوانُ الفئات: نادرة سماويّ · ممتازة بنفسجيّ · ذهبية ذهبيّ · المؤسِّس برتقاليّ وشمبانيا — وتغمق درجةً في الفاتح.

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, type ImageSourcePropType, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useUi } from './theme';

export type FxKey =
  | 'pulse' | 'ripple' | 'orbit'
  | 'glow' | 'halo' | 'prism'
  | 'trail' | 'sparkle' | 'comet'
  | 'founder' | 'crest' | 'dawn'
  | 'radar' | 'beacon' | 'brackets'
  | 'aurora' | 'neon' | 'vortex'
  | 'crown' | 'meteor' | 'spotlight'
  | 'starburst' | 'laurel' | 'fireworks';

interface Palette {
  sky: string;
  violet: string;
  gold: string;
  orange: string;
  champagne: string;
}

const LIGHT: Palette = { sky: '#0ea5e9', violet: '#8b5cf6', gold: '#d99a14', orange: '#f05a28', champagne: '#c9a95c' };
const DARK: Palette = { sky: '#38bdf8', violet: '#a78bfa', gold: '#f2c14e', orange: '#f05a28', champagne: '#e9d7a6' };
// ثابتةٌ في الوضعَين كما في الأصل — ألوانُ التدرّجات والأقواس الشفّافة
const VIOLET = '#a78bfa';
const SKY = '#38bdf8';
const GOLD = '#f2c14e';

interface PartProps {
  s: number;
  c: Palette;
  still: boolean;
}

const FILL = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } as const;
const EASE_OUT = Easing.out(Easing.quad);
const EASE_WAVE = Easing.bezier(0.2, 0.6, 0.3, 1);
const EASE_SWIRL = Easing.bezier(0.4, 0, 0.7, 1);
const STEPS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (alive) setReduce(on);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/** دورةٌ من 0 إلى 1 تتكرّر — وساكنةً تقف عند `rest` */
function useLoop(ms: number, still: boolean, opts: { delay?: number; easing?: (t: number) => number; rest?: number } = {}): Animated.Value {
  const { delay = 0, easing = Easing.linear, rest = 0.5 } = opts;
  const value = useRef(new Animated.Value(still ? rest : 0)).current;
  useEffect(() => {
    if (still) {
      value.setValue(rest);
      return undefined;
    }
    value.setValue(0);
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration: ms, easing, useNativeDriver: true }));
    const run = delay > 0 ? Animated.sequence([Animated.delay(delay), loop]) : loop;
    run.start();
    return () => run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, ms, delay, rest]);
  return value;
}

const keys = (v: Animated.Value, input: number[], output: number[]) => v.interpolate({ inputRange: input, outputRange: output });
const ramp = (v: Animated.Value, from: number, to: number) => keys(v, [0, 1], [from, to]);
/** ذهابٌ وإيابٌ ناعم (من `from` إلى `to` ثمّ يعود) في دورةٍ واحدة */
const swing = (v: Animated.Value, from: number, to: number) =>
  keys(
    v,
    STEPS,
    STEPS.map((t) => from + ((to - from) * (1 - Math.cos(2 * Math.PI * t))) / 2),
  );
const turn = (v: Animated.Value, from = 0, to = 360) => v.interpolate({ inputRange: [0, 1], outputRange: [`${from}deg`, `${to}deg`] });

function circle(s: number, inset: number): ViewStyle {
  const d = s * (1 - 2 * inset);
  return { position: 'absolute', top: s * inset, left: s * inset, width: d, height: d, borderRadius: d / 2 };
}

/** نقطةٌ على محيط دائرةٍ مركزُها وسطُ المربّع — الزاويةُ بدرجات الرسم (0 يميناً، 90 أسفل) */
function at(s: number, r: number, deg: number): string {
  const rad = (deg * Math.PI) / 180;
  return `${(s / 2 + r * Math.cos(rad)).toFixed(2)} ${(s / 2 + r * Math.sin(rad)).toFixed(2)}`;
}
function arc(s: number, r: number, from: number, to: number): string {
  return `M${at(s, r, from)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(s, r, to)}`;
}

function Canvas({ s, children }: { s: number; children: ReactNode }) {
  return (
    <Svg width={s} height={s} viewBox={`0 0 ${s} ${s}`}>
      {children}
    </Svg>
  );
}

function Dot({ size, color, ring }: { size: number; color: string; ring?: string }) {
  const pad = ring ? 2 : 0;
  return (
    <View style={{ width: size + pad * 2, height: size + pad * 2, borderRadius: size, backgroundColor: ring ?? 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
    </View>
  );
}

function Pulse({ s, c, still }: PartProps) {
  const a = useLoop(1800, still, { easing: EASE_OUT, rest: 0.6 });
  const b = useLoop(1800, still, { easing: EASE_OUT, delay: 900, rest: 0.25 });
  return (
    <>
      {[a, b].map((v, i) => (
        <Animated.View key={i} style={[circle(s, 0), { borderWidth: 3, borderColor: c.sky, opacity: ramp(v, 0.85, 0), transform: [{ scale: ramp(v, 0.55, 1.35) }] }]} />
      ))}
    </>
  );
}

function Ripple({ s, c, still }: PartProps) {
  const v = useLoop(2600, still, { easing: EASE_WAVE, rest: 0.45 });
  return (
    <>
      <Animated.View style={[circle(s, 0), { borderWidth: 1.5, borderColor: c.sky, opacity: ramp(v, 0.9, 0), transform: [{ scale: ramp(v, 0.4, 1.5) }] }]} />
      <View style={[circle(s, 0.22), { borderWidth: 1, borderColor: c.sky, opacity: 0.35 }]} />
    </>
  );
}

function Orbit({ s, c, still }: PartProps) {
  const v = useLoop(3000, still, { rest: 0.12 });
  return (
    <>
      <Canvas s={s}>
        <Circle cx={s / 2} cy={s / 2} r={s * 0.44 - 0.5} stroke={c.sky} strokeWidth={1} strokeDasharray="4 3" opacity={0.4} fill="none" />
      </Canvas>
      <Animated.View style={[FILL, { transform: [{ rotate: turn(v) }] }]}>
        <View style={{ position: 'absolute', left: s / 2 - 6.5, top: s * 0.03 - 2 }}>
          <Dot size={9} color={c.sky} ring="rgba(255,255,255,0.85)" />
        </View>
      </Animated.View>
    </>
  );
}

function Bloom({ s, v, stops }: { s: number; v: Animated.Value; stops: { at: number; color: string; alpha: number }[] }) {
  return (
    <Animated.View style={[FILL, { opacity: swing(v, 0.4, 0.85), transform: [{ scale: swing(v, 0.92, 1.05) }] }]}>
      <Canvas s={s}>
        <Defs>
          <RadialGradient id="bloom" cx={s / 2} cy={s / 2} r={s * 0.707} gradientUnits="userSpaceOnUse">
            {stops.map((stop) => (
              <Stop key={stop.at} offset={stop.at} stopColor={stop.color} stopOpacity={stop.alpha} />
            ))}
          </RadialGradient>
        </Defs>
        <Circle cx={s / 2} cy={s / 2} r={s / 2} fill="url(#bloom)" />
      </Canvas>
    </Animated.View>
  );
}

function Glow({ s, still }: PartProps) {
  const v = useLoop(2400, still, { rest: 0.3 });
  return (
    <Bloom
      s={s}
      v={v}
      stops={[
        { at: 0.28, color: VIOLET, alpha: 0 },
        { at: 0.46, color: VIOLET, alpha: 0.7 },
        { at: 0.7, color: VIOLET, alpha: 0 },
      ]}
    />
  );
}

function Founder({ s, still }: PartProps) {
  const v = useLoop(2400, still, { rest: 0.3 });
  return (
    <Bloom
      s={s}
      v={v}
      stops={[
        { at: 0.26, color: '#f05a28', alpha: 0 },
        { at: 0.44, color: '#f05a28', alpha: 0.7 },
        { at: 0.58, color: GOLD, alpha: 0.3 },
        { at: 0.72, color: GOLD, alpha: 0 },
      ]}
    />
  );
}

function Halo({ s, c, still }: PartProps) {
  const v = useLoop(4000, still, { rest: 0.1 });
  const r = s * 0.46 - 1.5;
  return (
    <>
      <Animated.View style={[FILL, { transform: [{ rotate: turn(v) }] }]}>
        <Canvas s={s}>
          <Path d={arc(s, r, -135, -45)} stroke={c.violet} strokeWidth={3} strokeLinecap="round" fill="none" />
          <Path d={arc(s, r, -45, 45)} stroke={VIOLET} strokeOpacity={0.45} strokeWidth={3} strokeLinecap="round" fill="none" />
        </Canvas>
      </Animated.View>
      <View style={[circle(s, 0.04), { borderWidth: 1, borderColor: c.violet, opacity: 0.25 }]} />
    </>
  );
}

function Prism({ s, c, still }: PartProps) {
  const spin = useLoop(3200, still, { rest: 0.1 });
  const a = useLoop(1600, still, { rest: 0.5 });
  const b = useLoop(1600, still, { delay: 800, rest: 0.5 });
  return (
    <>
      <Animated.View style={[FILL, { opacity: swing(a, 0.35, 1), transform: [{ rotate: turn(spin) }] }]}>
        <Canvas s={s}>
          <Path d={arc(s, s * 0.48 - 1.25, -135, -45)} stroke={c.violet} strokeWidth={2.5} strokeLinecap="round" fill="none" />
        </Canvas>
      </Animated.View>
      <Animated.View style={[FILL, { opacity: swing(b, 0.35, 1), transform: [{ rotate: turn(spin, 0, -360) }] }]}>
        <Canvas s={s}>
          <Path d={arc(s, s * 0.38 - 1.25, 45, 135)} stroke={c.sky} strokeWidth={2.5} strokeLinecap="round" fill="none" />
        </Canvas>
      </Animated.View>
    </>
  );
}

function TrailDot({ s, c, still, delay, rest }: PartProps & { delay: number; rest: number }) {
  const v = useLoop(1200, still, { delay, rest });
  const far = Math.min(40, s * 0.5);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: s / 2 - 5,
        top: s * 0.62,
        opacity: keys(v, [0, 0.3, 1], [0, 0.9, 0]),
        transform: [{ translateY: ramp(v, -4, far) }, { scale: ramp(v, 1, 0.4) }],
      }}
    >
      <Dot size={10} color={c.gold} />
    </Animated.View>
  );
}

function Trail(p: PartProps) {
  return (
    <>
      <TrailDot {...p} delay={0} rest={0.15} />
      <TrailDot {...p} delay={400} rest={0.4} />
      <TrailDot {...p} delay={800} rest={0.65} />
    </>
  );
}

function Shape({ w, h, points, color }: { w: number; h: number; points: string; color: string }) {
  return (
    <Svg width={w} height={h} viewBox="0 0 100 100" preserveAspectRatio="none">
      <Polygon points={points} fill={color} />
    </Svg>
  );
}

const STAR = '50,0 62,38 100,50 62,62 50,100 38,62 0,50 38,38';
const GEM = '50,0 100,45 50,100 0,45';

function Twinkle({ s, c, still, delay, x, y }: PartProps & { delay: number; x: number; y: number }) {
  const v = useLoop(1600, still, { delay, rest: 0.4 });
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: s * x - 4,
        top: s * y - 4,
        opacity: keys(v, [0, 0.45, 1], [0, 1, 0]),
        transform: [{ scale: keys(v, [0, 0.45, 1], [0.3, 1.15, 0.3]) }, { rotate: v.interpolate({ inputRange: [0, 0.45, 1], outputRange: ['0deg', '45deg', '0deg'] }) }],
      }}
    >
      <Shape w={8} h={8} points={STAR} color={c.gold} />
    </Animated.View>
  );
}

function Sparkle(p: PartProps) {
  return (
    <>
      <Twinkle {...p} delay={0} x={0.12} y={0.18} />
      <Twinkle {...p} delay={400} x={0.88} y={0.3} />
      <Twinkle {...p} delay={800} x={0.82} y={0.84} />
      <Twinkle {...p} delay={1200} x={0.16} y={0.76} />
    </>
  );
}

function Comet({ s, c, still }: PartProps) {
  const v = useLoop(1400, still, { rest: 0.3 });
  const w = s * 0.14;
  const h = s * 0.52;
  return (
    <>
      <Animated.View
        style={{ position: 'absolute', left: s / 2 - w / 2, top: s * 0.56, width: w, height: h, transformOrigin: 'top', opacity: swing(v, 0.6, 1), transform: [{ scaleY: swing(v, 0.75, 1.1) }] }}
      >
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id="tail" x1="0" y1="0" x2="0" y2="1">
              <Stop offset={0} stopColor={c.gold} stopOpacity={1} />
              <Stop offset={1} stopColor={GOLD} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} rx={w / 2} fill="url(#tail)" />
        </Svg>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: s / 2 - 3, top: s * 0.58, opacity: swing(v, 0.35, 1) }}>
        <Dot size={6} color="#fff7dc" />
      </Animated.View>
    </>
  );
}

function Crest({ s, c, still }: PartProps) {
  const spin = useLoop(6000, still, { rest: 0 });
  const v = useLoop(2400, still, { rest: 0.3 });
  return (
    <>
      <Animated.View style={[FILL, { transform: [{ rotate: turn(spin) }] }]}>
        <Canvas s={s}>
          <Circle cx={s / 2} cy={s / 2} r={s * 0.48 - 1.25} stroke={c.champagne} strokeWidth={2.5} strokeDasharray="0.1 5.2" strokeLinecap="round" fill="none" />
        </Canvas>
      </Animated.View>
      <Animated.View style={[circle(s, 0.16), { borderWidth: 2, borderColor: c.orange, opacity: swing(v, 0.4, 0.85), transform: [{ scale: swing(v, 0.92, 1.05) }] }]} />
    </>
  );
}

function Dawn({ s, c, still }: PartProps) {
  const spin = useLoop(14000, still, { rest: 0 });
  const v = useLoop(2800, still, { rest: 0.3 });
  const r = s / 2;
  const rays = Array.from({ length: 12 }, (_, i) => {
    const from = i * 30 - 90;
    return `M${s / 2} ${s / 2}L${at(s, r, from)}A${r} ${r} 0 0 1 ${at(s, r, from + 7)}Z`;
  }).join('');
  return (
    <>
      <Animated.View style={[FILL, { transform: [{ rotate: turn(spin) }] }]}>
        <Canvas s={s}>
          <Defs>
            <RadialGradient id="rays" cx={s / 2} cy={s / 2} r={s * 0.707} gradientUnits="userSpaceOnUse">
              <Stop offset={0.32} stopColor="#f05a28" stopOpacity={0} />
              <Stop offset={0.44} stopColor="#f05a28" stopOpacity={0.55} />
              <Stop offset={0.7} stopColor="#f05a28" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Path d={rays} fill="url(#rays)" />
        </Canvas>
      </Animated.View>
      <Animated.View style={[circle(s, 0.22), { borderWidth: 2, borderColor: c.gold, opacity: swing(v, 0.35, 1) }]} />
    </>
  );
}

function Radar({ s, c, still }: PartProps) {
  const spin = useLoop(2200, still, { rest: 0.1 });
  const inner = s * 0.2545;
  const outer = s * 0.495;
  return (
    <>
      <Animated.View style={[FILL, { transform: [{ rotate: turn(spin) }] }]}>
        <Canvas s={s}>
          {Array.from({ length: 8 }, (_, i) => {
            const from = 190 + i * 10;
            const to = from + 10.4;
            return (
              <Path
                key={i}
                d={`M${at(s, outer, from)}A${outer} ${outer} 0 0 1 ${at(s, outer, to)}L${at(s, inner, to)}A${inner} ${inner} 0 0 0 ${at(s, inner, from)}Z`}
                fill={SKY}
                fillOpacity={(0.75 * (i + 1)) / 8}
              />
            );
          })}
        </Canvas>
      </Animated.View>
      <View style={[circle(s, 0.15), { borderWidth: 1, borderColor: c.sky, opacity: 0.45 }]} />
    </>
  );
}

function Flash({ s, c, still, delay, x, y }: PartProps & { delay: number; x: number; y: number }) {
  const v = useLoop(1600, still, { delay, rest: 0.25 });
  return (
    <Animated.View style={{ position: 'absolute', left: s * x - 6.5, top: s * y - 6.5, opacity: keys(v, [0, 0.3, 1], [0.2, 1, 0.2]), transform: [{ scale: keys(v, [0, 0.3, 1], [0.8, 1.2, 0.8]) }] }}>
      <Dot size={9} color={c.sky} ring="rgba(255,255,255,0.8)" />
    </Animated.View>
  );
}

function Beacon(p: PartProps) {
  return (
    <>
      <Flash {...p} delay={0} x={0.5} y={0.06} />
      <Flash {...p} delay={400} x={0.94} y={0.5} />
      <Flash {...p} delay={800} x={0.5} y={0.94} />
      <Flash {...p} delay={1200} x={0.06} y={0.5} />
    </>
  );
}

function Brackets({ s, c, still }: PartProps) {
  const v = useLoop(2000, still, { rest: 0.5 });
  const side = s * 0.22;
  const edge = s * 0.08;
  const base: ViewStyle = { position: 'absolute', width: side, height: side, borderColor: c.sky };
  return (
    <Animated.View style={[FILL, { opacity: swing(v, 0.6, 1), transform: [{ scale: swing(v, 1.08, 0.94) }] }]}>
      <View style={[base, { left: edge, top: edge, borderLeftWidth: 3, borderTopWidth: 3, borderTopLeftRadius: 6 }]} />
      <View style={[base, { right: edge, top: edge, borderRightWidth: 3, borderTopWidth: 3, borderTopRightRadius: 6 }]} />
      <View style={[base, { right: edge, bottom: edge, borderRightWidth: 3, borderBottomWidth: 3, borderBottomRightRadius: 6 }]} />
      <View style={[base, { left: edge, bottom: edge, borderLeftWidth: 3, borderBottomWidth: 3, borderBottomLeftRadius: 6 }]} />
    </Animated.View>
  );
}

function Aurora({ s, still }: PartProps) {
  const a = useLoop(5000, still, { rest: 0.1 });
  const b = useLoop(6500, still, { rest: 0.1 });
  return (
    <>
      <Animated.View style={[FILL, { transform: [{ rotate: turn(a) }] }]}>
        <Canvas s={s}>
          <Path d={arc(s, s * 0.5 - 2.5, -135, -45)} stroke={VIOLET} strokeOpacity={0.75} strokeWidth={5} fill="none" />
          <Path d={arc(s, s * 0.5 - 2.5, 135, 225)} stroke={VIOLET} strokeOpacity={0.3} strokeWidth={5} fill="none" />
        </Canvas>
      </Animated.View>
      <Animated.View style={[FILL, { transform: [{ rotate: turn(b, 0, -360) }] }]}>
        <Canvas s={s}>
          <Path d={arc(s, s * 0.41 - 2.5, 45, 135)} stroke={SKY} strokeOpacity={0.65} strokeWidth={5} fill="none" />
          <Path d={arc(s, s * 0.41 - 2.5, -45, 45)} stroke={SKY} strokeOpacity={0.25} strokeWidth={5} fill="none" />
        </Canvas>
      </Animated.View>
    </>
  );
}

function Neon({ s, c, still }: PartProps) {
  const v = useLoop(2000, still, { rest: 0.3 });
  const w = s * 0.46;
  const h = s * 0.82;
  const x = s * 0.27;
  const y = s * 0.09;
  return (
    <Animated.View style={[FILL, { opacity: swing(v, 0.4, 0.85), transform: [{ scale: swing(v, 0.92, 1.05) }] }]}>
      <Canvas s={s}>
        <Rect x={x - 1.5} y={y - 1.5} width={w + 3} height={h + 3} rx={w * 0.34 + 1.5} ry={h * 0.22 + 1.5} stroke={VIOLET} strokeOpacity={0.22} strokeWidth={3} fill="none" />
        <Rect x={x + 1.25} y={y + 1.25} width={w - 2.5} height={h - 2.5} rx={w * 0.34} ry={h * 0.22} stroke={c.violet} strokeWidth={2.5} fill="none" />
      </Canvas>
    </Animated.View>
  );
}

function Swirl({ s, c, still, delay, rest }: PartProps & { delay: number; rest: number }) {
  const v = useLoop(2400, still, { delay, easing: EASE_SWIRL, rest });
  return (
    <Animated.View style={[FILL, { opacity: keys(v, [0, 0.15, 1], [0, 1, 0]), transform: [{ rotate: turn(v, 0, 300) }, { scale: ramp(v, 1, 0.45) }] }]}>
      <View style={{ position: 'absolute', left: s / 2 - 4, top: 0 }}>
        <Dot size={8} color={c.violet} />
      </View>
    </Animated.View>
  );
}

function Vortex(p: PartProps) {
  return (
    <>
      <Swirl {...p} delay={0} rest={0.15} />
      <Swirl {...p} delay={800} rest={0.45} />
      <Swirl {...p} delay={1600} rest={0.7} />
    </>
  );
}

function Gem({ s, c, still, delay, x, y }: PartProps & { delay: number; x: number; y: number }) {
  const v = useLoop(2000, still, { delay, rest: 0.25 });
  return (
    <Animated.View style={{ position: 'absolute', left: s * x - 4.5, top: s * y - 5.5, opacity: keys(v, [0, 0.3, 1], [0.35, 1, 0.35]), transform: [{ scale: keys(v, [0, 0.3, 1], [0.85, 1.2, 0.85]) }] }}>
      <Shape w={9} h={11} points={GEM} color={c.gold} />
    </Animated.View>
  );
}

function Crown(p: PartProps) {
  return (
    <>
      <Gem {...p} delay={0} x={0.22} y={0.16} />
      <Gem {...p} delay={200} x={0.35} y={0.07} />
      <Gem {...p} delay={400} x={0.5} y={0.03} />
      <Gem {...p} delay={600} x={0.65} y={0.07} />
      <Gem {...p} delay={800} x={0.78} y={0.16} />
    </>
  );
}

function Streak({ w, color, flip }: { w: number; color: string; flip?: boolean }) {
  return (
    <Svg width={w} height={3}>
      <Defs>
        <LinearGradient id="streak" x1={flip ? '0' : '1'} y1="0" x2={flip ? '1' : '0'} y2="0">
          <Stop offset={0} stopColor={color} stopOpacity={1} />
          <Stop offset={1} stopColor={GOLD} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={3} rx={1.5} fill="url(#streak)" />
    </Svg>
  );
}

function Meteor({ s, c, still }: PartProps) {
  const a = useLoop(2600, still, { rest: 0.1 });
  const b = useLoop(3400, still, { rest: 0.4 });
  const w = s * 0.34;
  return (
    <>
      <Animated.View style={[FILL, { transform: [{ rotate: turn(a) }] }]}>
        <View style={{ position: 'absolute', left: s / 2, top: s * 0.01 }}>
          <Streak w={w} color={c.gold} />
        </View>
      </Animated.View>
      <Animated.View style={[FILL, { transform: [{ rotate: turn(b, 0, -360) }] }]}>
        <View style={{ position: 'absolute', left: s * 0.16, bottom: s * 0.08 }}>
          <Streak w={w} color={c.gold} flip />
        </View>
      </Animated.View>
    </>
  );
}

function Beam({ s, still, delay, x }: PartProps & { delay: number; x: number }) {
  const v = useLoop(1800, still, { delay, rest: 0.3 });
  const w = s * 0.22;
  const h = s * 0.3;
  return (
    <Animated.View style={{ position: 'absolute', left: s * x, top: -s * 0.06, width: w, height: h, transformOrigin: 'bottom', opacity: swing(v, 0.35, 1), transform: [{ scaleY: swing(v, 0.85, 1.05) }] }}>
      <Svg width={w} height={h} viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="beam" x1="0" y1="1" x2="0" y2="0">
            <Stop offset={0} stopColor={GOLD} stopOpacity={0.75} />
            <Stop offset={1} stopColor={GOLD} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Polygon points="30,100 70,100 100,0 0,0" fill="url(#beam)" />
      </Svg>
    </Animated.View>
  );
}

function Spotlight(p: PartProps) {
  return (
    <>
      <Beam {...p} delay={0} x={0.28} />
      <Beam {...p} delay={900} x={0.5} />
    </>
  );
}

function Starburst({ s, c, still }: PartProps) {
  const v = useLoop(9000, still, { rest: 0 });
  const box: ViewStyle = { position: 'absolute', top: s * 0.15, left: s * 0.15, width: s * 0.7, height: s * 0.7, borderWidth: 2.5, borderRadius: 4 };
  return (
    <>
      <Animated.View style={[box, { borderColor: c.champagne, transform: [{ rotate: turn(v) }] }]} />
      <Animated.View style={[box, { borderColor: c.orange, transform: [{ rotate: turn(v, 45, 405) }] }]} />
    </>
  );
}

function Laurel({ s, c, still }: PartProps) {
  const v = useLoop(3000, still, { rest: 0.25 });
  const r = s * 0.48 - 2;
  const half = (from: number, to: number) => (
    <Canvas s={s}>
      <Path d={arc(s, r, from, to)} stroke={c.champagne} strokeWidth={4} strokeDasharray="0.1 7.4" strokeLinecap="round" fill="none" />
    </Canvas>
  );
  return (
    <>
      <Animated.View style={[FILL, { transform: [{ rotate: v.interpolate({ inputRange: STEPS, outputRange: STEPS.map((t) => `${-4 + 4 * (1 - Math.cos(2 * Math.PI * t))}deg`) }) }] }]}>{half(95, 232)}</Animated.View>
      <Animated.View style={[FILL, { transform: [{ rotate: v.interpolate({ inputRange: STEPS, outputRange: STEPS.map((t) => `${-4 + 4 * (1 - Math.cos(2 * Math.PI * t))}deg`) }) }] }]}>{half(308, 445)}</Animated.View>
      <View style={{ position: 'absolute', left: s / 2 - 5, bottom: 0 }}>
        <Dot size={10} color={c.orange} />
      </View>
    </>
  );
}

function Burst({ s, c, still, delay, x, y }: PartProps & { delay: number; x: number; y: number }) {
  const v = useLoop(2100, still, { delay, easing: EASE_OUT, rest: 0.5 });
  const sparks: [number, number, string][] = [
    [0, 0, c.gold],
    [0, -9, c.gold],
    [0, 9, c.gold],
    [-9, 0, c.orange],
    [9, 0, c.orange],
    [-6, -6, c.champagne],
    [6, 6, c.champagne],
    [6, -6, c.orange],
    [-6, 6, c.gold],
  ];
  return (
    <Animated.View
      style={{ position: 'absolute', left: s * x - 11, top: s * y - 11, width: 22, height: 22, opacity: keys(v, [0, 0.15, 0.7, 1], [0, 1, 0.8, 0]), transform: [{ scale: keys(v, [0, 0.7, 1], [0.2, 1.6, 1.9]) }] }}
    >
      {sparks.map(([dx, dy, color], i) => (
        <View key={i} style={{ position: 'absolute', left: 9 + dx, top: 9 + dy, width: 4, height: 4, borderRadius: 2, backgroundColor: color }} />
      ))}
    </Animated.View>
  );
}

function Fireworks(p: PartProps) {
  return (
    <>
      <Burst {...p} delay={0} x={0.18} y={0.18} />
      <Burst {...p} delay={700} x={0.84} y={0.3} />
      <Burst {...p} delay={1400} x={0.3} y={0.86} />
    </>
  );
}

const PARTS: Record<FxKey, (p: PartProps) => ReactNode> = {
  pulse: Pulse,
  ripple: Ripple,
  orbit: Orbit,
  glow: Glow,
  halo: Halo,
  prism: Prism,
  trail: Trail,
  sparkle: Sparkle,
  comet: Comet,
  founder: Founder,
  crest: Crest,
  dawn: Dawn,
  radar: Radar,
  beacon: Beacon,
  brackets: Brackets,
  aurora: Aurora,
  neon: Neon,
  vortex: Vortex,
  crown: Crown,
  meteor: Meteor,
  spotlight: Spotlight,
  starburst: Starburst,
  laurel: Laurel,
  fireworks: Fireworks,
};

export function isFxKey(value: unknown): value is FxKey {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PARTS, value);
}

interface FxProps {
  /** مفتاحُ التأثير كما يصل من الخادم (`map_effect`) — وما ليس تأثيراً معروفاً لا يُرسم */
  effect: string | null | undefined;
  /** ضلعُ مربّع التأثير — ١٫٧ من مقاس السيارة كما في الأصل */
  size: number;
  /** ساكنٌ بلا حركة (ومع «تقليل الحركة» يسكن وحدَه) */
  still?: boolean;
}

/** التأثيرُ وحدَه — مربّعٌ يوضع مركزُه على مركز السيارة */
export function Fx({ effect, size, still }: FxProps) {
  const ui = useUi();
  const reduce = useReduceMotion();
  if (!isFxKey(effect)) return null;
  const Part = PARTS[effect];
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <Part s={size} c={ui.scheme === 'dark' ? DARK : LIGHT} still={Boolean(still) || reduce} />
    </View>
  );
}

interface FxSwatchProps {
  effect: string | null | undefined;
  /** سيارةُ الكابتن من فوق (مركبتُه المفعَّلة) — وبلا صورةٍ تُرسم سيارةُ هويّةٍ مبسّطة */
  car?: ImageSourcePropType | null;
  size?: number;
  still?: boolean;
  testID?: string;
}

/** **التأثيرُ حول سيارة** — ما يراه الكابتن في المتجر قبل أن يقتني: سيارتُه في الوسط والتأثيرُ حولها يتحرّك */
export function FxSwatch({ effect, car, size = 72, still, testID }: FxSwatchProps) {
  const ui = useUi();
  const carPx = Math.round(size / 1.9);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[FILL, { alignItems: 'center', justifyContent: 'center' }]}>
        <Fx effect={effect} size={Math.round(carPx * 1.7)} still={still} />
      </View>
      {car ? (
        <Image source={car} resizeMode="contain" style={{ width: carPx, height: carPx }} />
      ) : (
        <View style={{ width: carPx * 0.42, height: carPx * 0.78, borderRadius: carPx * 0.2, backgroundColor: ui.c.text, opacity: 0.85 }} />
      )}
    </View>
  );
}
