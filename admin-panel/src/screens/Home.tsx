/** **الرئيسيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، البند ٣-أ — `design/OWNER-2026-12-07-NIGHT-PHONE-DEEPLINKS-PANEL.md`).
 *
 * **الترتيبُ من لوحة المالك** (٣١/١٢/٢٠٢٦، https://claude.ai/artifact/8HPssR9vRBXqxSXzGBFN36، وأمرُه الأخير: «الطوارئ في الأعلى»):
 *   **وأمرُه ١/١/٢٠٢٧** (`design/OWNER-2027-01-01-PANEL-HOME-AND-MAP.md`): الماليّةُ ⇐ من ينتظر كابتناً وأرقامُ الآن ومعها «رحلات مكتملة» ⇐ الخريطةُ
 *   الحيّةُ مصغّرةً وما ينتظر موافقتك ⇐ اختصاراتُ ما يُستعمل كثيراً ⇐ النطاقُ والإشعارُ السريع ⇐ أرقامُ اليوم والطوارئ ⇐ الأعطال ⇐ «المزيد».
 *   **والطوارئُ الجديدةُ تنبيهٌ وصوتٌ فوق كلِّ صفحة** حتى تُفتح (`EmergencyAlarm`). **ولا شيءَ حُذف**: كلُّ ما كان في الرئيسيّة هنا، وكلٌّ بصلاحيّته.
 *   **وبلا ألسنة**: عناوينُها `role="heading"` لا `h2` — `Topics` يجعل كلَّ `h2` لساناً يُخفى، والشاشةُ هنا تُقرأ نزولاً.
 *
 * **وما كان هنا انتقل ولم يُحذف**: الإيرادُ والرسمان وتوزيعُ الدفع وسعةُ الخادم في «أرقام السوق» (`/numbers`) — صفحةٌ لموضوعٍ واحد.
 *
 * **وكلُّ رقمٍ يصل جاهزاً** (§14): العدُّ في `services/stats.py` (`overview`)، ولا يُجمع هنا رقمان. **ولا يُرسم ما لا يملكه الداخل**: كلُّ بطاقةٍ
 * واختصارٍ وبندِ انتباهٍ يمرّ بـ`useNavAccess` — الشرطُ نفسُه الذي يرسم القائمة (البند ٣-ج).
 */
