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
import { driverDocumentBlob, getFinancePageSummary, getFinanceQueue, userPhotoBlob } from "@/api/endpoints";
import type { FinancePageSummary, FinancePerson, FinanceWaiting } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Checkbox } from "@/components/ui/Field";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { day, money } from "@/lib/format";
import { PAYMENT_METHOD_LABEL, WITHDRAWAL_METHOD_LABEL } from "@/lib/labels";
import { useCountry } from "@/lib/country";
import { useActsAsOwner } from "@/lib/permissions";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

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

/** **الحروفُ الأولى** — أوّلُ حرفٍ من أوّل كلمتين، كبطاقات الكباتن حين لا صورة */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word.slice(0, 1)).join("") || "؟";
}

/** **صورةُ صاحب المعاملة** (ملاحظةُ المالك ١٩/١٢ على اللوحة) — تُجلب حين تظهر البطاقةُ لا قبلها، بالمفتاح ومن بابها المسجَّل:
 *  صورةُ الكابتن وثيقتُه (`purpose=thumb`)، وصورةُ الراكب صورةُ ملفّه؛ **وبلا صورةٍ الحروفُ الأولى**. */
function PersonPhoto({ person, name }: { person?: FinancePerson | null; name: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [node, setNode] = useState<HTMLSpanElement | null>(null);
  const driverId = person?.driver_id ?? null;
  const documentId = person?.photo_document_id ?? null;
  const userId = person?.has_photo ? (person.user_id ?? null) : null;
  useEffect(() => {
    if (node === null || (!(driverId && documentId) && !userId)) return;
    let alive = true;
    let made: string | null = null;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      const load: Promise<string | null> =
        driverId && documentId
          ? driverDocumentBlob(driverId, documentId).then((blob) => {
              if (blob.type.startsWith("image/")) return blob.url;
              URL.revokeObjectURL(blob.url);
              return null;
            })
          : userPhotoBlob(userId as string);
      load
        .then((next) => {
          if (next === null) return;
          if (!alive) {
            URL.revokeObjectURL(next);
            return;
          }
          made = next;
          setUrl(next);
        })
        .catch(() => undefined);
    });
    observer.observe(node);
    return () => {
      alive = false;
      observer.disconnect();
      if (made) URL.revokeObjectURL(made);
    };
  }, [node, driverId, documentId, userId]);
  return (
    <span ref={setNode} className="ad-tx-photo" aria-hidden="true">
      {url ? <img src={url} alt="" /> : initials(name)}
    </span>
  );
}

/** **نوعُ المعاملة في البطاقة** — اتحادُ عرضٍ لا مرآةَ عقد (`UI_UNIONS` في `scripts/check-enums.mjs`) */
type FinCardKind = "sub" | "topup" | "withdraw";
type Kind = FinCardKind;

const KIND_ICON: Record<Kind, string> = { sub: "workspace_premium", topup: "add_card", withdraw: "download" };

function kindOf(text: string | null | undefined, withdrawal = false): Kind {
  if (withdrawal) return "withdraw";
  return /اشتراك|باقة/.test(text ?? "") ? "sub" : "topup";
}

/** **أيقونةُ الطريقة** — من مفتاحها أو اسمها المعروض */
function methodIcon(text: string | null | undefined): string {
  const value = text ?? "";
  if (/cliq|كليك/i.test(value)) return "bolt";
  if (/cash|كاش|نقد/i.test(value)) return "payments";
  if (/card|بطاقة/i.test(value)) return "credit_card";
  if (/wallet|محفظة/i.test(value)) return "account_balance_wallet";
  if (/promo|coupon|كوبون|subscription_credit/i.test(value)) return "confirmation_number";
  if (/bank|transfer|تحويل|baridi|بريدي|ccp/i.test(value)) return "account_balance";
  return "receipt_long";
}

