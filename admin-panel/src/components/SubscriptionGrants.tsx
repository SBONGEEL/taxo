/** **اشتراكٌ من ملفّ الكابتن، وأيّامٌ مجّانيّةٌ جماعيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البندان ١٥ و١٦، SPEC §١٣٢).
 *
 * كلاهما يمرّ بالبابِ الواحد في الخلفيّة (`subscriptions.record_manual`): صفُّ اشتراكٍ حقيقيٌّ بمبلغ صفر، يبدأ بعد التغطية القائمة،
 * وقيدُ تدقيقٍ بالسبب. **ولا سعرَ يتغيّر** — والمعاينةُ قبل التأكيد، والدفعةُ تُلغى كلُّها. */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  type BulkDaysBatch,
  type BulkDaysRow,
  grantBulkDays,
  listBulkDays,
  listPlans,
  previewBulkDays,
  previewSubscription,
  recordSubscription,
  undoBulkDays,
} from "@/api/endpoints";
import type { CountryCode, SubscriptionPlan, SubscriptionPreview } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Select } from "@/components/ui/Field";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { day } from "@/lib/format";

const message = (caught: unknown) => (caught instanceof ApiError ? caught.message : "تعذّر التنفيذ — أعد المحاولة");

function usePlans(country: CountryCode | null) {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  useEffect(() => {
    if (!country) return;
    let alive = true;
    listPlans()
      .then((rows) => alive && setPlans(rows.filter((p) => p.country_code === country && p.is_active)))
      .catch(() => alive && setPlans([]));
    return () => {
      alive = false;
    };
  }, [country]);
  return plans;
}

/** **البند ١٥ — منحُ اشتراكٍ من الملفّ**: باقةٌ أو عددُ أيّام، و«بلا عمولة» اختياريّاً، وسبب. */
export function GrantSubscriptionCard({
  driverId,
  country,
  onDone,
}: {
  driverId: string;
  country: CountryCode | null;
  onDone: (message: string) => void;
}) {
  const plans = usePlans(country);
  const [planId, setPlanId] = useState("");
  const [days, setDays] = useState("30");
  const [zero, setZero] = useState(false);
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<SubscriptionPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = planId || plans[0]?.id || "";
  const count = Number(days);
  const ready = Boolean(chosen) && Number.isInteger(count) && count >= 1 && count <= 365 && reason.trim().length >= 3;

  async function look() {
    setBusy(true);
    setError(null);
    try {
      setPreview(await previewSubscription({ driver_id: driverId, plan_id: chosen, days: count }));
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await recordSubscription({
        driver_id: driverId, plan_id: chosen, method: "cash", amount_paid: "0", days: count,
        zero_commission: zero, reference: reason.trim(),
      });
      setPreview(null);
      setReason("");
      onDone(`مُنح ${count} يوماً${zero ? " — بلا عمولة ما دام سارياً" : ""}`);
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-12 flex flex-col gap-10 p-16" aria-labelledby="grant-sub-title">
      <h3 id="grant-sub-title" className="text-14 font-bold text-ink">منحُ اشتراكٍ مجّانيّ</h3>
      <p className="text-12.5 leading-relaxed text-muted">
        يبدأ بعد اشتراكه القائم أو من اليوم إن انتهى، بمبلغ صفر — ويُسجَّل باسمك وسببه في التدقيق. «عدد أيام» يتبع مفتاحَ الدولة «هدايا الاشتراك».
      </p>
      <div className="flex flex-wrap items-end gap-10">
        <Select label="الباقة (للعملة والسجلّ)" value={chosen} onChange={(event) => setPlanId(event.target.value)}>
          {plans.map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.name}
            </option>
          ))}
        </Select>
        <Field label="عدد الأيام" inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value.replace(/[^0-9]/g, ""))} />
      </div>
      <Checkbox checked={zero} onChange={setZero}>
        <span className="ad-toggle-title">بلا عمولة ما دام هذا الاشتراك سارياً</span>
      </Checkbox>
      <Field label="السبب (إلزاميّ)" value={reason} maxLength={120} onChange={(event) => setReason(event.target.value)} />
      <ErrorNote message={error} />
      {preview ? (
        <p className="text-12.5 text-ink">
          من {day(preview.starts_at)} إلى {day(preview.expires_at)}
          {zero ? " — بلا عمولة ما دام سارياً" : ""}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-8">
        <Button type="button" size="sm" variant="secondary" disabled={busy || !ready} onClick={() => void look()}>
          معاينة
        </Button>
        <Button type="button" size="sm" disabled={busy || !ready || !preview} onClick={() => void confirm()}>
          تأكيد المنح
        </Button>
      </div>
    </section>
  );
}

