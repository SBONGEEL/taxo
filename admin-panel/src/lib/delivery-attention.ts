/** **ما ينتظر يداً في التوصيل** — قراءةٌ واحدةٌ يشترك فيها عدّادُ القائمة وصفحةُ «التوصيل الآن»، فلا رقمان لشيءٍ واحدٍ في شاشةٍ واحدة. */

import { useEffect, useState } from "react";

import type { DeliveryAttention } from "@/api/delivery-types";
import { getDeliveryAttention } from "@/api/endpoints";
import type { CountryCode } from "@/api/types";

let held: { country: CountryCode; answer: DeliveryAttention } | null = null;
let reading: CountryCode | null = null;
const listeners = new Set<() => void>();

/** تُعاد بعد كلِّ قرارٍ يغيّر عدداً. **وتعذّرُها صمت**: العدّادُ زينةٌ والصفحةُ نفسُها تقول ما تعذّر */
export async function refreshDeliveryAttention(country: CountryCode): Promise<void> {
  reading = country;
  try {
    const answer = await getDeliveryAttention(country);
    if (reading !== country) return;
    held = { country, answer };
    listeners.forEach((listener) => listener());
  } catch {
    /* العدّادُ القديمُ يبقى حتى القراءة التالية */
  }
}

export function useDeliveryAttention(country: CountryCode, wanted: boolean, every: number): DeliveryAttention | null {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    const listener = () => redraw((value) => value + 1);
    listeners.add(listener);
    void refreshDeliveryAttention(country);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshDeliveryAttention(country);
    }, every * 1000);
    return () => {
      listeners.delete(listener);
      window.clearInterval(timer);
    };
  }, [country, wanted, every]);
  return wanted && held?.country === country ? held.answer : null;
}
