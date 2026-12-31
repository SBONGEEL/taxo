/** **«رسوم الإلغاء»** — المكانُ الواحد (أمرُ المالك ٣١/١٢/٢٠٢٦): المفتاحُ، ومبلغُ كلِّ فئة، وسطرٌ يقول الحالَ الآن، والاستثناءات.
 *
 * كانت ثلاثةَ أماكن: المبلغُ في «التسعيرة»، والسياسةُ في «الإعدادات»، ودقائقُ الساعة في «الخدمات». **والمالكُ وحدَه يكتب**، وغيرُه يقرأ.
 * **والحفظُ يسري على الإلغاء التالي فوراً** — التطبيقان يقرآن المفتاحَ مع إعداد الدولة فلا يحتاجان تحديثاً.
 */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { listCancellationFees, updateCancellationFees } from "@/api/endpoints";
import type { CancellationFees as Fees, CountryCode, UnpaidCancellationOutcome } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Select, SwitchRow } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { DurationField, MoneyField } from "@/components/ui/Inputs";
import { moment } from "@/lib/format";
import { useActsAsOwner } from "@/lib/permissions";

export function CancellationFees({ country }: { country: CountryCode }) {
  const [row, setRow] = useState<Fees | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const rows = await listCancellationFees();
    setRow(rows.find((item) => item.country_code === country) ?? null);
  }, [country]);

  useEffect(() => {
    setRow(null);
    setDone(null);
    setError(null);
    load().catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة رسوم الإلغاء"));
  }, [load]);

  return (
    <section id="cancellation-fees" aria-label="رسوم الإلغاء" className="mt-14 rounded-16 border border-line bg-surface p-18">
      <h2 className="text-16 font-bold text-ink">رسوم الإلغاء</h2>
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {row === null ? (
        error ? null : <Spinner className="mx-auto my-20" />
      ) : (
        <Form
          key={row.country_code}
          row={row}
          onSaved={(next) => {
            setRow(next);
            setError(null);
            setDone(`حُفظ. ${next.state}`);
          }}
          onError={(caught) => {
            setDone(null);
            setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
          }}
        />
      )}
    </section>
  );
}

