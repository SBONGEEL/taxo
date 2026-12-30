/** **نيّةُ الاتصال على الجهاز** (البند ٢٠) — تُكتب بزرّ «ابدأ» وتُمحى بزرّ «توقّف» أو الخروج من الحساب. والتخزينُ قد يُمنع فيُبلع.
 *
 * **ومنذ ٣٠/١٢ يكتبها ما يقع خارج التطبيق أيضاً** (أمرُ المالك، رابعاً): من أوقف من الزرّ العائم أو الإشعار والتطبيقُ مغلق لا يُعاد وصلُه
 * حين يفتحه (`launcher.ts` يقرأ ما حفظه الطرفُ الأصليّ). */
const ONLINE_INTENT_KEY = "taxo.driver.online-intent";

export function rememberOnline(on: boolean): void {
  try {
    if (on) localStorage.setItem(ONLINE_INTENT_KEY, "1");
    else localStorage.removeItem(ONLINE_INTENT_KEY);
  } catch {
    /* تخزينٌ ممنوع — يبقى الزرُّ كما كان */
  }
}

export function wantsOnline(): boolean {
  try {
    return localStorage.getItem(ONLINE_INTENT_KEY) === "1";
  } catch {
    return false;
  }
}
