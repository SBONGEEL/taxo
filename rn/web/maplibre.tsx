// **خريطةُ نسخة المتصفّح** (رابطُ الآيفون، أمرُ المالك ١/١/٢٠٢٧) — مقابلُ `@maplibre/maplibre-react-native` بما تستعمله شاشاتُنا منه وحدَه، فوق
// `maplibre-gl`. **فتبقى `LiveMap` وكلُّ شاشةٍ فوقها ملفّاً واحداً للهاتفين**؛ والاستبدالُ في `metro.config.js` لمنصّة `web` وحدَها.
// المكتبةُ وملحقُ العربيّة يُخدمان من أصلنا (`vendor/`، ينسخهما `rn/tools/web-export.mjs`) ويُحمَّلان حين تُرسم أوّلُ خريطة.

import { type CSSProperties, type ReactNode, type Ref, createContext, createElement, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const BASE = process.env.EXPO_PUBLIC_TAXO_WEB_BASE ?? '';
const rules: { find: RegExp; replace: string }[] = [];

export const TransformRequestManager = {
  addUrlTransform({ find, replace }: { id?: string; find: string; replace: string }): void {
    rules.push({ find: new RegExp(find), replace });
  },
};

let library: Promise<Any> | null = null;
function load(): Promise<Any> {
  library ??= new Promise((resolve, reject) => {
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = `${BASE}/vendor/maplibre-gl.css`;
    document.head.appendChild(sheet);
    const script = document.createElement('script');
    script.src = `${BASE}/vendor/maplibre-gl.js`;
    script.onload = () => {
      const gl = (globalThis as Any).maplibregl;
      if (gl.getRTLTextPluginStatus() === 'unavailable') void gl.setRTLTextPlugin(`${BASE}/vendor/mapbox-gl-rtl-text.js`, false).catch(() => undefined);
      resolve(gl);
    };
    script.onerror = () => {
      // بلا شبكة: تُجرَّب ثانيةً مع الخريطة التالية
      library = null;
      script.remove();
      reject(new Error('maplibre'));
    };
    document.head.appendChild(script);
  });
  return library;
}

interface Held {
  gl: Any;
  map: Any;
}
const MapContext = createContext<Held | null>(null);
const SourceContext = createContext<string>('');

export interface MapRef {
  queryRenderedFeatures(box: [[number, number], [number, number]], options: { layers: string[] }): Promise<GeoJSON.Feature[]>;
}

export interface MapProps {
  ref?: Ref<MapRef>;
  style?: unknown;
  mapStyle: Any;
  children?: ReactNode;
  dragPan?: boolean;
  touchZoom?: boolean;
  doubleTapZoom?: boolean;
  onPress?: (event: { nativeEvent: { point: [number, number]; lngLat: [number, number] } }) => void;
  onDidFinishRenderingMapFully?: () => void;
  onDidFailLoadingMap?: () => void;
  onRegionDidChange?: (event: { nativeEvent: { center: [number, number]; userInteraction: boolean; zoom: number } }) => void;
  [more: string]: unknown;
}

const FILL: CSSProperties = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, direction: 'ltr' };

