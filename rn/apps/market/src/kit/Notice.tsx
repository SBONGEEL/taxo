// **حالٌ يملأ المكان**: لا إنترنت، لا متاجر، سلّةٌ فارغة… — شريطا X مفترقان أو ملتقيان، وجملةٌ تقول ما حدث، **وزرٌّ يُخرج منه دائماً**.
import { Image, StyleSheet, View } from 'react-native';
import { Button, useUi } from '@taxo/ui';

import { ART, type ArtName, Mark, type MarkName } from './icons';
import { useLook } from './look';
import { T } from './text';
import { Ribbon } from './X';

interface Props {
  title: string;
  body?: string;
  art?: ArtName;
  mark?: MarkName;
  /** الشريطان بعيدان عن الوسط: انقطع شيء */
  cut?: boolean;
  action?: { label: string; onPress: () => void | Promise<void> };
  second?: { label: string; onPress: () => void | Promise<void> };
  compact?: boolean;
}

export function Notice({ title, body, art, mark, cut = false, action, second, compact = false }: Props) {
  const ui = useUi();
  const look = useLook();
  const height = compact ? 158 : 182;
  const box = { w: 230, h: height };
  const gap = cut ? 24 : 9;
  return (
    <View style={styles.whole}>
      <View style={{ width: box.w, height, marginBottom: 12 }} pointerEvents="none">
        <View style={styles.ltr}>
          <Ribbon box={box} width={30} length={compact ? 178 : 212} angle={40} paint={look.cardInk} />
          <Ribbon box={box} width={30} length={compact ? 178 : 212} angle={-40} paint={look.cardOrange} />
        </View>
        <View style={[styles.gap, { width: 96 + gap * 2, height: 96 + gap * 2, borderRadius: 48 + gap, top: height / 2 - 48 - gap, left: box.w / 2 - 48 - gap, backgroundColor: ui.c.ground }]}>
          <View style={[styles.disc, { backgroundColor: ui.c.surface }]}>
            {art ? <Image source={ART[art]} style={styles.art} accessible={false} /> : mark ? <Mark name={mark} size={44} /> : null}
          </View>
        </View>
      </View>
      <T as="state" center accessibilityRole="header">
        {title}
      </T>
      {body ? (
        <T center color={ui.c.muted} style={styles.body}>
          {body}
        </T>
      ) : null}
      {action ? <Button label={action.label} onPress={action.onPress} size="md" style={styles.action} /> : null}
      {second ? <Button label={second.label} onPress={second.onPress} size="md" kind="ghost" style={styles.second} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  whole: { alignItems: 'center', paddingHorizontal: 22, paddingVertical: 8 },
  ltr: { ...StyleSheet.absoluteFill, direction: 'ltr' },
  gap: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  disc: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  art: { width: 74, height: 74, resizeMode: 'contain' },
  body: { marginTop: 2 },
  action: { marginTop: 16, borderRadius: 28, paddingHorizontal: 28 },
  second: { marginTop: 10, borderRadius: 28, paddingHorizontal: 28 },
});
