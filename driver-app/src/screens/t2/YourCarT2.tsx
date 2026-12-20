/** **«سيارتك» ومدخلُ متجر المركبات في رئيسيّة الكبتن** (أمرُ المالك ٢٠٢٦-١١-٢١، SPEC §١١١) — خلف `home_cars` لكلِّ دولة.
 *
 * **تحت الخريطة وزرِّ الاستقبال لا فوقهما** — في مجرى الصفحة، فلا تغطّي الخريطةَ ولا زرَّ الاتّصال ولا عرضَ رحلة (العرضُ ورقةٌ فوق الكلّ).
 *
 * * **السيارةُ سيارةُ TAXO لفئته** (`vehicles.category`) **بلون مركبته** (`vehicles.color` ← `paintFor`، وما لا يُعرف يبقى أبيض)، مع لوحتها
 *   واسمِ الفئة كما في كلِّ شاشة، **وحالِ اشتراكه من الباب الذي ترسم منه الرئيسيّةُ زرَّ الاستقبال** (`covered`)، **ومستواه** حين تكون
 *   المهامُّ مشغَّلة. ولمسُها يفتح «مركبتي».
 * * **ومركبتُه المفعَّلةُ من المتجر** إن كانت مميّزةً أو نادرةً أو أسطوريّة — **بصورتها من الخلفيّة كما هي** (النادرةُ والأسطوريّةُ يرفعها
 *   المالك ولا تُمسّ) وشارةِ ندرتها.
 * * **ومدخلُ المتجر** بمعاينةٍ من رسوم المتجر نفسِه (`GET /skins/store`، مرّةً في الجلسة)، حيث المتجرُ مشتعلٌ وحدَه.
 *
 * **لا رقمَ مخترع**: ما لم يصل لا يُرسم، ولا سعرَ هنا.
 */
import { type CSSProperties, useEffect, useState } from "react";
import { countOf, DAYS } from "@/lib/arabic-count";

import { getSkinStore } from "@/api/endpoints";
import type { Rarity, Vehicle, VehicleSkin } from "@/api/types";
import { paintFor } from "@/lib/car-paint";
import { tr } from "@/lib/i18n";
import { CATEGORY_LABEL } from "@/lib/rideFormat";
import { RARITY_LABEL, TIER_COLOR, TIER_LABEL, skinAssetUrl } from "@/lib/skins";
import { digits } from "@/lib/utils";
import { LEVEL_LABEL } from "@/screens/Missions";
import { Icon } from "@/taxo2";
import { pub } from "@/taxo2/public-url";

import "./home-kit.css";
import "./your-car.css";

/** ببصمة المجلّد (`taxo2/public-url.ts`، أمرُ المالك ٢٠/١٢ أ٦) — سيّارةٌ تُرسم من جديدٍ تُغيّر الرابط */
const car = (name: string): string => pub(`cars/${name}`);

/** **سيارةُ «سيارتك» من صنعنا** (أمرُ المالك ١٦/١٢ السادس): صُنعت في Blender بمولّدنا (`design/cars-3d/own-2026/carsmith.py`) بدلَ صورةٍ
 *  مولَّدةٍ لا تُنشر رخصتُها — **سيدانٌ واحدةٌ لكلِّ فئة**، بيضاءُ الهيكل فيلوّنها قناعُ طلائها بلون مركبة الكابتن. */
const MINE_WIDTHS = [160, 320, 640] as const;
const mineSrc = (night: boolean, w: number) => car(`mine-34-${night ? "night" : "day"}-${w}.webp`);

function PaintedCar({ color }: { color: string }) {
  const paint = paintFor("economy", color);
  return (
    <span className="yc-car" aria-hidden="true">
      {(["day", "night"] as const).map((t) => (
        <span key={t} className={t === "day" ? "yc-layer d" : "yc-layer n"}>
          <img
            src={mineSrc(t === "night", 320)}
            srcSet={MINE_WIDTHS.map((w) => `${mineSrc(t === "night", w)} ${w}w`).join(", ")}
            sizes="200px"
            alt=""
            decoding="async"
          />
          {paint ? (
            <span
              className="yc-paint"
              style={{
                background: paint,
                WebkitMaskImage: `url(${car(`mine-paint-${t}.webp`)})`,
                maskImage: `url(${car(`mine-paint-${t}.webp`)})`,
              }}
            />
          ) : null}
        </span>
      ))}
    </span>
  );
}

/** **معاينةُ المتجر مرّةً في الجلسة** — لا نداءَ مع كلِّ فتحٍ للرئيسيّة. */
let storePreview: Promise<VehicleSkin[]> | null = null;
function loadStorePreview(): Promise<VehicleSkin[]> {
  // **السياراتُ وحدَها**: التأثيراتُ صفوفٌ في المتجر نفسِه بلا رسمة (قِيس على S21 ١٧/١٢: ثلاثُ صورٍ مكسورةٍ في البطاقة) —
  // فالصفحةُ الأولى كاملةً ثمّ أوّلُ ثلاث سيارات
  storePreview ??= getSkinStore(48, 0)
    .then((store) => store.skins.filter((skin) => skin.kind !== "effect").slice(0, 3))
    .catch(() => {
      storePreview = null;
      return [];
    });
  return storePreview;
}

