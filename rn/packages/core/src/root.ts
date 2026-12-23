// **جذرُ التطبيق خلف الناقل** — التطبيقُ لا يُحمَّل قبل أن يُحسم نقلُ ما تركه التطبيقُ الحاليّ (`legacy-migration.ts`):
// `lib/i18n` وعميلُ الخادم المنقولان يقرآن `localStorage` **لحظةَ تحميلهما**، فلو سبقا النقلَ لأقلعا بلغة الهاتف وبلا جلسة.
//
// **والمسارُ المعتاد بلا انتظار**: النقلُ حُسم في فتحٍ سابق ⇒ يُحمَّل التطبيقُ من أوّل رسم. الانتظارُ في أوّل فتحٍ وحدَه.

import { type ComponentType, createElement, useEffect, useState } from 'react';

import { legacyMigrationReport, migrateLegacyOnce } from './legacy-migration';

/** `loadApp`: `() => require('./App').default` — تحميلٌ مؤجَّل، لا `import` في رأس الملفّ. */
export function gatedRoot(loadApp: () => ComponentType, legacyOrigin: string | undefined): ComponentType {
  return function Root() {
    const [App, setApp] = useState<ComponentType | null>(() => (legacyMigrationReport() ? loadApp() : null));

    useEffect(() => {
      if (App) return undefined;
      let alive = true;
      void migrateLegacyOnce(legacyOrigin).finally(() => {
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
