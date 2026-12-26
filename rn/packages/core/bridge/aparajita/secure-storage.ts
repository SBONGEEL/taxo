// **بديلُ `@aparajita/capacitor-secure-storage`** — المخزنُ الآمن (Keystore على أندرويد، Keychain على iOS) عبر `expo-secure-store`،
// **بالمفاتيح نفسِها** التي يكتبها `lib/biometric` المنقول (`taxo.session.refresh` و`taxo.device.secret`، وأسماؤها في الكابتن…).
//
// **والبابُ باب `src/secure-refresh.ts` نفسُه** — الناقلُ (`legacy-migration`) يكتب منه، فلا يفترق خيارٌ عن خيار؛ وفيه كتابةُ الجاري في
// الموضع القديم على هاتفٍ مُرقّى (طريقُ التراجع). (انظر `bridge/README.md`.)

import { secureItems } from '../../src/secure-refresh';

export const SecureStorage = {
  getItem: (key: string): Promise<string | null> => secureItems.get(key),
  setItem: (key: string, value: string): Promise<void> => secureItems.set(key, value),
  removeItem: (key: string): Promise<void> => secureItems.remove(key),
};
