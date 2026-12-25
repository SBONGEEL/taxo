// **لوحةُ المفاتيح ترفع الشاشةَ كلَّها** — مقيسٌ على S21 (2073): غطّت زرَّ «أرسل الرمز». النافذةُ شفّافةُ الحوافّ فلا تنكمش وحدَها،
// و`KeyboardAvoidingView` بالحشو لا يزيح ما ثُبّت أسفلَ الشاشة (`CtaDock`). فالهامشُ هنا، مرّةً واحدةً فوق التطبيق كلِّه.
import { type ReactNode, createContext, useContext, useEffect, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';

const Typing = createContext(false);

/** ألوحةُ المفاتيح ظاهرة؟ — يُخفي بها العائمُ نفسَه */
export const useTyping = () => useContext(Typing);

export function KeyboardRoom({ children }: { children: ReactNode }) {
  // يعطيه أندرويد فوق شريط التنقّل، وما في الأسفل يترك للشريط مكانَه أصلاً — فلا يُضاف هنا
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const up = Keyboard.addListener('keyboardDidShow', (event) => setHeight(event.endCoordinates.height));
    const down = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);
  return (
    <Typing.Provider value={height > 0}>
      <View style={styles.fill}>
        <View style={[styles.fill, { marginBottom: height > 0 ? height + 8 : 0 }]}>{children}</View>
      </View>
    </Typing.Provider>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
