// **ما يُكتب ويُختار**: حقلٌ باسمه، ومفتاحٌ في صفّه، وألسنةٌ على الشريط الأسود، وشرائحُ اختيار، وزائدٌ وناقص.
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';
import { fonts } from '@taxo/core';
import { LineIcon, Press, Toggle, useUi } from '@taxo/ui';

import { Mark } from './icons';
import { useLook } from './look';
import { BlackBar } from './parts';
import { Icon, type IconName } from './rows';
import { N, T } from './text';

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  /** رقمٌ أو هاتف: من اليسار بخطّ الأرقام */
  digits?: boolean;
  lines?: boolean;
  hint?: string;
  locked?: boolean;
  keyboard?: TextInputProps['keyboardType'];
}

export function Field({ label, value, onChange, max, digits, lines, hint, locked, keyboard }: FieldProps) {
  const ui = useUi();
  const look = useLook();
  return (
    <View style={[styles.field, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <T as="tiny" color={ui.c.muted} numberOfLines={1}>
        {label}
      </T>
      <TextInput
        value={value}
        onChangeText={onChange}
        maxLength={max}
        editable={!locked}
        multiline={lines}
        accessibilityLabel={label}
        placeholder={hint}
        placeholderTextColor={ui.c.muted}
        keyboardType={keyboard ?? 'default'}
        cursorColor={ui.c.accent}
        maxFontSizeMultiplier={1.25}
        style={[styles.input, digits ? styles.digits : null, lines ? styles.lines : null, { color: locked ? ui.c.muted : ui.c.text }]}
      />
    </View>
  );
}

/** حقلٌ يُختار ولا يُكتب */
export function Pick({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const ui = useUi();
  const look = useLook();
  return (
    <Press label={`${label}، ${value}`} onPress={onPress} style={[styles.field, styles.pick, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <View style={styles.grow}>
        <T as="tiny" color={ui.c.muted} numberOfLines={1}>
          {label}
        </T>
        <T as="row" numberOfLines={1}>
          {value}
        </T>
      </View>
      <LineIcon name="forward" size={16} color={ui.c.muted} />
    </Press>
  );
}

/** صفٌّ في بطاقةٍ آخرُه مفتاح */
export function SwitchRow({ icon, title, note, on, onChange, disabled }: { icon?: IconName; title: string; note?: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  const ui = useUi();
  return (
    <View style={styles.row}>
      {icon ? (
        <View style={[styles.disc, { backgroundColor: ui.c.sunken }]}>
          <Icon of={icon} />
        </View>
      ) : null}
      <View style={styles.grow}>
        <T as="row" numberOfLines={1}>
          {title}
        </T>
        {note ? (
          <T as="small" color={ui.c.muted} numberOfLines={2}>
            {note}
          </T>
        ) : null}
      </View>
      <Toggle value={on} onChange={onChange} label={title} disabled={disabled} />
    </View>
  );
}

/** ألسنةُ الشريط الأسود — وما زاد عن عرضه يُمرَّر */
export function TabBar({ names, at, onPick, slide }: { names: string[]; at: number; onPick: (i: number) => void; slide?: boolean }) {
  const ui = useUi();
  const look = useLook();
  const tabs = names.map((name, i) => (
    <Press key={`${i}-${name}`} role="tab" selected={i === at} label={name} onPress={() => onPick(i)} outerStyle={slide ? undefined : styles.grow} style={[styles.tab, slide ? styles.tabWide : null, i === at ? { backgroundColor: '#F05A28' } : null]}>
      <T as={i === at ? 'tabOn' : 'tab'} color={i === at ? ui.c.onAccent : look.onBarSoft} numberOfLines={1}>
        {name}
      </T>
    </Press>
  ));
  return (
    <BlackBar style={styles.tabs}>
      {slide ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.slide}>
          {tabs}
        </ScrollView>
      ) : (
        tabs
      )}
    </BlackBar>
  );
}

/** شريحةُ اختيارٍ بنصّها */
export function Chip({ text, on, onPress, big, wide }: { text: string; on: boolean; onPress: () => void; big?: boolean; wide?: boolean }) {
  const ui = useUi();
  const look = useLook();
  return (
    <Press role="tab" selected={on} label={text} onPress={onPress} style={[styles.chip, big ? styles.chipBig : null, wide ? styles.chipWide : null, { backgroundColor: on ? ui.c.accent : ui.c.surface, boxShadow: look.lowShadow }]}>
      <T as={on ? 'chipOn' : 'chip'} color={on ? ui.c.onAccent : ui.c.text} style={big ? styles.bigText : null}>
        {text}
      </T>
    </Press>
  );
}

/** صفٌّ يُختار: علامتُه في آخره */
export function Choice({ title, note, on, onPress, big }: { title: string; note?: string; on: boolean; onPress: () => void; big?: boolean }) {
  const ui = useUi();
  return (
    <Press role="tab" selected={on} label={note ? `${title}، ${note}` : title} onPress={onPress} style={[styles.row, big ? styles.rowBig : null]}>
      <View style={styles.grow}>
        <T as="row" style={big ? styles.bigText : null}>
          {title}
        </T>
        {note ? (
          <T as="small" color={ui.c.muted}>
            {note}
          </T>
        ) : null}
      </View>
      <Tick on={on} size={big ? 34 : 26} />
    </Press>
  );
}

export function Tick({ on, size = 26 }: { on: boolean; size?: number }) {
  const ui = useUi();
  return (
    <View style={[styles.tick, { width: size, height: size, borderRadius: size / 2 }, on ? { backgroundColor: ui.c.accent } : { borderWidth: 2, borderColor: ui.c.line }]}>
      {on ? <LineIcon name="check" size={size * 0.58} color={ui.c.onAccent} /> : null}
    </View>
  );
}

/** ناقصٌ ورقمٌ وزائد */
export function Stepper({ title, note, value, unit, onLess, onMore }: { title: string; note: string; value: string; unit: string; onLess: () => void; onMore: () => void }) {
  const ui = useUi();
  const look = useLook();
  const button = (label: string, icon: ReactNode, press: () => void) => (
    <Press label={`${label}، ${title}`} onPress={press} style={[styles.step, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      {icon}
    </Press>
  );
  return (
    <View style={[styles.stepper, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <T as="row">{title}</T>
      <T as="small" color={ui.c.muted}>
        {note}
      </T>
      <View style={[styles.steps, { backgroundColor: ui.c.sunken }]}>
        {button('أقل', <Mark name="minus" size={20} />, onLess)}
        <View style={styles.value} accessible accessibilityLabel={`${value} ${unit}`}>
          <N size={22}>{value}</N>
          <T as="small" color={ui.c.muted}>
            {unit}
          </T>
        </View>
        {button('أكثر', <LineIcon name="plus" size={20} />, onMore)}
      </View>
    </View>
  );
}

/** تلميحٌ تحت البطاقة بعلامته */
export function Hint({ icon, children }: { icon: IconName; children: string }) {
  const ui = useUi();
  return (
    <View style={styles.hint}>
      <Icon of={icon} size={17} color={ui.c.muted} />
      <T as="small" color={ui.c.muted} style={styles.grow}>
        {children}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  field: { borderRadius: 22, paddingHorizontal: 16, paddingTop: 7 },
  pick: { minHeight: 56, paddingBottom: 7, flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { height: 38, padding: 0, fontFamily: fonts.semibold, fontSize: 15.5, textAlign: 'right' },
  digits: { fontFamily: fonts.num, textAlign: 'left', writingDirection: 'ltr' },
  lines: { height: undefined, minHeight: 64, maxHeight: 130, textAlignVertical: 'top', paddingVertical: 6 },
  row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  rowBig: { minHeight: 74 },
  disc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  tabs: { paddingHorizontal: 6, gap: 2 },
  slide: { gap: 2, alignItems: 'center' },
  tab: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  tabWide: { paddingHorizontal: 18 },
  chip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  chipBig: { minHeight: 60, borderRadius: 30, paddingHorizontal: 24 },
  /** عرضُه من عمودِه */
  chipWide: { paddingHorizontal: 8 },
  bigText: { fontSize: 18, lineHeight: 27 },
  tick: { alignItems: 'center', justifyContent: 'center' },
  stepper: { borderRadius: 28, padding: 16, alignItems: 'flex-start' },
  steps: { alignSelf: 'stretch', marginTop: 12, borderRadius: 30, padding: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  value: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
});
