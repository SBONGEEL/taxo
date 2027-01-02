/** **مكافأةُ الوصول** (أمرُ المالك ٢/١/٢٠٢٧ الثاني، البند ٤، SPEC §١٩٧) — TAXO تدفع للكابتن عن الطريق إلى راكبٍ بعيد.
 *
 * زرٌّ لكلِّ دولةٍ وحدَها، وأرقامٌ تُعدَّل، وما صُرف اليومَ وما بقي والمجموع. **والحسابُ كلُّه في الخادم** (`services/arrival_bonus.py`)، وما هنا عرضُه —
 * والتشغيلُ للمالك وحدَه (`may_change`).
 */
import { type FormEvent, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { getArrivalBonus, switchArrivalBonus, updateArrivalBonus } from "@/api/endpoints";
import type { ArrivalBonus, ArrivalBonusUpdate } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useCountry } from "@/lib/country";
import { moment, money } from "@/lib/format";
import { digits } from "@/lib/utils";

const FIELDS: { key: keyof ArrivalBonusUpdate; label: string; money: boolean }[] = [
  { key: "per_km", label: "لكل كيلومتر", money: true },
  { key: "free_km", label: "بعد أول كم كيلومتر", money: false },
  { key: "max_per_ride", label: "أعلى مكافأة للرحلة", money: true },
  { key: "daily_cap", label: "سقف اليوم للدولة كلها", money: true },
  { key: "days", label: "المدة بالأيام من يوم التشغيل", money: false },
];

const STATE: Record<ArrivalBonus["rows"][number]["state"], { label: string; tone: Tone }> = {
  promised: { label: "الرحلة جارية", tone: "warn" },
  paid: { label: "دُفعت", tone: "ok" },
  void: { label: "لم تكتمل الرحلة", tone: "muted" },
};

const plain = (value: string) => digits(String(Number(value)));

export function ArrivalBonusScreen() {
  const { country } = useCountry();
  const [data, setData] = useState<ArrivalBonus | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const take = (next: ArrivalBonus) => {
    setData(next);
    setDraft(Object.fromEntries(FIELDS.map(({ key }) => [key, String(Number(next[key]))])));
  };
  useEffect(() => {
    let gone = false;
    setData(null);
    setError(null);
    setDone(null);
    getArrivalBonus(country)
      .then((next) => {
        if (!gone) take(next);
      })
      .catch((caught) => {
        if (!gone) setError(caught instanceof ApiError ? caught.message : "تعذّر التحميل — أعد المحاولة");
      });
    return () => {
      gone = true;
    };
  }, [country]);

  const run = async (work: () => Promise<ArrivalBonus>, said: string) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      take(await work());
      setDone(said);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ — أعد المحاولة");
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (FIELDS.some(({ key }) => draft[key]?.trim() === "" || !Number.isFinite(Number(draft[key])))) {
      setError("اكتب رقماً في كل خانة");
      return;
    }
    const values = Object.fromEntries(FIELDS.map(({ key }) => [key, key === "days" ? Number(draft[key]) : draft[key]])) as unknown as ArrivalBonusUpdate;
    void run(() => updateArrivalBonus(country, values), "حُفظت الأرقام");
  };

  return (
    <Shell title="مكافأة الوصول" subtitle="تدفعها TAXO للكابتن عن الطريق إلى راكب بعيد — ولا يدفع الراكب شيئاً">
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {data === null ? (
        error ? null : <Spinner />
      ) : (
        <>
          <section className="ad-arrival" data-testid="arrival-switch">
            <div className="ad-arrival-head">
              <b>{data.running ? "تعمل الآن" : data.enabled ? "انتهت مدتها" : "مطفأة"}</b>
              <Badge tone={data.running ? "ok" : "muted"}>{data.running ? `حتى ${moment(data.ends_at ?? "")}` : "لا تُدفع مكافأة"}</Badge>
            </div>
            <p className="ad-wait-hint">
              {money(data.per_km, data.currency)} لكل كم بعد أول {plain(data.free_km)} كم، حتى {money(data.max_per_ride, data.currency)} للرحلة، وسقف اليوم{" "}
              {money(data.daily_cap, data.currency)} لكل الدولة.
            </p>
            {data.may_change ? (
              <Button size="md" variant={data.running ? "danger" : "primary"} disabled={busy} onClick={() => setAsking(true)}>
                {data.running ? "أوقف المكافأة" : "شغّل المكافأة"}
              </Button>
            ) : (
              <p className="ad-wait-hint">يشغّلها المالك وحده ويضع أرقامها.</p>
            )}
          </section>

          <dl className="ad-arrival-nums">
            <div>
              <dt>المصروف اليوم</dt>
              <dd>{money(data.spent_today, data.currency)}</dd>
            </div>
            <div>
              <dt>المتبقي من سقف اليوم</dt>
              <dd>{money(data.left_today, data.currency)}</dd>
            </div>
            <div>
              <dt>المجموع المدفوع</dt>
              <dd>{money(data.total_paid, data.currency)}</dd>
            </div>
            <div>
              <dt>رحلات دُفعت مكافأتها</dt>
              <dd>{digits(String(data.rides_paid))}</dd>
            </div>
          </dl>

          {data.may_change ? (
            <form className="ad-arrival" onSubmit={save}>
              <b>الأرقام</b>
              <div className="ad-arrival-fields">
                {FIELDS.map(({ key, label }) => (
                  <Field
                    key={key}
                    name={key}
                    label={label}
                    dir="ltr"
                    inputMode="decimal"
                    value={draft[key] ?? ""}
                    onChange={(event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }))}
                    disabled={busy}
                  />
                ))}
              </div>
              <Button size="md" type="submit" loading={busy && !asking} disabled={busy}>
                احفظ الأرقام
              </Button>
            </form>
          ) : null}

          <section className="ad-arrival">
            <b>آخر المكافآت</b>
            {data.rows.length === 0 ? (
              <p className="ad-home-empty">لا مكافآت بعد.</p>
            ) : (
              <ul className="ad-wait-caps">
                {data.rows.map((row) => (
                  <li key={row.ride_id} className="ad-wait-cap">
                    <span className="ad-wait-cap-main">
                      <b>{row.captain_name}</b>
                      <span>
                        {plain(row.km)} كم · {moment(row.at)}
                      </span>
                    </span>
                    <span className="ad-chips">
                      <Badge tone="ink">{money(row.amount, data.currency)}</Badge>
                      <Badge tone={STATE[row.state].tone}>{STATE[row.state].label}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {asking && data ? (
        <Modal title={data.running ? "إيقاف المكافأة؟" : "تشغيل المكافأة؟"} onClose={() => setAsking(false)}>
          <p className="ad-wait-hint">
            {data.running
              ? "تختفي من بطاقات الطلبات الجديدة. ومن قبل طلباً وهي تعمل يأخذ مكافأته."
              : `تبدأ الآن وتستمر ${digits(String(data.days))} يوماً، ولا تدفع TAXO في اليوم أكثر من ${money(data.daily_cap, data.currency)}.`}
          </p>
          <div className="ad-modal-actions">
            <Button variant="secondary" size="md" onClick={() => setAsking(false)}>
              رجوع
            </Button>
            <Button
              size="md"
              variant={data.running ? "danger" : "primary"}
              loading={busy}
              onClick={() => void run(() => switchArrivalBonus(country, !data.running), data.running ? "أُوقفت المكافأة" : "المكافأة تعمل الآن")}
            >
              {data.running ? "نعم، أوقفها" : "نعم، شغّلها"}
            </Button>
          </div>
        </Modal>
      ) : null}
    </Shell>
  );
}
