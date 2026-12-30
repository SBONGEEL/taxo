// **طبقاتُ الأماكن على الخريطة** — ما كان في التطبيق القديم في `lib/open-layers.ts` و`lib/map-labels.ts` ولم يُنقل مع النمط (أمرُ المالك
// ٣٠/١٢، ثانياً): أماكنُ المالك فوق الأسماء، والأماكنُ المفتوحة بأيقونة نوعها ووسم «حكومي/خاص» واسمِها المصحَّح، والمباني، والصيانةُ والطرقُ
// المغلقة. القيمُ (التكبير، الأحجام، الشفافيّة، الترتيب) حرفاً من هناك.

import { TransformRequestManager } from '@maplibre/maplibre-react-native';
import type { MapColors } from '@taxo/core';

type Json = Record<string, unknown>;

/** مكانٌ من أماكن المالك (`GET /map-places`) */
export interface OwnPlace {
  id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
}

/** مكانٌ لُمس على الخريطة — اسمُه ونوعُه وموضعُه */
export interface TappedPlace {
  name: string;
  kind: string;
  lat: number;
  lng: number;
}

/** الحيُّ مساحةٌ والشارعُ خطّ — دبّوسٌ عليهما يكذب في موضعه، فيُرسمان اسماً وحدَه */
const NO_PIN = ['neighborhood', 'street'];

const KIND: Record<string, readonly [ar: string, fr: string]> = {
  hospital: ['مستشفى', 'Hôpital'], clinic: ['عيادة', 'Clinique'], pharmacy: ['صيدلية', 'Pharmacie'], university: ['جامعة', 'Université'],
  school: ['مدرسة', 'École'], mosque: ['مسجد', 'Mosquée'], church: ['كنيسة', 'Église'], bank: ['بنك', 'Banque'],
  government: ['دائرة حكومية', 'Administration'], fuel: ['محطة وقود', 'Station-service'], restaurant: ['مطعم', 'Restaurant'],
  cafe: ['مقهى', 'Café'], hotel: ['فندق', 'Hôtel'], mall: ['مركز تسوّق', 'Centre commercial'], market: ['سوق', 'Marché'], landmark: ['معلم', 'Monument'],
  transport: ['مواصلات', 'Transport'], station: ['محطة', 'Gare'], airport: ['مطار', 'Aéroport'], shop: ['محلّ', 'Magasin'],
  neighborhood: ['حي', 'Quartier'], street: ['شارع', 'Rue'], pickup: ['نقطة انطلاق', 'Point de départ'],
};
const OWNER: Record<string, readonly [ar: string, fr: string]> = { public: ['حكومي', 'public'], private: ['خاص', 'privé'] };

const OPEN_SOURCE = 'taxo-open';
export const OPEN_PLACES = 'taxo-open-places';
export const OWN_LAYERS = ['taxo-places-icon', 'taxo-places-label', 'taxo-places-dot'];

const FONT = ['Noto Sans Regular'];
const label = (field: unknown): Json => ({
  'text-field': field,
  'text-font': FONT,
  'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10.5, 17, 12.5],
  'text-anchor': 'top',
  'text-offset': [0, 1.05],
  'text-max-width': 8,
  'text-optional': true,
});

/** اسمُ المشرف بمفتاح المكان إن وُجد، وإلا اسمُ المربّع (عربيُّه وحدَه) — ومعه «حكومي» أو «خاص» */
function placeLabel(name: unknown, fixes: Readonly<Record<string, string>>): unknown {
  const shown = Object.keys(fixes).length > 0 ? ['coalesce', ['get', ['to-string', ['get', 'k']], ['literal', fixes]], name] : name;
  return ['case', ['==', ['get', 'o'], 'public'], ['concat', shown, ' · حكومي'], ['==', ['get', 'o'], 'private'], ['concat', shown, ' · خاص'], shown];
}

