// **بديلُ `@aparajita/capacitor-secure-storage`** — المخزنُ الآمن (Keystore على أندرويد، Keychain على iOS) عبر `expo-secure-store`،
// **بالمفاتيح نفسِها** التي يكتبها `lib/biometric` المنقول (`taxo.session.refresh` و`taxo.device.secret`…).
//
// **والخياراتُ هي خياراتُ `src/secure-refresh.ts` حرفاً** — نقلُ ما تركه التطبيقُ الحاليّ (`legacy-migration`) يكتب رمزَ التجديد بها،
// وما كُتب بخياراتٍ يُقرأ بها: لا يخرج من هذا الجهاز مع نسخةٍ احتياطيّة، ويُقرأ بعد أوّل فتحٍ للقفل (فالتجديدُ في الخلفيّة ممكن).
// (انظر `bridge/README.md`.)

import * as SecureStore from 'expo-secure-store';

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const SecureStorage = {
  getItem(key: string): Promise<string | null> {
    return SecureStore.getItemAsync(key, OPTIONS);
  },
  setItem(key: string, value: string): Promise<void> {
    return SecureStore.setItemAsync(key, value, OPTIONS);
  },
  removeItem(key: string): Promise<void> {
    return SecureStore.deleteItemAsync(key, OPTIONS);
  },
};
