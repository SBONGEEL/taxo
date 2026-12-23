// **أوّلُ سطر**: ما يأخذه المنقولُ من المتصفّح — قبل أيِّ ملفٍّ منقول (`lib/i18n` يقرأ `localStorage` لحظةَ تحميله).
import '@taxo/core/src/web-env';

import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
