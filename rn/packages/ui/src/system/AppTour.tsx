// **جولةُ التطبيق** — منطقُ `lib/app-tour.tsx` الحاليّ: أوّلَ فتحةٍ بعد التثبيت مرّةً واحدة، و«تخطٍّ» في كلِّ بطاقة، وتُفتح ثانيةً
// من «حسابي/الإعدادات» و«المساعدة». البطاقاتُ ونصوصُها من كلِّ تطبيق. **وتُحسم «أوّلَ فتحةٍ» عند تحميل الوحدة** بالأسماء
// نفسِها، فمن رأى الجولةَ في التطبيق الحاليّ (أو ثبّته قبلها) لا يراها بعد الترقية.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';

import { LineIcon, type LineName } from './Icon';
import { onOpeningPlaying, openingPlaying } from './opening-target';
import { Button, Press, Txt } from './primitives';
import { useUi } from './theme';

const STORE_KEY = 'taxo.tour.v1';
const EARLIER = ['taxo.welcome.seen', 'taxo.driver.welcome.seen'];

function read(): string | null {
  try {
    return localStorage.getItem(STORE_KEY);
  } catch {
    return 'done';
  }
}

function write(value: 'pending' | 'done'): void {
  try {
    localStorage.setItem(STORE_KEY, value);
  } catch {
    // تخزينٌ محجوب: لا جولةَ تُفرض في كلِّ فتحة
  }
}

(function settleFirstOpen() {
  if (read() !== null) return;
  let earlier = false;
  try {
    earlier = EARLIER.some((key) => localStorage.getItem(key) !== null);
  } catch {
    earlier = true;
  }
  write(earlier ? 'done' : 'pending');
})();

let requests = 0;
const listeners = new Set<() => void>();

/** «جولة في التطبيق» — من أيِّ شاشة */
export function openAppTour(): void {
  requests += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export interface TourCard {
  icon: LineName;
  title: string;
  body: string;
}

// **نافذةٌ واحدةٌ في المرّة**: ورقةُ الترحيب كانت تُفتح تحت الجولة لمن دخل أوّلَ مرّة (Note 20، ٣٠/١٢) — تنتظر من يسأل هنا
const doneListeners = new Set<() => void>();
const waitingTour = (): boolean => read() === 'pending';

/** الجولةُ لم تُرَ بعد — ومن له ورقةٌ ترحيبيّةٌ ينتظرها */
export function useTourWaiting(): boolean {
  return useSyncExternalStore(
    (listener) => {
      doneListeners.add(listener);
      return () => {
        doneListeners.delete(listener);
      };
    },
    waitingTour,
    waitingTour,
  );
}

interface AppTourProps {
  cards: readonly TourCard[];
  /** جلسةٌ قائمة (داخلٌ أو ضيف) — شرطُ الفتحة الأولى */
  signedIn: boolean;
  /** ما يُخفيها الآن ثمّ تعود: عرضٌ أو رحلةٌ جارية */
  held?: boolean;
  text: { skip: string; back: string; next: string; start: string; progress: (index: number, count: number) => string };
}

export function AppTour({ cards, signedIn, held = false, text }: AppTourProps) {
  const ui = useUi();
  // لا جولةَ فوق الافتتاحيّة — تنتظرها
  const waiting = useSyncExternalStore(onOpeningPlaying, openingPlaying, openingPlaying);
  const asked = useSyncExternalStore(subscribe, () => requests);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (signedIn && !held && read() === 'pending') {
      setIndex(0);
      setOpen(true);
    }
  }, [signedIn, held]);
  useEffect(() => {
    if (asked === 0) return;
    setIndex(0);
    setOpen(true);
  }, [asked]);

  const close = () => {
    write('done');
    setOpen(false);
    for (const listener of doneListeners) listener();
  };
  const card = cards[index];
  if (!open || held || waiting || !card) return null;
  const last = index === cards.length - 1;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <View style={[styles.scrim, { direction: ui.direction }]} testID="app-tour">
        <View style={[styles.card, { backgroundColor: ui.c.surface }]}>
          <Press testID="app-tour-skip" label={text.skip} onPress={close} outerStyle={styles.skip}>
            <Txt v="label" color={ui.c.muted}>
              {text.skip}
            </Txt>
          </Press>
          <View style={[styles.mark, { backgroundColor: ui.c.accent }]}>
            <LineIcon name={card.icon} size={34} color={ui.c.onAccent} />
          </View>
          <Txt center style={styles.title} testID="app-tour-title">
            {card.title}
          </Txt>
          <Txt center color={ui.c.muted}>
            {card.body}
          </Txt>
          <View style={styles.dots} accessible accessibilityLabel={text.progress(index + 1, cards.length)}>
            {cards.map((entry, dot) => (
              <View key={entry.title} style={[styles.dot, { backgroundColor: dot === index ? ui.c.accent : ui.c.line }, dot === index ? styles.dotOn : null]} />
            ))}
          </View>
          <View style={styles.actions}>
            {index > 0 ? <Button testID="app-tour-back" label={text.back} kind="ghost" size="md" style={styles.action} onPress={() => setIndex(index - 1)} /> : null}
            <Button testID="app-tour-next" label={last ? text.start : text.next} kind="primary" size="md" style={styles.action} onPress={last ? close : () => setIndex(index + 1)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', padding: space.page, backgroundColor: 'rgba(10,12,16,0.62)' },
  card: { borderRadius: radius.card, padding: space.xl, gap: space.md },
  skip: { alignSelf: 'flex-end', padding: space.xs },
  mark: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 30 },
  dots: { flexDirection: 'row', alignSelf: 'center', gap: 6, marginVertical: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOn: { width: 22 },
  actions: { flexDirection: 'row', gap: space.md },
  action: { flex: 1 },
});
