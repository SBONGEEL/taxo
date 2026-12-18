/** **معاينةٌ حيّةٌ على خريطةٍ مصغّرة — كما سيراها الراكب** (2026-08-22).
 *
 * **ولمَ خريطةٌ حقيقيةٌ لا مربّعٌ ملوّن**: ما يُشترى هنا **علامةٌ على خريطة**،
 * ومقاسُها ٣٤ بكسلاً فوق شارعٍ رماديّ — لا رسمةٌ بعرض الشاشة. فمن يشتري
 * بالرسمة الكبيرة وحدَها يشتري شيئاً لن يراه أحدٌ بهذا الحجم قط.
 *
 * **وواحدةٌ لا شبكةٌ منها**: هذه تُبنى في **ورقة المنتج** — بطاقةٌ واحدةٌ
 * مفتوحةٌ في كلِّ لحظة. وخريطةٌ في كلِّ بطاقةٍ من عشرين تفتح عشرين محرّكَ
 * رسمٍ في هاتفٍ يعمل ساعاتٍ في سيارة، وهو ما تمنعه قاعدةُ «CSS لا حلقةُ رسم».
 *
 * **وبلا توكن: الشريطُ المائل** — نفسُ نائبِ `MapView` بحرفه، فلا شاشةَ
 * بيضاء ولا رسالةُ عطبٍ في ورقة بيع.
 *
 * **ولا تفاعلَ فيها** (`interactive: false`): معاينةٌ تُقرأ لا خريطةٌ تُقاد،
 * وإصبعٌ يسحبها داخل ورقةٍ يمنع الورقةَ من التمرير.
 */

import mapboxgl from "mapbox-gl";
import { foldedAttribution } from "@/lib/map-attribution";

// **ورقةُ الأنماط شرطٌ لا زينة** (وقع مقيساً 2026-08-27): بدونها لا يوجد
// `.mapboxgl-marker { position: absolute }`، **فتسقط العلامةُ في التدفّق
// الطبيعيِّ تحت اللوحة** — قِيست عند `y 649` والخريطةُ `y 357–505`، وحاويتُها
// `overflow:hidden` فاختفت. **والخريطةُ نفسُها تُرسم** (اللوحةُ من WebGL لا من
// CSS)، فبدا العطبُ عطبَ صورةٍ لا تصل — والصورةُ كانت تصل `200`.
//
// **وكان هذا الملفَّ الوحيدَ من خمسةِ مكوّناتِ خرائطَ بلا هذا الاستيراد** —
// والأربعةُ الأخرى تعمل، وهو ما جعل العطبَ يبدو خاصّاً بالمعاينة.
import "mapbox-gl/dist/mapbox-gl.css";

// **تشكيلُ العربية قبل إنشاء الخريطة** — للوحدة أثرٌ جانبيٌّ (تسجيلُ الملحق)
// **يقع باستيراد الاسم كما يقع بالاستيراد المجرَّد**: الوحدةُ تُقيَّم مرّةً
// عند أوّل استيرادٍ أياً كانت صيغتُه، فيسبق كلَّ `new mapboxgl.Map` هنا.
import { MAP_LANGUAGE } from "@/lib/map-rtl";
import { useEffect, useRef } from "react";

import type { VehicleSkin } from "@/api/types";
import { useMapboxToken } from "@/lib/config";
import { countryCenter } from "@/lib/country-center";
import { useSession } from "@/lib/session";
import { applyMarkerHeading, selfMarkerElement } from "@/lib/skin-marker";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const STYLE_LIGHT = "mapbox://styles/mapbox/streets-v12";
const STYLE_DARK = "mapbox://styles/mapbox/dark-v11";

/** **عاصمةُ دولة الكبتن — موضعُ معاينةٍ لا موضعُ أحد**: المعاينةُ تُفتح قبل أن يُبثّ موقعٌ أحياناً، وانتظارُ إشارةٍ يجعل
 *  ورقةَ البيع فارغةً بلا سبب. **وكانت عمّانَ لكلِّ دولة** — كبتنٌ ليبيٌّ يرى شوارعَ عمّان تحت سيارته في المتجر (أمرُ المالك
 *  ١٨/١٢ بعد الرفع ٦٧، البند ٣)؛ فالمركزُ مركزُ الدولة من `countryCenter` كخريطة الرئيسيّة، وعمّانُ احتياطٌ لدولةٍ لا مركزَ لها. */
