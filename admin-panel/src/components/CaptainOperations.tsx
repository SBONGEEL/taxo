/** **عمليّاتُ المالك على الكباتن والحملات** (أمرُه ٢٠٢٧-٠١-٠٢، SPEC §١٩٥) — من الهاتف والحاسوب.
 *
 *  * **ملخّصٌ قبل كلِّ عمليّة** من الخادم (`/admin/captain-operations/preview`): كم كابتناً وما يصير إليه كلٌّ ومن يُستثنى — ثمّ تأكيد.
 *  * **الإشعارُ مطفأٌ افتراضاً** ونصُّه يُعدَّل. **والزرُّ بمفتاحٍ يولَّد مرّةً لكلِّ ملخّص** فلا تُحسب الضغطتان عمليّتين.
 *  * **السجلُّ والتراجع**: من فعل ماذا ومتى ولمن.
 *
 *  والخادمُ هو الحارس: «مال الحملات» للمالك ومن يعطيه إيّاها. */
import { type ReactNode, useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  listCampaignCards,
  listCaptainOperations,
  listOperationItems,
  previewCampaignStep,
  previewCaptainOperation,
  runCampaignStep,
  runCaptainOperation,
  undoCaptainOperation,
} from "@/api/endpoints";
import type {
  ExtendFor,
  CampaignCard,
  CaptainOperation,
  CaptainOperationLine,
  CaptainOperationPlan,
  CaptainSelection,
  CountryCode,
  DriverListFilter,
  OperationNotice,
} from "@/api/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox, DateInput, Field } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { moment } from "@/lib/format";
import { DISPLAY_LOCALE, digits } from "@/lib/utils";

const said = (caught: unknown) => (caught instanceof ApiError ? caught.message : "تعذّر التنفيذ — أعد المحاولة");
const iso = (value: Date) =>
  `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
/** «31 يناير» — والسنةُ إن لم تكن هذه */
const dayName = (value: string) => {
  const at = new Date(value);
  const year = at.getFullYear() === new Date().getFullYear() ? "" : ` ${at.getFullYear()}`;
  return digits(`${at.toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long" })}${year}`);
};
const monthEnd = () => {
  const now = new Date();
  return iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
};
/** آخرُ يومٍ مشمولٍ — النهايةُ في القاعدة منتصفُ ليل ما بعده */
const lastDay = (value: string) => dayName(new Date(new Date(value).getTime() - 60_000).toISOString());
/** «كابتن واحد · كابتنان · 5 كباتن · 42 كابتناً» */
const captains = (count: number) =>
  count === 1 ? "كابتن واحد" : count === 2 ? "كابتنان" : count >= 3 && count <= 10 ? `${digits(String(count))} كباتن` : `${digits(String(count))} كابتناً`;

// ─────────────────────────────────────────────────────── الملخّصُ والتأكيد

type Notice = Required<OperationNotice>;

function lineText(row: CaptainOperationLine): string {
  if (row.number_after != null) return `الرقم ${digits(String(row.number_after))}`;
  if (row.number_before != null && row.number_after == null) return `كان رقم ${digits(String(row.number_before))}`;
  if (row.until_after) return `حتى ${lastDay(row.until_after)}${row.until_before ? ` (كان ${lastDay(row.until_before)})` : " (بلا اشتراكٍ الآن)"}`;
  return "";
}

