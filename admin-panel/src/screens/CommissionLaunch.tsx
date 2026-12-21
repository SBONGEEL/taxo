/** **العمولةُ والإطلاق — لكلِّ دولةٍ في مكانٍ واحد** (أمرُ المالك ٢٠٢٦-١٢-٢١ الثاني، البند ٢؛ اللوحة:
 *  https://claude.ai/artifact/Wc2Le5jB8SWRzjsiTM6VZw). للمالك وحدَه.
 *
 *  * **العمولة**: مفتاحُها ونسبتُها — «مطفأةٌ بنسبةٍ محفوظة» تبقي النسبةَ ولا تُحصِّل.
 *  * **حملةُ الإطلاق**: مفتاحُها، ويومُ الإطلاق، وآخرُ يومٍ مجّانيٍّ لمن سبقه، وأيّامُ من بعده، و«بصفر عمولة».
 *  * **متى تبدأ العمولةُ فعلاً** — تحسبه الخلفيّةُ من القاعدة التي تحكم كلَّ رحلة، لا هذه الشاشة.
 *  * **لا حفظَ بلا معاينة**: الأثرُ سطراً سطراً وتحذيراتُه (مِنحٌ مجّانيّة، عمولةٌ تبدأ الآن) ثمّ «تأكيد الحفظ».
 */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  applyCommissionLaunch,
  getCommissionLaunch,
  previewCommissionLaunch,
  type CommissionLaunchInput,
  type CommissionLaunchPreview,
  type CommissionLaunchSchedule,
} from "@/api/endpoints";
import type { CountryCode } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { DateInput, Field, SwitchRow } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Segmented";
import { useBackLayer } from "@/lib/back-layers";
import { useCountry } from "@/lib/country";
import { useActsAsOwner } from "@/lib/permissions";
import { digits } from "@/lib/utils";

const COUNTRY_TABS: { key: CountryCode; label: string }[] = [
  { key: "JO", label: "الأردن" },
  { key: "LY", label: "ليبيا" },
  { key: "DZ", label: "الجزائر" },
];

type Draft = {
  commission_enabled: boolean;
  commission_percent: string;
  campaign_enabled: boolean;
  zero_commission: boolean;
  launch_date: string;
  pre_launch_ends_on: string;
  post_launch_free_days: string;
};

const draftOf = (row: CommissionLaunchSchedule): Draft => ({
  commission_enabled: row.commission_enabled,
  commission_percent: row.commission_percent,
  campaign_enabled: row.campaign_enabled,
  zero_commission: row.zero_commission,
  launch_date: row.launch_date,
  pre_launch_ends_on: row.pre_launch_ends_on ?? row.pre_free_until,
  post_launch_free_days: String(row.post_launch_free_days),
});

/** **ما تغيّر وحدَه** يُرسل — وما بقي كما هو لا يُكتب ولا يُدقَّق */
function bodyOf(row: CommissionLaunchSchedule, d: Draft): CommissionLaunchInput {
  const body: CommissionLaunchInput = {};
  if (d.commission_enabled !== row.commission_enabled) body.commission_enabled = d.commission_enabled;
  if (Number(d.commission_percent) !== Number(row.commission_percent)) body.commission_percent = d.commission_percent;
  if (d.campaign_enabled !== row.campaign_enabled) body.campaign_enabled = d.campaign_enabled;
  if (d.zero_commission !== row.zero_commission) body.zero_commission = d.zero_commission;
  if (d.launch_date !== row.launch_date) body.launch_date = d.launch_date;
  if (Number(d.post_launch_free_days) !== row.post_launch_free_days) body.post_launch_free_days = Number(d.post_launch_free_days);
  if (d.pre_launch_ends_on && d.pre_launch_ends_on !== (row.pre_launch_ends_on ?? row.pre_free_until)) {
    body.pre_launch_ends_on = d.pre_launch_ends_on;
  }
  return body;
}

const message = (caught: unknown, fallback: string) => (caught instanceof ApiError ? caught.message : fallback);

