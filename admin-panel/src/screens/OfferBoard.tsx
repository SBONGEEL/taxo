/** **«العروض»** — صفحةٌ واحدةٌ تدير كلَّ عرضٍ للركّاب والكباتن (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث، البند C، وقرارُه على اللوحة).
 *
 *  مطابقةٌ للوحة Claude Design المعتمدة (https://claude.ai/artifact/MuAYGGqTL419awbGv1UxYP): الجدولُ بحالاته وإحصائه ومفاتيح تشغيله،
 *  والبحثُ والمرشّحات، ومحرّرُ العرض بنصّه وقيمته وسقفه وحدوده وأيّامه وساعاته، والإحصاءُ الحيّ، وسجلُّ التغيير.
 *
 *  * **«من يتحمّل الخصم؟»** (البند ٤): ثلاثةُ خيارات — والافتراضيُّ «كباتنُ الفترة المجّانيّة»؛ و«TAXO تتحمّل» للمالك وحدَه،
 *    بسقف ميزانيّةٍ إلزاميٍّ **وتأكيدٍ قبل الحفظ** (خطوةٌ في الصفحة لا نافذةُ متصفّح)، والمصروفُ منها حيّاً.
 *  * **الأرقامُ من الخادم** — لا حسابَ هنا.
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import { ApiError } from "@/api/client";
import {
  getBoardOfferLog,
  getCaptainInvites,
  getOffersBoard,
  setWomenServiceState,
  updateBoardOffer,
} from "@/api/endpoints";
import type {
  BoardOffer,
  CaptainInvitesRow,
  OfferBearer,
  OfferLogRow,
  OffersBoard,
  OfferStatus,
  WomenServiceState,
} from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { DateInput, Field, Switch } from "@/components/ui/Field";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { money, moment } from "@/lib/format";
import { useBackLayer } from "@/lib/back-layers";
import { useSession } from "@/lib/session";
import { digits } from "@/lib/utils";

import "@/screens/offer-board.css";

const CURRENCY: Record<string, string> = { JO: "JOD", LY: "LYD", DZ: "DZD" };
const DAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const STATUS_ORDER: OfferStatus[] = ["active", "scheduled", "waiting", "ended", "off"];
const STATUS_LABEL: Record<OfferStatus, string> = {
  active: "فعّال",
  scheduled: "مجدول",
  waiting: "ينتظر",
  ended: "منتهٍ",
  off: "مطفأ",
};
const BEARER: { value: OfferBearer; title: string; hint: string }[] = [
  {
    value: "free_captains",
    title: "كباتنُ الفترة المجّانيّة فقط",
    hint: "الخصمُ يُطبَّق حين يقبل كابتنٌ في فترته المجّانيّة، ويرى الخصمَ وصافيه قبل القبول. ومن يدفع اشتراكَه يستلم الأجرةَ كاملةً ولا خصم.",
  },
  {
    value: "captain",
    title: "الكابتنُ دائماً",
    hint: "أيُّ كابتنٍ يحمله، ويرى الخصمَ وما يستلمه قبل أن يقبل ويقرّر بنفسه.",
  },
  {
    value: "company",
    title: "TAXO تتحمّل",
    hint: "الكابتنُ يستلم الأجرةَ كاملةً وتدفع TAXO الفرق — بسقف ميزانيّةٍ للعرض، ويتوقّف العرضُ وحدَه حين تنفد. للمالك وحدَه.",
  },
];
const WOMEN_LABEL: Record<WomenServiceState, string> = {
  off: "مطفأ",
  soon: "قريباً",
  on: "يعمل",
};

const toLocal = (iso: string | null) => (iso ? iso.slice(0, 16) : "");
const minutes = (value: number | null) =>
  value === null ? "" : `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
const fromHHMM = (text: string) => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

function valueText(offer: BoardOffer, currency: string) {
  if (offer.value_type === "badge") return "شارة · بلا خصم";
  if (offer.value_type === "days") return `${digits(String(Number(offer.value ?? 0)))} يوماً مجّاناً`;
  if (offer.value_type === "percent") {
    const cap = offer.max_discount ? ` · سقفُه ${money(offer.max_discount, currency)}` : "";
    return `${digits(String(Number(offer.value ?? 0)))}%${cap}`;
  }
  return offer.value ? money(offer.value, currency) : "—";
}

function limitsText(offer: BoardOffer) {
  const parts: string[] = [];
  if (offer.per_user_limit) parts.push(`${digits(String(offer.per_user_limit))} لكلِّ مستخدم`);
  if (offer.total_usage_limit) parts.push(`أوّلُ ${digits(String(offer.total_usage_limit))} استعمال`);
  if (offer.starts_at) parts.push(`من ${moment(offer.starts_at)}`);
  if (offer.ends_at) parts.push(`حتى ${moment(offer.ends_at)}`);
  if (offer.minute_from !== null && offer.minute_to !== null) parts.push(`${digits(minutes(offer.minute_from))}–${digits(minutes(offer.minute_to))}`);
  return parts.join(" · ") || "بلا حدّ";
}

function statsText(offer: BoardOffer, currency: string) {
  const s = offer.stats;
  if (offer.key === "women_interest") return `${digits(String(s.interests))} مسجَّلة`;
  if (offer.audience === "captains") return s.grants ? `${digits(String(s.grants))} منحة · ${digits(String(s.days))} يوماً` : "—";
  if (!s.uses) return "—";
  return `${digits(String(s.uses))} استعمالاً · ${money(s.captain_carried, currency)}`;
}

export function OfferBoardScreen() {
  const { country } = useCountry();
  const { user } = useSession();
  const owner = Boolean(user?.roles?.includes("owner"));
  const [board, setBoard] = useState<OffersBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<OfferStatus | "all">("all");
  const [audience, setAudience] = useState<"all" | "riders" | "captains">("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [invites, setInvites] = useState<CaptainInvitesRow[] | null>(null);
  // **الرجوعُ يغلق المحرّرَ لا الصفحة** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/د)
  useBackLayer(Boolean(editing), () => setEditing(null));

  const load = useCallback(() => {
    if (!country) return;
    setError(null);
    getOffersBoard(country)
      .then(setBoard)
      .catch((e) => setError(e instanceof ApiError ? e.message : "تعذّر تحميل العروض"));
    getCaptainInvites(country)
      .then(setInvites)
      .catch(() => setInvites([]));
  }, [country]);

  useEffect(load, [load]);

  const currency = CURRENCY[country ?? "JO"] ?? "JOD";
  const offers = board?.offers ?? [];
  const counts = useMemo(() => {
    const out: Record<string, number> = { all: offers.length };
    for (const key of STATUS_ORDER) out[key] = offers.filter((o) => o.status === key).length;
    return out;
  }, [offers]);
  const shown = offers.filter(
    (o) =>
      (status === "all" || o.status === status) &&
      (audience === "all" || o.audience === audience) &&
      (!query.trim() || `${o.title} ${o.code ?? ""}`.includes(query.trim())),
  );
  const carried = offers.reduce((sum, o) => sum + Number(o.stats.captain_carried), 0).toFixed(3);
  const days = offers.reduce((sum, o) => sum + o.stats.days, 0);
  const current = offers.find((o) => o.id === editing) ?? null;

  const toggle = async (offer: BoardOffer, next: boolean) => {
    try {
      const saved = await updateBoardOffer(offer.id, { is_enabled: next });
      setBoard((b) => (b ? { ...b, offers: b.offers.map((o) => (o.id === saved.id ? saved : o)) } : b));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تعذّر الحفظ");
    }
  };

  const setWomen = async (state: WomenServiceState) => {
    if (!country) return;
    try {
      await setWomenServiceState(country, state);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تعذّر الحفظ");
    }
  };

  const section = (who: "riders" | "captains", label: string) => {
    const rows = shown.filter((o) => o.audience === who);
    if (!rows.length) return null;
    return (
      <>
        <div className="ob-group">
          {label} · {digits(String(rows.length))}
        </div>
        {rows.map((o) => (
          <div key={o.id} className="ob-row" role="row">
            <button type="button" className="ob-name" onClick={() => setEditing(o.id)}>
              {o.title}
              {o.code ? <span className="ob-code">{o.code}</span> : null}
            </button>
            <span className="ob-dim">{o.audience === "riders" ? "الركّاب" : "الكباتن"}</span>
            <span>{valueText(o, currency)}</span>
            <span className="ob-dim">{limitsText(o)}</span>
            <span>
              <span className={`ob-pill ob-${o.status}`}>{o.status_label}</span>
            </span>
            <span className="ob-dim">{statsText(o, currency)}</span>
            <span>
              <Switch checked={o.is_enabled} onChange={(next) => void toggle(o, next)} label={`تشغيل ${o.title}`} />
            </span>
          </div>
        ))}
      </>
    );
  };

  return (
    <Shell
      title="العروض"
      subtitle="خصمُ الراكب يحمله الكابتنُ في فترته المجّانيّة ويراه قبل القبول — ولكلِّ خصمٍ سقف. وكلُّ تشغيلٍ وتعديلٍ يُسجَّل: من، ومتى، وماذا."
    >
      <ErrorNote message={error} />
      {!country ? (
        <p className="ad-box-hint">اختر دولةً من الرأس.</p>
      ) : !board ? (
        <Spinner />
      ) : current ? (
        <OfferEditor
          offer={current}
          currency={currency}
          owner={owner}
          onBack={() => setEditing(null)}
          onSaved={(saved) => setBoard((b) => (b ? { ...b, offers: b.offers.map((o) => (o.id === saved.id ? saved : o)) } : b))}
        />
      ) : (
        <div className="ob">
          <div className="ob-cards">
            <div className="ob-card">
              <div className="ob-k">عروضٌ فعّالة الآن</div>
              <div className="ob-v">
                {digits(String(counts.active))} <small>من {digits(String(offers.length))}</small>
              </div>
            </div>
            <div className="ob-card">
              <div className="ob-k">مجدولةٌ أو تنتظر</div>
              <div className="ob-v">{digits(String(counts.scheduled + counts.waiting))}</div>
            </div>
            <div className="ob-card">
              <div className="ob-k">ما حمله الكباتن</div>
              <div className="ob-v">{money(carried, currency)}</div>
            </div>
            <div className="ob-card">
              <div className="ob-k">أيّامُ اشتراكٍ مُنحت</div>
              <div className="ob-v">
                {digits(String(days))} <small>تُستحقّ بعد {digits("31/1/2027")}</small>
              </div>
            </div>
          </div>

          <div className="ob-women" role="group" aria-label="خدمةُ الكابتنة">
            <span className="ob-k">خدمةُ الكابتنة</span>
            {(["off", "soon", "on"] as WomenServiceState[]).map((state) => (
              <button
                key={state}
                type="button"
                className={`ob-chip${board.women_state === state ? " is-on" : ""}`}
                aria-pressed={board.women_state === state}
                onClick={() => void setWomen(state)}
              >
                {WOMEN_LABEL[state]}
              </button>
            ))}
            <span className="ob-dim">«سجّلي اهتمامكِ» يعمل والخدمةُ «قريباً»، وعروضُ الكابتنات حين «تعمل».</span>
          </div>

          <div className="ob-filters">
            <Field
              label="بحث"
              placeholder="ابحث باسم العرض أو الرمز"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="ob-search"
            />
            {(["all", ...STATUS_ORDER] as const).map((key) => (
              <button
                key={key}
                type="button"
                className={`ob-chip${status === key ? " is-on" : ""}`}
                aria-pressed={status === key}
                onClick={() => setStatus(key)}
              >
                {key === "all" ? "الكلّ" : STATUS_LABEL[key]} {digits(String(counts[key] ?? 0))}
              </button>
            ))}
            <span className="ob-sep" />
            {(
              [
                ["all", "الكلّ"],
                ["riders", "الركّاب"],
                ["captains", "الكباتن"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`ob-chip${audience === key ? " is-on" : ""}`}
                aria-pressed={audience === key}
                onClick={() => setAudience(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="ob-table" role="table" aria-label="العروض">
            <div className="ob-row ob-head" role="row">
              <span>العرض</span>
              <span>الجمهور</span>
              <span>القيمةُ والسقف</span>
              <span>المدّةُ والحدود</span>
              <span>الحال</span>
              <span>الإحصاء</span>
              <span>تشغيل</span>
            </div>
            {section("riders", "الركّاب")}
            {section("captains", "الكباتن")}
          </div>
          <p className="ob-dim">انقر اسمَ أيِّ عرضٍ لتحريره. والعرضُ المشتعلُ يتبع تواريخَه وشروطَه: «مجدول» لم يبدأ، و«ينتظر» خدمةَ الكابتنة.</p>

          <section className="ob-invites">
            <h2>مدعوّو الكباتن</h2>
            {!invites ? (
              <Spinner />
            ) : invites.length === 0 ? (
              <p className="ob-dim">لا دعواتٍ بعد.</p>
            ) : (
              <div className="ob-table" role="table" aria-label="مدعوّو الكباتن">
                <div className="ob-row ob-inv ob-head" role="row">
                  <span>الكابتن</span>
                  <span>دعا</span>
                  <span>بلغ الشرط</span>
                  <span>أيّامٌ مستحقّة</span>
                </div>
                {invites.map((row) => (
                  <div key={row.driver_id} className="ob-row ob-inv" role="row">
                    <span>{row.name}</span>
                    <span>{digits(String(row.invited))}</span>
                    <span>{digits(String(row.qualified))}</span>
                    <span>{digits(String(row.days))}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </Shell>
  );
}

function OfferEditor({
  offer,
  currency,
  owner,
  onBack,
  onSaved,
}: {
  offer: BoardOffer;
  currency: string;
  owner: boolean;
  onBack: () => void;
  onSaved: (offer: BoardOffer) => void;
}) {
  const [form, setForm] = useState(() => ({
    title: offer.title,
    subtitle: offer.subtitle ?? "",
    rules: offer.rules ?? "",
    value: offer.value ?? "",
    max_discount: offer.max_discount ?? "",
    per_user_limit: offer.per_user_limit ? String(offer.per_user_limit) : "",
    total_usage_limit: offer.total_usage_limit ? String(offer.total_usage_limit) : "",
    starts_at: toLocal(offer.starts_at),
    ends_at: toLocal(offer.ends_at),
    from: minutes(offer.minute_from),
    to: minutes(offer.minute_to),
    days_mask: offer.days_mask ?? 127,
    city: offer.city ?? "",
    bearer_mode: offer.bearer_mode,
    company_budget: offer.company_budget ?? "",
  }));
  const [log, setLog] = useState<OfferLogRow[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useBackLayer(confirming, () => setConfirming(false));

  useEffect(() => {
    getBoardOfferLog(offer.id)
      .then(setLog)
      .catch(() => setLog([]));
  }, [offer.id, offer.updated_at]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const toCompany = form.bearer_mode === "company" && offer.bearer_mode !== "company";

  const save = async (confirmed = false) => {
    if (toCompany && !confirmed) {
      setConfirming(true);
      return;
    }
    setSaving(true);
    setError(null);
    const clear: string[] = [];
    const body: Record<string, unknown> = {
      title: form.title,
      subtitle: form.subtitle || undefined,
      rules: form.rules || undefined,
      bearer_mode: offer.is_discount ? form.bearer_mode : undefined,
      days_mask: form.days_mask === 127 ? undefined : form.days_mask,
      confirm_company: confirmed,
    };
    const optional: [string, string, (v: string) => unknown][] = [
      ["value", form.value, (v) => v],
      ["max_discount", form.max_discount, (v) => v],
      ["per_user_limit", form.per_user_limit, Number],
      ["total_usage_limit", form.total_usage_limit, Number],
      ["starts_at", form.starts_at, (v) => new Date(v).toISOString()],
      ["ends_at", form.ends_at, (v) => new Date(v).toISOString()],
      ["city", form.city, (v) => v],
      ["company_budget", form.company_budget, (v) => v],
    ];
    for (const [key, raw, cast] of optional) {
      if (raw.trim()) body[key] = cast(raw.trim());
      else if (key !== "value") clear.push(key);
    }
    if (form.days_mask === 127) clear.push("days_mask");
    const from = fromHHMM(form.from);
    const to = fromHHMM(form.to);
    if (from !== null && to !== null) {
      body.minute_from = from;
      body.minute_to = to;
    } else clear.push("minute_from", "minute_to");
    body.clear = clear;
    try {
      onSaved(await updateBoardOffer(offer.id, body));
      setConfirming(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "تعذّر الحفظ");
    } finally {
      setSaving(false);
    }
  };

  const s = offer.stats;
  return (
    <div className="ob-editor">
      <div className="ob-ed-head">
        <button type="button" className="ob-back" onClick={onBack}>
          العروض ‹
        </button>
        <h2>{offer.title}</h2>
        <span className={`ob-pill ob-${offer.status}`}>{offer.status_label}</span>
        <Button variant="secondary" size="md" onClick={() => void updateBoardOffer(offer.id, { is_enabled: !offer.is_enabled }).then(onSaved)}>
          {offer.is_enabled ? "إطفاء" : "تشغيل"}
        </Button>
        <Button size="md" loading={saving} onClick={() => void save()}>
          حفظُ التعديل
        </Button>
      </div>
      <ErrorNote message={error} />
      {confirming ? (
        <div className="ob-confirm" role="alertdialog" aria-label="تأكيدُ «TAXO تتحمّل»">
          <p>
            <b>TAXO ستدفع الفرق</b> في هذا العرض حتى سقف{" "}
            <b>{form.company_budget ? money(form.company_budget, currency) : "—"}</b>، ثمّ يتوقّف العرضُ وحدَه. أتؤكّد؟
          </p>
          <Button size="md" loading={saving} onClick={() => void save(true)}>
            نعم، احفظ
          </Button>
          <Button size="md" variant="ghost" onClick={() => setConfirming(false)}>
            تراجع
          </Button>
        </div>
      ) : null}
      <div className="ob-ed-cols">
        <div className="ob-ed-main">
          <section className="ob-sec">
            <h3>النصُّ كما يراه الناس</h3>
            <div className="ob-grid2">
              <Field label="العنوان" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={120} />
              <Field label="سطرٌ قصير" value={form.subtitle} onChange={(e) => set("subtitle", e.target.value)} maxLength={160} />
            </div>
            <label className="label" htmlFor="ob-rules">
              القواعدُ بلغةٍ واضحة
            </label>
            <textarea id="ob-rules" className="ob-text" rows={3} value={form.rules} onChange={(e) => set("rules", e.target.value)} />
          </section>

          {offer.value_type !== "badge" ? (
            <section className="ob-sec">
              <h3>القيمة والسقف</h3>
              <div className="ob-grid3">
                <Field
                  label={offer.value_type === "percent" ? "النسبة %" : offer.value_type === "days" ? "الأيّام" : "المبلغ"}
                  inputMode="decimal"
                  value={form.value}
                  onChange={(e) => set("value", e.target.value)}
                />
                {offer.value_type === "percent" ? (
                  <Field label="السقف لكلِّ مشوار" inputMode="decimal" value={form.max_discount} onChange={(e) => set("max_discount", e.target.value)} />
                ) : null}
              </div>
            </section>
          ) : null}

          {offer.is_discount ? (
            <section className="ob-sec">
              <h3>من يتحمّل الخصم؟</h3>
              <div className="ob-bearer" role="radiogroup" aria-label="من يتحمّل الخصم">
                {BEARER.map((b) => {
                  const locked = b.value === "company" && !owner && offer.bearer_mode !== "company";
                  return (
                    <label key={b.value} className={`ob-opt${form.bearer_mode === b.value ? " is-on" : ""}${locked ? " is-locked" : ""}`}>
                      <input
                        type="radio"
                        name="bearer"
                        value={b.value}
                        checked={form.bearer_mode === b.value}
                        disabled={locked}
                        onChange={() => set("bearer_mode", b.value)}
                      />
                      <span>
                        <b>
                          {b.title}
                          {b.value === "free_captains" ? " (الافتراضيّ)" : ""}
                        </b>
                        <small>{b.hint}</small>
                      </span>
                    </label>
                  );
                })}
              </div>
              {form.bearer_mode === "company" ? (
                <div className="ob-grid3">
                  <Field
                    label="سقفُ ميزانيّة العرض (إلزاميّ)"
                    inputMode="decimal"
                    value={form.company_budget}
                    disabled={!owner}
                    onChange={(e) => set("company_budget", e.target.value)}
                  />
                  <div className="ob-stat">
                    <div className="ob-k">المصروفُ منها</div>
                    <div className="ob-v">{money(s.company_budget_used, currency)}</div>
                  </div>
                </div>
              ) : null}
              <p className="ob-note">الراكبُ يرى الخصمَ مؤكَّداً بعد قبول كابتنٍ مشارك فقط — وقبله: «الخصم يُطبَّق عند قبول كابتنٍ مشارك».</p>
            </section>
          ) : null}

          <section className="ob-sec">
            <h3>الحدودُ والمدّة</h3>
            <div className="ob-grid3">
              <Field label="لكلِّ مستخدم" inputMode="numeric" value={form.per_user_limit} onChange={(e) => set("per_user_limit", e.target.value)} />
              <Field label="مجموعُ الاستعمالات" inputMode="numeric" value={form.total_usage_limit} onChange={(e) => set("total_usage_limit", e.target.value)} />
              <Field label="المدينة (فارغ = كلُّ المدن)" value={form.city} onChange={(e) => set("city", e.target.value)} />
              <DateInput label="يبدأ" kind="datetime-local" value={form.starts_at} onChange={(v) => set("starts_at", v)} />
              <DateInput label="ينتهي" kind="datetime-local" value={form.ends_at} onChange={(v) => set("ends_at", v)} />
              <div className="ob-grid2">
                <Field label="من (00:00)" dir="ltr" value={form.from} onChange={(e) => set("from", e.target.value)} />
                <Field label="إلى" dir="ltr" value={form.to} onChange={(e) => set("to", e.target.value)} />
              </div>
            </div>
            <div className="ob-days" role="group" aria-label="الأيّام">
              {DAYS.map((day, bit) => {
                const on = Boolean((form.days_mask >> bit) & 1);
                return (
                  <button
                    key={day}
                    type="button"
                    className={`ob-chip${on ? " is-on" : ""}`}
                    aria-pressed={on}
                    onClick={() => set("days_mask", form.days_mask ^ (1 << bit))}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            <p className="ob-note">الأوقاتُ بتوقيت الدولة.</p>
          </section>
        </div>

        <div className="ob-ed-side">
          <section className="ob-sec">
            <h3>الإحصاءُ الحيّ</h3>
            <div className="ob-grid2">
              {offer.audience === "riders" ? (
                <>
                  <div className="ob-stat">
                    <div className="ob-k">استعمالات</div>
                    <div className="ob-v">{digits(String(s.uses))}</div>
                  </div>
                  <div className="ob-stat">
                    <div className="ob-k">ركّابٌ استفادوا</div>
                    <div className="ob-v">{digits(String(s.riders))}</div>
                  </div>
                  <div className="ob-stat">
                    <div className="ob-k">حمله الكباتن</div>
                    <div className="ob-v">{money(s.captain_carried, currency)}</div>
                  </div>
                  <div className="ob-stat">
                    <div className="ob-k">دفعته TAXO</div>
                    <div className="ob-v">{money(s.company_carried, currency)}</div>
                  </div>
                </>
              ) : (
                <>
                  <div className="ob-stat">
                    <div className="ob-k">منحٌ</div>
                    <div className="ob-v">{digits(String(s.grants))}</div>
                  </div>
                  <div className="ob-stat">
                    <div className="ob-k">أيّامٌ مستحقّة</div>
                    <div className="ob-v">{digits(String(s.days))}</div>
                  </div>
                </>
              )}
            </div>
          </section>
          <section className="ob-sec">
            <h3>سجلُّ التغيير</h3>
            {!log ? (
              <Spinner />
            ) : log.length === 0 ? (
              <p className="ob-dim">لا تغييرَ بعد — أُنشئ مطفأً مع الرفع.</p>
            ) : (
              <ul className="ob-log">
                {log.map((row, index) => (
                  <li key={index}>
                    <b>
                      {Object.entries(row.changes)
                        .map(([field, change]) => `${field}: ${String(change.old ?? "—")} ⇐ ${String(change.new ?? "—")}`)
                        .join(" · ")}
                    </b>
                    <small>
                      {row.actor ?? "النظام"} · {moment(row.at)}
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
