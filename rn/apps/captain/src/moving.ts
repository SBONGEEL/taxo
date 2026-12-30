// **أالسيّارةُ تتحرّك؟** — لسلامة الكابتن في لعبة القيادة (`game.ts`). حسابٌ وحدَه، بلا شاشةٍ ولا هاتف، فيُجرَّب وحدَه.
//
// السرعةُ ما يقوله الهاتف؛ **وما لا يقولها** (أو يقول صفراً وهو يمشي) تُحسب من المسافة بين التقاطَين دقيقَين. وفوق متر ونصفٍ على الدقّة لا يُحسب:
// التقاطٌ داخل مبنى يقفز مئاتِ الأمتار وصاحبُه جالس. **ومرّتان متتاليتان** قبل أن يُقال «تتحرّك».

/** م/ث — ٩ كم/س: فوقها سيرٌ بسيّارةٍ لا وقوفٌ ولا مشي */
export const MOVING = 2.5;
/** التقاطٌ أسوأُ من هذا بالأمتار لا تُحسب منه سرعة */
export const EXACT = 35;

export interface SpeedFix {
  lat: number;
  lng: number;
  speed: number | null;
  accuracy: number;
  /** ملّي ثانية */
  at: number;
}

const metersOf = (a: SpeedFix, b: SpeedFix) => {
  const k = Math.PI / 180;
  const y = (b.lat - a.lat) * k;
  const x = (b.lng - a.lng) * k * Math.cos(((a.lat + b.lat) / 2) * k);
  return Math.hypot(x, y) * 6_371_000;
};

/** يُغذّى بكلِّ التقاط ويقول أتتحرّك الآن */
export function motionWatch(): (fix: SpeedFix) => boolean {
  let last: SpeedFix | null = null;
  let fast = 0;
  return (fix) => {
    // وسرعةٌ يقولها التقاطٌ رديءٌ لا تُصدَّق وحدَها — كانت تُغلق اللعبةَ على جالسٍ في بيته
    let speed = fix.accuracy <= EXACT ? (fix.speed ?? 0) : 0;
    if (last && fix.accuracy <= EXACT && last.accuracy <= EXACT) {
      const seconds = (fix.at - last.at) / 1000;
      const gone = metersOf(last, fix) - (fix.accuracy + last.accuracy) / 2;
      if (seconds >= 1 && seconds <= 30 && gone > 0) speed = Math.max(speed, gone / seconds);
    }
    last = fix;
    fast = speed > MOVING ? fast + 1 : 0;
    return fast >= 2;
  };
}
