/** **«ادعُ 100 صديق»** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثالث، لوحةُ https://claude.ai/artifact/W2B6s62atJE7F2GvKeu8Tr).
 *
 * **ما ينتظر قرارَ المالك أوّلاً** — كلٌّ بأعداده: كم حُسب، وكم ركب فعلاً، وما لم يُحسب ولماذا — ثمّ التشغيلُ والأرقامُ والإحصاء.
 * **ولا يُفتح خصمٌ قبل «موافق»**، والرفضُ بسببٍ يصل الراكب. والعدُّ والحكمُ كلُّهما في الخادم (`services/invite_goals.py`).
 */
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { decideInviteGoal, getInviteGoals, saveInviteGoals } from "@/api/endpoints";
import type { InviteGoalPage, InviteGoalReview, InviteGoalSettings, InviteOffer } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { useCountry } from "@/lib/country";
import { countryName } from "@/lib/founder-art";
import { currencyLabel, moment, money } from "@/lib/format";
import { digits } from "@/lib/utils";

const n = (value: number) => digits(String(value));
const said = (caught: unknown) => (caught instanceof ApiError ? caught.message : "تعذّر الاتصال — أعد المحاولة");

const OFFERS: { id: InviteOffer; label: string }[] = [
  { id: "big", label: "ادعُ 100 صديق" },
  { id: "small", label: "ادعُ 20 صديقاً" },
];

type Draft = Record<"friends" | "percent" | "max_amount" | "rides" | "valid_days", string>;
const draftOf = (row: InviteGoalSettings): Draft => ({
  friends: String(row.friends),
  percent: String(Number(row.percent)),
  max_amount: String(Number(row.max_amount)),
  rides: String(row.rides),
  valid_days: String(row.valid_days),
});

