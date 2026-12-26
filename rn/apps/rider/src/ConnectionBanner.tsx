// **شريطُ الاتصال** بمنطق `components/ConnectionBanner.tsx` الحاليّ ونصوصه حرفاً: يظهر فوق كلِّ شاشةٍ حين لا يكون الاتصالُ سليماً،
// **ويعيد المحاولةَ فعلاً** كلَّ عشر ثوانٍ بنداءٍ خفيفٍ لـ`/config` — فإن أجاب الخادمُ اختفى. ولا يحاول والجهازُ بلا شبكة.
// (رُئي نقصُه على S21 في 2186: قُطعت الشبكةُ وسط رحلةٍ ولم تقل الشاشةُ شيئاً.)

import { useEffect } from 'react';
import { ConnectionPill } from '@taxo/ui';

import { api } from '@/api/client';
import { useConnection } from '@/lib/connection';
import { tr } from '@/lib/i18n';

const RETRY_MS = 10_000;

export function ConnectionBanner() {
  const state = useConnection();
  useEffect(() => {
    if (state === 'ok' || state === 'offline') return undefined;
    const timer = setInterval(() => {
      api.get('/config', { anonymous: true }).catch(() => undefined);
    }, RETRY_MS);
    return () => clearInterval(timer);
  }, [state]);

  if (state === 'ok') return null;
  const text =
    state === 'offline'
      ? tr('لا يوجد اتصال بالإنترنت')
      : state === 'down'
        ? tr('الخدمة متوقفة مؤقتاً، نعمل على إصلاحها')
        : tr('اتصالك بالإنترنت ضعيف أو غير مستقر — نعيد المحاولة تلقائياً');
  return <ConnectionPill text={text} hint={state === 'weak' ? tr('جرّب التبديل بين Wi-Fi وبيانات الهاتف') : null} down={state === 'down'} />;
}
