// نسخُ نصٍّ في المتصفّح — داخل لمسةٍ (`clipboard.ts` للهاتف)
export function copyText(text: string): boolean {
  if (!navigator.clipboard) return false;
  void navigator.clipboard.writeText(text).catch(() => undefined);
  return true;
}