const FALLBACK_CENTER: [number, number] = [35.9106, 31.9539];

function previewCenter(country: string | null | undefined): [number, number] {
  const c = countryCenter(country);
  return c ? [c.lng, c.lat] : FALLBACK_CENTER;
}

/** **زاويةٌ غيرُ صفريةٍ بقصد**: ٤٢° تُظهر أن المرسومةَ تدور وأن الواقعيّة
 *  ثابتة — وصفرٌ يجعل الحالين متطابقتين في المعاينة ثم يفترقان بعد الشراء. */
const PREVIEW_HEADING = 42;

export function SkinMapPreview({
  skin,
  className,
}: {
  skin: VehicleSkin;
  className?: string;
}) {
  const token = useMapboxToken();
  const { dark } = useTheme();
  const { user } = useSession();
  const center = previewCenter(user?.country_code);
  const host = useRef<HTMLDivElement | null>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const marker = useRef<mapboxgl.Marker | null>(null);
  // **السِمةُ التي رُسمت بها الخريطةُ فعلاً** — فلا يُعاد النمطُ نفسُه عند التركيب (انظر أثرَ `dark` أدناه)
  const applied = useRef<boolean | null>(null);

  useEffect(() => {
    if (!token || !host.current || map.current) return;
    mapboxgl.accessToken = token;
    map.current = new mapboxgl.Map({
      container: host.current,
      style: dark ? STYLE_DARK : STYLE_LIGHT,
      language: MAP_LANGUAGE,
      center,
      zoom: 16,
      interactive: false,
      attributionControl: false,
    });
    foldedAttribution(map.current, mapboxgl.AttributionControl);
    applied.current = dark;
    return () => {
      marker.current?.remove();
      marker.current = null;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // **النمطُ يتبدّل حين تتبدّل السِمةُ وحدَه** — لا عند التركيب: كان هذا الأثرُ يجري بعد إنشاء الخريطة بالنمط نفسِه فيعيد
  // `setStyle` والنمطُ يُحمَّل، فترمي mapbox «Cannot read properties of undefined (reading 'get')» من `getImage` إلى تقارير
  // الأعطال كلَّما فُتحت ورقةُ مركبة (قِيس ٢٠٢٦-١٠-٠٦) — والعيبُ نفسُه أصلحه وكيلُ اللوحة في خرائطها
  useEffect(() => {
    if (!map.current || applied.current === null || applied.current === dark) return;
    applied.current = dark;
    map.current.setStyle(dark ? STYLE_DARK : STYLE_LIGHT);
  }, [dark]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    marker.current?.remove();
    const element = selfMarkerElement({ skin, subscribed: true });
    applyMarkerHeading(element, PREVIEW_HEADING, skin.map_rotates);
    marker.current = new mapboxgl.Marker({ element, rotationAlignment: "map" })
      .setLngLat(center)
      .addTo(instance);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skin]);

  // **الدولةُ تصل بعد الخريطة أحياناً** (الجلسةُ تُقرأ من الخادم): تُنقل الخريطةُ والعلامةُ معاً إلى مركزها حين تتبدّل
  useEffect(() => {
    map.current?.jumpTo({ center });
    marker.current?.setLngLat(center);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center[0], center[1]]);

  if (!token) {
    return (
      <div
        className={cn(
          "relative flex items-center justify-center overflow-hidden rounded-14 border border-line bg-stripe",
          className,
        )}
      >
        <SkinOnly skin={skin} />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-14 border border-line",
        className,
      )}
    >
      <div ref={host} className="h-full w-full" />
    </div>
  );
}

/** بلا خريطةٍ تُرسم العلامةُ وحدَها **بمقاسها الحقيقيّ** — فالمقاسُ هو
 *  المقصودُ من المعاينة، لا الشارعُ تحتها. */
function SkinOnly({ skin }: { skin: VehicleSkin }) {
  const host = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const element = selfMarkerElement({ skin, subscribed: true });
    applyMarkerHeading(element, PREVIEW_HEADING, skin.map_rotates);
    node.replaceChildren(element);
  }, [skin]);
  return <div ref={host} />;
}
