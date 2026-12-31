// **رسومُ الإلغاء بيد المالك وحدَه** (أمرُه ٣١/١٢): مفتاحُها لكلِّ دولة في «التسعير»، ويصل مع إعداد الدولة. وهي متوقّفة ⇐ لا يُقال للراكب حرفٌ عنها —
// ومفتاحٌ لم يصل بعدُ يُقرأ متوقّفاً: وعيدٌ برسمٍ لا وجودَ له أسوأُ من سكوت.
import { useAppState } from './state';

export const CANCEL_FEE_FLAG = 'cancellation_fee_enabled';

export function useCancelFees(): boolean {
  return useAppState().country?.features[CANCEL_FEE_FLAG] === true;
}
