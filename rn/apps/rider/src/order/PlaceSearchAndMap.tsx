// **لوحُ البحث ومعه خريطتُه** — لمن لا يدير `MapPick` بنفسه (المشوارُ الثابت، وتعديلُ الوجهة أثناء الرحلة): كان لوحُهما بلا «حدّد على الخريطة»،
// فمن لا يعرف البحثُ مكانَه يقف عنده (المالك ٢٩/١٢). والرئيسيّةُ تدير الاثنين في `Shell` كما كانت.

import { type ComponentProps, useState } from 'react';
import type { Coordinates } from '@/api/types';

import { MapPick } from './MapPick';
import { PlaceSearch } from './PlaceSearch';

type Props = Omit<ComponentProps<typeof PlaceSearch>, 'onPickOnMap' | 'mapInside'> & {
  /** وسطُ الخريطة حين لا موقعَ له */
  center: Coordinates;
  /** موقعُه — زرُّ «موقعي الحالي» على الخريطة */
  here?: Coordinates | null;
  /** ما يقف عليه الدبّوس — وبلاه «وجهتك» */
  target?: string;
};

export function PlaceSearchAndMap({ center, here = null, target, ...search }: Props) {
  const [map, setMap] = useState(false);
  return (
    <>
      <PlaceSearch {...search} open={search.open && !map} mapInside onPickOnMap={() => setMap(true)} />
      {search.open && map ? (
        <MapPick
          open
          start={here ?? center}
          here={here}
          target={target}
          mapToken={search.mapToken}
          onClose={() => setMap(false)}
          onSearch={() => setMap(false)}
          onPick={(place) => {
            setMap(false);
            // كترتيب لوح البحث: يُغلق أوّلاً ثمّ يختار
            search.onClose();
            search.onPick(place);
          }}
        />
      ) : null}
    </>
  );
}
