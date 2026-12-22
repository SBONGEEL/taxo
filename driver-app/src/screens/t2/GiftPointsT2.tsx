/** **«نقاطُ الهدايا» ومتجرُها** — متجرٌ احترافيٌّ لا قائمة (إضافةُ المالك ١٧/١٢ على أمره السابع، ولوحتُها
 * https://claude.ai/artifact/LYCoiGmvyqnw2uX1gFEm4z): **بطاقةُ الرصيد ظاهرةٌ دائماً** (الرصيد، وكم ينقص لأقرب هديّة، وما هو قيدَ الانتظار،
 * ورابطُ «سجلّ النقاط»)، ثمّ ثلاثةُ ألسنة — **«المتجر»** أوّلاً (رقاقاتُ الأقسام، وشريطُ بطاقات TAXO، وشبكةُ بطاقاتٍ بصورةٍ كبيرةٍ وحالةٍ
 * **واحدة**)، و**«هداياي»**، و**«نقاطي»** (كيف تُكسب، والأصدقاء، والسجلّ). وصفحةُ منتجٍ بمعرض صورٍ وتكبيرٍ ووصفٍ وزرِّ الاستبدال أو حالِه.
 * **لا حسابَ هنا** — كلُّ رقمٍ وحالٍ من الخلفية، ولا تتغيّر أسعارُ النقاط ولا قواعدُ الكسب.
 *
 * **والملفُّ نفسُه في التطبيقين** (`customer-app` و`driver-app`) — يفترقان في `ROLE` وحدَه، ويلبس كلٌّ هويّتَه من `gp-hero.<role>`.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, UIEvent as ReactUIEvent } from "react";

import { API_PREFIX, API_URL } from "@/api/client";
import {
  chargeGiftCard,
  getGiftCardCode,
  getGiftStanding,
  getGiftStore,
  listGiftHistory,
  listMyGifts,
  redeemGift,
} from "@/api/endpoints";
import { useNavigate } from "react-router-dom";
import type { GiftCardCode, GiftHistoryRow, GiftItem, GiftOrderRow, GiftRole, GiftStanding, GiftStore } from "@/api/types";
import { countOf, POINTS } from "@/lib/arabic-count";
import { useGoBack } from "@/lib/back";
import { useBackLayer } from "@/lib/back-layers";
import { tr } from "@/lib/i18n";
import { DISPLAY_LOCALE, currencyLabel, digits, formatAmount } from "@/lib/utils";
import { Icon } from "@/taxo2";
import "./t2.css";
import "./support.css";
import "./gift-points.css";

const ROLE: GiftRole = "captain";
const BACK = "/wallet";

type Tab = "store" | "mine" | "points";

const STATUS: Record<GiftOrderRow["status"], string> = {
  preparing: "قيد التجهيز",
  ready: "جاهزة للاستلام",
  collected: "استُلمت",
  delivered: "وصلت",
  cancelled: "أُلغيت",
};

const when = (iso: string) => new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long" });
/** **رقمٌ بفواصل الآلاف** — ‎15,000 لا ‎15000 (أرقامٌ لاتينيّة) */
const num = (value: number) => digits(value.toLocaleString("en-US"));

/** **أيقونةُ القسم** — لصورة المنتج الافتراضيّة ولقسمٍ فارغ؛ من اسمه كما يكتبه المالك، و«هديّة» لما لا يُعرف */
function categoryIcon(name: string): string {
  // «هواتف» لا تحوي «هات» (قِيس على S21 ١٧/١٢: ظهرت أيقونةُ الهديّة) — فالمفردُ والجمعُ كلاهما
  if (/هاتف|هوات|جوّال|جوال|موبايل/.test(name)) return "smartphone";
  if (/سماع|إكسسوار|اكسسوار/.test(name)) return "headphones";
  if (/سيار|أدوات/.test(name)) return "directions_car";
  if (/بطاق/.test(name)) return "credit_card";
  return "redeem";
}

/** **رسمُ القسم مرسوماً هنا** على شبكة ٢٤ وخطِّ ١٫٨ (`taxo2/glyphs.ts`) — مجموعةُ الأيقونات C لا تحوي السماعةَ ولا الهاتف فكانا يُرسمان
 * نصّاً «HEADPHONES» من خطّ Material (قِيس على S21 ١٧/١٢) */
function CategoryGlyph({ kind }: { kind: string }) {
  return (
    <svg className="gp-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "smartphone" ? (
        <>
          <rect x={6.5} y={2.5} width={11} height={19} rx={3} />
          <path d="M10.5 18.5h3" />
        </>
      ) : kind === "headphones" ? (
        <>
          <path d="M4 17v-4a8 8 0 0 1 16 0v4" />
          <rect x={3.5} y={13.5} width={4.5} height={7} rx={2} />
          <rect x={16} y={13.5} width={4.5} height={7} rx={2} />
        </>
      ) : kind === "directions_car" ? (
        <>
          <path d="M4 12.5l1.8-5A2 2 0 0 1 7.7 6h8.6a2 2 0 0 1 1.9 1.5l1.8 5v5.5a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-1h-9v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 12.5h16" />
          <circle cx={7.5} cy={15} r={1} fill="currentColor" stroke="none" />
          <circle cx={16.5} cy={15} r={1} fill="currentColor" stroke="none" />
        </>
      ) : kind === "credit_card" ? (
        <>
          <rect x={2.5} y={5} width={19} height={14} rx={2} />
          <path d="M2.5 10h19M6 15h4.5" />
        </>
      ) : (
        <>
          <path d="M5 12h14v8.5H5z" />
          <rect x={3} y={8} width={18} height={4} rx={1.5} />
          <path d="M12 8v12.5M12 8C10.5 4.5 7 4.5 7 6.5S10 8 12 8zM12 8c1.5-3.5 5-3.5 5-1.5S14 8 12 8z" />
        </>
      )}
    </svg>
  );
}

