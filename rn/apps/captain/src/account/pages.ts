// صفحاتُ الكابتن التي تُفتح فوق الشريط — من «حسابي» ومن بلاطات الرئيسيّة ومن إشعار — والرجوعُ يعيد إلى حيث فُتحت.
// تُزاد هنا كلُّ صفحةٍ تُبنى، فيسقط الفحصُ إن بقي لها بابٌ بلا شاشة.

export type CaptainPage = 'subscription' | 'vehicle' | 'settings' | 'referrals' | 'offers' | 'feedback' | 'licenses' | 'delete' | 'permissions' | 'founder' | 'savings' | 'cards' | 'advances' | 'garage' | 'women' | 'store' | 'services' | 'guarantees' | 'commutes' | 'intercity' | 'parcels' | 'sell-cards';

/** مسارُ التطبيق الحاليّ ⇐ صفحتُه هنا (روابطُ الإشعارات تحمل المسارَ نفسَه) */
export const PAGE_OF_PATH: Record<string, CaptainPage> = {
  '/subscription': 'subscription',
  '/account/vehicle': 'vehicle',
  // «وثائقك» لكابتنٍ معتمد: المركبةُ ووثائقُها — ومن لم يُعتمد بعدُ يفتح له الدخولُ خطوةَ الوثائق نفسَها
  '/register/documents': 'vehicle',
  '/account/settings': 'settings',
  '/account/referrals': 'referrals',
  '/account/offers': 'offers',
  '/account/feedback': 'feedback',
  '/account/feedback/mine': 'feedback',
  '/account/licenses': 'licenses',
  '/account/delete': 'delete',
  '/account/permissions': 'permissions',
  '/account/founder': 'founder',
  '/account/savings': 'savings',
  '/account/cards': 'cards',
  '/account/advances': 'advances',
  '/account/sell-cards': 'sell-cards',
  '/account/garage': 'garage',
  '/account/garage/store': 'store',
  '/account/settings/women': 'women',
  // «عروض» من «كل الخدمات» (`/services/offers` ⇐ `/subscription/plans`): الباقاتُ داخل صفحة «الاشتراك» هنا
  '/subscription/plans': 'subscription',
  '/services': 'services',
  '/guarantees': 'guarantees',
  '/commutes': 'commutes',
  '/intercity': 'intercity',
  '/services/parcel': 'parcels',
};
