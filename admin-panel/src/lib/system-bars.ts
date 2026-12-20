/** **أيقوناتُ شريط النظام تتبع مظهرَ اللوحة** (أمرُ المالك ٢٠/١٢، قِيس على S21): الغلافُ يضبطها فاتحةً دائماً لأن اللوحةَ ليليّةٌ افتراضاً،
 * فاختيارُ «فاتح» كان يترك الساعةَ والبطاريّةَ بيضاءَ على أرضٍ كريميّة. **وغلافٌ أقدمُ بلا الملحق لا يتغيّر فيه شيء** — يُسأل أوّلاً ولا
 * يُرمى وعدٌ بلا ماسك (`check:native-calls`). نسخةُ تطبيقَي الراكب والكابتن.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

const bars = registerPlugin<{ setLight(options: { light: boolean }): Promise<void> }>("SystemBars");

export function syncSystemBars(dark: boolean): void {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("SystemBars")) return;
  bars.setLight({ light: !dark }).catch(() => {
    // غلافٌ بلا الملحق أو نافذةٌ زالت — الشريطُ يبقى كما كان، ولا أثرَ يُرى غيرُه
  });
}