export function GiftPointsT2() {
  const goBack = useGoBack(BACK);
  const [tab, setTab] = useState<Tab>("store");
  const [standing, setStanding] = useState<GiftStanding | null>(null);
  const [store, setStore] = useState<GiftStore | null>(null);
  const [orders, setOrders] = useState<GiftOrderRow[]>([]);
  const [history, setHistory] = useState<GiftHistoryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<GiftItem | null>(null);
  const [viewing, setViewing] = useState<GiftItem | null>(null);
  const [toHistory, setToHistory] = useState(0);

  const load = useCallback(() => {
    setError(null);
    Promise.all([getGiftStanding(ROLE), getGiftStore(ROLE), listMyGifts()])
      .then(([s, st, o]) => {
        setStanding(s);
        setStore(st);
        setOrders(o);
      })
      .catch((cause: Error) => setError(cause.message));
    // **السجلُّ لا يحجب المتجر** — إن تعذّر بقي المتجرُ وظهر في «نقاطي» سطرٌ يقول ذلك
    listGiftHistory()
      .then(setHistory)
      .catch(() => setHistory([]));
  }, []);
  useEffect(load, [load]);

  const inside = Boolean(picked || viewing);
  const available = store?.available ?? standing?.available ?? 0;
  const closeInside = () => {
    setPicked(null);
    setViewing(null);
  };

  return (
    // **`t2` على الجذر** (قِيس على S21 ١٧/١٢): بلاه لا رموزَ للصفحة — الألسنةُ والرقاقاتُ وصورةُ TAXO الافتراضيّة بلا لونٍ ولا حافّة
    <div className="t2 sp-page gp-page">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={inside ? closeInside : goBack}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{inside ? tr("متجر الهدايا") : tr("نقاط الهدايا")}</h1>
        {inside ? (
          <span className={`gp-head-chip ${ROLE}`}>
            <b dir="ltr">{num(available)}</b> {tr("نقطة")}
          </span>
        ) : null}
      </div>
      <div className="sp-body">
        {error ? (
          <div className="sp-card" role="alert">
            <span className="sp-hint">{error}</span>
            <button type="button" className="t2-btn" onClick={load}>
              {tr("أعد المحاولة")}
            </button>
          </div>
        ) : null}
        {!error && (!standing || !store) ? (
          <p className="sp-hint" role="status">
            {tr("جارٍ التحميل…")}
          </p>
        ) : null}
        {standing && !standing.enabled ? <p className="sp-hint">{tr("نقاط الهدايا غير متاحة في بلدك حالياً.")}</p> : null}
        {standing && standing.enabled && !inside ? (
          <Balance
            standing={standing}
            available={available}
            onHistory={() => {
              setTab("points");
              setToHistory((n) => n + 1);
            }}
          />
        ) : null}
        {standing && standing.enabled && !inside ? (
          <div className="gp-tabs" role="tablist">
            {(["store", "mine", "points"] as Tab[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={tab === key ? "gp-tab on" : "gp-tab"}
                onClick={() => setTab(key)}
              >
                {tr(key === "store" ? "المتجر" : key === "mine" ? "هداياي" : "نقاطي")}
              </button>
            ))}
          </div>
        ) : null}
        {store && store.enabled && tab === "store" && !inside ? <StoreTab store={store} onPick={setPicked} onView={setViewing} /> : null}
        {store && viewing && !picked ? (
          <ProductView
            item={viewing}
            store={store}
            onBack={() => setViewing(null)}
            onPick={(item) => {
              setViewing(null);
              setPicked(item);
            }}
          />
        ) : null}
        {store && picked ? (
          <Confirm
            item={picked}
            store={store}
            onCancel={() => setPicked(null)}
            onDone={() => {
              setPicked(null);
              setTab("mine");
              load();
            }}
          />
        ) : null}
        {tab === "mine" && !inside && standing?.enabled ? <MineTab orders={orders} onChanged={load} /> : null}
        {tab === "points" && !inside && standing?.enabled ? (
          <PointsTab standing={standing} history={history} focus={toHistory} onStore={() => setTab("store")} />
        ) : null}
      </div>
    </div>
  );
}

