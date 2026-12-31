/** **«ركّابٌ ينتظرون كابتناً»** — اختصارُ الرئيسيّة (أمرُ المالك ٣١/١٢/٢٠٢٦ الثاني، البند ٢): العددُ الآن، يتحدّث وحدَه، وضغطةٌ تفتح الإرسال.
 *
 * **وعنوانُه ليس `h2` بقصد** — `Topics` يجعل كلَّ قسمٍ بعنوانه لساناً يُخفى، وهذا يبقى ظاهراً دون تمرير. ولمن يملك `captain.send` وحدَه. */
import { Link } from "react-router-dom";

import { countWaitingRides } from "@/api/endpoints";
import { useCountry } from "@/lib/country";
import { CAPTAIN_SEND, useHolds } from "@/lib/permissions";
import { usePoll } from "@/lib/poll";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

const REFRESH_MS = 5_000;

export function WaitingRidesCard() {
  const { country } = useCountry();
  const allowed = useHolds(CAPTAIN_SEND) === true;
  const { data } = usePoll(allowed ? () => countWaitingRides(country) : null, REFRESH_MS, country);
  if (!allowed || data === null) return null;
  const some = data.waiting > 0;
  return (
    <Link to="/waiting-rides" className={some ? "ad-waitcard on" : "ad-waitcard"} data-testid="home-waiting-rides">
      <Icon name="pending_actions" />
      <span className="ad-waitcard-text">
        <b>{some ? "ركّاب ينتظرون كابتناً الآن" : "لا أحد ينتظر كابتناً الآن"}</b>
        <span>{some ? "افتح القائمة وأرسل كابتناً" : "يظهر هنا كلُّ راكبٍ لم يقبله كابتن بعد"}</span>
      </span>
      <span className="ad-waitcard-count" aria-live="polite">
        {digits(String(data.waiting))}
      </span>
    </Link>
  );
}