/** **كلُّ معاملةٍ بطاقة** (ملاحظةُ المالك ١٩/١٢، اللوحة https://claude.ai/artifact/DRQypoMoxirJ5pSULPsfBx «FinCard»):
 *  **من** (الصورةُ، الاسمُ كاملاً، الهاتفُ كاملاً، راكبٌ أم كابتن، البلد، «تجربة») والحالةُ بشارةٍ في الزاوية — ثمّ **ماذا** في صندوقٍ واحد
 *  (أيقونةُ النوع، النوعُ والخطّة، حبّةُ الطريقة، التاريخ، والمبلغُ بارزاً) — ثمّ الخصمُ أو سببُ الرفض. **والضغطُ يفتح تفاصيلها.** */
function FinCard({
  person,
  fallback,
  country,
  kind,
  what,
  method,
  methodKey,
  when,
  amount,
  chip,
  tone,
  off,
  reason,
  to,
}: {
  person?: FinancePerson | null;
  fallback: string;
  country: string;
  kind: Kind;
  what: string;
  method?: string | null;
  methodKey?: string | null;
  when: string;
  amount: string;
  chip: string;
  tone: string;
  off?: { name: string; amount: string } | null;
  reason?: string | null;
  to?: string | null;
}) {
  const navigate = useNavigate();
  const name = person?.full_name || fallback || "—";
  const body = (
    <>
      <span className="ad-tx-head">
        <PersonPhoto person={person} name={name} />
        <span className="ad-tx-who">
          <span className="ad-tx-name">{name}</span>
          {person?.phone ? <span className="ad-tx-phone">{person.phone}</span> : null}
          <span className="ad-tx-meta">
            <span>{roleName(person?.role)}</span>
            <span aria-hidden="true">·</span>
            <span>{market(country)}</span>
            {person?.test ? <span className="ad-tx-test">تجربة</span> : null}
          </span>
        </span>
        <span className={`ad-tx-status ${tone}`}>{chip}</span>
      </span>
      <span className="ad-tx-box">
        <span className={`ad-tx-kind ${kind}`} aria-hidden="true">
          <Icon name={KIND_ICON[kind]} />
        </span>
        <span className="ad-tx-what">
          <b>{what}</b>
          <span className="ad-tx-sub">
            {method ? (
              <span className="ad-tx-method">
                <Icon name={methodIcon(methodKey ?? method)} />
                {method}
              </span>
            ) : null}
            <span>{when}</span>
          </span>
        </span>
        <b className={kind === "withdraw" ? "ad-tx-amount out" : "ad-tx-amount"}>{amount}</b>
      </span>
      {off ? (
        <span className="ad-tx-off">
          <Icon name="sell" />
          <span className="ad-tx-off-label">الخصم</span>
          <b>{off.name}</b>
          <b className="ad-tx-off-amount">−{off.amount}</b>
        </span>
      ) : null}
      {reason ? (
        <span className="ad-tx-reason">
          <Icon name="error" />
          <span>
            <b>سبب الرفض:</b> {reason}
          </span>
        </span>
      ) : null}
    </>
  );
  return (
    <li>
      {to ? (
        <button type="button" className="ad-tx" onClick={() => navigate(to)}>
          {body}
        </button>
      ) : (
        <div className="ad-tx">{body}</div>
      )}
    </li>
  );
}