/** **بطاقةُ الرصيد** — فوق الألسنة دائماً: الرقم، وأقربُ هديّةٍ وكم ينقص لها، وما هو قيدَ الانتظار، ورابطُ السجلّ */
function Balance({ standing, available, onHistory }: { standing: GiftStanding; available: number; onHistory: () => void }) {
  const goal = standing.next_gift && standing.next_gift_points ? standing.next_gift_points : null;
  const short = goal !== null ? Math.max(goal - available, 0) : 0;
  const ratio = goal ? Math.min(available / goal, 1) : 0;
  return (
    <section className={`gp-hero ${ROLE}`} aria-label={tr("رصيدُ نقاطك")}>
      <div className="gp-hero-top">
        <div className="gp-hero-num">
          <span className="gp-hero-label">{tr("رصيدُ نقاطك")}</span>
          <span className="gp-hero-big" dir="ltr">
            {num(available)}
          </span>
        </div>
        <button type="button" className="gp-hero-link" onClick={onHistory}>
          {tr("سجلّ النقاط")}
          <Icon name="chevron_left" />
        </button>
      </div>
      {goal !== null && standing.next_gift ? (
        <div className="gp-goal">
          <span className="gp-goal-text">
            {short > 0
              ? tr("ينقصك {0} لتصل إلى «{1}»", { 0: countOf(short, POINTS), 1: standing.next_gift })
              : tr("رصيدُك يكفي «{0}»", { 0: standing.next_gift })}
          </span>
          <span className="gp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
            <span style={{ width: `${ratio * 100}%` }} />
          </span>
        </div>
      ) : null}
      {standing.pending > 0 ? (
        <div className="gp-hero-pending">
          <Icon name="schedule" />
          <span>
            {tr("قيدَ الانتظار {0} — تصبح جاهزةً بعد {1} أيّام من رحلتها", {
              0: countOf(standing.pending, POINTS),
              1: digits(String(standing.hold_days)),
            })}
          </span>
        </div>
      ) : null}
      {standing.frozen ? <span className="gp-warn">{tr("نقاطُك موقوفةٌ مؤقّتاً — تواصل مع الدعم")}</span> : null}
    </section>
  );
}

/** رابطُ صورة المنتج — الخلفيّةُ تعيده كاملاً، والنسبيُّ (`/api/v1/…`) يُبنى على أصل الخادم */
const imageSrc = (url: string) => (/^https?:\/\//.test(url) ? url : `${API_URL.slice(0, API_URL.length - API_PREFIX.length)}${url}`);

function itemName(item: GiftItem, store: GiftStore) {
  return item.kind === "taxo_card" && item.card_amount ? (
    <>
      {tr("بطاقة TAXO")} <span dir="ltr">{formatAmount(item.card_amount, store.currency)}</span> {currencyLabel(store.currency)}
    </>
  ) : (
    item.name
  );
}

/** **صورةُ المنتج الافتراضيّة** — أيقونةُ قسمه وعلامةُ TAXO و«الصورةُ قريباً»، لا كلمةُ TAXO وحدَها (ملاحظةُ المالك ١٧/١٢) */
function DefaultImage({ icon }: { icon: string }) {
  return (
    <span className="gp-default" aria-hidden="true">
      <span className="gp-default-mark">
        <CategoryGlyph kind={icon} />
      </span>
      <span className="gp-default-note">{tr("الصورةُ قريباً")}</span>
      <span className="gp-default-brand">TAXO</span>
    </span>
  );
}

/** **الصورةُ الكبيرةُ على بطاقة المنتج** — الأولى من صوره، أو الصورةُ الافتراضيّة؛ وعدّادُ الصور إن كانت أكثر من واحدة */
function Thumb({ item, icon }: { item: GiftItem; icon: string }) {
  const [broken, setBroken] = useState(false);
  const main = item.images[0];
  return (
    <span className="gp-thumb">
      {main && !broken ? <img src={imageSrc(main)} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} /> : <DefaultImage icon={icon} />}
      {item.images.length > 1 && !broken ? (
        <span className="gp-thumb-count" dir="ltr">
          {digits(`1/${Math.min(item.images.length, 6)}`)}
        </span>
      ) : null}
    </span>
  );
}

/** **حالةٌ واحدةٌ في كلِّ بطاقة** — «استبدل»، أو «ينقصك …» بشريط، أو «قريباً»/«نفدت»/«غير متاحة» (لا «قريباً» مرّتين) */
function ItemState({ item, available, onPick }: { item: GiftItem; available: number; onPick: (item: GiftItem) => void }) {
  if (item.state === "available" && item.points !== null) {
    const short = Math.max(item.points - available, 0);
    if (short === 0) {
      return (
        <button type="button" className="gp-act" onClick={() => onPick(item)}>
          {tr("استبدل")}
        </button>
      );
    }
    return (
      <span className="gp-short">
        <span>{tr("ينقصك {0}", { 0: num(short) })}</span>
        <span className="gp-bar small" aria-hidden="true">
          <span style={{ width: `${Math.min(available / item.points, 1) * 100}%` }} />
        </span>
      </span>
    );
  }
  return <span className="gp-act off">{stateText(item)}</span>;
}

