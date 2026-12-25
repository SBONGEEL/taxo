/** **قائمةُ الشركات والطُّرز من الخلفية** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤).
 *
 * **اقتراحٌ لا حصر** كما كانت: ما ليس فيها يكتبه الكابتن، والخلفيّةُ تفحص التكرارَ وتضيفه إليها. وإن تعذّرت القراءةُ (شبكةٌ، خادمٌ أقدم)
 * **بقيت القائمةُ الثابتةُ القديمة** (`vehicle-options.ts`) — فلا يُرى حقلٌ بلا اقتراح.
 */
import { useEffect, useState } from "react";

import { vehicleCatalog } from "@/api/endpoints";
import type { CatalogMake, CountryCode } from "@/api/types";
import { VEHICLE_MAKES, VEHICLE_MODELS } from "@/lib/vehicle-options";

/** **ذاكرةٌ لكلِّ دولة** — الرتبُ تخصّ كباتنَ الدولة (التاسع/G)، والقائمةُ نفسُها واحدة */
const cached = new Map<string, Promise<CatalogMake[] | null>>();

function load(country: CountryCode | null | undefined): Promise<CatalogMake[] | null> {
  const key = country ?? "";
  let found = cached.get(key);
  if (!found) {
    found = vehicleCatalog(country).catch(() => {
      cached.delete(key);
      return null;
    });
    cached.set(key, found);
  }
  return found;
}

export interface VehicleSuggestions {
  /** **صفوفُ المنتقيات** (`components/vehicle/VehiclePickers`) — من الخادم، أو من القائمة الثابتة إن تعذّرت القراءة فلا يُرى منتقٍ فارغ */
  rows: CatalogMake[];
}

/** القائمةُ الثابتةُ صفوفاً — بلا رتب، ومعرّفُها اسمُها */
const FALLBACK: VehicleSuggestions = {
  rows: VEHICLE_MAKES.map((make) => ({
    id: `static-${make}`,
    name_ar: make,
    name_en: null,
    models: (VEHICLE_MODELS[make] ?? []).map((model) => ({ id: `static-${make}-${model}`, name_ar: model, name_en: null })),
  })),
};

export function useVehicleCatalog(country?: CountryCode | null): VehicleSuggestions {
  const [rows, setRows] = useState<CatalogMake[] | null>(null);
  useEffect(() => {
    let alive = true;
    void load(country).then((found) => {
      if (alive) setRows(found);
    });
    return () => {
      alive = false;
    };
  }, [country]);
  return !rows || rows.length === 0 ? FALLBACK : { rows };
}
