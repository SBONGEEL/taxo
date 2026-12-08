/** **«حصّالة الكابتن»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس — SPEC §١٤٦) — **للمالك وحدَه**: مفتاحُ كلِّ دولةٍ وحدودُها واقتراحُها، والمجموعُ وما لكلِّ كابتن.
 *
 * **مطفأةٌ وفارغةٌ حتى يضبطها المالك**؛ والمجمَّدُ مالُ الكابتن في محفظته — **لا فائدةَ ولا تمسّه TAXO**، ويفكّه متى شاء.
 */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { getSavingsSettings, getSavingsTotals, saveSavingsSettings } from "@/api/endpoints";
import type { SavingsSettings, SavingsTotals } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Field, Switch } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { currencyOf, money } from "@/lib/format";
import { useSession } from "@/lib/session";
import { digits } from "@/lib/utils";

const clean = (value: string) => value.replace(/[^0-9.]/g, "");
const orNull = (value: string) => (value.trim() ? value.trim() : null);

export function SavingsScreen() {
  const { country } = useCountry();
  const { user } = useSession();
  const isOwner = Boolean(user?.roles?.includes("owner"));
  const [settings, setSettings] = useState<SavingsSettings | null>(null);
  const [totals, setTotals] = useState<SavingsTotals | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [perCaptain, setPerCaptain] = useState("");
  const [perGoal, setPerGoal] = useState("");
  const [goals, setGoals] = useState("");
  const [suggest, setSuggest] = useState(false);
  const [suggestAmount, setSuggestAmount] = useState("");
  const [every, setEvery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const fill = (row: SavingsSettings) => {
    setSettings(row);
    setEnabled(row.enabled);
    setPerCaptain(row.max_per_captain ?? "");
    setPerGoal(row.max_per_goal ?? "");
    setGoals(row.max_goals === null ? "" : String(row.max_goals));
    setSuggest(row.suggest_enabled);
    setSuggestAmount(row.suggest_amount ?? "");
    setEvery(row.suggest_every === null ? "" : String(row.suggest_every));
  };

  useEffect(() => {
    if (!isOwner) return;
    setSettings(null);
    getSavingsSettings(country)
      .then(fill)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر التحميل"));
    getSavingsTotals(country)
      .then(setTotals)
      .catch(() => setTotals(null));
  }, [country, isOwner]);

  const save = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      fill(
        await saveSavingsSettings(country, {
          enabled,
          max_per_captain: orNull(perCaptain),
          max_per_goal: orNull(perGoal),
          max_goals: goals.trim() ? Number(goals) : null,
          suggest_enabled: suggest,
          suggest_amount: orNull(suggestAmount),
          suggest_every: every.trim() ? Number(every) : null,
        }),
      );
      setDone("حُفظت إعداداتُ الحصّالة — وكلُّ تغييرٍ في سجلّ التدقيق.");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  };

  if (!isOwner) {
    return (
      <Shell title="حصّالة الكابتن" subtitle="للمالك وحده">
        <p className="ad-box-hint">إعداداتُ الحصّالة ومجاميعُها للمالك وحده.</p>
      </Shell>
    );
  }

  return (
    <Shell title="حصّالة الكابتن" subtitle="الكابتنُ يجمّد جزءاً من رصيده الحرّ لأهدافه — يبقى في محفظته ويفكّه متى شاء، بلا فائدة ولا تمسّه TAXO">
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {settings === null ? (
        <Spinner />
      ) : (
        <section className="card mt-16 p-16" data-testid="savings-settings">
          <h3 className="ad-dh">الإعداد — {country}</h3>
          <div className="ad-sv-row">
            <Switch checked={enabled} onChange={setEnabled} label="الحصّالة في هذه الدولة" />
            <span>{enabled ? "مفعّلة" : "مطفأة"}</span>
          </div>
          <p className="ad-box-hint">إطفاؤها يمنع التجميدَ الجديد وحدَه — وما جُمِّد يفكّه صاحبُه دائماً. ويُجمَّد ممّا يبقى بعد ما على الكابتن (الدَّين وباقي السلفة).</p>
          <div className="ad-sv-grid">
            <Field label="أقصى مجمَّدٍ للكابتن (فارغ = بلا حدّ)" value={perCaptain} inputMode="decimal" dir="ltr" onChange={(event) => setPerCaptain(clean(event.target.value))} />
            <Field label="أقصى مبلغٍ للهدف الواحد (فارغ = بلا حدّ)" value={perGoal} inputMode="decimal" dir="ltr" onChange={(event) => setPerGoal(clean(event.target.value))} />
            <Field label="أقصى عددٍ للأهداف (فارغ = بلا حدّ)" value={goals} inputMode="numeric" dir="ltr" onChange={(event) => setGoals(event.target.value.replace(/[^0-9]/g, ""))} />
          </div>
          <h3 className="ad-dh mt-16">الاقتراحُ بعد الرحلة</h3>
          <div className="ad-sv-row">
            <Switch checked={suggest} onChange={setSuggest} label="اقتراحُ التجميد بعد الرحلات" />
            <span>{suggest ? "مشتعل" : "مطفأ"}</span>
          </div>
          <div className="ad-sv-grid">
            <Field label="المبلغ المقترح" value={suggestAmount} inputMode="decimal" dir="ltr" onChange={(event) => setSuggestAmount(clean(event.target.value))} />
            <Field label="كلَّ كم رحلةٍ مكتملة" value={every} inputMode="numeric" dir="ltr" onChange={(event) => setEvery(event.target.value.replace(/[^0-9]/g, ""))} />
          </div>
          <p className="ad-box-hint">والكابتنُ يطفئ الاقتراحَ لنفسه متى شاء، ولا يُقترح عليه ما لا يملكه حرّاً.</p>
          <Button size="sm" disabled={busy} onClick={() => void save()}>
            احفظ
          </Button>
        </section>
      )}

      <section className="card mt-16 p-16" data-testid="savings-totals">
        <h3 className="ad-dh">المجمَّد الآن</h3>
        {totals === null ? (
          <Spinner />
        ) : (
          <>
            <dl className="ad-cap-reminder-stats">
              <div>
                <dt>المجموع</dt>
                <dd dir="ltr">{money(totals.total, currencyOf(country))}</dd>
              </div>
              <div>
                <dt>كباتن لهم مجمَّد</dt>
                <dd>{digits(String(totals.captains))}</dd>
              </div>
            </dl>
            {totals.rows.length === 0 ? (
              <p className="ad-box-hint">لا مالَ مجمَّداً بعد.</p>
            ) : (
              <div className="ad-mk-scroll">
                <table className="ad-mk-table">
                  <thead>
                    <tr>
                      <th>الكابتن (المعرّف)</th>
                      <th>الدولة</th>
                      <th>الأهداف</th>
                      <th>المجمَّد</th>
                    </tr>
                  </thead>
                  <tbody>
                    {totals.rows.map((row) => (
                      <tr key={row.driver_id}>
                        <td dir="ltr" className="ad-sv-id">
                          {row.driver_id.slice(0, 8)}
                        </td>
                        <td>{row.country_code}</td>
                        <td>{digits(String(row.goals))}</td>
                        <td dir="ltr">{money(row.frozen, currencyOf(row.country_code))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </Shell>
  );
}
