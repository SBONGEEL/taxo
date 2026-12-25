import type { CountryCode } from "@/api/types";

/** **أيُّ سوقٍ يُسمّى فيه وسيطُ البطاقة «الذهبية أو CIB»** (ومعه BaridiMob في المستحقّات) — الجزائرُ وحدَها (قرارُ المالك ٢٥/١٢).
 *
 *  كان النصُّ يُعرض لكلِّ دولة، فيقرأ الأردنيُّ والليبيُّ اسمَي بطاقتَين لا يملكهما. **وجدولٌ كاملٌ على الأسواق لا شرطٌ برمز سوق**
 *  (`tools/check-market-literals.mjs`): سوقٌ يُضاف إلى `CountryCode` يُجبر المترجمُ قرارَه هنا، ولا يرث نصَّ غيره صامتاً. */
const EDAHABIA_OR_CIB: Record<CountryCode, boolean> = { JO: false, LY: false, DZ: true };

/** والحسابُ الذي لم تُعرف دولتُه بعد يُقرأ «بطاقة بنكية» — النصُّ العامُّ لا يكذب على أحد. */
export const namesEdahabiaOrCib = (country: CountryCode | null | undefined): boolean =>
  country ? EDAHABIA_OR_CIB[country] : false;
