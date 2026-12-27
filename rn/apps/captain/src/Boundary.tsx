// **حدُّ الخطأ بنصوص التطبيق الحاليّ وتقريرِه** — الرسمُ في `@taxo/ui` (`ErrorBoundary`)، والإرسالُ بمنطق `lib/crash-reports` المنقول:
// بصمةٌ لا معرّف، والمسارُ قالبٌ بلا أرقام، وسقفُ جلسة، ومفتاحُ «إرسال تقارير الأعطال» في الإعدادات.

import type { ReactNode } from 'react';
import { ErrorBoundary } from '@taxo/ui';

import { reportBoundary, sendUserReport } from '@/lib/crash-reports';
import { tr } from '@/lib/i18n';

export function Boundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary
      texts={{
        title: tr('حدث خطأ في هذه الشاشة'),
        body: tr('لم يقع شيءٌ على حسابك أو رحلتك — المشكلة في العرض وحده. أعد المحاولة، وإن تكررت أبلغ الدعم.'),
        retry: tr('أعد المحاولة'),
        report: tr('أرسل تقريراً'),
        question: tr('ماذا كنت تفعل حين توقفت الشاشة؟'),
        warning: tr('لا تكتب رقمك أو رمز التحقق — تُحجب هذه تلقائياً قبل الحفظ.'),
        send: tr('إرسال'),
        sending: tr('يُرسل…'),
        sent: tr('وصل التقرير — شكراً لك.'),
        queued: tr('سيُرسل التقرير حين تعود الشبكة.'),
      }}
      onCaught={reportBoundary}
      onSend={sendUserReport}
    >
      {children}
    </ErrorBoundary>
  );
}
