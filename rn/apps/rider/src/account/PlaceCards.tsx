// **«بطاقات نشمي»** — بطاقةٌ من كلِّ مدينةٍ أو معلمٍ يصله الراكبُ برحلةٍ مكتملة (اللوحةُ المعتمدة ٢٥/١٢، والأماكنُ الاثنا عشر ٢٦/١٢).
// **للمتعة وحدَها**: قراءةٌ من الخادم (`GET /me/nashmi-cards`) بلا موقعٍ ولا إذنٍ ولا نقاط. والخادمُ وحدَه يقول ما زُرتَه.
//
// **«جديدة» على الجهاز**: ما لم يره صاحبُه من قبلُ يُوسم مرّةً، ثمّ يُحفظ أنه رآه. **وأوّلُ فتحٍ** يوسم الكلَّ — كلُّها جديدةٌ عليه.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { radius, space } from '@taxo/core';
import { Button, IconButton, Landmark, LineIcon, Nashmi, OrangeHeader, Skeleton, Txt, isLandmark, useUi } from '@taxo/ui';

import { api } from '@/api/client';
import { tr } from '@/lib/i18n';
import { DISPLAY_LOCALE } from '@/lib/utils';

import { placeCards as texts, placeName } from '../owner-texts';

interface PlaceCard {
  key: string;
  first_visited_at: string | null;
}

interface PlaceCardsAnswer {
  enabled: boolean;
  cards: PlaceCard[];
}

const SEEN = 'taxo.nashmi.cards';

function seenBefore(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(SEEN) ?? '[]') as unknown;
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

const day = (iso: string) => new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' });

export function PlaceCards({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [cards, setCards] = useState<PlaceCard[] | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    api
      .get<PlaceCardsAnswer>('/me/nashmi-cards')
      .then((answer) => {
        if (!live) return;
        const known = answer.cards.filter((card) => isLandmark(card.key) && placeName(card.key) !== null);
        const got = known.filter((card) => card.first_visited_at).map((card) => card.key);
        const before = seenBefore();
        setFresh(new Set(got.filter((key) => !before.includes(key))));
        setCards(known);
        try {
          localStorage.setItem(SEEN, JSON.stringify([...new Set([...before, ...got])]));
        } catch {
          // حفظٌ تعذّر — تبقى «جديدة» في الفتح القادم، ولا يضيع شيء
        }
      })
      .catch((cause: Error) => {
        if (live) setError(cause.message);
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const again = useCallback(() => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  const got = cards?.filter((card) => card.first_visited_at).length ?? 0;
  const surface = { backgroundColor: ui.c.surface, borderColor: ui.c.line };

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-place-cards">
      <OrangeHeader testID="place-cards-header">
        <View style={styles.head}>
          <IconButton testID="place-cards-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow}>
            {texts.title()}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <>
            <Txt v="label" color={ui.c.danger} accessibilityRole="alert" testID="place-cards-error">
              {error}
            </Txt>
            <Button testID="place-cards-again" label={tr('أعد المحاولة')} kind="soft" onPress={again} />
          </>
        ) : null}

        {cards === null && error === null ? <Skeleton height={104} round={radius.card} /> : null}

        {cards && cards.length > 0 ? (
          <>
            <View style={[styles.summary, surface]} testID="place-cards-summary">
              <Txt v="heading" color={ui.c.text}>
                {texts.collected(got, cards.length)}
              </Txt>
              <Txt v="caption" color={ui.c.muted}>
                {texts.how()}
              </Txt>
              <View style={[styles.track, { backgroundColor: ui.c.line }]}>
                <View style={[styles.fill, { backgroundColor: ui.c.accent, width: `${Math.round((got / cards.length) * 100)}%` }]} />
              </View>
            </View>

            <View style={styles.grid}>
              {cards.map((card) => (
                <Card key={card.key} card={card} fresh={fresh.has(card.key)} />
              ))}
            </View>

            <Txt v="caption" color={ui.c.muted} center>
              {texts.note()}
            </Txt>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Card({ card, fresh }: { card: PlaceCard; fresh: boolean }) {
  const ui = useUi();
  const name = placeName(card.key);
  if (name === null || !isLandmark(card.key)) return null;
  const at = card.first_visited_at;
  const under = at ? day(at) : texts.locked();
  return (
    <View
      testID={`place-card-${card.key}`}
      accessible
      accessibilityLabel={`${name} · ${under}${fresh ? ` · ${texts.fresh()}` : ''}`}
      style={[styles.card, at ? { backgroundColor: ui.c.surface, borderColor: ui.c.line } : { borderColor: ui.c.muted, borderStyle: 'dashed' }]}
    >
      <View style={styles.top}>
        <Landmark name={card.key} size={62} color={at ? ui.c.accent : ui.c.muted} faded={!at} />
        {at ? (
          <View style={[styles.stamp, { borderColor: ui.c.line }]}>
            <Nashmi kind="mark" width={30} />
          </View>
        ) : null}
      </View>
      <Txt v="bodyStrong" color={at ? ui.c.text : ui.c.muted} numberOfLines={1}>
        {name}
      </Txt>
      <View style={styles.under}>
        {at ? null : <LineIcon name="lock" size={14} color={ui.c.muted} />}
        <Txt v="caption" color={ui.c.muted} numberOfLines={1} style={styles.grow}>
          {under}
        </Txt>
        {fresh ? (
          <View style={[styles.fresh, { backgroundColor: ui.c.text }]}>
            <Txt v="caption" color={ui.c.surface}>
              {texts.fresh()}
            </Txt>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  summary: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { flexBasis: '45%', flexGrow: 1, minHeight: 148, borderRadius: 22, borderWidth: 1.5, paddingVertical: 12, paddingHorizontal: 14, justifyContent: 'flex-end' },
  top: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  stamp: { width: 46, height: 46, borderRadius: 23, borderWidth: 1.6, alignItems: 'center', justifyContent: 'center' },
  under: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 22 },
  fresh: { height: 22, borderRadius: 11, paddingHorizontal: 9, justifyContent: 'center' },
});
