/** **شريطا تطبيق المشرف** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١) — فوق كلِّ صفحة، ولا يظهر أيٌّ منهما في المتصفّح عادةً:
 *  «دون اتّصال» حين تُعرض قوائمُ محفوظة، و«إصدارٌ جديد» حين نُشرت حزمةٌ أعلى من المثبَّتة. */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { useAdminUpdate } from "@/lib/admin-update";
import { offlineSince, onOfflineChange } from "@/lib/offline-cache";
import { Icon } from "@/taxo2";

function clock(at: number): string {
  return new Date(at).toLocaleString("ar-JO-u-nu-latn", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" });
}

export function AppNotices() {
  const [since, setSince] = useState<number | null>(offlineSince);
  useEffect(() => onOfflineChange(setSince), []);
  const update = useAdminUpdate();
  return (
    <>
      {since !== null ? (
        <div className="ad-notice ad-notice-offline" role="status" data-testid="offline-bar">
          <Icon name="cloud_off" />
          <span className="ad-notice-text">دون اتّصال — تُعرض آخرُ نسخةٍ محمَّلة ({clock(since)})، والأفعالُ تنتظر عودةَ الشبكة</span>
        </div>
      ) : null}
      {update ? (
        <div className="ad-notice ad-notice-update" role="status" data-testid="update-bar">
          <Icon name="system_update" />
          <span className="ad-notice-text">
            إصدارٌ جديدٌ من تطبيق المشرف ({update.latest.version_name ?? update.latest.version_code}) — المثبَّت {update.installed.name}
          </span>
          <Link to="/admin-app?update=1" className="ad-notice-act">
            حدِّث
          </Link>
        </div>
      ) : null}
    </>
  );
}
