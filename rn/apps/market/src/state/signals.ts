// إشارةُ «تغيّر طلب» من القناة الحيّة إلى الشاشة المفتوحة — بينهما ولا يعرف أحدُهما الآخر.
const listeners = new Set<(orderId: string) => void>();

export function onOrderChanged(handler: (orderId: string) => void): () => void {
  listeners.add(handler);
  return () => listeners.delete(handler);
}

export function orderChanged(orderId: string): void {
  for (const tell of listeners) tell(orderId);
}
