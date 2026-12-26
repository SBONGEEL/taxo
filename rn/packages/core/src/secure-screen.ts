// **منعُ لقطات الشاشة في المحفظة** (`lib/secure-screen.tsx` الحاليّ، مفتاحُ `screen_secure`): كلُّ ما تحت «المحفظة» — الرصيدُ
// والحركاتُ والشحنُ والتحويلُ ورمزُ البطاقة — والخروجُ منها يرفع المنعَ فوراً فلا تبقى بقيّةُ التطبيق سوداءَ في اللقطات.

import { useEffect } from 'react';

import { registerPlugin, shellPluginsAvailable } from './shell-plugins';

const screen = registerPlugin<{ set(options: { on: boolean }): Promise<void> }>('ScreenSecure');

export function useSecureScreen(on: boolean): void {
  useEffect(() => {
    if (!shellPluginsAvailable()) return;
    void screen.set({ on }).catch(() => undefined);
  }, [on]);
}
