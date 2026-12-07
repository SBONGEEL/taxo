/** **«يدخل أوّلاً ثمّ يكمل إلى الصفحة نفسِها»** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، البند ٢).
 *
 * إشعارٌ فُتح ولا جلسة: الحارسُ يقود إلى «الدخول»، **ويحفظ هنا ما طُلب** — فيعود إليه الدخولُ بدل الصفحة الافتراضيّة. **ويُستهلك أوّلَ
 * ما تُفتح صفحةٌ محروسة** فلا يعود قديمٌ في دخولٍ لاحق.
 *
 * **مسارٌ داخليٌّ وحدَه** (`/…` لا `//…`): ما يُحفظ هنا عنوانُ الصفحة التي طُلبت، **ولا يُقبل عنوانٌ خارجيٌّ** يقود الداخلَ إلى غير اللوحة.
 * و`sessionStorage` لا `localStorage`: هو طلبُ هذا اللسان الآن، لا وصيّةٌ تبقى بعده. **والتطبيقُ المقتولُ** يحمل الوجهةَ في ذاكرة
 * `PushTaps` (`App.tsx`) لا هنا.
 */

const KEY = "taxo.admin.return-to";

const internal = (path: string) => path.startsWith("/") && !path.startsWith("//") && !path.includes("\\");

export function rememberReturn(path: string): void {
  if (!internal(path) || path === "/" || path.startsWith("/login")) return;
  try {
    sessionStorage.setItem(KEY, path);
  } catch {
    /* تخزينٌ محجوب — يعود الدخولُ إلى الافتراضيّ كما كان */
  }
}

export function peekReturn(): string | null {
  try {
    const value = sessionStorage.getItem(KEY);
    return value && internal(value) ? value : null;
  } catch {
    return null;
  }
}

export function clearReturn(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* لا شيءَ يُمحى */
  }
}
