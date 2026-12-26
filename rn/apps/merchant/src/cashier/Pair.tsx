// **ربطُ الجهاز بالمتجر** — ثمانيةُ أرقامٍ من لوحة TAXO، مرّةً واحدة. لا حسابَ ولا كلمةَ مرورٍ على جهازٍ يقف أمام الناس.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LineIcon, Press, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { useLook } from '@taxo/delivery/kit/look';
import { Brand } from '@taxo/delivery/kit/parts';
import { N, T } from '@taxo/delivery/kit/text';
import { BigX } from '@taxo/delivery/kit/X';

import { pair } from '../api/device';
import type { DevicePlace } from '../api/types';
import { facts } from './useBoard';

const LENGTH = 8;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'];

export function Pair({ done }: { done: (place: DevicePlace) => void }) {
  const ui = useUi();
  const look = useLook();
  const { say } = useFeedback();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const press = async (key: string) => {
    if (busy) return;
    if (key === '<') return setCode(code.slice(0, -1));
    const next = `${code}${key}`.slice(0, LENGTH);
    setCode(next);
    if (next.length < LENGTH) return;
    setBusy(true);
    try {
      const place = await pair(next, facts());
      say(`ارتبط الجهاز بـ${place.store_name}`);
      done(place);
    } catch (error) {
      say(sayError(error));
      setCode('');
      setBusy(false);
    }
  };
  return (
    <View style={[styles.whole, { backgroundImage: look.header }]}>
      <View style={styles.words}>
        <Brand size={30} />
        <T as="hero" color={ui.c.onHeader} style={styles.title}>
          {'اربط الجهاز\nبمتجرك'}
        </T>
        <T as="bar" color={ui.c.onHeader}>
          الرمز من لوحة TAXO، ويُستعمل مرّة واحدة.
        </T>
      </View>
      <View style={styles.art} pointerEvents="none">
        <BigX size={250} store={1} captain={0} art="shop" />
      </View>
      <View style={[styles.pad, { backgroundColor: look.bar }]}>
        <View style={styles.code} accessible accessibilityLabel={`كُتب ${code.length} من ${LENGTH}`}>
          {Array.from({ length: LENGTH }, (_, i) => (
            <View key={i} style={[styles.digit, { backgroundColor: look.barSoft }, i === code.length ? styles.next : null]}>
              <N size={26} color={look.onBar}>
                {code[i] ?? ' '}
              </N>
            </View>
          ))}
        </View>
        <View style={styles.keys}>
          {KEYS.map((key, i) =>
            key === '' ? (
              <View key={i} style={styles.key} />
            ) : (
              <Press key={i} label={key === '<' ? 'امسح' : key} disabled={busy} onPress={() => void press(key)} outerStyle={styles.key} style={[styles.button, { backgroundColor: look.barSoft }]}>
                {key === '<' ? <LineIcon name="back" size={28} color={look.onBar} /> : <N size={28} color={look.onBar}>{key}</N>}
              </Press>
            ),
          )}
        </View>
        <T center color={look.onBarSoft}>
          {busy ? 'نربط الجهاز…' : ' '}
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  whole: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 32, gap: 24 },
  words: { flex: 1, minWidth: 0, gap: 14, zIndex: 1 },
  title: { fontSize: 44, lineHeight: 64 },
  art: { position: 'absolute', bottom: 24, start: 32, opacity: 0.95 },
  pad: { width: 500, borderRadius: 48, padding: 28, gap: 18 },
  code: { direction: 'ltr', flexDirection: 'row', gap: 8 },
  digit: { flex: 1, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  next: { borderWidth: 3, borderColor: '#F05A28' },
  keys: { direction: 'ltr', flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, rowGap: 10 },
  key: { width: '33.333%', paddingHorizontal: 5, height: 80 },
  button: { height: 80, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
