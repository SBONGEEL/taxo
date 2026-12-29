/** **إشعارُ الكباتن غير المتّصلين بطلبٍ قريب** (أمرُ المالك ٢٠٢٦-١٢-٢٩ ليلاً، ثانياً/٨) — المفتاحُ لكلِّ دولة، وكلُّ رقمٍ ونصّ، والتقرير: كم أُرسل وفُتح وقُبل.
 *
 * **والمتغيّراتُ في النصّ** `{area}` `{distance}` `{fare}` `{time}` — والجزءُ بين « · » الذي لا قيمةَ لمتغيّره يُحذف كلُّه ولا يُخمَّن.
 */

import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { getNearbyReport, listNearbySettings, updateNearbySettings } from "@/api/endpoints";
import type { CountryCode, NearbyReport, NearbySetting } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Feedback";
import { Field, Switch } from "@/components/ui/Field";

const NUMBERS: { key: keyof NearbySetting; label: string }[] = [
  { key: "radius_km", label: "أبعد مسافة (كم)" },
  { key: "spot_max_age_hours", label: "عمر آخر مكان (ساعة)" },
  { key: "distance_fresh_minutes", label: "تُذكر المسافة إن كان المكان أحدث من (دقيقة)" },
  { key: "wait_seconds", label: "انتظار المتصلين قبل الإرسال (ثانية)" },
  { key: "extra_search_seconds", label: "زيادة مدة البحث بعد الإرسال (ثانية)" },
  { key: "batch_size", label: "كم كابتناً للطلب الواحد" },
  { key: "daily_limit", label: "أقصى عدد في اليوم للكابتن" },
  { key: "gap_minutes", label: "الفاصل بين إشعارين (دقيقة)" },
  { key: "quiet_from", label: "الهدوء من الساعة" },
  { key: "quiet_to", label: "الهدوء حتى الساعة" },
  { key: "ignored_streak", label: "بعد كم إشعاراً متجاهلاً" },
  { key: "ignored_daily_limit", label: "يصله في اليوم" },
];

const TEXTS: { key: keyof NearbySetting; label: string }[] = [
  { key: "title", label: "عنوان الإشعار" },
  { key: "body", label: "نص الإشعار" },
  { key: "scheduled_title", label: "عنوان الحجز المجدول" },
  { key: "scheduled_body", label: "نص الحجز المجدول" },
  { key: "last_line", label: "السطر الأخير" },
];

const PERIODS = [1, 7, 30] as const;

export function NearbyAlertSettings({
  country,
  disabled,
  onError,
  onSaved,
}: {
  country: CountryCode;
  disabled: boolean;
  onError: (message: string) => void;
  onSaved: (message: string) => void;
}) {
  const [row, setRow] = useState<NearbySetting | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState<(typeof PERIODS)[number]>(7);
  const [report, setReport] = useState<NearbyReport | null>(null);

  const load = useCallback(async () => {
    setRow(null);
    const found = (await listNearbySettings()).find((item) => item.country_code === country) ?? null;
    setRow(found);
    if (found) {
      setEnabled(found.enabled);
      setDraft(Object.fromEntries([...NUMBERS, ...TEXTS].map(({ key }) => [key, String(found[key])])));
    }
  }, [country]);

  useEffect(() => {
    void load().catch((caught: Error) => onError(caught.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  useEffect(() => {
    let live = true;
    setReport(null);
    getNearbyReport(country, days)
      .then((found) => {
        if (live) setReport(found);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [country, days]);

  const save = () => {
    setBusy(true);
    const numbers = Object.fromEntries(NUMBERS.map(({ key }) => [key, Number(draft[key] || 0)]));
    const texts = Object.fromEntries(TEXTS.map(({ key }) => [key, draft[key] ?? ""]));
    updateNearbySettings(country, { ...numbers, ...texts, enabled })
      .then(() => {
        onSaved("حُفظت إعداداتُ الطلب القريب");
        return load();
      })
      .catch((caught) => onError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ"))
      .finally(() => setBusy(false));
  };

  return (
    <section className="rounded-16 border border-line bg-surface p-18">
      <div className="mb-4 flex items-center justify-between gap-10">
        <h2 className="text-14 font-bold text-ink">طلب قريب للكباتن غير المتصلين</h2>
        {row ? <Switch label="طلب قريب" checked={enabled} disabled={disabled} onChange={setEnabled} /> : null}
      </div>
      <p className="mb-12 text-11 leading-snug text-muted">
        حين لا يقبل كابتنٌ متصلٌ قريب، يصل إشعارٌ هادئ إلى أقرب الكباتن غير المتصلين الذين يحقّ لهم الطلب.{" "}
        <b className="text-ink">والضغطُ يفتح البطاقةَ ولا يقبل</b>، والرفضُ أو التجاهلُ لا يؤثّر على تقييم الكابتن.
      </p>
      {row === null ? (
        <Spinner className="mx-auto" />
      ) : (
        <>
          <div className="mb-14 rounded-12 border border-line p-12">
            <div className="mb-8 flex items-center gap-8">
              <span className="text-12 font-bold text-ink">التقرير</span>
              {PERIODS.map((value) => (
                <Button key={value} size="sm" variant={value === days ? "primary" : "ghost"} onClick={() => setDays(value)}>
                  {value === 1 ? "اليوم" : value === 7 ? "7 أيام" : "30 يوماً"}
                </Button>
              ))}
            </div>
            {report ? (
              <div className="grid grid-cols-2 gap-8 text-12 text-ink md:grid-cols-4">
                <span>أُرسل: <b>{report.sent}</b></span>
                <span>فُتح: <b>{report.opened}</b></span>
                <span>قُبل: <b>{report.accepted}</b></span>
                <span>«ليس الآن»: <b>{report.not_now}</b></span>
                <span>سبقه غيره: <b>{report.taken}</b></span>
                <span>ألغاه الراكب: <b>{report.cancelled}</b></span>
                <span>صار بعيداً: <b>{report.far}</b></span>
                <span>طلبات: <b>{report.rides}</b> · كباتن: <b>{report.captains}</b></span>
              </div>
            ) : (
              <Spinner />
            )}
          </div>
          <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
            {NUMBERS.map(({ key, label }) => (
              <Field
                key={key}
                name={key}
                label={label}
                dir="ltr"
                inputMode="numeric"
                value={draft[key] ?? ""}
                disabled={disabled}
                onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value.replace(/[^0-9]/g, "") }))}
              />
            ))}
          </div>
          <div className="mt-10 grid grid-cols-1 gap-10 md:grid-cols-2">
            {TEXTS.map(({ key, label }) => (
              <Field
                key={key}
                name={key}
                label={label}
                value={draft[key] ?? ""}
                disabled={disabled}
                onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
              />
            ))}
          </div>
          <p className="mt-6 text-11 text-muted">
            ما بين القوسين يتغيّر حسب الطلب: {"{area}"} المنطقة، {"{distance}"} المسافة، {"{fare}"} الأجرة، {"{time}"} الوقت. والنصُّ الفارغ يعيد النصَّ المعتمد.
          </p>
          {disabled ? null : (
            <Button className="mt-12" size="sm" loading={busy} onClick={save}>
              حفظ
            </Button>
          )}
        </>
      )}
    </section>
  );
}
