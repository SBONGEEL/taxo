// **«وجهتي»** — الكابتنُ يقول إلى أين هو ذاهب فتصله الطلباتُ في اتّجاهها وحدَها. منطقُ `HomeT2.tsx` (القراءة، والوضع، والإلغاء)
// وقائمةُ `DestinationSearchT2.tsx` بنصوصهما: البحثُ خلف `places_search_v2`، والأخيرةُ تُحذف، وانقطاعُ الشبكة بـ«أعد المحاولة».
// **والحدودُ اليوميّةُ في الخادم** — لا بابَ يُرسم إن لم يبقَ استعمال. ولا يتغيّر شيءٌ في التوزيع ولا في الأجرة.
// **ما ليس هنا بعد**: «حدّد على الخريطة» — خريطةُ الرئيسيّة هنا لا تُفتح موسَّعةً.

import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius, space } from '@taxo/core';
import { Button, Field, LineIcon, Press, Sheet, SkeletonList, Txt, useUi } from '@taxo/ui';

import { type DriverDestination, clearDestination, getDestination, placeSearch, setDestination } from '@/api/endpoints';
import type { Coordinates } from '@/api/types';
import { useFeature } from '@/lib/config';
import { metersBetween } from '@/lib/eta';
import { tr } from '@/lib/i18n';
import { MIN_QUERY, SEARCH_DEBOUNCE_MS, SEARCH_V2_FLAG, browserStore, distanceLabel, forgetRecent, hiddenRecents, latestOnly, pointKey, recentPicks, rememberPick } from '@/lib/place-search';
import { DISPLAY_LOCALE, digits } from '@/lib/utils';

import { useAppState } from '../state';

interface Place {
  id: string;
  name: string;
  address: string;
  at: Coordinates;
  category: string | null;
  distance: number | null;
}

type Status = 'idle' | 'loading' | 'done' | 'empty' | 'offline';

/** `active`: الرئيسيّةُ بلا عرضٍ ولا رحلة — تُقرأ حينها، كما في الأصل */
export function Destination({ active, position }: { active: boolean; position: Coordinates | null }) {
  const ui = useUi();
  const { user } = useAppState();
  const searchOn = useFeature(user?.country_code, SEARCH_V2_FLAG);
  const [dest, setDest] = useState<DriverDestination | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!active) {
      setOpen(false);
      return;
    }
    getDestination()
      .then(setDest)
      .catch(() => undefined);
  }, [active]);

  const choose = (place: Place) => {
    setError(null);
    setDestination({ lat: place.at.lat, lng: place.at.lng, label: place.name })
      .then((next) => {
        setDest(next);
        setOpen(false);
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : tr('تعذّر الحفظ')));
  };
  const drop = async () => {
    try {
      await clearDestination();
      setDest(await getDestination());
    } catch {
      // تبقى كما هي — والخادمُ ينهيها في موعدها
    }
  };

  if (!active || !dest) return null;
  const row = [styles.row, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  if (dest.lat !== null) {
    const until = dest.expires_at ? digits(new Date(dest.expires_at).toLocaleTimeString(DISPLAY_LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })) : null;
    return (
      <View style={row} testID="home-destination">
        <LineIcon name="flag" size={22} color={ui.c.accent} />
        <View style={styles.main}>
          <Txt v="bodyStrong" numberOfLines={1}>
            {tr('وجهتي: {0}', { 0: dest.label ?? '' })}
          </Txt>
          <Txt v="label" color={ui.c.muted}>
            {until ? tr('تصلك الطلبات في اتّجاهها وحدها حتى {0}', { 0: until }) : tr('تصلك الطلبات في اتّجاهها وحدها')}
          </Txt>
        </View>
        <Press testID="home-destination-clear" label={tr('إلغاء وجهتي')} onPress={drop} style={[styles.close, { backgroundColor: ui.c.sunken }]}>
          <LineIcon name="close" size={18} />
        </Press>
      </View>
    );
  }
  if (!searchOn || dest.daily_uses <= 0 || dest.uses_left <= 0) return null;
  return (
    <>
      <Press testID="home-destination-open" label={tr('ابحث عن وجهتك')} onPress={() => setOpen(true)} style={row}>
        <LineIcon name="flag" size={22} color={ui.c.accent} />
        <Txt v="bodyStrong" style={styles.main} numberOfLines={1}>
          {tr('ابحث عن وجهتك')}
        </Txt>
        <LineIcon name="forward" size={18} color={ui.c.muted} />
      </Press>
      <Sheet open={open} onClose={() => setOpen(false)} title={tr('ابحث عن وجهتك')} testID="destination-sheet" scroll>
        {open ? <Search userId={user?.id ?? null} position={position} error={error} onChoose={choose} /> : null}
      </Sheet>
    </>
  );
}

