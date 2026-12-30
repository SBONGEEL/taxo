/** **فواتيرُ الرحلات** (أمرُ المالك ١٩/١٢، تعميمُ هيئة النقل البري؛ اللوحة https://claude.ai/artifact/QocKmRKntPQxXuSPSYctEM) — لكلِّ دولة:
 *  القائمةُ بفترة، وعرضُ الفاتورة بسطورها، وتنزيلُها PDF، وتصديرُ الفترة ZIP (PDF لكلٍّ + Excel). **ومفتاحُ التشغيل ويومُ البدء للمالك**.
 *
 *  **وقراراتُ المالك ١٩/١٢**: الضريبة، والضمانُ الاجتماعيّ، ورسومُ العبور بين المحافظات **تبقى «لا ينطبق»** ولا حقلَ لإدخالها؛
 *  **والعمولةُ كما ضُبطت في اللوحة لكلِّ كابتن، والصفرُ «0»، ولا ذكرَ لاسم خطّةٍ**. **والفاتورةُ عرضٌ لا مال.** */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  exportTripInvoices,
  getTripInvoice,
  getTripInvoiceSettings,
  getTripInvoices,
  saveTripInvoiceSettings,
  tripInvoiceAdminLink,
} from "@/api/endpoints";
import type { TripInvoiceDetail, TripInvoiceRow, TripInvoiceSettings } from "@/api/endpoints";
import { Shell } from "@/components/Shell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox, DateInput } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Sheet } from "@/components/ui/Sheet";
import { useCountry } from "@/lib/country";
import { money } from "@/lib/format";
import { useActsAsOwner } from "@/lib/permissions";
import { digits } from "@/lib/utils";
import { MoreRows, TotalLine, useMore } from "@/lib/more";
import { Icon } from "@/taxo2";

const NOT_SET = "لا ينطبق — لم يقرّره المالك";

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const message = (caught: unknown, fallback: string) => (caught instanceof ApiError || caught instanceof Error ? caught.message : fallback);

/** **التشغيلُ ويومُه** — للمالك ونظيره؛ ولغيره قراءة */
function SettingsCard({ owner }: { owner: boolean }) {
  const { country } = useCountry();
  const [row, setRow] = useState<TripInvoiceSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setRow(null);
    getTripInvoiceSettings()
      .then((rows) => alive && setRow(rows.find((item) => item.country_code === country) ?? null))
      .catch((caught) => alive && setError(message(caught, "تعذّر قراءة إعداد الفواتير")));
    return () => {
      alive = false;
    };
  }, [country]);

  async function save(next: TripInvoiceSettings) {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      setRow(await saveTripInvoiceSettings(next));
      setSaved(next.enabled ? "شُغّلت الفواتيرُ لهذه الدولة" : "أُوقفت الفواتيرُ لهذه الدولة");
    } catch (caught) {
      setError(message(caught, "تعذّر الحفظ"));
    }
    setBusy(false);
  }

  if (!row) return <div className="ad-card">{error ? <ErrorNote message={error} /> : <Spinner />}</div>;
  const pending = (value: string | null) => (value === null ? NOT_SET : digits(value));
  return (
    <div className="ad-card grid gap-10">
      <div className="flex flex-wrap items-center justify-between gap-10">
        <span className="flex items-center gap-8">
          <b>فواتيرُ الرحلات في هذه الدولة</b>
          <Badge tone={row.enabled ? "ok" : "muted"}>{row.enabled ? "مفعّلة" : "مطفأة"}</Badge>
        </span>
        {owner ? (
          <span className="flex flex-wrap items-center gap-10">
            <DateInput
              label="يوم البدء"
              value={row.starts_on ?? ""}
              onChange={(value) => setRow({ ...row, starts_on: value || null })}
            />
            <Checkbox
              checked={row.enabled}
              disabled={busy || (!row.enabled && !row.starts_on)}
              onChange={(next) => void save({ ...row, enabled: next })}
            >
              تشغيل
            </Checkbox>
          </span>
        ) : null}
      </div>
      <p className="ad-tone-muted text-12.5">
        يومُ البدء: <b dir="ltr">{row.starts_on ? digits(row.starts_on) : "—"}</b> — قبله تُصدر الفواتيرُ لحسابات التجربة وحدَها، وبعده لكلِّ رحلةٍ
        مكتملة. والإيقافُ لا يمسّ فاتورةً صدرت.
      </p>
      <div className="ad-inv-pending">
        <span>الضريبة: {pending(row.tax_percent)}</span>
        <span>الضمان الاجتماعي: {pending(row.social_security_percent)}</span>
        <span>رسوم العبور بين المحافظات: {pending(row.crossing_fee)}</span>
        <span>عمولة الكابتن: كما ضُبطت في اللوحة لكلِّ كابتن، والصفرُ يُكتب «0»</span>
      </div>
      <ErrorNote message={error} />
      <SuccessNote message={saved} />
    </div>
  );
}