/** **نصُّ الحالة** — ذاتُ الكميّة المحدّدة «نفدت» حين تنفد فعلاً وحدَها (قرارُ المالك ٢٠/١٢)، والتي بلا كميّةٍ «نفدت لهذا الشهر» */
function stateText(item: GiftItem): string {
  if (item.state === "soon") return tr("قريباً");
  if (item.state === "sold_out") return item.limited ? tr("نفدت") : tr("نفدت لهذا الشهر");
  return tr("غير متاحة لك");
}

/** **«بقي N» حين تقلّ الكميّة** — حافزٌ لا رقمٌ جافّ */
const FEW = 5;
function FewLeft({ item }: { item: GiftItem }) {
  if (!item.limited || item.state !== "available" || item.left <= 0 || item.left > FEW) return null;
  return <span className="gp-few">{item.left === 1 ? tr("آخرُ قطعة!") : tr("بقي {0} فقط", { 0: num(item.left) })}</span>;
}

function ProductCard({ item, store, icon, onPick, onView }: { item: GiftItem; store: GiftStore; icon: string; onPick: (item: GiftItem) => void; onView: (item: GiftItem) => void }) {
  return (
    <article className="gp-card">
      <button type="button" className="gp-card-open" onClick={() => onView(item)}>
        <Thumb item={item} icon={icon} />
        <span className="gp-card-name">{itemName(item, store)}</span>
        {item.points !== null ? (
          <span className="gp-card-points">
            <b dir="ltr">{num(item.points)}</b> {tr("نقطة")}
          </span>
        ) : null}
        <FewLeft item={item} />
      </button>
      <ItemState item={item} available={store.available} onPick={onPick} />
    </article>
  );
}

/** **بطاقةٌ لا منتجٌ عينيّ** — بطاقةُ TAXO (رصيدٌ للرحلات) وبطاقةُ اشتراك الكابتن: تُرسم بشكل بطاقةٍ حقيقيّة لا بصورةٍ «قريباً»
 * (عيبُ الفحص ١٨/١٢: بطاقةُ الاشتراك ظهرت بـ«الصورةُ قريباً») */
const isCard = (item: GiftItem) => item.kind === "taxo_card" || item.kind === "sub_card";

/** **وجهُ البطاقة**: العلامةُ ونوعُها وقيمتُها — في شريط البطاقات وفي معرض صفحة المنتج */
function CardFace({ item, store }: { item: GiftItem; store: GiftStore }) {
  return (
    <>
      <span className="gp-taxo-top">
        <span className="gp-taxo-brand">TAXO</span>
        <span className="gp-taxo-kind">{item.kind === "sub_card" ? tr("اشتراك الكابتن") : tr("رصيدٌ للرحلات")}</span>
      </span>
      <span className="gp-taxo-amount">
        {item.kind === "taxo_card" && item.card_amount ? (
          <>
            <span dir="ltr">{formatAmount(item.card_amount, store.currency)}</span> {currencyLabel(store.currency)}
          </>
        ) : (
          item.name
        )}
      </span>
    </>
  );
}

/** **بطاقةُ TAXO أو بطاقةُ الاشتراك في شريطها** — بشكل بطاقةٍ حقيقيّة: القيمةُ أو الخطّة، ونقاطُها، وحالُها */
function CardTile({ item, store, onPick, onView }: { item: GiftItem; store: GiftStore; onPick: (item: GiftItem) => void; onView: (item: GiftItem) => void }) {
  return (
    <article className="gp-taxo-card">
      <button type="button" className="gp-card-open" onClick={() => onView(item)}>
        <CardFace item={item} store={store} />
        {item.points !== null ? (
          <span className="gp-taxo-points">
            <b dir="ltr">{num(item.points)}</b> {tr("نقطة")}
          </span>
        ) : null}
        <FewLeft item={item} />
      </button>
      <ItemState item={item} available={store.available} onPick={onPick} />
    </article>
  );
}

function StoreTab({ store, onPick, onView }: { store: GiftStore; onPick: (item: GiftItem) => void; onView: (item: GiftItem) => void }) {
  const [only, setOnly] = useState<string | null>(null);
  const categories = store.categories;
  const shown = only ? categories.filter((category) => category.id === only) : categories;
  if (categories.length === 0) {
    return (
      <div className="gp-soon-box">
        <span className="gp-soon-icon">
          <CategoryGlyph kind="redeem" />
        </span>
        <span>{tr("لا هدايا في متجر بلدك بعد")}</span>
      </div>
    );
  }
  return (
    <>
      {categories.length > 1 ? (
        <div className="gp-chips" role="group" aria-label={tr("أقسام المتجر")}>
          {[{ id: null as string | null, name: tr("الكل") }, ...categories.map((category) => ({ id: category.id as string | null, name: category.name }))].map((chip) => (
            <button key={chip.id ?? "all"} type="button" aria-pressed={only === chip.id} className={only === chip.id ? `gp-chip-btn on ${ROLE}` : "gp-chip-btn"} onClick={() => setOnly(chip.id)}>
              {chip.name}
            </button>
          ))}
        </div>
      ) : null}
      {shown.map((category) => {
        const icon = categoryIcon(category.name);
        const cards = category.products.filter(isCard);
        const items = category.products.filter((item) => !isCard(item));
        return (
          <section key={category.id} className="gp-section" aria-label={category.name}>
            <h2 className="gp-section-title">{category.name}</h2>
            {category.products.length === 0 ? (
              <div className="gp-soon-box">
                <span className="gp-soon-icon">
                  <CategoryGlyph kind={icon} />
                </span>
                <span>{tr("هدايا هذا القسم قريباً")}</span>
              </div>
            ) : null}
            {cards.length ? (
              <div className="gp-strip">
                {cards.map((item) => (
                  <CardTile key={item.id} item={item} store={store} onPick={onPick} onView={onView} />
                ))}
              </div>
            ) : null}
            {items.length ? (
              // **هديّةٌ واحدةٌ في القسم تملأ عرضَه** بطاقةً أفقيّة — لا نصفُ عرضٍ فارغ بجانبها (قِيس على S21 ١٧/١٢)
              <div className={items.length === 1 ? "gp-grid one" : "gp-grid"}>
                {items.map((item) => (
                  <ProductCard key={item.id} item={item} store={store} icon={icon} onPick={onPick} onView={onView} />
                ))}
              </div>
            ) : null}
          </section>
        );
      })}
    </>
  );
}

