// **أوّلُ سطر**: `localStorage` وحالُ الشبكة — قبل أيِّ ملفٍّ يقرأ محفوظاً لحظةَ تحميله.
import '@taxo/core/src/web-env';

import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