function Names({ title, rows }: { title: string; rows: { key: string; name: string; text: string }[] }) {
  if (rows.length === 0) return null;
  return (
    <details className="ad-box mt-8">
      <summary className="text-12.5 font-bold text-ink">
        {title} ({digits(String(rows.length))})
      </summary>
      <ul className="mt-8 flex max-h-[240px] flex-col gap-4 overflow-auto text-12.5">
        {rows.map((row) => (
          <li key={row.key}>
            <b>{row.name}</b> — {row.text}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** جملةُ الملخّص — «42 كابتناً، يصبح اشتراكهم حتى 31 يناير» */
function headline(plan: CaptainOperationPlan): string {
  const dates = new Set(plan.lines.map((row) => (row.until_after ? lastDay(row.until_after) : "")));
  if (plan.count === 0) return plan.title;
  if (plan.lines[0].until_after) {
    return dates.size === 1
      ? `${captains(plan.count)}، يصبح اشتراكهم حتى ${[...dates][0]}`
      : `${captains(plan.count)}، تُضاف الأيّامُ إلى اشتراك كلٍّ منهم`;
  }
  return `${captains(plan.count)} — ${plan.title}`;
}

function ConfirmPlan({
  plan,
  defaults,
  canRunEmpty = false,
  onRun,
  onClose,
}: {
  plan: CaptainOperationPlan;
  defaults: { title: string; body: string };
  /** الحملاتُ تُنفَّذ ولو لم يتغيّر كابتنٌ الآن (للمنضمّين الجدد، والإيقاف) */
  canRunEmpty?: boolean;
  onRun: (notice: Notice) => Promise<void>;
  onClose: () => void;
}) {
  const [notify, setNotify] = useState(false);
  const [title, setTitle] = useState(defaults.title);
  const [body, setBody] = useState(defaults.body);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = (plan.count > 0 || canRunEmpty) && (!notify || (title.trim().length >= 2 && body.trim().length >= 2));
  return (
    <Modal title="ملخّص قبل التأكيد" onClose={onClose}>
      <p className="text-15 font-bold text-ink" data-testid="operation-headline">
        {headline(plan)}
      </p>
      {plan.count > 0 && plan.lines[0].until_after ? <p className="mt-4 text-12 text-muted">{plan.title}</p> : null}
      {plan.count === 0 && !canRunEmpty ? <p className="mt-8 text-12.5 text-muted">لا أحدَ يتغيّر حالُه بهذا الاختيار.</p> : null}
      {plan.notes.length > 0 ? (
        <ul className="mt-10 flex list-disc flex-col gap-4 ps-16 text-12.5 text-ink">
          {plan.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
      <Names title="من يتغيّر" rows={plan.lines.map((row) => ({ key: row.driver_id, name: row.name, text: lineText(row) }))} />
      <Names title="يبقون كما هم" rows={plan.unchanged.map((row) => ({ key: row.driver_id, name: row.name, text: lineText(row) }))} />
      <Names title="مستثنون" rows={plan.excluded.map((row, index) => ({ key: `${row.name}-${index}`, name: row.name, text: row.reason }))} />
      {plan.count > 0 ? (
        <div className="mt-12">
          <Checkbox checked={notify} onChange={setNotify}>
            أرسل لهم إشعاراً بالهدية
          </Checkbox>
          {notify ? (
            <div className="mt-8 flex flex-col gap-8">
              <Field label="عنوان الإشعار" value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} />
              <Field label="نصّ الإشعار" value={body} maxLength={600} onChange={(event) => setBody(event.target.value)} />
            </div>
          ) : null}
        </div>
      ) : null}
      <ErrorNote message={error} />
      <div className="mt-16 flex flex-wrap gap-8">
        <Button
          loading={busy}
          disabled={!ready}
          onClick={() => {
            setBusy(true);
            setError(null);
            onRun({ notify, notice_title: title, notice_body: body })
              .catch((caught) => setError(said(caught)))
              .finally(() => setBusy(false));
          }}
        >
          تأكيد
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          إلغاء
        </Button>
      </div>
    </Modal>
  );
}

/** «حتى تاريخ» ومعه «حتى نهاية الشهر» */
function UntilPicker({ value, onChange, label = "حتى نهاية يوم" }: { value: string; onChange: (value: string) => void; label?: string }) {
  return (
    <div className="flex flex-wrap items-end gap-8">
      <DateInput label={label} value={value} onChange={onChange} />
      <Button size="sm" variant="secondary" onClick={() => onChange(monthEnd())}>
        حتى نهاية الشهر
      </Button>
    </div>
  );
}

// ─────────────────────────────────────────────────────── على المحدّدين

export function CaptainOperationsBar({
  country,
  selected,
  all,
  total,
  filter,
  onDone,
}: {
  country: CountryCode;
  selected: string[];
  /** «كلُّ نتائج الفرز» — تُحسب في الخادم بالمرشّحات نفسِها */
  all: boolean;
  total: number;
  filter: DriverListFilter;
  onDone: (message: string) => void;
}) {
  const [mode, setMode] = useState<"days" | "until">("until");
  const [days, setDays] = useState("7");
  const [until, setUntil] = useState(monthEnd());
  const [giving, setGiving] = useState(false);
  const [pending, setPending] = useState<{ plan: CaptainOperationPlan; body: CaptainSelection; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async (kind: CaptainSelection["kind"]) => {
    setBusy(true);
    setError(null);
    const body: CaptainSelection = {
      country_code: country,
      kind,
      ...(all ? { all_matching: true, filter } : { driver_ids: selected }),
      ...(kind === "free_days" ? (mode === "days" ? { mode, days: Number(days) } : { mode, until }) : {}),
    };
    try {
      setPending({ plan: await previewCaptainOperation(body), body, key: crypto.randomUUID() });
    } catch (caught) {
      setError(said(caught));
    } finally {
      setBusy(false);
    }
  };

  const notice = (body: CaptainSelection) => {
    if (body.kind === "founder_add") return { title: "مبروك، أنت كابتن مؤسِّس", body: "أضفنا لك شارة «كابتن مؤسِّس» في TAXO. افتح حسابك لترى رقمك وبطاقتك." };
    if (body.kind === "founder_remove") return { title: "تحديثٌ على حسابك", body: "أُزيلت شارة «كابتن مؤسِّس» من حسابك. للاستفسار راسلنا من الدعم." };
    return {
      title: "هديّة من TAXO",
      body: body.mode === "days" ? `أضفنا ${body.days} يوماً مجّانيّاً إلى اشتراكك. رحلاتٌ موفّقة.` : `صار اشتراكك مجّانيّاً حتى ${dayName(`${body.until}T12:00:00Z`)}. رحلاتٌ موفّقة.`,
    };
  };

  const ready = mode === "until" ? until !== "" : Number(days) >= 1 && Number(days) <= 365;
  return (
    <section className="ad-card mt-12 flex flex-col gap-10" data-testid="captain-operations">
      <h3 className="text-14 font-bold text-ink">المحدَّدون: {captains(all ? total : selected.length)}</h3>
      <div className="flex flex-wrap gap-8">
        <Button size="sm" variant={giving ? undefined : "secondary"} aria-expanded={giving} onClick={() => setGiving((open) => !open)}>
          إعطاء أيام مجانية
        </Button>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void ask("founder_add")}>
          إعطاء شارة مؤسس
        </Button>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void ask("founder_remove")}>
          إزالة الشارة
        </Button>
      </div>
      {giving ? (
        <div className="ad-box flex flex-col gap-10">
          <div className="flex flex-wrap gap-8" role="group" aria-label="كيف تُحسب الأيام">
            <Button size="sm" variant={mode === "until" ? undefined : "secondary"} onClick={() => setMode("until")}>
              حتى تاريخ
            </Button>
            <Button size="sm" variant={mode === "days" ? undefined : "secondary"} onClick={() => setMode("days")}>
              عدد أيام
            </Button>
          </div>
          {mode === "until" ? (
            <UntilPicker value={until} onChange={setUntil} />
          ) : (
            <Field label="عدد الأيام" dir="ltr" inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value.replace(/[^0-9]/g, ""))} />
          )}
          <p className="text-12 text-muted">تُضاف فوق اشتراكه الحالي ولا تُنقص يوماً من أحد.</p>
          <div>
            <Button size="sm" loading={busy} disabled={!ready} onClick={() => void ask("free_days")}>
              اعرض الملخّص
            </Button>
          </div>
        </div>
      ) : null}
      <ErrorNote message={error} />
      {pending ? (
        <ConfirmPlan
          plan={pending.plan}
          defaults={notice(pending.body)}
          onClose={() => setPending(null)}
          onRun={async (wanted) => {
            const done = await runCaptainOperation({ ...pending.body, ...wanted, key: pending.key });
            setPending(null);
            setGiving(false);
            onDone(`تمّ: ${done.title} — ${captains(done.count)}${done.notified ? ` · أُشعر ${digits(String(done.notified))}` : ""}. التراجعُ من «سجل العمليات».`);
          }}
        />
      ) : null}
    </section>
  );
}

// ─────────────────────────────────────────────────────── السجلُّ والتراجع

function OperationPeople({ operation }: { operation: CaptainOperation }) {
  const [rows, setRows] = useState<CaptainOperationLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    listOperationItems(operation.id)
      .then((found) => alive && setRows(found))
      .catch((caught) => alive && setError(said(caught)));
    return () => {
      alive = false;
    };
  }, [operation.id]);
  if (error) return <ErrorNote message={error} />;
  if (rows === null) return <Spinner />;
  return (
    <ul className="mt-8 flex max-h-[240px] flex-col gap-4 overflow-auto text-12.5">
      {rows.map((row) => (
        <li key={row.driver_id}>
          <b>{row.name}</b> — {lineText(row)}
        </li>
      ))}
    </ul>
  );
}

export function OperationsLog({ country, refresh = 0 }: { country: CountryCode; refresh?: number }) {
  const [rows, setRows] = useState<CaptainOperation[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState<CaptainOperation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const load = useCallback(() => {
    listCaptainOperations(country)
      .then(setRows)
      .catch((caught) => {
        setRows([]);
        setError(said(caught));
      });
  }, [country]);
  useEffect(() => {
    setRows(null);
    load();
  }, [load, refresh]);

  return (
    <section className="ad-card mt-12" data-testid="operations-log">
      <h2 className="text-15 font-bold text-ink">سجل العمليات</h2>
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      {rows === null ? <Spinner /> : null}
      {rows?.length === 0 && !error ? <p className="mt-8 text-12.5 text-muted">لا عمليّاتٍ بعد.</p> : null}
      <ul className="mt-10 flex flex-col gap-10">
        {(rows ?? []).map((row) => (
          <li key={row.id} className="ad-box">
            <div className="flex flex-wrap items-center gap-8">
              <b className="text-13 text-ink">{row.title}</b>
              {row.undone_at ? <Badge tone="muted">تُراجع عنها {moment(row.undone_at)}</Badge> : null}
            </div>
            <p className="mt-4 text-12 text-muted">
              {row.actor_name} · {moment(row.created_at)} · {captains(row.count)}
              {row.notified ? ` · أُشعر ${digits(String(row.notified))}` : " · بلا إشعار"}
            </p>
            <div className="mt-8 flex flex-wrap gap-8">
              {row.count > 0 ? (
                <Button size="sm" variant="secondary" aria-expanded={open === row.id} onClick={() => setOpen(open === row.id ? null : row.id)}>
                  لمن؟
                </Button>
              ) : null}
              {row.undone_at ? null : (
                <Button size="sm" variant="secondary" onClick={() => setAsking(row)}>
                  تراجع
                </Button>
              )}
            </div>
            {open === row.id ? <OperationPeople operation={row} /> : null}
          </li>
        ))}
      </ul>
      {asking ? (
        <Modal title="التراجع عن العملية" onClose={() => setAsking(null)}>
          <p className="text-13 text-ink">
            {asking.title} — {captains(asking.count)}. يعود كلٌّ منهم إلى ما كان عليه قبلها.
          </p>
          <div className="mt-16 flex flex-wrap gap-8">
            <Button
              loading={busy}
              onClick={() => {
                setBusy(true);
                setError(null);
                undoCaptainOperation(asking.id)
                  .then((answer) => {
                    const kept = answer.kept.map((row) => `${row.name} (${row.reason})`).join("، ");
                    setDone(`أُعيد ${captains(answer.restored)} إلى ما كانوا عليه${kept ? `. وبقي كما هو: ${kept}` : ""}`);
                    load();
                  })
                  .catch((caught) => setError(said(caught)))
                  .finally(() => {
                    setBusy(false);
                    setAsking(null);
                  });
              }}
            >
              نعم، تراجع
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setAsking(null)}>
              إلغاء
            </Button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}

// ─────────────────────────────────────────────────────── الحملات

const CAMPAIGN_STATUS: Record<CampaignCard["status"], { label: string; tone: "ok" | "muted" | "warn" }> = {
  active: { label: "فعالة", tone: "ok" },
  ended: { label: "انتهت", tone: "muted" },
  stopped: { label: "متوقفة", tone: "warn" },
  off: { label: "لم تُشغَّل", tone: "muted" },
  draft: { label: "مسوّدة", tone: "muted" },
};

const AUDIENCE: { key: ExtendFor; label: string }[] = [
  { key: "beneficiaries", label: "كل من استفاد من الحملة" },
  { key: "joiners", label: "المنضمون الجدد فقط" },
  { key: "both", label: "الاثنان" },
];

type CampaignAction = "extend" | "renew" | "stop";

export function CampaignControl({ country }: { country: CountryCode }) {
  const [cards, setCards] = useState<CampaignCard[] | null>(null);
  const [step, setStep] = useState<{ card: CampaignCard; action: CampaignAction } | null>(null);
  const [until, setUntil] = useState("");
  const [audience, setAudience] = useState<ExtendFor | null>(null);
  const [pending, setPending] = useState<{ plan: CaptainOperationPlan; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  const load = useCallback(() => {
    listCampaignCards(country)
      .then(setCards)
      .catch((caught) => {
        setCards([]);
        setError(said(caught));
      });
  }, [country]);
  useEffect(() => {
    setCards(null);
    load();
  }, [load]);

  const close = () => {
    setStep(null);
    setPending(null);
    setError(null);
  };
  const start = (card: CampaignCard, action: CampaignAction) => {
    setError(null);
    setDone(null);
    setUntil("");
    setAudience(null);
    setPending(null);
    setStep({ card, action });
  };
  const body = () => ({
    country_code: country,
    campaign: step?.card.key ?? "",
    action: step?.action ?? "stop",
    ...(step?.action === "stop" ? {} : { until, audience: audience ?? undefined }),
  });
  const summarise = async () => {
    setBusy(true);
    setError(null);
    try {
      setPending({ plan: await previewCampaignStep(body()), key: crypto.randomUUID() });
    } catch (caught) {
      setError(said(caught));
    } finally {
      setBusy(false);
    }
  };

  const button = (card: CampaignCard, action: CampaignAction, label: string): ReactNode => (
    <Button size="sm" variant={action === "stop" ? "secondary" : undefined} onClick={() => start(card, action)}>
      {label}
    </Button>
  );

  return (
    <>
      <section className="ad-card" data-testid="campaign-control">
        <h2 className="text-15 font-bold text-ink">الحملات: تمديد وتجديد وإيقاف</h2>
        <SuccessNote message={done} />
        {step ? null : <ErrorNote message={error} />}
        {cards === null ? <Spinner /> : null}
        <ul className="mt-10 flex flex-col gap-10">
          {(cards ?? []).map((card) => (
            <li key={card.key} className="ad-box">
              <div className="flex flex-wrap items-center gap-8">
                <b className="text-14 text-ink">{card.name}</b>
                <Badge tone={CAMPAIGN_STATUS[card.status].tone}>{CAMPAIGN_STATUS[card.status].label}</Badge>
              </div>
              <p className="mt-6 text-12.5 text-ink">
                من {card.starts_on ? dayName(`${card.starts_on}T12:00:00Z`) : "—"} إلى {card.ends_on ? dayName(`${card.ends_on}T12:00:00Z`) : "—"} · استفاد منها{" "}
                {captains(card.beneficiaries)}
              </p>
              <p className="mt-4 text-12 text-muted">{card.terms}</p>
              <div className="mt-10 flex flex-wrap gap-8">
                {card.status === "active" ? button(card, "extend", "تمديد") : null}
                {card.status === "active" ? null : button(card, "renew", "تجديد")}
                {card.status === "active" ? button(card, "stop", "إيقاف") : null}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {step && !pending ? (
        <Modal title={`${step.action === "extend" ? "تمديد" : step.action === "renew" ? "تجديد" : "إيقاف"} «${step.card.name}»`} onClose={close}>
          {step.action === "stop" ? (
            <p className="text-13 text-ink">لن يأخذها كابتنٌ جديد، ومن أخذها يبقى له اشتراكه حتى نهايته.</p>
          ) : (
            <div className="flex flex-col gap-12">
              <UntilPicker label="تنتهي في نهاية يوم" value={until} onChange={setUntil} />
              <fieldset>
                <legend className="text-13 font-bold text-ink">لمن؟</legend>
                <div className="mt-8 flex flex-col gap-8">
                  {AUDIENCE.map((option) => (
                    <label key={option.key} className="flex min-h-[44px] items-center gap-8 text-13 text-ink">
                      <input type="radio" name="campaign-audience" checked={audience === option.key} onChange={() => setAudience(option.key)} />
                      {option.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
          <ErrorNote message={error} />
          <div className="mt-16 flex flex-wrap gap-8">
            <Button loading={busy} disabled={step.action !== "stop" && (until === "" || audience === null)} onClick={() => void summarise()}>
              اعرض الملخّص
            </Button>
            <Button variant="secondary" onClick={close}>
              إلغاء
            </Button>
          </div>
        </Modal>
      ) : null}
      {step && pending ? (
        <ConfirmPlan
          plan={pending.plan}
          canRunEmpty
          defaults={{ title: "هديّة من TAXO", body: until ? `صار اشتراكك مجّانيّاً حتى ${dayName(`${until}T12:00:00Z`)}. رحلاتٌ موفّقة.` : "" }}
          onClose={close}
          onRun={async (wanted) => {
            const answer = await runCampaignStep({ ...body(), ...wanted, key: pending.key });
            close();
            setDone(`تمّ: ${answer.title}${answer.count ? ` — ${captains(answer.count)}` : ""}`);
            setRound((value) => value + 1);
            load();
          }}
        />
      ) : null}
      <OperationsLog country={country} refresh={round} />
    </>
  );
}
