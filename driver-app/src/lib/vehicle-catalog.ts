/** **قائمةُ الشركات والطُّرز من الخلفية** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤).
 *
 * **اقتراحٌ لا حصر** كما كانت: ما ليس فيها يكتبه الكابتن، والخلفيّةُ تفحص التكرارَ وتضيفه إليها. وإن تعذّرت القراءةُ (شبكةٌ، خادمٌ أقدم)
 * **بقيت القائمةُ الثابتةُ القديمة** (`vehicle-options.ts`) — فلا يُرى حقلٌ بلا اقتراح.
 */
import { useEffect, useState } from "react";

import { vehicleCatalog } from "@/api/endpoints";
import type { CatalogMake } from "@/api/types";
import { language } from "@/lib/i18n";
import { VEHICLE_MAKES, VEHICLE_MODELS } from "@/lib/vehicle-options";

let cached: Promise<CatalogMake[] | null> | null = null;

function load(): Promise<CatalogMake[] | null> {
  cached ??= vehicleCatalog().catch(() => {
    cached = null;
    return null;
  });
  return cached;
}

const label = (row: { name_ar: string; name_en: string | null }) =>
  language === "fr" ? row.name_en ?? row.name_ar : row.name_ar;

export interface VehicleSuggestions {
  makes: readonly string[];
  modelsFor: (make: string) => readonly string[];
}

const FALLBACK: VehicleSuggestions = {
  makes: VEHICLE_MAKES,
  modelsFor: (make) => VEHICLE_MODELS[make.trim()] ?? [],
};

export function useVehicleCatalog(): VehicleSuggestions {
  const [rows, setRows] = useState<CatalogMake[] | null>(null);
  useEffect(() => {
    let alive = true;
    void load().then((found) => {
      if (alive) setRows(found);
    });
    return () => {
      alive = false;
    };
  }, []);
  if (!rows || rows.length === 0) return FALLBACK;
  const fold = (text: string) => text.trim().toLowerCase();
  return {
    makes: rows.map(label),
    modelsFor: (make) => {
      const key = fold(make);
      const found = rows.find((row) => fold(row.name_ar) === key || fold(row.name_en ?? "") === key);
      return found ? found.models.map(label) : [];
    },
  };
}
