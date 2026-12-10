/** **لوحةُ الإعلانات «لك اليوم»** — لوحةُ v43 المعتمدة (`AdBoard`)، في رئيسيّتَي الراكب والكبتن، **في المظهرين**.
 *
 * بطاقةٌ بيضاءُ فيها **بلاطةٌ ملوّنة** (برتقاليّةٌ ثمّ حبريّةٌ ثمّ برتقاليّةٌ خفيفة بالتناوب) بجانب العنوانِ والنصّ، وتحتها **عدّادٌ
 * و«التفاصيل» لساناً برتقاليّاً بنصٍّ داكن** حين تُفتح الشريحة؛ **وشرطاتُ القصّة في الرأس** بجانب «لك اليوم» (أهدافٌ ٤٤).
 *
 * **جلدٌ لا صندوقٌ ثانٍ**: الصفوفُ يكتبها المشرف (`GET /storefront`)، **والدورانُ كلَّ ٥ ث والسحبُ والنقرُ والجلبُ المؤجَّل وتقليلُ
 * الحركة من `PromoBanners`** كما كانت. **ولا نصَّ مؤلَّفاً مكانَ نصِّ المشرف**: العنوانُ والنصُّ ورقمُ «30%» من صفّه، وصورتُه في البلاطة
 * إن كانت له، **وإلا رقمُه الكبير أو شعارُ TAXO**. **وعرضُ الاشتراك** (للكبتن) بأرقامه كما تصل محسوبةً من الخلفية — لا حسابَ هنا.
 * **ونسخةٌ واحدةٌ في التطبيقين** (`components/home/AdBoard.tsx`)، **والرسمُ في `taxo2/primitives.css`** (`t2-ad`).
 */

import { BannerImage, isOpenable, type PromoSkin, type Slide } from "@/components/home/PromoBanners";
import { tr } from "@/lib/i18n";
import { currencyLabel, formatAmount } from "@/lib/utils";

import { Icon, Wordmark } from "@/taxo2";

/** ألوانُ البلاطة بالتناوب كما في اللوحة: برتقاليّ · حبريّ · برتقاليٌّ خفيف */
const TONES = ["accent", "ink", "soft"] as const;

function AdFace({ slide, loadImage, at }: { slide: Slide; loadImage: boolean; at: { index: number; count: number } }) {
  // **الشعارُ على البلاطة الحبريّة** كما في اللوحة — على البرتقاليّ يغيب خطُّ الـX البرتقاليّ
  const logo = slide.kind === "banner" && !slide.banner.headline;
  const tone = logo ? "ink" : TONES[at.index % TONES.length];
  const opens = isOpenable(slide);
  const counted = at.count > 1;
  let tile, kicker, title, sub;
  if (slide.kind === "offer") {
    const { offer } = slide;
    tile = <Icon name="percent" className="t2-ad-tile-ico" />;
    kicker = (
      <>
        {tr("اشتراك «")}
        {offer.plan_name}»
      </>
    );
    title = offer.name;
    sub = (
      <span className="t2-ad-price">
        <s>{formatAmount(offer.price, offer.currency)}</s>{" "}
        {offer.free ? (
          <b>{tr("مجاناً")}</b>
        ) : (
          <b>
            {formatAmount(offer.price_after, offer.currency)} {currencyLabel(offer.currency)}
          </b>
        )}
      </span>
    );
  } else {
    const { banner } = slide;
    tile = (
      <>
        {banner.headline ? (
          <span className="t2-ad-tile-big" dir="ltr">
            {banner.headline}
          </span>
        ) : (
          <Wordmark size={26} cross="var(--t2-accent)" />
        )}
        {/* **صورةُ المشرف تملأ البلاطة** إن كانت — وتحتها الرقمُ أو الشعارُ حتى تُجلب */}
        {loadImage ? <BannerImage bannerId={banner.id} className="t2-ad-tile-img" /> : null}
      </>
    );
    kicker = null;
    title = banner.title;
    sub = banner.body;
  }
  return (
    <>
      <div className="t2-ad-body">
        <div className={`t2-ad-tile ${tone}`} aria-hidden="true">
          {tile}
        </div>
        <div className="t2-ad-text">
          {kicker ? <span className="t2-ad-kicker">{kicker}</span> : null}
          <span className="t2-ad-title">{title}</span>
          {sub ? <span className="t2-ad-sub">{sub}</span> : null}
        </div>
      </div>
      {/* **ولا صفَّ فارغاً**: شريحةٌ واحدةٌ لا تُفتح تنتهي بنصّها */}
      {counted || opens ? (
        <div className="t2-ad-foot">
          <span className="t2-ad-count">{counted ? tr("{0} من {1}", { 0: at.index + 1, 1: at.count }) : null}</span>
          {opens ? (
            <span className="t2-ad-cta">
              {tr("التفاصيل")}
              <Icon name="chevron_left" />
            </span>
          ) : null}
        </div>
      ) : (
        <div className="t2-ad-end" />
      )}
    </>
  );
}

export const AD_BOARD_SKIN: PromoSkin = {
  frame: "t2-ad",
  head: (dots) => (
    <div className="t2-ad-head">
      <span className="t2-ad-head-title">{tr("لك اليوم")}</span>
      {dots}
    </div>
  ),
  face: (slide, loadImage, at) => <AdFace slide={slide} loadImage={loadImage} at={at} />,
  dots: "t2-ad-segs",
  dot: (on) => (on ? "t2-ad-seg on" : "t2-ad-seg"),
};
