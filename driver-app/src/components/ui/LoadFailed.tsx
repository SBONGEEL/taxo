/** **تعذّرت القراءة** — الخطأُ بنصّه وزرُّ «أعد المحاولة» في وسط المساحة (`design/TAXO-UI-RULES.md` §٦: لا دوّامةٌ بلا نهاية ولا صفحةٌ فارغة).
 *
 *  قِيس ١٥/١٢ بطلباتٍ ساقطةٍ عمداً (`tools/check-native/fail-run.mjs`): الرئيسيةُ وحسابي وصفحةُ المؤسِّس كانت تدور إلى الأبد حين يتعذّر
 *  ملفُّ الكبتن — بلا رسالةٍ ولا زرّ. */
import { CenteredMessage } from "@/components/ui/Feedback";
import { tr } from "@/lib/i18n";
import { Icon } from "@/taxo2";

export function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <CenteredMessage>
      <p className="t2-note danger" role="alert">
        <Icon name="error" fill />
        {message}
      </p>
      <button type="button" className="t2-button action" onClick={onRetry}>
        {tr("أعد المحاولة")}
      </button>
    </CenteredMessage>
  );
}
