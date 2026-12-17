/** **«نقاطُ الهدايا»** (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس) — ثلاثةُ ألسنةٍ كما في لوحة Claude Design: **«نقاطي»** (الرصيد والمعلَّق وكيف
 * تُكسب وأصدقائي وتنبيهُ الانتهاء)، و**«متجر الهدايا»** (الأقسام، و«قريباً» لما لا كميّةَ له)، و**«هداياي»** (حالُ كلِّ طلب، وبطاقةُ TAXO
 * برمزها و«اشحن محفظتي الآن» و«أرسلها هديةً لصديق»). **لا حسابَ هنا** — كلُّ رقمٍ وحالٍ من الخلفية.
 *
 * **والملفُّ نفسُه في التطبيقين** (`customer-app` و`driver-app`) — يفترقان في `ROLE` وحدَه.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, UIEvent as ReactUIEvent } from "react";

import { API_PREFIX, API_URL } from "@/api/client";
import {
  chargeGiftCard,
  getGiftCardCode,
  getGiftStanding,
  getGiftStore,
  listMyGifts,
  redeemGift,
} from "@/api/endpoints";
import type { GiftCardCode, GiftItem, GiftOrderRow, GiftRole, GiftStanding, GiftStore } from "@/api/types";
import { countOf, POINTS } from "@/lib/arabic-count";
import { useGoBack } from "@/lib/back";
import { tr } from "@/lib/i18n";
import { DISPLAY_LOCALE, currencyLabel, digits, formatAmount } from "@/lib/utils";
import { Icon } from "@/taxo2";
import "./t2.css";
import "./support.css";
import "./gift-points.css";

const ROLE: GiftRole = "captain";
const BACK = "/wallet";

type Tab = "points" | "store" | "mine";

const STATUS: Record<GiftOrderRow["status"], string> = {
  preparing: "قيد التجهيز",
  ready: "جاهزة للاستلام",
  collected: "استُلمت",
  delivered: "وصلت",
  cancelled: "أُلغيت",
};

const when = (iso: string) => new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long" });

export function GiftPointsT2() {
  const goBack = useGoBack(BACK);
  const [tab, setTab] = useState<Tab>("points");
  const [standing, setStanding] = useState<GiftStanding | null>(null);
  const [store, setStore] = useState<GiftStore | null>(null);
  const [orders, setOrders] = useState<GiftOrderRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<GiftItem | null>(null);
  const [viewing, setViewing] = useState<GiftItem | null>(null);

  const load = useCallback(() => {
    setError(null);
    Promise.all([getGiftStanding(ROLE), getGiftStore(ROLE), listMyGifts()])
      .then(([s, st, o]) => {
        setStanding(s);
        setStore(st);
        setOrders(o);
      })
      .catch((cause: Error) => setError(cause.message));
  }, []);
  useEffect(load, [load]);

  return (
    // **`t2` على الجذر** (قِيس على S21 ١٧/١٢): بلاه لا رموزَ للصفحة — الألسنةُ والرقاقاتُ وصورةُ TAXO الافتراضيّة بلا لونٍ ولا حافّة
    <div className="t2 sp-page">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={goBack}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("نقاط الهدايا")}</h1>
      </div>
      <div className="gp-tabs" role="tablist">
        {(["points", "store", "mine"] as Tab[]).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? "gp-tab on" : "gp-tab"}
            onClick={() => {
              setTab(key);
              setPicked(null);
              setViewing(null);
            }}
          >
            {tr(key === "points" ? "نقاطي" : key === "store" ? "متجر الهدايا" : "هداياي")}
          </button>
        ))}
      </div>
      <div className="sp-body">
        {error ? (
          <p className="sp-hint" role="alert">
            {error}
          </p>
        ) : null}
        {standing && !standing.enabled ? <p className="sp-hint">{tr("نقاط الهدايا غير متاحة في بلدك حالياً.")}</p> : null}
        {standing && standing.enabled && tab === "points" ? <PointsTab standing={standing} onStore={() => setTab("store")} /> : null}
        {store && store.enabled && tab === "store" && !picked && !viewing ? <StoreTab store={store} onPick={setPicked} onView={setViewing} /> : null}
        {store && tab === "store" && !picked && viewing ? (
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
        {store && tab === "store" && picked ? (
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
        {tab === "mine" ? <MineTab orders={orders} onChanged={load} /> : null}
      </div>
    </div>
  );
}

function PointsTab({ standing, onStore }: { standing: GiftStanding; onStore: () => void }) {
  return (
    <>
      <div className="sp-card gp-balance">
        <span className="sp-label">{tr("رصيدك")}</span>
        <span className="gp-big" dir="ltr">
          {digits(String(standing.available))}
        </span>
        {standing.pending > 0 ? (
          <span className="sp-hint">{tr("و{0} تصبح جاهزةً بعد {1} أيّام من رحلتها", { 0: countOf(standing.pending, POINTS), 1: digits(String(standing.hold_days)) })}</span>
        ) : null}
        {standing.frozen ? <span className="gp-warn">{tr("نقاطُك موقوفةٌ مؤقّتاً — تواصل مع الدعم")}</span> : null}
        {standing.next_gift && standing.next_gift_points !== null ? (
          <span className="sp-hint">
            {tr("ينقصك {0} لتصل إلى «{1}»", { 0: countOf(Math.max(standing.next_gift_points - standing.available, 0), POINTS), 1: standing.next_gift })}
          </span>
        ) : null}
        <button type="button" className="t2-cta sp-cta" onClick={onStore}>
          {tr("تصفّح متجر الهدايا")}
        </button>
      </div>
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
        <span className="sp-hint">{tr("{0} حين يُكمل صديقٌ دعوتَه أوّلَ رحلةٍ ناجحة", { 0: countOf(standing.referral_points, POINTS) })}</span>
        <span className="sp-hint">
          {ROLE === "captain"
            ? tr("{0} عن كلِّ اشتراكٍ تدفعه", { 0: countOf(standing.package_points, POINTS) })
            : tr("{0} عن كلِّ باقةٍ تشتريها", { 0: countOf(standing.package_points, POINTS) })}
        </span>
        <span className="sp-hint">{tr("النقاطُ لا تنتهي ما دمت تستعمل TAXO؛ تنتهي بعد {0} شهراً بلا رحلات", { 0: digits(String(standing.inactivity_months)) })}</span>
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
      <div className="sp-card">
        <span className="sp-label">{tr("أصدقائي")}</span>
        {standing.friends.length === 0 ? <span className="sp-hint">{tr("لم يقبل أحدٌ دعوتك بعد")}</span> : null}
        <ul className="gp-list">
          {standing.friends.map((friend, index) => (
            <li key={index} className="gp-row">
              <span>{friend.name}</span>
              <span className={friend.state === "rewarded" ? "gp-chip ok" : "gp-chip"}>
                {friend.state === "rewarded" ? tr("كسبتَ نقاطه") : tr("ينتظر أوّلَ رحلة")}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </>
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

/** **صورةُ TAXO الافتراضيّة** — لمنتجٍ بلا صورة (لوحةُ «صفحة منتج متجر الهدايا») */
function DefaultImage() {
  return (
    <span className="gp-default" aria-hidden="true">
      <span className="gp-default-mark">
        <Icon name="redeem" />
      </span>
      TAXO
    </span>
  );
}

