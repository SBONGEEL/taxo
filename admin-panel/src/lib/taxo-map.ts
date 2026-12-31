/** **خريطةُ TAXO في اللوحة** (أمرُ المالك ٢٠٢٦-١٢-٣١) — نمطُ التطبيقين نفسُه (`open-map-style.ts`، منسوخٌ حرفاً) بفروقٍ تخصّ من يراقب:
 *
 * - **الشوارعُ تُرى في الثيمين**: كانت `#252a32` فوق أرضٍ `#13161b` — لا تُرى؛ فألوانُ اللوحة من رموزها (`--ad-map-*` في `t2/kit.css`)، ولكلِّ شارعٍ حافّة.
 * - **والأسماءُ والمعالمُ أبكر** ممّا يراها الراكب: مشرفٌ ينظر إلى رحلةٍ كاملةٍ من بعيدٍ يحتاج أن يعرف الأحياءَ والشوارع.
 *
 * **والسمةُ تُكتب على الحاوية** (`data-map`) قبل أن تُقرأ ألوانُها — فلا يسبق التبديلُ وصولَ السمة إلى الصفحة.
 */
import type { StyleSpecification } from "mapbox-gl";

import { buildOpenStyle, openTransformRequest, type OpenMapColors } from "@/lib/open-map-style";

export { openTransformRequest };

type Layer = { id: string; type: string; minzoom?: number; paint?: Record<string, unknown>; layout?: Record<string, unknown> } & Record<string, unknown>;

/** متى تظهر الأسماءُ هنا — أبكرُ من التطبيقين */
const EARLIER: Record<string, number> = { "poi-label": 13, "road-label": 11.5, "settlement-subdivision-label": 10.5, "road-minor": 11.5 };

/** **والأسماءُ أكبرُ وأكثفُ** — لوحةٌ على هاتفٍ تُقرأ من بُعد ذراع */
const LAYOUT: Record<string, Record<string, unknown>> = {
  "road-label": { "text-size": ["interpolate", ["linear"], ["zoom"], 11.5, 11, 14, 12.5, 18, 16], "symbol-spacing": 170, "text-max-angle": 45, "text-padding": 1 },
  "settlement-subdivision-label": { "text-size": ["interpolate", ["linear"], ["zoom"], 10.5, 12, 16, 16] },
  "poi-label": { "text-size": 12 },
};

export function panelStyle(host: HTMLElement, dark: boolean): StyleSpecification {
  host.dataset.map = dark ? "dark" : "light";
  const css = getComputedStyle(host);
  const color = (name: string) => css.getPropertyValue(`--ad-map-${name}`).trim();
  const colors: OpenMapColors = {
    land: color("land"),
    park: color("park"),
    water: color("water"),
    building: color("building"),
    road: color("road"),
    roadMinor: color("road-minor"),
    label: color("label"),
    labelMinor: color("label-minor"),
    halo: color("halo"),
  };
  const style = buildOpenStyle(colors, true) as { layers: Layer[] };
  const layers: Layer[] = [];
  for (const layer of style.layers) {
    const next: Layer = { ...layer, ...(EARLIER[layer.id] !== undefined ? { minzoom: EARLIER[layer.id] } : {}) };
    if (LAYOUT[layer.id]) next.layout = { ...next.layout, ...LAYOUT[layer.id] };
    if (next.type === "symbol") next.paint = { ...next.paint, "text-halo-width": 1.8 };
    if (layer.id === "road-major" || layer.id === "road-minor") {
      const { "line-width": width, "line-color": _color, ...rest } = layer.paint ?? {};
      layers.push({ ...next, id: `${layer.id}-edge`, paint: { ...rest, "line-color": color("edge"), "line-gap-width": width, "line-width": 1 } });
    }
    layers.push(next);
  }
  return { ...style, layers } as unknown as StyleSpecification;
}

/** **لونٌ من رمزٍ على الحاوية** — للخطوط التي ترسمها المكتبة (لا تقرأ `var()`). */
export function tokenColour(host: HTMLElement | null, name: string): string {
  if (!host) return "";
  return getComputedStyle(host).getPropertyValue(name).trim();
}
