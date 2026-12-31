// **صفحاتُ «حسابي» للراكب** — ما بُني منها يُفتح فوق الشريط، ومسارُه في التطبيق الحاليّ يقود إليه (من صفٍّ أو إشعارٍ أو لافتة).
// وما لم يُبنَ بعدُ ليس هنا: صفُّه يقول ذلك باسمه، ويُضاف مسارُه هنا يومَ تُبنى شاشتُه.

export type RiderPage =
  | 'profile'
  | 'help'
  | 'legal'
  | 'licenses'
  | 'cards'
  | 'delete'
  | 'settings'
  | 'permissions'
  | 'places'
  | 'referrals'
  | 'bookings'
  | 'commute'
  | 'commutes'
  | 'intercity'
  | 'intercity-bookings'
  | 'women'
  | 'feedback'
  | 'feedback-mine'
  | 'wallet-card'
  | 'wallet-topup'
  | 'wallet-transfer'
  | 'loyalty'
  | 'gift-points'
  | 'packages'
  | 'plans'
  // بلا مسارٍ في التطبيق الحاليّ — شاشةٌ جديدةٌ بقرار المالك، بابُها صفٌّ في «حسابي»
  | 'place-cards'
  // «ادعُ 100 صديق» (أمرُ المالك ٣١/١٢) — بابُه بطاقتُه في «عروضي» وبطاقةُ الفتح وإشعارُ مكافأته
  | 'invite-goal'
  | 'invite-goal-small';

/** مساراتُ التطبيق الحاليّ (`customer-app/src/App.tsx`) ⇐ صفحاتُ هذه النسخة */
export const PAGE_OF_PATH: Readonly<Record<string, RiderPage>> = {
  '/account/profile': 'profile',
  '/account/help': 'help',
  '/account/legal': 'legal',
  '/account/licenses': 'licenses',
  '/account/cards': 'cards',
  '/account/delete': 'delete',
  '/account/settings': 'settings',
  '/account/permissions': 'permissions',
  '/account/places': 'places',
  '/account/referrals': 'referrals',
  '/account/bookings': 'bookings',
  '/account/commute': 'commute',
  '/account/commutes': 'commutes',
  '/account/intercity': 'intercity',
  '/account/intercity/bookings': 'intercity-bookings',
  '/account/women': 'women',
  '/account/feedback': 'feedback',
  '/account/feedback/mine': 'feedback-mine',
  '/wallet/card': 'wallet-card',
  '/wallet/transfer': 'wallet-transfer',
  '/loyalty': 'loyalty',
  '/gift-points': 'gift-points',
  '/packages': 'packages',
  '/plans': 'plans',
  '/offers/invite-goal': 'invite-goal',
};