export function InviteGoalsScreen() {
  const { country } = useCountry();
  const [offer, setOffer] = useState<InviteOffer>("big");
  const [page, setPage] = useState<InviteGoalPage | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refuse, setRefuse] = useState<InviteGoalReview | null>(null);
  const [reason, setReason] = useState("");
  const [turnOn, setTurnOn] = useState(false);

  const show = useCallback((value: InviteGoalPage) => {
    setPage(value);
    setDraft(draftOf(value.settings));
  }, []);

  useEffect(() => {
    let alive = true;
    setPage(null);
    setError(null);
    setDone(null);
    getInviteGoals(country, offer)
      .then((value) => alive && show(value))
      .catch((caught) => alive && setError(said(caught)));
    return () => {
      alive = false;
    };
  }, [country, offer, show]);

  const run = async (name: string, work: () => Promise<InviteGoalPage>, ok: string) => {
    setBusy(name);
    setError(null);
    setDone(null);
    try {
      show(await work());
      setDone(ok);
      return true;
    } catch (caught) {
      setError(said(caught));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    void run(
      "save",
      () => saveInviteGoals(country, offer, { friends: Number(draft.friends), percent: draft.percent, max_amount: draft.max_amount, rides: Number(draft.rides), valid_days: Number(draft.valid_days) }),
      "حُفظت الأرقام. من بلغ العدد قبلها يبقى على ما وُعد به.",
    );
  };

  return (
    <Shell title="دعوات الأصدقاء" subtitle="لا يُفتح خصمٌ قبل موافقتك">
      <div className="mb-18 flex flex-wrap gap-8" role="group" aria-label="العرض">
        {OFFERS.map(({ id, label }) => (
          <Button key={id} size="md" variant={offer === id ? "primary" : "secondary"} aria-pressed={offer === id} onClick={() => setOffer(id)}>
            {label}
          </Button>
        ))}
      </div>
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {page === null || draft === null ? (
        error ? null : <Spinner />
      ) : (
        <div className="flex flex-col gap-18">
          <section className="flex flex-col gap-10" data-testid="invite-waiting">
            <h2 className="text-16 font-bold text-ink">مكافآت تنتظر موافقتك</h2>
            {page.waiting.length === 0 ? <p className="text-12.5 text-muted">لا أحد ينتظر الآن.</p> : null}
            {page.waiting.map((row) => (
              <article key={row.id} className="flex flex-col gap-10 rounded-16 border border-line bg-surface p-18">
                <div className="flex flex-wrap items-center gap-10">
                  <b className="text-16 font-bold text-ink">{row.name}</b>
                  <Badge tone={row.look_twice ? "warn" : "ok"}>{row.look_twice ? "راجعه جيداً" : "لا ملاحظات"}</Badge>
                  <span className="text-11.5 text-muted">{moment(row.reached_at)}</span>
                </div>
                <dl className="flex flex-col gap-6 text-13 text-ink">
                  <Line label="أصدقاء محسوبون" value={n(row.counted)} />
                  <Line label="ركبوا رحلة فعلاً" value={n(row.rode)} bad={row.rode === 0} />
                  <Line label="أكثر ما سجّل في ساعة واحدة" value={n(row.busiest_hour)} bad={row.busiest_hour * 2 > row.counted} />
                  <Line label="لم تُحسب: من هاتف واحد" value={n(row.same_phone)} />
                  <Line label="لم تُحسب: هاتف فيه حساب أقدم" value={n(row.old_phone)} />
                  <Line label="لم تُحسب: رقم غير مؤكد" value={n(row.unconfirmed)} />
                </dl>
                <div className="flex flex-wrap gap-8">
                  <Button size="md" loading={busy === row.id} onClick={() => void run(row.id, () => decideInviteGoal(row.id, true), `فُتح الخصم لـ${row.name} ووصله إشعار`)}>
                    موافق، افتح الخصم
                  </Button>
                  <Button
                    size="md"
                    variant="danger"
                    onClick={() => {
                      setReason("");
                      setRefuse(row);
                    }}
                  >
                    مرفوض
                  </Button>
                </div>
              </article>
            ))}
          </section>

          <section className="flex flex-col gap-10 rounded-16 border border-line bg-surface p-18">
            <div className="flex flex-wrap items-center gap-10">
              <h2 className="text-16 font-bold text-ink">العرض في {countryName(country)}</h2>
              <Badge tone={page.settings.enabled ? "ok" : "muted"}>{page.settings.enabled ? "يعمل" : "مطفأ"}</Badge>
            </div>
            <dl className="flex flex-col gap-6 text-13 text-ink">
              <Line label="بدأ الدعوة" value={n(page.stats.started)} />
              <Line label="بلغ العدد" value={n(page.stats.completed)} />
              <Line label="راكب جديد جاء" value={n(page.stats.new_riders)} />
              <Line label="كلفة الخصم" value={money(page.stats.cost, page.currency)} />
            </dl>
            <div>
              {page.settings.enabled ? (
                <Button size="md" variant="danger" loading={busy === "switch"} onClick={() => void run("switch", () => saveInviteGoals(country, offer, { enabled: !page.settings.enabled }), "أُوقف العرض. من وُعد بمكافأة تبقى له.")}>
                  أوقف العرض
                </Button>
              ) : (
                <Button size="md" onClick={() => setTurnOn(true)}>
                  شغّل العرض
                </Button>
              )}
            </div>
          </section>

          <form className="flex flex-col gap-10 rounded-16 border border-line bg-surface p-18" onSubmit={save}>
            <h2 className="text-16 font-bold text-ink">أرقام العرض</h2>
            <Field label="عدد الأصدقاء" inputMode="numeric" value={draft.friends} onChange={(event) => setDraft({ ...draft, friends: event.target.value })} />
            <Field label="نسبة الخصم %" inputMode="decimal" value={draft.percent} onChange={(event) => setDraft({ ...draft, percent: event.target.value })} />
            <Field label={`الحد الأقصى للرحلة (${currencyLabel(page.currency)})`} inputMode="decimal" value={draft.max_amount} onChange={(event) => setDraft({ ...draft, max_amount: event.target.value })} />
            <Field label="عدد الرحلات" inputMode="numeric" value={draft.rides} onChange={(event) => setDraft({ ...draft, rides: event.target.value })} />
            <Field label="مدة الخصم بالأيام" inputMode="numeric" value={draft.valid_days} onChange={(event) => setDraft({ ...draft, valid_days: event.target.value })} />
            <div>
              <Button size="md" type="submit" loading={busy === "save"}>
                احفظ
              </Button>
            </div>
          </form>
        </div>
      )}
      {turnOn && page ? (
        <Modal title="تشغيل العرض" onClose={() => setTurnOn(false)}>
          <p className="ad-confirm-what">
            يظهر لركّاب {countryName(country)} الآن: ادعُ {n(page.settings.friends)} صديق، وخصم {digits(String(Number(page.settings.percent)))}% على {page.settings.rides === 1 ? "رحلة واحدة" : `${n(page.settings.rides)} رحلات`} حتى {money(page.settings.max_amount, page.currency)} لكل رحلة.
          </p>
          <p className="ad-confirm-note">تتحمّل TAXO الخصم كاملاً، والكابتن يأخذ أجرته كاملة.</p>
          <div className="ad-confirm-actions">
            <Button
              size="md"
              loading={busy === "switch"}
              onClick={() => void run("switch", () => saveInviteGoals(country, offer, { enabled: !page.settings.enabled }), "العرض يعمل الآن").then(() => setTurnOn(false))}
            >
              شغّله
            </Button>
            <Button size="md" variant="ghost" onClick={() => setTurnOn(false)}>
              تراجع
            </Button>
          </div>
        </Modal>
      ) : null}
      {refuse ? (
        <Modal title={`رفض مكافأة ${refuse.name}`} onClose={() => setRefuse(null)}>
          <Field label="سبب قصير يصل الراكب" value={reason} maxLength={160} onChange={(event) => setReason(event.target.value)} />
          <div className="ad-confirm-actions">
            <Button
              size="md"
              variant="danger"
              disabled={!reason.trim()}
              loading={busy === refuse.id}
              onClick={() => void run(refuse.id, () => decideInviteGoal(refuse.id, false, reason.trim()), "رُفضت ووصل صاحبَها السبب").then(() => setRefuse(null))}
            >
              ارفض
            </Button>
            <Button size="md" variant="ghost" onClick={() => setRefuse(null)}>
              تراجع
            </Button>
          </div>
        </Modal>
      ) : null}
    </Shell>
  );
}

function Line({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-10 border-t border-line pt-6">
      <dt className="text-muted">{label}</dt>
      <dd className={bad ? "font-bold text-danger" : "font-bold"}>{value}</dd>
    </div>
  );
}