function Lines({ title, rows }: { title: string; rows: TripInvoiceDetail["lines"]["fare"] }) {
  if (!rows?.length) return null;
  return (
    <div className="grid gap-4">
      <b>{title}</b>
      {rows.map((line) => (
        <div key={line.key} className="ad-inv-line">
          <span>
            {line.title}
            {line.detail ? <span className="ad-tone-muted"> ({digits(line.detail)})</span> : null}
          </span>
          <span dir="ltr">{digits(line.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function TripInvoicesScreen() {
  const { country } = useCountry();
  const owner = useActsAsOwner();
  const today = new Date();
  const [from, setFrom] = useState(isoDay(new Date(today.getTime() - 30 * 86_400_000)));
  const [to, setTo] = useState(isoDay(today));
  const [rows, setRows] = useState<TripInvoiceRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<TripInvoiceDetail | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useMore(rows, (row) => row.id);
  const load = useCallback(() => {
    setRows(null);
    setError(null);
    getTripInvoices({ country_code: country, from, to })
      .then(setRows)
      .catch((caught) => setError(message(caught, "تعذّر قراءة الفواتير")));
  }, [country, from, to]);
  useEffect(load, [load]);

  async function download(id: string) {
    setError(null);
    try {
      const { url } = await tripInvoiceAdminLink(id);
      window.open(url, "_blank", "noopener");
    } catch (caught) {
      setError(message(caught, "تعذّر تجهيز الملفّ"));
    }
  }

  async function exportAll() {
    setBusy(true);
    setError(null);
    try {
      await exportTripInvoices(country, from, to);
    } catch (caught) {
      setError(message(caught, "تعذّر التصدير"));
    }
    setBusy(false);
  }

  return (
    <Shell title="فواتير الرحلات" subtitle="فاتورةٌ مفصّلةٌ لكلِّ رحلةٍ مكتملة — عرضٌ وتنزيلٌ وتصدير، ولا مالَ يتحرّك">
      <div className="grid gap-12">
        <SettingsCard owner={owner} />
        <div className="ad-card flex flex-wrap items-end gap-10">
          <DateInput label="من" value={from} onChange={setFrom} />
          <DateInput label="إلى" value={to} onChange={setTo} />
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void exportAll()}>
            <Icon name="download" /> تصدير الفترة (PDF + Excel)
          </Button>
        </div>
        <ErrorNote message={error} />
        <div className="ad-card">
          {rows === null ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <p className="ad-tone-muted">لا فواتيرَ في هذه الفترة.</p>
          ) : (
            <div className="ad-inv-list">
              <TotalLine list={list} />
              {(list.rows ?? []).map((row) => (
                <div key={row.id} className="ad-inv-row">
                  <button type="button" className="ad-inv-open" onClick={() => void getTripInvoice(row.id).then(setOpen)}>
                    <b dir="ltr">{row.number}</b>
                    <span className="ad-tone-muted" dir="ltr">
                      {digits(row.issued_local)}
                    </span>
                    <span>{row.service}</span>
                  </button>
                  <span className="ad-inv-amounts">
                    <span>على الراكب {money(row.rider_total, row.currency)}</span>
                    <span className="ad-tone-muted">صافي الكابتن {money(row.captain_net, row.currency)}</span>
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => void download(row.id)} aria-label={`تنزيل ${row.number}`}>
                    <Icon name="download" /> PDF
                  </Button>
                </div>
              ))}
              <MoreRows list={list} />
            </div>
          )}
        </div>
      </div>
      {open ? (
        <Sheet title={`الفاتورة ${open.number}`} onClose={() => setOpen(null)}>
          <div className="grid gap-12">
            <p className="ad-tone-muted">
              {open.lines.pickup} ← {open.lines.dropoff} · {open.lines.payment_method}
            </p>
            <Lines title="الأجرة" rows={open.lines.fare} />
            <div className="ad-inv-line">
              <b>الأجرة قبل اقتطاعات الكابتن</b>
              <b dir="ltr">{money(open.lines.fare_total ?? "0", open.currency)}</b>
            </div>
            <Lines title="اقتطاعات الكابتن" rows={open.lines.deductions} />
            <div className="ad-inv-line">
              <b>صافي الكابتن</b>
              <b dir="ltr">{money(open.captain_net, open.currency)}</b>
            </div>
            <div className="ad-inv-line">
              <b>المجموع على الراكب</b>
              <b dir="ltr">{money(open.rider_total, open.currency)}</b>
            </div>
            <Button onClick={() => void download(open.id)}>
              <Icon name="download" /> تنزيل PDF
            </Button>
          </div>
        </Sheet>
      ) : null}
    </Shell>
  );
}
