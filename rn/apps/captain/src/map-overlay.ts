// **ما فوق خريطتنا من الخادم** — منطقُ `lib/open-layers.ts` و`lib/map-labels.ts` الحاليَّين: أماكنُ المالك وتصحيحُ الأسماء (يُقرآن مرّةً كلَّ عشر
// دقائق وتتشاركهما خرائطُ التطبيق كلُّها)، والأماكنُ المفتوحة (مربّعاتُ متجهاتٍ من خادمنا)، وبلاغاتُ الطريق المؤكَّدة، والازدحامُ المجهول (كلَّ
// دقيقتين ما دامت الشاشةُ معروضة). كلٌّ خلف مفتاحه لسوق صاحب الحساب. **والأماكنُ على كلِّ خريطة** (أمرُ المالك ٣٠/١٢، ثانياً).
// والرسمُ في `@taxo/ui → LiveMap` (`overlay`).

import { useEffect, useMemo, useRef, useState } from 'react';
import type { MapOverlay, OwnPlace } from '@taxo/ui';

import { api } from '@/api/client';
import { mapPlaces, openPlacesTiles } from '@/api/endpoints';
import { arabicOnlyExpression, arabicPart } from '@/lib/arabic-name';
import { useFeature } from '@/lib/config';
import { tr } from '@/lib/i18n';

import { useAppState } from './state';

const REFRESH_MS = 120_000;
const PLACES_FRESH_MS = 600_000;
const PLACE_NAME = arabicOnlyExpression(['get', 'n']);
const NO_PLACES: readonly OwnPlace[] = [];
const NO_FIXES: Readonly<Record<string, string>> = {};

interface ReportRow {
  id: string;
  kind: string;
  lat: number;
  lng: number;
}

const REPORT_LABEL: Record<string, string> = { works: tr('صيانة'), closed: tr('طريق مغلق'), accident: tr('حادث'), jam: tr('ازدحام') };

/** قراءةٌ تتكرّر ما دامت مطلوبة — وتعذُّرُها يُبقي آخرَ ما وصل */
function useEvery<T>(path: string, on: boolean): T | null {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    if (!on) {
      setData(null);
      return undefined;
    }
    let live = true;
    const load = () => {
      api
        .get<T>(path)
        .then((answer) => {
          if (live) setData(answer);
        })
        .catch(() => undefined);
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [path, on]);
  return data;
}

/** **«طلباتُ اليوم»** (أمرُ المالك ٣٠/١٢) — `/drivers/me/demand-map`: مناطقُ بمستوىً لا عدد، و`day` يُكتب على الخريطة */
export interface DemandDay {
  day: 'today' | 'yesterday';
  heat: { lat: number; lng: number; weight: number }[];
  /** مدينتُه كاملةً — [غرب، جنوب، شرق، شمال] */
  area: [number, number, number, number];
}
interface DemandAnswer {
  day: 'today' | 'yesterday';
  cells: { lat: number; lng: number; level: number }[];
  city: { lat: number; lng: number; radius_km: number } | null;
}
const WEIGHT = [0, 0.35, 0.7, 1];
/** بلا مركزٍ مضبوطٍ لمدينته يؤطَّر حول موضعه بهذا البعد */
const AROUND_KM = 14;

function areaOf(at: { lat: number; lng: number }, km: number): DemandDay['area'] {
  const lat = km / 111.2;
  const lng = lat / Math.max(0.2, Math.cos((at.lat * Math.PI) / 180));
  return [at.lng - lng, at.lat - lat, at.lng + lng, at.lat + lat];
}

