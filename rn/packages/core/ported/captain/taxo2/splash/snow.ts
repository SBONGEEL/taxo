/** **وضعُ الثلج يُحفظ على الجهاز** (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً، الافتتاحيّةُ C «ثلجٌ بعمق» خلف مفتاح اللوحة).
 *
 * يصل من `/config` (`seasonal.snow`) بعد الإقلاع، **ويُقرأ في الفتحة التالية** من سطر `index.html` (`plugin.ts`) قبل أيِّ شبكة —
 * فالافتتاحيّةُ لا تنتظر شيئاً ولا تحجب التطبيق. والسطرُ هناك يحكم بالتاريخ: مشتعلٌ **واليومُ بين التاريخين** (شاملاً الطرفين) و«تقليلُ
 * الحركة» بلا ثلجٍ دائماً. **والإطفاءُ يمحو المحفوظ**؛ وخادمٌ لا ينشر الحقلَ (أقدمُ من هذا) لا يغيّر شيئاً.
 */

export interface SnowState {
  enabled: boolean;
  starts_on?: string | null;
  ends_on?: string | null;
}

export const SNOW_KEY = "taxo.snow";

export function rememberSnow(snow: SnowState | undefined | null): void {
  if (!snow) return;
  try {
    if (snow.enabled) {
      localStorage.setItem(
        SNOW_KEY,
        JSON.stringify({ enabled: true, starts_on: snow.starts_on ?? null, ends_on: snow.ends_on ?? null }),
      );
    } else {
      localStorage.removeItem(SNOW_KEY);
    }
  } catch {
    /* تخزينٌ محجوب: لا ثلجَ في الفتحة التالية — لا عطب */
  }
}