function discountOf(
  name: string | null | undefined,
  amount: string | null | undefined,
  currency: string,
): { name: string; amount: string } | null {
  if (!name || !amount || Number(amount) <= 0) return null;
  return { name, amount: money(amount, currency) };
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
  const owner = useActsAsOwner();
  const [showTest, setShowTest] = useState(false);
  const [rows, setRows] = useState<FinanceWaiting[] | null>(null);
  const [summary, setSummary] = useState<FinancePageSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  // **كلُّ تبويبٍ معاملاتُه وحدَها وبعملته** (أمرُ المالك ١٩/١٢: دفعةُ كابتنٍ جزائريّةٌ ظهرت على تبويب الأردن)
  const { country } = useCountry();
  useEffect(() => {
    setRows(null);
    setSummary(null);
    const params = { include_test: owner && showTest ? true : undefined, country_code: country };
    getFinanceQueue(params)
      .then(setRows)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة الطلبات الماليّة"));
    getFinancePageSummary(params)
      .then(setSummary)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة ملخّص المال"));
  }, [owner, showTest, country]);

  const requests = (list: FinancePageSummary["approved"]) =>
    list.map((row) => {
      const state = REQUEST_STATUS[row.status ?? "approved"] ?? { label: row.status ?? "", tone: "muted" };
      return (
        <FinCard
          key={row.id}
          person={row.person}
          fallback={row.name}
          country={row.country_code}
          kind={kindOf(row.purpose)}
          what={[row.purpose, row.plan].filter(Boolean).join(" · ")}
          method={row.method}
          when={digits(day(row.at))}
          amount={money(row.amount, row.currency)}
          chip={state.label}
          tone={state.tone}
          off={discountOf(row.discount_name, row.discount_amount, row.currency)}
          reason={row.reason}
          to={`/payment-system?status=${encodeURIComponent(row.status ?? "approved")}&open=${encodeURIComponent(row.id)}`}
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
            <ul className="ad-tx-list" data-testid="finance-queue">
              {rows.map((row) => {
                const since = age(row.at);
                const withdrawal = row.type === "withdrawal";
                const method = row.method ? (withdrawal ? withdrawalMethod(row.method) : methodName(row.method)) : null;
                return (
                  <FinCard
                    key={`${row.type}:${row.id}`}
                    person={row.person}
                    fallback={row.name}
                    country={row.country_code}
                    kind={kindOf(row.label, withdrawal)}
                    what={[row.label, row.plan].filter(Boolean).join(" · ")}
                    method={method}
                    methodKey={row.method ?? row.type}
                    when={`${digits(day(row.at))} · ${since.text}`}
                    amount={money(row.amount, row.currency)}
                    chip="ينتظر"
                    tone={since.old ? "late" : "wait"}
                    to={waitingPath(row)}
                  />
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
              <ul className="ad-tx-list">{requests(summary.approved)}</ul>
            )}
          </Section>

          <Section id="fin-rejected" title="آخر الدفعات المرفوضة">
            {(summary.rejected ?? []).length === 0 ? (
              <p className="ad-fin-empty">لا دفعةَ مرفوضة.</p>
            ) : (
              <ul className="ad-tx-list">{requests(summary.rejected)}</ul>
            )}
          </Section>

          <Section id="fin-withdrawals" title="آخر طلبات السحب">
            {summary.withdrawals.length === 0 ? (
              <p className="ad-fin-empty">لا طلبَ سحبٍ بعد.</p>
            ) : (
              <ul className="ad-tx-list">
                {summary.withdrawals.map((row) => {
                  const state = WITHDRAWAL_STATUS[row.status] ?? { label: row.status, tone: "muted" };
                  return (
                    <FinCard
                      key={row.id}
                      person={row.person}
                      fallback={row.name}
                      country={row.country_code}
                      kind="withdraw"
                      what="طلب سحب"
                      method={row.method ? withdrawalMethod(row.method) : null}
                      methodKey={row.method}
                      when={digits(day(row.at))}
                      amount={money(row.amount, row.currency)}
                      chip={state.label}
                      tone={state.tone}
                      to={`/finance?open=${encodeURIComponent(row.id)}`}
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
              <ul className="ad-tx-list">
                {summary.subscriptions.map((row) => {
                  const state = SUBSCRIPTION_STATUS[row.status] ?? { label: row.status, tone: "muted" };
                  return (
                    <FinCard
                      key={row.id}
                      person={row.person}
                      fallback={row.name}
                      country={row.country_code}
                      kind="sub"
                      what={`اشتراك · ${row.plan}`}
                      method={methodName(row.method)}
                      methodKey={row.method}
                      when={digits(day(row.at))}
                      amount={money(row.amount, row.currency)}
                      chip={state.label}
                      tone={state.tone}
                      off={discountOf(row.discount_name, row.discount_amount, row.currency)}
                      to={row.person?.driver_id ? `/drivers/${row.person.driver_id}/review` : "/subscriptions"}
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
