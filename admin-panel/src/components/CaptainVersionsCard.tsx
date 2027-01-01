/** **تحديثُ الكباتن** (أمرُ المالك ١/١/٢٠٢٧) — كم حدّث وكم بقي، ومن بقي باسمه ورقمه ليتواصل معه المالك.
 *
 * **الأنشطُ أوّلاً** (أمرُه بعد الظهر) ولكلٍّ زرٌّ يفتح محادثةَ واتساب معه. ومن لا تطبيقَ نشطاً عنده لا تظهر له شاشةُ التحديث، فلا يعلم إلا باتّصال.
 */
import { useState } from "react";
import { Link } from "react-router-dom";

import { getCaptainVersions } from "@/api/endpoints";
import type { CaptainVersions } from "@/api/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { sinceNow } from "@/lib/format";
import { usePoll } from "@/lib/poll";
import { digits } from "@/lib/utils";

const FIRST = 12;

const words = (name: string) =>
  `مرحباً ${name}، معك TAXO. حتى تصلك الطلبات حدّث تطبيق الكابتن من هنا: https://play.google.com/store/apps/details?id=ly.tajora.driver\nإذا ما زبط معك التحديث احكيلي.`;

export function CaptainVersionsCard() {
  const { country } = useCountry();
  const { data, error } = usePoll<CaptainVersions>(() => getCaptainVersions(country), 60_000, `captain-versions-${country}`);
  const [all, setAll] = useState(false);
  if (!data) return error ? <ErrorNote message={error} /> : <Spinner />;
  const n = (value: number) => digits(String(value));
  const rows = all ? data.rows : data.rows.slice(0, FIRST);
  return (
    <section className="mb-16 rounded-16 border border-line bg-surface p-16" data-testid="captain-versions" data-topic-icon="system_update">
      <h2 className="text-15 font-bold text-ink">تحديث تطبيق الكابتن</h2>
      <p className="mt-4 text-12.5 leading-note text-muted">
        {data.minimum === null
          ? "لا حدَّ للاستقبال الآن: أيُّ نسخةٍ تستقبل الطلبات."
          : `من لم يحدّث إلى ${n(data.minimum)} لا يصبح متصلاً، وحسابه والدعم مفتوحان له.`}
      </p>
      <div className="mt-12 flex flex-wrap gap-8">
        <Badge tone="ok">حدّث {n(data.updated)}</Badge>
        <Badge tone={data.remaining > 0 ? "warn" : "muted"}>بقي {n(data.remaining)}</Badge>
        <Badge tone={data.online_now < data.online_yesterday ? "warn" : "ok"}>متصل الآن {n(data.online_now)} · أمس في الوقت نفسه {n(data.online_yesterday)}</Badge>
      </div>
      {rows.length > 0 ? (
        <ul className="mt-12 grid gap-8">
          {rows.map((row) => (
            <li key={row.driver_id} className="flex flex-wrap items-center justify-between gap-8 border-t border-line pt-8">
              <span className="min-w-0">
                <Link to={`/drivers?q=${encodeURIComponent(row.phone)}&open=${row.driver_id}`} className="text-13 font-semibold text-ink">
                  {row.name}
                </Link>
                <span className="block text-11.5 text-muted">
                  {row.city ?? "بلا مدينة"}
                  {row.online ? " · متصل الآن" : row.last_seen_at ? ` · آخر ظهور ${sinceNow(row.last_seen_at)}` : " · لم يظهر"}
                  {row.build === null ? " · نسخة قديمة" : ` · النسخة ${n(row.build)}`}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-8">
                <Badge tone={row.state === "call" ? "danger" : "muted"}>{row.state === "call" ? "لا تظهر له الشاشة — تواصل معه" : "تظهر له شاشة التحديث"}</Badge>
                <a href={`tel:${row.phone}`} dir="ltr" className="text-12.5 font-semibold text-ink">
                  {row.phone}
                </a>
                {/* **يفتح المحادثةَ ولا يرسل** — المالكُ يقرأ النصَّ ويضغط الإرسالَ بيده، لكلِّ كابتنٍ على حدة */}
                <a
                  href={`https://wa.me/${row.phone.replace(/\D/g, "")}?text=${encodeURIComponent(words(row.name))}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-12 border border-line px-14 py-9 text-12.5 font-semibold text-ink"
                >
                  راسله على واتساب
                </a>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {data.rows.length > FIRST ? (
        <div className="mt-12">
          <Button variant="ghost" onClick={() => setAll((was) => !was)}>
            {all ? "أقلّ" : `كلّهم (${n(data.rows.length)})`}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
