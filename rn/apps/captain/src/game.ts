// **متى تُفتح لعبةُ القيادة للكابتن** (أمرُ المالك ٢٨/١٢ السابعَ عشر، ثانياً ٥): «لا تُفتح للكابتن أثناء رحلة أو والسيارة تتحرك».
//
// قبل الفتح يُسأل الهاتفُ عن سرعته، وما دامت مفتوحةً تُراقَب (`moving.ts`) ⇐ تُغلق وحدَها ويُقال لماذا.

import { useCallback, useEffect, useRef, useState } from 'react';

import { IS_TRIAL } from '@taxo/core';

import { EXACT, MOVING, motionWatch } from './moving';

/** **نسخةُ التجربة وحدَها**: سرعةٌ تُعطى من خارج التطبيق (`am start … --es type trial_speed --es speed 12`) — لهاتفٍ على مكتب لا يمشي */
let trialSpeed: number | null = null;
const TRIAL_EVENT = 'taxo-trial-speed';
export function setTrialSpeed(value: string | undefined): void {
  if (!IS_TRIAL) return;
  if (value === 'fail') {
    globalThis.dispatchEvent(new Event('taxo-trial-gamefail'));
    return;
  }
  if (value === 'auto') {
    globalThis.dispatchEvent(new Event('taxo-trial-drive'));
    return;
  }
  trialSpeed = value === undefined || value === '' ? null : Number(value);
  globalThis.dispatchEvent(new Event(TRIAL_EVENT));
}

export function useDriveGame(allowed: boolean) {
  const [open, setOpen] = useState(false);
  /** ضغط والسيّارةُ تتحرّك — لوحٌ يقول السبب **مع كلِّ ضغطة** (البلاغُ العائم لا يتكرّر في عشر ثوانٍ، فالثانيةُ كانت بلا جواب) */
  const [blocked, setBlocked] = useState(false);
  const unblock = useCallback(() => setBlocked(false), []);
  const close = useCallback(() => setOpen(false), []);
  // **الطلبُ والرحلةُ يغلقانها في الرسمة نفسِها** — `open && allowed` لا أثرٌ لاحق
  useEffect(() => {
    if (allowed) return;
    setOpen(false);
    setBlocked(false);
  }, [allowed]);
  const still = useRef(allowed);
  still.current = allowed;

  const start = useCallback(() => {
    let done = false;
    const go = (speed: number | null | undefined) => {
      if (done) return;
      done = true;
      if ((trialSpeed ?? speed ?? 0) > MOVING) setBlocked(still.current);
      // وصل طلبٌ بين الضغطة والجواب ⇒ لا تُفتح بعده
      else if (still.current) setOpen(true);
    };
    // سؤالٌ قصير: ضغطةٌ لا يتبعها شيءٌ تُقرأ «لا تعمل» — ومن تحرّك بعدها أغلقتها المراقبةُ أدناه
    const timer = setTimeout(() => go(null), 600);
    navigator.geolocation.getCurrentPosition(
      (fix) => {
        clearTimeout(timer);
        // **لا يُمنع إلا من يتحرّك فعلاً**: سرعةٌ من التقاطٍ رديءٍ داخل مبنىً ليست سيراً — ومن سار حقّاً تغلقها المراقبةُ أدناه
        go(fix.coords.accuracy <= EXACT ? fix.coords.speed : null);
      },
      () => {
        clearTimeout(timer);
        go(null);
      },
      { timeout: 600, maximumAge: 5000 },
    );
  }, []);

  const playing = open && allowed;
  useEffect(() => {
    if (!playing) return undefined;
    const moving = motionWatch();
    const feed = (lat: number, lng: number, speed: number | null, accuracy: number) => {
      if (!moving({ lat, lng, speed, accuracy, at: Date.now() })) return;
      setOpen(false);
      // **اللوحُ نفسُه لا بلاغٌ عائم** — لا يتكرّر البلاغُ في عشر ثوانٍ، فمن أعاد فتحها وأُغلقت لا يعرف لماذا
      setBlocked(true);
    };
    const id = navigator.geolocation.watchPosition(
      (fix) => feed(fix.coords.latitude, fix.coords.longitude, trialSpeed ?? fix.coords.speed, fix.coords.accuracy),
      () => undefined,
      { enableHighAccuracy: true },
    );
    const tried = () => {
      if (trialSpeed === null) return;
      feed(0, 0, trialSpeed, 1000);
      feed(0, 0, trialSpeed, 1000);
    };
    if (IS_TRIAL) globalThis.addEventListener(TRIAL_EVENT, tried);
    return () => {
      navigator.geolocation.clearWatch(id);
      if (IS_TRIAL) globalThis.removeEventListener(TRIAL_EVENT, tried);
    };
  }, [playing]);

  return { playing, start, close, blocked: blocked && allowed, unblock };
}

/** **أسيّارتُه تتحرّك الآن؟** — تُراقَب ما دام `on` (بطاقةُ التعريف ظاهرة) لا أكثر. وأوّلُ جوابٍ «نعم» حتى يقول الهاتفُ إنها واقفة أو يصمت ثانية:
 *  بطاقةٌ لا تظهر لمن يقود ولو لحظة */
export function useMoving(on: boolean): boolean {
  const [moving, setMoving] = useState(true);
  useEffect(() => {
    if (!on) {
      setMoving(true);
      return undefined;
    }
    const watch = motionWatch();
    const quiet = setTimeout(() => setMoving(false), 1200);
    const id = navigator.geolocation.watchPosition(
      (fix) => {
        const speed = trialSpeed ?? fix.coords.speed;
        const sure = trialSpeed !== null || fix.coords.accuracy <= EXACT;
        if (watch({ lat: fix.coords.latitude, lng: fix.coords.longitude, speed, accuracy: trialSpeed !== null ? 5 : fix.coords.accuracy, at: Date.now() }) || (sure && (speed ?? 0) > MOVING)) {
          clearTimeout(quiet);
          setMoving(true);
        } else if (sure) setMoving(false);
      },
      () => undefined,
      { enableHighAccuracy: true },
    );
    return () => {
      clearTimeout(quiet);
      navigator.geolocation.clearWatch(id);
    };
  }, [on]);
  return moving;
}
