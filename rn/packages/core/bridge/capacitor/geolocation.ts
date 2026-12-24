// **بديلُ `@capacitor/geolocation`** — ما يأخذه المنقولُ منه: السؤالُ عن إذن الموقع وطلبُه (`lib/permission-walk`).
// قراءةُ الموقع نفسُها ليست من هنا: المنقولُ يقرؤه بـ`navigator.geolocation` (يوفَّر في بيئة كلِّ تطبيق).
// (انظر `bridge/README.md`.)

import { PermissionsAndroid, Platform } from 'react-native';

type State = 'granted' | 'denied' | 'prompt';

export interface PermissionStatus {
  location: State;
  coarseLocation: State;
}

async function read(): Promise<PermissionStatus> {
  if (Platform.OS !== 'android') return { location: 'prompt', coarseLocation: 'prompt' };
  const fine = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
  const coarse = fine || (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION));
  return { location: fine ? 'granted' : 'prompt', coarseLocation: coarse ? 'granted' : 'prompt' };
}

export const Geolocation = {
  checkPermissions(): Promise<PermissionStatus> {
    return read();
  },
  /** نافذةُ النظام نفسُها — الإذنان معاً كما يطلبهما الغلاف: الدقيق، والتقريبيُّ لمن اختاره */
  async requestPermissions(): Promise<PermissionStatus> {
    if (Platform.OS !== 'android') return read();
    const answer = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);
    const of = (value: string | undefined): State =>
      value === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : value === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'denied' : 'prompt';
    const fine = of(answer[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION]);
    const coarse = of(answer[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION]);
    return { location: fine, coarseLocation: fine === 'granted' ? 'granted' : coarse };
  },
};
