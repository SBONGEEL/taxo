// **وجهُ الطرف الآخر** — صورةُ الكابتن عند الراكب وصورةُ الراكب عند الكابتن. الخادمُ يعطيها **من بابٍ خاصٍّ بالرحلة** لطرفَيها وحدَهما،
// فالتطبيقُ يجلبها بعميله (`load`) ولا تُكتب على القرص. **والفشلُ حالٌ عاديّة**: يبقى حرفُ الاسم، ولا يُقال شيء.

import { useEffect, useRef, useState } from 'react';
import { Image, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { fonts } from '@taxo/core';

import { Txt } from './primitives';

interface FaceProps {
  /** مفتاحُ الصورة — يتبدّل فتُجلب من جديد (الرحلة، أو جولةٌ بعد بلاغ) */
  id: string;
  load: () => Promise<Blob>;
  /** اسمُه — حرفُه الأوّلُ يُرسم حتى تصل الصورة */
  name?: string;
  size: number;
  background: string;
  color: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Face({ id, load, name, size, background, color, style, testID }: FaceProps) {
  const [uri, setUri] = useState<string | null>(null);
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    let alive = true;
    setUri(null);
    latest
      .current()
      .then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (alive && typeof reader.result === 'string') setUri(reader.result);
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [id]);
  return (
    <View style={[styles.face, { width: size, height: size, borderRadius: size / 2, backgroundColor: background }, style]} testID={testID}>
      {uri ? (
        // الاسمُ مكتوبٌ بجانبها — ووصفٌ يكرّره يجعل قارئَ الشاشة يقوله مرّتين
        <Image source={{ uri }} style={{ width: size, height: size }} resizeMode="cover" resizeMethod="resize" accessible={false} testID={testID ? `${testID}-image` : undefined} />
      ) : (
        <Txt color={color} style={{ fontFamily: fonts.bold, fontSize: Math.round(size * 0.4), lineHeight: Math.round(size * 0.56) }}>
          {(name ?? '').trim().charAt(0)}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ face: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' } });
