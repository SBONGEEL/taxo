// **أبوابُ الأصليّ المنقول بأسمائها** — بديلُ `registerPlugin` من مكتبة الغلاف (docs/rn/PLAN.md §٨، التجربةُ الثالثة).
//
// ملفّاتُ أندرويد الأصليّة في تطبيق الكابتن تُبنى كما هي (`rn/modules/taxo-captain-native`)، وأبوابُها تُنادى بالاسم نفسِه
// والحمولة نفسِها: `registerPlugin('OfferAlert').show({...})` هنا = النداءُ نفسُه في التطبيق الحاليّ. فما يُنقل لاحقاً من
// `lib/*.ts` الذي ينادي هذه الأبواب لا يتغيّر فيه إلا سطرُ الاستيراد.
//
// **ولكلِّ تطبيقٍ وحدتُه** (`taxo-captain-native` · `taxo-rider-native`) — لا تلتقيان في حزمة، و`shellApp` يقول أيُّهما.

import { requireOptionalNativeModule } from 'expo';
import { findNodeHandle } from 'react-native';

import { noteRing } from './ring-proof';

interface Subscription {
  remove(): void;
}

interface NativeBridge {
  call(plugin: string, method: string, args: string): Promise<string | null>;
  callLater(plugin: string, method: string, args: string, delayMs: number): void;
  listen(plugin: string, event: string): string[];
  toBackground?(): boolean;
  ownEdges?(tag: number): Promise<boolean>;
  addListener(name: 'pluginEvent', listener: (event: { plugin: string; event: string; data: string }) => void): Subscription;
}

const captain = requireOptionalNativeModule<NativeBridge>('TaxoCaptainNative');
const native = captain ?? requireOptionalNativeModule<NativeBridge>('TaxoRiderNative');

/** وحدةُ أيِّ تطبيقٍ حاضرةٌ هنا؟ — ملحقاتُ كلٍّ منهما غيرُ ملحقات الآخر (`bridge/capacitor/core.ts`) */
export const shellApp: 'captain' | 'rider' | null = captain ? 'captain' : native ? 'rider' : null;

export function shellPluginsAvailable(): boolean {
  return native !== null;
}

function parse(json: string | null | undefined): unknown {
  if (!json) return undefined;
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

/** **زرُّ الرجوع من الرئيسيّة ينزل بالتطبيق إلى الخلفيّة ولا يُنهيه.** قِيس على S21 (2217): كان يهدم الشاشةَ كلَّها، فيعود الراكبُ من رحلةٍ انتهت
 *  بلا شاشتها، وينقطع مقبسُ الكابتن وهو «متّصل». `false` ⇐ لا وحدةَ أصليّة، فيمضي النظامُ بعادته. */
export function toBackground(): boolean {
  return native?.toBackground?.() ?? false;
}

/** **السحبُ على هذا العنصر له لا لإيماءة «رجوع»** — المقبضُ قربَ حافّة الشاشة. **يُنادى من `onLayout`** لا من `ref`: ذاك يسبق وضعَ
 *  العنصر على الشاشة فيضيع الحجزُ كلّما أُعيد بناؤه (Note 20). بلا وحدةٍ أصليّة لا شيء. */
export function ownEdges(bar: Parameters<typeof findNodeHandle>[0]): void {
  // ولا مقبضَ أصليّاً في المتصفّح — `findNodeHandle` ترمي هناك
  if (!native) return;
  const tag = findNodeHandle(bar);
  if (tag) void native.ownEdges?.(tag).catch(() => undefined);
}

export interface ShellPluginListener {
  remove(): Promise<void>;
}

/**
 * بابُ ملحقٍ باسمه — كلُّ دالّةٍ عليه نداءٌ للطرف الأصليّ يعيد وعداً بجوابه، و`addListener` يسمع أحداثَه
 * (وما حُفظ منها قبل أن يُسمع يصل أوّلاً، كما في الغلاف).
 */
export function registerPlugin<T extends object>(name: string): T {
  const target: Record<string, unknown> = {};
  return new Proxy(target, {
    get(_target, key) {
      // ليس وعداً: `await plugin` لا ينادي الطرفَ الأصليّ
      if (typeof key !== 'string' || key === 'then') return undefined;
      if (key === 'addListener') {
        return async (event: string, listener: (data: unknown) => void): Promise<ShellPluginListener> => {
          if (!native) return { remove: async () => {} };
          const subscription = native.addListener('pluginEvent', (incoming) => {
            if (incoming.plugin === name && incoming.event === event) listener(parse(incoming.data));
          });
          for (const kept of native.listen(name, event)) listener(parse(kept));
          return { remove: async () => subscription.remove() };
        };
      }
      return async (args?: object): Promise<unknown> => {
        if (!native) throw new Error(`${name}.${key}: لا وحدةَ أصليّةً في هذا التطبيق`);
        const answer = parse(await native.call(name, key, JSON.stringify(args ?? {})));
        if (name === 'OfferAlert' && (key === 'ring' || key === 'show') && (answer as { sounding?: boolean } | undefined)?.sounding === true) noteRing(true);
        return answer;
      };
    },
  }) as T;
}

/** النداءُ نفسُه بعد مهلةٍ يعدّها الطرفُ الأصليّ — للتجربة: مؤقِّتُ الواجهة يتوقّف والتطبيقُ في الخلفيّة. */
export function callShellPluginLater(plugin: string, method: string, args: object, delayMs: number): void {
  if (!native) throw new Error(`${plugin}.${method}: لا وحدةَ أصليّةً في هذا التطبيق`);
  native.callLater(plugin, method, JSON.stringify(args), delayMs);
}