function Effective({ row }: { row: CommissionLaunchSchedule }) {
  const after =
    row.starts_after_approval_days === null
      ? "—"
      : row.starts_after_approval_days === 0
        ? "من يوم اعتماده"
        : `بعد ${digits(String(row.starts_after_approval_days))} أيّامٍ من اعتماده`;
  return (
    <section className="cl-effect" aria-label="متى تبدأ العمولة فعلاً" data-testid="cl-effective">
      <h2>متى تبدأ العمولة فعلاً</h2>
      <p>{digits(row.summary)}</p>
      <div className="cl-facts">
        <div>
          <span>لمن اعتُمد قبل الإطلاق</span>
          <b dir="ltr">{row.starts_for_pre_launch ? digits(row.starts_for_pre_launch) : "—"}</b>
        </div>
        <div>
          <span>لمن يُعتمد بعده</span>
          <b>{after}</b>
        </div>
        <div>
          <span>تُحصَّل اليوم؟</span>
          <b>{row.charging_now ? "نعم" : "لا"}</b>
        </div>
      </div>
      <p className="cl-hint">
        كباتنُ معتمدون الآن: {digits(String(row.approved_captains))} · منهم قبل يوم الإطلاق: {digits(String(row.approved_before_launch))}
      </p>
    </section>
  );
}

