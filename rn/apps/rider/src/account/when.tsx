// **الوقتُ واليوم بلا منتقي النظام وبلا مكتبةٍ جديدة** — مكانَ `TimeField` و`DateField` في `screens/t2/CommuteT2.tsx` (حقلان أصليّان يفتحان
// منتقيَ النظام). الوقتُ خانتان بأرقامٍ لاتينيّةٍ و24 ساعة («07:30» كما يُكتب الموعدُ في كلِّ الشاشات)، واليومُ شريطُ أيّامٍ يُختار منه واحد
// — فلا يُكتب تاريخٌ خارج المدى أصلاً.

import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { LineIcon, Press, Txt, useUi } from '@taxo/ui';

const two = (value: number) => String(value).padStart(2, '0');

/** «07:30» — خانتان: الساعةُ (0–23) والدقيقة (0–59). **حقلٌ أُفرغ أو كُتب فيه ما لا يصحّ لا يمحو ما كان**: يعود عند الخروج منه. */
export function TimeBoxes({ value, onChange, label, testID }: { value: string; onChange: (value: string) => void; label: string; testID: string }) {
  const ui = useUi();
  const [h0 = '', m0 = ''] = value.split(':');
  const [hour, setHour] = useState(h0);
  const [minute, setMinute] = useState(m0);
  const minuteRef = useRef<ComponentRef<typeof TextInput>>(null);

  // القيمةُ تغيّرت من خارج (مفتاحُ العودة يضع 16:30) ⇒ الخانتان تتبعانها
  useEffect(() => {
    setHour(h0);
    setMinute(m0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const push = (nextHour: string, nextMinute: string) => {
    if (nextHour === '' || nextMinute.length < 2) return;
    const h = Number(nextHour);
    const m = Number(nextMinute);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h > 23 || m > 59) return;
    onChange(`${two(h)}:${two(m)}`);
  };
  const settle = () => {
    setHour(h0);
    setMinute(m0);
  };
  // حدٌّ يُرى: في لوح الخيارات تقف الخانةُ على لونها نفسِه فتُقرأ نصّاً لا خانةً تُكتب (S21 في 2213)
  const box = [styles.box, { backgroundColor: ui.c.surface, borderColor: ui.c.line, color: ui.c.text, fontFamily: fonts.num }];

  return (
    <View style={styles.time} accessibilityLabel={`${label}: ${value}`} testID={testID}>
      <LineIcon name="history" size={18} color={ui.c.muted} />
      <TextInput
        testID={`${testID}-hour`}
        accessibilityLabel={`${label} — ${ui.pick('ساعة', 'HH')}`}
        value={hour}
        placeholder={ui.pick('ساعة', 'HH')}
        placeholderTextColor={ui.c.muted}
        keyboardType="number-pad"
        maxLength={2}
        selectTextOnFocus
        onChangeText={(text) => {
          const next = text.replace(/\D/g, '');
          setHour(next);
          if (next.length === 2) minuteRef.current?.focus();
          push(next, minute);
        }}
        onBlur={settle}
        style={box}
      />
      <Txt v="label" color={ui.c.muted}>
        :
      </Txt>
      <TextInput
        ref={minuteRef}
        testID={`${testID}-minute`}
        accessibilityLabel={`${label} — ${ui.pick('دقيقة', 'MM')}`}
        value={minute}
        placeholder={ui.pick('دقيقة', 'MM')}
        placeholderTextColor={ui.c.muted}
        keyboardType="number-pad"
        maxLength={2}
        selectTextOnFocus
        onChangeText={(text) => {
          const next = text.replace(/\D/g, '');
          setMinute(next);
          push(hour, next);
        }}
        onBlur={settle}
        style={box}
      />
    </View>
  );
}

/** **يومٌ من أيّامٍ معدودة** — شريطٌ أفقيٌّ، المختارُ بإطارٍ وعلامة. `text` نصُّ اليوم كما تكتبه الشاشةُ («الخميس 8 أكتوبر»). */
export function DayStrip({
  days,
  value,
  onChange,
  text,
  label,
  testID,
}: {
  days: readonly string[];
  value: string | null;
  onChange: (iso: string) => void;
  text: (iso: string) => string;
  label: string;
  testID: string;
}) {
  const ui = useUi();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} accessibilityLabel={label} testID={testID}>
      {days.map((iso) => {
        const on = iso === value;
        return (
          <Press
            key={iso}
            testID={`${testID}-${iso}`}
            label={text(iso)}
            selected={on}
            onPress={() => onChange(iso)}
            style={[styles.day, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : ui.c.line, borderWidth: on ? 2 : 1 }]}
          >
            {on ? <LineIcon name="check" size={14} color={ui.c.accentText} /> : null}
            <Txt v="label" color={ui.c.text} style={on ? styles.strong : undefined}>
              {text(iso)}
            </Txt>
          </Press>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  time: { flexDirection: 'row', alignItems: 'center', gap: space.sm, direction: 'ltr' },
  box: { borderWidth: 1, width: 56, minHeight: 48, borderRadius: radius.chip, textAlign: 'center', fontSize: 17, paddingVertical: 0 },
  strip: { gap: space.md, paddingVertical: 2 },
  day: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.field, paddingHorizontal: space.lg },
  strong: { fontFamily: fonts.bold },
});
