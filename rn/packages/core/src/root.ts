// **جذرُ التطبيق خلف الناقل** — التطبيقُ لا يُحمَّل قبل أن يُحسم نقلُ ما تركه التطبيقُ الحاليّ (`legacy-migration.ts`):
// `lib/i18n` وعميلُ الخادم المنقولان يقرآن `localStorage` **لحظةَ تحميلهما**، فلو سبقا النقلَ لأقلعا بلغة الهاتف وبلا جلسة.
//
// **وقراءةٌ قصيرةٌ من المخزن الآمن عند كلِّ فتح، على كلِّ هاتف**: قد يكون التطبيقُ الحاليُّ عاد بينهما ودوّر رمزَ الدخول
// (`secure-refresh → adoptNewerLegacy`). **وكان من ثبّت الجديدَ أوّلاً يتخطّاها** فيقدّم رمزاً مستهلَكاً بعد التراجع والتحديث، والخادمُ يقرؤه
// سرقةً ويُخرجه من حسابه (هواوي ٢٧/١٢، 2236 — ظهر بعد انتهاء رمز الوصول لا قبله).

import { requireOptionalNativeModule } from 'expo';
import { Component, type ComponentType, type ErrorInfo, Fragment, type ReactNode, createElement, useEffect, useState } from 'react';

import { tellRender } from './crash';
import { migrateLegacyOnce } from './legacy-migration';
import { guardLiveBoot } from './live-update';

const ROOT_TRIES = 2;

/** **خطأُ رسمٍ فوق حدِّ الشاشات لا يُغلق التطبيقَ من أوّل مرّة** (قِيس ٣١/١٢: راكبان جديدان أُغلق عندهما قبل الدخول): يُبلَّغ ويُعاد الرسمُ مرّتين.
 *  **ثمّ يُترك يسقط كما كان** — فتحديثٌ مباشرٌ معطوبٌ يُعرف بسقوطه (`guardLiveBoot`)، ولو ابتلعناه لحُسب سليماً وبقي. */
export class RootGuard extends Component<{ children: ReactNode }, { error: unknown; tries: number; down: boolean }> {
  state = { error: null as unknown, tries: 0, down: false };
  timer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(error: unknown) {
    return { error, down: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    tellRender(error, info.componentStack ?? null);
    if (this.state.tries >= ROOT_TRIES) return;
    this.timer = setTimeout(() => this.setState((now) => ({ down: false, tries: now.tries + 1 })), 300);
  }

  componentWillUnmount(): void {
    clearTimeout(this.timer);
  }

  render(): ReactNode {
    if (this.state.down) {
      if (this.state.tries >= ROOT_TRIES) throw this.state.error;
      return null;
    }
    return createElement(Fragment, { key: this.state.tries }, this.props.children);
  }
}

/** `loadApp`: `() => require('./App').default` — تحميلٌ مؤجَّل، لا `import` في رأس الملفّ. */
export function gatedRoot(loadApp: () => ComponentType, legacyOrigin: string | undefined): ComponentType {
  const native = requireOptionalNativeModule<{ rootWatch?: () => void; rootShown?: () => void }>('TaxoLegacy');
  native?.rootWatch?.();
  return function Root() {
    const [App, setApp] = useState<ComponentType | null>(null);

    // **بقوسين لا بسهمٍ يعيد**: البابُ الأصليُّ يعيد `null`، فكان React يحسبه «ما يُنظَّف به» وينادي `null()` حين يُبنى النشاطُ من جديد — غُيّر حجمُ الخطّ أو
    // لغةُ الهاتف أو قُسمت الشاشة — فيُغلق التطبيق (راكبان ٣١/١٢، أُعيد إنتاجُه على S21 في ١/١). يحرسه `rn/tools/check-effects.mjs`
    useEffect(() => {
      native?.rootShown?.();
    }, []);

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

    return App ? createElement(RootGuard, null, createElement(App)) : null;
  };
}
