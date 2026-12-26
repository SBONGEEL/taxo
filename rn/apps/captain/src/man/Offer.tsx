// **عرضُ الطلب** — ربحُه، وما يخرج من جيبه وما يدخله، والمسافتان، وشريطا X ينفدان مع الوقت. والوقتُ من إعداد اللوحة (`offer_timeout_sec`).
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineIcon, PageTexture, Press, useUi } from '@taxo/ui';

import { startOfferLoop, stopOfferLoop } from '@/lib/sound';
import { Hint } from '@taxo/delivery/kit/fields';
import { amount, isZero, items, sign } from '@taxo/delivery/kit/format';
import { HeroChip } from '@taxo/delivery/kit/Hero';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { useStill } from '@taxo/delivery/kit/motion';
import { Cta, HeaderClip, HeaderGround } from '@taxo/delivery/kit/parts';
import { Icon, type IconName, Panel } from '@taxo/delivery/kit/rows';
import { N, T } from '@taxo/delivery/kit/text';
import { Ribbon } from '@taxo/delivery/kit/X';

import { type DeliveryOffer, accept, decline } from './api';
import { jobsOf, useMan } from './Man';
import { Swap } from './pieces';
import { readyAt } from './words';

export function Offer({ offer, onNoCash }: { offer: DeliveryOffer; onNoCash: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { act, offerEnds, open, refresh, state } = useMan();
  const { money, store } = offer;
  const cash = money.payment_method === 'cash';
  const second = jobsOf(state).length > 0;

  // الرنينُ نفسُه الذي يعرفه لطلب الرحلة — ويسكت لحظةَ يغيب العرض
  useEffect(() => {
    startOfferLoop();
    return stopOfferLoop;
  }, [offer.order_id]);

  const answer = async (run: () => ReturnType<typeof accept>) => {
    stopOfferLoop();
    return act(run);
  };
  // من قَبِل يرى طلبَه: صفحةٌ كانت مفتوحةً (السجلّ أو طلبٌ قديم) لا تبقى فوقه
  const take = async () => {
    if (await answer(() => accept(offer.order_id))) open(null);
  };
  return (
    <View style={styles.root} testID="man-offer" accessibilityRole="alert">
      <PageTexture />
      <View style={styles.header}>
        <HeaderGround />
        <HeaderClip>
          <View style={[styles.x, { top: insets.top + 14 }]}>
            <Countdown key={offer.order_id} ends={offerEnds} total={offer.seconds_given} onEnd={refresh} />
          </View>
        </HeaderClip>
        <View style={[styles.hero, { paddingTop: insets.top + 22 }]}>
          <HeroChip>{second ? 'طلب ثانٍ على طريقك' : cash ? 'طلب نقدي' : 'طلب مدفوع'}</HeroChip>
          <T as="sub" color={ui.c.onHeader}>
            ربحك
          </T>
          <View style={styles.win} testID="offer-earning">
            <N size={44} color={ui.c.onHeader}>
              {amount(money.earning)}
            </N>
            <T as="sub" color={ui.c.onHeader}>
              {sign(money.currency)}
            </T>
          </View>
        </View>
      </View>
      <Swap money={money} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Panel>
          <Leg icon={{ mark: 'shop' }} title={store.merchant_name} note={store.address_text} km={offer.distance_to_store_km} />
          <Leg
            icon={{ line: 'pin' }}
            title="إلى الزبون"
            note={`${items(offer.items_count)}${offer.expected_ready_at ? `، ${readyAt(offer.expected_ready_at, offer.is_ready)}` : ''}`}
            km={offer.distance_km}
          />
        </Panel>
        {isZero(money.owed_to_taxo) ? null : (
          <Hint icon={{ line: 'cash' }}>{`يبقى معك أيضاً ${amount(money.owed_to_taxo)} ${sign(money.currency)} حصة TAXO، تسدّدها لاحقاً`}</Hint>
        )}
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
        <View style={styles.buttons}>
          <View style={styles.no}>
            <Cta quiet testID="offer-no" label="ارفض" onPress={async () => void (await answer(() => decline(offer.order_id, false)))} />
          </View>
          <View style={styles.yes}>
            <Cta testID="offer-yes" label="اقبل" onPress={take} />
          </View>
        </View>
        {cash ? (
          <Press
            testID="offer-nocash"
            label="لا نقد كافياً معي"
            onPress={() => void answer(() => decline(offer.order_id, true)).then((next) => (next ? onNoCash() : undefined))}
            style={styles.link}
          >
            <T as="chipOn" color={ui.c.muted}>
              لا نقد كافياً معي
            </T>
          </Press>
        ) : null}
      </View>
    </View>
  );
}

function Leg({ icon, title, note, km }: { icon: IconName; title: string; note: string; km: string }) {
  const ui = useUi();
  return (
    <View style={styles.leg}>
      <View style={[styles.disc, { backgroundColor: ui.c.sunken }]}>
        <Icon of={icon} />
      </View>
      <View style={styles.grow}>
        <T as="store" numberOfLines={2}>
          {title}
        </T>
        <T as="small" color={ui.c.muted} numberOfLines={2}>
          {note}
        </T>
      </View>
      <View style={styles.km} accessible accessibilityLabel={`${Number(km).toFixed(1)} كيلومتر`}>
        <N size={20}>{Number(km).toFixed(1)}</N>
        <T as="small" color={ui.c.muted}>
          كم
        </T>
      </View>
    </View>
  );
}

const BOX = 176;

/** الشريطان يفرغان من لحظة وصول العرض — وبقيّةُ الثواني في الطبق، تُحسب من موعدٍ لا من عدّاد */
function Countdown({ ends, total, onEnd }: { ends: number; total: number; onEnd: () => Promise<void> }) {
  const ui = useUi();
  const look = useLook();
  const still = useStill();
  const count = () => Math.max(0, Math.ceil((ends - Date.now()) / 1000));
  const [left, setLeft] = useState(count);
  const fill = useRef(new Animated.Value(Math.min(1, Math.max(0, (ends - Date.now()) / (total * 1000))))).current;
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const tick = () => {
      const now = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
      setLeft(now);
      if (now === 0) void end.current();
    };
    tick();
    const every = setInterval(tick, 1000);
    const run = Animated.timing(fill, { toValue: 0, duration: Math.max(0, ends - Date.now()), easing: Easing.linear, useNativeDriver: true });
    if (still) fill.setValue(1);
    else run.start();
    return () => {
      clearInterval(every);
      run.stop();
    };
  }, [ends, fill, still]);
  const box = { w: BOX, h: BOX };
  return (
    <View style={styles.box} pointerEvents="none" accessible accessibilityLabel={`بقي ${left} ثانية`}>
      <Ribbon box={box} width={46} length={310} above={105} angle={40} paint={look.ribEmpty} fill={{ at: fill, paint: look.ribInk }} />
      <Ribbon box={box} width={46} length={310} above={105} angle={-40} paint={look.ribEmpty} fill={{ at: fill, paint: look.ribWhite }} />
      <View style={[styles.plate, { backgroundColor: ui.c.surface, boxShadow: look.plateShadow }]}>
        {left > 0 ? <N size={48}>{left}</N> : <LineIcon name="retry" size={34} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  header: { zIndex: 2 },
  x: { position: 'absolute', end: -10, direction: 'ltr' },
  hero: { minHeight: 226, paddingHorizontal: 18, gap: 8, alignItems: 'flex-start', paddingBottom: 48 },
  win: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 16, paddingBottom: 12, gap: 10 },
  leg: { minHeight: 74, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  km: { alignItems: 'center', minWidth: 46 },
  foot: { paddingHorizontal: SIZE.page, paddingTop: 8 },
  buttons: { flexDirection: 'row', gap: 10 },
  no: { flex: 1 },
  yes: { flex: 1.7 },
  link: { height: 44, alignItems: 'center', justifyContent: 'center' },
  box: { width: BOX, height: BOX },
  plate: { position: 'absolute', left: 23, top: 23, width: 130, height: 130, borderRadius: 65, alignItems: 'center', justifyContent: 'center' },
});
