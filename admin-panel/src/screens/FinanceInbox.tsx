/** **«المالية» — ما ينتظر يداً، وملخّصُ المال لكلِّ بلد** (إضافةُ المالك ٢٠٢٦-١٢-١٨، البند ٣؛ وأمرُه الثاني في اليوم نفسِه؛ اللوحة
 * https://claude.ai/artifact/DRQypoMoxirJ5pSULPsfBx «المالية وإعداداتُ إشعاراتي»).
 *
 * **زرُّ «المالية» في رئيسيّة تطبيق المشرف يفتحها**:
 * 1. **ينتظر الآن** — دفعاتُ كليك، والتحويلاتُ اليدويّة، وطلباتُ السحب والشحن، ومطالباتُ كليك القديمة، **الأقدمُ أوّلاً**، وكلُّ صفٍّ يفتح
 *    طلبَه في صفحته. **وإن لم ينتظر شيءٌ فسطرٌ صغيرٌ في هذا القسم وحدَه.**
 * 2. **الصفحةُ لا تكون فارغةً أبداً** (الأمرُ الثاني): المعتمدُ اليومَ وفي آخر ٧ أيّامٍ لكلِّ بلدٍ بعملته، وآخرُ الدفعات المعتمدة
 *    والمرفوضة، وآخرُ طلبات السحب بحالتها، وآخرُ الاشتراكات، وزرٌّ لكلِّ قائمةٍ كاملة.
 *
 * **وكلُّ سطرٍ بتفاصيله من الخارج** (أمرُ المالك ١٩/١٢): الاسمُ كاملاً والهاتفُ كاملاً، راكبٌ أم كابتن، والبلد، والنوعُ والخطّة، وطريقةُ
 * الدفع، والمبلغ، والتاريخ، والحالة، والخصمُ باسمه وقيمته — **والصفحةُ كلُّها لمن له صلاحيّةٌ ماليّة** (الخادمُ يردّ غيرَه ٤٠٣)، **والإشعاراتُ
 * باقيةٌ بالاسم المختصر**.
 *
 * **ومالُ حسابات التجربة لا يظهر** (الأمرُ نفسُه): لا في القوائم ولا المجاميع — **إلا بمفتاح «إظهار التجربة» للمالك ونظيره الكامل وحدَهما**،
 * موسوماً «تجربة»؛ والخادمُ يتجاهل طلبَ غيرهما.
 *
 * **عرضٌ لا قرار**: الاعتمادُ والرفضُ في صفحة كلِّ طلبٍ كما كانا. **و«إشعاراتي الماليّة» خرجت من هنا** (الأمرُ الثاني، البند ٢) إلى صفحة
 * «الإشعارات» ← «إعدادات إشعاراتي».
 */

import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { getFinancePageSummary, getFinanceQueue } from "@/api/endpoints";
import type { FinancePageSummary, FinancePerson, FinanceWaiting } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Checkbox } from "@/components/ui/Field";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { day, money } from "@/lib/format";
import { PAYMENT_METHOD_LABEL, WITHDRAWAL_METHOD_LABEL } from "@/lib/labels";
import { useActsAsOwner } from "@/lib/permissions";
import { digits } from "@/lib/utils";

const MARKET_NAME: Record<string, string> = { DZ: "الجزائر", JO: "الأردن", LY: "ليبيا" };

const WITHDRAWAL_STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "ينتظر", tone: "wait" },
  approved: { label: "معتمد", tone: "ok" },
  paid: { label: "صُرف", tone: "ok" },
  rejected: { label: "مرفوض", tone: "bad" },
};

const SUBSCRIPTION_STATUS: Record<string, { label: string; tone: string }> = {
  active: { label: "ساري", tone: "ok" },
  expired: { label: "انتهى", tone: "muted" },
  cancelled: { label: "أُلغي", tone: "bad" },
};

const REQUEST_STATUS: Record<string, { label: string; tone: string }> = {
  approved: { label: "معتمدة", tone: "ok" },
  rejected: { label: "مرفوضة", tone: "bad" },
  refunded: { label: "مُستردّة", tone: "muted" },
};

/** **كلُّ صفٍّ يفتح طلبَه** — بالمعرّف، في الصفحة التي يُحسم فيها */
export function waitingPath(row: Pick<FinanceWaiting, "type" | "id">): string {
  const id = encodeURIComponent(row.id);
  switch (row.type) {
    case "cliq":
      return `/cliq?open=${id}`;
    case "transfer":
      return `/transfers?open=${id}`;
    case "payment_request":
      return `/payment-system?open=${id}`;
    case "withdrawal":
      return `/finance?open=${id}`;
    case "topup_request":
      return `/finance?tab=topups&open=${id}`;
    case "claim":
      return "/finance?tab=claims";
    default:
      return "/finance";
  }
}