export function YourCarT2({
  vehicle,
  skin,
  covered,
  daysRemaining,
  ambassador = false,
  level,
  storeOn,
  onOpenVehicle,
  onOpenStore,
}: {
  vehicle: Vehicle | null;
  /** المركبةُ المفعَّلةُ من المتجر — تُرسم هنا إن لم تكن «عاديّة». */
  skin: VehicleSkin | null;
  covered: boolean;
  daysRemaining: number | null;
  /** **«سفير TAXO»** — «دائم» بدل عدّاد الأيّام */
  ambassador?: boolean;
  level: number | null;
  storeOn: boolean;
  onOpenVehicle: () => void;
  onOpenStore: () => void;
}) {
  const [preview, setPreview] = useState<VehicleSkin[]>([]);
  useEffect(() => {
    if (!storeOn) return;
    let alive = true;
    void loadStorePreview().then((skins) => {
      if (alive) setPreview(skins);
    });
    return () => {
      alive = false;
    };
  }, [storeOn]);

  // **السيارةُ المختارةُ من المتجر كما هي** (ملاحظةُ المالك ١٧/١٢): كانت تُرسم «النادرةُ فأعلى» وحدَها فوق مدينةٍ مشوّشة وعليها شارةُ الندرة
  // («أسطوريّة») بجانب فئة مركبته («اقتصادي») فيتناقضان — الآن صورتُها على أرضيّةٍ بلون فئتها، وشارةُ فئتها، ومركبتُه المسجّلة سطرٌ منفصلٌ تحتها
  const chosen = skin && skin.kind !== "effect" ? skin : null;
  const tier = chosen?.collection_tier ?? null;
  const accent = tier ? TIER_COLOR[tier] : chosen ? RARITY_COLOR[chosen.rarity] : "var(--t2-muted)";
  if (!vehicle && !storeOn) return null;
  return (
    <div className="yc">
      {vehicle ? (
        <button type="button" className="yc-card" onClick={onOpenVehicle}>
          <span className="yc-top">
            <span className="yc-title">{tr("سيارتك")}</span>
            {level !== null ? (
              <span className="yc-level">
                <Icon name="workspace_premium" fill />
                {LEVEL_LABEL[level] ?? tr("المستوى {0}", { 0: digits(String(level)) })}
              </span>
            ) : null}
            <Icon name="chevron_left" className="yc-go" />
          </span>
          <span className="yc-stage" style={{ "--yc-acc": accent } as CSSProperties}>
            <span className="yc-floor" aria-hidden="true" />
            <span className="yc-shadow" aria-hidden="true" />
            {chosen ? (
              <img className="yc-skin" src={skinAssetUrl(chosen.store_image_url)} alt="" decoding="async" />
            ) : (
              <PaintedCar color={vehicle.color} />
            )}
            <span className={chosen ? "yc-pill" : "yc-pill plain"}>
              {chosen ? (tier ? TIER_LABEL[tier] : RARITY_LABEL[chosen.rarity]) : tr("سيارة TAXO")}
            </span>
          </span>
          <span className="yc-name">{chosen ? chosen.name : tr("سيارة TAXO بلون مركبتك")}</span>
          <span className="yc-perk">
            {chosen
              ? chosen.perk ?? tr("هكذا يراك راكبك على الخريطة")
              : storeOn
                ? tr("اختر سيارةً من متجر المركبات لتظهر هنا وعلى خريطة راكبك")
                : tr("هكذا يراك راكبك على الخريطة")}
          </span>
          <span className="yc-reg">
            <span className="yc-reg-label">{tr("مركبتك المسجّلة")}</span>
            <span className="yc-reg-row">
              <span className="yc-cat">{CATEGORY_LABEL[vehicle.category] ?? vehicle.category}</span>
              <span className="yc-model">
                {vehicle.make} {vehicle.model}
              </span>
              <span className="yc-plate" dir="ltr">
                {digits(vehicle.plate_number)}
              </span>
              <span className="yc-color">{vehicle.color}</span>
            </span>
          </span>
          <span className={covered ? "yc-sub ok" : "yc-sub off"}>
            <span className="yc-dot" />
            {covered && ambassador
              ? tr("دائم · سفير TAXO")
              : covered
              ? daysRemaining !== null && daysRemaining <= 5
                ? (daysRemaining < 1 ? tr("اشتراكك ساري — ينتهي خلال أقل من يوم") : tr("اشتراكك ساري — يتبقّى {0}", { 0: countOf(daysRemaining, DAYS) }))
                : tr("اشتراكك ساري")
              : tr("لا اشتراك ساري")}
          </span>
        </button>
      ) : null}
      {storeOn ? (
        <button type="button" className="yc-store" onClick={onOpenStore}>
          <span className="yc-store-thumbs" aria-hidden="true">
            {preview.map((item) => (
              <img key={item.id} src={skinAssetUrl(item.store_image_url)} alt="" decoding="async" loading="lazy" />
            ))}
          </span>
          <span className="yc-store-text">
            <span className="yc-store-title">{tr("متجر المركبات")}</span>
            <span className="yc-store-sub">{tr("أشكالٌ جديدة لمركبتك")}</span>
          </span>
          <Icon name="chevron_left" className="yc-go" />
        </button>
      ) : null}
    </div>
  );
}

/** **لونُ الأرضيّة لما لا فئةَ له** من الكتالوج الأوّل — بألوان الندرة نفسِها في المتجر */
const RARITY_COLOR: Record<Rarity, string> = {
  common: "#9aa0a8",
  premium: "#F05A28",
  rare: "#38BDF8",
  legendary: "#F2C14E",
};
