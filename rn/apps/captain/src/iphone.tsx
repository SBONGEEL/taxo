// **ما يخصّ كابتنَ الآيفون** (`iphone.web.tsx`) — ولا شيءَ منه على أندرويد: خدمتُه تعمل والشاشةُ مقفلة.

export const beforeStart = (): Promise<boolean> => Promise.resolve(true);
export function useAwake(_online: boolean): void {
  // الخدمةُ الأصليّةُ تكفي
}
export function IphoneStart(): null {
  return null;
}
/** إشعارُ «طلب قريب» من عامل الرسائل في المتصفّح — ولأندرويد بابُه (`lib/push`) */
export function useIphoneNearby(_open: (alertId: string) => void): void {
  // لا شيء
}