/** مطفأةً لا نداء، ومشتعلةً كلَّ دقيقة. `null` = مطفأةٌ أو لم تصل. والمنطقةُ تُحسب مرّةً عند فتحها فلا تقفز الخريطةُ مع حركته */
export function useDemandDay(on: boolean, here: { lat: number; lng: number }): DemandDay | null {
  const [data, setData] = useState<DemandDay | null>(null);
  const at = useRef(here);
  at.current = here;
  useEffect(() => {
    if (!on) {
      setData(null);
      return undefined;
    }
    let live = true;
    let area: DemandDay['area'] | null = null;
    const load = () => {
      api
        .get<DemandAnswer>('/drivers/me/demand-map')
        .then((answer) => {
          if (!live) return;
          area ??= answer.city ? areaOf(answer.city, Math.min(25, Math.max(8, answer.city.radius_km))) : areaOf(at.current, AROUND_KM);
          setData({ day: answer.day, area, heat: answer.cells.map((cell) => ({ lat: cell.lat, lng: cell.lng, weight: WEIGHT[cell.level] ?? 1 })) });
        })
        .catch(() => undefined);
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [on]);
  return data;
}

/** **قراءةٌ واحدةٌ تتشاركها الخرائط** في نافذتها — وتعذُّرُها يُبقي ما كان ولا يُحفظ جواباً، فتُعاد مع أوّل خريطةٍ بعدها */
function shared<T>(read: () => Promise<T>, none: T) {
  let kept: { key: string; at: number; value: T } | null = null;
  let asking: Promise<void> | null = null;
  return function useShared(key: string | null): T {
    const [value, setValue] = useState<T>(kept !== null && kept.key === key ? kept.value : none);
    useEffect(() => {
      if (key === null) {
        setValue(none);
        return undefined;
      }
      let live = true;
      const show = () => {
        if (live) setValue(kept !== null && kept.key === key ? kept.value : none);
      };
      show();
      if (kept !== null && kept.key === key && Date.now() - kept.at < PLACES_FRESH_MS) return undefined;
      asking ??= read()
        .then((answer) => {
          kept = { key, at: Date.now(), value: answer };
        })
        .catch(() => undefined)
        .finally(() => {
          asking = null;
        });
      void asking.then(show);
      return () => {
        live = false;
      };
    }, [key]);
    return value;
  };
}

const useOwnPlaces = shared<readonly OwnPlace[]>(
  () => mapPlaces().then((rows) => rows.map((row) => ({ id: row.id, name: row.name_ar, category: row.category, lat: row.lat, lng: row.lng }))),
  NO_PLACES,
);
const useNameFixes = shared<Readonly<Record<string, string>>>(() => api.get<Record<string, string>>('/map/name-fixes').then((data) => data ?? NO_FIXES), NO_FIXES);

/** `active`: أيُقرأ المتغيّرُ (البلاغاتُ والازدحام) الآن؟ — والأماكنُ والأسماءُ ثابتةٌ على كلِّ خريطة */
export function useMapOverlay(active: boolean): MapOverlay {
  const user = useAppState().user;
  const country = user?.country_code;
  const labels = useFeature(country, 'map_places_enabled');
  const placesOn = useFeature(country, 'map_open_places');
  const who = user ? `${user.id}:${user.country_code}` : null;
  const own = useOwnPlaces(labels ? who : null);
  const fixes = useNameFixes(placesOn ? who : null);
  const reports = useEvery<ReportRow[]>('/map/road-reports', useFeature(country, 'map_road_reports') && active);
  const traffic = useEvery<GeoJSON.FeatureCollection>('/map/traffic', useFeature(country, 'map_live_traffic') && active);
  return useMemo(
    () => ({
      placesTiles: placesOn ? openPlacesTiles() : null,
      labels,
      own,
      fixes,
      placeName: PLACE_NAME,
      cleanName: arabicPart,
      reports: (reports ?? []).map((row) => ({ id: row.id, kind: row.kind, lat: row.lat, lng: row.lng, label: REPORT_LABEL[row.kind] ?? '' })),
      traffic: traffic && Array.isArray(traffic.features) ? { type: 'FeatureCollection', features: traffic.features } : null,
    }),
    [fixes, labels, own, placesOn, reports, traffic],
  );
}
