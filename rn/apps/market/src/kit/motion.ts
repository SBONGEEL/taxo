import { useEffect, useState } from 'react';
import { AccessibilityInfo, Easing } from 'react-native';

/** `--ez` */
export const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
/** يتجاوز قليلاً ويستقرّ — الطبقُ والعلامة */
export const SPRING = Easing.bezier(0.3, 1.35, 0.5, 1);

/** «تقليلُ الحركة» في إعدادات الهاتف — يوقفها كلَّها (شرطُ المالك) */
export function useStill(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (live) setStill(value);
    });
    const held = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => {
      live = false;
      held.remove();
    };
  }, []);
  return still;
}
