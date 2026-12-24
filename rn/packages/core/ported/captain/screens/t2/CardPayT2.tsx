// @taxo-shim-of driver-app/src/screens/t2/CardPayT2.tsx
// **بديلٌ بلا شاشة الويب**: الأصلُ شاشةُ الدفع بالبطاقة كاملةً (تستورد `@capacitor/core` والتنقّلَ بالمتصفّح)، والنسخةُ الجديدة تحتاج منه
// **اختيارَ طريقة البطاقة والعملات الرقميّة وحارسَ السعر** وحدَها — حرفاً كما في الأصل، ويقيس ذلك `rn/tools/check-ported.mjs`.
// و«أيُشعَل Digistore24/Freemius في هذه النسخة» يُكتب في التطبيق: النسخةُ الجديدة غلافٌ أصليٌّ دائماً (قناةُ Play).

import type { PayMethod, PaymentRequestPurpose } from "@/api/types";

/** **طريقةُ البطاقة المصرفية من طرق السوق** — هي وحدَها تحمل عملةَ خصمٍ أخرى */
export function bankCardMethod(methods: PayMethod[] | null | undefined, digistoreOn = true, freemiusOn = false): PayMethod | null {

  const cards =
    methods?.filter(
      (row) =>
        row.gateway &&
        row.charge_currency &&
        !row.crypto &&
        (digistoreOn || row.code !== DIGISTORE24) &&
        (freemiusOn || row.code !== FREEMIUS),
    ) ?? [];
  return cards.find((row) => row.code === "whop_card") ?? cards[0] ?? null;
}

/** **صفُّ Digistore24 في طرق السوق** (`0188`) */
export const DIGISTORE24 = "digistore24_card";

/** **صفُّ Freemius في طرق السوق** (`0194`) — البوّابةُ الاحتياطيّة، لنسخة الموقع وحدَها */
export const FREEMIUS = "freemius_card";

export function cardFits(method: PayMethod | null | undefined, amount: string | null | undefined): boolean {
  if (!method || amount == null) return false;
  const fixed = method.fixed_amounts ?? [];
  if (fixed.length === 0) return true;
  const mills = (value: string) => Math.round(Number(value) * 1000);
  return fixed.some((value) => mills(value) === mills(amount));
}

/** **طريقةُ العملات الرقميّة من طرق السوق** (MoonPay Commerce، أمرُ المالك ٢٠٢٦-١١-١٤) — لا عملةَ خصمٍ لها، وتُعرف بـ`crypto` */
export function cryptoMethod(methods: PayMethod[] | null | undefined): PayMethod | null {
  return methods?.find((row) => row.gateway && row.crypto) ?? null;
}
