// **جذرُ التطبيق خلف الناقل** — التطبيقُ لا يُحمَّل قبل أن يُحسم نقلُ ما تركه التطبيقُ الحاليّ (`legacy-migration.ts`):
// `lib/i18n` وعميلُ الخادم المنقولان يقرآن `localStorage` **لحظةَ تحميلهما**، فلو سبقا النقلَ لأقلعا بلغة الهاتف وبلا جلسة.
//
// **وقراءةٌ قصيرةٌ من المخزن الآمن عند كلِّ فتح، على كلِّ هاتف**: قد يكون التطبيقُ الحاليُّ عاد بينهما ودوّر رمزَ الدخول
// (`secure-refresh → adoptNewerLegacy`). **وكان من ثبّت الجديدَ أوّلاً يتخطّاها** فيقدّم رمزاً مستهلَكاً بعد التراجع والتحديث، والخادمُ يقرؤه
// سرقةً ويُخرجه من حسابه (هواوي ٢٧/١٢، 2236 — ظهر بعد انتهاء رمز الوصول لا قبله).

import { requireOptionalNativeModule } from 'expo';
import { type ComponentType, createElement, useEffect, useState } from 'react';

import { migrateLegacyOnce } from './legacy-migration';
import { guardLiveBoot } from './live-update';

/** `loadApp`: `() => require('./App').default` — تحميلٌ مؤجَّل، لا `import` في رأس الملفّ. */
export function gatedRoot(loadApp: () => ComponentType, legacyOrigin: string | undefined): ComponentType {
  const native = requireOptionalNativeModule<{ rootWatch?: () => void; rootShown?: () => void }>('TaxoLegacy');
  native?.rootWatch?.();
  return function Root() {
    const [App, setApp] = useState<ComponentType | null>(null);

    useEffect(() => native?.rootShown?.(), []);

    useEffect(() => {
      if (App) return undefined;
      let alive = true;
      // **وتحديثٌ مباشرٌ سقط ثلاثاً يُعاد ما قبله قبل أن يُحمَّل** (`live-update.ts`) — وفي الحال العاديّة لا ينتظر شيئاً
      void guardLiveBoot().catch(() => undefined).then(() => migrateLegacyOnce(legacyOrigin)).finally(() => {
        // سقط النقلُ أو نجح: التطبيقُ يُفتح — النقلُ لا يحبس أحداً خارج تطبيقه
        if (alive) setApp(() => loadApp());
      });
      return () => {
        alive = false;
      };
      // مرّةً عند الفتح
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return App ? createElement(App) : null;
  };
}
