// **جولةُ الكابتن** — بطاقاتُ `lib/app-tour.tsx` الحاليّ بنصوصها؛ والمنطقُ في `@taxo/ui → AppTour`.
// **ولا تحجب عملَه**: يُخفيها عرضٌ واردٌ أو رحلةٌ جارية ثمّ تعود من حيث كانت. **وتسبقها جولةُ الأذونات** لكابتنٍ معتمَد.

import { useState } from 'react';
import { AppTour, type TourCard } from '@taxo/ui';

import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { walkDone } from '@/lib/permission-walk';
import { isActive, useRide } from '@/lib/ride';

import { PermissionWalk } from './account/PermissionWalk';
import { useAppState } from './state';

const CARDS: readonly TourCard[] = [
  { icon: 'power', title: tr('ابدأ الاستقبال متى شئت'), body: tr('اضغط «ابدأ الاستقبال» فتصلك الطلبات القريبة، و«إيقاف الاستقبال» حين تنهي نوبتك.') },
  { icon: 'offers', title: tr('الأجرة قبل القبول'), body: tr('كل عرضٍ يحمل الأجرة والمسافة ونقطة الالتقاط، وتقرّر أنت.') },
  { icon: 'nav', title: tr('الطريق والراكب أمامك'), body: tr('إرشادٌ إلى الراكب ثمّ إلى وجهته، ومحادثةٌ ومكالمةٌ بلا كشف الأرقام.') },
  { icon: 'cash', title: tr('أرباحك ومحفظتك'), body: tr('ترى ما كسبته رحلةً رحلة، وتسحب من محفظتك، وتختار خطة الاشتراك التي تناسبك.') },
];

export function Tour() {
  const { user } = useAppState();
  const { profile } = useDriver();
  const { ride, offer } = useRide();
  const [walked, setWalked] = useState(walkDone);
  const held = isActive(ride) || offer !== null;
  if (user && !user.deletion_due_at && profile?.driver.status === 'approved' && !walked) return held ? null : <PermissionWalk onDone={() => setWalked(true)} />;
  return (
    <AppTour
      cards={CARDS}
      signedIn={Boolean(user) && !user?.deletion_due_at}
      held={held}
      text={{ skip: tr('تخطٍّ'), back: tr('السابق'), next: tr('التالي'), start: tr('ابدأ'), progress: (index, count) => tr('{0} من {1}', { 0: index, 1: count }) }}
    />
  );
}
