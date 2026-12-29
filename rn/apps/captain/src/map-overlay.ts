// **ما فوق خريطتنا من الخادم** — منطقُ `lib/open-layers.ts → useOpenLayers` الحاليّ: الأماكنُ المفتوحة (مربّعاتُ متجهاتٍ من خادمنا)،
// وبلاغاتُ الطريق المؤكَّدة، والازدحامُ المجهول. كلٌّ خلف مفتاحه لسوق صاحب الحساب، ويُقرأ كلَّ دقيقتين ما دامت الشاشةُ معروضة.
// والرسمُ في `@taxo/ui → LiveMap` (`overlay`).

import { useEffect, useMemo, useState } from 'react';
import type { MapOverlay } from '@taxo/ui';

import { api } from '@/api/client';
import { getHeatmap, openPlacesTiles } from '@/api/endpoints';
import { useFeature } from '@/lib/config';
import { tr } from '@/lib/i18n';

import { useAppState } from './state';

const REFRESH_MS = 120_000;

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

/** **خريطةُ الطلب** — مطفأةً لا نداء، ومشتعلةً كلَّ دقيقة (`HomeT2` الحاليّ حرفاً). `null` = مطفأةٌ أو لم تصل */
export function useDemandHeat(on: boolean): { lat: number; lng: number; weight: number }[] | null {
  const [heat, setHeat] = useState<{ lat: number; lng: number; weight: number }[] | null>(null);
  useEffect(() => {
    if (!on) {
      setHeat(null);
      return undefined;
    }
    let live = true;
    const load = () => {
      getHeatmap()
        .then((cells) => {
          if (live) setHeat(cells.map((cell) => ({ lat: cell.lat, lng: cell.lng, weight: cell.level / 3 })));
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
  return heat;
}

/** `places`: أسماءُ الأماكن — للخريطة التي يُختار منها مكان، لا لبطاقة الرئيسيّة الصغيرة */
export function useMapOverlay(active: boolean, places = false): MapOverlay {
  const country = useAppState().user?.country_code;
  const placesOn = useFeature(country, 'map_open_places') && places;
  const reports = useEvery<ReportRow[]>('/map/road-reports', useFeature(country, 'map_road_reports') && active);
  const traffic = useEvery<GeoJSON.FeatureCollection>('/map/traffic', useFeature(country, 'map_live_traffic') && active);
  return useMemo(
    () => ({
      placesTiles: placesOn ? openPlacesTiles() : null,
      reports: (reports ?? []).map((row) => ({ id: row.id, lat: row.lat, lng: row.lng, label: REPORT_LABEL[row.kind] ?? '' })),
      traffic: traffic && Array.isArray(traffic.features) ? { type: 'FeatureCollection', features: traffic.features } : null,
    }),
    [placesOn, reports, traffic],
  );
}