function age(iso: string): { text: string; old: boolean } {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return { text: `منذ ${digits(String(minutes))} د`, old: false };
  const hours = Math.round(minutes / 60);
  if (hours < 48) return { text: `منذ ${digits(String(hours))} س`, old: hours >= 6 };
  return { text: `منذ ${digits(String(Math.round(hours / 24)))} يوم`, old: true };
}

function market(code: string): string {
  return MARKET_NAME[code] ?? code;
}

function methodName(method: string): string {
  return (PAYMENT_METHOD_LABEL as Record<string, string>)[method] ?? method;
}

function withdrawalMethod(method: string): string {
  return (WITHDRAWAL_METHOD_LABEL as Record<string, string>)[method] ?? method;
}

function roleName(role: string | undefined): string {
  return role === "captain" ? "كابتن" : "راكب";
}

/** **من هو** — الاسمُ كاملاً والهاتفُ كاملاً، ثمّ وسومٌ قصيرة: راكبٌ أم كابتن، والبلد، و«تجربة» إن كان */
function Who({ person, country, fallback }: { person?: FinancePerson | null; country: string; fallback: string }) {
  return (
    <>
      <span className="ad-fin-row-who">
        <span className="ad-fin-row-title">{person?.full_name || fallback || "—"}</span>
        {person?.phone ? <span className="ad-fin-phone">{person.phone}</span> : null}
      </span>
      <span className="ad-fin-row-tags">
        <span className="ad-fin-tag">{roleName(person?.role)}</span>
        <span className="ad-fin-tag">{market(country)}</span>
        {person?.test ? <span className="ad-fin-tag test">تجربة</span> : null}
      </span>
    </>
  );
}

/** **صفٌّ بتفاصيله** — من هو، ثمّ ما هو (النوعُ والخطّةُ والطريقةُ والتاريخ)، والخصمُ إن كان؛ والمبلغُ وحالتُه جانباً */
function Line({
  who,
  what,
  off,
  note,
  amount,
  chip,
  tone,
}: {
  who: ReactNode;
  what: string;
  off?: string | null;
  note?: string | null;
  amount: string;
  chip: string;
  tone: string;
}) {
  return (
    <li className="ad-fin-line rich">
      <span className="ad-fin-row-main">
        {who}
        <span className="ad-fin-row-sub">{what}</span>
        {off ? <span className="ad-fin-row-off">{off}</span> : null}
        {note ? <span className="ad-fin-row-sub">{note}</span> : null}
      </span>
      <span className="ad-fin-row-side">
        <b>{amount}</b>
        <span className={`ad-fin-chip ${tone}`}>{chip}</span>
      </span>
    </li>
  );
}