/** **عارضُ التقريب** — بإصبعين يُقرَّب حتى ٤ أضعاف، وبإصبعٍ يُسحب المقرَّب، ونقرتان تقرّبان وتعيدان. يُغلق بزرّه. */
function Zoom({ src, onClose }: { src: string; onClose: () => void }) {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ dist: number; scale: number; x: number; y: number; px: number; py: number } | null>(null);
  const lastTap = useRef(0);
  // **الرجوعُ يغلق المكبَّرة** فتعود صفحةُ المنتج — لا يخرج من الشاشة كلِّها (`tests/overlays-back.test.ts`)
  useBackLayer(true, onClose);

  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onDown = (e: ReactPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    start.current = { dist: distance(), scale: view.scale, x: view.x, y: view.y, px: e.clientX, py: e.clientY };
    if (pointers.current.size === 1) {
      const now = Date.now();
      // ٣٢٠ لا ٢٨٠: نافذةُ أندرويد للّمسة المزدوجة ٣٠٠ (ViewConfiguration) — ٢٨٠ أسقطت لمساتٍ حقيقيّةً على S21 (١٧/١٢)
      if (now - lastTap.current < 320) setView((v) => (v.scale > 1 ? { scale: 1, x: 0, y: 0 } : { scale: 2.5, x: 0, y: 0 }));
      lastTap.current = now;
    }
  };
  const onMove = (e: ReactPointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !start.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = start.current;
    if (pointers.current.size >= 2 && s.dist > 0) {
      const scale = Math.min(4, Math.max(1, (s.scale * distance()) / s.dist));
      setView((v) => ({ ...v, scale, ...(scale === 1 ? { x: 0, y: 0 } : {}) }));
    } else if (view.scale > 1) {
      setView((v) => ({ ...v, x: s.x + (e.clientX - s.px), y: s.y + (e.clientY - s.py) }));
    }
  };
  const onUp = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    start.current = pointers.current.size ? { dist: distance(), scale: view.scale, x: view.x, y: view.y, px: e.clientX, py: e.clientY } : null;
  };

  return (
    <div className="gp-zoom" role="dialog" aria-modal="true" aria-label={tr("الصورة مكبّرة")} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <img src={src} alt="" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }} draggable={false} />
      <button type="button" className="gp-zoom-close" aria-label={tr("إغلاق")} onPointerDown={(e) => e.stopPropagation()} onClick={onClose}>
        <Icon name="close" />
      </button>
    </div>
  );
}

/** **صفحةُ المنتج** — معرضٌ بسحبٍ بين الصور (حتى ستّ) ومصغّراتٍ تحته ولمسةٍ تكبّر؛ ثمّ القسمُ والاسمُ والنقاطُ وما تعنيه لرصيدك،
 * والوصف، وزرُّ الاستبدال أو حالُه. */
