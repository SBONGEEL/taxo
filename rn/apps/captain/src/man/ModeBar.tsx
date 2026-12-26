// **«ركاب / توصيل»** — في الرئيسيّة نفسِها تحت شريط البدء، في الموضع نفسِه في الوضعين، ولا ينزل مع الصفحة (أمرُ المالك ٢٦/١٢ §٣-أ).
import { StyleSheet, View } from 'react-native';
import { LineIcon, Press, useUi } from '@taxo/ui';

import { Mark } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { T } from '@taxo/delivery/kit/text';

import { type Mode, useMan } from './Man';

const NAMES: Record<Mode, string> = { rides: 'ركاب', delivery: 'توصيل' };

/** لا يُرسم حيث لا توصيل — فتبقى الرئيسيّةُ كما هي اليوم. `tight`: فوق خريطة المهمّة */
export function ModeBar({ tight = false }: { tight?: boolean }) {
  const ui = useUi();
  const look = useLook();
  const { shown, mode, moving, switchTo } = useMan();
  if (!shown) return null;
  const now = moving ?? mode;
  const side = (of: Mode) => {
    const on = now === of;
    const color = on ? ui.c.onAccent : ui.c.muted;
    return (
      <Press
        testID={`mode-${of}`}
        role="tab"
        selected={on}
        disabled={moving !== null}
        label={`وضع ${NAMES[of]}`}
        onPress={() => {
          if (mode !== of) void switchTo(of);
        }}
        outerStyle={styles.half}
        style={[styles.side, on ? { backgroundColor: ui.c.accent } : null, moving === of ? styles.moving : null]}
      >
        {of === 'rides' ? <LineIcon name="group" size={20} color={color} /> : <Mark name="bag" size={20} color={color} />}
        <T as={on ? 'store' : 'row'} color={color} numberOfLines={1}>
          {NAMES[of]}
        </T>
      </Press>
    );
  };
  return (
    <View testID="mode-bar" style={[styles.bar, tight ? null : styles.home, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      {side('rides')}
      {side('delivery')}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 50, borderRadius: 25, padding: 4, flexDirection: 'row' },
  home: { marginTop: 12, marginHorizontal: SIZE.page },
  half: { flex: 1 },
  side: { height: 42, borderRadius: 21, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  moving: { opacity: 0.6 },
});