export function CommissionLaunchScreen() {
  const { country, setCountry } = useCountry();
  const isOwner = useActsAsOwner();
  const [row, setRow] = useState<CommissionLaunchSchedule | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [plan, setPlan] = useState<CommissionLaunchPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // **شاشةُ التأكيد طبقةٌ يغلقها «رجوع» الهاتف** — فلا يخرج المالكُ من الصفحة كلِّها وهو يقصد «رجوع» عن الحفظ
  useBackLayer(plan !== null, () => setPlan(null));

  const load = useCallback(() => {
    setRow(null);
    setPlan(null);
    setError(null);
    getCommissionLaunch(country)
      .then((next) => {
        setRow(next);
        setDraft(draftOf(next));
      })
      .catch((caught) => setError(message(caught, "تعذّر التحميل")));
  }, [country]);
  useEffect(() => {
    if (isOwner) load();
  }, [isOwner, load]);

  if (!isOwner) {
    return (
      <Shell title="العمولة والإطلاق" subtitle="للمالك وحده">
        <p className="ad-box-hint">العمولةُ والإطلاق للمالك وحده.</p>
      </Shell>
    );
  }

  const set = (patch: Partial<Draft>) => {
    if (!draft) return;
    setDraft({ ...draft, ...patch });
    setPlan(null);
    setDone(null);
  };
  const body = row && draft ? bodyOf(row, draft) : {};
  const changed = Object.keys(body).length > 0;

  const review = () => {
    if (!row || !draft) return;
    setBusy(true);
    setError(null);
    previewCommissionLaunch(country, body)
      .then(setPlan)
      .catch((caught) => setError(message(caught, "تعذّرت المعاينة")))
      .finally(() => setBusy(false));
  };
  const confirm = () => {
    setBusy(true);
    setError(null);
    applyCommissionLaunch(country, body)
      .then((next) => {
        setRow(next);
        setDraft(draftOf(next));
        setPlan(null);
        setDone("حُفظ — يسري على الرحلات الجديدة والمِنح القادمة وحدَها، وما وقع لا يُمسّ.");
      })
      .catch((caught) => setError(message(caught, "تعذّر الحفظ")))
      .finally(() => setBusy(false));
  };

  return (
    <Shell title="العمولة والإطلاق" subtitle="لكلِّ دولةٍ في مكانٍ واحد — لا حفظَ قبل معاينة الأثر">
      <div className="cl" data-testid="commission-launch">
        <Segmented label="الدولة" value={country} options={COUNTRY_TABS} onPick={(key) => setCountry(key)} />
        <ErrorNote message={error} />
        <SuccessNote message={done} />
        {!row || !draft ? (
          error ? null : <Spinner />
        ) : (
          <>
            <section className="cl-card" aria-label="العمولة">
              <h2>العمولة</h2>
              <SwitchRow
                label="مفتاح العمولة"
                hint="مطفأةٌ = لا تُحصَّل من أحد، والنسبةُ تبقى محفوظةً لحين التشغيل"
                checked={draft.commission_enabled}
                onChange={(value) => set({ commission_enabled: value })}
              />
              <div className="cl-grid">
                <Field
                  name="commission_percent"
                  label="النسبة ٪"
                  dir="ltr"
                  inputMode="decimal"
                  value={draft.commission_percent}
                  onChange={(event) => set({ commission_percent: event.target.value.replace(/[^0-9.]/g, "") })}
                />
                <Field
                  name="applies_to"
                  label="النطاق (يُغيَّر من الإعدادات)"
                  value={row.applies_to === "all_rides" ? "كل الرحلات (ومنها الكاش)" : "ما يمرّ بالمنصّة فقط"}
                  disabled
                />
              </div>
            </section>

            <section className="cl-card" aria-label="حملة الإطلاق">
              <h2>حملة الإطلاق</h2>
              <SwitchRow
                label="مفتاح الحملة"
                hint="المشتعلةُ تمنح المعتمدين قبل الإطلاق اشتراكاً مجّانيّاً حتى آخر يوم، ومن بعده أيّاماً من اعتماده"
                checked={draft.campaign_enabled}
                onChange={(value) => set({ campaign_enabled: value })}
              />
              <div className="cl-grid">
                <DateInput label="يوم الإطلاق" name="launch_date" value={draft.launch_date} onChange={(value) => set({ launch_date: value })} />
                <DateInput
                  label="آخر يوم مجّاني لمن اعتُمد قبل الإطلاق"
                  name="pre_launch_ends_on"
                  value={draft.pre_launch_ends_on}
                  min={draft.launch_date}
                  onChange={(value) => set({ pre_launch_ends_on: value })}
                />
                <Field
                  name="post_launch_free_days"
                  label="أيّام مجّانيّة لمن يُعتمد بعد الإطلاق"
                  dir="ltr"
                  inputMode="numeric"
                  value={draft.post_launch_free_days}
                  onChange={(event) => set({ post_launch_free_days: event.target.value.replace(/[^0-9]/g, "") })}
                />
              </div>
              <SwitchRow
                compact
                label="العمولة صفرٌ ما دامت الأيّام المجّانيّة للكابتن سارية"
                checked={draft.zero_commission}
                onChange={(value) => set({ zero_commission: value })}
              />
            </section>

            <Effective row={plan ? plan.after : row} />

            <div className="cl-actions">
              <Button disabled={!changed} loading={busy && !plan} onClick={review}>
                معاينة الأثر ثم الحفظ
              </Button>
              <Button variant="secondary" disabled={!changed} onClick={() => (setDraft(draftOf(row)), setPlan(null))}>
                إعادة للقيم الحالية
              </Button>
            </div>

            {plan ? (
              <section className="cl-confirm" role="dialog" aria-label="تأكيد قبل الحفظ" data-testid="cl-confirm">
                <h2>تأكيد قبل الحفظ — {COUNTRY_TABS.find((tab) => tab.key === country)?.label}</h2>
                {plan.changes.length === 0 ? (
                  <p>لا تغيير.</p>
                ) : (
                  <ul>
                    {plan.changes.map((line) => (
                      <li key={line}>{digits(line)}</li>
                    ))}
                  </ul>
                )}
                <p className="cl-warn">
                  يسري على الرحلات الجديدة والمِنح القادمة وحدَها — ما وقع لا يُمسّ، ولا يُقصَّر اشتراكُ أحد.
                  {plan.warnings.map((line) => ` ${digits(line)}`)}
                </p>
                <div className="cl-actions">
                  <Button loading={busy} disabled={plan.changes.length === 0} onClick={confirm}>
                    تأكيد الحفظ
                  </Button>
                  <Button variant="secondary" onClick={() => setPlan(null)}>
                    رجوع
                  </Button>
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </Shell>
  );
}
