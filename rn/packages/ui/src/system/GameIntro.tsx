// **«العب بسيارتك»** — بطاقةٌ في الرئيسيّة تعرّف باللعبة (لوحةُ المالك المعتمدة ٣١/١٢: https://claude.ai/artifact/TKvUyXfx4eKDp9LDMzotcS).
//
// تحت شريط الرئيسيّة في مجرى المحتوى — لا تغطّي زرّاً ولا طلباً — بعد أن تهدأ الشاشة. **مرّةً في اليوم، وثلاثَ مرّاتٍ لكلِّ شخص**، وتختفي للأبد من
// أوّل مرّةٍ يفتح فيها اللعبةَ أو يضغط ×. بلا صوتٍ ولا إشعار، ولا وعدَ بمالٍ ولا نقاط. وصاحبُ الشاشة يقرّر متى «تهدأ» (`calm`): طلبٌ أو رحلةٌ أو
// سيّارةٌ تتحرّك ⇒ لا تظهر، والظاهرةُ تختفي في الرسمة نفسِها.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, type ImageRequireSource, StyleSheet, View } from 'react-native';
import { elevation, fonts, space } from '@taxo/core';

import { LineIcon } from './Icon';
import { Press, Txt } from './primitives';
import { useUi } from './theme';

const KEY = 'taxo.game-intro';
/** ما تحفظه اللعبةُ نفسُها (`DriveGame`) — من لعب قبل هذه البطاقة لا يُعرَّف بما يعرفه */
const PLAYED = 'taxo.drive';
export const INTRO_TIMES = 3;
const CALM_MS = 2000;

export interface IntroMemory {
  seen: number;
  day: string;
  done: boolean;
}

/** أتظهر الآن؟ وما يُحفظ حين تظهر — حسابٌ وحدَه، بلا شاشة */
export function introStep(memory: IntroMemory, today: string, played: boolean): IntroMemory | null {
  if (memory.done || played || memory.seen >= INTRO_TIMES || memory.day === today) return null;
  return { seen: memory.seen + 1, day: today, done: false };
}

function read(): IntroMemory {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as Partial<IntroMemory>;
    return { seen: Number(raw.seen) || 0, day: typeof raw.day === 'string' ? raw.day : '', done: raw.done === true };
  } catch {
    return { seen: 0, day: '', done: false };
  }
}

function write(memory: IntroMemory): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(memory));
  } catch {
    // لم يُحفظ — قد تظهر ثانيةً غداً، ولا شيءَ يتعطّل
  }
}

const played = (): boolean => {
  try {
    return Boolean(globalThis.localStorage?.getItem(PLAYED));
  } catch {
    return false;
  }
};

const today = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
};

/** `calm`: الرئيسيّةُ أمامه ولا شيءَ فوقها ولا طلبَ ولا رحلة */
export function useGameIntro(calm: boolean) {
  const [on, setOn] = useState(false);
  const shownNow = useRef(false);
  useEffect(() => {
    if (!calm || shownNow.current) return undefined;
    const timer = setTimeout(() => {
      const next = introStep(read(), today(), played());
      if (next === null) return;
      shownNow.current = true;
      write(next);
      setOn(true);
    }, CALM_MS);
    return () => clearTimeout(timer);
  }, [calm]);
  /** فتح اللعبةَ أو ضغط × — لا تعود أبداً */
  const end = useCallback(() => {
    write({ ...read(), done: true });
    setOn(false);
  }, []);
  return { visible: on && calm, end };
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const THUMB = require('../../assets/game/thumb.webp') as ImageRequireSource;

export function GameIntro({ onPlay, onClose }: { onPlay: () => void; onClose: () => void }) {
  const ui = useUi();
  const dark = ui.scheme === 'dark';
  const ink = dark ? '#F4F1EA' : '#14161A';
  const muted = dark ? '#B4B9C4' : '#565D6B';
  return (
    <View
      testID="game-intro"
      style={[styles.card, { backgroundColor: dark ? '#1D2027' : '#FFFFFF', borderColor: dark ? '#2E323C' : '#E3E6EC', direction: ui.direction, elevation: elevation.card }]}
    >
      <View style={styles.thumb}>
        <Image source={THUMB} style={styles.picture} accessibilityIgnoresInvertColors />
        <View style={styles.tag}>
          <Txt color="#FFFFFF" maxFontSizeMultiplier={1.1} style={styles.tagText}>
            {ui.pick('لعبة', 'Jeu')}
          </Txt>
        </View>
      </View>
      <View style={styles.text}>
        <Txt color={ink} style={styles.title}>
          {ui.pick('العب بسيارتك', 'Jouez avec votre voiture')}
        </Txt>
        <Txt color={muted} style={styles.line}>
          {ui.pick('اضغط السيارة في الأعلى وقُدها في شوارع المدينة.', 'Touchez la voiture en haut et conduisez en ville.')}
        </Txt>
      </View>
      <View style={styles.side}>
        <Press testID="game-intro-close" onPress={onClose} label={ui.pick('إخفاء البطاقة', 'Masquer la carte')} style={styles.close}>
          <LineIcon name="close" size={16} color={muted} />
        </Press>
        <Press testID="game-intro-play" onPress={onPlay} label={ui.pick('العب', 'Jouer')} style={styles.play}>
          <Txt color="#14161A" maxFontSizeMultiplier={1.2} style={styles.playText}>
            {ui.pick('العب', 'Jouer')}
          </Txt>
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: 10, borderRadius: 22, borderWidth: 1 },
  thumb: { width: 74, height: 74, borderRadius: 16, overflow: 'hidden', backgroundColor: '#CFE2EF' },
  picture: { width: 74, height: 74 },
  tag: { position: 'absolute', top: 5, start: 5, paddingHorizontal: 8, borderRadius: 10, backgroundColor: '#6B4FD8' },
  tagText: { fontSize: 11, lineHeight: 18, fontFamily: fonts.semibold },
  text: { flex: 1, gap: 3 },
  title: { fontSize: 16, lineHeight: 22, fontFamily: fonts.bold },
  line: { fontSize: 12.5, lineHeight: 18 },
  side: { alignItems: 'flex-end', gap: 8 },
  close: { width: 32, height: 28, alignItems: 'center', justifyContent: 'center' },
  play: { minHeight: 40, paddingHorizontal: 18, borderRadius: 20, backgroundColor: '#FF6B35', alignItems: 'center', justifyContent: 'center' },
  playText: { fontSize: 14, lineHeight: 20, fontFamily: fonts.bold },
});
