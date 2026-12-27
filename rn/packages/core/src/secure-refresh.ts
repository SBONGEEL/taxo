// **المخزنُ الآمن على الهاتف** (Keystore على أندرويد، Keychain على iOS) عبر `expo-secure-store` — بيتُ رمز التجديد وبيانِ دخول البصمة.
//
// **من يكتب فيه؟** `lib/biometric → nativeRefreshStore` المنقولُ في كلِّ تطبيق، عبر الجسر (`bridge/aparajita/secure-storage.ts`)،
// والناقلُ عند أوّل فتحٍ بعد الترقية (`legacy-migration.ts`). **بابٌ واحدٌ للاثنين وبخياراتٍ واحدة** — ما كُتب بخياراتٍ يُقرأ بها.
//
// **والأسماءُ أسماءُ التطبيق الحاليّ، وهي تفترق بين التطبيقين** (`taxo.session.refresh` للراكب و`taxo.driver.session.refresh` للكابتن).
// وُجد ٢٠٢٦-١٢-٢٧ بالقراءة: كان الناقلُ يقرأ اسمَ الراكب في التطبيقين — **فكان كلُّ كابتنٍ سيخرج من حسابه عند الترقية**.
//
// **ويُكتب الجاري في موضعه القديم أيضاً، على كلِّ هاتف** (`modules/taxo-legacy → mirrorSecureItem`): الخادمُ يُبطل الرمزَ السابقَ عند كلِّ
// تدوير، فبلا هذه الكتابة يخرج كلُّ مستخدمٍ من حسابه إن رُجع إلى التطبيق الحاليّ. والمحوُ ينزعه من الموضعين.

import { requireOptionalNativeModule } from 'expo';
import * as SecureStore from 'expo-secure-store';

/** رمزُ التجديد — اسمُه في الراكب واسمُه في الكابتن */
const SESSION_KEYS = ['taxo.session.refresh', 'taxo.driver.session.refresh'] as const;

/** **كلُّ ما يكتبه التطبيقُ الحاليُّ في مخزنه الآمن** (`lib/biometric.ts` في التطبيقين): الرمزُ، وبيتُه الأقدمُ خلف البصمة، وبيانُ الجهاز */
export const LEGACY_SECURE_KEYS: readonly string[] = [
  ...SESSION_KEYS,
  'taxo.biometric.refresh',
  'taxo.driver.biometric.refresh',
  'taxo.device.secret',
  'taxo.driver.device.secret',
];

/** بادئةُ مكتبة المخزن الآمن القديمة على كلِّ اسم */
export const LEGACY_PREFIX = 'capacitor-storage_';

/** **لا يخرج من هذا الجهاز**: لا يُنسخ إلى جهازٍ آخر مع نسخةٍ احتياطيّة، ويُقرأ بعد أوّل فتحٍ للقفل (فالتجديدُ في الخلفيّة يعمل). */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

interface LegacyMirror {
  mirrorSecureItem?(prefixedKey: string, value: string | null): Promise<boolean>;
  readSecureItem?(prefixedKey: string): Promise<string | null>;
}

/** آخرُ ما كُتب في الموضع القديم بنجاح — به يُعرف إن كتب فيه التطبيقُ الحاليُّ بعدنا */
const MIRRORED = '.mirrored';

/** سقوطُه لا يُسقط الحفظ: طريقُ تراجعٍ لا بيتُ الرمز */
async function mirror(key: string, value: string | null): Promise<void> {
  if (!LEGACY_SECURE_KEYS.includes(key)) return;
  try {
    const written = await requireOptionalNativeModule<LegacyMirror>('TaxoLegacy')?.mirrorSecureItem?.(LEGACY_PREFIX + key, value);
    if (!written) return;
    if (value === null) await SecureStore.deleteItemAsync(key + MIRRORED, OPTIONS);
    else await SecureStore.setItemAsync(key + MIRRORED, value, OPTIONS);
  } catch {
    // مخزنٌ تعذّرت كتابتُه
  }
}

/** السقوطُ يبلغ المنادي — `lib/biometric` يمسكه بقوله */
export const secureItems = {
  get(key: string): Promise<string | null> {
    return SecureStore.getItemAsync(key, OPTIONS);
  },
  async set(key: string, value: string): Promise<void> {
    await SecureStore.setItemAsync(key, value, OPTIONS);
    await mirror(key, value);
  },
  async remove(key: string): Promise<void> {
    await SecureStore.deleteItemAsync(key, OPTIONS);
    await mirror(key, null);
  },
};

/** **من رُجع إلى التطبيق الحاليّ ثمّ رُقّي ثانية** (وُجد على S21 ٢٠٢٦-١٢-٢٧): القديمُ يدوّر رمزَه وحدَه، فما عندنا أُبطل عند الخادم — وكان يخرج من
 *  حسابه. فإن كان في الموضع القديم **غيرُ ما كتبناه فيه آخرَ مرّة** فقد كتبه القديمُ بعدنا، فهو الجاري. وإن اختلف عمّا عندنا وهو ما كتبناه
 *  نحن، فالكتابةُ الأخيرةُ لم تبلغه وما عندنا أحدث. */
export async function adoptNewerLegacy(): Promise<void> {
  const native = requireOptionalNativeModule<LegacyMirror>('TaxoLegacy');
  if (!native?.readSecureItem) return;
  for (const key of LEGACY_SECURE_KEYS) {
    try {
      const legacy = await native.readSecureItem(LEGACY_PREFIX + key);
      const mirrored = await SecureStore.getItemAsync(key + MIRRORED, OPTIONS);
      const current = await SecureStore.getItemAsync(key, OPTIONS);
      if (legacy && legacy !== mirrored) {
        if (legacy !== current) await SecureStore.setItemAsync(key, legacy, OPTIONS);
        await SecureStore.setItemAsync(key + MIRRORED, legacy, OPTIONS);
      } else if (current !== null && legacy !== current) {
        // **وما لم يبلغ الموضعَ القديم يُكتب الآن** — الكتابةُ كانت عند التجديد وحدَه، فمن دخل ولم يُجدَّد رمزُه بلا طريق رجوع (قِيس على S21)
        await mirror(key, current);
      }
    } catch {
      // مفتاحٌ أُبطل بتغيير قفل الهاتف — يبقى ما عندنا
    }
  }
}

/** **للقياس والناقل**: أفي المخزن الآمن رمزُ تجديد؟ — لا يعيد الرمزَ نفسَه. ومخزنٌ تعذّرت قراءتُه يُقرأ «لا رمز». */
export async function refreshIsHeldSecurely(): Promise<boolean> {
  for (const key of SESSION_KEYS) {
    try {
      if ((await secureItems.get(key)) !== null) return true;
    } catch {
      // مفتاحٌ أُبطل بتغيير قفل الهاتف
    }
  }
  return false;
}