function ProductView({ item, store, onBack, onPick }: { item: GiftItem; store: GiftStore; onBack: () => void; onPick: (item: GiftItem) => void }) {
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState<string | null>(null);
  const slides = useRef<HTMLDivElement>(null);
  // **رجوعُ الهاتف يعيد إلى المتجر** كزرِّ «رجوع» — لا يخرج من «نقاط الهدايا» كلِّها؛ والمكبَّرةُ فوقها تُغلق قبلها
  useBackLayer(true, onBack);
  const images = item.images.slice(0, 6);
  const category = store.categories.find((c) => c.products.some((p) => p.id === item.id));
  const icon = categoryIcon(category?.name ?? "");
  const onScroll = (e: ReactUIEvent<HTMLDivElement>) => {
    const box = e.currentTarget;
    // **في الاتجاه من اليمين** يكون `scrollLeft` سالباً — فالقيمةُ المطلقة
    setIndex(Math.round(Math.abs(box.scrollLeft) / Math.max(box.clientWidth, 1)));
  };
  const goTo = (i: number) => {
    const target = slides.current?.children[i] as HTMLElement | undefined;
    target?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    setIndex(i);
  };
  const enough = item.points !== null && item.points <= store.available;
  return (
    <>
      <div className="gp-gallery">
        {images.length ? (
          <>
            <div className="gp-slides" ref={slides} onScroll={onScroll}>
              {images.map((url, i) => (
                <button key={`${url}-${i}`} type="button" className="gp-slide" aria-label={tr("كبّر الصورة {0}", { 0: digits(String(i + 1)) })} onClick={() => setZoomed(imageSrc(url))}>
                  <img src={imageSrc(url)} alt="" decoding="async" loading={i === 0 ? "eager" : "lazy"} />
                </button>
              ))}
            </div>
            {images.length > 1 ? (
              <>
                <span className="gp-count" dir="ltr">
                  {digits(`${index + 1} / ${images.length}`)}
                </span>
                <span className="gp-dots" aria-hidden="true">
                  {images.map((url, i) => (
                    <span key={`${url}-${i}`} className={i === index ? "gp-dot on" : "gp-dot"} />
                  ))}
                </span>
              </>
            ) : null}
          </>
        ) : isCard(item) ? (
          <div className="gp-slide gp-slide-card">
            <span className="gp-taxo-card gp-card-hero">
              <CardFace item={item} store={store} />
            </span>
          </div>
        ) : (
          <div className="gp-slide">
            <DefaultImage icon={icon} />
          </div>
        )}
      </div>
      {images.length > 1 ? (
        <div className="gp-thumbs">
          {images.map((url, i) => (
            <button key={`${url}-${i}`} type="button" className={i === index ? "gp-mini on" : "gp-mini"} aria-label={tr("الصورة {0}", { 0: digits(String(i + 1)) })} onClick={() => goTo(i)}>
              <img src={imageSrc(url)} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      ) : null}
      <div className="gp-info">
        {category ? <span className="gp-info-cat">{category.name}</span> : null}
        <h2 className="gp-product-name">{itemName(item, store)}</h2>
        {item.points !== null ? (
          <span className="gp-info-points">
            <b dir="ltr">{num(item.points)}</b> {tr("نقطة")}
          </span>
        ) : null}
      </div>
      {item.state === "available" && item.points !== null ? (
        <div className="sp-card">
          <div className="gp-row">
            <span className="sp-hint">{tr("رصيدك")}</span>
            <b className="gp-num" dir="ltr">
              {num(store.available)}
            </b>
          </div>
          <span className="gp-bar small" aria-hidden="true">
            <span style={{ width: `${Math.min(store.available / Math.max(item.points, 1), 1) * 100}%` }} />
          </span>
          <span className={enough ? "gp-ok" : "sp-hint"}>
            {enough
              ? tr("يكفي رصيدُك — يبقى لك {0} بعد الاستبدال", { 0: countOf(store.available - item.points, POINTS) })
              : tr("ينقصك {0}", { 0: num(item.points - store.available) })}
          </span>
        </div>
      ) : null}
      {item.description ? (
        <div className="gp-desc">
          <h3 className="sp-label">{tr("الوصف")}</h3>
          <p className="gp-desc-text">{item.description}</p>
        </div>
      ) : null}
      {/* **السببُ لشرط التقييم وحدَه** — «نفدت لهذا الشهر» يقولها زرُّ الحالة، فلا تتكرّر (ملاحظةُ «قريباً» مرّتين) */}
      {item.reason && item.state === "not_eligible" ? <p className="sp-hint">{item.reason}</p> : null}
      <div className="sp-card gp-facts">
        {item.state === "available" && item.limited && item.left > 0 ? (
          <div className="gp-row">
            <span>{tr("المتبقّي هذا الشهر")}</span>
            <b className="gp-num" dir="ltr">
              {num(item.left)}
            </b>
          </div>
        ) : null}
        <span className="sp-hint">
          {/* **لكلِّ نوعٍ نصُّه** — بطاقةُ الاشتراك لا تُستلم من مكتب (عيبُ الفحص ١٨/١٢: ظهر نصُّ الهديّة العينيّة) */}
          {item.kind === "taxo_card"
            ? tr("رصيدُ البطاقة للرحلات فقط، ولا يُسحب نقداً. تجد رمزَها في «هداياي».")
            : item.kind === "sub_card"
              ? tr("يُضاف الاشتراكُ فوراً بعد اشتراكك الحاليّ، بلا دفع.")
              : tr("تستلمها من مكتب TAXO أو وكيلها — نُجهّزها ونخبرك حين تصبح جاهزةً للاستلام.")}
        </span>
      </div>
      {item.state === "available" && enough && item.points !== null ? (
        <button type="button" className="t2-cta sp-cta" onClick={() => onPick(item)}>
          {tr("استبدل بـ{0}", { 0: countOf(item.points, POINTS, true) })}
        </button>
      ) : (
        <span className="gp-act off big">
          {item.state === "available" && item.points !== null
            ? tr("ينقصك {0}", { 0: num(item.points - store.available) })
            : stateText(item)}
        </span>
      )}
      {zoomed ? <Zoom src={zoomed} onClose={() => setZoomed(null)} /> : null}
    </>
  );
}

const KIND: Record<string, string> = {
  ride: "رحلةٌ مكتملة",
  welcome: "نقاطُ فتح الحساب",
  referral: "دعوةُ صديق",
  package: ROLE === "captain" ? "اشتراك" : "باقة",
  redeem: "استبدالُ هديّة",
  refund: "استرجاعُ نقاط هديّةٍ أُلغيت",
  merge_loyalty: "نقاطُ الولاء المدموجة",
  expire: "انتهاءُ نقاطٍ بلا رحلات",
};

function PointsTab({ standing, history, focus, onStore }: { standing: GiftStanding; history: GiftHistoryRow[] | null; focus: number; onStore: () => void }) {
  const navigate = useNavigate();
  const log = useRef<HTMLElement>(null);
  useEffect(() => {
    if (focus) log.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focus]);
  return (
    <>
      {standing.expires_at && standing.expiring_points > 0 ? (
        <div className="sp-card gp-alert" role="status">
          <span className="sp-label">{tr("تنبيه")}</span>
          <span className="sp-hint">
            {tr("{0} تنتهي في {1} إن لم تقم برحلة — رحلةٌ واحدةٌ تحفظها كلَّها", { 0: countOf(standing.expiring_points, POINTS), 1: when(standing.expires_at) })}
          </span>
        </div>
      ) : null}
      <div className="sp-card">
        <span className="sp-label">{tr("كيف تكسب النقاط")}</span>
        <span className="sp-hint">
          {ROLE === "captain"
            ? tr("{0} عن كلِّ رحلةٍ مكتملةٍ مدفوعة", { 0: countOf(standing.captain_points_per_ride, POINTS) })
            : tr("{0} عن كلِّ رحلةٍ مكتملةٍ مدفوعة", { 0: countOf(standing.rider_points_per_ride, POINTS) })}
        </span>
        {standing.welcome_points && !standing.welcome_earned ? (
          <span className="sp-hint">{tr("{0} هديّةُ حسابك الجديد بعد أوّل رحلةٍ مدفوعة", { 0: countOf(standing.welcome_points, POINTS) })}</span>
        ) : null}
        <span className="sp-hint">{tr("{0} حين يُكمل صديقٌ دعوتَه أوّلَ رحلةٍ ناجحة", { 0: countOf(standing.referral_points, POINTS) })}</span>
        <span className="sp-hint">
          {ROLE === "captain"
            ? tr("{0} عن كلِّ اشتراكٍ تدفعه", { 0: countOf(standing.package_points, POINTS) })
            : tr("{0} عن كلِّ باقةٍ تشتريها", { 0: countOf(standing.package_points, POINTS) })}
        </span>
        <span className="sp-hint">{tr("النقاطُ لا تنتهي ما دمت تستعمل TAXO؛ تنتهي بعد {0} شهراً بلا رحلات", { 0: digits(String(standing.inactivity_months)) })}</span>
        <button type="button" className="t2-btn" onClick={onStore}>
          {tr("تصفّح متجر الهدايا")}
        </button>
      </div>
      {standing.commitment_points !== null ? (
        <div className="sp-card">
          <span className="sp-label">{tr("نقاط الالتزام")}</span>
          <span className="gp-mid" dir="ltr">
            {digits(String(standing.commitment_points))}
          </span>
          <span className="sp-hint">{tr("تبقى كما هي: تُحوَّل رصيداً لاشتراكك من صفحة الالتزام")}</span>
        </div>
      ) : null}
      {/* **«أصدقائي» انتقلت إلى «ادعُ واربح»** (قرارُ المالك ٢٢/١٢: مدخلٌ واحدٌ للدعوة) — هنا رابطٌ إليها لا قائمةٌ ثانية */}
      <div className="sp-card">
        <span className="sp-label">{tr("ادعُ واربح")}</span>
        <span className="sp-hint">
          {standing.friends.length === 0
            ? tr("ادعُ زبائنك وخذ نقاطاً عن أوّل مشوار لكلّ واحد")
            : tr("دعوتَ {0} — شوفهم وحالَهم", { 0: digits(String(standing.friends.length)) })}
        </span>
        <button type="button" className="t2-btn" onClick={() => navigate("/account/referrals")}>
          {tr("افتح ادعُ واربح")}
        </button>
      </div>
      <section className="sp-card gp-log" ref={log} aria-label={tr("سجلّ النقاط")}>
        <span className="sp-label">{tr("سجلّ النقاط")}</span>
        {history === null ? <span className="sp-hint">{tr("جارٍ التحميل…")}</span> : null}
        {history && history.length === 0 ? <span className="sp-hint">{tr("لا قيودَ في سجلّك بعد")}</span> : null}
        <ul className="gp-list">
          {(history ?? []).map((row) => (
            <li key={row.id} className="gp-log-row">
              <span className="gp-log-main">
                <span className="gp-log-kind">{tr(KIND[row.kind] ?? "تصحيح")}</span>
                <span className="sp-hint">
                  {when(row.created_at)}
                  {row.pending ? ` · ${tr("جاهزةٌ في {0}", { 0: when(row.available_at) })}` : ""}
                </span>
              </span>
              <b className={row.points < 0 ? "gp-log-pts minus" : row.pending ? "gp-log-pts wait" : "gp-log-pts"} dir="ltr">
                {row.points > 0 ? "+" : "−"}
                {num(Math.abs(row.points))}
              </b>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Confirm({ item, store, onCancel, onDone }: { item: GiftItem; store: GiftStore; onCancel: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // **رجوعُ الهاتف يلغي التأكيد** ويعيد إلى المتجر — كزرِّ «رجوع» (`tests/overlays-back.test.ts`)
  useBackLayer(true, onCancel);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await redeemGift(ROLE, item.id);
      onDone();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const after = Math.max(store.available - (item.points ?? 0), 0);
  return (
    <div className="sp-card gp-confirm">
      <span className="sp-label">{tr("تأكيد الاستبدال")}</span>
      <span className="gp-item-name">{itemName(item, store)}</span>
      <span className="sp-hint">
        {tr("تُخصم {0}، ويبقى لك {1}", { 0: countOf(item.points ?? 0, POINTS), 1: countOf(after, POINTS) })}
      </span>
      {item.kind === "taxo_card" ? <span className="sp-hint">{tr("رصيدُ البطاقة للرحلات فقط، ولا يُسحب نقداً. تجد رمزَها في «هداياي».")}</span> : null}
      {item.kind === "item" ? <span className="sp-hint">{tr("تستلمها من مكتب TAXO أو وكيلها — نُجهّزها ونخبرك حين تصبح جاهزةً للاستلام.")}</span> : null}
      {item.kind === "sub_card" ? <span className="sp-hint">{tr("يُضاف الاشتراكُ فوراً بعد اشتراكك الحاليّ، بلا دفع.")}</span> : null}
      {error ? (
        <span className="gp-warn" role="alert">
          {error}
        </span>
      ) : null}
      <button type="button" className="t2-cta sp-cta" disabled={busy} onClick={() => void go()}>
        {busy ? "…" : tr("تأكيد")}
      </button>
      <button type="button" className="t2-btn ghost" onClick={onCancel}>
        {tr("رجوع")}
      </button>
    </div>
  );
}

function MineTab({ orders, onChanged }: { orders: GiftOrderRow[]; onChanged: () => void }) {
  if (orders.length === 0) return <p className="sp-hint">{tr("لم تستبدل هديةً بعد.")}</p>;
  return (
    <>
      {orders.map((order) => (
        <GiftRow key={order.id} order={order} onChanged={onChanged} />
      ))}
    </>
  );
}

function GiftRow({ order, onChanged }: { order: GiftOrderRow; onChanged: () => void }) {
  const [code, setCode] = useState<GiftCardCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const reveal = async (): Promise<GiftCardCode | null> => {
    if (code) return code;
    try {
      const found = await getGiftCardCode(order.id);
      setCode(found);
      return found;
    } catch (cause) {
      setNote((cause as Error).message);
      return null;
    }
  };
  const charge = async () => {
    setBusy(true);
    setNote(null);
    try {
      const done = await chargeGiftCard(order.id);
      setNote(tr("شُحنت محفظتك بـ{0} {1}", { 0: formatAmount(done.amount, done.currency), 1: currencyLabel(done.currency) }));
      setCode(null);
      onChanged();
    } catch (cause) {
      setNote((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    const found = await reveal();
    if (!found) return;
    const text = tr("هديةٌ لك من TAXO: بطاقةٌ بـ{0} {1} — رمزُها {2}. اشحنها من المحفظة ← بطاقة TAXO.", {
      0: formatAmount(found.amount, found.currency),
      1: currencyLabel(found.currency),
      2: found.code,
    });
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setNote(tr("نُسخ الرمز"));
      }
    } catch {
      /* أغلق المستخدمُ نافذةَ المشاركة */
    }
  };
  return (
    <div className="sp-card">
      <div className="gp-row">
        <span className="sp-label">{order.product_name}</span>
        <span className={order.status === "cancelled" ? "gp-chip" : "gp-chip ok"}>{tr(STATUS[order.status])}</span>
      </div>
      <span className="sp-hint">
        {countOf(order.points, POINTS)} · {when(order.created_at)}
      </span>
      {order.product_kind === "taxo_card" && order.card_usable ? (
        <>
          {code ? (
            <span className="gp-code" dir="ltr">
              {code.code}
            </span>
          ) : (
            <button type="button" className="t2-btn ghost" onClick={() => void reveal()}>
              {tr("أظهر الرمز")}
            </button>
          )}
          <button type="button" className="t2-cta sp-cta" disabled={busy} onClick={() => void charge()}>
            {busy ? "…" : tr("اشحن محفظتي الآن")}
          </button>
          <button type="button" className="t2-btn" onClick={() => void share()}>
            {tr("أرسلها هديةً لصديق")}
          </button>
        </>
      ) : null}
      {order.product_kind === "taxo_card" && !order.card_usable && order.status !== "cancelled" ? (
        <span className="sp-hint">{tr("استُعملت هذه البطاقة")}</span>
      ) : null}
      {note ? <span className="sp-hint">{note}</span> : null}
    </div>
  );
}
