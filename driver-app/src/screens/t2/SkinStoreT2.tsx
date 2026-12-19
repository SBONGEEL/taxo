/** متجرُ المركبات — TAXO 2.0 «C11» (Claude Design «Captain»)، **في الداكن المرسوم وحدَه**.
 *
 * **وجهٌ ثانٍ لا شاشةٌ ثانية**: الصفحاتُ ومراقبُ القاع والرصيدُ والشراءُ من `useSkinStoreScreen` (`screens/SkinStore.tsx`) —
 * **والمالُ يمرّ بخطواته الثلاث نفسِها**: ورقةُ المنتج (`SkinDetailSheet`) ← ورقةُ التأكيد (`BuyConfirmSheet`: السعرُ
 * ورصيدُك الآن و«لا استرداد») ← `POST` الشراء بحرفه. **وزرُّ «شراء» في الشريط يفتح ورقةَ المنتج** كما كانت البطاقةُ تفتحها.
 *
 * **والاختيارُ كما رسمته اللوحة**: الضغطُ على بطاقةٍ يختارها ولا يدفع — فتُرسم في المعاينة أعلاه **على الخريطة الحقيقية**
 * (`SkinMapPreview`)، والمعاينةُ نفسُها تفتح ورقةَ المنتج لكلِّ مركبة (المملوكةِ والمقفولةِ أيضاً)، كما كانت البطاقة.
 *
 * **والمتجرُ مقسومٌ بندرته كما هو** (عقدُ المتجر: الترتيبُ من الخلفية لا يُعاد) — والشبكةُ واحدةٌ كما رسمتها اللوحة،
 * **والمرشِّحاتُ الندرةُ بأسمائها**: تُخفي ولا ترتّب، ووصفُ الندرة (رأسُ قسمها القائم) يظهر حين يُختار مرشِّحُها.
 *
 * **وما رسمته اللوحةُ ولم يُبنَ — بعلّته** (`design/TAXO2-DESIGN-CORRECTIONS.md` §٢٧):
 * - **«شراء وتفعيل»**: **لا تفعيلَ تلقائيّ** (§٦٢-ج/٤٠) — الزرُّ «شراء»، **وبعده «فعّلها الآن» فعلٌ ثانٍ صريح** بالباب الذي يفعّل
 *   به «مركباتي» (`activateBought`). فالمالُ فعلٌ والتفعيلُ فعلٌ — ولا يقع الثاني بضغطة الأول.
 * - **«خصم الذهبي 10%» والسعرُ المشطوب «3.000»**: لا خصمَ بالمستوى في المتجر ولا حقلَ له.
 * - **«بلاتيني» على المقفولة**: اسمُ المستوى لا يصل في جواب المتجر — فالشارةُ سببُ المنع بنصّه (`BLOCKED_LABEL`).
 * - **فئاتُ «كلاسيك · فاخرة · محدودة»**: لا فئاتَ بهذه الأسماء — المرشِّحاتُ **الندرةُ بأسمائها** و«مملوكة».
 * - **رسومُ السيارات الملوّنة**: المركباتُ صورٌ يرفعها المشرف — تُرسم كما رُفعت.
 */

import { useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import type { Rarity, VehicleSkin } from "@/api/types";
import { BuyConfirmSheet } from "@/components/skins/BuyConfirmSheet";
import { SkinArt } from "@/components/skins/SkinArt";
import { SkinDetailSheet } from "@/components/skins/SkinDetailSheet";
import { SkinMapPreview } from "@/components/skins/SkinMapPreview";
import { Spinner } from "@/components/ui/Feedback";
import { CURRENCY_LABEL } from "@/lib/rideFormat";
import { useGarage } from "@/lib/garage";
import { BLOCKED_LABEL, RARITY_LABEL, RARITY_NOTE, TIER_COLOR, TIER_EFFECT, TIER_LABEL, skinAssetUrl } from "@/lib/skins";
import { DISPLAY_LOCALE, digits, formatAmount } from "@/lib/utils";
import { useSkinStoreScreen } from "@/screens/SkinStore";

import "@/taxo2";
import { FxSwatch, Icon } from "@/taxo2";
import "./t2.css"; import { tr } from "@/lib/i18n";

/** **صنفُ العرض**: فئةُ مجموعة ٢٠٢٦ إن كانت (نادرة · ممتازة · ذهبية)، وإلا الندرة — فـ«نادرة» المجموعة و«نادرة» الكتالوج مرشِّحٌ واحد
 *  باسمٍ واحد، لا مرشِّحان باسمٍ واحد (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني). */
type Kind = Rarity | "excellent" | "golden";
type Filter = "all" | "owned" | Kind;

const KIND_LABEL: Record<Kind, string> = { ...RARITY_LABEL, excellent: TIER_LABEL.excellent, golden: TIER_LABEL.golden };
const KIND_ORDER: Kind[] = ["common", "premium", "rare", "excellent", "golden", "legendary"];

function kindOf(skin: VehicleSkin): Kind {
  const tier = skin.collection_tier;
  return tier === "rare" || tier === "excellent" || tier === "golden" ? tier : skin.rarity;
}

/** **أين تُرى وكيف تتحرّك** — من `visible_before_accept` و`map_rotates` لا من الندرة (شرطُ العقد في `lib/skins`). */
function seenLine(skin: VehicleSkin): string {
  const where = skin.visible_before_accept
    ? tr("تظهر للراكب")
    : tr("تظهر لراكبك بعد قبول الرحلة");
  return `${KIND_LABEL[kindOf(skin)]} · ${where}${skin.map_rotates ? tr(" وتتحرك مع اتجاهك") : ""}`;
}

/** **سطرُ البطاقة القائمة بنصّه**: المتبقّي حين تكون الكميّةُ محدودة، ومن اقتناها — و`null` بلا حدٍّ فلا سطر. */
function stockLine(skin: VehicleSkin): string | null {
  if (skin.remaining !== null) {
    return tr("{0} · {1} اقتنوها", { 0: skin.remaining > 0 ? tr("متبقٍّ {0}", { 0: digits(String(skin.remaining)) }) : tr("نفدت الكمية"), 1: digits(
      String(skin.owners_count),
    ) });
  }
  return skin.owners_count > 0
    ? tr("{0} اقتنوها", { 0: digits(String(skin.owners_count)) })
    : null;
}

/** يُشترى أم لا — **الشرطُ نفسُه الذي يُظهر زرَّ «شراء» في ورقة المنتج** (`SkinStore.tsx`). */
function buyable(skin: VehicleSkin): boolean {
  return !(skin.owned || skin.blocked_reason || !skin.price);
}

/** **قسمان في المتجر** (أمرُ المالك ٢٠٢٦-١٢-١٦ الرابع): المركباتُ كما كانت، و«التأثيرات» يقتنيها الكابتن ويركّبها على سيارته */
type Section = "cars" | "effects";

export function SkinStoreT2Screen() {
  const s = useSkinStoreScreen();
  // **«مملوكة» تقرأ الكراجَ لا صفحةَ المتجر** (أمرُ المالك ١٩/١٢): المتجرُ يُحمَّل ٤٨ صفّاً مرتّبةً بالندرة، ويُسقط سيارةَ المؤسِّس والمتقاعدةَ
  // وغيرَ المسعّرة — فكانت «مملوكة» تقول «لا تملك مركبةً بعد» لمن يملك. والكراجُ (`GET /vehicle-skins/garage`) كلُّ ما يملكه بلا حدّ
  const g = useGarage();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>("all");
  // **«مملوكة» مرشِّحٌ فوق الندرة لا بدلٌ منها** — فـ«الكل · نادرة · ممتازة · ذهبية» تعمل داخلها أيضاً
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [section, setSection] = useState<Section>("cars");
  // **أزرارُ الفئات لا تنقص أبداً** (ملاحظةُ المالك ١٧/١٢: «الكل، عادية، مملوكة» تختفي وتعود بعد «مملوكة»): المتجرُ يُحمَّل ٤٨ صفّاً كلَّ مرّة،
  // و«مملوكة» تقصّر الشبكةَ فيبلغ مراقبُ القاع الصفحةَ التالية فتتبدّل الأزرار — فما ظهر من الفئات يبقى زرّاً لكلِّ قسمٍ حتى يُغلق المتجر
  const seenKinds = useRef<Record<Section, Set<Kind>>>({ cars: new Set(), effects: new Set() });

  // **مطفأً: رجوعٌ لا رسالةُ خطأ** — كالشاشة القائمة سواءً
  if (!s.enabled) return <Navigate to="/account" replace />;

  if (s.loading) {
    return (
      <div className="t2 t2-store t2-store-loading">
        <Spinner />
      </div>
    );
  }

  // **المفتوحةُ في ورقة المنتج** — تُقرأ مرّةً كما في الشاشة القائمة (`open`)
  const open = s.open;
  const effectsTab = section === "effects";
  // **كلُّ قسمٍ خلف مفتاح دولته** — مطفأً يقول «قريباً» كباقي الأقسام، وغيابُ الحقل (خلفيّةٌ أقدم) يُقرأ «قريباً»
  const effectsSoon = s.store?.effects_soon !== false;
  const collectionSoon = s.store?.collection_soon !== false;
  const list = s.skins.filter((skin) => (skin.kind === "effect") === effectsTab);
  // **ما يملكه في هذا القسم** — من الكراج كلِّه، وإلى أن يصل الكراجُ فما في الصفحة المحمَّلة
  const ownedList = g.garage
    ? g.garage.skins.filter((skin) => (skin.kind === "effect") === effectsTab)
    : list.filter((skin) => skin.owned);
  // **سيارتُه في وسط كلِّ معاينة تأثير** — صورتُها من فوق كما تُرى على الخريطة، وإلا سيارةُ الهوية المرسومة
  const carTop = s.activeSkin && s.activeSkin.kind !== "effect" ? skinAssetUrl(s.activeSkin.map_image_url) : null;
  const present = seenKinds.current[section];
  for (const skin of list) present.add(kindOf(skin));
  for (const skin of ownedList) present.add(kindOf(skin));
  const rarities = KIND_ORDER.filter((kind) => present.has(kind));
  const shown = (ownedOnly ? ownedList : list).filter((skin) => filter === "all" || filter === "owned" || kindOf(skin) === filter);
  // **المختارةُ من الظاهر وحدَه** (أمرُ المالك ١٩/١٢: شريطُ «6 د.أ — رصيدك لا يكفي» في «مملوكة» بلا اسمٍ ولا زرّ): كانت تُختار من
  // صفحة المتجر كلِّها فيظهر سعرُ مركبةٍ ليست على الشاشة — والمفعَّلةُ أوّلاً فالمعاينةُ تقول «هكذا يراك الراكب» صدقاً
  const selected =
    shown.find((skin) => skin.id === picked) ??
    shown.find((skin) => skin.active) ??
    shown[0] ??
    null;
  // **السيارةُ الأصليّةُ دائماً في «مملوكة»** — مفعّلةٌ حين لا مركبةَ مفعّلة، وإلا زرُّ «تفعيل» يعيدها؛ وفي «التأثيرات» تأثيرُ سيارته نفسِها
  const originalOn = effectsTab ? !g.garage?.active_effect_id : !g.garage?.active_skin_id;
  const switchTo = async (run: () => Promise<void>) => {
    setSwitching(true);
    setSwitchError(null);
    try {
      await run();
      await s.reload();
    } catch (caught) {
      setSwitchError(caught instanceof Error ? caught.message : tr("تعذّر التفعيل — حاول مرّةً أخرى"));
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="t2 t2-store">
      <div className="t2-store-scroll scr">
        <div className="t2-store-head">
          <button
            type="button"
            className="t2-store-back"
            aria-label={tr("رجوع")}
            onClick={() => s.goBack()}
          >
            <Icon name="arrow_forward" />
          </button>
          <h1 className="t2-store-title">{tr("متجر المركبات")}</h1>
          {/* **الرصيدُ في الرأس** — من يتصفّح الأسعارَ يحتاج أن يعرف ما معه */}
          {s.store ? (
            <span className="t2-store-wallet" aria-label={tr("رصيد محفظتك")}>
              <Icon name="account_balance_wallet" />
              <span className="t2-store-wallet-num" dir="ltr">
                {formatAmount(s.store.balance, s.store.currency)}
              </span>
              <span className="t2-store-wallet-cur">
                {CURRENCY_LABEL[s.store.currency]}
              </span>
            </span>
          ) : null}
        </div>

        {/* ── القسمان: المركبات والتأثيرات ── */}
        <div className="t2-store-sections" role="tablist" aria-label={tr("أقسام المتجر")}>
          {(["cars", "effects"] as Section[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={section === key}
              className={section === key ? "t2-store-section on" : "t2-store-section"}
              onClick={() => {
                setSection(key);
                setFilter("all");
                setPicked(null);
              }}
            >
              <Icon name={key === "cars" ? "directions_car" : "auto_awesome"} fill={section === key} />
              {key === "cars" ? tr("المركبات") : tr("التأثيرات")}
              {key === "effects" && effectsSoon ? <span className="t2-soon">{tr("قريباً")}</span> : null}
            </button>
          ))}
        </div>

        {effectsTab && effectsSoon ? (
          <div className="t2-empty t2-store-empty t2-store-soon">
            <FxSwatch effect="halo" carSrc={carTop} size={112} />
            <b>{tr("التأثيرات — قريباً")}</b>
            <span>{tr("تأثيراتٌ تركّبها على سيارتك ويراها راكبك بعد قبول الرحلة. تصل إلى بلدك قريباً.")}</span>
          </div>
        ) : null}
        {!effectsTab && collectionSoon ? (
          <p className="t2-store-note t2-store-soon-note">
            <span className="t2-soon">{tr("قريباً")}</span>
            {tr("مجموعة 2026 — سياراتٌ نادرة وممتازة وذهبية بتأثيراتها")}
          </p>
        ) : null}

        {selected && effectsTab ? (
          // **معاينةُ التأثير بحركته حول سيارتك** — هكذا يراه راكبُك بعد القبول
          <div className="t2-store-preview t2-store-fx-preview">
            <FxSwatch effect={selected.map_effect ?? ""} carSrc={carTop} size={150} />
            <span className="t2-store-seen">
              <Icon name="visibility" fill />
              {tr("يراه راكبك بعد قبول الرحلة")}
            </span>
            <span className="t2-store-info">
              <span className="t2-store-info-name">{selected.name}</span>
              <span className="t2-store-info-sub">{selected.perk ?? KIND_LABEL[kindOf(selected)]}</span>
            </span>
          </div>
        ) : null}

        {selected && !effectsTab ? (
          <>
            {/* **المعاينةُ تفتح ورقةَ المنتج** — صورتُها الكبيرة وتفاصيلُها، كما كانت البطاقة */}
            <button
              type="button"
              className="t2-store-preview t2-legacy"
              aria-label={tr("تفاصيل {0}", { 0: selected.name })}
              onClick={() => s.setOpen(selected)}
            >
              <SkinMapPreview skin={selected} className="t2-store-map" />
              <span className="t2-store-shade" aria-hidden="true" />
              <span className="t2-store-fade" aria-hidden="true" />
              <span className="t2-store-seen">
                <Icon name="visibility" fill />
                {tr("هكذا يراك الراكب")}
              </span>
              <span className="t2-store-info">
                <span className="t2-store-info-name">{selected.name}</span>
                <span className="t2-store-info-sub">{seenLine(selected)}</span>
              </span>
            </button>
          </>
        ) : null}

        {/* ── المرشِّحات: الكلُّ والندراتُ الحاضرةُ بأسمائها ومملوكة ── */}
        {list.length > 0 || ownedList.length > 0 ? (
          <div className="t2-store-chips" role="tablist" aria-label={tr("المركبات")}>
            {(["all", ...rarities, "owned"] as Filter[]).map((key) => {
              const on = key === "owned" ? ownedOnly : filter === key;
              return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={on}
                className={on ? "t2-store-chip on" : "t2-store-chip"}
                onClick={() => {
                  setPicked(null);
                  if (key === "owned") setOwnedOnly((was) => !was);
                  else setFilter(key);
                }}
              >
                {key === "all" || key === "owned" ? null : (
                  <span
                    className="t2-store-chip-dot"
                    aria-hidden="true"
                    style={{ background: key === "excellent" || key === "golden" || key === "rare" ? TIER_COLOR[key] : "currentColor" }}
                  />
                )}
                {key === "all"
                  ? tr("الكل")
                  : key === "owned"
                    ? tr("مملوكة")
                    : KIND_LABEL[key]}
              </button>
              );
            })}
          </div>
        ) : null}

        {s.failed ? (
          <p className="t2-note danger">
            <Icon name="error" />
            {s.failed}
          </p>
        ) : null}
        {s.done ? <p className="t2-store-done">{s.done}</p> : null}
        {s.bought && s.bought.kind === "effect" ? (
          <button
            type="button"
            className="t2-button secondary t2-store-activate"
            disabled={s.activating}
            onClick={() => void s.equipEffect(s.bought)}
          >
            <Icon name="auto_awesome" />
            {tr("ركّبه الآن")}
          </button>
        ) : s.bought ? (
          <button
            type="button"
            className="t2-button secondary t2-store-activate"
            disabled={s.activating}
            onClick={() => void s.activateBought()}
          >
            <Icon name="bolt" />
            {tr("فعّلها الآن")}
          </button>
        ) : null}
        {s.activateError ? (
          <p className="t2-note danger" role="alert">
            <Icon name="error" />
            {s.activateError}
          </p>
        ) : null}

        {list.length === 0 && !s.failed && !(effectsTab && effectsSoon) ? (
          <div className="t2-empty t2-store-empty">
            <b>{tr("لا مركبات معروضةً الآن")}</b>
            <span>{tr("يُضاف إلى المتجر من وقتٍ لآخر — عُد لاحقاً.")}</span>
          </div>
        ) : null}

        {/* **وصفُ الندرة بنصّه** — كان رأسَ قسمها في الشاشة القائمة، واللوحةُ ترسم الشبكةَ واحدةً بمرشِّحات: فيظهر حين
            يُختار مرشِّحُها، والترتيبُ ترتيبُ الخلفية (مقسوماً بندرته) لا يُعاد */}
        {filter === "excellent" || filter === "golden" ? (
          <p className="t2-store-note">{TIER_EFFECT[filter]}</p>
        ) : filter !== "all" && filter !== "owned" ? (
          <p className="t2-store-note">{RARITY_NOTE[filter]}</p>
        ) : null}

        {/* **«مملوكة» فارغةً تقول ذلك** (عيبُ الفحص ١٨/١٢: شبكةٌ فارغةٌ بلا كلمة) — ومعها الطريقُ إلى المتجر */}
        {switchError ? (
          <p className="t2-note danger" role="alert">
            <Icon name="error" />
            {switchError}
          </p>
        ) : null}

        {ownedOnly && shown.length === 0 ? (
          <div className="t2-empty t2-store-empty t2-store-owned-empty">
            <b>
              {filter !== "all"
                ? tr("لا تملك من هذه الفئة")
                : effectsTab
                  ? tr("لا تملك تأثيراً آخر بعد")
                  : tr("لا تملك مركبةً أخرى بعد")}
            </b>
            <span>
              {effectsTab
                ? tr("ما تقتنيه من التأثيرات يظهر هنا، وتركّبه على سيارتك متى شئت.")
                : tr("ما تقتنيه من المركبات يظهر هنا، وتفعّلها من هنا متى شئت.")}
            </span>
            <button
              type="button"
              className="t2-button secondary"
              onClick={() => {
                setOwnedOnly(false);
                setFilter("all");
              }}
            >
              <Icon name="shopping_bag" />
              {tr("تصفّح المتجر")}
            </button>
          </div>
        ) : null}

        <div className="t2-store-grid">
          {ownedOnly && filter === "all" ? (
            // **السيارةُ الأصليّةُ دائماً في «مملوكة»** (أمرُ المالك ١٩/١٢) — بطاقةٌ لا تُشترى ولا تُختار للمعاينة: علامتُها أو زرُّها
            <div className={`t2-store-card t2-store-original${originalOn ? " on" : ""}`}>
              <span className="t2-store-well">
                {effectsTab ? (
                  <FxSwatch effect="" carSrc={carTop} size={84} />
                ) : (
                  <Icon name="directions_car" fill />
                )}
              </span>
              <span className="t2-store-card-text">
                <span className="t2-store-card-name">{effectsTab ? tr("بلا تأثير") : tr("سيارتك الأصليّة")}</span>
                <span className="t2-store-card-kind">{effectsTab ? tr("سيارتك كما هي") : tr("سيارةُ هويّتك")}</span>
              </span>
              {originalOn ? (
                <span className="t2-store-tag ok">{effectsTab ? tr("مركَّب") : tr("مفعّلة")}</span>
              ) : (
                <button
                  type="button"
                  className="t2-store-tag t2-store-activate-chip"
                  disabled={switching}
                  onClick={() => void switchTo(effectsTab ? g.removeEffect : g.resetSkin)}
                >
                  {tr("تفعيل")}
                </button>
              )}
            </div>
          ) : null}
          {shown.map((skin) => {
            const on = selected?.id === skin.id;
            const locked = !skin.owned && skin.blocked_reason !== null;
            const stock = stockLine(skin);
            const tier = skin.collection_tier ?? null;
            return (
              <button
                key={skin.id}
                type="button"
                aria-pressed={on}
                className={`t2-store-card${on ? " on" : ""}${locked ? " locked" : ""}${tier ? " tiered" : ""}`}
                style={tier ? { borderTopColor: TIER_COLOR[tier] } : undefined}
                onClick={() => setPicked(skin.id)}
              >
                <span className="t2-store-well">
                  {skin.kind === "effect" ? (
                    <FxSwatch effect={skin.map_effect ?? ""} carSrc={carTop} size={84} />
                  ) : (
                    <SkinArt skin={skin} className="t2-store-art" />
                  )}
                </span>
                <span className="t2-store-card-text">
                  <span className="t2-store-card-name">{skin.name}</span>
                  <span className="t2-store-card-kind">
                    {KIND_LABEL[kindOf(skin)]}
                  </span>
                </span>
                {skin.perk ? <span className="t2-store-perk">{skin.perk}</span> : null}
                {skin.active ? (
                  <span className="t2-store-tag ok">{skin.kind === "effect" ? tr("مركَّب") : tr("مفعّلة")}</span>
                ) : skin.owned && ownedOnly ? (
                  // **في «مملوكة» الطريقُ إلى التفعيل** — اللمسةُ تختارها، والشريطُ السفليُّ يحمل زرَّ «تفعيل» بحرفه
                  <span className="t2-store-tag">{tr("مملوكة · فعّلها")}</span>
                ) : skin.owned ? (
                  <span className="t2-store-tag">{tr("مملوكة")}</span>
                ) : skin.price && skin.currency ? (
                  // **السعرُ دائماً** (عيبُ الفحص ١٨/١٢): «رصيدك لا يكفي» وأخواتُها سطرٌ صغيرٌ تحته لا بديلٌ عنه
                  <>
                    <span className="t2-store-price">
                      <span className="t2-store-price-num" dir="ltr">
                        {formatAmount(skin.price, skin.currency)}
                      </span>
                      <span className="t2-store-price-cur">
                        {CURRENCY_LABEL[skin.currency]}
                      </span>
                    </span>
                    {skin.blocked_reason && skin.blocked_reason !== "not_for_sale" ? (
                      <span className="t2-store-why">
                        <Icon name="lock" fill />
                        {BLOCKED_LABEL[skin.blocked_reason]}
                      </span>
                    ) : null}
                  </>
                ) : skin.blocked_reason ? (
                  <span className="t2-store-tag warn">
                    <Icon name="lock" fill />
                    {BLOCKED_LABEL[skin.blocked_reason]}
                  </span>
                ) : (
                  <span className="t2-store-card-kind">{tr("قريباً للبيع")}</span>
                )}
                {stock ? <span className="t2-store-stock">{stock}</span> : null}
                {on ? (
                  <span className="t2-store-check" aria-hidden="true">
                    <Icon name="check" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* **حارسُ القاع** — بلوغُه يطلب الصفحةَ التالية، كما في الشاشة القائمة */}
        <div
          ref={s.sentinel}
          aria-hidden="true"
          className="t2-store-sentinel"
        />
        {s.paging ? (
          <div className="t2-store-paging">
            <Spinner />
          </div>
        ) : null}

        <p className="t2-store-fine">
          {effectsTab
            ? tr("التأثيرُ زينةٌ حول سيارتك على خريطة راكبك بعد القبول — لا يغيّر أجرتك ولا أولويتَك في الطلبات.")
            : tr("المركبةُ زينةٌ على الخريطة — لا تغيّر أجرتك ولا فئةَ سيارتك ولا أولويتَك في الطلبات.")}
        </p>
      </div>

      {/* ── الشريطُ السفليّ: سعرُ المختارة وزرُّها، أو سببُ المنع بنصّه — والمملوكةُ بابُها «مركباتي» ── */}
      {selected ? (
        <div className="t2-store-bar">
          <div className="t2-store-bar-main">
            {selected.price && selected.currency && !selected.owned ? (
              <div className="t2-store-bar-price">
                <span className="t2-store-bar-num" dir="ltr">
                  {formatAmount(selected.price, selected.currency)}
                </span>
                <span className="t2-store-bar-cur">
                  {CURRENCY_LABEL[selected.currency]}
                </span>
              </div>
            ) : (
              <div className="t2-store-bar-name">{selected.name}</div>
            )}
            <div className="t2-store-bar-sub">
              {/* **اسمُها مع سعرها** (أمرُ المالك ١٩/١٢) — سعرٌ بلا اسمٍ لا يقول لأيِّ مركبةٍ هو */}
              {selected.price && selected.currency && !selected.owned ? `${selected.name} · ` : null}
              {selected.owned && selected.expires_at
                ? // **هديّةٌ لمدّة** (أمرُ المالك ١٧/١٢ «ثالثاً») — يُقال متى تنتهي، ثمّ تعود السيارةُ كما كانت
                  tr("هديّةٌ حتى {0}", { 0: digits(new Date(selected.expires_at).toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long" })) })
                : buyable(selected)
                ? tr("تُخصم من محفظتك · تملكها دائماً")
                : selected.owned && selected.kind === "effect"
                  ? selected.active
                    ? tr("مركَّبٌ على سيارتك")
                    : tr("في كراجك — ركّبه متى شئت")
                  : selected.owned
                    ? selected.active
                      ? tr("مفعّلة — هكذا يراك الراكب")
                      : tr("في كراجك — فعّلها متى شئت")
                    : selected.blocked_reason
                      ? BLOCKED_LABEL[selected.blocked_reason]
                      : tr("قريباً للبيع")}
            </div>
          </div>
          {selected.kind === "effect" && buyable(selected) ? (
            // **التأثيرُ بلا ورقة منتج** (لا صورةَ له تُكبَّر — المعاينةُ أعلاه بحركته) — فالزرُّ يفتح ورقةَ التأكيد نفسَها:
            // السعرُ ورصيدُك و«لا استرداد»، ثمّ الشراءُ بحرفه. خطوتان إلى المال كما في المركبة
            <button type="button" className="t2-store-buy" disabled={s.busy} onClick={() => s.setConfirming(selected)}>
              <Icon name="shopping_bag" fill />
              {tr("شراء")}
            </button>
          ) : selected.kind === "effect" && selected.owned ? (
            <button
              type="button"
              className="t2-store-garage"
              disabled={s.activating}
              onClick={() => void s.equipEffect(selected.active ? null : selected)}
            >
              {selected.active ? tr("انزعه") : tr("ركّبه")}
            </button>
          ) : buyable(selected) ? (
            // **يفتح ورقةَ المنتج لا التأكيد** — الخطواتُ الثلاثُ إلى المال كما هي (`SkinStore.tsx`)
            <button
              type="button"
              className="t2-store-buy"
              disabled={s.busy}
              onClick={() => s.setOpen(selected)}
            >
              <Icon name="shopping_bag" fill />
              {tr("شراء")}
            </button>
          ) : selected.owned && !selected.active ? (
            // **«تفعيل» بحرفه** (أمرُ المالك ١٩/١٢) — ببابِ «مركباتي» نفسِه (`useGarage().activate`) لا ببابٍ ثانٍ
            <button
              type="button"
              className="t2-store-buy"
              disabled={switching}
              onClick={() => void switchTo(() => g.activate(selected.id))}
            >
              <Icon name="bolt" fill />
              {tr("تفعيل")}
            </button>
          ) : selected.owned ? (
            <button
              type="button"
              className="t2-store-garage"
              onClick={() => navigate("/account/garage")}
            >
              {tr("مركباتي")}
            </button>
          ) : selected.blocked_reason === "insufficient_balance" ? (
            // **رصيدٌ لا يكفي ⇐ طريقُه** (أمرُ المالك ١٩/١٢) — المحفظةُ وخياراتُ شحنها، لا شراءَ ولا خصمَ من هنا
            <button type="button" className="t2-store-garage" onClick={() => navigate("/wallet")}>
              <Icon name="account_balance_wallet" />
              {tr("شحن المحفظة")}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* ── ورقتا المنتج والتأكيد بنفسهما وبشروطهما — بألوان الهوية عبر جسر الألوان القائمة (`.t2-legacy`) ── */}
      {open ? (
        <div className="t2-legacy t2-store-sheet">
          <SkinDetailSheet
            skin={open}
            busy={s.busy}
            onActivate={null}
            onBuy={
              open.owned || open.blocked_reason || !open.price
                ? null
                : () => s.setConfirming(open)
            }
            onClose={() => s.setOpen(null)}
          />
        </div>
      ) : null}

      {s.confirming && s.store ? (
        <div className="t2-legacy t2-store-sheet">
          <BuyConfirmSheet
            skin={s.confirming}
            balance={s.store.balance}
            currency={s.store.currency}
            busy={s.busy}
            error={s.buyError}
            onConfirm={() => void s.confirm()}
            onClose={() => {
              s.setConfirming(null);
              s.setBuyError(null);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
