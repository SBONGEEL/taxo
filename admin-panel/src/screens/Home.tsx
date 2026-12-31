/** **الرئيسيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، البند ٣-أ — `design/OWNER-2026-12-07-NIGHT-PHONE-DEEPLINKS-PANEL.md`).
 *
 * **أربعةُ أشياءَ ولا شيءَ غيرها**، بنصِّ المالك:
 *   ١. **بطاقاتُ أرقامٍ صغيرة، كلُّ بطاقةٍ تفتح صفحتَها** — متّصلون الآن · رحلاتٌ جارية · اكتملت اليوم · تسجيلاتُ اليوم · ينتظرون المراجعة ·
 *      وثائقُ تنتظر · طلباتٌ وشكاوى مفتوحة · قنواتُ الرمز.
 *   ٢. **اختصاراتٌ كبيرة** — على الهاتف شبكةُ أزرارٍ كبيرة.
 *   ٣. **«يحتاج انتباهي»** — ما ينتظر وحدَه، ولكلِّ بندٍ زرُّ فعلٍ واحد. **وفارغاً يقول «لا شيءَ ينتظرك»** لا يختفي: غيابُه لا يُقرأ.
 *   ٤. **بطاقةُ أعطالٍ صغيرة.**
 *
 * **وما كان هنا انتقل ولم يُحذف**: الإيرادُ والرسمان وتوزيعُ الدفع وسعةُ الخادم في «أرقام السوق» (`/numbers`) — صفحةٌ لموضوعٍ واحد.
 *
 * **وكلُّ رقمٍ يصل جاهزاً** (§14): العدُّ في `services/stats.py` (`overview`)، ولا يُجمع هنا رقمان. **ولا يُرسم ما لا يملكه الداخل**: كلُّ بطاقةٍ
 * واختصارٍ وبندِ انتباهٍ يمرّ بـ`useNavAccess` — الشرطُ نفسُه الذي يرسم القائمة (البند ٣-ج).
 */
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Capacitor } from "@capacitor/core";

import { ApiError } from "@/api/client";
import { getFinanceHome, getOtpChannels, getOverview, listEmergencies, listErrorGroups } from "@/api/endpoints";
import type { ErrorGroupRow, FinanceCountryBoard, FinanceHome, FinanceTally, OtpChannels, Overview } from "@/api/types";
import { moment, money } from "@/lib/format";
import { Shell, useNavAccess } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { pushWidget } from "@/lib/admin-device";
import type { LiveSelection } from "@/components/LiveCanvas";
import { LiveMapView, useLiveHeatState } from "@/components/LiveMapView";
import { useLiveMapPoll } from "@/lib/live-map";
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

interface Card {
  label: string;
  value: string;
  to: string;
  hint?: string;
  bad?: boolean;
}

interface Shortcut {
  label: string;
  icon: string;
  to: string;
}

const SHORTCUTS: Shortcut[] = [
  // **«الكباتن» اختصارٌ واحد** (أمرُ ٢٠٢٦-١٢-٠٨، البند ٧) — كانت ثلاثةً لصفحةٍ واحدة
  { label: "الكباتن", icon: "badge", to: "/drivers" },
  { label: "قائمة الركّاب", icon: "group", to: "/riders" },
  { label: "الرحلات الحيّة", icon: "map", to: "/live-map" },
  { label: "التسويق", icon: "campaign", to: "/campaigns" },
  { label: "إضافة أيّامٍ مجّانيّة", icon: "workspace_premium", to: "/subscriptions/gifts" },
  { label: "حسابٌ جديد", icon: "person_add", to: "/accounts/new" },
  { label: "الشكاوى والطلبات", icon: "support_agent", to: "/support" },
  { label: "قنوات رمز التحقّق", icon: "sms", to: "/otp-channels" },
];

