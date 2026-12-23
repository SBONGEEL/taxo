// **بيتُ رمز التجديد على الهاتف** — المخزنُ الآمن (Keystore على أندرويد، Keychain على iOS) عبر `expo-secure-store`.
//
// عميلُ الخادم المنقول (`api/client.ts`) لا يعرف أين يسكن رمزُ التجديد: له **بيتٌ يُحقن** (`setRefreshStore`)، وهذا هو
// البيتُ في نسخة React Native — **الوضعُ الأمنيُّ نفسُه كالتطبيق الحاليّ** (`lib/biometric.ts → nativeRefreshStore`):
//
//   · رمزُ التجديد في المخزن الآمن وحدَه، **ولا نسخةَ منه في `localStorage`** (العميلُ ينزعها عند الإقلاع وعند كلِّ حفظ).
//   · رمزُ الوصول القصيرُ في التخزين العاديّ كما هو.
//   · الاسمُ `taxo.session.refresh` هو اسمُه في التطبيق الحاليّ — يُبقى ليُقرأ بالاسم نفسِه حين تُجرَّب الترقية.
//
// **ما ليس هنا بعد** (التجربةُ الأولى، docs/rn/PLAN.md §٦-ب): قراءةُ ما كتبه التطبيقُ الحاليُّ في مخزنه هو — ملفٌّ آخرُ بمفتاحٍ آخر،
// ولا يبلغه `expo-secure-store`. ذاك جسرٌ أصليٌّ يُكتب ويُقاس في تجربته.

import * as SecureStore from 'expo-secure-store';

export const REFRESH_SECURE_KEY = 'taxo.session.refresh';

/** **لا يخرج من هذا الجهاز**: لا يُنسخ إلى جهازٍ آخر مع نسخةٍ احتياطيّة، ويُقرأ بعد أوّل فتحٍ للقفل (فالتجديدُ في الخلفيّة يعمل). */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

async function read(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(REFRESH_SECURE_KEY, OPTIONS);
  } catch {
    // مخزنٌ تعذّرت قراءتُه (مفتاحٌ أُبطل بتغيير قفل الهاتف) يُقرأ «لا رمز» — والخادمُ يقول الباقي
    return null;
  }
}

export const secureRefreshStore = {
  native: true,
  /** يُقرأ عند الإقلاع؛ وما وُجد في `localStorage` (بناءٌ قبل هذا البيت) **يُنقل مرّةً** والعميلُ ينزعه من هناك. */
  async load(fromLocalStorage: string | null): Promise<string | null> {
    const held = await read();
    if (held) return held;
    if (fromLocalStorage) await this.save(fromLocalStorage);
    return fromLocalStorage;
  },
  async save(token: string): Promise<void> {
    try {
      await SecureStore.setItemAsync(REFRESH_SECURE_KEY, token, OPTIONS);
    } catch (error) {
      console.warn('تعذّر حفظ رمز التجديد في المخزن الآمن', error);
    }
  },
  async clear(): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(REFRESH_SECURE_KEY, OPTIONS);
    } catch {
      // لا شيءَ يُمحى
    }
  },
};

/** **للقياس وحدَه** (شاشةُ بيان البناء): أفي المخزن الآمن رمز؟ — لا يعيد الرمزَ نفسَه. */
export async function refreshIsHeldSecurely(): Promise<boolean> {
  return (await read()) !== null;
}