import { type ReactNode, Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";

import { ApiError } from "@/api/client";
import { getFinanceHome, getOtpChannels, getOverview, listEmergencies, listErrorGroups } from "@/api/endpoints";
import type { CountryCode, ErrorGroupRow, FinanceCountryBoard, FinanceHome, FinanceTally, LiveMap, OtpChannels, Overview } from "@/api/types";
import { moment, money } from "@/lib/format";
import { Shell, useNavAccess } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { pushWidget } from "@/lib/admin-device";
import { countsOf, useLiveMapPoll } from "@/lib/live-map";
import { LIVE_MAP_VIEW, useHolds } from "@/lib/permissions";
import { CaptainRangeCard } from "@/components/CaptainRangeCard";
import { WaitingRidesCard } from "@/components/WaitingRidesCard";
import { QuickNotifyCard } from "@/components/QuickNotify";
import { ServerBillingCard } from "@/components/ServerBillingCard";
import { useCountry } from "@/lib/country";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

/** **حالُ قنوات الرمز في كلمة** — مكتبةُ واتساب مشغَّلةٌ غيرُ مرتبطة، أو بوّابةُ SMS لا تُجيب ⇐ «تحتاج نظرة» */
function channelState(channels: OtpChannels | null): { text: string; bad: boolean } | null {
  if (!channels) return null;
  const engines = channels.engines.filter((engine) => engine.enabled);
  const down = engines.filter((engine) => engine.state !== "linked" || engine.needs_human);
  const smsDown = channels.sms !== null && channels.sms.online === false;
  if (down.length === 0 && !smsDown) return { text: "تعمل", bad: false };
  const parts = [down.length ? `واتساب ${digits(String(down.length))}` : null, smsDown ? "SMS" : null].filter(Boolean);
  return { text: `متوقّفة: ${parts.join(" · ")}`, bad: true };
}

/** محرّكُ الخرائط لا يُحمَّل مع الرئيسيّة — يُجلب حين تقترب بطاقتُه من الشاشة */
const LiveCanvas = lazy(() => import("@/components/LiveCanvas").then((loaded) => ({ default: loaded.LiveCanvas })));

/** أرقامُ الرئيسيّة تتجدّد وهي مفتوحة — كانت تُقرأ مرّةً عند الفتح فتخالف الخريطةَ بعد دقائق */
const OVERVIEW_MS = 30_000;
const LIVE_MS = 10_000;

interface Card {
  label: string;
  value: string;
  to: string;
  hint?: string;
  bad?: boolean;
  icon?: string;
}

interface Shortcut {
  label: string;
  icon: string;
  to: string;
}

/** **ما يُستعمل كثيراً** — `to` صفحة، أو `at` قسمٌ في هذه الشاشة نفسِها */
const WORK: (Omit<Shortcut, "to"> & { to: string; at?: string })[] = [
  { label: "الكباتن", icon: "badge", to: "/drivers" },
  { label: "الركّاب", icon: "group", to: "/riders" },
  { label: "الخريطة الحيّة", icon: "map", to: "/live-map" },
  { label: "الشكاوى", icon: "support_agent", to: "/support" },
  { label: "نطاق الكباتن", icon: "route", to: "/", at: "home-range" },
  { label: "إشعار سريع", icon: "campaign", to: "/campaigns", at: "home-notify" },
  { label: "سجل الرحلات", icon: "receipt_long", to: "/rides" },
  { label: "التسعير", icon: "payments", to: "/categories-pricing" },
];

/** ما قلّ استعمالُه — باقٍ كلُّه، بعد ما يحتاج تصرّفاً */
const MORE: Shortcut[] = [
  { label: "حساب جديد", icon: "person_add", to: "/accounts/new" },
  { label: "أيام مجانية", icon: "workspace_premium", to: "/subscriptions/gifts" },
  { label: "التسويق", icon: "campaign", to: "/campaigns" },
  { label: "دعوات الأصدقاء", icon: "group", to: "/invite-goals" },
  { label: "قنوات الرمز", icon: "sms", to: "/otp-channels" },
  { label: "كل الأعطال", icon: "bug_report", to: "/errors" },
];

/** عنوانُ قسمٍ بلا `h2` — انظر رأسَ الملفّ */
function Heading({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="ad-home-box-title" role="heading" aria-level={2}>
      {children}
    </p>
  );
}

export function HomeScreen() {
  const navigate = useNavigate();
  const can = useNavAccess();
  const { country } = useCountry();
  const [data, setData] = useState<Overview | null>(null);
  const [channels, setChannels] = useState<OtpChannels | null>(null);
  const [emergencies, setEmergencies] = useState<number | null>(null);
  const [errors, setErrors] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // **الخريطةُ والعددُ من جوابٍ واحد** (أمرُ المالك ١/١/٢٠٢٧: 8 و12 و13 في اللحظة نفسِها) — فلا تقول البطاقةُ رقماً والخريطةُ تحتها رقماً
  const watching = useHolds(LIVE_MAP_VIEW) === true;
  const live = useLiveMapPoll(country, LIVE_MS, watching);
  const counts = watching ? countsOf(live.data) : null;

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    const read = (first: boolean) =>
      getOverview(country, "today")
        .then((value) => {
          if (!alive) return;
          setData(value);
          setError(null);
          // **ودجةُ «اليوم»** (تطبيقُ المشرف ٠٧/١٢، البند ٣) — ما قرأته الرئيسيّةُ للتوّ
          pushWidget(value);
        })
        // خطأٌ عابرٌ بعد الأولى يُبقي آخرَ الأرقام
        .catch((caught) => alive && first && setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة الأرقام"));
    void read(true);
    const again = () => {
      if (document.visibilityState === "visible") void read(false);
    };
    const every = window.setInterval(again, OVERVIEW_MS);
    document.addEventListener("visibilitychange", again);
    // **ما لا يملكه الداخلُ لا يُسأل عنه** — والخادمُ يردّه على كلِّ حال، فالخطأُ هنا صمتٌ لا سطرٌ أحمر
    if (can("/otp-channels")) getOtpChannels(country).then((value) => alive && setChannels(value)).catch(() => undefined);
    if (can("/emergencies")) listEmergencies("open").then((rows) => alive && setEmergencies(rows.length)).catch(() => undefined);
    if (can("/errors")) listErrorGroups({ status: "open", sort: "users", hours: 24 * 7, limit: 100 }).then((rows) => alive && setErrors(rows.length)).catch(() => undefined);
    return () => {
      alive = false;
      window.clearInterval(every);
      document.removeEventListener("visibilitychange", again);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country]);

  const otp = channelState(channels);
  const n = (value: number) => digits(String(value));
  /** **ما ينتظر موافقته** — بندٌ بعددٍ صفرٍ لا يُرسم، ولكلِّ بندٍ زرٌّ واحد */
  const waiting = data
    ? [
        { count: data.pending_review, title: "كباتن ينتظرون المراجعة", action: "راجِع", to: "/drivers?tab=review" },
        { count: data.pending_documents, title: "وثائق تنتظر القرار", action: "افتح", to: "/drivers?tab=docs_pending" },
        { count: data.pending_withdrawals, title: "طلبات سحب", action: "راجِع", to: "/finance" },
        { count: data.open_tickets, title: "شكاوى مفتوحة", action: "ردّ", to: "/support" },
        { count: data.open_disputes, title: "نزاعات", action: "افصل", to: "/disputes" },
      ].filter((item) => item.count > 0 && can(item.to))
    : [];
  const pending = waiting.reduce((sum, item) => sum + item.count, 0);

  const map = can("/live-map") ? "/live-map" : null;
  const now: Card[] = data
    ? [
        { label: "رحلات جارية", value: n(counts?.active_rides ?? data.active_rides), to: map ?? "/rides", icon: "directions_car" },
        { label: "رحلات مكتملة", value: n(data.completed_rides), hint: `المجموع ${n(data.completed_total)}`, to: "/rides?status=completed", icon: "check_circle" },
        { label: "كباتن متصلون", value: n(counts?.online_drivers ?? data.online_drivers), to: map ?? "/drivers", icon: "badge" },
        ...(errors !== null ? [{ label: "أعطال مفتوحة", value: errors >= 100 ? `${n(100)}+` : n(errors), to: "/errors", icon: "bug_report", bad: errors > 0 }] : []),
        { label: "ينتظر موافقتك", value: n(pending), to: waiting[0]?.to ?? "/drivers", icon: "pending_actions" },
      ].filter((card) => can(card.to))
    : [];
  const today: Card[] = data
    ? [
        { label: "رحلات اكتملت اليوم", value: n(data.completed_rides), to: "/rides?status=completed" },
        { label: "تسجيلات اليوم", value: n(data.new_accounts), hint: `منهم ${n(data.new_drivers)} كابتن`, to: "/riders" },
        ...(otp ? [{ label: "قنوات الرمز", value: otp.text, to: "/otp-channels", bad: otp.bad }] : []),
      ].filter((card) => can(card.to))
    : [];

  // «نطاق الكباتن» بطاقتُه ظاهرةٌ لكلِّ من يرى الرئيسيّة — فاختصارُه مثلُها
  const work = WORK.filter((item) => item.at === "home-range" || can(item.to));
  const more = MORE.filter((item) => can(item.to));
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <Shell title="الرئيسيّة" subtitle="ما يجري الآن، وما ينتظرك، والطريقُ إلى كلِّ شيء">
      <ErrorNote message={error} />
      <div className="ad-home2">
        {/* **المالُ في الأعلى** (أمرُ المالك ١/١/٢٠٢٧) — لمن له صلاحيّةٌ ماليّة وحدَه */}
        <FinanceHomeCard />

        <div className="ad-now">
          <WaitingRidesCard />
          {now.map((card) => (
            <Link key={card.label} to={card.to} className={card.bad ? "ad-now-tile bad" : "ad-now-tile"}>
              <span>
                <strong>{card.value}</strong>
                {card.icon ? <Icon name={card.icon} /> : null}
              </span>
              <span>
                {card.label}
                {card.hint ? <small>{card.hint}</small> : null}
              </span>
            </Link>
          ))}
        </div>

        {data === null ? (
          error ? null : (
            <div className="ad-sec-loading">
              <Spinner />
            </div>
          )
        ) : (
          <>
            <div className="ad-home2-duo">
              {watching ? <HomeLiveMap country={country} data={live.data} late={live.late} /> : null}
              <section className="ad-home-box attention" aria-labelledby="home-attention" data-testid="home-attention">
                <Heading id="home-attention">ينتظر موافقتك</Heading>
                {waiting.length === 0 ? (
                  <p className="ad-home-empty">لا شيء ينتظرك الآن.</p>
                ) : (
                  <ul className="ad-home-waits">
                    {waiting.map((item) => (
                      <li key={item.title} className="ad-home-wait">
                        <span className="ad-home-wait-count">{n(item.count)}</span>
                        <span className="ad-home-wait-title">{item.title}</span>
                        <Button size="sm" variant="secondary" onClick={() => navigate(item.to)}>
                          {item.action}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {work.length ? (
              <nav aria-labelledby="home-work" data-testid="home-shortcuts">
                <Heading id="home-work">عمل اليوم</Heading>
                <div className="ad-work">
                  {work.map((item) =>
                    item.at ? (
                      <button key={item.label} type="button" onClick={() => jump(item.at ?? "")}>
                        <Icon name={item.icon} />
                        <span>{item.label}</span>
                      </button>
                    ) : (
                      <Link key={item.label} to={item.to}>
                        <Icon name={item.icon} />
                        <span>{item.label}</span>
                      </Link>
                    ),
                  )}
                </div>
              </nav>
            ) : null}

            <div className="ad-home2-duo even">
              <div id="home-range">
                <CaptainRangeCard />
              </div>
              {/* **«إرسال إشعار»** (أمرُ ٠٨/١٢ الثالث/٣) — لمن يرى الحملات وحدَه، والبابُ بابُها */}
              {can("/campaigns") ? (
                <div id="home-notify">
                  <QuickNotifyCard />
                </div>
              ) : null}
            </div>

            <div className="ad-home2-duo even">
              <section className="ad-home-box" aria-labelledby="home-today" data-testid="home-kpis">
                <Heading id="home-today">أرقام اليوم</Heading>
                <div className="ad-today">
                  {today.map((card) => (
                    <Link key={card.label} to={card.to} className={card.bad ? "bad" : undefined}>
                      <strong>{card.value}</strong>
                      <span>{card.label}</span>
                      {card.hint ? <span className="ad-home-kpi-hint">{card.hint}</span> : null}
                    </Link>
                  ))}
                </div>
              </section>
              {/* **الطوارئُ مكانَ المال** (أمرُ المالك ١/١/٢٠٢٧) — وبلا طوارئَ سطرٌ هادئٌ يقول ذلك؛ والجديدةُ تنبيهٌ فوق الصفحة */}
              {emergencies !== null ? (
                <Link to="/emergencies" className={emergencies > 0 ? "ad-sos on" : "ad-sos"} data-testid="home-emergencies">
                  <Icon name="warning" />
                  <b>{emergencies > 0 ? `${n(emergencies)} ${emergencies === 1 ? "حالة طوارئ مفتوحة" : "حالات طوارئ مفتوحة"}` : "لا حالات طوارئ الآن"}</b>
                  {emergencies > 0 ? <span className="ad-sos-go">افتح</span> : null}
                </Link>
              ) : null}
            </div>

            {/* **موعدُ دفع الخادم** (أمرُ المالك ١٥/١٢ الثاني، ٦) — للمالك وحدَه، تُخفي نفسَها لغيره */}
            <ServerBillingCard />
            {can("/errors") ? <ErrorsCard /> : null}

            {more.length ? (
              <nav className="ad-home-box" aria-labelledby="home-more" data-testid="home-more">
                <Heading id="home-more">المزيد</Heading>
                <div className="ad-more">
                  {more.map((item) => (
                    <Link key={item.label} to={item.to}>
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>
              </nav>
            ) : null}
          </>
        )}
      </div>
    </Shell>
  );
}

const MARKET_NAME: Record<string, string> = { DZ: "الجزائر", JO: "الأردن", LY: "ليبيا" };

/** **المالُ في الرئيسيّة** (إضافةُ المالك ١٨/١٢، ٣؛ اللوحة https://claude.ai/artifact/DRQypoMoxirJ5pSULPsfBx «المال»).
 *
 * **تطبيقُ المشرف**: زرُّ «المالية» برقم الطلبات المعلّقة، يفتح «المالية» بالأقدم. **والويب**: بطاقةُ «المال الآن» — قيد المراجعة (العددُ
 * والمجموع)، وطلباتُ السحب، وطلباتُ الاشتراك، والمعتمَدُ اليوم لكلِّ بلدٍ بعملته، وآخرُ ما اعتُمد — **وكلُّ رقمٍ يفتح قائمته**.
 * **ولمن له صلاحيّةٌ ماليّةٌ وحدَه**: من لا يملكها لا يُسأل عنه الخادمُ أصلاً (ويردّه ٤٠٣ على كلِّ حال)، فلا تُرسم. **عرضٌ لا قرار.** */
function FinanceHomeCard() {
  const manage = useHolds("finance.manage");
  const summary = useHolds("finance.summary");
  const allowed = manage === true || summary === true;
  const [board, setBoard] = useState<FinanceHome | null>(null);
  // **دولةُ التبويب وحدَها** (أمرُ المالك ١٩/١٢) — العدّاداتُ والإشعاراتُ الماليّةُ في الرئيسيّة لا تجمع الدول
  const { country } = useCountry();
  useEffect(() => {
    if (!allowed) return;
    let alive = true;
    getFinanceHome(country)
      .then((value) => alive && setBoard(value))
      .catch(() => alive && setBoard(null));
    return () => {
      alive = false;
    };
  }, [allowed, country]);
  if (!allowed || board === null) return null;

  if (Capacitor.isNativePlatform()) {
    return (
      <Link to="/finance/inbox" className="ad-fin-button" data-testid="home-finance-button">
        <Icon name="account_balance_wallet" />
        <span className="ad-fin-button-main">
          <b>المالية</b>
          <span>طلباتٌ معلّقة تنتظر يداً — بالأقدم</span>
        </span>
        <span className="ad-fin-badge" aria-label={`${board.pending_total} طلباً معلّقاً`}>
          {digits(String(board.pending_total))}
        </span>
      </Link>
    );
  }

  const lines = (pick: (row: FinanceCountryBoard) => FinanceTally) =>
    board.countries
      .filter((row) => pick(row).count > 0)
      .map((row) => money(pick(row).total, row.currency))
      .join(" · ") || "—";
  const count = (pick: (row: FinanceCountryBoard) => FinanceTally) => board.countries.reduce((sum, row) => sum + pick(row).count, 0);
  const cliq = board.countries.reduce((sum, row) => sum + row.pending_cliq, 0);
  const today = board.countries.map((row) => `${MARKET_NAME[row.country_code] ?? row.country_code} ${money(row.approved_today.total, row.currency)}`);
  const tiles = [
    { label: "قيد المراجعة", value: count((row) => row.pending_payments), hint: `${lines((row) => row.pending_payments)}${cliq ? ` · منها كليك ${digits(String(cliq))}` : ""}`, to: "/finance/inbox" },
    { label: "طلبات السحب المعلّقة", value: count((row) => row.pending_withdrawals), hint: lines((row) => row.pending_withdrawals), to: "/finance" },
    { label: "طلبات الاشتراك المعلّقة", value: count((row) => row.pending_subscriptions), hint: lines((row) => row.pending_subscriptions), to: "/finance/inbox" },
    { label: "المعتمَد اليوم", value: count((row) => row.approved_today), hint: today.join(" · "), to: "/payment-system" },
  ];

  return (
    <section className="ad-home-box" aria-labelledby="home-finance" data-testid="home-finance" data-topic-icon="account_balance_wallet">
      <Heading id="home-finance">
        المال الآن
      </Heading>
      <div className="ad-fin-tiles">
        {tiles.map((tile) => (
          <Link key={tile.label} to={tile.to} className={tile.value > 0 && tile.to !== "/payment-system" ? "ad-home-kpi bad" : "ad-home-kpi"}>
            <span className="ad-home-kpi-label">{tile.label}</span>
            <span className="ad-home-kpi-value">{digits(String(tile.value))}</span>
            <span className="ad-home-kpi-hint">{tile.hint}</span>
          </Link>
        ))}
      </div>
      {board.recent.length ? (
        <ul className="ad-fin-recent" aria-label="آخر الدفعات المعتمدة اليوم">
          {board.recent.map((row) => (
            <li key={row.id}>
              <Link to={row.method === "cliq" ? `/cliq?open=${encodeURIComponent(row.id)}` : `/payment-system?open=${encodeURIComponent(row.id)}`}>
                {row.purpose} · {row.name}
              </Link>
              <b>{money(row.amount, row.currency)}</b>
              <span className="ad-home-kpi-hint">{moment(row.at)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** **بطاقةُ الأعطال الصغيرة** — عددُ المفتوح وأثقلُ ثلاثة، والباقي في «الأعطال» */
function ErrorsCard() {
  const [rows, setRows] = useState<ErrorGroupRow[] | null>(null);
  useEffect(() => {
    listErrorGroups({ status: "open", sort: "users", hours: 24 * 7, limit: 3 })
      .then(setRows)
      .catch(() => setRows(null));
  }, []);
  if (rows === null) return null;
  return (
    <section className="ad-home-box ad-home-errors" aria-labelledby="home-errors" data-testid="home-errors" data-topic-icon="bug_report">
      <Heading id="home-errors">
        الأعطال المفتوحة — آخر 7 أيّام
      </Heading>
      {rows.length === 0 ? (
        <p className="ad-home-empty">لا أعطالَ مفتوحة.</p>
      ) : (
        <ul className="ad-home-error-list">
          {rows.map((row) => (
            <li key={row.id}>
              <Link to="/errors">{row.title.slice(0, 90)}</Link>
            </li>
          ))}
        </ul>
      )}
      <Link to="/errors" className="ad-home-more">
        كلُّ الأعطال
      </Link>
    </section>
  );
}

/** **الخريطةُ الحيّةُ مصغّرة** (أمرُ المالك ١/١/٢٠٢٧، ومن ٠٧/١٢ الثالث/٣) — كباتنُ الدولة المختارة ورحلاتُها الآن، **والضغطُ عليها يفتح الخريطةَ كاملة**.
 *
 *  * **لا تعطّل التمرير**: صورةٌ لا تُحرَّك باللمس (`still`)، وفوقها رابطٌ واحد.
 *  * **ولا تبطئ الفتح**: محرّكُ الخرائط يُجلب حين تقترب البطاقةُ من الشاشة وتهدأ الصفحة.
 *  * **ولا كلفة**: خريطتُنا المفتوحةُ نفسُها، والمواقعُ من الجواب الذي يعدّ «كباتن متصلون» فوقها. **وفتحُها مسجَّلٌ** كالصفحة. */
function HomeLiveMap({ country, data, late }: { country: CountryCode; data: LiveMap | null; late: boolean }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = box.current;
    if (!element || near) return undefined;
    let idle = 0;
    const watcher = new IntersectionObserver(
      (found) => {
        if (!found.some((one) => one.isIntersecting)) return;
        watcher.disconnect();
        idle = window.setTimeout(() => setNear(true), 300);
      },
      { rootMargin: "200px" },
    );
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      window.clearTimeout(idle);
    };
  }, [near]);
  const counts = countsOf(data);
  const drivers = data?.drivers ?? EMPTY;
  const rides = data?.active_rides ?? EMPTY;
  const n = (value: number) => digits(String(value));
  return (
    <section className="ad-home-box ad-home-live" aria-labelledby="home-live" data-topic-icon="map">
      <div className="ad-home-live-head">
        <Heading id="home-live">الخريطة الحيّة</Heading>
        {late ? (
          <span className="ad-lmv-late" role="status">
            <i aria-hidden="true" />
            جارٍ التحديث…
          </span>
        ) : null}
      </div>
      <div className="ad-home-live-map" ref={box}>
        {near ? (
          <Suspense fallback={null}>
            <LiveCanvas center={HOME_CENTER} country={country} drivers={drivers} rides={rides} selected={null} onSelect={() => undefined} compact still />
          </Suspense>
        ) : null}
        <Link to="/live-map" className="ad-home-live-open" aria-label="افتح الخريطة الحيّة كاملة" data-testid="home-live-map">
          <span className="ad-home-live-foot">
            {counts ? (
              <>
                <span>
                  <b>{n(counts.online_drivers)}</b> كباتن
                </span>
                <span>
                  <b>{n(counts.active_rides)}</b> رحلات
                </span>
                {counts.waiting_requests > 0 ? (
                  <span className="warn">
                    <b>{n(counts.waiting_requests)}</b> تنتظر
                  </span>
                ) : null}
              </>
            ) : null}
            <span className="go">
              افتح الخريطة <Icon name="open_in_new" />
            </span>
          </span>
        </Link>
      </div>
    </section>
  );
}

const EMPTY: never[] = [];
/** لا يُقرأ والدولةُ معروفة — الإطارُ من كباتنها */
const HOME_CENTER = { lat: 31.9539, lng: 35.9106 };
