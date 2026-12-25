// **مقابلُ ملحق `Permissions` لتطبيق الراكب** — بأبوابه الثلاثة نفسِها (`status` · `request` · `open`) كما يناديها `lib/permissions-center`
// المنقول، **وبما في React Native نفسِه وحدَه**: لا مكتبةَ تُضاف ولا إذنَ يُعلن.
//
// **الصفوفُ ما أعلنه بيانُ هذه الحزمة وحدَه** — وهو الموقع. الإشعاراتُ والميكروفونُ وملءُ الشاشة ليست في بيانها بعد، فلا صفَّ لها
// (يومَ تُضاف إلى البيان يُضاف صفُّها هنا). **وزرُّ الموقع في الهاتف (GPS) لا يُقرأ بلا وحدةٍ أصليّة** فلا يُعاد له صفّ — «لا نعرف» لا «مطفأ».
// وتطبيقُ الكابتن لا يمرّ من هنا: مركزُه يبقى على ملحقه الأصليّ (`core.ts` يقرّر).

import { Linking, PermissionsAndroid, Platform } from 'react-native';

type State = 'on' | 'off';
type Row = { key: string; state: State };

async function locationState(): Promise<State> {
  const fine = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
  const any = fine || (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION));
  return any ? 'on' : 'off';
}

async function rows(): Promise<Row[]> {
  if (Platform.OS !== 'android') return [];
  return [{ key: 'location', state: await locationState() }];
}

/** صفحةُ التطبيق في إعدادات الهاتف — منها «الأذونات» */
async function openDetails(): Promise<{ opened: 'details' | 'none' }> {
  try {
    await Linking.openSettings();
    return { opened: 'details' };
  } catch {
    return { opened: 'none' };
  }
}

export const riderPermissions = {
  status: async () => {
    const constants = Platform.constants as { Manufacturer?: unknown; Brand?: unknown };
    const brand = typeof constants.Manufacturer === 'string' ? constants.Manufacturer : typeof constants.Brand === 'string' ? constants.Brand : '';
    return { rows: await rows(), brand, sdk: typeof Platform.Version === 'number' ? Platform.Version : 0 };
  },

  /** حوارُ النظام للموقع؛ و`permanent` حين يقول النظامُ «لا تسأل ثانيةً». ما ليس في البيان يُفتح له صفحةُ التطبيق */
  request: async (options: Record<string, unknown>) => {
    if (Platform.OS !== 'android' || options.key !== 'location') return openDetails();
    const answer = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);
    const values = [answer[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION], answer[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION]];
    const granted = values.includes(PermissionsAndroid.RESULTS.GRANTED);
    const never = values.includes(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
    return { rows: await rows(), permanent: granted ? undefined : never };
  },

  open: async (options: Record<string, unknown>) => {
    if (Platform.OS === 'android' && options.key === 'location_services') {
      try {
        await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
        return { opened: 'exact' };
      } catch {
        return openDetails();
      }
    }
    return openDetails();
  },
};
