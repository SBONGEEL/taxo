// **مقابلُ ملحق `Permissions` لتطبيق الراكب** — بأبوابه الثلاثة نفسِها (`status` · `request` · `open`) كما يناديها `lib/permissions-center`
// المنقول، **وبما في React Native نفسِه وحدَه**: لا مكتبةَ تُضاف ولا إذنَ يُعلن.
//
// **الصفوفُ ما أعلنه بيانُ هذه الحزمة ويُقرأ حالُه**: الموقعُ، والإشعاراتُ منذ صارت في بيانها. **والظهورُ فوق التطبيقات** (فقاعةُ
// الرحلة) تُفتح صفحتُه ولا صفَّ له: حالُه لا تُقرأ بلا وحدةٍ أصليّة — «لا نعرف» لا «مطفأ»؛ ومثلُه زرُّ الموقع في الهاتف (GPS).
// وتطبيقُ الكابتن لا يمرّ من هنا: مركزُه يبقى على ملحقه الأصليّ (`core.ts` يقرّر).

import { Linking, PermissionsAndroid, Platform } from 'react-native';

type State = 'on' | 'off';
type Row = { key: string; state: State };

const sdk = () => (typeof Platform.Version === 'number' ? Platform.Version : 0);

async function locationState(): Promise<State> {
  const fine = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
  const any = fine || (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION));
  return any ? 'on' : 'off';
}

/** إذنُ الإشعارات حوارٌ من أندرويد 13 — وقبله ممنوحٌ مع التثبيت */
async function notificationState(): Promise<State> {
  if (sdk() < 33) return 'on';
  return (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)) ? 'on' : 'off';
}

async function rows(): Promise<Row[]> {
  if (Platform.OS !== 'android') return [];
  return [
    { key: 'location', state: await locationState() },
    { key: 'notifications', state: await notificationState() },
  ];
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

/** صفحةُ النظام الدقيقة لما له صفحة */
const PAGES: Readonly<Record<string, string>> = {
  location_services: 'android.settings.LOCATION_SOURCE_SETTINGS',
  overlay: 'android.settings.action.MANAGE_OVERLAY_PERMISSION',
};

async function openPage(key: unknown): Promise<{ opened: 'exact' | 'details' | 'none' }> {
  const page = typeof key === 'string' ? PAGES[key] : undefined;
  if (Platform.OS !== 'android' || page === undefined) return openDetails();
  try {
    await Linking.sendIntent(page);
    return { opened: 'exact' };
  } catch {
    return openDetails();
  }
}

export const riderPermissions = {
  status: async () => {
    const constants = Platform.constants as { Manufacturer?: unknown; Brand?: unknown };
    const brand = typeof constants.Manufacturer === 'string' ? constants.Manufacturer : typeof constants.Brand === 'string' ? constants.Brand : '';
    return { rows: await rows(), brand, sdk: sdk() };
  },

  /** حوارُ النظام للموقع والإشعارات؛ و`permanent` حين يقول النظامُ «لا تسأل ثانيةً». وما عداهما تُفتح صفحتُه */
  request: async (options: Record<string, unknown>) => {
    const wanted =
      options.key === 'location'
        ? [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION, PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION]
        : options.key === 'notifications' && sdk() >= 33
          ? [PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS]
          : null;
    if (Platform.OS !== 'android' || wanted === null) return openPage(options.key);
    const answer = await PermissionsAndroid.requestMultiple(wanted);
    const values = wanted.map((permission) => answer[permission]);
    const granted = values.includes(PermissionsAndroid.RESULTS.GRANTED);
    const never = values.includes(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
    return { rows: await rows(), permanent: granted ? undefined : never };
  },

  open: async (options: Record<string, unknown>) => openPage(options.key),
};
