/** **صندوقُ «؟»** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، البند ٣-ب): القالبُ عنوانٌ وسطرُ وصفٍ واحد، **والشرحُ الطويلُ مطويٌّ هنا** يُفتح لمن أراده.
 *  `<details>` لا حالةٌ في React: يُفتح بلوحة المفاتيح ويقرؤه قارئُ الشاشة بلا شيفرة. */
import type { ReactNode } from "react";

import { Icon } from "@/taxo2";

export function HelpBox({ children, label = "شرح" }: { children: ReactNode; label?: string }) {
  return (
    <details className="ad-help">
      <summary aria-label={label}>
        <Icon name="help" />
        <span>{label}</span>
      </summary>
      <div className="ad-help-body">{children}</div>
    </details>
  );
}
