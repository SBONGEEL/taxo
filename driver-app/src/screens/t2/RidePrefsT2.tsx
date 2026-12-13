/** **تفضيلاتُ الراكب** (أمرُ المالك ٢٠٢٦-١٢-١٣ — SPEC §١٦٦، لوحةُ 7nQtGephB7z4yH8vzYUXbv) — في بطاقة الطلب قبل القبول وأثناء الرحلة.
 *  الأسماءُ كما كانت لحظةَ الطلب (لقطةٌ من الخلفية)، والملاحظةُ بلا هاتفٍ ولا رابط. **لا تغيّر الأجرة.** وبلا تفضيلاتٍ لا شيءَ يُرسم. */
import type { Ride } from "@/api/types";
import { tr } from "@/lib/i18n";

export function RidePrefsT2({ ride, compact = false }: { ride: Pick<Ride, "preferences">; compact?: boolean }) {
  const prefs = ride.preferences;
  if (!prefs || (prefs.items.length === 0 && !prefs.note)) return null;
  return (
    <div className={compact ? "t2-ride-prefs compact" : "t2-ride-prefs"} data-testid="ride-prefs">
      <span className="t2-ride-prefs-title">{tr("تفضيلاتُ الراكب")}</span>
      {prefs.items.length > 0 ? (
        <div className="t2-ride-prefs-chips">
          {prefs.items.map((item) => (
            <span key={item.key} className="t2-ride-pref">
              {tr(item.label)}
            </span>
          ))}
        </div>
      ) : null}
      {prefs.note ? <p className="t2-ride-prefs-note">«{prefs.note}»</p> : null}
    </div>
  );
}
