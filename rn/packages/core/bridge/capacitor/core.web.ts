// **نسخةُ المتصفّح من `@capacitor/core`** — الجوابُ جوابُ المتصفّح: لا غلافَ ولا ملحقات، فيسلك المنقولُ طريقَ الويب المكتوبَ فيه أصلاً.

export const Capacitor = {
  getPlatform(): string {
    return 'web';
  },
  isNativePlatform(): boolean {
    return false;
  },
  isPluginAvailable(_name: string): boolean {
    return false;
  },
};

export interface PluginListenerHandle {
  remove: () => Promise<void>;
}

export function registerPlugin<T>(name: string): T {
  return new Proxy({}, { get: (_target, method) => () => Promise.reject(new Error(`الملحق ${name}.${String(method)} ليس في المتصفّح`)) }) as T;
}