/** **البند ١٦ — أيّامٌ مجّانيّةٌ جماعيّة**: لمن اختير في القائمة، بمعاينةٍ ثمّ تأكيد، وإلغاءٍ للدفعة كلِّها. */
export function BulkDaysCard({
  country,
  selected,
  visibleIds,
  onSelectAll,
  onClear,
}: {
  country: CountryCode | null;
  selected: string[];
  visibleIds: string[];
  onSelectAll: () => void;
  onClear: () => void;
}) {
  const plans = usePlans(country);
  const [days, setDays] = useState("7");
  const [reason, setReason] = useState("");
  const [zero, setZero] = useState(false);
  const [notify, setNotify] = useState(true);
  const [preview, setPreview] = useState<BulkDaysRow[] | null>(null);
  const [batches, setBatches] = useState<BulkDaysBatch[]>([]);
  const [undoReason, setUndoReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const count = Number(days);
  const ready = Boolean(country) && selected.length > 0 && Number.isInteger(count) && count >= 1 && count <= 365;

  const loadBatches = useCallback(async () => {
    if (!country) return;
    try {
      setBatches(await listBulkDays(country));
    } catch {
      setBatches([]);
    }
  }, [country]);
  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);
  useEffect(() => setPreview(null), [selected.length, days]);

  async function act(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await action();
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-12 flex flex-col gap-10 p-16" aria-labelledby="bulk-days-title">
      <h3 id="bulk-days-title" className="text-14 font-bold text-ink">أيّامٌ مجّانيّةٌ جماعيّة</h3>
      <p className="text-12.5 leading-relaxed text-muted">
        اختر الكباتن من القائمة (مربّعُ الاختيار في آخر كلِّ صفّ) أو «كلّ المعروضين». تُضاف الأيّامُ بعد اشتراك كلٍّ منهم القائم أو من اليوم إن انتهى.
      </p>
      <div className="flex flex-wrap items-center gap-8">
        <span className="text-12.5 text-ink">المختارون: {selected.length}</span>
        <Button type="button" size="sm" variant="secondary" disabled={visibleIds.length === 0} onClick={onSelectAll}>
          كلّ المعروضين ({visibleIds.length})
        </Button>
        <Button type="button" size="sm" variant="secondary" disabled={selected.length === 0} onClick={onClear}>
          إلغاء الاختيار
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-10">
        <Field label="عدد الأيام" inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value.replace(/[^0-9]/g, ""))} />
        <Field label="السبب (إلزاميّ)" value={reason} maxLength={200} onChange={(event) => setReason(event.target.value)} />
      </div>
      <Checkbox checked={zero} onChange={setZero}>
        <span className="ad-toggle-title">بلا عمولة ما دام هذا الاشتراك سارياً</span>
      </Checkbox>
      <Checkbox checked={notify} onChange={setNotify}>
        <span className="ad-toggle-title">أشعِر الكباتن</span>
      </Checkbox>
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {preview ? (
        <div className="text-12.5">
          <p className="font-semibold text-ink">سيُمنح {preview.length} كابتناً:</p>
          <ul className="mt-8 flex flex-col gap-4">
            {preview.slice(0, 50).map((row) => (
              <li key={row.driver_id}>
                {row.name} — حتى {day(row.new_until)}
                {row.current_until ? ` (كان ${day(row.current_until)})` : " (يبدأ اليوم)"}
              </li>
            ))}
            {preview.length > 50 ? <li>… و{preview.length - 50} غيرُهم</li> : null}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-8">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={busy || !ready}
          onClick={() =>
            void act(async () => {
              const answer = await previewBulkDays({ country_code: country as CountryCode, driver_ids: selected, days: count });
              setPreview(answer.rows);
            })
          }
        >
          معاينة
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={busy || !ready || !preview || reason.trim().length < 3 || !plans[0]}
          onClick={() =>
            void act(async () => {
              const batch = await grantBulkDays({
                country_code: country as CountryCode, driver_ids: selected, days: count, plan_id: plans[0].id,
                reason: reason.trim(), zero_commission: zero, notify,
              });
              setDone(`مُنح ${batch.count} كابتناً ${count} يوماً`);
              setPreview(null);
              setReason("");
              onClear();
              await loadBatches();
            })
          }
        >
          تأكيد المنح
        </Button>
      </div>

      {batches.length > 0 ? (
        <div className="mt-8 flex flex-col gap-8">
          <h4 className="text-13 font-bold text-ink">الدفعاتُ الأخيرة</h4>
          <Field label="سببُ الإلغاء (لزرّ «ألغِ الدفعة»)" value={undoReason} maxLength={200} onChange={(event) => setUndoReason(event.target.value)} />
          {batches.map((batch) => (
            <div key={batch.id} className="flex flex-wrap items-center gap-8 text-12.5">
              <span className="text-ink">
                {day(batch.created_at)} · {batch.count} كابتن · {batch.days} يوماً{batch.zero_commission ? " · بلا عمولة ما دامت سارية" : ""} · {batch.reason}
              </span>
              {batch.undone_at ? (
                <span className="text-muted">أُلغيت {day(batch.undone_at)}</span>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy || undoReason.trim().length < 3}
                  onClick={() =>
                    void act(async () => {
                      await undoBulkDays(batch.id, undoReason.trim());
                      setDone("أُلغيت الدفعة");
                      setUndoReason("");
                      await loadBatches();
                    })
                  }
                >
                  ألغِ الدفعة
                </Button>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
