// **جولةُ الراكب** — بطاقاتُ `lib/app-tour.tsx` الحاليّ بنصوصها؛ والمنطقُ في `@taxo/ui → AppTour`.

import { AppTour, type TourCard } from '@taxo/ui';

import { tr } from '@/lib/i18n';

import { useAppState } from './state';

const CARDS: readonly TourCard[] = [
  { icon: 'pin', title: tr('اطلب رحلتك بلمسة'), body: tr('اختر وجهتك، وثبّت نقطة الالتقاط على الخريطة، وأقربُ كابتن يصلك.') },
  { icon: 'offers', title: tr('السعر قبل التأكيد'), body: tr('ترى الأجرة قبل أن تطلب، ولا مفاجآت في نهاية الرحلة.') },
  {
    icon: 'share',
    title: tr('تابع كابتنك وشارك رحلتك'),
    body: tr('ترى السيارة على الخريطة لحظةً بلحظة، وتراسل الكابتن أو تتصل به بلا كشف رقمك، وترسل رابط رحلتك لمن تحب.'),
  },
  { icon: 'wallet', title: tr('ادفع كما يناسبك'), body: tr('نقداً أو من محفظتك أو بالطرق المتاحة في بلدك، وإيصالٌ لكل رحلة.') },
];

export function Tour() {
  const { user } = useAppState();
  return (
    <AppTour
      cards={CARDS}
      signedIn={Boolean(user) && !user?.deletion_due_at}
      text={{ skip: tr('تخطٍّ'), back: tr('السابق'), next: tr('التالي'), start: tr('ابدأ'), progress: (index, count) => tr('{0} من {1}', { 0: index, 1: count }) }}
    />
  );
}
