// **زملاؤه حوله على خريطته** — بمنطق `screens/Home.tsx` و`components/map/MapView.tsx` في الحاليّ: خلف `driver_map_nearby_enabled`، تُقرأ كلَّ ٨
// ثوانٍ والرئيسيّةُ ظاهرةٌ وحدَها، **ولا في رحلة**. ومراجعُهم مجهَّلةٌ من الخادم، وسيّاراتُهم موحّدةٌ للجميع بلا مظهرٍ ولا تأثير.
//
// **وصداه في القائمة لا يُرسم**: الخادمُ لا يستثنيه عمداً (الحذفُ يُعرِّف موضعَه)، فأقربُ «زميلٍ» ضمن ٤٠ متراً من موضعه هو نفسُه.

import { useEffect, useRef, useState } from 'react';
import type { MapCar } from '@taxo/ui';

import { listNearbyColleagues } from '@/api/endpoints';
import type { Coordinates, NearbyDriver } from '@/api/types';
import { useFeature } from '@/lib/config';
import { metersBetween } from '@/lib/eta';

const EVERY_MS = 8_000;
const SELF_ECHO_M = 40;
const NOBODY: readonly MapCar[] = [];

export function useColleagues(country: string | undefined, active: boolean, position: Coordinates | null): readonly MapCar[] {
  const on = useFeature(country as Parameters<typeof useFeature>[0], 'driver_map_nearby_enabled');
  const [cars, setCars] = useState<readonly MapCar[]>(NOBODY);
  const at = useRef(position);
  at.current = position;
  const located = position !== null;
  useEffect(() => {
    if (!on || !active || !located) {
      setCars(NOBODY);
      return undefined;
    }
    let live = true;
    const read = () => {
      const me = at.current;
      if (!me) return;
      listNearbyColleagues(me.lat, me.lng)
        .then((list) => {
          if (live) setCars(withoutSelf(list, me));
        })
        .catch(() => undefined);
    };
    read();
    const timer = setInterval(read, EVERY_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [active, located, on]);
  return cars;
}

function withoutSelf(list: NearbyDriver[], me: Coordinates): MapCar[] {
  let echo: string | null = null;
  let nearest = SELF_ECHO_M;
  for (const driver of list) {
    const gap = metersBetween(me, driver);
    if (gap <= nearest) {
      nearest = gap;
      echo = driver.ref;
    }
  }
  return list
    .filter((driver) => driver.ref !== echo)
    .map((driver) => ({ id: driver.ref, lat: driver.lat, lng: driver.lng, heading: driver.heading, car: 'economy' as const }));
}
