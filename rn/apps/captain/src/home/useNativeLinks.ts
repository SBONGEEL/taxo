// **ما تكتبه الرئيسيّةُ للطرف الأصليّ وما يصلها منه** — كما تربطه `screens/t2/HomeT2.tsx` الحاليّة وبخطّافاتها المنقولة نفسِها:
// الزرُّ العائم وقائمتُه الدائريّة، والودجات، والبلاطة، والاختصارات، وسطرُ الرحلة في إشعار «متّصل»، وإضاءةُ الشاشة أثناء الرحلة،
// و«آخر رحلة»، وإشاراتُ الجهاز. **كلٌّ خلف مفتاحه لدولته** — والمطفأُ يعود كما كان.
//
// **و`online` هنا «يريد الاستقبال»** (SPEC §١٧١): لا تُطفأ أثناء «نعيد الاتصال»، وإلا رمى الهاتفُ الطلبَ الواصلَ إشعاراً. وما يقوله الزرُّ
// العائمُ عن الوصلة يكتبه من يعرف: `OnlineService` (`LinkState.java`).

import { useEffect, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';

import type { Earnings, Ride } from '@/api/types';
import { useBubbleBridge } from '@/lib/bubble-bridge';
import { useFeature } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { useDeviceSignals } from '@/lib/device-signals';
import { useDriver } from '@/lib/driver';
import { type LauncherAction, setOnlineConfirmed, setRideActive, setRideLine, useDriverLauncher } from '@/lib/launcher';
import { rideNoticeLine } from '@/lib/ride-notice';
import { currencyLabel, formatAmount } from '@/lib/utils';

import { useAppState } from '../state';

const screen = registerPlugin<{ keepOn(options: { on: boolean }): Promise<void> }>('ScreenSecure');

interface Options {
  /** يستقبل، أو انقطع ونعيد وصلَه */
  wanting: boolean;
  /** قبله الخادمُ والمقبسُ حيّ */
  online: boolean;
  reconnecting: boolean;
  /** الرحلةُ الجارية وحدَها — `null` بعد انتهائها */
  job: Ride | null;
  earnings: Earnings | null;
  onStart: () => void;
  onStop: () => void;
  onEarnings: () => void;
  onCall: () => void;
  onChat: () => void;
  onEmergency: () => void;
  /** من الزرّ العائم: الاشتراكُ منتهٍ، أو الموقعُ مغلقٌ في الهاتف */
  onSubscribe: () => void;
  /** من ودجةٍ: موعدُه، أو هدفُ يومه، أو دفعاتٌ تنتظر تأكيدَه */
  onPath: (path: string, title: string) => void;
  onLocationOff: () => void;
}

/** يعيد `true` ما دام الكابتنُ جعل رحلتَه الجارية الأخيرة */
export function useNativeLinks({ wanting, online, reconnecting, job, earnings, onStart, onStop, onEarnings, onCall, onChat, onEmergency, onSubscribe, onPath, onLocationOff }: Options): boolean {
  const app = useAppState();
  const country = app.user?.country_code;
  const { profile } = useDriver();
  const currency = currencyLabel(earnings?.currency ?? app.country?.currency ?? null) || null;

  useDeviceSignals(country);

  // **الشاشةُ مضاءةٌ أثناء الرحلة** — من القبول حتى الإنهاء
  const awake = useFeature(country, 'auto_night_keep_awake') && job !== null;
  useEffect(() => {
    if (!Capacitor.isPluginAvailable('ScreenSecure')) return undefined;
    void screen.keepOn({ on: awake }).catch(() => undefined);
    return awake ? () => void screen.keepOn({ on: false }).catch(() => undefined) : undefined;
  }, [awake]);

  const riding = job !== null;
  const status = job?.status ?? null;
  useEffect(() => setRideActive(riding), [riding]);
  useEffect(() => setRideLine(rideNoticeLine(status)), [status]);

  // **«آخر رحلة»** — تنتهي الجاريةُ (إنهاءً أو إلغاءً) ⇐ خروجٌ من الاستقبال بالباب نفسِه؛ ولا يمسّ الرحلةَ ولا التحصيل
  const lastRideOn = useFeature(country, 'last_ride_mode');
  const [lastRide, setLastRide] = useState(false);
  const hadRide = useRef(false);
  const stop = useRef(onStop);
  stop.current = onStop;
  useEffect(() => {
    if (riding) {
      hadRide.current = true;
      return;
    }
    if (hadRide.current && lastRide) {
      if (wanting) stop.current();
      setLastRide(false);
    }
    hadRide.current = false;
  }, [riding, lastRide, wanting]);

  // **«متّصل» في الزرّ العائم بعد تأكيد الخادم** — يبقى مؤكَّداً في انقطاعٍ عابر (تقوله الخدمةُ من نفسها) ويبدأ من جديدٍ بعد كلِّ إيقاف
  useEffect(() => {
    if (!wanting) setOnlineConfirmed(false);
    else if (online) setOnlineConfirmed(true);
  }, [wanting, online]);

  useBubbleBridge({ country, ride: job, currencyLabel: currency, breakUntil: profile?.driver.break_until ?? null });
  useDriverLauncher({
    country,
    online: wanting,
    earningsText: earnings ? `${formatAmount(earnings.earned, earnings.currency)} ${currencyLabel(earnings.currency)}` : null,
    ridesToday: earnings ? earnings.completed_rides : null,
    onAction: (action: LauncherAction) => {
      // «اتصل الآن» ونحن نعيد وصلَه: ما طلبه جارٍ
      if (action === 'go_online') {
        if (!reconnecting) onStart();
      } else if (action === 'go_offline') onStop();
      else if (action === 'earnings') onEarnings();
      else if (action === 'call') onCall();
      else if (action === 'chat') onChat();
      else if (action === 'last_ride' && lastRideOn) setLastRide(true);
      else if (action === 'emergency') onEmergency();
      else if (action === 'subscribe') onSubscribe();
      else if (action === 'bookings') onPath('/guarantees', tr('الحجوز المضمونة'));
      else if (action === 'goal') onPath('/account/settings', tr('الإعدادات'));
      else if (action === 'unconfirmed') onPath('/payments/unconfirmed', '');
      else if (action === 'location_off') onLocationOff();
    },
  });
  return lastRide;
}