/** **الصورةُ الرئيسيّة على بطاقة المنتج** — الأولى من صوره، أو صورةُ TAXO */
function Thumb({ item }: { item: GiftItem }) {
  const [broken, setBroken] = useState(false);
  const main = item.images[0];
  return (
    <span className="gp-thumb">
      {main && !broken ? <img src={imageSrc(main)} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} /> : <DefaultImage />}
    </span>
  );
}

/** **عارضُ التقريب** — بإصبعين يُقرَّب حتى ٤ أضعاف، وبإصبعٍ يُسحب المقرَّب، ونقرتان تقرّبان وتعيدان. يُغلق بزرّه. */
function Zoom({ src, onClose }: { src: string; onClose: () => void }) {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ dist: number; scale: number; x: number; y: number; px: number; py: number } | null>(null);
  const lastTap = useRef(0);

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

/** **صفحةُ المنتج** — سحبٌ بين الصور (حتى ستّ) ولمسةٌ تفتحها مكبّرة؛ ثمّ الاسمُ والوصفُ والنقاطُ وزرُّ الاستبدال أو حالُه. */
function ProductView({ item, store, onBack, onPick }: { item: GiftItem; store: GiftStore; onBack: () => void; onPick: (item: GiftItem) => void }) {
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState<string | null>(null);
  const images = item.images.slice(0, 6);
  const onScroll = (e: ReactUIEvent<HTMLDivElement>) => {
    const box = e.currentTarget;
    // **في الاتجاه من اليمين** يكون `scrollLeft` سالباً — فالقيمةُ المطلقة
    setIndex(Math.round(Math.abs(box.scrollLeft) / Math.max(box.clientWidth, 1)));
  };
  return (
    <div className="sp-card">
      <div className="gp-gallery">
        {images.length ? (
          <>
            <div className="gp-slides" onScroll={onScroll}>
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
        ) : (
          <div className="gp-slide">
            <DefaultImage />
          </div>
        )}
      </div>
      <span className="gp-product-name">{itemName(item, store)}</span>
      {item.description ? <span className="sp-hint">{item.description}</span> : null}
      {item.points !== null ? (
        <span className="gp-mid" dir="ltr">
          {digits(String(item.points))}
        </span>
      ) : null}
      {item.reason ? <span className="sp-hint">{item.reason}</span> : null}
      {item.state === "available" ? (
        <button type="button" className="t2-cta sp-cta" disabled={item.points === null || item.points > store.available} onClick={() => onPick(item)}>
          {tr("استبدل")}
        </button>
      ) : (
        <span className="gp-chip">{tr(item.state === "soon" ? "قريباً" : item.state === "sold_out" ? "نفدت لهذا الشهر" : "غير متاحة لك")}</span>
      )}
      <button type="button" className="t2-btn ghost" onClick={onBack}>
        {tr("رجوع")}
      </button>
      {zoomed ? <Zoom src={zoomed} onClose={() => setZoomed(null)} /> : null}
    </div>
  );
}

