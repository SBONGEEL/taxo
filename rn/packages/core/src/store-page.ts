// **صفحةُ التطبيق في متجره** — زرُّ «تحديث» في بوّابة النسخة، للتطبيقين.
//
// **Google Play بعينه**: رابطُ الويب و`market://` كلاهما يسأل الهاتفَ «بأيِّ تطبيقٍ تفتح؟» حيث فيه أكثرُ من متجر (S21: أربعة — ٢٧/١٢، 2234)، ومن
// اختار متجراً آخر لم يجد TAXO فبقي محجوباً. فالوحدةُ الأصليّة تسمّي Google Play في الطلب نفسِه؛ وبلا Google Play يُجرَّب ما بعده.

import { Linking } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

interface StoreNative {
  openPlay?: (id: string) => boolean;
}

export function openStorePage(url: string): void {
  const id = /play\.google\.com\/store\/apps\/details\?id=([\w.]+)/.exec(url)?.[1];
  if (id) {
    try {
      if (requireOptionalNativeModule<StoreNative>('TaxoLegacy')?.openPlay?.(id) === true) return;
    } catch {
      // الوحدةُ غابت أو سقطت — الطريقان بعدها
    }
  }
  const store = id ? Linking.openURL(`market://details?id=${id}`) : Promise.reject(new Error('no store'));
  void store.catch(() => Linking.openURL(url)).catch(() => undefined);
}

/** **رقمُ الحزمة المثبَّتة — فوراً بلا انتظار** (نفسُ ما تقوله `App.getInfo().build` في الجسر)، لمن يحتاجه قبل أوّل رسم */
export function installedBuild(): number | null {
  const raw = requireOptionalNativeModule<{ build?: () => string }>('TaxoLegacy')?.build?.() || process.env.EXPO_PUBLIC_TAXO_VERSION_CODE || '0';
  const build = Number(raw);
  return Number.isFinite(build) && build > 0 ? build : null;
}
