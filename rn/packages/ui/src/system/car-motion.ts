// **حركةُ السيّارات على الخريطة** — قواعدُ التطبيق القديم (`taxo2/mapCars.ts` وحلقةُ التنعيم في `MapView.tsx`) لخريطةٍ أصليّة:
// الموضعُ يصل كلَّ ١٠–٤٥ ثانية، فالانتقالُ بطول الفاصل الحقيقيّ وبسرعةٍ ثابتة، **ودفعةُ الرحلة تُعاد على مسارها** لا خطّاً مستقيماً،
// والواقفةُ لا يحرّكها ضجيجُ الموقع (ستّةُ أمتار)، والمقدّمةُ باتّجاه السير لا ببوصلة هاتفٍ في اليد. **ولا مؤقّتَ والسيّاراتُ واقفة.**

import { useEffect, useRef, useState } from 'react';

import type { MapCar } from './LiveMap';

const STILL_M = 6;
const MIN_MS = 2_800;
const MAX_MS = 45_000;
/** ١٥ مرّةً في الثانية — تُقرأ حركةً متّصلةً بعرض حارة، ولا تُثقل الهاتف */
const TICK_MS = 66;
const RAD = Math.PI / 180;

interface Point {
  lat: number;
  lng: number;
}

interface Motion {
  car: MapCar;
  /** نقاطُ الطريق بأزمانها من `began` — أوّلُها الموضعُ المعروض */
  way: (Point & { at: number })[];
  began: number;
  changed: number | null;
  turn: number;
}

function meters(a: Point, b: Point): number {
  const h = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function bearing(a: Point, b: Point): number {
  const y = Math.sin((b.lng - a.lng) * RAD) * Math.cos(b.lat * RAD);
  const x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lng - a.lng) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** أين السيّارةُ الآن على طريقها، وأوصلت؟ */
export function placeAt(way: readonly (Point & { at: number })[], elapsed: number): { point: Point; from: number; done: boolean } {
  const last = way.length - 1;
  if (last <= 0 || elapsed >= way[last].at) return { point: way[last], from: Math.max(0, last - 1), done: true };
  let i = 1;
  while (i < last && way[i].at < elapsed) i += 1;
  const a = way[i - 1];
  const b = way[i];
  const r = b.at <= a.at ? 1 : Math.min(1, Math.max(0, (elapsed - a.at) / (b.at - a.at)));
  return { point: { lat: a.lat + (b.lat - a.lat) * r, lng: a.lng + (b.lng - a.lng) * r }, from: i - 1, done: false };
}

function shown(motion: Motion, now: number): { car: MapCar; done: boolean } {
  const { point, from, done } = placeAt(motion.way, now - motion.began);
  const next = motion.way[from + 1];
  if (next && meters(motion.way[from], next) >= 1) motion.turn = bearing(motion.way[from], next);
  return { car: { ...motion.car, lat: point.lat, lng: point.lng, heading: motion.turn }, done };
}

/** السيّاراتُ كما تُرسم الآن — `cars` ما وصل من الخادم */
export function useMovingCars(cars: readonly MapCar[]): readonly MapCar[] {
  const motions = useRef<Record<string, Motion>>({});
  const [drawn, setDrawn] = useState<readonly MapCar[]>(cars);
  useEffect(() => {
    const now = Date.now();
    const before = motions.current;
    const next: Record<string, Motion> = {};
    for (const car of cars) {
      const old = before[car.id];
      if (!old) {
        next[car.id] = { car, way: [{ lat: car.lat, lng: car.lng, at: 0 }], began: now, changed: null, turn: car.heading ?? 0 };
        continue;
      }
      const target = old.way[old.way.length - 1];
      const path = car.path && car.path.length > 1 ? car.path : null;
      if (path === null && meters(target, car) < STILL_M) {
        next[car.id] = { ...old, car: { ...car, lat: target.lat, lng: target.lng } };
        continue;
      }
      const here = shown(old, now).car;
      const start = { lat: here.lat, lng: here.lng, at: 0 };
      let way: Motion['way'];
      if (path !== null) {
        const span = path[0][3];
        const lead = span > 0 ? span / (path.length - 1) : 0;
        way = [start, ...path.map(([lat, lng, , ago]) => ({ lat, lng, at: lead + (span - ago) }))];
      } else {
        const gap = old.changed === null ? MIN_MS : now - old.changed;
        way = [start, { lat: car.lat, lng: car.lng, at: Math.min(MAX_MS, Math.max(MIN_MS, gap)) }];
      }
      next[car.id] = { car, way, began: now, changed: now, turn: old.turn };
    }
    motions.current = next;

    let timer: ReturnType<typeof setInterval> | null = null;
    const step = () => {
      const at = Date.now();
      const all = Object.values(motions.current).map((motion) => shown(motion, at));
      setDrawn(all.map((item) => item.car));
      if (timer !== null && all.every((item) => item.done)) {
        clearInterval(timer);
        timer = null;
      }
      return all.some((item) => !item.done);
    };
    if (step()) timer = setInterval(step, TICK_MS);
    return () => {
      if (timer !== null) clearInterval(timer);
    };
  }, [cars]);
  return drawn;
}