export function HomeScreen() {
  const navigate = useNavigate();
  const can = useNavAccess();
  const { country } = useCountry();
  const [data, setData] = useState<Overview | null>(null);
  const [channels, setChannels] = useState<OtpChannels | null>(null);
  const [emergencies, setEmergencies] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    getOverview(country, "today")
      .then((value) => {
        if (!alive) return;
        setData(value);
        // **ودجةُ «اليوم»** (تطبيقُ المشرف ٠٧/١٢، البند ٣) — ما قرأته الرئيسيّةُ للتوّ
        pushWidget(value);
      })
      .catch((caught) => alive && setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة الأرقام"));
    // **ما لا يملكه الداخلُ لا يُسأل عنه** — والخادمُ يردّه على كلِّ حال، فالخطأُ هنا صمتٌ لا سطرٌ أحمر
    if (can("/otp-channels")) getOtpChannels(country).then((value) => alive && setChannels(value)).catch(() => undefined);
    if (can("/emergencies")) listEmergencies("open").then((rows) => alive && setEmergencies(rows.length)).catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country]);

  const otp = channelState(channels);
  const n = (value: number) => digits(String(value));
  const cards: Card[] = data
    ? [
        { label: "كباتن متّصلون الآن", value: n(data.online_drivers), to: can("/live-map") ? "/live-map" : "/drivers" },
        { label: "رحلاتٌ جارية", value: n(data.active_rides), to: can("/live-map") ? "/live-map" : "/rides" },
        { label: "رحلاتٌ اكتملت اليوم", value: n(data.completed_rides), to: "/rides" },
        {
          label: "تسجيلاتُ اليوم",
          value: n(data.new_accounts),
          hint: `منهم ${n(data.new_drivers)} كابتن`,
          to: "/riders",
        },
        { label: "ينتظرون المراجعة", value: n(data.pending_review), to: "/drivers?tab=review", bad: data.pending_review > 0 },
        { label: "وثائقُ تنتظر", value: n(data.pending_documents), to: "/drivers?tab=docs_pending", bad: data.pending_documents > 0 },
        { label: "طلباتٌ وشكاوى مفتوحة", value: n(data.open_tickets), to: "/support", bad: data.open_tickets > 0 },
        ...(otp ? [{ label: "قنواتُ الرمز", value: otp.text, to: "/otp-channels", bad: otp.bad }] : []),
      ].filter((card) => can(card.to))
    : [];

  /** **ما ينتظر وحدَه** — بندٌ بعددٍ صفرٍ لا يُرسم، ولكلِّ بندٍ زرٌّ واحد */
  const waiting = data
    ? [
        { count: emergencies ?? 0, title: "حالاتُ طوارئ مفتوحة", action: "افتح", to: "/emergencies", urgent: true },
        { count: otp?.bad ? 1 : 0, title: `قنواتُ الرمز: ${otp?.text ?? ""}`, action: "أصلِح", to: "/otp-channels", urgent: true },
        { count: data.pending_review, title: "كباتنُ ينتظرون المراجعة", action: "راجِع", to: "/drivers?tab=review" },
        { count: data.pending_documents, title: "وثائقُ تنتظر القرار", action: "افتح الوثائق", to: "/drivers?tab=docs_pending" },
        { count: data.open_disputes, title: "نزاعاتٌ مفتوحة", action: "افصل", to: "/disputes" },
        { count: data.open_tickets, title: "طلباتٌ وشكاوى مفتوحة", action: "ردّ", to: "/support" },
        { count: data.pending_withdrawals, title: "طلباتُ سحبٍ تنتظر", action: "راجِع", to: "/finance" },
      ].filter((item) => item.count > 0 && can(item.to))
    : [];

  const shortcuts = SHORTCUTS.filter((item) => can(item.to));
  /** **أرقامُ اليوم والوصولُ السريع في الرئيسيّة وحدَها** (أمرُ المالك ١٦/١٢، ٣أ): كان كلُّ زرٍّ في الشريط يُبقيهما فوق صفحته فتأتي
   *  في آخرها بعد تمريرٍ طويل. **فيُرسمان مع الزرّ الأوّل (الافتراضيّ) وحدَه** — والشريطُ نفسُه (`Topics`) وأقسامُه كما هي. */
  const [params] = useSearchParams();
  const onFirstTopic = (params.get("topic") ?? "0") === "0";

  return (
    <Shell title="الرئيسيّة" subtitle="ما يجري الآن، وما ينتظرك، والطريقُ إلى كلِّ شيء">
      <ErrorNote message={error} />
      {/* **«نطاق الكباتن» أوّلاً** (أمرُ المالك ٣٠/١٢) — ظاهرةٌ دون تمرير، ولا تنتظر أرقامَ اليوم */}
      {/* **ومن ينتظر كابتناً قبل كلِّ شيء** (أمرُ المالك ٣١/١٢ الثاني) */}
      {onFirstTopic ? <WaitingRidesCard /> : null}
      {onFirstTopic ? <CaptainRangeCard /> : null}
      {data === null ? (
        error ? null : (
          <div className="ad-sec-loading">
            <Spinner />
          </div>
        )
      ) : (
        <>
          {/* **الأهمُّ أوّلاً** (أمرُ المالك ١٥/١٢، لوحةُ https://claude.ai/artifact/CNo3CSUa2zfMAMriLjaRPq): «يحتاج انتباهي» ⇐ موعدُ دفع الخادم
              (للمالك وحدَه) ⇐ أرقامُ اليوم ⇐ الوصولُ السريع ⇐ الخريطةُ الحيّة ⇐ الأعطال. **تغيّر الترتيبُ وحدَه**: كلُّ قسمٍ بصلاحيّته كما كان
              (`can(...)`)، والأرقامُ من الحساب نفسِه. */}
          {/* **أيقونةُ كلِّ زرٍّ في الشريط** (موافقةُ المالك ١٦/١٢، ١) — `data-topic-icon` على القسم، يقرؤها `Topics`؛ وأقسامٌ بلاها (إعداداتُ المشرف) كما هي */}
          <section className="ad-home-box attention" aria-labelledby="home-attention" data-testid="home-attention" data-topic-icon="pending_actions">
            <h2 id="home-attention" className="ad-home-box-title">
              يحتاج انتباهي
            </h2>
            {waiting.length === 0 ? (
              <p className="ad-home-empty">لا شيءَ ينتظرك الآن.</p>
            ) : (
              <ul className="ad-home-waits">
                {waiting.map((item) => (
                  <li key={item.title} className={item.urgent ? "ad-home-wait urgent" : "ad-home-wait"}>
                    <span className="ad-home-wait-count">{n(item.count)}</span>
                    <span className="ad-home-wait-title">{item.title}</span>
                    <Button size="sm" variant={item.urgent ? "primary" : "secondary"} onClick={() => navigate(item.to)}>
                      {item.action}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* **المال** (إضافةُ المالك ١٨/١٢، ٣) — زرُّ «المالية» في تطبيق المشرف وبطاقةُ «المال الآن» على الويب، لمن له صلاحيّةٌ ماليّة وحدَه */}
          <FinanceHomeCard />

          {/* **موعدُ دفع الخادم** (أمرُ المالك ١٥/١٢ الثاني، ٦) — للمالك وحدَه، تُخفي نفسَها لغيره */}
          <ServerBillingCard />

          {onFirstTopic ? (
          <>
          {cards.length ? <h2 className="ad-home-sec">أرقامُ اليوم</h2> : null}
          <div className="ad-home-kpis" data-testid="home-kpis">
            {cards.map((card) => (
              <button
                key={card.label}
                type="button"
                className={card.bad ? "ad-home-kpi bad" : "ad-home-kpi"}
                onClick={() => navigate(card.to)}
              >
                <span className="ad-home-kpi-label">{card.label}</span>
                <span className="ad-home-kpi-value">{card.value}</span>
                {card.hint ? <span className="ad-home-kpi-hint">{card.hint}</span> : null}
              </button>
            ))}
          </div>

          {shortcuts.length || can("/campaigns") ? <h2 className="ad-home-sec">الوصولُ السريع</h2> : null}
          {shortcuts.length ? (
            <nav className="ad-home-shortcuts" aria-label="اختصارات" data-testid="home-shortcuts">
              {shortcuts.map((item) => (
                <Link key={item.label} to={item.to} className="ad-home-shortcut">
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                </Link>
              ))}
            </nav>
          ) : null}
          </>
          ) : null}

          {/* **«إرسال إشعار»** (أمرُ ٠٨/١٢ الثالث/٣) — لمن يرى الحملات وحدَه، والبابُ بابُها */}
          {can("/campaigns") ? <QuickNotifyCard /> : null}

          <HomeLiveMap />

          {can("/errors") ? <ErrorsCard /> : null}
        </>
      )}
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
      <h2 id="home-finance" className="ad-home-box-title">
        المال الآن
      </h2>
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
      <h2 id="home-errors" className="ad-home-box-title">
        الأعطال المفتوحة — آخر 7 أيّام
      </h2>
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

/** **الخريطةُ الحيّةُ الصغيرة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٣) — لمن يملك «الخريطة الحيّة» وحدَه، **بزرِّ «ملء الشاشة»** إلى صفحتها.
 *  **كلَّ عشر ثوانٍ لا خمس**: نظرةٌ عابرةٌ لا مراقبة، **وفتحُها مسجَّلٌ** كالصفحة (البابُ نفسُه يكتب القيد). */
function HomeLiveMap() {
  const { country } = useCountry();
  const allowed = useHolds(LIVE_MAP_VIEW) === true;
  const { data } = useLiveMapPoll(country, 10_000, allowed);
  const heat = useLiveHeatState(country);
  const [selected, setSelected] = useState<LiveSelection | null>(null);
  if (!allowed) return null;
  return (
    <section className="ad-home-box ad-home-live" aria-labelledby="home-live" data-topic-icon="map">
      <h2 id="home-live" className="ad-home-box-title">
        الخريطة الحيّة
      </h2>
      <div className="ad-home-live-map">
        {data === null ? (
          <div className="ad-sec-loading">
            <Spinner />
          </div>
        ) : (
          <LiveMapView country={country} data={data} compact selected={selected} onSelect={setSelected} heat={heat} />
        )}
      </div>
    </section>
  );
}
