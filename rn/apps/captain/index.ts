// **أوّلُ سطر**: ما يأخذه المنقولُ من المتصفّح — قبل أيِّ ملفٍّ منقول (`lib/i18n` يقرأ `localStorage` لحظةَ تحميله).
import '@taxo/core/src/web-env';
// وما يحتاجه مُبلِّغُ الأعطال (بصمةُ الجهاز، والأخطاءُ التي لم تُمسك، وفتاتُ التنقّل)
import '@taxo/core/src/crash';
// وما يزيده الكابتن: `document` صغير (ظهورُ التطبيق وخفاؤه)، و`navigator.geolocation` فوق مزوّد الموقع الأصليّ — يقرؤهما `lib/ride` و`lib/socket`
import './src/web-env';
import '@taxo/core/src/web-rtc';

import { registerRootComponent } from 'expo';
import type { ComponentType } from 'react';
import { gatedRoot, perfMark } from '@taxo/core';

// **`./App` لا يُستورد في رأس الملفّ**: يُحمَّل بعد أن يُحسم نقلُ ما تركه التطبيقُ الحاليّ (`core/src/root.ts`).
// ونطاقُ غلاف التطبيق الحاليّ من `channels.json`، يخبزه البناءُ الآليّ (`rn.yml`).
perfMark('js');
registerRootComponent(
  gatedRoot(
    () => {
      const loaded = (require('./App') as { default: ComponentType }).default;
      perfMark('app');
      return loaded;
    },
    process.env.EXPO_PUBLIC_TAXO_LEGACY_ORIGIN,
  ),
);
