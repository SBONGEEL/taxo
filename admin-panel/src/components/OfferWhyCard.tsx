/** **لماذا رفض الكباتن؟** (أمرُ المالك ١/١/٢٠٢٧ ليلاً، SPEC §١٩٣) — الأسبابُ بأعدادها لكلِّ يومٍ ومدينة، ومعها: هل رنّ الهاتف، وهل سمعه الكابتن.
 *
 * والأسبابُ يقولها الكابتنُ بضغطةٍ ويمكنه تخطّيها — فما لم يُقل يُكتب «بلا سبب».
 */
import { useState } from "react";

import { getOffersWhy } from "@/api/endpoints";
import type { OffersWhy } from "@/api/types";
import { Badge } from "@/components/ui/Badge";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { usePoll } from "@/lib/poll";
import { digits } from "@/lib/utils";

const REASON: Record<string, string> = {
  far: "الراكب بعيد",
  low_fare: "الأجرة قليلة",
  destination: "الوجهة لا تناسبه",
  busy: "مشغول",
  other: "سبب آخر",
  none: "بلا سبب",
};
const SPANS = [1, 7, 30] as const;

export function OfferWhyCard() {
  const { country } = useCountry();
  const [days, setDays] = useState<number>(7);
  const { data, error } = usePoll<OffersWhy>(() => getOffersWhy(country, days), 60_000, `offers-why-${country}-${days}`);
  const n = (value: number) => digits(String(value));
  const total: Record<string, number> = {};
  for (const row of data?.rows ?? []) for (const [reason, count] of Object.entries(row.reasons)) total[reason] = (total[reason] ?? 0) + count;
  const top = Object.entries(total).sort((a, b) => b[1] - a[1]);

  return (
    <section className="mb-16 rounded-16 border border-line bg-surface p-16" data-testid="offers-why" data-topic-icon="help">
      <div className="flex flex-wrap items-center justify-between gap-10">
        <h2 className="text-15 font-bold text-ink">لماذا رفض الكباتن؟</h2>
        <div className="flex gap-6">
          {SPANS.map((span) => (
            <button
              key={span}
              type="button"
              aria-pressed={span === days}
              onClick={() => setDays(span)}
              className={`rounded-10 border px-10 py-6 text-12.5 font-bold ${span === days ? "border-ink bg-ink text-surface" : "border-line text-ink"}`}
            >
              {span === 1 ? "يوم" : `${n(span)} ${span === 7 ? "أيام" : "يوماً"}`}
            </button>
          ))}
        </div>
      </div>
      {!data ? (
        error ? <ErrorNote message={error} /> : <Spinner />
      ) : data.rows.length === 0 ? (
        <p className="mt-8 text-12.5 text-muted">لا عروض في هذه المدة.</p>
      ) : (
        <>
          <div className="mt-12 flex flex-wrap gap-8">
            {top.length === 0 ? <p className="text-12.5 text-muted">لم يرفض أحد.</p> : null}
            {top.map(([reason, count]) => (
              <Badge key={reason} tone={reason === "none" ? "muted" : "warn"}>
                {REASON[reason] ?? reason} {n(count)}
              </Badge>
            ))}
          </div>
          <ul className="mt-12 flex flex-col gap-10">
            {data.rows.map((row) => (
              <li key={`${row.day}-${row.city ?? ""}`} className="border-t border-line pt-10 text-12.5 text-ink" data-testid="offers-why-row">
                <p className="font-bold">
                  {digits(row.day.slice(8, 10))}/{digits(row.day.slice(5, 7))} · {row.city ?? "مدينة غير محددة"}
                </p>
                <p className="mt-4 text-muted">
                  عُرض {n(row.offered)} · قبل {n(row.accepted)} · رفض {n(row.declined)} · ألغى بعد القبول {n(row.cancelled)} · لم يرد {n(row.expired)}
                  {row.unseen > 0 ? ` (لم تظهر له ${n(row.unseen)})` : ""}
                </p>
                <p className="mt-4 text-muted">
                  رنّ الهاتف {n(row.rang)} · لم يرنّ {n(row.silent)}
                  {row.heard + row.unheard > 0 ? ` · سمعه ${n(row.heard)} ولم يسمعه ${n(row.unheard)}` : ""}
                </p>
                {Object.keys(row.reasons).length > 0 ? (
                  <p className="mt-4">
                    {Object.entries(row.reasons)
                      .sort((a, b) => b[1] - a[1])
                      .map(([reason, count]) => `${REASON[reason] ?? reason} ${n(count)}`)
                      .join(" · ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