export function Map(props: MapProps) {
  const box = useRef<HTMLDivElement | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  /** يتبدّل مع كلِّ نمطٍ يُحمَّل — فتُعاد طبقاتُنا فوقه */
  const [epoch, setEpoch] = useState(0);
  const now = useRef(props);
  now.current = props;
  const shown = useRef<unknown>(null);

  useImperativeHandle(
    props.ref,
    () => ({
      queryRenderedFeatures: async (area, { layers }) => {
        const map = held?.map;
        if (!map) return [];
        return map.queryRenderedFeatures(area, { layers: layers.filter((id) => map.getLayer(id)) });
      },
    }),
    [held],
  );

  useEffect(() => {
    let map: Any = null;
    let gone = false;
    let watch: ResizeObserver | undefined;
    load()
      .then((gl) => {
        if (gone || !box.current) return;
        const move = now.current.dragPan !== false;
        shown.current = now.current.mapStyle;
        map = new gl.Map({
          container: box.current,
          style: now.current.mapStyle,
          attributionControl: false,
          interactive: move || now.current.touchZoom !== false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          fadeDuration: 0,
          transformRequest: (url: string) => {
            for (const rule of rules) if (rule.find.test(url)) return { url: url.replace(rule.find, rule.replace) };
            return { url };
          },
        });
        map.touchZoomRotate?.disableRotation?.();
        if (!move) map.dragPan?.disable?.();
        map.on('style.load', () => {
          if (gone) return;
          setHeld({ gl, map });
          setEpoch((value) => value + 1);
        });
        let told = false;
        map.on('idle', () => {
          if (told) return;
          told = true;
          now.current.onDidFinishRenderingMapFully?.();
        });
        // مربّعٌ سقط ليس خريطةً سقطت — الأرضُ تبقى وما وصل يُرى
        let byUser = false;
        map.on('movestart', (event: Any) => {
          byUser = Boolean(event.originalEvent);
        });
        map.on('moveend', (event: Any) => {
          const at = map.getCenter();
          now.current.onRegionDidChange?.({ nativeEvent: { center: [at.lng, at.lat], userInteraction: byUser || Boolean(event.originalEvent), zoom: map.getZoom() } });
        });
        map.on('click', (event: Any) => now.current.onPress?.({ nativeEvent: { point: [event.point.x, event.point.y], lngLat: [event.lngLat.lng, event.lngLat.lat] } }));
        watch = new ResizeObserver(() => map.resize());
        watch.observe(box.current);
      })
      .catch(() => {
        if (!gone) now.current.onDidFailLoadingMap?.();
      });
    return () => {
      gone = true;
      watch?.disconnect();
      map?.remove();
    };
  }, []);

  useEffect(() => {
    if (!held || shown.current === props.mapStyle) return;
    shown.current = props.mapStyle;
    // طبقاتُنا تُنزع أوّلاً: طبقةٌ تُضاف ونمطٌ جديدٌ لم يكتمل تُسقط الشاشة — وتعود مع `style.load`
    setHeld(null);
    held.map.setStyle(props.mapStyle, { diff: false });
  }, [held, props.mapStyle]);

  return createElement('div', { style: FILL }, createElement('div', { ref: box, style: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' } }), held ? createElement(MapContext.Provider, { value: held, key: epoch }, props.children) : null);
}

interface CameraProps {
  center?: readonly [number, number];
  zoom?: number;
  bounds?: readonly [number, number, number, number];
  padding?: { top?: number; right?: number; bottom?: number; left?: number };
  duration?: number;
  easing?: string;
}

/** أوّلُ وضعٍ بلا حركة — ثمّ حركةٌ ناعمةٌ حين يتغيّر ما طُلب */
const placed = new WeakSet<object>();
export function Camera({ center, zoom, bounds, padding, duration = 600 }: CameraProps) {
  const { map } = useContext(MapContext) as Held;
  const key = JSON.stringify([center, zoom, bounds]);
  useEffect(() => {
    const ms = placed.has(map) ? duration : 0;
    placed.add(map);
    if (bounds) map.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], { padding: { top: 0, right: 0, bottom: 0, left: 0, ...padding }, duration: ms, maxZoom: 17 });
    else if (center) map.easeTo({ center, ...(zoom === undefined ? {} : { zoom }), duration: ms });
    // القيمُ في المفتاح
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

function uriOf(asset: Any): string {
  return typeof asset === 'string' ? asset : (asset?.uri ?? asset?.default ?? '');
}

export function Images({ images }: { images: Record<string, unknown> }) {
  const { map } = useContext(MapContext) as Held;
  useEffect(() => {
    let gone = false;
    for (const [name, asset] of Object.entries(images)) {
      const image = new Image();
      image.onload = () => {
        if (gone) return;
        try {
          if (map.hasImage(name)) map.updateImage(name, image);
          else map.addImage(name, image);
        } catch {
          // مقاسٌ غيرُ مقاس السابقة
          map.removeImage(name);
          map.addImage(name, image);
        }
      };
      image.src = uriOf(asset);
    }
    return () => {
      gone = true;
    };
  }, [map, images]);
  return null;
}

export function GeoJSONSource({ id, data, children }: { id: string; data: GeoJSON.FeatureCollection; children?: ReactNode }) {
  const { map } = useContext(MapContext) as Held;
  // **في الرسم لا في أثرٍ بعده**: طبقاتُه أبناؤه وآثارُ الأبناء تسبق أثرَ الأب
  useMemo(() => {
    try {
      if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data });
    } catch {
      // النمطُ يتبدّل الآن — يُعاد كلُّه حين يكتمل
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, id]);
  useEffect(() => {
    map.getSource(id)?.setData(data);
  }, [map, id, data]);
  return createElement(SourceContext.Provider, { value: id }, children);
}

interface LayerProps {
  type: string;
  id: string;
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
  filter?: unknown;
  minzoom?: number;
  maxzoom?: number;
  beforeId?: string;
}

export function Layer({ type, id, layout = {}, paint = {}, filter, minzoom, maxzoom, beforeId }: LayerProps) {
  const { map } = useContext(MapContext) as Held;
  const source = useContext(SourceContext);
  const last = useRef<{ layout: Record<string, unknown>; paint: Record<string, unknown> } | null>(null);
  useEffect(() => {
    try {
      if (!map.getLayer(id)) {
        const layer: Any = { id, type, source, layout, paint };
        if (filter) layer.filter = filter;
        if (minzoom !== undefined) layer.minzoom = minzoom;
        if (maxzoom !== undefined) layer.maxzoom = maxzoom;
        map.addLayer(layer, beforeId && map.getLayer(beforeId) ? beforeId : undefined);
      } else if (last.current) {
        for (const [name, value] of Object.entries(paint)) if (JSON.stringify(value) !== JSON.stringify(last.current.paint[name])) map.setPaintProperty(id, name, value);
        for (const [name, value] of Object.entries(layout)) if (JSON.stringify(value) !== JSON.stringify(last.current.layout[name])) map.setLayoutProperty(id, name, value);
      }
    } catch {
      return;
    }
    last.current = { layout, paint };
  });
  return null;
}

export function Marker({ lngLat, anchor, offset, children }: { id?: string; lngLat: readonly [number, number]; anchor?: string; offset?: readonly [number, number]; children?: ReactNode }) {
  const { gl, map } = useContext(MapContext) as Held;
  const [host] = useState(() => document.createElement('div'));
  const marker = useRef<Any>(null);
  useEffect(() => {
    marker.current = new gl.Marker({ element: host, anchor, offset }).setLngLat(lngLat).addTo(map);
    return () => marker.current?.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, map, host]);
  useEffect(() => {
    marker.current?.setLngLat(lngLat);
  }, [lngLat[0], lngLat[1]]);
  return createPortal(children, host);
}

// ------------------------------------------------------------ موضعُ الهاتف
type Listener = (position: GeolocationPosition) => void;
const listeners = new Set<Listener>();
let watching: number | null = null;
const FIX = { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 } as const;

export const LocationManager = {
  addListener(listener: Listener): void {
    listeners.add(listener);
    if (watching === null && navigator.geolocation)
      watching = navigator.geolocation.watchPosition(
        (position) => listeners.forEach((each) => each(position)),
        () => undefined,
        FIX,
      );
  },
  removeListener(listener: Listener): void {
    listeners.delete(listener);
    if (listeners.size > 0 || watching === null) return;
    navigator.geolocation.clearWatch(watching);
    watching = null;
  },
  getCurrentPosition(): Promise<GeolocationPosition | undefined> {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(undefined);
      navigator.geolocation.getCurrentPosition(resolve, () => resolve(undefined), FIX);
    });
  },
  /** المتصفّحُ يسأل صاحبَه عند أوّل قراءة — و«لا» وحدَها رفض؛ وما تأخّر إذنٌ قائم */
  requestPermissions(): Promise<boolean> {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(false);
      navigator.geolocation.getCurrentPosition(
        () => resolve(true),
        (error) => resolve(error.code !== 1),
        FIX,
      );
    });
  },
};
