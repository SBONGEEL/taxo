/** **«عرض الراكب الجديد» — أوّلُ رحلةٍ على TAXO** (أمرُ المالك ٢٠٢٦-١٢-٢٢/٢٣، لوحتاه «AdminOffer» و«AdminConfirm» في
 * https://claude.ai/artifact/2s2swCrRqh8kp8y15yfCwR).
 *
 * **كلُّ قيمةٍ من هنا لكلِّ دولة**، ولا حفظَ قبل «راجع التغيير»: الخادمُ يقول ما يتغيّر وأثرَه (`preview`) ثمّ يُحفظ، ويُكتب في السجلّ بمن ومتى
 * وقبل وبعد، **و«تراجع» يمرّ من الشاشة نفسِها**. **والأرقامُ من الرحلات لا من عدّاد، والمجموعُ في الخلفية** (§١٤)، وبلا حسابات التجربة.
 *
 * **حدُّ السحب والمحجوزُ هما إعدادُ المحفظة نفسُه** (الإعدادات ← حدود المحفظة) — بابان لقيمةٍ واحدة لا قيمتان.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { ApiError } from "@/api/client";
import { getFirstRideOffer, previewFirstRide, previewFirstRideUndo, saveFirstRide, undoFirstRide } from "@/api/endpoints";
import type { FirstRideChange, FirstRidePage, FirstRidePreview, FirstRideValues } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Feedback";
import { DateInput, Field, Switch } from "@/components/ui/Field";
import { HelpBox } from "@/components/ui/Help";
import { MoneyField } from "@/components/ui/Inputs";
import { Modal } from "@/components/ui/Modal";
import { useCountry } from "@/lib/country";
import { money, moment } from "@/lib/format";
import { digits } from "@/lib/utils";

const FIELD_LABEL: Record<string, string> = {
  enabled: "العرض",
  max_amount: "أقصى قيمة للرحلة المجانية",
  rides_per_rider: "رحلات مجانية لكل راكب",
  rides_per_captain: "رحلات مجانية لكل كابتن",
  captain_total: "أقصى مجموع لمحفظة الكابتن",
  min_ride_km: "أقل مسافة تُحسب",
  busy_message: "رسالة «الكباتن مشغولون»",
  starts_at: "بداية العرض",
  ends_at: "نهاية العرض",
  min_withdrawal_amount: "السحب يبدأ من رصيد",
  withdrawal_reserve_amount: "المحجوز بمحفظة الكابتن",
};
const MONEY = new Set(["max_amount", "captain_total", "min_withdrawal_amount", "withdrawal_reserve_amount"]);

const n = (value: number) => digits(value.toLocaleString("en-US"));

/** موعدُ الخادم في حقل الموعد بتوقيت الجهاز، وعكسُه. */
function toLocal(iso: string | null): string {
  if (!iso) return "";
  const at = new Date(iso);
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
const toIso = (local: string): string | null => (local ? new Date(local).toISOString() : null);

type Draft = { [K in keyof FirstRideValues]: FirstRideValues[K] extends boolean ? boolean : string };

const draftOf = (values: FirstRideValues): Draft => ({
  enabled: values.enabled,
  max_amount: values.max_amount,
  rides_per_rider: String(values.rides_per_rider),
  rides_per_captain: String(values.rides_per_captain),
  captain_total: values.captain_total,
  min_ride_km: values.min_ride_km,
  busy_message: values.busy_message,
  starts_at: toLocal(values.starts_at),
  ends_at: toLocal(values.ends_at),
  min_withdrawal_amount: values.min_withdrawal_amount,
  withdrawal_reserve_amount: values.withdrawal_reserve_amount,
});

const valuesOf = (draft: Draft): FirstRideValues => ({
  enabled: draft.enabled,
  max_amount: draft.max_amount.trim(),
  rides_per_rider: Math.trunc(Number(draft.rides_per_rider)),
  rides_per_captain: Math.trunc(Number(draft.rides_per_captain)),
  captain_total: draft.captain_total.trim(),
  min_ride_km: draft.min_ride_km.trim(),
  busy_message: draft.busy_message.trim(),
  starts_at: toIso(draft.starts_at),
  ends_at: toIso(draft.ends_at),
  min_withdrawal_amount: draft.min_withdrawal_amount.trim(),
  withdrawal_reserve_amount: draft.withdrawal_reserve_amount.trim(),
});

/** قيمةُ حقلٍ كما تُقرأ في التأكيد والسجلّ. */
function shown(change: FirstRideChange, side: "before" | "after", currency: string): ReactNode {
  const value = change[side];
  if (change.field === "enabled") return value ? "يعمل" : "متوقف";
  if (value === null || value === undefined || value === "") return "بلا تاريخ";
  if (MONEY.has(change.field)) return money(String(value), currency);
  if (change.field === "starts_at" || change.field === "ends_at") return moment(String(value));
  if (change.field === "min_ride_km") return `${digits(String(Number(value)))} كم`;
  return digits(String(value));
}

const th = "p-8 text-start font-semibold";

function ChangesTable({ changes, currency }: { changes: FirstRideChange[]; currency: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-12.5">
        <thead>
          <tr className="text-11 text-muted">
            <th className={th}>الإعداد</th>
            <th className={th}>الآن</th>
            <th className={th}>بعد الحفظ</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => (
            <tr key={change.field} className="border-t border-line">
              <th scope="row" className="p-8 text-start font-semibold text-ink">{FIELD_LABEL[change.field] ?? change.field}</th>
              <td className="p-8">{shown(change, "before", currency)}</td>
              <td className="p-8 font-bold text-ink">{shown(change, "after", currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FirstRideAdmin({ onError, isAdmin }: { onError: (message: string) => void; isAdmin: boolean }) {
  const { country } = useCountry();
  const [page, setPage] = useState<FirstRidePage | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [review, setReview] = useState<{ preview: FirstRidePreview; undo: string | null } | null>(null);
  const [busy, setBusy] = useState(false);

  const show = useCallback((next: FirstRidePage) => {
    setPage(next);
    setDraft(draftOf(next.values));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPage(null);
    setDraft(null);
    getFirstRideOffer(country)
      .then((next) => !cancelled && show(next))
      .catch((caught: unknown) => !cancelled && onError(caught instanceof ApiError ? caught.message : "تعذّرت قراءة العرض"));
    return () => {
      cancelled = true;
    };
  }, [country, onError, show]);

  if (!page || !draft) return <Spinner />;
  const currency = page.currency;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => (current ? { ...current, [key]: value } : current));

  /** المعاينةُ أوّلاً — للتعديل وللتراجع معاً، ومنها وحدَها يُحفظ. */
  async function open(undo: string | null) {
    setBusy(true);
    try {
      const preview = undo ? await previewFirstRideUndo(country, undo) : await previewFirstRide(country, valuesOf(draft!));
      if (preview.changes.length === 0) onError("لا تغييرَ لتراجعه — القيم كما هي");
      else setReview({ preview, undo });
    } catch (caught) {
      onError(caught instanceof ApiError ? caught.message : "تعذّرت مراجعة التغيير");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!review) return;
    setBusy(true);
    try {
      show(review.undo ? await undoFirstRide(country, review.undo) : await saveFirstRide(country, valuesOf(draft!)));
      setReview(null);
    } catch (caught) {
      setReview(null);
      onError(caught instanceof ApiError ? caught.message : "تعذّر حفظ التغيير");
    } finally {
      setBusy(false);
    }
  }

  const tiles = [
    { label: "رحلات اليوم", value: n(page.today.rides) },
    { label: "تكلفة اليوم", value: money(page.today.cost_amount, currency) },
    { label: "رحلات الشهر", value: n(page.month.rides) },
    { label: "تكلفة الشهر", value: money(page.month.cost_amount, currency) },
    { label: "كباتن بقي لهم رصيد", value: `${n(page.captains_open)} من ${n(page.captains_total)}` },
  ];
  const card = "rounded-16 border border-line bg-surface p-18";
  const effect = review?.preview.effect;
  const touches = (field: string) => review?.preview.changes.some((change) => change.field === field) === true;

  return (
    <>
      <section className={card}>
        <div className="ad-topic-head">
          <div className="ad-topic-text">
            <h2 className="text-14 font-bold text-ink">الإعدادات</h2>
            <HelpBox>
              أوّل رحلةٍ لراكبٍ جديد برقمٍ موثَّق وجهازٍ واحد. تدفع TAXO أجرتها حتى الحدّ، والزيادة على الراكب، وتدخل محفظة الكابتن أجرةَ رحلةٍ عاديّة.
              <b className="text-ink"> الكابتن لا يرى العرض.</b> والتغيير يسري على الرحلات الجديدة فقط.
            </HelpBox>
          </div>
          <div className="ad-topic-tools">
            <span className="text-12.5 font-semibold text-ink">{draft.enabled ? "العرض يعمل" : "العرض متوقف"}</span>
            <Switch checked={draft.enabled} onChange={(next) => set("enabled", next)} label="تشغيل العرض" disabled={!isAdmin} />
          </div>
        </div>
        {page.values.enabled && !page.open_now ? <p className="mt-10 text-12 text-muted">مشغَّلٌ وخارج تاريخه الآن — لا يظهر لأحد.</p> : null}
        <div className="mt-14 grid grid-cols-1 gap-12 sm:grid-cols-2 xl:grid-cols-4">
          <MoneyField name="max_amount" label="أقصى قيمة للرحلة المجانية" value={draft.max_amount} currency={currency} disabled={!isAdmin} onChange={(next) => set("max_amount", next)} />
          <Field name="rides_per_rider" label="رحلات مجانية لكل راكب" dir="ltr" inputMode="numeric" value={draft.rides_per_rider} disabled={!isAdmin} onChange={(event) => set("rides_per_rider", event.target.value.replace(/\D/g, ""))} />
          <Field name="rides_per_captain" label="رحلات لكل كابتن (طوال العرض)" dir="ltr" inputMode="numeric" value={draft.rides_per_captain} disabled={!isAdmin} onChange={(event) => set("rides_per_captain", event.target.value.replace(/\D/g, ""))} />
          <MoneyField name="captain_total" label="أقصى مجموع لمحفظة الكابتن" value={draft.captain_total} currency={currency} disabled={!isAdmin} onChange={(next) => set("captain_total", next)} />
          <Field name="min_ride_km" label="أقل مسافة تُحسب (كم)" dir="ltr" inputMode="decimal" value={draft.min_ride_km} disabled={!isAdmin} onChange={(event) => set("min_ride_km", event.target.value.replace(/[^0-9.]/g, ""))} />
          <MoneyField name="min_withdrawal_amount" label="السحب يبدأ من رصيد" value={draft.min_withdrawal_amount} currency={currency} disabled={!isAdmin} onChange={(next) => set("min_withdrawal_amount", next)} />
          <MoneyField name="withdrawal_reserve_amount" label="المحجوز بمحفظة الكابتن" value={draft.withdrawal_reserve_amount} currency={currency} disabled={!isAdmin} onChange={(next) => set("withdrawal_reserve_amount", next)} />
          <div className="grid grid-cols-2 gap-10">
            <DateInput name="starts_at" label="البداية (اختياري)" kind="datetime-local" value={draft.starts_at} onChange={(next) => set("starts_at", next)} />
            <DateInput name="ends_at" label="النهاية (اختياري)" kind="datetime-local" value={draft.ends_at} onChange={(next) => set("ends_at", next)} />
          </div>
        </div>
        <div className="mt-12">
          <Field name="busy_message" label="الرسالة للراكب حين لا يبقى كابتن له رصيد" maxLength={160} value={draft.busy_message} disabled={!isAdmin} onChange={(event) => set("busy_message", event.target.value)} />
        </div>
        {isAdmin ? (
          <div className="mt-14 flex flex-wrap items-center gap-12">
            <Button size="md" loading={busy && review === null} onClick={() => void open(null)}>
              راجع واحفظ
            </Button>
            <span className="text-12 text-muted">يظهر لك أثر التغيير قبل الحفظ.</span>
          </div>
        ) : null}
      </section>

      <div className="grid grid-cols-2 gap-10 md:grid-cols-5">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-12 border border-line bg-surface p-12">
            <p className="text-11 text-muted">{tile.label}</p>
            <p className="mt-4 text-18 font-bold text-ink">{tile.value}</p>
          </div>
        ))}
      </div>
      <p className="text-12 text-muted">
        المدفوع حتى الآن {money(page.total.cost_amount, currency)} في {n(page.total.rides)} رحلة، وأقصى ما قد يبلغه العرض {money(page.highest_total, currency)}.
      </p>

      <div className="grid grid-cols-1 gap-14 xl:grid-cols-5">
        <section className={`${card} xl:col-span-3`}>
          <h2 className="text-14 font-bold text-ink">الكباتن</h2>
          {page.captains.length === 0 ? (
            <p className="mt-10 text-12.5 text-muted">لا كباتن معتمدين في هذه الدولة.</p>
          ) : (
            <div className="mt-10 max-h-[32rem] overflow-auto">
              <table className="w-full min-w-[34rem] text-12.5">
                <thead>
                  <tr className="text-11 text-muted">
                    <th className={th}>الكابتن</th>
                    <th className={th}>المدينة</th>
                    <th className={th}>رحلات</th>
                    <th className={th}>دخل محفظته</th>
                    <th className={th}>بقي له</th>
                  </tr>
                </thead>
                <tbody>
                  {page.captains.map((row) => (
                    <tr key={row.driver_id} className="border-t border-line">
                      <th scope="row" className="p-8 text-start font-semibold text-ink">{row.name || "—"}</th>
                      <td className="p-8">{row.city ?? "—"}</td>
                      <td className="p-8 font-bold text-ink">{n(row.rides)}</td>
                      <td className="p-8">{money(row.received_amount, currency)}</td>
                      <td className="p-8">
                        {row.rides_left === 0 || Number(row.left_amount) === 0 ? "خلص رصيده" : `${n(row.rides_left)} × حتى ${money(row.left_amount, currency)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className={`${card} xl:col-span-2`}>
          <h2 className="text-14 font-bold text-ink">المدن والأيام والشهور</h2>
          {page.total.rides === 0 ? (
            <p className="mt-10 text-12.5 text-muted">لا رحلات في العرض بعد.</p>
          ) : (
            [
              { title: "المدينة", rows: page.cities },
              { title: "الشهر", rows: page.months },
              { title: "اليوم", rows: page.days },
            ].map((table) => (
              <div key={table.title} className="mt-10 max-h-[16rem] overflow-auto">
                <table className="w-full text-12.5">
                  <thead>
                    <tr className="text-11 text-muted">
                      <th className={th}>{table.title}</th>
                      <th className={th}>رحلات</th>
                      <th className={th}>التكلفة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row) => (
                      <tr key={row.label} className="border-t border-line">
                        <th scope="row" className="p-8 text-start font-semibold text-ink">{digits(row.label)}</th>
                        <td className="p-8">{n(row.rides)}</td>
                        <td className="p-8">{money(row.cost_amount, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))
          )}
        </section>
      </div>

      <section className={card}>
        <h2 className="text-14 font-bold text-ink">سجل التغييرات</h2>
        {page.log.length === 0 ? (
          <p className="mt-10 text-12.5 text-muted">لم تتغيّر قيمةٌ بعد.</p>
        ) : (
          <div className="mt-10 overflow-x-auto">
            <table className="w-full min-w-[44rem] text-12.5">
              <thead>
                <tr className="text-11 text-muted">
                  <th className={th}>متى</th>
                  <th className={th}>من</th>
                  <th className={th}>ماذا تغيّر</th>
                  <th className={th}>تراجع</th>
                </tr>
              </thead>
              <tbody>
                {page.log.map((entry) => (
                  <tr key={entry.id} className="border-t border-line align-top">
                    <td className="p-8 whitespace-nowrap">{moment(entry.at)}</td>
                    <td className="p-8">{entry.actor ?? "—"}</td>
                    <td className="p-8">
                      {entry.undo_of ? <span className="block font-semibold text-ink">تراجعٌ عن تغييرٍ سابق</span> : null}
                      {entry.changes.map((change) => (
                        <span key={change.field} className="block">
                          <b className="text-ink">{FIELD_LABEL[change.field] ?? change.field}</b>: {shown(change, "before", currency)} ← {shown(change, "after", currency)}
                        </span>
                      ))}
                    </td>
                    <td className="p-8">
                      {isAdmin ? (
                        <Button size="sm" variant="secondary" className="w-auto" disabled={busy} onClick={() => void open(entry.id)}>
                          تراجع
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {review && effect ? (
        <Modal title={review.undo ? "راجع التراجع قبل الحفظ" : "راجع التغيير قبل الحفظ"} onClose={() => setReview(null)}>
          <ChangesTable changes={review.preview.changes} currency={currency} />
          <div className="mt-14 rounded-12 bg-surface-2 p-14 text-12.5 leading-note">
            <h3 className="text-13 font-bold text-ink">الأثر</h3>
            <p className="mt-6">
              أقصى ما تدفعه TAXO في العرض كله: <b className="text-ink">{money(effect.highest_after_total, currency)}</b>
              {effect.highest_after_total !== effect.highest_before_total ? ` بدل ${money(effect.highest_before_total, currency)}` : ""} ({n(effect.captains_total)} كابتناً).
              والمدفوع حتى الآن {money(effect.spent_total, currency)}.
            </p>
            <p className="mt-4">
              كباتن لهم رصيد في العرض: <b className="text-ink">{n(effect.captains_open_after)}</b>
              {effect.captains_open_after !== effect.captains_open_before ? ` بدل ${n(effect.captains_open_before)}` : ""}.
            </p>
            {touches("enabled") ? (
              <p className="mt-4">{draft.enabled !== page.values.enabled && !review.undo ? (draft.enabled ? "يظهر العرض لكل راكبٍ جديد فور الحفظ." : "يختفي العرض فور الحفظ، والرحلات الجارية تكمل كما بدأت.") : "يتغيّر ظهور العرض للركاب فور الحفظ."}</p>
            ) : null}
            {touches("min_withdrawal_amount") || touches("withdrawal_reserve_amount") ? (
              <p className="mt-4">حدّ السحب والمحجوز يسريان على طلبات السحب الجديدة، ولا يمسّان ما صُرف.</p>
            ) : null}
            <p className="mt-4">الرحلات السابقة والمبالغ المصروفة لا تتغيّر.</p>
          </div>
          <div className="ad-modal-actions">
            <Button size="md" loading={busy} onClick={() => void confirm()}>
              {review.undo ? "احفظ التراجع" : "احفظ التغيير"}
            </Button>
            <Button size="md" variant="ghost" onClick={() => setReview(null)}>
              إلغاء
            </Button>
          </div>
          <p className="mt-10 text-11.5 text-muted">يُسجَّل باسمك في سجل التدقيق، وتقدر تتراجع عنه من سجل التغييرات.</p>
        </Modal>
      ) : null}
    </>
  );
}
