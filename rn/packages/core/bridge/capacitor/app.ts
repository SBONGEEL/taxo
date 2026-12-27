// **بديلُ `@capacitor/app`** — رقمُ البناء، وحالُ التطبيق (أمامٌ/خلف)، وزرُّ الرجوع.
// (انظر `bridge/README.md`.)

import { AppState, BackHandler, Linking } from 'react-native';

interface Handle {
  remove: () => Promise<void>;
}

export const App = {
  /** **`build` = `versionCode` المخبوزُ في الحزمة** (عددُ الإيداعات) — وهو ما يقيس به المنقولُ «أيحمل هذا الغلافُ الميزة؟».
   *  **و`version` يقول إنها النسخةُ الجديدة**: يُكتب مع تسجيل الجهاز ومع تقرير العطل، فيُفرَّق عطلُها عن عطل التطبيق الحاليّ بلمحة. */
  async getInfo(): Promise<{ name: string; id: string; build: string; version: string }> {
    return {
      name: 'TAXO',
      id: '',
      build: process.env.EXPO_PUBLIC_TAXO_VERSION_CODE ?? '0',
      version: 'rn',
    };
  },

  async addListener(event: string, listener: (state: never) => void): Promise<Handle> {
    const call = listener as (state: unknown) => void;
    if (event === 'appStateChange') {
      const sub = AppState.addEventListener('change', (next) => call({ isActive: next === 'active' }));
      return { remove: async () => sub.remove() };
    }
    if (event === 'pause' || event === 'resume') {
      const sub = AppState.addEventListener('change', (next) => {
        if ((event === 'resume') === (next === 'active')) call(undefined);
      });
      return { remove: async () => sub.remove() };
    }
    if (event === 'backButton') {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        call({ canGoBack: false });
        return true;
      });
      return { remove: async () => sub.remove() };
    }
    // رابطٌ فتح التطبيقَ وهو يعمل — `lib/invite` (رمزُ الدعوة) يسمعه
    if (event === 'appUrlOpen') {
      const sub = Linking.addEventListener('url', ({ url }) => call({ url }));
      return { remove: async () => sub.remove() };
    }
    // حدثٌ لا مقابلَ له هنا — لا يُنادى، والمستمعُ يُزال بلا أثر
    return { remove: async () => undefined };
  },

  /** الرابطُ الذي فُتح به التطبيقُ بارداً — و`undefined` لفتحٍ عاديّ */
  async getLaunchUrl(): Promise<{ url: string } | undefined> {
    const url = await Linking.getInitialURL();
    return url ? { url } : undefined;
  },

  async exitApp(): Promise<void> {
    BackHandler.exitApp();
  },
};
