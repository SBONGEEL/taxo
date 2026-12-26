// **ما يراه بعد الضغط**: رسالةٌ قصيرة في الأعلى، وطبقٌ يطير إلى السلّة.
import { type ReactNode, type RefObject, createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUi } from '@taxo/ui';

import type { ArtName } from './icons';
import { EASE, useStill } from './motion';
import { T } from './text';
import { Plate } from './X';

interface Flight {
  id: number;
  uri: string | null;
  art: ArtName;
  x: number;
  y: number;
}

interface Feedback {
  say: (text: string) => void;
  /** يطير الصنفُ من موضعه إلى السلّة */
  fly: (from: RefObject<ViewInstance | null>, uri: string | null, art: ArtName) => void;
  /** السلّةُ تقول أين هي — وسطُ أيقونتها من يمين الشاشة ومن أسفلها */
  target: RefObject<{ right: number; bottom: number }>;
}

const Context = createContext<Feedback | null>(null);
const SIZE = 68;

export function useFeedback(): Feedback {
  const held = useContext(Context);
  if (held === null) throw new Error('useFeedback خارج FeedbackProvider');
  return held;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const still = useStill();
  const root = useRef<ViewInstance>(null);
  const size = useRef({ w: 0, h: 0 });
  const target = useRef({ right: 44, bottom: 60 });
  const [text, setText] = useState('');
  const at = useRef(new Animated.Value(0)).current;
  const [flights, setFlights] = useState<Flight[]>([]);
  const next = useRef(1);

  const say = useCallback(
    (words: string) => {
      setText(words);
      at.stopAnimation();
      Animated.sequence([
        Animated.timing(at, { toValue: 1, duration: 240, easing: EASE, useNativeDriver: true }),
        Animated.delay(2100),
        Animated.timing(at, { toValue: 0, duration: 240, easing: EASE, useNativeDriver: true }),
      ]).start();
    },
    [at],
  );
  const fly = useCallback(
    (from: RefObject<ViewInstance | null>, uri: string | null, art: ArtName) => {
      if (still) return;
      from.current?.measureInWindow((x, y, w, h) => {
        if (w > 0) setFlights((was) => [...was.slice(-3), { id: next.current++, uri, art, x: x + w / 2 - SIZE / 2, y: y + h / 2 - SIZE / 2 }]);
      });
    },
    [still],
  );
  const value = useMemo(() => ({ say, fly, target }), [fly, say]);
  return (
    <Context.Provider value={value}>
      <View
        ref={root}
        style={styles.fill}
        onLayout={(event) => {
          size.current = { w: event.nativeEvent.layout.width, h: event.nativeEvent.layout.height };
        }}
      >
        {children}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ltr]}>
          {flights.map((flight) => (
            <Flying
              key={flight.id}
              flight={flight}
              to={{ x: size.current.w - target.current.right - SIZE / 2, y: size.current.h - target.current.bottom - SIZE / 2 }}
              onLanded={() => setFlights((was) => was.filter((row) => row.id !== flight.id))}
            />
          ))}
        </View>
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            styles.toast,
            {
              top: insets.top + 58,
              backgroundColor: ui.c.text,
              opacity: at,
              transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }],
            },
          ]}
        >
          <T as="chip" center color={ui.c.ground}>
            {text}
          </T>
        </Animated.View>
      </View>
    </Context.Provider>
  );
}

function Flying({ flight, to, onLanded }: { flight: Flight; to: { x: number; y: number }; onLanded: () => void }) {
  const at = useRef(new Animated.Value(0)).current;
  const started = useRef(false);
  const top = Math.min(flight.y, to.y) - 70;
  return (
    <Animated.View
      onLayout={() => {
        if (started.current) return;
        started.current = true;
        Animated.timing(at, { toValue: 1, duration: 620, easing: EASE, useNativeDriver: true }).start(onLanded);
      }}
      style={[
        styles.flying,
        {
          opacity: at.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateX: at.interpolate({ inputRange: [0, 1], outputRange: [flight.x, to.x] }) },
            { translateY: at.interpolate({ inputRange: [0, 0.5, 1], outputRange: [flight.y, top, to.y] }) },
            { scale: at.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1.15, 0.9, 0.3] }) },
            { rotate: at.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '400deg'] }) },
          ],
        },
      ]}
    >
      <Plate uri={flight.uri} art={flight.art} size={SIZE} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  ltr: { direction: 'ltr' },
  flying: { position: 'absolute', left: 0, top: 0, width: SIZE, height: SIZE },
  // إطارٌ وظلٌّ: قد تقع فوق شريطٍ بلونها
  toast: { position: 'absolute', start: 24, end: 24, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 22, borderWidth: 1.5, borderColor: 'rgba(140,146,158,0.55)', boxShadow: '0 10px 28px rgba(0,0,0,0.38)' },
});
