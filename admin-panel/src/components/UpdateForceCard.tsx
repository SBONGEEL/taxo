/** **التحديثُ الإجباريّ** (أمرُ المالك ١/١/٢٠٢٧ مساءً): مفتاحٌ للراكب ومفتاحٌ للكابتن في الدولة المختارة أعلى اللوحة، ومعه كم حدّث وكم بقي.
 *
 * والقائمةُ **من لا تبلغهم صفحةُ التحديث** — لم يفتحوا التطبيقَ منذ عُرفت النسخ، فيصلهم إشعارٌ واحدٌ كلَّ يوم حتى يحدّثوا.
 */
import { useState } from "react";

import { ApiError } from "@/api/client";
import { getUpdateForce, switchUpdateForce } from "@/api/endpoints";
import type { UpdateForce } from "@/api/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { Switch } from "@/components/ui/Field";
import { useCountry } from "@/lib/country";
import { sinceNow } from "@/lib/format";
import { usePoll } from "@/lib/poll";
import { digits } from "@/lib/utils";

const NAME = { rider: "تطبيق الراكب", driver: "تطبيق الكابتن" } as const;
const COUNTRY = { JO: "الأردن", LY: "ليبيا", DZ: "الجزائر" } as const;

export function UpdateForceCard() {
  const { country } = useCountry();
  const { data, error, refresh } = usePoll<UpdateForce[]>(() => getUpdateForce(country), 60_000, `update-force-${country}`);
  const [asking, setAsking] = useState<UpdateForce | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return error ? <ErrorNote message={error} /> : <Spinner />;
  const n = (value: number) => digits(String(value));

  async function apply(row: UpdateForce) {
    setBusy(true);
    setFailed(null);
    try {
      await switchUpdateForce(row.app, country, !row.on);
      refresh();
    } catch (caught) {
      setFailed(caught instanceof ApiError ? caught.message : "تعذّر التغيير");
    } finally {
      setBusy(false);
      setAsking(null);
    }
  }

  return (
    <section className="mb-16 rounded-16 border border-line bg-surface p-16" data-testid="update-force" data-topic-icon="system_update">
      <h2 className="text-15 font-bold text-ink">التحديث الإجباري · {COUNTRY[country]}</h2>
      <p className="mt-4 text-12.5 leading-note text-muted">
        من نسخته أقدم من {n(data[0]?.minimum ?? 0)} تظهر له صفحة التحديث وحدها حين يفتح التطبيق. ومن عنده رحلة أو طلب لا تظهر له حتى ينتهي.
      </p>
      {failed ? <ErrorNote message={failed} /> : null}
      {data.map((row) => (
        <div key={row.app} className="mt-12 border-t border-line pt-12" data-testid={`force-${row.app}`}>
          <div className="flex items-center justify-between gap-10">
            <h3 className="text-13 font-bold text-ink">{NAME[row.app]}</h3>
            <Switch checked={row.on} onChange={() => setAsking(row)} label={`إجبار ${NAME[row.app]}`} disabled={busy} />
          </div>
          <div className="mt-8 flex flex-wrap gap-8">
            <Badge tone="ok">حدّث {n(row.updated)}</Badge>
            <Badge tone={row.remaining > 0 ? "warn" : "muted"}>بقي {n(row.remaining)}</Badge>
            <Badge tone="muted">لا تظهر لهم الصفحة {n(row.unseen)}</Badge>
          </div>
          {asking?.app === row.app ? (
            <div className="mt-10 rounded-12 border border-danger p-12">
              <p className="text-12.5 leading-note text-ink">
                {row.on ? `توقف الإجبار في ${COUNTRY[country]}؟ يعود أصحاب النسخ القديمة إلى استعمالها.` : `تشغّل الإجبار في ${COUNTRY[country]}؟ لا يستعمل ${n(row.remaining)} التطبيق حتى يحدّثوه.`}
              </p>
              <div className="mt-8 flex flex-wrap gap-6">
                <Button type="button" size="sm" variant="danger" disabled={busy} onClick={() => void apply(row)}>
                  {row.on ? "نعم، أوقفه" : "نعم، شغّله"}
                </Button>
                <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setAsking(null)}>
                  إلغاء
                </Button>
              </div>
            </div>
          ) : null}
          {row.rows.length > 0 ? (
            <div className="mt-8">
              <Button variant="ghost" size="sm" onClick={() => setOpen((was) => (was === row.app ? null : row.app))}>
                {open === row.app ? "إخفاء الأسماء" : "من لم يحدّث"}
              </Button>
              {open === row.app ? (
                <ul className="mt-8 grid gap-8">
                  {row.rows.map((person) => (
                    <li key={person.user_id} className="flex flex-wrap items-center justify-between gap-8 border-t border-line pt-8">
                      <span className="min-w-0">
                        <span className="block text-13 font-semibold text-ink">{person.name}</span>
                        <span className="block text-11.5 text-muted">
                          {person.last_seen_at ? `آخر ظهور ${sinceNow(person.last_seen_at)}` : "لم يظهر"}
                          {person.sees ? "" : " · لا تبلغه الصفحة، يصله إشعار يومي"}
                        </span>
                      </span>
                      <a href={`tel:${person.phone}`} dir="ltr" className="text-12.5 font-semibold text-ink">
                        {person.phone}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ))}
    </section>
  );
}
