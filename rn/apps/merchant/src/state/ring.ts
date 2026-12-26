// **رنينُ الطلب الجديد** — يتكرّر حتى يُفتح الطلبُ أو يُجاب. على الهاتف نغمةٌ واهتزاز، وعلى الكاشير بأعلى قناةٍ في الجهاز.
import { useEffect, useState } from 'react';
import { AppState, Vibration } from 'react-native';

import { ring } from '../native/cashier';

/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const TONE = require('@taxo/core/sounds/request.mp3') as number;

export function useRing(on: boolean, loud = false): void {
  const [seen, setSeen] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const held = AppState.addEventListener('change', (state) => setSeen(state === 'active'));
    return () => held.remove();
  }, []);
  // والتطبيقُ في الخلفيّة يتولّاه إشعارُ الهاتف
  const now = on && seen;
  useEffect(() => {
    if (!now) return;
    const stop = ring(TONE, loud);
    if (!loud) Vibration.vibrate([0, 500, 900], true);
    return () => {
      stop();
      if (!loud) Vibration.cancel();
    };
  }, [loud, now]);
}
