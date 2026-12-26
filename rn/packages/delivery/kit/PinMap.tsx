// **خريطةٌ تُحرَّك تحت دبّوسٍ ثابت** — بيتُ الزبون وموضعُ المتجر. بلا إذن الموقع حتى يأذن المالك.
import { type ReactNode, type RefObject, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiveMap, type MapStatus, useUi } from '@taxo/ui';

import { useTyping } from './KeyboardRoom';
import { SIZE, useLook } from './look';
import { mapStyle } from './map';
import { Round } from './parts';
import { T } from './text';
import { XMark } from './X';

/** وسطُ عمّان — منه تبدأ الخريطةُ لمن لا موضعَ له بعد */
export const CITY: [number, number] = [35.9106, 31.9539];

interface Props {
  start: [number, number];
  zoom: number;
  /** آخرُ نقطةٍ وقف عندها الدبّوس */
  point: RefObject<[number, number]>;
  moved: boolean;
  onMoved: () => void;
  tip: string;
  onBack: () => void;
  backLabel?: string;
  /** ما في رأس الدبّوس */
  mark?: ReactNode;
  end?: ReactNode;
}

export function PinMap({ start, zoom, point, moved, onMoved, tip, onBack, backLabel = 'رجوع', mark, end }: Props) {
  const ui = useUi();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const typing = useTyping();
  const [status, setStatus] = useState<MapStatus>('loading');
  const ink = ui.scheme === 'dark' ? '#FFFFFF' : '#14161A';
  return (
    <View style={styles.fill}>
      <LiveMap
        buildStyle={mapStyle}
        center={start}
        zoom={zoom}
        cars={[]}
        full
        onStatus={setStatus}
        onCenter={(center, byUser) => {
          point.current = center;
          if (byUser) onMoved();
        }}
      />
      {/* وهو يكتب تصغر الخريطةُ حتى يقع الدبّوسُ تحت الزرّ والتلميح */}
      {typing ? null : (
        <View pointerEvents="none" style={styles.layer}>
          <View style={styles.pin}>
            <View style={[styles.head, { borderColor: ink }]}>{mark ?? <XMark size={26} />}</View>
            <View style={[styles.stem, { backgroundColor: ink }]} />
          </View>
        </View>
      )}
      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Round icon="back" label={backLabel} onMap onPress={onBack} />
        {moved || typing || status === 'failed' ? null : (
          <View style={[styles.tip, { backgroundColor: look.bar }]} pointerEvents="none">
            <T as="chip" color={look.onBar} numberOfLines={1}>
              {tip}
            </T>
          </View>
        )}
        {end ? <View style={styles.end}>{end}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  pin: { alignItems: 'center', marginBottom: 72 },
  head: { width: 56, height: 56, borderRadius: 28, borderWidth: 3, backgroundColor: '#F05A28', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 18px rgba(20,22,26,0.35)' },
  stem: { width: 4, height: 20, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  top: { position: 'absolute', start: SIZE.page, end: SIZE.page, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tip: { height: 42, borderRadius: 21, paddingHorizontal: 18, justifyContent: 'center', flexShrink: 1 },
  end: { flex: 1, alignItems: 'flex-end' },
});