function discountText(name: string | null | undefined, amount: string | null | undefined, currency: string): string | null {
  if (!name || !amount || Number(amount) <= 0) return null;
  return `خصم: ${name} · ${money(amount, currency)}`;
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="ad-fin-sec" aria-labelledby={id}>
      <h2 id={id} className="ad-home-sec">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function FinanceInboxScreen() {
  const navigate = useNavigate();
  const owner = useActsAsOwner();
  const [showTest, setShowTest] = useState(false);
  const [rows, setRows] = useState<FinanceWaiting[] | null>(null);
  const [summary, setSummary] = useState<FinancePageSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = { include_test: owner && showTest ? true : undefined };
    getFinanceQueue(params)
      .then(setRows)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة الطلبات الماليّة"));
    getFinancePageSummary(params)
      .then(setSummary)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة ملخّص المال"));
  }, [owner, showTest]);

  const requests = (list: FinancePageSummary["approved"]) =>
    list.map((row) => {
      const state = REQUEST_STATUS[row.status ?? "approved"] ?? { label: row.status ?? "", tone: "muted" };
      return (
        <Line
          key={row.id}
          who={<Who person={row.person} country={row.country_code} fallback={row.name} />}
          what={[row.purpose, row.plan, row.method, digits(day(row.at))].filter(Boolean).join(" · ")}
          off={discountText(row.discount_name, row.discount_amount, row.currency)}
          note={row.reason ? `السبب: ${row.reason}` : null}
          amount={money(row.amount, row.currency)}
          chip={state.label}
          tone={state.tone}
        />
      );
    });

  return (
    <Shell title="المالية" subtitle="ما ينتظر يداً — الأقدمُ أوّلاً — وملخّصُ المال لكلِّ بلد">
      <ErrorNote message={error} />

      {/* **مفتاحُ المالك وحدَه** — والخادمُ يتجاهل طلبَ غيره */}
      {owner ? (
        <div className="ad-fin-tools">
          <Checkbox checked={showTest} onChange={setShowTest}>
            إظهار التجربة
          </Checkbox>
        </div>
      ) : null}

      <Section id="fin-waiting" title="ينتظر الآن">
        {rows === null ? (
          error ? null : (
            <div className="ad-sec-loading">
              <Spinner />
            </div>
          )
        ) : rows.length === 0 ? (
          <p className="ad-fin-empty" data-testid="finance-none-waiting">
            لا طلبَ ماليَّ ينتظر الآن.
          </p>
        ) : (
          <>
            <p className="text-12 text-muted">{digits(String(rows.length))} طلباً تنتظر</p>
            <ul className="ad-fin-queue" data-testid="finance-queue">
              {rows.map((row) => {
                const since = age(row.at);
                const method = row.type === "withdrawal" && row.method ? withdrawalMethod(row.method) : null;
                return (
                  <li key={`${row.type}:${row.id}`}>
                    <button type="button" className="ad-fin-row" onClick={() => navigate(waitingPath(row))}>
                      <span className="ad-fin-row-main">
                        <Who person={row.person} country={row.country_code} fallback={row.name} />
                        <span className="ad-fin-row-sub">
                          {[row.label, row.plan, method, digits(day(row.at))].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="ad-fin-row-side">
                        <b>{money(row.amount, row.currency)}</b>
                        <span className={since.old ? "ad-fin-age old" : "ad-fin-age"}>{since.text}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Section>

      {summary ? (
        <div data-testid="finance-summary">
          <Section id="fin-sums" title="المعتمد — اليوم وآخر 7 أيّام">
            <div className="ad-fin-sums">
              {summary.countries.flatMap((c) =>
                [
                  { key: "today", when: "اليوم", tally: c.today },
                  { key: "week", when: "7 أيّام", tally: c.week },
                ].map((cell) => (
                  <div key={`${c.country_code}:${cell.key}`} className="ad-fin-sum">
                    <span className="ad-fin-row-sub">
                      {market(c.country_code)} · {cell.when}
                    </span>
                    <b>{money(cell.tally.total, c.currency)}</b>
                    <span className="ad-fin-row-sub">{digits(String(cell.tally.count))} دفعة</span>
                  </div>
                )),
              )}
            </div>
          </Section>

          <Section id="fin-approved" title="آخر الدفعات المعتمدة">
            {summary.approved.length === 0 ? (
              <p className="ad-fin-empty">لا دفعةَ معتمدةً بعد.</p>
            ) : (
              <ul className="ad-fin-list">{requests(summary.approved)}</ul>
            )}
          </Section>

          <Section id="fin-rejected" title="آخر الدفعات المرفوضة">
            {(summary.rejected ?? []).length === 0 ? (
              <p className="ad-fin-empty">لا دفعةَ مرفوضة.</p>
            ) : (
              <ul className="ad-fin-list">{requests(summary.rejected)}</ul>
            )}
          </Section>

          <Section id="fin-withdrawals" title="آخر طلبات السحب">
            {summary.withdrawals.length === 0 ? (
              <p className="ad-fin-empty">لا طلبَ سحبٍ بعد.</p>
            ) : (
              <ul className="ad-fin-list">
                {summary.withdrawals.map((row) => {
                  const state = WITHDRAWAL_STATUS[row.status] ?? { label: row.status, tone: "muted" };
                  return (
                    <Line
                      key={row.id}
                      who={<Who person={row.person} country={row.country_code} fallback={row.name} />}
                      what={["طلب سحب", row.method ? withdrawalMethod(row.method) : null, digits(day(row.at))]
                        .filter(Boolean)
                        .join(" · ")}
                      amount={money(row.amount, row.currency)}
                      chip={state.label}
                      tone={state.tone}
                    />
                  );
                })}
              </ul>
            )}
          </Section>

          <Section id="fin-subscriptions" title="آخر الاشتراكات">
            {summary.subscriptions.length === 0 ? (
              <p className="ad-fin-empty">لا اشتراكَ بعد.</p>
            ) : (
              <ul className="ad-fin-list">
                {summary.subscriptions.map((row) => {
                  const state = SUBSCRIPTION_STATUS[row.status] ?? { label: row.status, tone: "muted" };
                  return (
                    <Line
                      key={row.id}
                      who={<Who person={row.person} country={row.country_code} fallback={row.name} />}
                      what={[`اشتراك ${row.plan}`, methodName(row.method), digits(day(row.at))].join(" · ")}
                      off={discountText(row.discount_name, row.discount_amount, row.currency)}
                      amount={money(row.amount, row.currency)}
                      chip={state.label}
                      tone={state.tone}
                    />
                  );
                })}
              </ul>
            )}
          </Section>
        </div>
      ) : null}

      <Section id="fin-lists" title="القوائم الكاملة">
        <div className="ad-fin-links three">
          <Link className="ad-fin-link" to="/payment-system?status=pending">
            المعلّق
          </Link>
          <Link className="ad-fin-link" to="/payment-system?status=approved">
            المعتمد
          </Link>
          <Link className="ad-fin-link" to="/payment-system?status=rejected">
            المرفوض
          </Link>
        </div>
        <div className="ad-fin-links">
          <Link className="ad-fin-link" to="/finance">
            كلُّ طلبات السحب
          </Link>
          <Link className="ad-fin-link" to="/subscriptions">
            كلُّ الاشتراكات
          </Link>
        </div>
      </Section>
    </Shell>
  );
}