/** **الأماكنُ والمباني والصيانة في النمط نفسِه** (لا مصدراً فوقه): تحت الطريق والسيّارات دائماً، وبخطّ النمط وأرقامه */
export function withPlaces(style: Json, tiles: string, colors: MapColors, name: unknown, fixes: Readonly<Record<string, string>>): Json {
  const layers = style.layers as Json[];
  const firstName = layers.findIndex((layer) => layer.type === 'symbol');
  const cut = firstName < 0 ? layers.length : firstName;
  const buildings: Json = {
    id: 'taxo-open-buildings',
    type: 'fill',
    source: OPEN_SOURCE,
    'source-layer': 'buildings',
    minzoom: 14,
    paint: { 'fill-color': colors.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0.35, 16, 0.75] },
  };
  const places: Json = {
    id: OPEN_PLACES,
    type: 'symbol',
    source: OPEN_SOURCE,
    'source-layer': 'places',
    minzoom: 12,
    // «مكان» بلا نوعٍ لا يظهر إلا قريباً جدّاً — لا يزاحم ما له نوع
    filter: ['any', ['>=', ['zoom'], 16.5], ['!=', ['get', 'c'], 'place']],
    layout: {
      'icon-image': ['concat', 'open-', ['get', 'c']],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.62, 16, 0.85],
      'symbol-sort-key': ['-', 0, ['get', 'r']],
      ...label(placeLabel(name, fixes)),
    },
    paint: { 'text-color': colors.label, 'text-halo-color': colors.halo, 'text-halo-width': 1.4 },
  };
  const works: Json = {
    id: 'taxo-open-works',
    type: 'symbol',
    source: OPEN_SOURCE,
    'source-layer': 'works',
    minzoom: 13,
    layout: { 'icon-image': ['concat', 'open-', ['get', 'k']], 'icon-size': 0.85, 'icon-allow-overlap': true, ...label(['match', ['get', 'k'], 'closed', 'طريق مغلق', 'صيانة']) },
    paint: { 'text-color': colors.route, 'text-halo-color': colors.halo, 'text-halo-width': 1.4 },
  };
  return {
    ...style,
    sources: {
      ...(style.sources as Json),
      [OPEN_SOURCE]: { type: 'vector', tiles: [tiles], minzoom: 11, maxzoom: 16, attribution: '© OpenStreetMap contributors · Overture Maps Foundation' },
    },
    layers: [...layers.slice(0, cut), buildings, ...layers.slice(cut), places, works],
  };
}

export function ownShape(places: readonly OwnPlace[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: places.map((place) => ({
      type: 'Feature',
      id: place.id,
      properties: { name: place.name, category: place.category, pin: !NO_PIN.includes(place.category) },
      geometry: { type: 'Point', coordinates: [place.lng, place.lat] },
    })),
  };
}

/** ما لُمس: اسمُه ونوعُه — و`null` لما لا اسمَ له */
export function readTapped(hit: GeoJSON.Feature | undefined, fixes: Readonly<Record<string, string>>, clean: (name: string) => string, pick: (ar: string, fr: string) => string): TappedPlace | null {
  if (!hit || hit.geometry.type !== 'Point') return null;
  const [lng, lat] = hit.geometry.coordinates;
  const data = hit.properties ?? {};
  const own = typeof data.name === 'string';
  const name = own ? String(data.name) : (fixes[String(data.k ?? '')] ?? clean(String(data.n ?? '')));
  if (name.trim() === '') return null;
  const kind = KIND[String((own ? data.category : data.c) ?? '')] ?? ['مكان', 'Lieu'];
  const owner = OWNER[String(data.o ?? '')];
  return { name: name.trim(), kind: pick(...kind) + (owner ? ` ${pick(...owner)}` : ''), lat, lng };
}

/** **أرقامُ أسماء الخريطة لاتينيّة** — نطاقُ الخطّ العربيّ وحدَه من ملفّاتنا (الأصلُ في الويب `openTransformRequest`)، وبقيّتُه من مصدره */
let digitsReady = false;
export function latinDigits(): void {
  if (digitsReady) return;
  digitsReady = true;
  TransformRequestManager.addUrlTransform({
    id: 'taxo-latin-digits',
    find: '^https://tiles\\.openfreemap\\.org/fonts/([^/]+)/1536-1791\\.pbf$',
    replace: 'https://app.tajora.ly/map-glyphs/$1/1536-1791.pbf',
  });
}