function Search({ userId, position, error, onChoose }: { userId: string | null; position: Coordinates | null; error: string | null; onChoose: (place: Place) => void }) {
  const ui = useUi();
  const store = useMemo(() => browserStore(), []);
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Place[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [credit, setCredit] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [version, setVersion] = useState(0);
  const order = useRef(latestOnly());
  // **موقعُه يُقرأ لحظةَ البحث لا يعيده**: نبضةُ موقعٍ كلَّ ثوانٍ كانت ستعيد النداءَ والكابتنُ لم يكتب حرفاً
  const near = useRef(position);
  near.current = position;
  const typing = query.trim().length >= MIN_QUERY;

  useEffect(() => {
    const text = query.trim();
    if (text.length < MIN_QUERY) {
      order.current.next();
      setRows([]);
      setStatus('idle');
      setCredit(null);
      return undefined;
    }
    const ticket = order.current.next();
    const controller = new AbortController();
    setStatus((now) => (now === 'done' ? 'done' : 'loading'));
    const timer = setTimeout(async () => {
      try {
        const answer = await placeSearch(text, near.current ?? undefined, controller.signal);
        if (controller.signal.aborted || !order.current.isCurrent(ticket)) return;
        const found = answer.items
          .filter((item) => item.lat !== null && item.lng !== null)
          .map((item) => ({
            id: item.id,
            name: item.name,
            address: item.address,
            at: { lat: item.lat as number, lng: item.lng as number },
            category: item.category ?? null,
            distance: item.distance_m,
          }));
        setRows(found);
        setCredit(answer.attribution === 'open' ? answer.attribution_text : null);
        setStatus(found.length ? 'done' : 'empty');
      } catch {
        if (controller.signal.aborted || !order.current.isCurrent(ticket)) return;
        setRows([]);
        setStatus('offline');
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, retry]);

  const lately = useMemo(() => {
    void version;
    const hidden = new Set(hiddenRecents(store, userId));
    return recentPicks(store, userId)
      .filter((pick) => !hidden.has(pointKey(pick)))
      .slice(0, 5)
      .map<Place>((pick) => ({
        id: `pick:${pointKey(pick)}`,
        name: pick.name,
        address: pick.address,
        at: { lat: pick.lat, lng: pick.lng },
        category: 'recent',
        distance: near.current ? metersBetween(near.current, pick) : null,
      }));
  }, [store, userId, version]);

  const choose = (place: Place) => {
    rememberPick(store, userId, { name: place.name, address: place.address, lat: place.at.lat, lng: place.at.lng, category: place.category });
    onChoose(place);
  };
  const line = (place: Place, recent: boolean) => {
    const distance = distanceLabel(place.distance);
    return (
      <View key={place.id} style={[styles.result, { borderColor: ui.c.line }]}>
        <Press testID={`destination-${place.id}`} label={place.name} onPress={() => choose(place)} outerStyle={styles.main} style={styles.pick}>
          <LineIcon name={recent ? 'history' : 'place'} size={20} color={ui.c.muted} />
          <View style={styles.main}>
            <Txt v="bodyStrong" numberOfLines={1}>
              {place.name}
            </Txt>
            {place.address ? (
              <Txt v="label" color={ui.c.muted} numberOfLines={1}>
                {place.address}
              </Txt>
            ) : null}
          </View>
          {distance ? (
            <Txt v="caption" color={ui.c.muted}>
              {distance}
            </Txt>
          ) : null}
        </Press>
        {recent ? (
          <Press
            testID={`destination-forget-${place.id}`}
            label={tr('احذف من الأخيرة')}
            onPress={() => {
              forgetRecent(store, userId, place.at);
              setVersion((now) => now + 1);
            }}
            style={styles.close}
          >
            <LineIcon name="close" size={16} color={ui.c.muted} />
          </Press>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.search}>
      <Field testID="destination-query" label={tr('ابحث عن وجهتك')} value={query} onChangeText={setQuery} autoFocus returnKeyType="search" autoCorrect={false} />
      {error ? (
        <Txt v="label" color={ui.c.danger} testID="destination-error">
          {error}
        </Txt>
      ) : null}
      {!typing ? (
        lately.length > 0 ? (
          <>
            <Txt v="label" color={ui.c.muted}>
              {tr('عمليات البحث الأخيرة')}
            </Txt>
            {lately.map((place) => line(place, true))}
          </>
        ) : (
          <Txt color={ui.c.muted}>{tr('اكتب اسم مكانٍ أو شارعٍ أو حيّ — وتصلك الطلباتُ في طريقك إليه')}</Txt>
        )
      ) : status === 'loading' && rows.length === 0 ? (
        <SkeletonList rows={4} />
      ) : status === 'offline' ? (
        <>
          <Txt v="bodyStrong">{tr('لا اتصال بالإنترنت')}</Txt>
          <Button testID="destination-retry" label={tr('أعد المحاولة')} kind="soft" size="md" onPress={() => setRetry((now) => now + 1)} />
        </>
      ) : status === 'empty' ? (
        <Txt color={ui.c.muted}>{tr('لم نجد هذا المكان')}</Txt>
      ) : (
        <>
          {rows.map((place) => line(place, false))}
          {credit ? (
            <Txt v="caption" color={ui.c.muted}>
              {credit}
            </Txt>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, paddingVertical: space.lg, paddingHorizontal: space.lg },
  main: { flex: 1, minWidth: 0 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  search: { gap: space.lg, paddingBottom: space.section },
  result: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  pick: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 56, paddingVertical: space.md },
});
