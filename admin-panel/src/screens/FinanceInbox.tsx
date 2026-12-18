/** **«المالية» — الطلباتُ الماليّةُ المعلّقة بالأقدم** (إضافةُ المالك ٢٠٢٦-١٢-١٨، البند ٣؛ اللوحة
 * https://claude.ai/artifact/DRQypoMoxirJ5pSULPsfBx «المال»).
 *
 * **زرُّ «المالية» في رئيسيّة تطبيق المشرف يفتحها**: كلُّ ما ينتظر يداً — دفعاتُ كليك، والتحويلاتُ اليدويّة، وطلباتُ السحب والشحن، ومطالباتُ
 * كليك القديمة — **الأقدمُ أوّلاً**، وكلُّ صفٍّ يفتح طلبَه في صفحته. **عرضٌ لا قرار**: الاعتمادُ والرفضُ في صفحة كلِّ طلبٍ كما كانا.
 *
 * **و«إشعاراتي الماليّة» هنا** — كتمُ نوعٍ لنفسي وحدي (البند ٢): «لا تعدّل شاشةَ إعدادات تطبيق المشرف الحاليّة، أضف الخيارَ في مكانٍ آخر
 * مناسب». **والمخزنُ هو نفسُه** (`/admin/alerts/settings`) — فلا يفترق كتمٌ هنا عن كتمٍ هناك.
 */

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { alertCatalog, getFinanceQueue, saveAlertSettings } from "@/api/endpoints";
import type { AlertCatalog, AlertChannel, AlertSettings, FinanceWaiting } from "@/api/types";
import { Shell } from "@/components/Shell";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Switch } from "@/components/ui/Field";
import { useAlertFeed } from "@/lib/alerts";
import { money } from "@/lib/format";
import { digits } from "@/lib/utils";

const MARKET_NAME: Record<string, string> = { DZ: "الجزائر", JO: "الأردن", LY: "ليبيا" };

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

export function FinanceInboxScreen() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<FinanceWaiting[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getFinanceQueue()
      .then(setRows)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة الطلبات الماليّة"));
  }, []);

  return (
    <Shell title="المالية" subtitle="طلباتٌ ماليّةٌ معلّقة تنتظر يداً — الأقدمُ أوّلاً، وكلُّ طلبٍ يُفتح في صفحته">
      <ErrorNote message={error} />
      {rows === null ? (
        error ? null : (
          <div className="ad-sec-loading">
            <Spinner />
          </div>
        )
      ) : rows.length === 0 ? (
        <p className="ad-home-empty">لا طلبَ ماليَّ ينتظر الآن.</p>
      ) : (
        <>
          <p className="text-12 text-muted">{digits(String(rows.length))} طلباً تنتظر</p>
          <ul className="ad-fin-queue" data-testid="finance-queue">
            {rows.map((row) => {
              const since = age(row.at);
              return (
                <li key={`${row.type}:${row.id}`}>
                  <button type="button" className="ad-fin-row" onClick={() => navigate(waitingPath(row))}>
                    <span className="ad-fin-row-main">
                      <span className="ad-fin-row-title">{row.label}</span>
                      <span className="ad-fin-row-sub">
                        {row.name} · {MARKET_NAME[row.country_code] ?? row.country_code}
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
      <MyFinanceAlerts />
    </Shell>
  );
}

/** **كتمُ نوعٍ لنفسي** — أنواعُ المال وحدَها، والقناةُ كلُّها معاً (اللوحة والمتصفّح والهاتف) */
function MyFinanceAlerts() {
  const feed = useAlertFeed();
  const [catalog, setCatalog] = useState<AlertCatalog | null>(null);
  const [draft, setDraft] = useState<AlertSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    void alertCatalog().then(setCatalog).catch((cause) => setError((cause as Error).message));
  }, []);
  useEffect(() => {
    if (feed?.settings && !draft) setDraft(feed.settings);
  }, [feed?.settings, draft]);

  const money = useMemo(() => (catalog ? catalog.kinds.filter((kind) => kind.category === "money") : []), [catalog]);
  if (!catalog || !draft || money.length === 0) return null;

  const isOn = (kind: string) => {
    const row = draft.kinds[kind];
    return !row || Object.values(row).some(Boolean);
  };

  async function toggle(kind: string, on: boolean) {
    if (!draft || !catalog) return;
    const channels = Object.fromEntries(catalog.channels.map((channel) => [channel, on])) as Record<AlertChannel, boolean>;
    const next: AlertSettings = { ...draft, kinds: { ...draft.kinds, [kind]: channels } };
    setDraft(next);
    setError(null);
    try {
      setDraft(await saveAlertSettings(next));
      setDone(on ? "سيصلك هذا النوع" : "كُتم هذا النوع لك وحدك");
    } catch (caught) {
      setDraft(draft);
      setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
    }
  }

  return (
    <section className="ad-home-box mt-16" aria-labelledby="my-finance-alerts" data-testid="my-finance-alerts">
      <h2 id="my-finance-alerts" className="ad-home-box-title">
        إشعاراتي الماليّة
      </h2>
      <p className="text-12 text-muted">لك وحدك — لا تغيّر ما يصل غيرَك.</p>
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      <div className="mt-8 grid gap-6">
        {money.map((kind) => (
          <Switch key={kind.kind} checked={isOn(kind.kind)} onChange={(on) => void toggle(kind.kind, on)} label={kind.label} />
        ))}
      </div>
    </section>
  );
}
