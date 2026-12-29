// **متى تُفتح لعبةُ القيادة للكابتن** (أمرُ المالك ٢٨/١٢ السابعَ عشر، ثانياً ٥): «لا تُفتح للكابتن أثناء رحلة أو والسيارة تتحرك».
//
// قبل الفتح يُسأل الهاتفُ عن سرعته، وما دامت مفتوحةً تُراقَب: متران ونصفٌ في الثانية (٩ كم/س) مرّتين ⇐ تُغلق وحدَها ويُقال لماذا.

import { useCallback, useEffect, useState } from 'react';

import { presentNotice } from '@/components/PushNotices';

import { pick } from './owner-texts';

/** م/ث — فوقها سيرٌ بسيّارةٍ لا وقوفٌ ولا مشي */
const MOVING = 2.5;

const say = () =>
  presentNotice({
    title: pick('اللعبة وأنت متوقف فقط', 'Le jeu, uniquement à l’arrêt'),
    body: pick('السيارة تتحرك الآن. العب حين تقف.', 'La voiture roule. Jouez quand vous êtes arrêté.'),
    data: {},
  });

export function useDriveGame(allowed: boolean) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  // **الطلبُ والرحلةُ يغلقانها في الرسمة نفسِها** — `open && allowed` لا أثرٌ لاحق
  useEffect(() => {
    if (!allowed) setOpen(false);
  }, [allowed]);

  const start = useCallback(() => {
    let done = false;
    const go = (speed: number | null | undefined) => {
      if (done) return;
      done = true;
      if ((speed ?? 0) > MOVING) say();
      else setOpen(true);
    };
    const timer = setTimeout(() => go(null), 1500);
    navigator.geolocation.getCurrentPosition(
      (fix) => {
        clearTimeout(timer);
        go(fix.coords.speed);
      },
      () => {
        clearTimeout(timer);
        go(null);
      },
      { timeout: 1500, maximumAge: 5000 },
    );
  }, []);

  const playing = open && allowed;
  useEffect(() => {
    if (!playing) return undefined;
    let fast = 0;
    const id = navigator.geolocation.watchPosition(
      (fix) => {
        fast = (fix.coords.speed ?? 0) > MOVING ? fast + 1 : 0;
        if (fast >= 2) {
          setOpen(false);
          say();
        }
      },
      () => undefined,
      { enableHighAccuracy: true },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [playing]);

  return { playing, start, close };
}