function Form({ row, onSaved, onError }: { row: Fees; onSaved: (next: Fees) => void; onError: (caught: unknown) => void }) {
  const owner = useActsAsOwner();
  const locked = !owner;
  const [enabled, setEnabled] = useState(row.enabled);
  const [amounts, setAmounts] = useState<Record<string, string>>(() => Object.fromEntries(row.amounts.map((item) => [item.category, item.amount])));
  const [minutes, setMinutes] = useState(row.hourly_minutes);
  const [metres, setMetres] = useState(String(row.exempt_within_meters));
  const [silent, setSilent] = useState(row.exempt_when_location_unknown);
  const [block, setBlock] = useState(String(row.block_after_unpaid));
  const [grace, setGrace] = useState(row.carrier_grace_hours);
  const [days, setDays] = useState(row.unpaid_after_days);
  const [outcome, setOutcome] = useState<UnpaidCancellationOutcome>(row.unpaid_outcome);
  const [busy, setBusy] = useState(false);

  const digits = (value: string) => value.replace(/[^0-9]/g, "");
  const empty = row.amounts.some((item) => (amounts[item.category] ?? "").trim() === "");

  const save = () => {
    setBusy(true);
    updateCancellationFees(row.country_code, {
      enabled,
      amounts,
      hourly_minutes: minutes,
      exempt_within_meters: Number(metres),
      exempt_when_location_unknown: silent,
      block_after_unpaid: Number(block),
      carrier_grace_hours: grace,
      unpaid_after_days: days,
      unpaid_outcome: outcome,
    })
      .then(onSaved)
      .catch(onError)
      .finally(() => setBusy(false));
  };

  return (
    <>
      <p className="mt-6 text-14 font-semibold text-ink" data-testid="cancellation-state">
        {row.state}
      </p>
      <p className="mt-4 text-11.5 leading-note text-muted">
        {row.changed_at ? `آخر تعديل: ${row.changed_by ?? "—"}، ${moment(row.changed_at)}` : "لم تُعدَّل من هنا بعد."}
        {locked ? " المالك وحده يعدّلها." : ""}
      </p>

      <div className="mt-12">
        <SwitchRow
          label="تشغيل رسوم الإلغاء"
          hint="إن أوقفتها صار الإلغاء مجانياً لكل الركاب، ولم يظهر عنها شيء للراكب ولا للكابتن. ولا تعود إلا بيدك."
          checked={enabled}
          onChange={setEnabled}
          disabled={locked}
        />
      </div>

      <h3 className="mt-14 text-12.5 font-bold text-ink">المبلغ لكل فئة</h3>
      <div className="mt-8 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
        {row.amounts.map((item) => (
          <MoneyField
            key={item.category}
            name={`fee-${item.category}`}
            label={item.name}
            value={amounts[item.category] ?? ""}
            currency={row.currency}
            disabled={locked}
            onChange={(next) => setAmounts((now) => ({ ...now, [item.category]: next.replace(/[^0-9.,]/g, "") }))}
          />
        ))}
        <DurationField
          name="hourly_minutes"
          label="الرحلة بالساعة"
          wire="minute"
          value={minutes}
          disabled={locked}
          onChange={setMinutes}
          hint="دقائق تُحسب من سعر الساعة إن ألغى الراكب بعد وصول الكابتن"
        />
      </div>

      <details className="mt-14">
        <summary className="min-h-44 cursor-pointer py-10 text-12.5 font-bold text-ink">متى يُعفى الراكب، وماذا يحدث إن لم يدفع</summary>
        <div className="mt-8 grid gap-10 sm:grid-cols-2">
          <Field
            name="exempt_within_meters"
            label="يُعفى إن كان الكابتن أقرب من (متر)"
            dir="ltr"
            inputMode="numeric"
            value={metres}
            disabled={locked}
            onChange={(event) => setMetres(digits(event.target.value))}
          />
          <Field
            name="block_after_unpaid"
            label="كم رسماً غير مدفوع يوقف الطلب (0 = لا يوقفه)"
            dir="ltr"
            inputMode="numeric"
            value={block}
            disabled={locked}
            onChange={(event) => setBlock(digits(event.target.value))}
          />
          <DurationField name="carrier_grace_hours" label="مهلة الكابتن الذي قبضه ليحوّله" wire="hour" value={grace} disabled={locked} onChange={setGrace} />
          <DurationField name="unpaid_after_days" label="مدة انتظار الرسم غير المدفوع" wire="day" value={days} disabled={locked} onChange={setDays} />
          <Select label="وبعد هذه المدة" value={outcome} disabled={locked} onChange={(event) => setOutcome(event.target.value as UnpaidCancellationOutcome)}>
            <option value="keep_pending">يبقى معلّقاً</option>
            <option value="admin_decides">تشطبه الإدارة بيدها</option>
            <option value="company_bears">تتحمّله الشركة ويصل الكابتن</option>
          </Select>
        </div>
        <div className="mt-12">
          <Checkbox checked={silent} disabled={locked} onChange={setSilent}>
            <span className="text-12.5 text-ink">يُعفى الراكب إن لم يُعرف مكان الكابتن</span>
          </Checkbox>
        </div>
      </details>

      {locked ? null : (
        <Button className="mt-14" size="sm" loading={busy} disabled={empty || metres === "" || block === ""} onClick={save}>
          حفظ
        </Button>
      )}
      <p className="mt-10 text-11.5 leading-note text-muted">يسري على الإلغاء التالي فوراً. وما سُجّل قبله يُعفى من «المالية» ثم «رسوم الإلغاء».</p>
    </>
  );
}
