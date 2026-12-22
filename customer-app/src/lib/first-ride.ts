/** **«رحلتك الأولى علينا»** (أمرُ المالك ٢٠٢٦-١٢-٢٢/٢٣، لوحتُه «التذكرة») — ما يقرؤه التطبيقُ من العرض. **ولا مبلغَ يُحسب هنا** (§١٤):
 *  كم تدفع TAXO وكم يبقى على الراكب من التقدير (`estimate.first_ride`) ومن الرحلة نفسِها (`electronic_amount` · `due_amount`). */
import { useCallback, useEffect, useState } from "react";

import { getFirstRide } from "@/api/endpoints";
import type { FirstRideOffer, Ride } from "@/api/types";
import { compactAmount } from "@/lib/order-sheet";
import { currencyLabel, formatAmount } from "@/lib/utils";
import { tr } from "@/lib/i18n";

/** **العرضُ لصاحب الحساب الآن** — `null` حيث لا عرضَ له أو تعذّر السؤال، فتبقى الشاشاتُ كما كانت. **ويُسأل ثانيةً مع كلِّ رحلةٍ تتغيّر**:
 *  ما أُخذ لا يبقى على الرئيسيّة، وما أُلغي يعود إليها. */
export function useFirstRide(signedIn: boolean, rideKey: string | null): { offer: FirstRideOffer | null; reload: () => void } {
  const [offer, setOffer] = useState<FirstRideOffer | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!signedIn) {
      setOffer(null);
      return;
    }
    let cancelled = false;
    getFirstRide()
      .then((next) => !cancelled && setOffer(next.available ? next : null))
      .catch(() => !cancelled && setOffer(null));
    return () => {
      cancelled = true;
    };
  }, [signedIn, rideKey, turn]);
  return { offer, reload: useCallback(() => setTurn((value) => value + 1), []) };
}

/** رحلةٌ حملت العرض — من الرحلة نفسِها لا من حالٍ في الشاشة. */
export const isFirstRide = (ride: Pick<Ride, "electronic_amount"> | null | undefined): boolean =>
  ride?.electronic_amount !== null && ride?.electronic_amount !== undefined;

/** **لا يبقى على الراكب شيء** — مقارنةٌ لا حساب. */
export const nothingDue = (amount: string | null | undefined): boolean => amount !== null && amount !== undefined && Number(amount) === 0;

/** «3 دنانير» كما تُقال، و«3.500 د.أ» لما ليس عدداً صحيحاً من ثلاثةٍ إلى عشرة — **كتابةٌ لا حساب**. */
export function spokenAmount(amount: string | null | undefined, currency: string | null | undefined): string {
  const text = compactAmount(formatAmount(amount, currency));
  const label = currencyLabel(currency);
  const dinars = label === currencyLabel("JOD") || label === currencyLabel("LYD");
  return dinars && /^([3-9]|10)$/.test(text) ? tr("{0} دنانير", { 0: text }) : `${text} ${label}`;
}

/** **نصُّ «مشغولون» من اللوحة سطرين**: ما قبل أوّل فاصلةٍ عنوانٌ، وما بعدها ما يُفعل. */
export function busyLines(message: string | null | undefined): { title: string; hint: string | null } {
  const text = (message ?? tr("الكباتن مشغولون حالياً، حاول بعد قليل")).trim().replace(/[.。]+$/, "");
  const at = text.indexOf("،");
  return at > 0 ? { title: text.slice(0, at).trim(), hint: text.slice(at + 1).trim() || null } : { title: text, hint: null };
}
