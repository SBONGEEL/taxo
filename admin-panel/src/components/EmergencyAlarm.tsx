/** **طوارئُ وصلت ولم يفتحها أحد** (أمرُ المالك ١/١/٢٠٢٧) — تنبيهٌ أحمرُ فوق كلِّ صفحةٍ مع صوت، **ويختفي عند الجميع حين يفتحها أحدُهم**.
 *
 *  الصوتُ حين يظهر، ثمّ كلَّ عشرين ثانيةً ما دام قائماً والصفحةُ أمامه. و«فُتحت» يكتبها الخادم (`opened_at`) حين تُعرض في صفحة الطوارئ — لا
 *  إغلاقٌ بزرٍّ من غير نظر. ولمن يرى صفحةَ الطوارئ وحدَه. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import { unopenedEmergencies } from "@/api/endpoints";
import { useNavAccess } from "@/components/Shell";
import { playTone } from "@/lib/alerts";
import { useSession } from "@/lib/session";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

const ASK_MS = 15_000;
const SOUND_MS = 20_000;

export function EmergencyAlarm() {
  const { user } = useSession();
  const allowed = useNavAccess()("/emergencies") && user !== null;
  const { pathname } = useLocation();
  const [count, setCount] = useState(0);
  const loud = useRef(0);

  const ask = useCallback(() => {
    if (document.visibilityState === "hidden") return;
    unopenedEmergencies()
      .then((answer) => setCount(answer.count))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!allowed) return undefined;
    ask();
    const every = window.setInterval(ask, ASK_MS);
    document.addEventListener("visibilitychange", ask);
    window.addEventListener("taxo:emergency-opened", ask);
    window.addEventListener("taxo:admin-alert", ask);
    return () => {
      window.clearInterval(every);
      document.removeEventListener("visibilitychange", ask);
      window.removeEventListener("taxo:emergency-opened", ask);
      window.removeEventListener("taxo:admin-alert", ask);
    };
  }, [allowed, ask]);

  const on = allowed && count > 0 && pathname !== "/emergencies";
  useEffect(() => {
    if (!on) return undefined;
    const ring = () => {
      if (document.visibilityState !== "visible" || Date.now() - loud.current < SOUND_MS - 1_000) return;
      loud.current = Date.now();
      playTone("problem");
    };
    ring();
    const every = window.setInterval(ring, SOUND_MS);
    return () => window.clearInterval(every);
  }, [on, count]);

  if (!on) return null;
  return (
    <Link to="/emergencies" className="ad-alarm" role="alert" data-testid="emergency-alarm">
      <Icon name="warning" />
      <b>{count === 1 ? "حالةُ طوارئ جديدة لم يفتحها أحد" : `${digits(String(count))} حالاتِ طوارئ جديدة لم يفتحها أحد`}</b>
      <span>افتح الآن</span>
    </Link>
  );
}
