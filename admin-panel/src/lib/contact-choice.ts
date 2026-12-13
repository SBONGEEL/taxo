/** **قرارُ «افتح بأي واتساب؟» و«الاتصال من أي شريحة؟»** (أمرُ المالك ٢٠٢٦-١٢-١٣) — بلا هاتفٍ ولا ملحق، فيُقاس وحدَه
 *  (`tests/contact-apps.test.ts`). والهاتفُ في `contact-apps.ts`. */

export interface ContactOption {
  id: string;
  label: string;
}

export type Choice = { kind: "direct"; option: ContactOption } | { kind: "ask"; options: ContactOption[] } | { kind: "fallback" };

/** لا شيء ⇐ الطريقُ القديم · واحدٌ ⇐ مباشرة · المتذكَّرُ موجودٌ ⇐ مباشرة · وإلا يُسأل. */
export function choose(options: ContactOption[], remembered: string | null): Choice {
  if (options.length === 0) return { kind: "fallback" };
  if (options.length === 1) return { kind: "direct", option: options[0] };
  const kept = remembered ? options.find((option) => option.id === remembered) : undefined;
  return kept ? { kind: "direct", option: kept } : { kind: "ask", options };
}

export function phoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}