function StoreTab({ store, onPick, onView }: { store: GiftStore; onPick: (item: GiftItem) => void; onView: (item: GiftItem) => void }) {
  return (
    <>
      <div className="sp-card gp-strip">
        <span className="sp-label">{tr("رصيدك")}</span>
        <span className="gp-mid" dir="ltr">
          {digits(String(store.available))}
        </span>
      </div>
      {store.categories.map((category) => (
        <section key={category.id} className="sp-card" aria-label={category.name}>
          <div className="gp-row">
            <span className="sp-label">{category.name}</span>
            {category.soon ? <span className="gp-chip">{tr("قريباً")}</span> : null}
          </div>
          <ul className="gp-list">
            {category.products.map((item) => (
              <li key={item.id} className="gp-item">
                <button type="button" className="gp-item-open" onClick={() => onView(item)}>
                  <Thumb item={item} />
                  <span className="gp-item-main">
                    <span className="gp-item-name">{itemName(item, store)}</span>
                    {item.points !== null ? (
                      <span className="gp-points" dir="ltr">
                        {digits(String(item.points))}
                      </span>
                    ) : null}
                    {item.reason ? <span className="sp-hint">{item.reason}</span> : null}
                  </span>
                </button>
                {item.state === "available" ? (
                  <button type="button" className="t2-btn" disabled={item.points === null || item.points > store.available} onClick={() => onPick(item)}>
                    {tr("استبدل")}
                  </button>
                ) : (
                  <span className="gp-chip">{tr(item.state === "soon" ? "قريباً" : item.state === "sold_out" ? "نفدت لهذا الشهر" : "غير متاحة لك")}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function Confirm({ item, store, onCancel, onDone }: { item: GiftItem; store: GiftStore; onCancel: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      <span className="gp-item-name">
        {item.kind === "taxo_card" && item.card_amount ? (
          <>
            {tr("بطاقة TAXO")} <span dir="ltr">{formatAmount(item.card_amount, store.currency)}</span> {currencyLabel(store.currency)}
          </>
        ) : (
          item.name
        )}
      </span>
      <span className="sp-hint">
        {tr("تُخصم {0}، ويبقى لك {1}", { 0: countOf(item.points ?? 0, POINTS), 1: countOf(after, POINTS) })}
      </span>
      {item.kind === "taxo_card" ? <span className="sp-hint">{tr("رصيدُ البطاقة للرحلات فقط، ولا يُسحب نقداً. تجد رمزَها في «هداياي».")}</span> : null}
      {item.kind === "item" ? <span className="sp-hint">{tr("تستلمها من مكتب TAXO أو وكيلها — نُجهّزها ونخبرك حين تصبح جاهزةً للاستلام.")}</span> : null}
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
